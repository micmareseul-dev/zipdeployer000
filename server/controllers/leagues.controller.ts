import { Request, Response, NextFunction } from 'express';
import { getCacheService } from '../services/cache.service.js';
import { getApiClient } from '../services/api-client.service.js';
import { cacheConfig } from '../config/index.js';
import { League, LeagueDetails, LeagueTableRow, LeagueTopPlayer, LeagueSeason, Match, GroupStandings } from '../../shared/types/index.js';
import { getMatchesWithExtended } from '../utils/cache-helpers.js';
import { NotFoundError } from '../utils/errors.js';
import { broadcastOnCacheMiss } from '../utils/broadcast.js';
import { getMatchPenaltyPersistent, setMatchPenalty, parsePeriodScore } from '../services/parsers.js';
import logger from '../utils/logger.js';

const cacheService = getCacheService();

const STATIC_TO_API_ID: Record<string, string> = {
  'static_ru_1': '153', 'static_ru_2': '58', 'static_ru_5': '1268',
  'static_gb_1': '94', 'static_gb_2': '880', 'static_gb_5': '523',
  'static_es_1': '38223', 'static_es_3': '527',
  'static_de_1': '123', 'static_de_3': '916',
  'static_it_1': '199', 'static_it_3': '921',
  'static_fr_1': '99', 'static_fr_3': '103',
  'static_nl_1': '66', 'static_pt_1': '172', 'static_be_1': '95',
  'static_tr_1': '901', 'static_dk_1': '39111', 'static_ch_1': '49',
  'static_at_1': '74', 'static_pl_1': '166', 'static_cz_1': '125',
  'static_hr_1': '39163', 'static_rs_1': '30613', 'static_gr_1': '175',
  'static_ua_1': '910', 'static_ro_1': '2780', 'static_il_1': '203',
  'static_se_1': '230', 'static_no_1': '880',
  'static_br_1': '155', 'static_ar_1': '26549', 'static_co_1': '254',
  'static_mx_1': '242', 'static_jp_1': '895',
};

async function resolveLeagueId(id: string): Promise<string> {
  if (STATIC_TO_API_ID[id]) return STATIC_TO_API_ID[id];
  if (!id.startsWith('static_')) return id;
  const leagues = await cacheService.get<League[]>('data:leagues') || [];
  const staticLeague = leagues.find(l => l.id === id);
  if (!staticLeague) return id;
  const realLeague = leagues.find(l =>
    !String(l.id).startsWith('static_') &&
    l.country === staticLeague.country &&
    (l.name.toLowerCase().includes(staticLeague.name.toLowerCase()) ||
     staticLeague.name.toLowerCase().includes(l.name.toLowerCase()))
  );
  if (realLeague) {
    logger.info(`Resolved static league ${id} -> ${realLeague.id} (${realLeague.name})`);
    return String(realLeague.id);
  }
  return id;
}

/**
 * Get league details by ID
 * Returns standings, top scorers, top assists from tabledata and leagueinfodata API
 */
