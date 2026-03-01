import { Request, Response, NextFunction } from 'express';
import { getCacheService } from '../services/cache.service.js';
import { getApiClient } from '../services/api-client.service.js';
import { cacheConfig, extendedPollingConfig } from '../config/index.js';
import { Match, TennisMatch, MatchDetails, MatchEvent, TeamFormMatch, LeagueTableRow, MatchVenue, MatchReferee, MatchManager, MatchLineup, LineupPlayer, SquadPlayer } from '../../shared/types/index.js';
import { NotFoundError } from '../utils/errors.js';
import {
  parseSquadData,
  parseScheduledSoccerMatches,
  parseFinishedSoccerMatches,
  parseScheduledTennisMatches,
  parseFinishedTennisMatches,
  parseScheduledBasketballMatches,
  parseFinishedBasketballMatches,
  parseScheduledHockeyMatches,
  parseFinishedHockeyMatches,
  getMatchCardsCache,
  parseTennisSets,
  isSetComplete,
  fixTennisScores,
  setMatchPenalty,
  getMatchPenaltyPersistent,
  getAllPenalties,
} from '../services/parsers.js';
import { getTennisGamePoints, enableCorrectionMode, applyCorrectionScore } from '../services/tennis-points.service.js';
import { broadcastOnCacheMiss } from '../utils/broadcast.js';
import logger from '../utils/logger.js';
import { getMatchesWithExtended } from '../utils/cache-helpers.js';

const cacheService = getCacheService();

