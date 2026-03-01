import { getApiClient } from './api-client.service.js';
import { getCacheService } from './cache.service.js';
import logger from '../utils/logger.js';

interface TennisPointsData {
  gamePoints: string;
  serving?: 'home' | 'away';
  updatedAt: number;
  rawScore?: string;
  eventdataScore?: string;
}

const pointsCache = new Map<string, TennisPointsData>();
const correctionMode = new Map<string, { enabled: boolean; enabledAt: number }>();
let pollInterval: NodeJS.Timeout | null = null;
let pollInFlight = false;
const POLL_INTERVAL_MS = parseInt(process.env.TENNIS_POINTS_POLL_INTERVAL || '10000', 10);
const MAX_CONCURRENT = 5;
const CACHE_TTL_MS = 30000;
const CORRECTION_MODE_TTL_MS = 60000;


export function enableCorrectionMode(matchId: string): { success: boolean; message: string } {
  const existing = correctionMode.get(matchId);
  if (existing?.enabled) {
    return { success: false, message: `Correction mode already active for match ${matchId}` };
  }
  correctionMode.set(matchId, { enabled: true, enabledAt: Date.now() });
  logger.warn(`[CORRECTION] Correction mode ENABLED for match ${matchId}`);
  return { success: true, message: `Correction mode enabled for match ${matchId}. Will auto-disable after use or ${CORRECTION_MODE_TTL_MS / 1000}s.` };
}

export function applyCorrectionScore(matchId: string, correctedRawScore: string, correctedGamePoints?: string): { success: boolean; before?: TennisPointsData; after?: TennisPointsData; message: string } {
  const mode = correctionMode.get(matchId);
  if (!mode?.enabled) {
    return { success: false, message: `Correction mode not enabled for match ${matchId}. Enable it first.` };
  }

  if (Date.now() - mode.enabledAt > CORRECTION_MODE_TTL_MS) {
    correctionMode.delete(matchId);
    return { success: false, message: `Correction mode expired for match ${matchId}. Re-enable it.` };
  }

  const before = pointsCache.get(matchId);
  const after: TennisPointsData = {
    gamePoints: correctedGamePoints || '',
    updatedAt: Date.now(),
    rawScore: correctedRawScore,
    serving: before?.serving,
    eventdataScore: before?.eventdataScore,
  };

  logger.warn(`[CORRECTION] Match ${matchId} score corrected. Before: rawScore=${before?.rawScore}, gamePoints=${before?.gamePoints}. After: rawScore=${correctedRawScore}, gamePoints=${correctedGamePoints || '(cleared)'}`);

  pointsCache.set(matchId, after);
  correctionMode.set(matchId, { enabled: false, enabledAt: 0 });

  return { success: true, before, after, message: `Score corrected. Correction mode auto-disabled. Forward-only resumes.` };
}

function isCorrectionModeActive(matchId: string): boolean {
  const mode = correctionMode.get(matchId);
  if (!mode?.enabled) return false;
  if (Date.now() - mode.enabledAt > CORRECTION_MODE_TTL_MS) {
    correctionMode.delete(matchId);
    return false;
  }
  return true;
}

export function getTennisGamePoints(matchId: string, currentRawScore?: string): TennisPointsData | undefined {
  const cached = pointsCache.get(matchId);
  if (!cached || Date.now() - cached.updatedAt >= CACHE_TTL_MS) {
    return undefined;
  }
  if (currentRawScore && cached.rawScore && cached.rawScore !== currentRawScore) {
    return {
      ...cached,
      rawScore: currentRawScore,
    };
  }
  return cached;
}

export function startTennisPointsPolling(): void {
  if (pollInterval) return;

  logger.info('Starting tennis game points polling service');
  pollInterval = setInterval(pollLiveMatchPoints, POLL_INTERVAL_MS);
  setTimeout(pollLiveMatchPoints, 1000);
}

export function stopTennisPointsPolling(): void {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}

const enrichmentCache = new Map<string, string>();
const ENRICHMENT_CACHE_MAX = 5000;

function trimEnrichmentCache(): void {
  if (enrichmentCache.size <= ENRICHMENT_CACHE_MAX) return;
  const toDelete = enrichmentCache.size - ENRICHMENT_CACHE_MAX;
  const keys = Array.from(enrichmentCache.keys());
  for (let i = 0; i < toDelete; i++) {
    enrichmentCache.delete(keys[i]);
  }
}

function calcSetsWon(sets: any[], isSetCompleteFn: (h: number, a: number) => boolean): { homeSets: number; awaySets: number } {
  let homeSets = 0;
  let awaySets = 0;
  for (let i = 0; i < sets.length; i++) {
    const s = sets[i];
    const h = s.homeGames ?? 0;
    const a = s.awayGames ?? 0;
    if (isSetCompleteFn(h, a)) {
      if (h > a) homeSets++;
      else awaySets++;
    } else if (homeSets === 1 && awaySets === 1 && i === sets.length - 1) {
      const max = Math.max(h, a);
      const diff = Math.abs(h - a);
      if (max >= 10 && diff >= 2) {
        if (h > a) homeSets++;
        else awaySets++;
      }
    }
  }
  return { homeSets, awaySets };
}

function isScoreIncomplete(m: any, isSetCompleteFn: (h: number, a: number) => boolean): boolean {
  if (m.status !== 'finished') return false;
  if (!m.sets || m.sets.length === 0) return true;
  const lastSet = m.sets[m.sets.length - 1];
  if (lastSet.awayGames === null || lastSet.awayGames === undefined) return true;
  if (lastSet.homeGames === null || lastSet.homeGames === undefined) return true;
  const { homeSets, awaySets } = calcSetsWon(m.sets, isSetCompleteFn);
  return Math.max(homeSets, awaySets) < 2;
}