export async function getLeagueById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = await resolveLeagueId(req.params.id);
    const apiClient = getApiClient();

    // Check cache first
    const cacheKey = `league:details:${id}`;
    let leagueDetails = await cacheService.get<LeagueDetails>(cacheKey);

    if (!leagueDetails) {
      logger.info(`Fetching league details for ${id}`);

      // Fetch tabledata and leagueinfodata in parallel
      const [tableResponse, infoResponse] = await Promise.all([
        apiClient.get<any>(`?task=tabledata&league=${id}`).catch(err => {
          logger.warn(`Failed to fetch tabledata for league ${id}:`, err.message);
          return null;
        }),
        apiClient.get<any>(`?task=leagueinfodata&league=${id}`).catch(err => {
          logger.warn(`Failed to fetch leagueinfodata for league ${id}:`, err.message);
          return null;
        }),
      ]);

      // Check if we got any data
      if (!tableResponse?.success && !infoResponse?.success) {
        throw new NotFoundError('League not found');
      }

      // Parse season info from tabledata
      const seasonData = tableResponse?.results?.season;
      const allTables = tableResponse?.results?.overall?.tables || [];
      const tableData = allTables[0];

      const season: LeagueSeason | undefined = seasonData ? {
        name: seasonData.name || tableData?.name,
        startTime: seasonData.start_time ? new Date(parseInt(seasonData.start_time) * 1000).toISOString() : undefined,
        endTime: seasonData.end_time ? new Date(parseInt(seasonData.end_time) * 1000).toISOString() : undefined,
        currentRound: tableData?.currentround ? parseInt(tableData.currentround) : undefined,
        maxRounds: tableData?.maxrounds ? parseInt(tableData.maxrounds) : undefined,
        hasTopGoals: seasonData.has_topgoals === '1',
        hasLeagueTable: seasonData.has_leaguetable === '1',
        hasLineups: seasonData.has_lineups === '1',
      } : undefined;

      const sport = await detectLeagueSport(id);

      // Parse standings from tabledata
      const standings: LeagueTableRow[] = tableData?.rows
        ? transformLeagueTable(tableData.rows, sport)
        : [];

      // Parse group standings when multiple tables exist (e.g. Copa Libertadores groups)
      const groupStandings: GroupStandings[] = allTables.length > 1
        ? allTables.map((table: any) => {
            let groupName = table.name || '';
            const groupMatch = groupName.match(/Group\s+([A-Z])/i) || groupName.match(/Группа\s+([A-Я])/i);
            if (groupMatch) {
              groupName = `Группа ${groupMatch[1]}`;
            } else if (groupName.includes(',')) {
              groupName = groupName.split(',').pop()?.trim() || groupName;
            }
            return {
              groupName,
              rows: table.rows ? transformLeagueTable(table.rows, sport) : [],
            };
          }).filter((g: GroupStandings) => g.rows.length > 0)
            .sort((a: GroupStandings, b: GroupStandings) => a.groupName.localeCompare(b.groupName))
        : [];

      // Get league name and country from standings or API
      const firstTeam = tableData?.rows?.[0] || allTables[0]?.rows?.[0];
      const leagueName = tableData?.name || allTables[0]?.name?.split(',')[0]?.trim() || seasonData?.name || `League ${id}`;
      const leagueCountry = firstTeam?.team?.cc || '';

      // Parse top scorers from leagueinfodata
      const topScorers: LeagueTopPlayer[] = infoResponse?.results?.topgoals
        ? transformTopPlayers(infoResponse.results.topgoals, 'goals', sport)
        : [];

      // Parse top assists from leagueinfodata
      const topAssists: LeagueTopPlayer[] = infoResponse?.results?.topassists
        ? transformTopPlayers(infoResponse.results.topassists, 'assists', sport)
        : [];

      // Parse top cards from leagueinfodata
      const topCards: LeagueTopPlayer[] = infoResponse?.results?.topcards
        ? transformTopPlayers(infoResponse.results.topcards, 'cards', sport)
        : [];

      // Get recent matches for this league from polling cache
      const matches = await getLeagueMatches(id);

      leagueDetails = {
        id,
        name: leagueName,
        country: leagueCountry ? getCountryName(leagueCountry) : undefined,
        countryCode: leagueCountry || undefined,
        season,
        standings,
        ...(groupStandings.length > 0 ? { groupStandings } : {}),
        topScorers,
        topAssists,
        topCards,
        matches,
      };

      // Cache league details
      await cacheService.set(cacheKey, leagueDetails, cacheConfig.ttl.leagueDetails, 'medium');
      logger.debug(`Cached league details for ${id}`);

      // Broadcast the fresh data via WebSocket (on-demand cache miss)
      broadcastOnCacheMiss('league', id, leagueDetails);
    }

    res.json({
      success: true,
      data: leagueDetails,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get all leagues from cache (extracted from match data)
 */
export async function getLeagues(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { limit = '50', offset = '0', search, country } = req.query;

    let leagues = await cacheService.get<League[]>('data:leagues') || [];

    // Apply country filter if provided
    if (country && typeof country === 'string') {
      const countryLower = country.toLowerCase();
      leagues = leagues.filter(l =>
        l.country?.toLowerCase().includes(countryLower)
      );
    }

    // Apply search filter if provided
    if (search && typeof search === 'string') {
      const searchLower = search.toLowerCase();
      leagues = leagues.filter(l =>
        l.name.toLowerCase().includes(searchLower) ||
        l.country?.toLowerCase().includes(searchLower)
      );
    }

    // Apply pagination
    const start = parseInt(offset as string);
    const end = start + parseInt(limit as string);
    const paginatedLeagues = leagues.slice(start, end);

    res.json({
      success: true,
      data: paginatedLeagues,
      total: leagues.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Transform API tabledata rows to LeagueTableRow array
 */
function transformLeagueTable(rows: any[], sport: string = 'soccer'): LeagueTableRow[] {
  return rows.map((row: any) => ({
    position: parseInt(row.pos) || 0,
    teamId: row.team?.id || '',
    teamName: row.team?.name || '',
    teamLogo: row.team?.id && String(row.team.id) !== '0' ? `https://bookiesapi.com/api/team_img/${sport}/${row.team.id}.png` : undefined,
    played: parseInt(row.win || '0') + parseInt(row.draw || '0') + parseInt(row.loss || '0'),
    won: parseInt(row.win) || 0,
    drawn: parseInt(row.draw) || 0,
    lost: parseInt(row.loss) || 0,
    goalsFor: parseInt(row.goalsfor) || 0,
    goalsAgainst: parseInt(row.goalsagainst) || 0,
    goalDifference: parseInt(row.goalDiffTotal) || (parseInt(row.goalsfor) || 0) - (parseInt(row.goalsagainst) || 0),
    points: parseInt(row.points) || 0,
    promotion: row.promotion ? {
      name: row.promotion.name,
      shortName: row.promotion.shortname,
    } : undefined,
  }));
}

/**
 * Transform API leagueinfodata top players to LeagueTopPlayer array
 */
function transformTopPlayers(players: any[], type: 'goals' | 'assists' | 'cards', sport: string = 'soccer'): LeagueTopPlayer[] {
  return players.slice(0, 10).map((p: any, index: number) => {
    let value = 0;
    if (type === 'goals') {
      value = parseInt(p.goals) || parseInt(p.goal_points) || 0;
    } else if (type === 'assists') {
      value = parseInt(p.assists) || parseInt(p.assist_points) || 0;
    } else if (type === 'cards') {
      value = parseInt(p.cards) || parseInt(p.yellowcards) || 0;
    }

    return {
      rank: index + 1,
      playerId: p.player?.id || '',
      playerName: p.player?.name || '',
      playerCountry: p.player?.cc,
      teamId: p.team?.id || '',
      teamName: p.team?.name || '',
      teamLogo: p.team?.id && String(p.team.id) !== '0' ? `https://bookiesapi.com/api/team_img/${sport}/${p.team.id}.png` : undefined,
      value,
      matches: p.matches ? parseInt(p.matches) : undefined,
      minutesPlayed: p.minutes_played ? parseInt(p.minutes_played) : undefined,
      penalties: type === 'goals' && p.penalties ? parseInt(p.penalties) : undefined,
    };
  });
}

/**
 * Get matches for a specific league from polling caches (all sports)
 */
async function getLeagueMatches(leagueId: string): Promise<Match[]> {
  const sports = ['soccer', 'tennis', 'basketball', 'icehockey'];
  const allMatches: Match[] = [];

  for (const sport of sports) {
    const live = await cacheService.get<Match[]>(`polling:live-${sport}-matches`) || [];
    const scheduled = await getMatchesWithExtended<Match>(`polling:scheduled-${sport}-matches`);
    const finished = await getMatchesWithExtended<Match>(`polling:finished-${sport}-matches`);
    allMatches.push(...live, ...scheduled, ...finished);
  }

  return allMatches
    .filter(m => m.leagueId === leagueId)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

/**
 * Detect sport for a league from cached matches
 */
async function detectLeagueSport(leagueId: string): Promise<string> {
  const matches = await getLeagueMatches(leagueId);
  if (matches.length > 0 && matches[0].sport) return matches[0].sport;
  return 'soccer';
}

/**
 * Convert country code to country name
 */
function getCountryName(code: string): string {
  const countryNames: Record<string, string> = {
    'ru': 'Россия',
    'en': 'Англия',
    'gb': 'Великобритания',
    'de': 'Германия',
    'es': 'Испания',
    'it': 'Италия',
    'fr': 'Франция',
    'pt': 'Португалия',
    'nl': 'Нидерланды',
    'be': 'Бельгия',
    'tr': 'Турция',
    'gr': 'Греция',
    'ua': 'Украина',
    'pl': 'Польша',
    'cz': 'Чехия',
    'at': 'Австрия',
    'ch': 'Швейцария',
    'se': 'Швеция',
    'no': 'Норвегия',
    'dk': 'Дания',
    'fi': 'Финляндия',
    'br': 'Бразилия',
    'ar': 'Аргентина',
    'mx': 'Мексика',
    'us': 'США',
    'jp': 'Япония',
    'kr': 'Южная Корея',
    'cn': 'Китай',
    'au': 'Австралия',
    'sa': 'Саудовская Аравия',
    'ae': 'ОАЭ',
    'qa': 'Катар',
    'il': 'Израиль',
    'hn': 'Гондурас',
    'az': 'Азербайджан',
    'th': 'Таиланд',
    'kz': 'Казахстан',
  };
  return countryNames[code.toLowerCase()] || code.toUpperCase();
}

/**
 * Get all fixtures (scheduled + finished) for a specific league
 * Fetches from polling cache + on-demand API queries for the full season range
 */
function computeTeamFormFromMatches(finished: Match[]): Record<string, ('W' | 'D' | 'L')[]> {
  const form: Record<string, ('W' | 'D' | 'L')[]> = {};
  const sorted = [...finished].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  for (const m of sorted) {
    const hId = m.homeTeamId;
    const aId = m.awayTeamId;
    if (!hId || !aId || m.homeScore == null || m.awayScore == null) continue;
    if (!form[hId]) form[hId] = [];
    if (!form[aId]) form[aId] = [];
    if (form[hId].length < 5) {
      form[hId].push(m.homeScore > m.awayScore ? 'W' : m.homeScore < m.awayScore ? 'L' : 'D');
    }
    if (form[aId].length < 5) {
      form[aId].push(m.awayScore > m.homeScore ? 'W' : m.awayScore < m.homeScore ? 'L' : 'D');
    }
  }
  return form;
}

function transformTeamFormLocal(matches: any[], teamId: string): ('W' | 'D' | 'L')[] {
  return matches.slice(0, 5).map((m: any) => {
    const isHome = String(m.home?.id) === String(teamId);
    const homeScore = parseInt(m.ss?.split('-')[0] || '0') || 0;
    const awayScore = parseInt(m.ss?.split('-')[1] || '0') || 0;
    if (isHome) return homeScore > awayScore ? 'W' : homeScore < awayScore ? 'L' : 'D';
    return awayScore > homeScore ? 'W' : awayScore < homeScore ? 'L' : 'D';
  });
}

const h2hFormCache = new Map<string, Record<string, ('W' | 'D' | 'L')[]>>();
const h2hFormFetchInProgress = new Set<string>();

function warmH2HFormCache(leagueId: string, leagueFinished: Match[]) {
  if (h2hFormFetchInProgress.has(leagueId)) return;
  h2hFormFetchInProgress.add(leagueId);

  (async () => {
    try {
      let allFinished = leagueFinished;

      const enddataCached = await cacheService.get<Match[]>(`league:enddata:${leagueId}`);
      if (enddataCached?.length) {
        const mergedMap = new Map<string, Match>();
        for (const m of allFinished) mergedMap.set(m.id, m);
        for (const m of enddataCached) if (!mergedMap.has(m.id)) mergedMap.set(m.id, m);
        allFinished = Array.from(mergedMap.values());
      }

      const teamIds = new Set<string>();
      for (const m of allFinished) {
        if (m.homeTeamId) teamIds.add(m.homeTeamId);
        if (m.awayTeamId) teamIds.add(m.awayTeamId);
      }
      const leagueCache = await cacheService.get<any>(`league:details:${leagueId}`);
      if (leagueCache?.standings) {
        for (const row of leagueCache.standings) {
          if (row.teamId) teamIds.add(String(row.teamId));
        }
      }
      if (leagueCache?.groupStandings) {
        for (const group of leagueCache.groupStandings) {
          for (const row of (group.rows || [])) {
            if (row.teamId) teamIds.add(String(row.teamId));
          }
        }
      }

      const cached = h2hFormCache.get(leagueId) || {};
      const missingTeams = [...teamIds].filter(id => !cached[id]);
      if (missingTeams.length === 0) { h2hFormFetchInProgress.delete(leagueId); return; }

      const missingSet = new Set(missingTeams);
      const sorted = [...allFinished].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      const matchesForH2H = new Map<string, string>();
      for (const m of sorted) {
        if (m.homeTeamId && missingSet.has(m.homeTeamId) && !matchesForH2H.has(m.homeTeamId)) {
          matchesForH2H.set(m.homeTeamId, m.id);
        }
        if (m.awayTeamId && missingSet.has(m.awayTeamId) && !matchesForH2H.has(m.awayTeamId)) {
          matchesForH2H.set(m.awayTeamId, m.id);
        }
      }

      const uniqueMatchIds = [...new Set(matchesForH2H.values())];
      const apiClient = getApiClient();
      const result = { ...cached };
      const batchSize = 5;
      for (let i = 0; i < uniqueMatchIds.length; i += batchSize) {
        const batch = uniqueMatchIds.slice(i, i + batchSize);
        const h2hResults = await Promise.all(
          batch.map(matchId =>
            apiClient.get<any>(`?task=h2h&game_id=${matchId}`, { timeout: 8000 }).catch(() => null)
          )
        );
        for (let k = 0; k < batch.length; k++) {
          const h2h = h2hResults[k];
          if (!h2h?.success || !h2h.results) continue;
          const matchId = batch[k];
          const match = allFinished.find(m => m.id === matchId);
          if (!match) continue;
          const homeId = match.homeTeamId;
          const awayId = match.awayTeamId;
          if (homeId && missingSet.has(homeId) && !result[homeId] && h2h.results.home?.length) {
            result[homeId] = transformTeamFormLocal(h2h.results.home, homeId);
          }
          if (awayId && missingSet.has(awayId) && !result[awayId] && h2h.results.away?.length) {
            result[awayId] = transformTeamFormLocal(h2h.results.away, awayId);
          }
        }
      }
      h2hFormCache.set(leagueId, result);
      setTimeout(() => { h2hFormCache.delete(leagueId); h2hFormFetchInProgress.delete(leagueId); }, 30 * 60 * 1000);
    } catch (e) {
      logger.debug?.(`h2h form warm error: ${(e as any)?.message}`);
    } finally {
      h2hFormFetchInProgress.delete(leagueId);
    }
  })();
}

async function computeTeamFormAllCompetitions(leagueId: string, leagueFinished: Match[]): Promise<{ form: Record<string, ('W' | 'D' | 'L')[]>; formComplete: boolean }> {
  const teamIds = new Set<string>();
  for (const m of leagueFinished) {
    if (m.homeTeamId) teamIds.add(m.homeTeamId);
    if (m.awayTeamId) teamIds.add(m.awayTeamId);
  }

  const leagueCache = await cacheService.get<any>(`league:details:${leagueId}`);
  if (leagueCache?.standings) {
    for (const row of leagueCache.standings) {
      if (row.teamId) teamIds.add(String(row.teamId));
    }
  }
  if (leagueCache?.groupStandings) {
    for (const group of leagueCache.groupStandings) {
      for (const row of (group.rows || [])) {
        if (row.teamId) teamIds.add(String(row.teamId));
      }
    }
  }

  const result: Record<string, ('W' | 'D' | 'L')[]> = {};
  let usedH2H = false;

  const h2hCached = h2hFormCache.get(leagueId);
  if (h2hCached) {
    for (const teamId of teamIds) {
      if (h2hCached[teamId]) {
        result[teamId] = h2hCached[teamId];
        usedH2H = true;
      }
    }
  }

  for (const teamId of teamIds) {
    if (result[teamId]) continue;
    const cachedForm = await cacheService.get<any[]>(`team:form:${teamId}`);
    if (cachedForm && cachedForm.length > 0) {
      result[teamId] = cachedForm.slice(0, 5).map((f: any) => f.result as 'W' | 'D' | 'L');
    }
  }

  let missingTeams = [...teamIds].filter(id => !result[id]);
  let formComplete = true;
  let enrichedFinished = leagueFinished;

  if (missingTeams.length > 0) {
    const finishedTeamIds = new Set<string>();
    for (const m of leagueFinished) {
      if (m.homeTeamId) finishedTeamIds.add(m.homeTeamId);
      if (m.awayTeamId) finishedTeamIds.add(m.awayTeamId);
    }
    const needsEnrich = missingTeams.some(id => !finishedTeamIds.has(id));

    if (needsEnrich) {
      try {
        const enddataCacheKey = `league:enddata:${leagueId}`;
        let enddataMatches = await cacheService.get<Match[]>(enddataCacheKey);
        if (!enddataMatches) {
          const sport = leagueCache?.sport || 'soccer';
          const apiClient = getApiClient();
          const enddataResponse = await apiClient.get<any>(`?task=enddata&sport=${sport}&league=${leagueId}`, { timeout: 10000 }).catch(() => null);
          if (enddataResponse?.games_end?.length) {
            const leagueName = leagueCache?.name || '';
            enddataMatches = enddataResponse.games_end.map((m: any) => apiMatchToMatch(m, leagueId, leagueName, 'finished', sport));
            await cacheService.set(enddataCacheKey, enddataMatches, 600, 'low');
          }
        }
        if (enddataMatches?.length) {
          const mergedMap = new Map<string, Match>();
          for (const m of leagueFinished) mergedMap.set(m.id, m);
          for (const m of enddataMatches) if (!mergedMap.has(m.id)) mergedMap.set(m.id, m);
          enrichedFinished = Array.from(mergedMap.values());
        }
      } catch {}
    }

    const fallback = computeTeamFormFromMatches(enrichedFinished);
    for (const id of missingTeams) {
      if (fallback[id]) result[id] = fallback[id];
    }

    missingTeams = [...teamIds].filter(id => !result[id]);
  }

  if (missingTeams.length > 0 || !usedH2H) {
    formComplete = false;
    warmH2HFormCache(leagueId, enrichedFinished);
  }

  return { form: result, formComplete };
}

const fixturesPartialCache = new Map<string, { scheduled: Match[]; finished: Match[] }>();
const fixturesFetchInProgress = new Map<string, Promise<{ scheduled: Match[]; finished: Match[] }>>();

function apiMatchToMatch(m: any, leagueId: string, leagueName: string, status: 'scheduled' | 'finished', sport: string = 'soccer'): Match {
  const timeMs = parseInt(m.time) * 1000;
  const date = new Date(timeMs);
  const scoreParts = (m.score || m.ss || '').split(/[-:]/);
  let homeScore = scoreParts[0] !== undefined && scoreParts[0] !== '' ? parseInt(scoreParts[0]) : undefined;
  let awayScore = scoreParts[1] !== undefined && scoreParts[1] !== '' ? parseInt(scoreParts[1]) : undefined;

  let penaltyScore: { home: number; away: number } | undefined;
  let matchPhase: string | undefined;
  const timeStatus = m.time_status !== undefined ? String(m.time_status) : '';

  if (timeStatus === '7') {
    matchPhase = 'PEN';
    const penScore = m.extra?.penaltyScore || m.extra?.pen_score;
    if (penScore) {
      const parsed = parsePeriodScore(penScore);
      if (parsed) penaltyScore = parsed;
    }
  } else if (timeStatus === '6') {
    matchPhase = 'AET';
  } else if (timeStatus === '3' && status === 'finished') {
    matchPhase = 'FT';
  }

  if (m.scores) {
    const detected = detectPenaltyFromScoresLocal(m.scores);
    if (detected.penaltyScore) {
      if (!penaltyScore) penaltyScore = detected.penaltyScore;
      matchPhase = 'PEN';
    }
  }

  if (penaltyScore && m.scores) {
    const lastRegPeriod = m.scores['3'] ? '3' : (m.scores['2'] ? '2' : '1');
    const rtParsed = parsePeriodScore(m.scores[lastRegPeriod]);
    if (rtParsed) {
      homeScore = rtParsed.home;
      awayScore = rtParsed.away;
      const matchId = String(m.game_id || m.id);
      setMatchPenalty(matchId, penaltyScore, { home: rtParsed.home, away: rtParsed.away });
    }
  } else if (status === 'finished') {
    const matchId = String(m.game_id || m.id);
    const cachedPen = getMatchPenaltyPersistent(matchId);
    if (cachedPen) {
      matchPhase = 'PEN';
      if (!penaltyScore) penaltyScore = cachedPen.penaltyScore;
      const totalHome = scoreParts[0] !== undefined && scoreParts[0] !== '' ? parseInt(scoreParts[0]) : undefined;
      const totalAway = scoreParts[1] !== undefined && scoreParts[1] !== '' ? parseInt(scoreParts[1]) : undefined;
      const pen = penaltyScore || cachedPen.penaltyScore;
      if (totalHome !== undefined && totalAway !== undefined && pen) {
        const computedRtHome = totalHome - pen.home;
        const computedRtAway = totalAway - pen.away;
        if (computedRtHome >= 0 && computedRtAway >= 0) {
          homeScore = computedRtHome;
          awayScore = computedRtAway;
          setMatchPenalty(matchId, pen, { home: computedRtHome, away: computedRtAway });
        } else {
          homeScore = cachedPen.rtScore.home;
          awayScore = cachedPen.rtScore.away;
        }
      } else {
        homeScore = cachedPen.rtScore.home;
        awayScore = cachedPen.rtScore.away;
      }
    }
  }

  return {
    id: String(m.game_id || m.id),
    homeTeam: m.home?.name || '',
    awayTeam: m.away?.name || '',
    homeScore,
    awayScore,
    league: leagueName || m.league?.name || `League ${leagueId}`,
    leagueId,
    status,
    date: date.toISOString(),
    sport: sport as 'soccer' | 'tennis' | 'basketball' | 'icehockey',
    round: m.round || undefined,
    homeTeamId: m.home?.id ? String(m.home.id) : undefined,
    awayTeamId: m.away?.id ? String(m.away.id) : undefined,
    homeTeamLogo: m.home?.id && String(m.home.id) !== '0' ? `https://bookiesapi.com/api/team_img/${sport}/${m.home.id}.png` : undefined,
    awayTeamLogo: m.away?.id && String(m.away.id) !== '0' ? `https://bookiesapi.com/api/team_img/${sport}/${m.away.id}.png` : undefined,
    homeCc: m.home?.cc,
    awayCc: m.away?.cc,
    rawScore: m.score || m.ss || undefined,
    penaltyScore,
    matchPhase: matchPhase as Match['matchPhase'],
    country: m.league?.cc,
  };
}

function detectPenaltyFromScoresLocal(scores: any): { penaltyScore?: { home: number; away: number } } {
  if (!scores) return {};
  let penaltyScore: { home: number; away: number } | undefined;
  const penExplicit = parsePeriodScore(scores['pen'] || scores['penalty']);
  if (penExplicit && (penExplicit.home > 0 || penExplicit.away > 0)) {
    penaltyScore = penExplicit;
  }
  if (!penaltyScore) {
    for (const pk of ['5', '4']) {
      if (scores[pk]) {
        const parsed = parsePeriodScore(scores[pk]);
        if (parsed && (parsed.home > 0 || parsed.away > 0)) {
          penaltyScore = parsed;
          break;
        }
      }
    }
  }
  return { penaltyScore };
}

async function fetchFullSeasonFixtures(
  id: string,
  seasonStartTime?: string,
  seasonEndTime?: string,
  sport: string = 'soccer',
): Promise<{ scheduled: Match[]; finished: Match[] }> {
  const apiClient = getApiClient();
  const cachedMatches = await getLeagueMatches(id);
  const cachedLive = cachedMatches.filter(m => m.status === 'live');

  const now = Date.now();
  const seasonStart = seasonStartTime ? new Date(seasonStartTime).getTime() : now - 270 * 86400000;
  const seasonEnd = seasonEndTime ? new Date(seasonEndTime).getTime() : now + 180 * 86400000;

  logger.info(`League ${id} (${sport}) fixture fetch: season ${new Date(seasonStart).toISOString().substring(0,10)} - ${new Date(seasonEnd).toISOString().substring(0,10)}`);

  const allMatches = new Map<string, Match>();
  cachedMatches.forEach(m => allMatches.set(m.id, m));

  fixturesPartialCache.set(id, {
    scheduled: cachedMatches.filter(m => m.status !== 'finished').sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
    finished: cachedMatches.filter(m => m.status === 'finished').sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
  });

  try {
    const predataPromise = apiClient.get<any>(`?task=predata&sport=${sport}&league=${id}`, { timeout: 30000 }).catch(err => {
      logger.warn(`Predata fetch failed for league ${id}: ${err?.message}`);
      return null;
    });

    const firstEnddataPromise = apiClient.get<any>(`?task=enddata&sport=${sport}&league=${id}`, { timeout: 45000 }).catch(err => {
      logger.warn(`Enddata page 1 fetch failed for league ${id}: ${err?.message}`);
      return null;
    });

    const [predataResult, firstEnddataResult] = await Promise.all([predataPromise, firstEnddataPromise]);

    let predataResponse = predataResult;
    if (!predataResponse?.games_pre?.length) {
      logger.info(`League ${id}: predata returned empty, retrying...`);
      predataResponse = await apiClient.get<any>(`?task=predata&sport=${sport}&league=${id}`, { timeout: 30000 }).catch(err => {
        logger.warn(`Predata retry failed for league ${id}: ${err?.message}`);
        return null;
      });
    }

    const finishedGames: any[] = [];
    const firstPageGames = firstEnddataResult?.games_end || [];
    if (firstPageGames.length > 0) {
      finishedGames.push(...firstPageGames);
      logger.info(`League ${id} enddata page 1: ${firstPageGames.length} games (${firstPageGames.length} new)`);

      let page = 2;
      const maxPages = 5;
      while (page <= maxPages) {
        const pageUrl = `?task=enddata&sport=${sport}&league=${id}&page=${page}`;
        const enddataResponse = await apiClient.get<any>(pageUrl, { timeout: 45000 }).catch(err => {
          logger.warn(`Enddata page ${page} fetch failed for league ${id}: ${err?.message}`);
          return null;
        });
        const games = enddataResponse?.games_end || [];
        if (games.length === 0) break;
        finishedGames.push(...games);
        const prevSize = finishedGames.length - games.length;
        const newIds = new Set(games.map((g: any) => String(g.game_id || g.id)));
        const existingIds = new Set(finishedGames.slice(0, prevSize).map((g: any) => String(g.game_id || g.id)));
        const newCount = [...newIds].filter(id => !existingIds.has(id)).length;
        logger.info(`League ${id} enddata page ${page}: ${games.length} games (${newCount} new)`);
        if (newCount === 0) break;
        page++;
      }
    }

    if (finishedGames.length === 0) {
      logger.info(`League ${id}: league-specific enddata failed, trying general enddata as fallback`);
      const generalEnddata = await apiClient.get<any>(`?task=enddata&sport=${sport}`, { timeout: 30000 }).catch(err => {
        logger.warn(`General enddata fallback failed for league ${id}: ${err?.message}`);
        return null;
      });
      if (generalEnddata?.games_end?.length) {
        const leagueGames = generalEnddata.games_end.filter((g: any) => String(g.league?.id) === id);
        finishedGames.push(...leagueGames);
        logger.info(`League ${id}: general enddata fallback found ${leagueGames.length} matches (from ${generalEnddata.games_end.length} total)`);
      }
    }

    const scheduledGames = predataResponse?.games_pre || [];

    let leagueName = '';

    for (const m of scheduledGames) {
      if (!leagueName && m.league?.name) leagueName = m.league.name;
      const match = apiMatchToMatch(m, id, leagueName, 'scheduled', sport);
      allMatches.set(match.id, match);
    }

    for (const m of finishedGames) {
      if (!leagueName && m.league?.name) leagueName = m.league.name;
      const matchTime = parseInt(m.time) * 1000;
      if (matchTime < seasonStart - 7 * 86400000) continue;
      if (matchTime > seasonEnd + 7 * 86400000) continue;
      const match = apiMatchToMatch(m, id, leagueName, 'finished', sport);
      allMatches.set(match.id, match);
    }

    logger.info(`League ${id} (${sport}) fixture fetch complete: ${scheduledGames.length} scheduled + ${finishedGames.length} finished from API, ${allMatches.size} total after season filter (2 API calls)`);

    const matchCountByMonth = new Map<string, number>();
    allMatches.forEach(m => {
      if (m.date) {
        const ym = new Date(m.date).toISOString().substring(0, 7);
        matchCountByMonth.set(ym, (matchCountByMonth.get(ym) || 0) + 1);
      }
    });
    const monthCounts = Array.from(matchCountByMonth.values());
    const medianCount = monthCounts.length > 2
      ? monthCounts.sort((a, b) => a - b)[Math.floor(monthCounts.length / 2)]
      : 10;
    const sparseThreshold = Math.max(3, Math.floor(medianCount * 0.2));
    const gapMonths: string[] = [];
    const allMonthKeys = Array.from(matchCountByMonth.keys()).sort();
    if (finishedGames.length === 0 && allMatches.size > 0 && allMatches.size < 30) {
      const scanStart = new Date(seasonStart);
      const scanEnd = new Date(Math.min(now, seasonEnd));
      const cur = new Date(scanStart.getFullYear(), scanStart.getMonth(), 1);
      while (cur <= scanEnd) {
        const ym = cur.toISOString().substring(0, 7);
        if (cur.getTime() < now) {
          gapMonths.push(ym);
        }
        cur.setMonth(cur.getMonth() + 1);
      }
      gapMonths.reverse();
      logger.info(`League ${id}: enddata returned 0 finished, scanning ${gapMonths.length} months across full season (recent first)`);
    } else if (allMonthKeys.length >= 2) {
      const firstMonthDate = new Date(allMonthKeys[0] + '-01');
      const lastMonthDate = new Date(allMonthKeys[allMonthKeys.length - 1] + '-01');
      const cur = new Date(firstMonthDate);
      while (cur <= lastMonthDate) {
        const ym = cur.toISOString().substring(0, 7);
        const count = matchCountByMonth.get(ym) || 0;
        if (count < sparseThreshold && cur.getTime() < now) {
          gapMonths.push(ym);
        }
        cur.setMonth(cur.getMonth() + 1);
      }
    }
    if (gapMonths.length > 0 && gapMonths.length <= 12) {
      logger.info(`League ${id}: detected ${gapMonths.length} gap month(s): ${gapMonths.join(', ')}. Fetching date-specific enddata...`);
      const allDayFetches: string[] = [];
      for (const ym of gapMonths) {
        const [y, mo] = ym.split('-');
        const daysInMonth = new Date(Number(y), Number(mo), 0).getDate();
        const step = gapMonths.length > 4 ? 14 : 7;
        for (let d = 1; d <= daysInMonth; d += step) {
          allDayFetches.push(`${y}${mo}${String(d).padStart(2, '0')}`);
        }
      }
      const batchSize = 5;
      let totalGapAdded = 0;
      for (let b = 0; b < allDayFetches.length; b += batchSize) {
        const batch = allDayFetches.slice(b, b + batchSize);
        const dayResults = await Promise.allSettled(
          batch.map(day =>
            apiClient.get<any>(`?task=enddata&sport=${sport}&day=${day}`, { timeout: 30000 }).catch(() => null)
          )
        );
        for (const res of dayResults) {
          if (res.status !== 'fulfilled' || !res.value) continue;
          const games = res.value?.games_end || [];
          for (const m of games) {
            if (String(m.league?.id) !== id) continue;
            const matchTime = parseInt(m.time) * 1000;
            if (matchTime < seasonStart - 7 * 86400000) continue;
            if (matchTime > seasonEnd + 7 * 86400000) continue;
            if (!leagueName && m.league?.name) leagueName = m.league.name;
            const match = apiMatchToMatch(m, id, leagueName, 'finished', sport);
            if (!allMatches.has(match.id)) {
              allMatches.set(match.id, match);
              totalGapAdded++;
            }
          }
        }
      }
      if (totalGapAdded > 0) {
        logger.info(`League ${id}: gap fill added ${totalGapAdded} matches across ${gapMonths.length} month(s) (total: ${allMatches.size})`);
      }
    }

    const needsPenaltyEnrich: Match[] = [];
    allMatches.forEach(match => {
      if (match.status === 'finished' && !match.penaltyScore) {
        const cachedPen = getMatchPenaltyPersistent(match.id);
        if (cachedPen) {
          match.penaltyScore = cachedPen.penaltyScore;
          match.matchPhase = 'PEN';
          match.homeScore = cachedPen.rtScore.home;
          match.awayScore = cachedPen.rtScore.away;
          allMatches.set(match.id, match);
        } else if (match.homeScore !== undefined && match.awayScore !== undefined && match.homeScore === match.awayScore) {
          needsPenaltyEnrich.push(match);
        }
      }
    });

    if (needsPenaltyEnrich.length > 0 && sport === 'soccer') {
      const batchSize = 8;
      const toEnrich = needsPenaltyEnrich.slice(0, batchSize);
      logger.info(`Enriching ${toEnrich.length} cup matches with eventdata for penalty detection`);
      const enrichResults = await Promise.allSettled(
        toEnrich.map(match =>
          apiClient.get<any>(`?task=eventdata&game_id=${match.id}`, { timeout: 10000 }).then(result => ({ match, result })).catch(err => {
            logger.warn(`Eventdata fetch failed for match ${match.id}: ${err?.message}`);
            return null;
          })
        )
      );
      for (const res of enrichResults) {
        if (res.status !== 'fulfilled' || !res.value) continue;
        const { match, result } = res.value;
        const results = result?.results || [];
        const ev = results[0] || result;
        if (!ev) { logger.warn(`No eventdata for match ${match.id}`); continue; }
        const evScores = ev.scores || {};
        const detected = detectPenaltyFromScoresLocal(evScores);
        let penScore = detected.penaltyScore;
        if (!penScore) {
          const epScore = ev.extra?.penaltyScore || ev.extra?.pen_score;
          const parsed = parsePeriodScore(epScore);
          if (parsed) penScore = parsed;
        }

        if (penScore) {
          const lastRegPeriod = evScores['3'] ? '3' : (evScores['2'] ? '2' : '1');
          const rtParsed = parsePeriodScore(evScores[lastRegPeriod]);
          const rtHome = rtParsed?.home ?? 0;
          const rtAway = rtParsed?.away ?? 0;

          match.penaltyScore = penScore;
          match.matchPhase = 'PEN';
          match.homeScore = rtHome;
          match.awayScore = rtAway;
          setMatchPenalty(match.id, penScore, { home: rtHome, away: rtAway });
          allMatches.set(match.id, match);
          logger.info(`Enriched match ${match.id} (${match.homeTeam} vs ${match.awayTeam}): RT ${rtHome}:${rtAway}, PEN ${penScore.home}:${penScore.away}`);
        }
      }
    }

  } catch (err: any) {
    logger.error(`League ${id} fixture fetch failed: ${err?.message}`);
  }

  cachedLive.forEach(m => {
    if (!allMatches.has(m.id)) allMatches.set(m.id, m);
  });

  const finished: Match[] = [];
  const scheduled: Match[] = [];
  allMatches.forEach(m => {
    if (m.status === 'finished') finished.push(m);
    else scheduled.push(m);
  });

  scheduled.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  finished.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  fixturesPartialCache.delete(id);

  return { scheduled, finished };
}

export async function getLeagueFixtures(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const id = await resolveLeagueId(req.params.id);

    const cacheKey = `league:fixtures:${id}`;
    let fixtures = await cacheService.get<{ scheduled: Match[]; finished: Match[] }>(cacheKey);

    if (fixtures) {
      let enrichedFixtures = fixtures;
      if (fixtures.finished.length === 0) {
        const globalMatches = await getLeagueMatches(id);
        const globalFinished = globalMatches.filter(m => m.status === 'finished')
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        if (globalFinished.length > 0) {
          enrichedFixtures = { ...fixtures, finished: globalFinished };
        }
      }
      const hasFinishedData = enrichedFixtures.finished.length > 0;
      const { form: teamForm, formComplete } = await computeTeamFormAllCompetitions(id, enrichedFixtures.finished);
      res.json({ success: true, data: { ...enrichedFixtures, teamForm }, complete: hasFinishedData && formComplete, timestamp: new Date().toISOString() });
      return;
    }

    const detailsCacheKey = `league:details:${id}`;
    const seasonCacheKey = `league:season:${id}`;
    let cachedDetails = await cacheService.get<LeagueDetails>(detailsCacheKey);
    let seasonInfo = cachedDetails?.season || await cacheService.get<LeagueSeason>(seasonCacheKey);

    if (!seasonInfo?.startTime) {
      try {
        const apiClient = getApiClient();
        const tableResponse = await apiClient.get<any>(`?task=tabledata&league=${id}`).catch(() => null);
        if (tableResponse?.results?.season) {
          const seasonData = tableResponse.results.season;
          const tableData = tableResponse.results?.overall?.tables?.[0];
          seasonInfo = {
            name: seasonData.name || tableData?.name,
            startTime: seasonData.start_time ? new Date(parseInt(seasonData.start_time) * 1000).toISOString() : undefined,
            endTime: seasonData.end_time ? new Date(parseInt(seasonData.end_time) * 1000).toISOString() : undefined,
            currentRound: tableData?.currentround ? parseInt(tableData.currentround) : undefined,
            maxRounds: tableData?.maxrounds ? parseInt(tableData.maxrounds) : undefined,
            hasTopGoals: seasonData.has_topgoals === '1',
            hasLeagueTable: seasonData.has_leaguetable === '1',
            hasLineups: seasonData.has_lineups === '1',
          };
          await cacheService.set(seasonCacheKey, seasonInfo, cacheConfig.ttl.leagueDetails, 'medium');
          if (cachedDetails) {
            cachedDetails.season = seasonInfo;
            await cacheService.set(detailsCacheKey, cachedDetails, cacheConfig.ttl.leagueDetails, 'medium');
          }
          logger.info(`Fetched season dates for league ${id}: ${seasonInfo.startTime} - ${seasonInfo.endTime} (round ${seasonInfo.currentRound}/${seasonInfo.maxRounds})`);
        }
      } catch (err: any) {
        logger.warn(`Failed to fetch season info for league ${id}: ${err?.message}`);
      }
    }

    const seasonStart = seasonInfo?.startTime;
    const seasonEnd = seasonInfo?.endTime;

    const sport = await detectLeagueSport(id);

    if (!fixturesFetchInProgress.has(id)) {
      const fetchPromise = fetchFullSeasonFixtures(id, seasonStart, seasonEnd, sport).then(async (result) => {
        const hasFinished = result.finished.length > 0;
        const hasScheduled = result.scheduled.length > 0;
        const cacheTtl = !hasFinished ? 120 : !hasScheduled ? 300 : 3600;
        await cacheService.set(cacheKey, result, cacheTtl, 'medium');
        logger.info(`Cached ${result.scheduled.length} scheduled + ${result.finished.length} finished fixtures for league ${id} (TTL: ${cacheTtl}s)`);
        fixturesFetchInProgress.delete(id);
        return result;
      }).catch((err) => {
        logger.error(`Fixture fetch failed for league ${id}:`, err);
        fixturesFetchInProgress.delete(id);
        fixturesPartialCache.delete(id);
        throw err;
      });
      fixturesFetchInProgress.set(id, fetchPromise);
    }

    const partial = fixturesPartialCache.get(id);
    if (partial && (partial.scheduled.length + partial.finished.length) > 0) {
      const { form: teamForm } = await computeTeamFormAllCompetitions(id, partial.finished);
      res.json({
        success: true,
        data: { ...partial, teamForm },
        complete: false,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const cachedMatches = await getLeagueMatches(id);
    const finishedMatches = cachedMatches.filter(m => m.status === 'finished')
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const { form: teamForm, formComplete } = await computeTeamFormAllCompetitions(id, finishedMatches);
    const quickData = {
      scheduled: cachedMatches.filter(m => m.status === 'scheduled')
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
      finished: finishedMatches,
      teamForm,
    };

    res.json({
      success: true,
      data: quickData,
      complete: false,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}