function transliterateToRussian(name: string): string {
  const map: Record<string, string> = {
    'Sh': 'Ш', 'sh': 'ш', 'Ch': 'Ч', 'ch': 'ч', 'Zh': 'Ж', 'zh': 'ж',
    'Shch': 'Щ', 'shch': 'щ', 'Th': 'Т', 'th': 'т', 'Ph': 'Ф', 'ph': 'ф',
    'Ts': 'Ц', 'ts': 'ц', 'Sch': 'Ш', 'sch': 'ш',
    'Ya': 'Я', 'ya': 'я', 'Yu': 'Ю', 'yu': 'ю', 'Yo': 'Ё', 'yo': 'ё',
    'Ye': 'Е', 'ye': 'е',
    'A': 'А', 'a': 'а', 'B': 'Б', 'b': 'б', 'V': 'В', 'v': 'в',
    'G': 'Г', 'g': 'г', 'D': 'Д', 'd': 'д', 'E': 'Е', 'e': 'е',
    'Z': 'З', 'z': 'з', 'I': 'И', 'i': 'и', 'J': 'Дж', 'j': 'дж',
    'K': 'К', 'k': 'к', 'L': 'Л', 'l': 'л', 'M': 'М', 'm': 'м',
    'N': 'Н', 'n': 'н', 'O': 'О', 'o': 'о', 'P': 'П', 'p': 'п',
    'R': 'Р', 'r': 'р', 'S': 'С', 's': 'с', 'T': 'Т', 't': 'т',
    'U': 'У', 'u': 'у', 'F': 'Ф', 'f': 'ф', 'H': 'Х', 'h': 'х',
    'C': 'К', 'c': 'к', 'W': 'В', 'w': 'в', 'X': 'Кс', 'x': 'кс',
    'Y': 'И', 'y': 'и', 'Q': 'К', 'q': 'к',
  };
  let result = '';
  let i = 0;
  while (i < name.length) {
    if (name[i] === ' ' || name[i] === '-' || name[i] === '\'') {
      result += name[i];
      i++;
      continue;
    }
    let matched = false;
    for (const len of [4, 3, 2]) {
      const substr = name.substring(i, i + len);
      if (map[substr]) {
        result += map[substr];
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) {
      if (map[name[i]]) {
        result += map[name[i]];
      } else {
        result += name[i];
      }
      i++;
    }
  }
  return result;
}

/**
 * Get all matches with optional filters
 */
export async function getMatches(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { status, league, date, limit = '50', offset = '0' } = req.query;

    // Try to get from cache first
    const cacheKey = `matches:${status || 'all'}:${league || 'all'}:${date || 'all'}:${limit}:${offset}`;
    let matches = await cacheService.get<Match[]>(cacheKey);

    if (!matches) {
      // If not in cache, fetch from polling data (live, scheduled, finished) including extended dates
      const soccerMatches = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
      const tennisMatches = await cacheService.get<Match[]>('polling:live-tennis-matches') || [];
      const basketballMatches = await cacheService.get<Match[]>('polling:live-basketball-matches') || [];
      const hockeyMatches = await cacheService.get<Match[]>('polling:live-hockey-matches') || [];
      const scheduledMatches = await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches');
      const finishedMatches = await getMatchesWithExtended<Match>('polling:finished-soccer-matches');
      matches = fixTennisScores([...soccerMatches, ...tennisMatches, ...basketballMatches, ...hockeyMatches, ...scheduledMatches, ...finishedMatches]);

      // Apply filters
      if (status) {
        matches = matches.filter(m => m.status === status);
      }
      if (league) {
        matches = matches.filter(m => m.leagueId === league);
      }
      if (date) {
        matches = matches.filter(m => m.date.startsWith(date as string));
      }

      // Apply pagination
      const start = parseInt(offset as string);
      const end = start + parseInt(limit as string);
      matches = matches.slice(start, end);

      // Cache the result
      await cacheService.set(cacheKey, matches, cacheConfig.ttl.matchFiltered, 'medium');
    }

    res.json({
      success: true,
      data: matches,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get live matches
 */
export async function getLiveMatches(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // Get live matches from all sports
    const soccerMatches = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
    const tennisMatches = await cacheService.get<Match[]>('polling:live-tennis-matches') || [];
    const basketballMatches = await cacheService.get<Match[]>('polling:live-basketball-matches') || [];
    const hockeyMatches = await cacheService.get<Match[]>('polling:live-hockey-matches') || [];

    // Enrich tennis matches with game points and serving indicator
    const enrichedTennis = tennisMatches.map((m: any) => {
      const pts = getTennisGamePoints(m.id, m.rawScore);
      if (pts) {
        return { ...m, gamePoints: pts.gamePoints, serving: pts.serving };
      }
      return m;
    });

    // Combine all sports and fix tennis scores
    let liveMatches = fixTennisScores([...soccerMatches, ...enrichedTennis, ...basketballMatches, ...hockeyMatches]);

    // Deduplicate
    const seen = new Set<string>();
    liveMatches = liveMatches.filter((m: any) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });

    res.json({
      success: true,
      data: liveMatches,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get finished matches
 */
export async function getFinishedMatches(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const soccerMatches = await getMatchesWithExtended<Match>('polling:finished-soccer-matches');
    const tennisMatchesRaw = await getMatchesWithExtended<Match>('polling:finished-tennis-matches');
    const basketballMatches = await getMatchesWithExtended<Match>('polling:finished-basketball-matches');
    const hockeyMatches = await getMatchesWithExtended<Match>('polling:finished-hockey-matches');

    const allPenalties = getAllPenalties();
    if (allPenalties.size > 0) {
      for (const m of soccerMatches) {
        const pen = allPenalties.get(m.id);
        if (pen && (pen.rtScore.home > 0 || pen.rtScore.away > 0)) {
          (m as any).matchPhase = 'PEN';
          (m as any).penaltyScore = pen.penaltyScore;
          (m as any).homeScore = pen.rtScore.home;
          (m as any).awayScore = pen.rtScore.away;
        }
      }
    }

    const tennisMatches = fixTennisScores(tennisMatchesRaw);
    const matches = [...soccerMatches, ...tennisMatches, ...basketballMatches, ...hockeyMatches];

    res.json({
      success: true,
      data: matches,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get scheduled matches
 */
export async function getScheduledMatches(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const soccerMatches = await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches');
    const tennisMatches = await getMatchesWithExtended<Match>('polling:scheduled-tennis-matches');
    const basketballMatches = await getMatchesWithExtended<Match>('polling:scheduled-basketball-matches');
    const hockeyMatches = await getMatchesWithExtended<Match>('polling:scheduled-hockey-matches');

    const matches = [...soccerMatches, ...tennisMatches, ...basketballMatches, ...hockeyMatches];

    res.json({
      success: true,
      data: matches,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get match by ID
 */
export async function getMatchById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;

    // Try to get from cache
    const cacheKey = `match:${id}`;
    let match = await cacheService.get<Match>(cacheKey);

    if (!match) {
      // Search in all matches (live, scheduled, finished) across all sports including extended dates
      const soccerMatches = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
      const tennisMatches = await cacheService.get<Match[]>('polling:live-tennis-matches') || [];
      const basketballMatches = await cacheService.get<Match[]>('polling:live-basketball-matches') || [];
      const hockeyMatches = await cacheService.get<Match[]>('polling:live-hockey-matches') || [];
      const scheduledMatches = await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches');
      const finishedMatches = await getMatchesWithExtended<Match>('polling:finished-soccer-matches');
      const allMatches = [...soccerMatches, ...tennisMatches, ...basketballMatches, ...hockeyMatches, ...scheduledMatches, ...finishedMatches];
      match = allMatches.find(m => m.id === id) || null;

      if (!match) {
        throw new NotFoundError('Match not found');
      }

      // Cache the individual match
      await cacheService.set(cacheKey, match, cacheConfig.ttl.matchById, 'high');
    }

    res.json({
      success: true,
      data: match,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get matches by league
 */
export async function getMatchesByLeague(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { leagueId } = req.params;

    const cacheKey = `matches:league:${leagueId}`;
    let matches = await cacheService.get<Match[]>(cacheKey);

    if (!matches) {
      const soccerMatches = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
      const tennisMatches = await cacheService.get<Match[]>('polling:live-tennis-matches') || [];
      const basketballMatches = await cacheService.get<Match[]>('polling:live-basketball-matches') || [];
      const hockeyMatches = await cacheService.get<Match[]>('polling:live-hockey-matches') || [];
      const allMatches = [...soccerMatches, ...tennisMatches, ...basketballMatches, ...hockeyMatches];
      matches = allMatches.filter(m => m.leagueId === leagueId);

      await cacheService.set(cacheKey, matches, cacheConfig.ttl.matchByLeague, 'medium');
    }

    res.json({
      success: true,
      data: matches,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get matches by team
 */
export async function getMatchesByTeam(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { teamId } = req.params;

    const cacheKey = `matches:team:${teamId}`;
    let matches = await cacheService.get<Match[]>(cacheKey);

    if (!matches) {
      const soccerMatches = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
      const tennisMatches = await cacheService.get<Match[]>('polling:live-tennis-matches') || [];
      const basketballMatches = await cacheService.get<Match[]>('polling:live-basketball-matches') || [];
      const hockeyMatches = await cacheService.get<Match[]>('polling:live-hockey-matches') || [];
      const allMatches = [...soccerMatches, ...tennisMatches, ...basketballMatches, ...hockeyMatches];
      matches = allMatches.filter(
        m => m.homeTeamId === teamId || m.awayTeamId === teamId
      );

      await cacheService.set(cacheKey, matches, cacheConfig.ttl.matchByTeam, 'medium');
    }

    res.json({
      success: true,
      data: matches,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get matches by date
 */
export async function getMatchesByDate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { date } = req.params;

    const cacheKey = `matches:date:${date}`;
    let matches = await cacheService.get<Match[]>(cacheKey);

    if (!matches) {
      const soccerLive = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
      const tennisLive = await cacheService.get<Match[]>('polling:live-tennis-matches') || [];
      const basketballLive = await cacheService.get<Match[]>('polling:live-basketball-matches') || [];
      const hockeyLive = await cacheService.get<Match[]>('polling:live-hockey-matches') || [];

      const soccerScheduled = await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches');
      const tennisScheduled = await getMatchesWithExtended<Match>('polling:scheduled-tennis-matches');
      const basketballScheduled = await getMatchesWithExtended<Match>('polling:scheduled-basketball-matches');
      const hockeyScheduled = await getMatchesWithExtended<Match>('polling:scheduled-hockey-matches');

      const soccerFinished = await getMatchesWithExtended<Match>('polling:finished-soccer-matches');
      const tennisFinished = await getMatchesWithExtended<Match>('polling:finished-tennis-matches');
      const basketballFinished = await getMatchesWithExtended<Match>('polling:finished-basketball-matches');
      const hockeyFinished = await getMatchesWithExtended<Match>('polling:finished-hockey-matches');

      const seen = new Set<string>();
      const deduped: Match[] = [];
      for (const m of [
        ...soccerLive, ...tennisLive, ...basketballLive, ...hockeyLive,
        ...soccerFinished, ...tennisFinished, ...basketballFinished, ...hockeyFinished,
        ...soccerScheduled, ...tennisScheduled, ...basketballScheduled, ...hockeyScheduled,
      ]) {
        if (!seen.has(m.id)) {
          seen.add(m.id);
          deduped.push(m);
        }
      }

      const allPen = getAllPenalties();
      if (allPen.size > 0) {
        for (const m of deduped) {
          const pen = allPen.get(m.id);
          if (pen && m.sport === 'soccer' && (pen.rtScore.home > 0 || pen.rtScore.away > 0)) {
            (m as any).matchPhase = 'PEN';
            (m as any).penaltyScore = pen.penaltyScore;
            (m as any).homeScore = pen.rtScore.home;
            (m as any).awayScore = pen.rtScore.away;
          }
        }
      }

      const allMatches = fixTennisScores(deduped);
      matches = allMatches.filter(m => m.date.startsWith(date));

      await cacheService.set(cacheKey, matches, cacheConfig.ttl.matchByDate, 'low');
    }

    res.json({
      success: true,
      data: matches,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

const DATE_FETCH_CONFIGS = [
  { sport: 'soccer', apiSport: 'soccer', scheduledParser: parseScheduledSoccerMatches, finishedParser: parseFinishedSoccerMatches },
  { sport: 'tennis', apiSport: 'tennis', scheduledParser: parseScheduledTennisMatches, finishedParser: parseFinishedTennisMatches },
  { sport: 'basketball', apiSport: 'basketball', scheduledParser: parseScheduledBasketballMatches, finishedParser: parseFinishedBasketballMatches },
  { sport: 'hockey', apiSport: 'icehockey', scheduledParser: parseScheduledHockeyMatches, finishedParser: parseFinishedHockeyMatches },
];

export async function getMatchesByDateOnDemand(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { date } = req.params;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ success: false, error: 'Invalid date format. Use YYYY-MM-DD' });
      return;
    }

    const apiDate = date.replace(/-/g, '');

    const now = new Date();
    const todayStr = now.toISOString().substring(0, 10);
    const requestedDate = new Date(date + 'T12:00:00Z');
    const todayNoon = new Date(todayStr + 'T12:00:00Z');
    const diffDays = Math.round((requestedDate.getTime() - todayNoon.getTime()) / (1000 * 60 * 60 * 24));
    const isInPollingRange = Math.abs(diffDays) <= extendedPollingConfig.days;

    if (isInPollingRange) {
      const soccerLive = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
      const tennisLive = await cacheService.get<Match[]>('polling:live-tennis-matches') || [];
      const basketballLive = await cacheService.get<Match[]>('polling:live-basketball-matches') || [];
      const hockeyLive = await cacheService.get<Match[]>('polling:live-hockey-matches') || [];
      const soccerSched = await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches');
      const tennisSched = await getMatchesWithExtended<Match>('polling:scheduled-tennis-matches');
      const basketballSched = await getMatchesWithExtended<Match>('polling:scheduled-basketball-matches');
      const hockeySched = await getMatchesWithExtended<Match>('polling:scheduled-hockey-matches');
      const soccerFin = await getMatchesWithExtended<Match>('polling:finished-soccer-matches');
      const tennisFin = await getMatchesWithExtended<Match>('polling:finished-tennis-matches');
      const basketballFin = await getMatchesWithExtended<Match>('polling:finished-basketball-matches');
      const hockeyFin = await getMatchesWithExtended<Match>('polling:finished-hockey-matches');

      const seen = new Set<string>();
      const scheduled: Match[] = [];
      const finished: Match[] = [];
      const live: Match[] = [];

      for (const m of [...soccerLive, ...tennisLive, ...basketballLive, ...hockeyLive]) {
        if (!seen.has(m.id) && m.date.startsWith(date)) { seen.add(m.id); live.push(m); }
      }
      for (const m of [...soccerFin, ...tennisFin, ...basketballFin, ...hockeyFin]) {
        if (!seen.has(m.id) && m.date.startsWith(date)) { seen.add(m.id); finished.push(m); }
      }
      for (const m of [...soccerSched, ...tennisSched, ...basketballSched, ...hockeySched]) {
        if (!seen.has(m.id) && m.date.startsWith(date)) { seen.add(m.id); scheduled.push(m); }
      }

      const hasSoccerFinished = finished.some(m => m.sport === 'soccer');
      const isPastDate = date < todayStr || (date === todayStr && new Date().getUTCHours() >= 12);
      const needsOnDemandFallback = !hasSoccerFinished && isPastDate;
      if (needsOnDemandFallback) {
        const onDemandCacheKey = `matches:ondemand:${apiDate}`;
        let onDemandData = await cacheService.get<{ scheduled: Match[]; finished: Match[] }>(onDemandCacheKey);
        if (!onDemandData) {
          const apiClient = getApiClient();
          const odScheduled: Match[] = [];
          const odFinished: Match[] = [];
          await Promise.all(
            DATE_FETCH_CONFIGS.map(async (cfg) => {
              const [schedRes, finRes] = await Promise.allSettled([
                apiClient.get(`?task=predata&sport=${cfg.apiSport}&day=${apiDate}`).then(d => cfg.scheduledParser(d)),
                apiClient.get(`?task=enddata&sport=${cfg.apiSport}&day=${apiDate}`).then(d => cfg.finishedParser(d)),
              ]);
              if (schedRes.status === 'fulfilled' && Array.isArray(schedRes.value)) odScheduled.push(...schedRes.value);
              if (finRes.status === 'fulfilled' && Array.isArray(finRes.value)) odFinished.push(...finRes.value);
            })
          );
          onDemandData = { scheduled: odScheduled, finished: odFinished };
          await cacheService.set(onDemandCacheKey, onDemandData, 300, 'low');
        }
        for (const m of onDemandData.finished) {
          if (!seen.has(m.id)) { seen.add(m.id); finished.push(m); }
        }
        for (const m of onDemandData.scheduled) {
          if (!seen.has(m.id)) { seen.add(m.id); scheduled.push(m); }
        }
      }

      const result = { scheduled: fixTennisScores(scheduled), finished: fixTennisScores(finished), live: fixTennisScores(live) };
      res.json({ success: true, data: result, timestamp: new Date().toISOString() });
      return;
    }

    const cacheKey = `matches:ondemand:${apiDate}`;
    const cached = await cacheService.get<{ scheduled: Match[]; finished: Match[] }>(cacheKey);

    if (cached) {
      res.json({ success: true, data: cached, timestamp: new Date().toISOString() });
      return;
    }

    const apiClient = getApiClient();
    const allScheduled: Match[] = [];
    const allFinished: Match[] = [];

    await Promise.all(
      DATE_FETCH_CONFIGS.map(async (cfg) => {
        const [schedRes, finRes] = await Promise.allSettled([
          apiClient.get(`?task=predata&sport=${cfg.apiSport}&day=${apiDate}`).then(d => cfg.scheduledParser(d)),
          apiClient.get(`?task=enddata&sport=${cfg.apiSport}&day=${apiDate}`).then(d => cfg.finishedParser(d)),
        ]);
        if (schedRes.status === 'fulfilled' && Array.isArray(schedRes.value)) {
          allScheduled.push(...schedRes.value);
        }
        if (finRes.status === 'fulfilled' && Array.isArray(finRes.value)) {
          allFinished.push(...finRes.value);
        }
      })
    );

    const result = { scheduled: allScheduled, finished: fixTennisScores(allFinished) };
    await cacheService.set(cacheKey, result, 300, 'low');

    res.json({ success: true, data: result, timestamp: new Date().toISOString() });
  } catch (error) {
    next(error);
  }
}

// Cache TTLs for match details components
const STATIC_DATA_TTL = 3600;      // 1 hour - h2h, lineup, table don't change during match
const STATIC_DATA_TTL_FINISHED = 86400; // 24h - finished match data is immutable
const EVENTS_TTL_LIVE = 30;        // 30s for live match events (will be popularity-based later)
const EVENTS_TTL_DEFAULT = 300;    // 5 min for non-live matches
const EVENTS_TTL_FINISHED = 86400; // 24h - finished match events are immutable

/**
 * Get detailed match information including events, statistics, and odds
 *
 * Architecture:
 * - STATIC DATA (h2h, lineup, table): Cached for 1 hour - doesn't change during match
 * - LIVE STATS: Read from polling cache (updated every few seconds)
 * - EVENTS: Fetched separately with shorter cache for live matches
 */

// In-flight dedup for match details — concurrent requests for the same match share one fetch
const detailsFetchInProgress = new Map<string, Promise<{ matchDetails: MatchDetails }>>();

export async function getMatchDetails(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;

    // Check caches first — if both hit, skip dedup entirely
    const staticCached = await cacheService.get(`match:static:${id}`);
    const eventsCached = await cacheService.get(`match:events:${id}`);

    let result: { matchDetails: MatchDetails };

    if (staticCached && eventsCached) {
      // Both cached — build response directly
      result = await fetchAndBuildMatchDetails(id, staticCached, eventsCached);
    } else {
      // Need API calls — deduplicate concurrent requests
      let inflight = detailsFetchInProgress.get(id);
      if (!inflight) {
        inflight = fetchAndBuildMatchDetails(id, staticCached, eventsCached);
        detailsFetchInProgress.set(id, inflight);
        inflight.finally(() => detailsFetchInProgress.delete(id));
      }
      result = await inflight;
    }

    res.json({
      success: true,
      data: result.matchDetails,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('Error fetching match details:', error);
    next(error);
  }
}

async function fetchAndBuildMatchDetails(
  id: string,
  staticCached: any,
  eventsCached: any
): Promise<{ matchDetails: MatchDetails }> {
  const apiClient = getApiClient();

  // Check if this is a live match by looking in polling cache
  const liveStatsMatch = await findMatchInPollingCache(id);
  const isLiveMatch = liveStatsMatch?.status === 'live';

  // Fetch static data and events in parallel
  // Both pipelines call getOnce(eventdata) independently — getOnce() deduplicates
  // so only one actual API call is made, while h2h/lineup/table start immediately
  const isFinished = liveStatsMatch?.status === 'finished';
  const cachedLeagueId = liveStatsMatch?.leagueId;
  const cachedSport = liveStatsMatch?.sport === 'icehockey' ? 'icehockey' : (liveStatsMatch?.sport || 'soccer');
  const [staticData, eventsData] = await Promise.all([
    getOrFetchStaticData(id, apiClient, undefined, cachedLeagueId, isFinished, cachedSport),
    getOrFetchEvents(id, apiClient, isLiveMatch, undefined, isFinished),
  ]);

  if (!staticData) {
    throw new NotFoundError('Match details not found');
  }

  // Build the match details response
  let matchDetails: MatchDetails;

  if (isLiveMatch && liveStatsMatch) {
    matchDetails = buildLiveMatchDetails(liveStatsMatch, staticData, eventsData);
  } else {
    matchDetails = buildMatchDetails(staticData, eventsData);
  }

  reconcileEventsWithLineup(matchDetails);

  return { matchDetails };
}

function reconcileEventsWithLineup(matchDetails: MatchDetails): void {
  if (!matchDetails.lineup || !matchDetails.events) return;

  const allHome = [
    ...(matchDetails.lineup.home?.starting || []),
    ...(matchDetails.lineup.home?.substitutes || []),
  ];
  const allAway = [
    ...(matchDetails.lineup.away?.starting || []),
    ...(matchDetails.lineup.away?.substitutes || []),
  ];

  const cleanScorerName = (name: string): string => {
    return name
      .replace(/\s*(Пеналти|Пенальти|пеналти|Penalty|пен\.?)\s*/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const findPlayerMatch = (name: string, players: LineupPlayer[]): LineupPlayer | undefined => {
    const cleaned = cleanScorerName(name).toLowerCase();
    if (!cleaned) return undefined;

    for (const p of players) {
      if (p.name.toLowerCase() === cleaned) return p;
    }

    for (const p of players) {
      if (p.name.toLowerCase().includes(cleaned) || cleaned.includes(p.name.toLowerCase())) return p;
    }

    const scorerWords = cleaned.split(/\s+/).filter(w => w.length >= 2);
    for (const p of players) {
      const playerWords = p.name.toLowerCase().split(/\s+/);
      for (const sw of scorerWords) {
        for (const pw of playerWords) {
          if (pw.length >= 3 && sw.length >= 3 && (pw.includes(sw) || sw.includes(pw))) return p;
        }
      }
    }

    for (const p of players) {
      if (p.nameAliases) {
        for (const alias of p.nameAliases) {
          const alLower = alias.toLowerCase();
          if (alLower === cleaned || alLower.includes(cleaned) || cleaned.includes(alLower)) return p;
          const aliasWords = alLower.split(/\s+/);
          for (const sw of scorerWords) {
            for (const aw of aliasWords) {
              if (aw.length >= 3 && sw.length >= 3 && (aw.includes(sw) || sw.includes(aw))) return p;
            }
          }
        }
      }
    }

    return undefined;
  };

  for (const event of matchDetails.events) {
    if (!event.scorer) continue;

    const homeMatch = findPlayerMatch(event.scorer, allHome);
    const awayMatch = findPlayerMatch(event.scorer, allAway);

    if (homeMatch && !awayMatch) {
      event.scorerPlayerId = homeMatch.id;
      event.team = 'home';
    } else if (awayMatch && !homeMatch) {
      event.scorerPlayerId = awayMatch.id;
      event.team = 'away';
    } else if (homeMatch && awayMatch) {
      if (event.team === 'home') {
        event.scorerPlayerId = homeMatch.id;
      } else if (event.team === 'away') {
        event.scorerPlayerId = awayMatch.id;
      } else {
        event.scorerPlayerId = homeMatch.id;
        event.team = 'home';
      }
    }

    if (event.assist) {
      const assistHome = findPlayerMatch(event.assist, allHome);
      const assistAway = findPlayerMatch(event.assist, allAway);
      if (assistHome && !assistAway) {
        event.assistPlayerId = assistHome.id;
        if (!event.team) event.team = 'home';
      } else if (assistAway && !assistHome) {
        event.assistPlayerId = assistAway.id;
        if (!event.team) event.team = 'away';
      } else if (assistHome && assistAway) {
        if (event.team === 'home') event.assistPlayerId = assistHome.id;
        else if (event.team === 'away') event.assistPlayerId = assistAway.id;
        else event.assistPlayerId = assistHome.id;
      }
    }
  }
}

/**
 * Find a match in any of the polling caches
 */
async function findMatchInPollingCache(matchId: string): Promise<Match | null> {
  // Check live soccer matches (uses livedatasoccerstats endpoint - includes detailed stats)
  const liveSoccer = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
  const liveMatch = liveSoccer.find(m => m.id === matchId);
  if (liveMatch) return liveMatch;

  // Check scheduled and finished (including extended dates)
  const scheduled = await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches');
  const scheduledMatch = scheduled.find(m => m.id === matchId);
  if (scheduledMatch) return scheduledMatch;

  const finished = await getMatchesWithExtended<Match>('polling:finished-soccer-matches');
  const finishedMatch = finished.find(m => m.id === matchId);
  if (finishedMatch) return finishedMatch;

  return null;
}

/**
 * Static data that doesn't change during a match (h2h, lineup, table)
 */
interface StaticMatchData {
  matchInfo: any;        // Basic match info from eventdata
  homeForm?: TeamFormMatch[];
  awayForm?: TeamFormMatch[];
  h2h?: TeamFormMatch[];
  leagueTable?: LeagueTableRow[];
  lineup?: MatchLineup;
  lineupSource?: 'lineup' | 'squad'; // 'lineup' = actual match lineup, 'squad' = team roster fallback
}

/**
 * Get or fetch static match data (h2h, lineup, table)
 * These don't change during the match so we cache them for 1 hour
 */
async function getOrFetchStaticData(
  matchId: string,
  apiClient: ReturnType<typeof getApiClient>,
  prefetchedEventResponse?: any,
  cachedLeagueId?: string,
  isFinished?: boolean,
  sport?: string
): Promise<StaticMatchData | null> {
  const cacheKey = `match:static:${matchId}`;
  let staticData = await cacheService.get<StaticMatchData>(cacheKey);

  if (!staticData) {
    logger.info(`Fetching static data for match ${matchId}`);

    // Fire ALL API calls in a single parallel batch
    // If we have cachedLeagueId from polling cache, tabledata joins the parallel batch
    // Otherwise tabledata fires after eventdata resolves (needs leagueId)
    const parallelCalls: Promise<any>[] = [
      prefetchedEventResponse ? Promise.resolve(prefetchedEventResponse) : apiClient.getOnce<any>(`?task=eventdata&game_id=${matchId}`),
      apiClient.getOnce<any>(`?task=h2h&game_id=${matchId}`).catch(err => {
        logger.warn(`Failed to fetch h2h for game ${matchId}:`, err.message);
        return null;
      }),
      apiClient.getOnce<any>(`?task=lineupdata&game_id=${matchId}`).catch(err => {
        logger.warn(`Failed to fetch lineup for game ${matchId}:`, err.message);
        return null;
      }),
      cachedLeagueId
        ? apiClient.getOnce<any>(`?task=tabledata&league=${cachedLeagueId}`).catch(err => {
            logger.warn(`Failed to fetch tabledata for league ${cachedLeagueId}:`, err.message);
            return null;
          })
        : Promise.resolve(null),
    ];

    const [eventResponse, h2hResponse, lineupResponse, tableResponseFromCache] = await Promise.all(parallelCalls);

    if (!eventResponse.success || !eventResponse.results || eventResponse.results.length === 0) {
      return null;
    }

    const apiMatch = eventResponse.results[0];
    const leagueId = apiMatch.league?.id;

    // If we didn't have cachedLeagueId, fetch tabledata now (sequential fallback)
    const tableResponse = tableResponseFromCache ?? (leagueId && leagueId !== cachedLeagueId
      ? await apiClient.getOnce<any>(`?task=tabledata&league=${leagueId}`).catch(err => {
          logger.warn(`Failed to fetch tabledata for league ${leagueId}:`, err.message);
          return null;
        })
      : null);

    staticData = {
      matchInfo: apiMatch,
    };

    // Add h2h data (team form)
    if (h2hResponse?.success && h2hResponse.results) {
      const homeTeamId = apiMatch.home?.id;
      const awayTeamId = apiMatch.away?.id;

      const rawHome = h2hResponse.results.home || [];
      const rawAway = h2hResponse.results.away || [];
      const rawH2H = h2hResponse.results.h2h || [];
      logger.info(`H2H data for match ${matchId}: home=${rawHome.length}, away=${rawAway.length}, h2h=${rawH2H.length}`);

      const h2hSport = sport === 'icehockey' ? 'icehockey' : (sport || 'soccer');
      staticData.homeForm = transformTeamForm(rawHome, homeTeamId, h2hSport);
      staticData.awayForm = transformTeamForm(rawAway, awayTeamId, h2hSport);
      staticData.h2h = transformH2H(rawH2H, homeTeamId, h2hSport);

      if (staticData.homeForm.length > 0 && homeTeamId) {
        cacheService.set(`team:form:${homeTeamId}`, staticData.homeForm, 1800, 'low').catch(() => {});
      }
      if (staticData.awayForm.length > 0 && awayTeamId) {
        cacheService.set(`team:form:${awayTeamId}`, staticData.awayForm, 1800, 'low').catch(() => {});
      }
    } else {
      logger.warn(`H2H API response missing for match ${matchId}: success=${h2hResponse?.success}, hasResults=${!!h2hResponse?.results}`);
    }

    // Add league table data
    if (tableResponse?.success && tableResponse.results?.overall?.tables?.[0]?.rows) {
      const logoSport = sport === 'icehockey' ? 'icehockey' : (sport || 'soccer');
      staticData.leagueTable = transformLeagueTable(tableResponse.results.overall.tables[0].rows, logoSport);
    }

    // Add lineup data (or squad data as fallback) — only use if match actually has lineup
    const homeTeamId = apiMatch.home?.id;
    const awayTeamId = apiMatch.away?.id;

    if (apiMatch.has_lineup === 1 && lineupResponse?.success && lineupResponse.results) {
      staticData.lineup = transformLineup(lineupResponse.results);
      staticData.lineupSource = 'lineup';

      if (homeTeamId && awayTeamId) {
        try {
          const [homeSquadResponse, awaySquadResponse] = await Promise.all([
            apiClient.getOnce<any>(`?task=squaddata&team=${homeTeamId}`, { timeout: 3000 }).catch(() => null),
            apiClient.getOnce<any>(`?task=squaddata&team=${awayTeamId}`, { timeout: 3000 }).catch(() => null),
          ]);
          const homeSquad = homeSquadResponse ? parseSquadData(homeSquadResponse) : [];
          const awaySquad = awaySquadResponse ? parseSquadData(awaySquadResponse) : [];
          if (homeSquad.length > 0 || awaySquad.length > 0) {
            enrichLineupWithSquad(staticData.lineup, homeSquad, awaySquad);
          }
        } catch (_) {}
      }
    } else {
      if (homeTeamId && awayTeamId) {
        try {
          const [homeSquadResponse, awaySquadResponse] = await Promise.all([
            apiClient.getOnce<any>(`?task=squaddata&team=${homeTeamId}`, { timeout: 3000 }).catch(err => {
              logger.warn(`Failed to fetch squad for home team ${homeTeamId}:`, err.message);
              return null;
            }),
            apiClient.getOnce<any>(`?task=squaddata&team=${awayTeamId}`, { timeout: 3000 }).catch(err => {
              logger.warn(`Failed to fetch squad for away team ${awayTeamId}:`, err.message);
              return null;
            }),
          ]);

          const homeSquad = homeSquadResponse ? parseSquadData(homeSquadResponse) : [];
          const awaySquad = awaySquadResponse ? parseSquadData(awaySquadResponse) : [];

          if (homeSquad.length > 0 || awaySquad.length > 0) {
            staticData.lineup = transformSquadToLineup(homeSquad, awaySquad);
            staticData.lineupSource = 'squad';
            logger.debug(`Using squad data as lineup fallback for match ${matchId} (home: ${homeSquad.length}, away: ${awaySquad.length} players)`);
          }
        } catch (error) {
          logger.warn(`Failed to fetch squad data as lineup fallback for match ${matchId}:`, error);
        }
      }
    }

    const hasH2HData = (staticData.h2h && staticData.h2h.length > 0) ||
                        (staticData.homeForm && staticData.homeForm.length > 0);
    const matchStartTime = apiMatch.time ? parseInt(apiMatch.time) * 1000 : 0;
    const timeUntilStart = matchStartTime ? matchStartTime - Date.now() : Infinity;
    const isPreMatch = timeUntilStart > 0 && timeUntilStart <= 3600000; // within 1 hour
    const hasRealLineup = staticData.lineupSource === 'lineup';

    let cacheTTL: number;
    if (isFinished) {
      cacheTTL = STATIC_DATA_TTL_FINISHED; // 24h — finished match data never changes
    } else if (isPreMatch && !hasRealLineup) {
      cacheTTL = 300; // 5 min — lineup not yet published, check frequently before kickoff
      logger.info(`Match ${matchId} starts in ${Math.round(timeUntilStart / 60000)}min, no lineup yet — TTL 5min`);
    } else if (!hasH2HData && !h2hResponse?.success) {
      cacheTTL = 300; // 5 min — back off when API is struggling
    } else if (staticData.lineupSource === 'squad') {
      cacheTTL = 600;
    } else {
      cacheTTL = STATIC_DATA_TTL;
    }
    await cacheService.set(cacheKey, staticData, cacheTTL, 'medium');
    logger.debug(`Cached static data for match ${matchId} (lineup: ${staticData.lineupSource || 'none'}, TTL: ${cacheTTL}s)`);

    // Broadcast the fresh data via WebSocket (on-demand cache miss)
    broadcastOnCacheMiss('match_details', matchId, staticData);
  }

  return staticData;
}

/**
 * Events data - fetched separately with shorter cache for live matches
 */
interface EventsData {
  events: MatchEvent[];
  scores?: any;
  apiHomeTeam?: string;
  apiAwayTeam?: string;
}

/**
 * Get or fetch events data
 * Live matches have shorter cache TTL for fresher events
 */
async function getOrFetchEvents(
  matchId: string,
  apiClient: ReturnType<typeof getApiClient>,
  isLive: boolean,
  prefetchedEventResponse?: any,
  isFinished?: boolean
): Promise<EventsData> {
  const cacheKey = `match:events:${matchId}`;
  let eventsData = await cacheService.get<EventsData>(cacheKey);

  if (!eventsData) {
    logger.debug(`Fetching events for match ${matchId}`);

    try {
      const eventResponse = prefetchedEventResponse ?? await apiClient.getOnce<any>(`?task=eventdata&game_id=${matchId}`);

      if (eventResponse.success && eventResponse.results?.[0]) {
        const apiMatch = eventResponse.results[0];
        const englishTeamNames = extractEnglishTeamNamesFromEvents(apiMatch.events || [], apiMatch.home?.name || '', apiMatch.away?.name || '');
        const apiHomeName = englishTeamNames.home || apiMatch.home?.name || '';
        const apiAwayName = englishTeamNames.away || apiMatch.away?.name || '';
        const directHomeName = apiMatch.home?.name || '';
        const directAwayName = apiMatch.away?.name || '';
        logger.debug(`EventData team names: direct home="${directHomeName}", away="${directAwayName}", extracted home="${apiHomeName}", away="${apiAwayName}"`);
        eventsData = {
          events: (apiMatch.events || []).map((event: any) => {
            const evText = event.text || '';
            let team: 'home' | 'away' | undefined = undefined;

            const checkTeam = (homeName: string, awayName: string) => {
              const homeIn = homeName && evText.includes(homeName);
              const awayIn = awayName && evText.includes(awayName);
              if (homeIn && !awayIn) return 'home' as const;
              if (awayIn && !homeIn) return 'away' as const;
              if (homeIn && awayIn) {
                return evText.indexOf(homeName) < evText.indexOf(awayName) ? 'home' as const : 'away' as const;
              }
              return undefined;
            };

            team = checkTeam(directHomeName, directAwayName);
            if (!team) {
              team = checkTeam(apiHomeName, apiAwayName);
            }
            if (!team) {
              const parenMatch = evText.match(/\(([^)]+)\)/);
              if (parenMatch) {
                const parenName = parenMatch[1].trim();
                if (parenName === directHomeName || parenName === apiHomeName) team = 'home';
                else if (parenName === directAwayName || parenName === apiAwayName) team = 'away';
              }
            }

            let scorer: string | undefined;
            let assist: string | undefined;
            let eventType: string | undefined;
            const lowerText = evText.toLowerCase();
            const isAssistEvent = lowerText.includes('assist');
            const isGoalEvent = !isAssistEvent && ((lowerText.includes('goal') && !lowerText.includes('own goal') && !lowerText.includes('goal kick')) || lowerText.includes('penalty goal'));
            const isOwnGoalEvent = lowerText.includes('own goal');

            if (isGoalEvent || isOwnGoalEvent) {
              eventType = isOwnGoalEvent ? 'own_goal' : 'goal';
              const allTeamNames = [directHomeName, directAwayName, apiHomeName, apiAwayName].filter(Boolean);
              let cleaned = evText
                .replace(/^\d+(?:\s*\+\s*\d+)?'?\s*[-~]?\s*/, '')
                .replace(/\d+(?:st|nd|rd|th)\s+/gi, '')
                .replace(/\b\d+\s*[-:]\s*\d+\b/g, '')
                .replace(/Own\s+Goal/gi, '')
                .replace(/Penalty\s+Goal/gi, '')
                .replace(/Goal/gi, '')
                .replace(/Header/gi, '')
                .replace(/Left\s+Foot/gi, '')
                .replace(/Right\s+Foot/gi, '')
                .replace(/Shot\s+on\s+Target/gi, '')
                .replace(/Shot\s+off\s+Target/gi, '')
                .replace(/\bShot\b/gi, '');
              for (const tn of allTeamNames) {
                if (tn) cleaned = cleaned.replace(new RegExp(tn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '');
              }

              const assistMatch = cleaned.match(/\(\s*(?:Assist:?\s*)?([^)]+)\)/i);
              if (assistMatch) {
                assist = assistMatch[1].replace(/^Assist:?\s*/i, '').trim();
                cleaned = cleaned.replace(assistMatch[0], '');
              }

              cleaned = cleaned
                .replace(/\([^)]*\)/g, '')
                .replace(/[-~()[\]]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();

              if (cleaned) {
                scorer = cleaned;
              }

              logger.debug(`Goal event parsed: raw="${evText}" scorer="${scorer}" assist="${assist}" team=${team}`);
            }

            return {
              id: event.id,
              text: event.text,
              team,
              ...(scorer && { scorer }),
              ...(assist && { assist }),
              ...(eventType && { eventType }),
            };
          }),
          scores: apiMatch.scores,
          apiHomeTeam: apiHomeName,
          apiAwayTeam: apiAwayName,
        };

        const knownScores = apiMatch.scores || {};
        const knownHT = knownScores['1'] ? { home: parseInt(knownScores['1'].home) || 0, away: parseInt(knownScores['1'].away) || 0 } : null;
        const knownFT = knownScores['2'] ? { home: parseInt(knownScores['2'].home) || 0, away: parseInt(knownScores['2'].away) || 0 } : null;

        const isGoalEvent = (ev: MatchEvent): boolean => {
          const t = ev.text || '';
          return ev.eventType === 'goal' || ev.eventType === 'own_goal' ||
            (/гол/i.test(t) && !/автогол/i.test(t) && !/голевая/i.test(t) && !/гонка/i.test(t)) ||
            (/\bgoal\b/i.test(t) && !/own\s*goal/i.test(t) && !/goal\s*kick/i.test(t));
        };
        const isOwnGoalEvent = (ev: MatchEvent): boolean => {
          const t = ev.text || '';
          return ev.eventType === 'own_goal' || /автогол|own\s*goal/i.test(t);
        };

        let runH = 0, runA = 0;
        for (const ev of eventsData.events) {
          if (!isGoalEvent(ev) && !isOwnGoalEvent(ev)) continue;
          const isOG = isOwnGoalEvent(ev);
          const scoreMatch = (ev.text || '').match(/\b(\d+)\s*[-:]\s*(\d+)\b/);
          if (scoreMatch) {
            const s1 = parseInt(scoreMatch[1], 10);
            const s2 = parseInt(scoreMatch[2], 10);
            if (!ev.team) {
              const homeUpNormal = s1 === runH + 1 && s2 === runA;
              const awayUpNormal = s1 === runH && s2 === runA + 1;
              const homeUpReversed = s2 === runH + 1 && s1 === runA;
              const awayUpReversed = s2 === runH && s1 === runA + 1;

              if (homeUpNormal && !awayUpNormal) {
                ev.team = isOG ? 'away' : 'home';
              } else if (awayUpNormal && !homeUpNormal) {
                ev.team = isOG ? 'home' : 'away';
              } else if (awayUpReversed && !homeUpReversed) {
                ev.team = isOG ? 'home' : 'away';
              } else if (homeUpReversed && !awayUpReversed) {
                ev.team = isOG ? 'away' : 'home';
              }
              if (ev.team) {
                logger.debug(`Score-based team detection: "${ev.text}" => ${ev.team} (running ${runH}-${runA} -> ${s1}-${s2})`);
              }
            }
            if (ev.team === 'home') { if (isOG) runA++; else runH++; }
            else if (ev.team === 'away') { if (isOG) runH++; else runA++; }
            else { runH = Math.max(s1, s2); runA = Math.min(s1, s2); }
          } else if (ev.team) {
            if (ev.team === 'home') { if (isOG) runA++; else runH++; }
            else { if (isOG) runH++; else runA++; }
          }
        }

        const validationScore = knownFT || knownHT;
        if (validationScore && (runH !== validationScore.home || runA !== validationScore.away)) {
          if (runA === validationScore.home && runH === validationScore.away) {
            logger.info(`Flipping all event team assignments: detected ${runH}-${runA} but expected ${validationScore.home}-${validationScore.away}`);
            for (const ev of eventsData.events) {
              if (ev.team === 'home') ev.team = 'away';
              else if (ev.team === 'away') ev.team = 'home';
            }
          }
        }

        if (apiMatch.stats) {
          const cardsCache = getMatchCardsCache();
          const cards: any = {};
          if (apiMatch.stats.redcards) {
            cards.redCards = {
              home: parseInt(apiMatch.stats.redcards[0]) || 0,
              away: parseInt(apiMatch.stats.redcards[1]) || 0,
            };
          }
          if (apiMatch.stats.yellowcards) {
            cards.yellowCards = {
              home: parseInt(apiMatch.stats.yellowcards[0]) || 0,
              away: parseInt(apiMatch.stats.yellowcards[1]) || 0,
            };
          }
          if (cards.redCards || cards.yellowCards) {
            cardsCache.set(matchId, cards);
          }
        }
      } else {
        eventsData = { events: [] };
      }
    } catch (error) {
      logger.warn(`Failed to fetch events for match ${matchId}:`, error);
      eventsData = { events: [] };
    }

    // Cache with appropriate TTL — finished matches are immutable, cache 24h
    const ttl = isLive ? EVENTS_TTL_LIVE : isFinished ? EVENTS_TTL_FINISHED : EVENTS_TTL_DEFAULT;
    await cacheService.set(cacheKey, eventsData, ttl, isLive ? 'high' : 'low');
  }

  return eventsData;
}

/**
 * Extract English team names from event texts.
 * Events have patterns like "(Team Name)" for cards and "- Corner - Team Name" for corners.
 * We find the two most common team names to identify home and away.
 */
function extractEnglishTeamNamesFromEvents(events: any[], apiHome: string, apiAway: string): { home: string; away: string } {
  const teamNameCounts = new Map<string, number>();

  for (const event of events) {
    const text = event.text || '';

    const parenMatches = text.match(/\(([^)]+)\)/g);
    if (parenMatches) {
      for (const match of parenMatches) {
        const name = match.slice(1, -1).trim();
        if (name && !/^\d/.test(name) && !name.includes(':') && name.length > 1) {
          teamNameCounts.set(name, (teamNameCounts.get(name) || 0) + 1);
        }
      }
    }

    const dashMatch = text.match(/- (?:Corner|Throw-?in|Free Kick|Goal Kick|Corner Kick) - (.+?)$/i);
    if (dashMatch) {
      const name = dashMatch[1].trim();
      if (name && name.length > 1) {
        teamNameCounts.set(name, (teamNameCounts.get(name) || 0) + 1);
      }
    }
  }

  const sorted = [...teamNameCounts.entries()]
    .sort((a, b) => b[1] - a[1]);

  if (sorted.length < 2) {
    return { home: sorted[0]?.[0] || '', away: sorted[1]?.[0] || '' };
  }

  const name1 = sorted[0][0];
  const name2 = sorted[1][0];

  const similarity = (a: string, b: string): boolean => {
    if (!a || !b) return false;
    const al = a.toLowerCase();
    const bl = b.toLowerCase();
    if (al.includes(bl) || bl.includes(al)) return true;
    const aWords = al.split(/[\s-]+/).filter(w => w.length >= 3);
    const bWords = bl.split(/[\s-]+/).filter(w => w.length >= 3);
    return aWords.some(w => bWords.includes(w) || bl.includes(w));
  };

  const n1MatchesHome = similarity(name1, apiHome);
  const n1MatchesAway = similarity(name1, apiAway);
  const n2MatchesHome = similarity(name2, apiHome);
  const n2MatchesAway = similarity(name2, apiAway);

  if (n1MatchesHome && n2MatchesAway) return { home: name1, away: name2 };
  if (n1MatchesAway && n2MatchesHome) return { home: name2, away: name1 };
  if (n1MatchesHome) return { home: name1, away: name2 };
  if (n2MatchesHome) return { home: name2, away: name1 };
  if (n1MatchesAway) return { home: name2, away: name1 };
  if (n2MatchesAway) return { home: name1, away: name2 };

  return { home: name1, away: name2 };
}

/**
 * Apply translations to all events in EventsData using match team names.
 * Extracts English team names from event texts and replaces with Russian display names.
 */
function translateEvents(eventsData: EventsData, displayHome: string, displayAway: string): EventsData {
  const nameMap = buildTeamNameMap(eventsData, displayHome, displayAway);
  logger.debug(`Team name map: ${JSON.stringify([...nameMap.entries()])}`);

  return {
    ...eventsData,
    events: eventsData.events.map(event => ({
      ...event,
      text: event.text ? translateEventTextWithMap(event.text, nameMap) : event.text,
      scorer: event.scorer ? transliterateNames(event.scorer) : undefined,
      scorerOriginal: event.scorer || undefined,
      assist: event.assist ? transliterateNames(event.assist) : undefined,
      assistOriginal: event.assist || undefined,
    })),
  };
}

function buildTeamNameMap(eventsData: EventsData, displayHome: string, displayAway: string): Map<string, string> {
  const nameMap = new Map<string, string>();
  const foreignNames: string[] = [];

  for (const event of eventsData.events) {
    const text = event.text || '';

    const parenMatches = text.match(/\(([^)]+)\)/g);
    if (parenMatches) {
      for (const m of parenMatches) {
        const name = m.slice(1, -1).trim();
        if (name && !/^\d/.test(name) && !name.includes(':') && name.length > 2) {
          if (name !== displayHome && name !== displayAway && !foreignNames.includes(name)) {
            foreignNames.push(name);
          }
        }
      }
    }

    const dashMatch = text.match(/[-~]\s*(?:Corner|Throw-?in|Free Kick|Goal Kick|Corner Kick|Угловой|Аут|Штрафной)\s*[-~]\s*(.+?)$/i);
    if (dashMatch) {
      const name = dashMatch[1].trim();
      if (name && name.length > 2 && name !== displayHome && name !== displayAway && !foreignNames.includes(name)) {
        foreignNames.push(name);
      }
    }
  }

  if (foreignNames.length >= 2) {
    const apiHome = eventsData.apiHomeTeam || '';
    const apiAway = eventsData.apiAwayTeam || '';
    const sim = (a: string, b: string): boolean => {
      if (!a || !b) return false;
      const al = a.toLowerCase(), bl = b.toLowerCase();
      if (al.includes(bl) || bl.includes(al)) return true;
      const aw = al.split(/[\s-]+/).filter(w => w.length >= 3);
      const bw = bl.split(/[\s-]+/).filter(w => w.length >= 3);
      return aw.some(w => bw.includes(w) || bl.includes(w));
    };
    const f0Home = sim(foreignNames[0], apiHome);
    const f0Away = sim(foreignNames[0], apiAway);
    const f1Home = sim(foreignNames[1], apiHome);
    const f1Away = sim(foreignNames[1], apiAway);
    if ((f0Home && f1Away) || (f0Home && !f1Home)) {
      nameMap.set(foreignNames[0], displayHome);
      nameMap.set(foreignNames[1], displayAway);
    } else if ((f1Home && f0Away) || (f1Home && !f0Home)) {
      nameMap.set(foreignNames[1], displayHome);
      nameMap.set(foreignNames[0], displayAway);
    } else if (f0Away) {
      nameMap.set(foreignNames[0], displayAway);
      nameMap.set(foreignNames[1], displayHome);
    } else if (f1Away) {
      nameMap.set(foreignNames[1], displayAway);
      nameMap.set(foreignNames[0], displayHome);
    } else {
      nameMap.set(foreignNames[0], displayHome);
      nameMap.set(foreignNames[1], displayAway);
    }
  } else if (foreignNames.length === 1) {
    const apiHome = eventsData.apiHomeTeam || '';
    const apiAway = eventsData.apiAwayTeam || '';
    const al = foreignNames[0].toLowerCase();
    const isAway = apiAway && (al.includes(apiAway.toLowerCase()) || apiAway.toLowerCase().includes(al));
    nameMap.set(foreignNames[0], isAway ? displayAway : displayHome);
  }

  return nameMap;
}

function translateEventTextWithMap(text: string, nameMap: Map<string, string>): string {
  let t = text
    .replace(/~\s*/g, '')
    .trim();

  t = applyEventTranslations(t);

  for (const [eng, rus] of nameMap) {
    const escaped = eng.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    t = t.replace(new RegExp(escaped, 'g'), rus);
  }

  return t;
}

function transliterateNames(text: string): string {
  return text.replace(/\b([A-Za-z][A-Za-z'-]+)\b/g, (match) => {
    return transliterateToRussian(match);
  });
}

function applyEventTranslations(t: string): string {
  t = t
    .replace(/Score\s+After\s+First\s+Half/gi, 'Счёт после 1-го тайма')
    .replace(/Score\s+After\s+Second\s+Half/gi, 'Итоговый счёт')
    .replace(/2nd\s+Half\s+Started/gi, '2-й тайм начался')
    .replace(/1st\s+Half\s+Started/gi, '1-й тайм начался')
    .replace(/2nd\s+Half/gi, '2-й тайм')
    .replace(/1st\s+Half/gi, '1-й тайм')
    .replace(/Half\s*Time/gi, 'Перерыв')
    .replace(/Full\s*Time/gi, 'Конец матча')
    .replace(/Kick\s*Off/gi, 'Начало матча')
    .replace(/Second\s+Yellow\s+Card/gi, '2-я жёлтая карточка')
    .replace(/\d+(?:st|nd|rd|th)\s+Yellow\s+Card/gi, 'Жёлтая карточка')
    .replace(/Yellow\s+Card/gi, 'Жёлтая карточка')
    .replace(/\d+(?:st|nd|rd|th)\s+Red\s+Card/gi, 'Красная карточка')
    .replace(/Red\s+Card/gi, 'Красная карточка')
    .replace(/Own\s+Goal/gi, 'Автогол')
    .replace(/Penalty\s+Goal/gi, 'Гол с пенальти')
    .replace(/Missed\s+Penalty/gi, 'Незабитый пенальти')
    .replace(/Penalty\s+Scored/gi, 'Пенальти забит')
    .replace(/Penalty\s+Missed/gi, 'Пенальти не забит')
    .replace(/Race\s+to\s+(\d+)\s+Corners?/gi, (_, n) => `Гонка до ${n} угловых`)
    .replace(/\d+(?:st|nd|rd|th)\s+Corner/gi, 'Угловой')
    .replace(/Corner\s+Kick/gi, 'Угловой')
    .replace(/Corner/gi, 'Угловой')
    .replace(/Free\s+Kick/gi, 'Штрафной')
    .replace(/Throw[\s-]*[Ii]n/gi, 'Аут')
    .replace(/Goal\s+Kick/gi, 'Удар от ворот')
    .replace(/Offside/gi, 'Офсайд')
    .replace(/Foul/gi, 'Фол')
    .replace(/VAR/g, 'ВАР')
    .replace(/Substitution/gi, 'Замена')
    .replace(/Penalty/gi, 'Пенальти')
    .replace(/Extra\s+Time/gi, 'Доп. время')
    .replace(/Injury/gi, 'Травма')
    .replace(/Dangerous\s+Attack/gi, 'Опасная атака')
    .replace(/Attack/gi, 'Атака')
    .replace(/Shot\s+on\s+Target/gi, 'Удар в створ')
    .replace(/Shot\s+off\s+Target/gi, 'Удар мимо')
    .replace(/\bShot\b/gi, 'Удар')
    .replace(/\d+(?:st|nd|rd|th)\s+Goal/gi, 'Гол')
    .replace(/\d+(?:st|nd|rd|th)\s+Assist/gi, 'Голевая передача')
    .replace(/Goal/gi, 'Гол')
    .replace(/\bHeader\b/gi, 'Удар головой')
    .replace(/\(Assist:\s*/gi, '(Пас: ')
    .replace(/Assist/gi, 'Голевая передача')
    .replace(/\bLeft\s+Foot\b/gi, 'Левая нога')
    .replace(/\bRight\s+Foot\b/gi, 'Правая нога')
    .replace(/\bWin\b/gi, 'Победа')
    .replace(/\bDraw\b/gi, 'Ничья')
    .replace(/\bLoss\b/gi, 'Поражение')
    .replace(/\bStarted\b/gi, 'Начался')
    .replace(/\bEnded\b/gi, 'Завершился');

  t = t.replace(/\[?\]?\)?(?:\s*[-~]\s*)?$/g, '').trim();
  t = t.replace(/\[\s*\]/g, '').replace(/\(\s*\)/g, '');

  t = transliterateNames(t);

  return t;
}

/**
 * Build match details for a LIVE match using fresh stats from polling cache
 */
function buildLiveMatchDetails(
  liveMatch: Match,
  staticData: StaticMatchData,
  eventsData: EventsData
): MatchDetails {
  const apiMatch = staticData.matchInfo;

  const homeTeamStr = typeof liveMatch.homeTeam === 'object' ? (liveMatch.homeTeam as any)?.name || '' : (liveMatch.homeTeam || '');
  const awayTeamStr = typeof liveMatch.awayTeam === 'object' ? (liveMatch.awayTeam as any)?.name || '' : (liveMatch.awayTeam || '');
  const displayHome = homeTeamStr.replace(/\s*\([A-Z]{3}\)$/, '');
  const displayAway = awayTeamStr.replace(/\s*\([A-Z]{3}\)$/, '');
  const translatedEvents = translateEvents(eventsData, displayHome, displayAway);

  // Get half-time, full-time, extra-time, and penalty scores from events data
  let halfTimeScore = undefined;
  let fullTimeScore = undefined;
  let extraTimeScore = undefined;
  let penaltyScore = undefined;

  if (eventsData.scores) {
    if (eventsData.scores['1']) {
      halfTimeScore = {
        home: parseInt(eventsData.scores['1'].home) || 0,
        away: parseInt(eventsData.scores['1'].away) || 0,
      };
    }
    if (eventsData.scores['2']) {
      fullTimeScore = {
        home: parseInt(eventsData.scores['2'].home) || 0,
        away: parseInt(eventsData.scores['2'].away) || 0,
      };
    }
    if (eventsData.scores['3']) {
      extraTimeScore = {
        home: parseInt(eventsData.scores['3'].home) || 0,
        away: parseInt(eventsData.scores['3'].away) || 0,
      };
    }
    if (eventsData.scores['4']) {
      penaltyScore = {
        home: parseInt(eventsData.scores['4'].home) || 0,
        away: parseInt(eventsData.scores['4'].away) || 0,
      };
    }
  }

  if (penaltyScore) {
    const rtScore = extraTimeScore || fullTimeScore || halfTimeScore || { home: 0, away: 0 };
    setMatchPenalty(liveMatch.id, penaltyScore, { home: rtScore.home, away: rtScore.away });
  }

  // Extract venue, referee, managers from static data
  const extra = apiMatch.extra || {};

  let venue: MatchVenue | undefined = undefined;
  if (extra.stadium_data) {
    venue = {
      id: extra.stadium_data.id,
      name: transliterateToRussian(extra.stadium_data.name),
      city: extra.stadium_data.city ? transliterateToRussian(extra.stadium_data.city) : extra.stadium_data.city,
      country: extra.stadium_data.country,
      capacity: extra.stadium_data.capacity,
      googleCoords: extra.stadium_data.googlecoords,
    };
  }

  let referee: MatchReferee | undefined = undefined;
  if (extra.referee) {
    referee = {
      id: extra.referee.id,
      name: transliterateToRussian(extra.referee.name),
      country: extra.referee.cc,
    };
  }

  let homeManager: MatchManager | undefined = undefined;
  let awayManager: MatchManager | undefined = undefined;
  if (extra.home_manager) {
    homeManager = {
      id: extra.home_manager.id,
      name: transliterateToRussian(extra.home_manager.name),
      country: extra.home_manager.cc,
    };
  }
  if (extra.away_manager) {
    awayManager = {
      id: extra.away_manager.id,
      name: transliterateToRussian(extra.away_manager.name),
      country: extra.away_manager.cc,
    };
  }

  return {
    // Use live data from polling cache
    id: liveMatch.id,
    homeTeam: liveMatch.homeTeam,
    awayTeam: liveMatch.awayTeam,
    homeScore: liveMatch.homeScore ?? 0,
    awayScore: liveMatch.awayScore ?? 0,
    league: liveMatch.league,
    leagueId: liveMatch.leagueId,
    country: liveMatch.country || '',
    status: 'live',
    sport: liveMatch.sport || 'soccer',
    date: liveMatch.date,
    time: liveMatch.time,
    homeTeamId: liveMatch.homeTeamId,
    awayTeamId: liveMatch.awayTeamId,
    homeTeamLogo: liveMatch.homeTeamLogo,
    awayTeamLogo: liveMatch.awayTeamLogo,

    // Live data from polling
    liveData: liveMatch.liveData,
    statistics: liveMatch.statistics,

    // Events from separate fetch (translated to Russian)
    events: translatedEvents.events,
    scores: eventsData.scores,
    apiHomeTeam: eventsData.apiHomeTeam,
    apiAwayTeam: eventsData.apiAwayTeam,
    halfTimeScore,
    fullTimeScore,
    extraTimeScore,
    penaltyScore,

    // Static data (cached for 1 hour)
    homeForm: staticData.homeForm,
    awayForm: staticData.awayForm,
    h2h: staticData.h2h,
    leagueTable: staticData.leagueTable,
    lineup: staticData.lineup,
    hasLineup: !!staticData.lineup, // true if we have lineup or squad fallback
    lineupSource: staticData.lineupSource,

    // Extra info from static data
    venue,
    referee,
    homeManager,
    awayManager,
    bet365Id: apiMatch.bet365_id,
    extra: {
      length: extra.length,
      numberOfPeriods: extra.numberofperiods,
      periodLength: extra.periodlength,
      round: extra.round,
    },
  };
}

/**
 * Build match details for SCHEDULED or FINISHED matches
 */
function buildMatchDetails(
  staticData: StaticMatchData,
  eventsData: EventsData
): MatchDetails {
  const matchDetails = transformMatchDetailsFromApi(staticData.matchInfo);

  const homeStr = typeof matchDetails.homeTeam === 'object' ? (matchDetails.homeTeam as any)?.name || '' : (matchDetails.homeTeam || '');
  const awayStr = typeof matchDetails.awayTeam === 'object' ? (matchDetails.awayTeam as any)?.name || '' : (matchDetails.awayTeam || '');
  const displayHome = homeStr.replace(/\s*\([A-Z]{3}\)$/, '');
  const displayAway = awayStr.replace(/\s*\([A-Z]{3}\)$/, '');
  const translatedEvents = translateEvents(eventsData, displayHome, displayAway);

  // Add events (translated to Russian)
  matchDetails.events = translatedEvents.events;
  if (eventsData.scores) {
    matchDetails.scores = eventsData.scores;
  }
  matchDetails.apiHomeTeam = eventsData.apiHomeTeam;
  matchDetails.apiAwayTeam = eventsData.apiAwayTeam;

  // Add static data
  matchDetails.homeForm = staticData.homeForm;
  matchDetails.awayForm = staticData.awayForm;
  matchDetails.h2h = staticData.h2h;
  matchDetails.leagueTable = staticData.leagueTable;
  matchDetails.lineup = staticData.lineup;
  matchDetails.hasLineup = !!staticData.lineup; // true if we have lineup or squad fallback
  matchDetails.lineupSource = staticData.lineupSource;

  return matchDetails;
}

/**
 * Transform API eventdata response to MatchDetails format
 */
function transformMatchDetailsFromApi(apiMatch: any): MatchDetails {
  // Parse scores
  const scores = apiMatch.ss?.split('-') || ['0', '0'];
  let homeScore = parseInt(scores[0]) || 0;
  let awayScore = parseInt(scores[1]) || 0;

  // Determine status
  let status: 'live' | 'finished' | 'scheduled' = 'scheduled';
  if (apiMatch.time_status === '3') {
    status = 'finished';
  } else if (apiMatch.time_status === '1' || apiMatch.time_status === '2') {
    status = 'live';
  }

  // Parse events
  const apiHomeName = apiMatch.home?.name || '';
  const apiAwayName = apiMatch.away?.name || '';
  const events: MatchEvent[] = (apiMatch.events || []).map((event: any) => {
    const evText = event.text || '';
    const homeInText = apiHomeName && evText.includes(apiHomeName);
    const awayInText = apiAwayName && evText.includes(apiAwayName);
    let team: 'home' | 'away' | undefined = undefined;
    if (homeInText && !awayInText) team = 'home';
    else if (awayInText && !homeInText) team = 'away';
    else if (homeInText && awayInText) {
      team = evText.indexOf(apiHomeName) < evText.indexOf(apiAwayName) ? 'home' : 'away';
    }
    return { id: event.id, text: event.text, team };
  });

  // Parse statistics
  const stats = apiMatch.stats || {};
  const extra = apiMatch.extra || {};

  // Get half-time, full-time, extra-time, and penalty scores from events if available
  let halfTimeScore = undefined;
  let fullTimeScore = undefined;
  let extraTimeScore = undefined;
  let penaltyScore = undefined;

  if (apiMatch.scores) {
    if (apiMatch.scores['1']) {
      halfTimeScore = {
        home: parseInt(apiMatch.scores['1'].home) || 0,
        away: parseInt(apiMatch.scores['1'].away) || 0,
      };
    }
    if (apiMatch.scores['2']) {
      fullTimeScore = {
        home: parseInt(apiMatch.scores['2'].home) || 0,
        away: parseInt(apiMatch.scores['2'].away) || 0,
      };
    }
    if (apiMatch.scores['3']) {
      extraTimeScore = {
        home: parseInt(apiMatch.scores['3'].home) || 0,
        away: parseInt(apiMatch.scores['3'].away) || 0,
      };
    }
    if (apiMatch.scores['4']) {
      penaltyScore = {
        home: parseInt(apiMatch.scores['4'].home) || 0,
        away: parseInt(apiMatch.scores['4'].away) || 0,
      };
    }
  }

  if (penaltyScore) {
    const rtScore = extraTimeScore || fullTimeScore || halfTimeScore || { home: 0, away: 0 };
    homeScore = rtScore.home;
    awayScore = rtScore.away;
    setMatchPenalty(apiMatch.id || apiMatch.game_id, penaltyScore, { home: rtScore.home, away: rtScore.away });
  }

  // Extract venue from extra.stadium_data
  let venue: MatchVenue | undefined = undefined;
  if (extra.stadium_data) {
    venue = {
      id: extra.stadium_data.id,
      name: transliterateToRussian(extra.stadium_data.name),
      city: extra.stadium_data.city ? transliterateToRussian(extra.stadium_data.city) : extra.stadium_data.city,
      country: extra.stadium_data.country,
      capacity: extra.stadium_data.capacity,
      googleCoords: extra.stadium_data.googlecoords,
    };
  }

  // Extract referee from extra.referee
  let referee: MatchReferee | undefined = undefined;
  if (extra.referee) {
    referee = {
      id: extra.referee.id,
      name: transliterateToRussian(extra.referee.name),
      country: extra.referee.cc,
    };
  }

  // Extract managers
  let homeManager: MatchManager | undefined = undefined;
  let awayManager: MatchManager | undefined = undefined;
  if (extra.home_manager) {
    homeManager = {
      id: extra.home_manager.id,
      name: transliterateToRussian(extra.home_manager.name),
      country: extra.home_manager.cc,
    };
  }
  if (extra.away_manager) {
    awayManager = {
      id: extra.away_manager.id,
      name: transliterateToRussian(extra.away_manager.name),
      country: extra.away_manager.cc,
    };
  }

  const matchPhase = penaltyScore ? 'PEN' : (extraTimeScore ? 'AET' : undefined);

  const matchDetails: MatchDetails = {
    id: apiMatch.id || apiMatch.game_id,
    homeTeam: apiMatch.home?.name || '',
    awayTeam: apiMatch.away?.name || '',
    homeScore,
    awayScore,
    league: apiMatch.league?.name || '',
    leagueId: apiMatch.league?.id || '',
    country: apiMatch.league?.cc || '',
    status,
    sport: 'soccer',
    date: new Date(parseInt(apiMatch.time) * 1000).toISOString(),
    time: apiMatch.timer || undefined,
    homeTeamId: apiMatch.home?.id,
    awayTeamId: apiMatch.away?.id,
    homeTeamLogo: apiMatch.home?.id ? `https://bookiesapi.com/api/team_img/soccer/${apiMatch.home.id}.png` : undefined,
    awayTeamLogo: apiMatch.away?.id ? `https://bookiesapi.com/api/team_img/soccer/${apiMatch.away.id}.png` : undefined,
    matchPhase,

    // Detailed information
    events,
    scores: apiMatch.scores,
    halfTimeScore,
    fullTimeScore,
    extraTimeScore,
    penaltyScore,
    stats: {
      attacks: stats.attacks,
      corners: stats.corners,
      corner_f: stats.corner_f,
      corner_h: stats.corner_h,
      dangerousAttacks: stats.dangerous_attacks,
      goals: stats.goals,
      offTarget: stats.off_target,
      onTarget: stats.on_target,
      offsides: stats.offsides,
      fouls: stats.fouls,
      goalAttempts: stats.goalattempts,
      saves: stats.saves,
      penalties: stats.penalties,
      redCards: stats.redcards,
      substitutions: stats.substitutions,
      yellowCards: stats.yellowcards,
    },
    extra: {
      length: extra.length,
      numberOfPeriods: extra.numberofperiods,
      periodLength: extra.periodlength,
      round: extra.round,
    },
    hasLineup: apiMatch.has_lineup === 1,
    bet365Id: apiMatch.bet365_id,

    // Venue, referee, and managers
    venue,
    referee,
    homeManager,
    awayManager,

    liveData: (stats.redcards || stats.yellowcards || status === 'live') ? {
      currentMinute: status === 'live' ? (apiMatch.timer?.tm ?? (apiMatch.timer ? parseInt(String(apiMatch.timer).split(':')[0]) : undefined)) : undefined,
      corners: stats.corners ? { home: parseInt(stats.corners[0]), away: parseInt(stats.corners[1]) } : undefined,
      offsides: stats.offsides ? { home: parseInt(stats.offsides[0]), away: parseInt(stats.offsides[1]) } : undefined,
      fouls: stats.fouls ? { home: parseInt(stats.fouls[0]), away: parseInt(stats.fouls[1]) } : undefined,
      goalAttempts: stats.goalattempts ? { home: parseInt(stats.goalattempts[0]), away: parseInt(stats.goalattempts[1]) } : undefined,
      saves: stats.saves ? { home: parseInt(stats.saves[0]), away: parseInt(stats.saves[1]) } : undefined,
      yellowCards: stats.yellowcards ? { home: parseInt(stats.yellowcards[0]), away: parseInt(stats.yellowcards[1]) } : undefined,
      redCards: stats.redcards ? { home: parseInt(stats.redcards[0]), away: parseInt(stats.redcards[1]) } : undefined,
    } : undefined,

    // Statistics for consistency
    statistics: {
      shotsOnTarget: stats.on_target ? { home: parseInt(stats.on_target[0]), away: parseInt(stats.on_target[1]) } : undefined,
      shotsOffTarget: stats.off_target ? { home: parseInt(stats.off_target[0]), away: parseInt(stats.off_target[1]) } : undefined,
      attacks: stats.attacks ? { home: parseInt(stats.attacks[0]), away: parseInt(stats.attacks[1]) } : undefined,
      dangerousAttacks: stats.dangerous_attacks ? { home: parseInt(stats.dangerous_attacks[0]), away: parseInt(stats.dangerous_attacks[1]) } : undefined,
    },
  };

  return matchDetails;
}

/**
 * Transform h2h home/away results to TeamFormMatch array
 */
export function transformTeamForm(matches: any[], teamId: string, sport: string = 'soccer'): TeamFormMatch[] {
  return matches.slice(0, 10).map((m: any) => {
    const isHome = String(m.home?.id) === String(teamId);
    const homeScore = parseInt(m.ss?.split('-')[0] || '0') || 0;
    const awayScore = parseInt(m.ss?.split('-')[1] || '0') || 0;

    let result: 'W' | 'D' | 'L' = 'D';
    if (isHome) {
      if (homeScore > awayScore) result = 'W';
      else if (homeScore < awayScore) result = 'L';
    } else {
      if (awayScore > homeScore) result = 'W';
      else if (awayScore < homeScore) result = 'L';
    }

    return {
      id: m.id,
      date: new Date(parseInt(m.time) * 1000).toISOString(),
      homeTeam: m.home?.name || '',
      awayTeam: m.away?.name || '',
      homeTeamId: m.home?.id || '',
      awayTeamId: m.away?.id || '',
      homeScore,
      awayScore,
      isHome,
      result,
      league: m.league?.name,
      sport,
    };
  });
}

/**
 * Transform h2h history to TeamFormMatch array
 */
function transformH2H(matches: any[], homeTeamId: string, sport: string = 'soccer'): TeamFormMatch[] {
  return matches.slice(0, 10).map((m: any) => {
    const isHome = String(m.home?.id) === String(homeTeamId);
    const homeScore = parseInt(m.ss?.split('-')[0] || '0') || 0;
    const awayScore = parseInt(m.ss?.split('-')[1] || '0') || 0;

    let result: 'W' | 'D' | 'L' = 'D';
    if (isHome) {
      if (homeScore > awayScore) result = 'W';
      else if (homeScore < awayScore) result = 'L';
    } else {
      if (awayScore > homeScore) result = 'W';
      else if (awayScore < homeScore) result = 'L';
    }

    return {
      id: m.id,
      date: new Date(parseInt(m.time) * 1000).toISOString(),
      homeTeam: m.home?.name || '',
      awayTeam: m.away?.name || '',
      homeTeamId: m.home?.id || '',
      awayTeamId: m.away?.id || '',
      homeScore,
      awayScore,
      isHome,
      result,
      league: m.league?.name,
      sport,
    };
  });
}

/**
 * Transform tabledata rows to LeagueTableRow array
 */
function transformLeagueTable(rows: any[], sport: string = 'soccer'): LeagueTableRow[] {
  return rows.map((row: any) => ({
    position: parseInt(row.pos) || 0,
    teamId: row.team?.id || '',
    teamName: row.team?.name || '',
    teamLogo: row.team?.image_id || row.team?.id,
    teamLogoUrl: row.team?.id ? `https://bookiesapi.com/api/team_img/${sport}/${row.team.id}.png` : undefined,
    played: parseInt(row.win || '0') + parseInt(row.draw || '0') + parseInt(row.loss || '0'),
    won: parseInt(row.win) || 0,
    drawn: parseInt(row.draw) || 0,
    lost: parseInt(row.loss) || 0,
    goalsFor: parseInt(row.goalsfor) || 0,
    goalsAgainst: parseInt(row.goalsagainst) || 0,
    goalDifference: parseInt(row.goalDiffTotal) || 0,
    points: parseInt(row.points) || 0,
    promotion: row.promotion ? {
      name: row.promotion.name,
      shortName: row.promotion.shortname,
    } : undefined,
  }));
}

/**
 * Transform lineup data to MatchLineup format
 */
function transformLineup(lineupData: any): MatchLineup {
  const transformPlayers = (players: any[]): LineupPlayer[] => {
    return (players || []).map((p: any) => {
      const rawName = p.player?.name || '';
      const translitName = transliterateToRussian(rawName);
      const aliases: string[] = [];
      if (rawName && rawName !== translitName) {
        aliases.push(rawName);
      }
      const parts = rawName.split(/\s+/);
      for (const part of parts) {
        if (part.length >= 2) {
          if (/[a-zA-Z]/.test(part)) {
            const tr = transliterateToRussian(part);
            if (tr && !aliases.includes(tr) && tr.toLowerCase() !== translitName.toLowerCase()) aliases.push(tr);
            if (!aliases.includes(part)) aliases.push(part);
          }
        }
      }
      return {
        id: p.player?.id || '',
        name: translitName,
        ...(aliases.length > 0 ? { nameAliases: aliases } : {}),
        position: p.pos,
        shirtNumber: p.shirtnumber,
        country: p.player?.cc,
      };
    });
  };

  return {
    home: {
      starting: transformPlayers(lineupData.home?.startinglineup),
      substitutes: transformPlayers(lineupData.home?.substitutes),
    },
    away: {
      starting: transformPlayers(lineupData.away?.startinglineup),
      substitutes: transformPlayers(lineupData.away?.substitutes),
    },
  };
}

function enrichLineupWithSquad(lineup: MatchLineup, homeSquad: SquadPlayer[], awaySquad: SquadPlayer[]): void {
  const enrichPlayers = (players: LineupPlayer[], squad: SquadPlayer[]) => {
    const squadMap = new Map(squad.map(p => [p.id, p]));
    for (const player of players) {
      const sq = squadMap.get(player.id);
      if (sq) {
        player.birthdate = sq.birthdate;
        player.height = sq.height;
        player.weight = sq.weight;
        player.foot = sq.foot;
        player.marketValue = sq.marketValue;
        player.memberSince = sq.memberSince;
        player.stats = sq.stats;
        if (!player.nameAliases) player.nameAliases = [];
        if (sq.name && sq.name.toLowerCase() !== player.name.toLowerCase()) {
          if (!player.nameAliases.some(a => a.toLowerCase() === sq.name.toLowerCase())) {
            player.nameAliases.push(sq.name);
          }
        }
        if (sq.nameOriginal) {
          if (!player.nameAliases.some(a => a.toLowerCase() === sq.nameOriginal!.toLowerCase())) {
            player.nameAliases.push(sq.nameOriginal);
          }
          const origParts = sq.nameOriginal.split(/\s+/);
          for (const part of origParts) {
            if (part.length >= 2 && !player.nameAliases.some(a => a.toLowerCase() === part.toLowerCase())) {
              player.nameAliases.push(part);
            }
            const tr = transliterateToRussian(part);
            if (tr && tr !== part && !player.nameAliases.some(a => a.toLowerCase() === tr.toLowerCase())) {
              player.nameAliases.push(tr);
            }
          }
        }
        if (player.nameAliases.length === 0) delete player.nameAliases;
      }
    }
  };
  enrichPlayers(lineup.home.starting, homeSquad);
  enrichPlayers(lineup.home.substitutes, homeSquad);
  enrichPlayers(lineup.away.starting, awaySquad);
  enrichPlayers(lineup.away.substitutes, awaySquad);
}

/**
 * Transform squad data to MatchLineup format (fallback when lineup is unavailable)
 * Groups players by position: Goalkeepers, Defenders, Midfielders, Forwards
 */
function transformSquadToLineup(homeSquad: SquadPlayer[], awaySquad: SquadPlayer[]): MatchLineup {
  const transformSquadPlayers = (squad: SquadPlayer[]): LineupPlayer[] => {
    const positionOrder: Record<string, number> = {
      'Goalkeeper': 1,
      'Defender': 2,
      'Midfielder': 3,
      'Forward': 4,
    };

    return squad
      .sort((a, b) => {
        const orderA = positionOrder[a.position || ''] || 5;
        const orderB = positionOrder[b.position || ''] || 5;
        return orderA - orderB;
      })
      .map((p: SquadPlayer): LineupPlayer => ({
        id: p.id,
        name: transliterateToRussian(p.name),
        position: p.position,
        shirtNumber: p.shirtNumber,
        country: p.country,
        birthdate: p.birthdate,
        height: p.height,
        weight: p.weight,
        foot: p.foot,
        marketValue: p.marketValue,
        memberSince: p.memberSince,
        stats: p.stats,
      }));
  };

  return {
    home: {
      starting: transformSquadPlayers(homeSquad),
      substitutes: [],
    },
    away: {
      starting: transformSquadPlayers(awaySquad),
      substitutes: [],
    },
  };
}

export async function getMatchOdds(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const cacheService = getCacheService();
    const cacheKey = `match:odds:${id}`;
    const prematchCacheKey = `match:odds:prematch:${id}`;

    const cached = await cacheService.get<any>(cacheKey);
    if (cached) {
      res.json({ success: true, data: cached });
      return;
    }

    const apiClient = getApiClient();

    let oddsData: any = null;
    try {
      oddsData = await apiClient.getOnce<any>(`?task=odds&game_id=${id}`);
    } catch (err) {
      logger.debug(`Odds fetch failed for game_id=${id}`);
    }

    const parsed = parseBookiesOdds(oddsData);

    const hasBookmakers = parsed.bookmakers && parsed.bookmakers.length > 0;

    if (hasBookmakers) {
      await cacheService.set(prematchCacheKey, parsed, 86400);
      await cacheService.set(cacheKey, parsed, 300);
      res.json({ success: true, data: parsed });
    } else {
      const prematchCached = await cacheService.get<any>(prematchCacheKey);
      if (prematchCached) {
        prematchCached.fromPrematch = true;
        await cacheService.set(cacheKey, prematchCached, 300);
        res.json({ success: true, data: prematchCached });
      } else {
        await cacheService.set(cacheKey, parsed, 120);
        res.json({ success: true, data: parsed });
      }
    }
  } catch (error) {
    logger.error('Error fetching match odds:', error);
    next(error);
  }
}

interface BookieOdds {
  name: string;
  home: number | null;
  draw: number | null;
  away: number | null;
  handicap: string | null;
  handicapHome: number | null;
  handicapAway: number | null;
  totalLine: string | null;
  over: number | null;
  under: number | null;
}

export function parseBookiesOdds(data: any): any {
  if (!data?.odds) {
    return { bookmakers: [] };
  }

  const bookmakers: BookieOdds[] = [];

  for (const [name, bookieData] of Object.entries(data.odds)) {
    const bookie = bookieData as any;
    const pm = bookie?.prematch;
    const live = bookie?.live;
    const end = bookie?.end;
    const source = (pm && Array.isArray(pm) && pm.length >= 1) ? pm
                 : (live && Array.isArray(live) && live.length >= 1) ? live
                 : (end && Array.isArray(end) && end.length >= 1) ? end
                 : null;
    if (!source) continue;

    const p1x2 = source[0];
    const handicapData = source[1];
    const totalsData = source[2];

    const home = p1x2?.home_od ? parseFloat(p1x2.home_od) : null;
    const draw = p1x2?.draw_od ? parseFloat(p1x2.draw_od) : null;
    const away = p1x2?.away_od ? parseFloat(p1x2.away_od) : null;

    if (!home && !away) continue;

    bookmakers.push({
      name,
      home,
      draw,
      away,
      handicap: handicapData?.handicap || null,
      handicapHome: handicapData?.home_od ? parseFloat(handicapData.home_od) : null,
      handicapAway: handicapData?.away_od ? parseFloat(handicapData.away_od) : null,
      totalLine: totalsData?.handicap || null,
      over: totalsData?.over_od ? parseFloat(totalsData.over_od) : null,
      under: totalsData?.under_od ? parseFloat(totalsData.under_od) : null,
    });
  }

  const priority = ['Bet365', '1XBet', 'FonBet', 'Marathonbet', 'PinnacleSports', 'WilliamHill', 'BWin', 'UniBet', 'Betsson', 'Ladbrokes'];
  bookmakers.sort((a, b) => {
    const ia = priority.indexOf(a.name);
    const ib = priority.indexOf(b.name);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.name.localeCompare(b.name);
  });

  return { bookmakers };
}

export async function enableMatchCorrection(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { matchId } = req.params;
    if (!matchId) {
      res.status(400).json({ success: false, message: 'matchId is required' });
      return;
    }
    const result = enableCorrectionMode(matchId);
    res.json({ success: result.success, message: result.message });
  } catch (error) {
    next(error);
  }
}

export async function applyMatchCorrection(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { matchId } = req.params;
    const { rawScore, gamePoints } = req.body;
    if (!matchId || !rawScore) {
      res.status(400).json({ success: false, message: 'matchId and rawScore are required' });
      return;
    }
    const result = applyCorrectionScore(matchId, rawScore, gamePoints);
    res.json({
      success: result.success,
      message: result.message,
      before: result.before ? { rawScore: result.before.rawScore, gamePoints: result.before.gamePoints } : undefined,
      after: result.after ? { rawScore: result.after.rawScore, gamePoints: result.after.gamePoints } : undefined,
    });
  } catch (error) {
    next(error);
  }
}