export async function enrichFinishedTennisScores(matches: any[]): Promise<any[]> {
  const apiClient = getApiClient();
  const { parseTennisSets, isSetComplete } = await import('./parsers.js');

  const result = matches.map(m => {
    if (!isScoreIncomplete(m, isSetComplete)) return m;

    const cached = enrichmentCache.get(m.id);
    if (cached) {
      const sets = parseTennisSets(cached);
      const { homeSets, awaySets } = calcSetsWon(sets, isSetComplete);
      if (Math.max(homeSets, awaySets) >= 2) {
        return { ...m, sets, homeScore: homeSets, awayScore: awaySets };
      }
    }
    return m;
  });

  const needsFix = result.filter(m => isScoreIncomplete(m, isSetComplete));

  if (needsFix.length === 0) return result;

  logger.info(`Enriching ${needsFix.length} finished tennis matches with incomplete scores: ${needsFix.map(m => m.id).join(', ')}`);

  const fixMap = new Map<string, string>();
  const batches: any[][] = [];
  for (let i = 0; i < needsFix.length; i += MAX_CONCURRENT) {
    batches.push(needsFix.slice(i, i + MAX_CONCURRENT));
  }

  for (const batch of batches) {
    await Promise.allSettled(
      batch.map(async (match: any) => {
        try {
          const response = await apiClient.get<any>(
            `?task=eventdata&game_id=${match.id}`,
            { timeout: 5000 }
          );
          if (response?.results?.[0]?.ss) {
            const ss = String(response.results[0].ss).replace(/-/g, ':').replace(/,/g, ',');
            fixMap.set(match.id, ss);
            enrichmentCache.set(match.id, ss);
            logger.info(`Enrichment OK for match ${match.id}: eventdata ss=${ss}`);
          } else {
            logger.warn(`Enrichment: no ss field in eventdata for match ${match.id}`);
          }
        } catch (err: any) {
          logger.warn(`Enrichment: eventdata fetch failed for match ${match.id}: ${err?.message || 'unknown error'}`);
        }
      })
    );
  }

  trimEnrichmentCache();

  if (fixMap.size === 0) {
    logger.warn(`Enrichment: all ${needsFix.length} eventdata fetches failed or returned no data`);
    return result;
  }

  return result.map(m => {
    const ss = fixMap.get(m.id);
    if (!ss) return m;
    const sets = parseTennisSets(ss);
    const { homeSets, awaySets } = calcSetsWon(sets, isSetComplete);

    if (Math.max(homeSets, awaySets) >= 2) {
      logger.info(`Enrichment applied for match ${m.id}: ${homeSets}-${awaySets}`);
      return { ...m, sets, homeScore: homeSets, awayScore: awaySets };
    }
    return m;
  });
}

async function pollLiveMatchPoints(): Promise<void> {
  if (pollInFlight) return;
  pollInFlight = true;
  try {
    const cacheService = getCacheService();
    const liveMatches = await cacheService.get<any[]>('polling:live-tennis-matches');
    if (!liveMatches || liveMatches.length === 0) return;

    const currentIds = new Set(liveMatches.map((m: any) => m.id));
    for (const id of pointsCache.keys()) {
      if (!currentIds.has(id)) {
        pointsCache.delete(id);
      }
    }

    const matchScoreMap = new Map<string, string>();
    for (const m of liveMatches) {
      if (m.rawScore) matchScoreMap.set(m.id, m.rawScore);
    }

    const batches: any[][] = [];
    for (let i = 0; i < liveMatches.length; i += MAX_CONCURRENT) {
      batches.push(liveMatches.slice(i, i + MAX_CONCURRENT));
    }

    for (const batch of batches) {
      await Promise.allSettled(
        batch.map(async (match: any) => {
          try {
            const apiClient = getApiClient();
            const response = await apiClient.get<any>(
              `?task=eventdata&game_id=${match.id}`,
              { timeout: 3000 }
            );

            if (response?.results?.[0]) {
              const result = response.results[0];
              const points = result.points;
              const eventdataScore = result.ss ? String(result.ss).replace(/-/g, ':').replace(/,/g, ',') : undefined;

              const newGamePoints = (points && typeof points === 'string') ? points.replace('-', ':') : '';
              const currentRawScore = matchScoreMap.get(match.id);

              const data: TennisPointsData = {
                gamePoints: newGamePoints,
                updatedAt: Date.now(),
                rawScore: currentRawScore,
                eventdataScore,
              };

              if (result.playing_indicator !== undefined) {
                const indicator = String(result.playing_indicator);
                if (indicator.startsWith('1')) {
                  data.serving = 'home';
                } else if (indicator.startsWith('0')) {
                  data.serving = 'away';
                }
              }

              const existing = pointsCache.get(match.id);
              if (existing && !isCorrectionModeActive(match.id)) {
                if (!currentRawScore && existing.rawScore) {
                  data.rawScore = existing.rawScore;
                }
              }

              pointsCache.set(match.id, data);
            }
          } catch {
            // Per-match failures expected (timeouts, network). Outer catch handles systemic errors.
          }
        })
      );
    }
  } catch (error) {
    logger.error('Error in tennis points polling:', error);
  } finally {
    pollInFlight = false;
  }
}
