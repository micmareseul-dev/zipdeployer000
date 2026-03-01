import { Request, Response, NextFunction } from 'express';
import { getCacheService } from '../services/cache.service.js';
import { getApiClient } from '../services/api-client.service.js';
import { cacheConfig } from '../config/index.js';
import { Team, TeamDetails, SquadPlayer, Match, TeamVenue, TeamManager, TeamStandingRow, TeamFormMatch } from '../../shared/types/index.js';
import { transformTeamForm } from './matches.controller.js';
import { getMatchesWithExtended } from '../utils/cache-helpers.js';
import { parseSquadData, parseScheduledSoccerMatches, parseFinishedSoccerMatches } from '../services/parsers.js';
import { NotFoundError } from '../utils/errors.js';
import { broadcastOnCacheMiss } from '../utils/broadcast.js';

const LEAGUE_TRANSLATIONS: [RegExp, string][] = [
  [/^Ligue 1\b/i, 'Лига 1'],
  [/^Ligue 2\b/i, 'Лига 2'],
  [/^Premier League\b/i, 'Премьер-Лига'],
  [/^La Liga\b/i, 'Ла Лига'],
  [/^Bundesliga\b/i, 'Бундеслига'],
  [/^Serie A\b/i, 'Серия А'],
  [/^Serie B\b/i, 'Серия Б'],
  [/^Eredivisie\b/i, 'Эредивизи'],
  [/^Primeira Liga\b/i, 'Примейра Лига'],
  [/^Liga Portugal\b/i, 'Лига Португалия'],
  [/^Super Lig\b/i, 'Суперлига'],
  [/^Süper Lig\b/i, 'Суперлига'],
  [/^Champions League\b/i, 'Лига Чемпионов'],
  [/^Europa League\b/i, 'Лига Европы'],
  [/^Conference League\b/i, 'Лига Конференций'],
  [/^Copa Libertadores\b/i, 'Кубок Либертадорес'],
  [/^Copa Sudamericana\b/i, 'Кубок Южной Америки'],
  [/^Copa America\b/i, 'Кубок Америки'],
  [/^Copa del Rey\b/i, 'Кубок Короля'],
  [/^Coupe de France\b/i, 'Кубок Франции'],
  [/^Coupe de la Ligue\b/i, 'Кубок Лиги'],
  [/^FA Cup\b/i, 'Кубок Англии'],
  [/^DFB Pokal\b/i, 'Кубок Германии'],
  [/^Coppa Italia\b/i, 'Кубок Италии'],
  [/^KNVB Beker\b/i, 'Кубок Нидерландов'],
  [/^Taca de Portugal\b/i, 'Кубок Португалии'],
  [/^MLS\b/i, 'МЛС'],
  [/^Liga MX\b/i, 'Лига МХ'],
  [/^Superliga\b/i, 'Суперлига'],
  [/^Ekstraklasa\b/i, 'Экстракласа'],
  [/^Jupiler Pro League\b/i, 'Жюпиле Про Лига'],
  [/^Pro League\b/i, 'Про Лига'],
  [/^Super League\b/i, 'Суперлига'],
  [/^Championship\b/i, 'Чемпионшип'],
  [/^League One\b/i, 'Лига 1'],
  [/^League Two\b/i, 'Лига 2'],
  [/^Scottish Premiership\b/i, 'Шотландская Премьер-Лига'],
  [/^J-League\b/i, 'Джей-Лига'],
  [/^K League\b/i, 'К-Лига'],
  [/^A-League\b/i, 'А-Лига'],
  [/^Indian Super League\b/i, 'Индийская Суперлига'],
  [/^Saudi Pro League\b/i, 'Саудовская Про Лига'],
  [/^World Cup\b/i, 'Чемпионат Мира'],
  [/^Euro\b/i, 'Евро'],
  [/\bQualification\b/i, 'Квалификация'],
  [/\bQual\.\b/i, 'Квал.'],
  [/\bPlay-?offs?\b/i, 'Плей-офф'],
  [/\bRelegation\b/i, 'Понижение'],
  [/\bGroup Stage\b/i, 'Групповой этап'],
  [/\bRound of 16\b/i, '1/8 финала'],
  [/\bQuarter-?finals?\b/i, 'Четвертьфинал'],
  [/\bSemi-?finals?\b/i, 'Полуфинал'],
  [/\bFinal\b/i, 'Финал'],
];

function translateLeagueName(name: string): string {
  if (!name) return name;
  let result = name;
  for (const [pattern, replacement] of LEAGUE_TRANSLATIONS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}
import logger from '../utils/logger.js';

const cacheService = getCacheService();

const INTERNATIONAL_COUNTRY_CODES = new Set(['eu', 'world', 'int', 'africa', 'asia', 'southamerica', 'northamerica', 'oceania']);

const COUNTRY_DOMESTIC_LEAGUES: Record<string, string[]> = {
  'gb': ['94', '880', '2481'],
  'gb-eng': ['94', '880', '2481'],
  'gb-sct': ['94', '880'],
  'gb-wls': ['94', '880'],
  'gb-nir': ['94', '880'],
  'es': ['38223', '221', '425'],
  'de': ['123'],
  'fr': ['99', '876', '1789'],
  'it': ['207', '190'],
  'pt': ['172', '614'],
  'nl': ['66', '1245'],
  'be': ['95'],
  'hu': ['920'],
  'ro': ['173'],
  'us': ['242'],
  'co': ['254'],
  'pe': ['34422'],
  'ec': ['34423'],
  'ar': ['26549'],
  'sa': ['34172'],
  'no': ['921'],
  'il': ['230'],
  'ru': ['153', '1268'],
};

const EUROPEAN_CUPS = ['1040', '1067', '34541'];

async function findDomesticLeagueId(teamId: string, teamCountry?: string): Promise<{ leagueId: string; country: string } | null> {
  const liveSoccer = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
  const scheduled = await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches');
  const finished = await getMatchesWithExtended<Match>('polling:finished-soccer-matches');
  const allPolled = [...liveSoccer, ...scheduled, ...finished];
  const teamMatches = allPolled.filter(m => m.homeTeamId === teamId || m.awayTeamId === teamId);

  const domesticMatch = teamMatches.find(m =>
    m.country && !INTERNATIONAL_COUNTRY_CODES.has(m.country) && m.leagueId
  );
  if (domesticMatch) {
    return { leagueId: domesticMatch.leagueId!, country: domesticMatch.country! };
  }

  if (teamCountry && !INTERNATIONAL_COUNTRY_CODES.has(teamCountry)) {
    const knownLeagues = COUNTRY_DOMESTIC_LEAGUES[teamCountry];
    if (knownLeagues && knownLeagues.length > 0) {
      return { leagueId: knownLeagues[0], country: teamCountry };
    }
  }

  return null;
}

const COUNTRY_NAME_TO_CODE: Record<string, string> = {
  'Afghanistan': 'af', 'Albania': 'al', 'Algeria': 'dz', 'Andorra': 'ad', 'Angola': 'ao',
  'Argentina': 'ar', 'Armenia': 'am', 'Australia': 'au', 'Austria': 'at', 'Azerbaijan': 'az',
  'Bahrain': 'bh', 'Bangladesh': 'bd', 'Belarus': 'by', 'Belgium': 'be', 'Benin': 'bj',
  'Bolivia': 'bo', 'Bosnia and Herzegovina': 'ba', 'Botswana': 'bw', 'Brazil': 'br',
  'Bulgaria': 'bg', 'Burkina Faso': 'bf', 'Burundi': 'bi', 'Cambodia': 'kh', 'Cameroon': 'cm',
  'Canada': 'ca', 'Cape Verde': 'cv', 'Central African Republic': 'cf', 'Chad': 'td',
  'Chile': 'cl', 'China': 'cn', 'Colombia': 'co', 'Comoros': 'km', 'Congo': 'cg',
  'Costa Rica': 'cr', 'Croatia': 'hr', 'Cuba': 'cu', 'Cyprus': 'cy', 'Czech Republic': 'cz',
  'Czechia': 'cz', 'Denmark': 'dk', 'Djibouti': 'dj', 'Dominican Republic': 'do',
  'DR Congo': 'cd', 'Ecuador': 'ec', 'Egypt': 'eg', 'El Salvador': 'sv',
  'England': 'gb-eng', 'Equatorial Guinea': 'gq', 'Eritrea': 'er', 'Estonia': 'ee',
  'Eswatini': 'sz', 'Ethiopia': 'et', 'Faroe Islands': 'fo', 'Fiji': 'fj', 'Finland': 'fi',
  'France': 'fr', 'Gabon': 'ga', 'Gambia': 'gm', 'Georgia': 'ge', 'Germany': 'de',
  'Ghana': 'gh', 'Gibraltar': 'gi', 'Greece': 'gr', 'Guatemala': 'gt', 'Guinea': 'gn',
  'Guinea-Bissau': 'gw', 'Haiti': 'ht', 'Honduras': 'hn', 'Hong Kong': 'hk', 'Hungary': 'hu',
  'Iceland': 'is', 'India': 'in', 'Indonesia': 'id', 'Iran': 'ir', 'Iraq': 'iq',
  'Ireland': 'ie', 'Israel': 'il', 'Italy': 'it', 'Ivory Coast': 'ci',
  'Cote d\'Ivoire': 'ci', 'Jamaica': 'jm', 'Japan': 'jp', 'Jordan': 'jo',
  'Kazakhstan': 'kz', 'Kenya': 'ke', 'Kosovo': 'xk', 'Kuwait': 'kw', 'Kyrgyzstan': 'kg',
  'Laos': 'la', 'Latvia': 'lv', 'Lebanon': 'lb', 'Lesotho': 'ls', 'Liberia': 'lr',
  'Libya': 'ly', 'Liechtenstein': 'li', 'Lithuania': 'lt', 'Luxembourg': 'lu',
  'Madagascar': 'mg', 'Malawi': 'mw', 'Malaysia': 'my', 'Maldives': 'mv', 'Mali': 'ml',
  'Malta': 'mt', 'Mauritania': 'mr', 'Mauritius': 'mu', 'Mexico': 'mx', 'Moldova': 'md',
  'Monaco': 'mc', 'Mongolia': 'mn', 'Montenegro': 'me', 'Morocco': 'ma', 'Mozambique': 'mz',
  'Myanmar': 'mm', 'Namibia': 'na', 'Nepal': 'np', 'Netherlands': 'nl', 'New Zealand': 'nz',
  'Nicaragua': 'ni', 'Niger': 'ne', 'Nigeria': 'ng', 'North Korea': 'kp',
  'North Macedonia': 'mk', 'Northern Ireland': 'gb-nir', 'Norway': 'no', 'Oman': 'om',
  'Pakistan': 'pk', 'Palestine': 'ps', 'Panama': 'pa', 'Paraguay': 'py', 'Peru': 'pe',
  'Philippines': 'ph', 'Poland': 'pl', 'Portugal': 'pt', 'Qatar': 'qa', 'Romania': 'ro',
  'Russia': 'ru', 'Rwanda': 'rw', 'San Marino': 'sm', 'Saudi Arabia': 'sa',
  'Scotland': 'gb-sct', 'Senegal': 'sn', 'Serbia': 'rs', 'Sierra Leone': 'sl',
  'Singapore': 'sg', 'Slovakia': 'sk', 'Slovenia': 'si', 'Somalia': 'so', 'South Africa': 'za',
  'South Korea': 'kr', 'South Sudan': 'ss', 'Spain': 'es', 'Sri Lanka': 'lk', 'Sudan': 'sd',
  'Suriname': 'sr', 'Sweden': 'se', 'Switzerland': 'ch', 'Syria': 'sy',
  'Taiwan': 'tw', 'Tajikistan': 'tj', 'Tanzania': 'tz', 'Thailand': 'th', 'Togo': 'tg',
  'Trinidad and Tobago': 'tt', 'Tunisia': 'tn', 'Turkey': 'tr', 'Turkmenistan': 'tm',
  'Uganda': 'ug', 'Ukraine': 'ua', 'United Arab Emirates': 'ae', 'United Kingdom': 'gb',
  'United States': 'us', 'USA': 'us', 'Uruguay': 'uy', 'Uzbekistan': 'uz',
  'Venezuela': 've', 'Vietnam': 'vn', 'Wales': 'gb-wls', 'Yemen': 'ye',
  'Zambia': 'zm', 'Zimbabwe': 'zw',
};

function resolveCountryCode(venueCountry?: string): string | undefined {
  if (!venueCountry) return undefined;
  return COUNTRY_NAME_TO_CODE[venueCountry] || venueCountry.toLowerCase();
}

function inferCountryFromSquad(squad: SquadPlayer[]): string | undefined {
  if (!squad || squad.length < 3) return undefined;
  const countryCounts: Record<string, number> = {};
  for (const p of squad) {
    if (p.country) {
      const cc = p.country.toLowerCase();
      countryCounts[cc] = (countryCounts[cc] || 0) + 1;
    }
  }
  const sorted = Object.entries(countryCounts).sort((a, b) => b[1] - a[1]);
  if (sorted.length > 0 && sorted[0][1] >= 3) {
    const topCountry = sorted[0][0];
    if (!INTERNATIONAL_COUNTRY_CODES.has(topCountry)) {
      return topCountry;
    }
  }
  return undefined;
}

/**
 * Get team by ID with squad data
 * Returns team info from cache + squad from on-demand API call (cached for 24h)
 */
export async function getTeamById(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { id } = req.params;
    const hintCountry = (req.query.country as string || '').toLowerCase() || undefined;
    const hintLeagueId = req.query.leagueId as string || undefined;
    const apiClient = getApiClient();

    const teamDetailsCacheKey = `team:details:${id}`;
    let teamDetails = await cacheService.get<TeamDetails>(teamDetailsCacheKey);

    const isIncomplete = teamDetails && (!teamDetails.logo || !teamDetails.country || !teamDetails.venue || (teamDetails.recentMatches?.length || 0) < 3 || /^Team \d+$/.test(teamDetails.name));

    if (!teamDetails || isIncomplete) {
      logger.info(`Fetching team details for ${id}${isIncomplete ? ' (refreshing incomplete cache)' : ''}`);

      const allTeams = await cacheService.get<Team[]>('data:teams') || [];
      const team = allTeams.find(t => t.id === id);

      if (!team) {
        logger.warn(`Team ${id} not found in cache, attempting API squad fetch`);
      }

      const squadCacheKey = `team:squad:${id}`;
      let squad = isIncomplete && teamDetails?.squad?.length ? teamDetails.squad : await cacheService.get<SquadPlayer[]>(squadCacheKey);

      if (!squad) {
        try {
          const squadResponse = await apiClient.get<any>(`?task=squaddata&team=${id}`);
          squad = parseSquadData(squadResponse);
          if (squad && squad.length > 0) {
            await cacheService.set(squadCacheKey, squad, cacheConfig.ttl.squadData, 'low');
          }
        } catch (error) {
          logger.warn(`Failed to fetch squad data for team ${id}:`, error);
          squad = [];
        }
      }

      if (!team && (!squad || squad.length === 0)) {
        throw new NotFoundError('Team not found');
      }

      const sport = team?.logo?.match(/team_img\/(\w+)\//)?.[1] || 'soccer';

      const polledForVenue = [
        ...(await cacheService.get<Match[]>('polling:live-soccer-matches') || []),
        ...(await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches')),
        ...(await getMatchesWithExtended<Match>('polling:finished-soccer-matches')),
      ].filter(m => m.homeTeamId === id || m.awayTeamId === id);

      let inferredName: string | undefined;
      let inferredLogo: string | undefined;
      if (!team) {
        for (const m of polledForVenue) {
          if (m.homeTeamId === id) {
            if (m.homeTeam && typeof m.homeTeam !== 'string') { inferredName = inferredName || (m.homeTeam as any).name; inferredLogo = inferredLogo || (m.homeTeam as any).logo; }
            else if (typeof m.homeTeam === 'string' && m.homeTeam !== 'Unknown') { inferredName = inferredName || m.homeTeam; }
            if (!inferredLogo) inferredLogo = m.homeTeamLogo;
          } else if (m.awayTeamId === id) {
            if (m.awayTeam && typeof m.awayTeam !== 'string') { inferredName = inferredName || (m.awayTeam as any).name; inferredLogo = inferredLogo || (m.awayTeam as any).logo; }
            else if (typeof m.awayTeam === 'string' && m.awayTeam !== 'Unknown') { inferredName = inferredName || m.awayTeam; }
            if (!inferredLogo) inferredLogo = m.awayTeamLogo;
          }
          if (inferredName && inferredLogo) break;
        }
      }

      const { venue, manager, form } = await fetchTeamVenueManagerAndForm(id, polledForVenue, sport);

      let teamCountry = team?.country;
      if (!teamCountry || INTERNATIONAL_COUNTRY_CODES.has(teamCountry)) {
        const venueCode = resolveCountryCode(venue?.country);
        if (venueCode) teamCountry = venueCode;
      }

      if ((!teamCountry || INTERNATIONAL_COUNTRY_CODES.has(teamCountry)) && hintCountry) {
        teamCountry = hintCountry;
      }

      if (!teamCountry || INTERNATIONAL_COUNTRY_CODES.has(teamCountry)) {
        const inferredCountry = inferCountryFromSquad(squad || []);
        if (inferredCountry) teamCountry = inferredCountry;
      }

      const domestic = await findDomesticLeagueId(id, teamCountry);
      if (domestic?.country && (!teamCountry || INTERNATIONAL_COUNTRY_CODES.has(teamCountry))) {
        teamCountry = domestic.country;
      }
      const primaryLeagueId = hintLeagueId || domestic?.leagueId || team?.leagueId;

      const { matches: recentMatches, fixturesComplete } = await getTeamMatches(id, primaryLeagueId, teamCountry);

      const { standings, leagueName, groupStandings } = await fetchTeamStandings(primaryLeagueId, sport);

      let resolvedName = team?.name || inferredName;
      if (!resolvedName && standings && standings.length > 0) {
        const standingRow = standings.find((row: any) => String(row.teamId) === String(id));
        if (standingRow) resolvedName = standingRow.teamName;
      }
      if (!resolvedName && groupStandings && groupStandings.length > 0) {
        for (const group of groupStandings) {
          const row = group.rows.find((r: any) => String(r.teamId) === String(id));
          if (row) { resolvedName = row.teamName; break; }
        }
      }
      if (!resolvedName && recentMatches && recentMatches.length > 0) {
        for (const m of recentMatches) {
          if (String(m.homeTeamId) === String(id) && m.homeTeam && m.homeTeam !== 'Unknown') {
            resolvedName = typeof m.homeTeam === 'string' ? m.homeTeam : (m.homeTeam as any).name;
            break;
          }
          if (String(m.awayTeamId) === String(id) && m.awayTeam && m.awayTeam !== 'Unknown') {
            resolvedName = typeof m.awayTeam === 'string' ? m.awayTeam : (m.awayTeam as any).name;
            break;
          }
        }
      }

      teamDetails = {
        id: team?.id || id,
        name: resolvedName || `Team ${id}`,
        logo: team?.logo || inferredLogo || `https://bookiesapi.com/api/team_img/${sport}/${id}.png`,
        country: teamCountry,
        leagueId: primaryLeagueId,
        squad: squad || [],
        recentMatches,
        fixturesComplete,
        venue,
        manager,
        standings,
        leagueName,
        form,
        ...(groupStandings && groupStandings.length > 0 ? { groupStandings } : {}),
      };

      const hasFullData = !!teamDetails.logo && !!teamDetails.country && (teamDetails.recentMatches?.length || 0) >= 3;
      await cacheService.set(teamDetailsCacheKey, teamDetails, hasFullData ? 1800 : 120, 'medium');
      broadcastOnCacheMiss('team', id, teamDetails);
    }

    if (teamDetails) {
      const leagueIsInternational = !hintLeagueId && (!teamDetails.leagueId ||
        (teamDetails.recentMatches || []).some(m => m.leagueId === teamDetails!.leagueId && m.country && INTERNATIONAL_COUNTRY_CODES.has(m.country)));

      if (leagueIsInternational) {
        let country = teamDetails.country;
        if (!country || INTERNATIONAL_COUNTRY_CODES.has(country)) {
          const venueCode = teamDetails.venue?.country ? resolveCountryCode(teamDetails.venue.country) : undefined;
          if (venueCode) country = venueCode;
        }

        const domestic = await findDomesticLeagueId(id, country);

        if (domestic && domestic.leagueId !== teamDetails.leagueId) {
          const sport = (teamDetails.recentMatches || []).find(m => m.sport)?.sport || 'soccer';
          const { standings, leagueName, groupStandings: domesticGroupStandings } = await fetchTeamStandings(domestic.leagueId, sport);
          teamDetails.leagueId = domestic.leagueId;
          if (leagueName) teamDetails.leagueName = leagueName;
          if (standings) teamDetails.standings = standings;
          if (domesticGroupStandings && domesticGroupStandings.length > 0) (teamDetails as any).groupStandings = domesticGroupStandings;
          if (domestic.country && INTERNATIONAL_COUNTRY_CODES.has(teamDetails.country || '')) {
            teamDetails.country = domestic.country;
          }

          const existingIds = new Set((teamDetails.recentMatches || []).map(m => m.id));
          const leagueFixtures = await cacheService.get<{ scheduled: Match[]; finished: Match[] }>(`league:fixtures:${domestic.leagueId}`);
          let newMatches: Match[] = [];
          if (leagueFixtures) {
            newMatches = [...(leagueFixtures.scheduled || []), ...(leagueFixtures.finished || [])]
              .filter(m => (m.homeTeamId === id || m.awayTeamId === id) && !existingIds.has(m.id));
          }
          if (newMatches.length === 0) {
            const liveSoccer = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
            const sched = await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches');
            const fin = await getMatchesWithExtended<Match>('polling:finished-soccer-matches');
            newMatches = [...liveSoccer, ...sched, ...fin]
              .filter(m => (m.homeTeamId === id || m.awayTeamId === id) && m.leagueId === domestic.leagueId && !existingIds.has(m.id));
          }
          if (newMatches.length > 0) {
            teamDetails.recentMatches = [...(teamDetails.recentMatches || []), ...newMatches]
              .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
          }

          await cacheService.set(`team:details:${id}`, teamDetails, 1800, 'medium');
          logger.info(`Fixed domestic league for team ${id}: ${domestic.leagueId} (${domestic.country})`);
        }
      }
    }

    if (teamDetails && hintLeagueId && hintLeagueId !== teamDetails.leagueId) {
      const sport = (teamDetails.recentMatches || []).find(m => m.sport)?.sport || 'soccer';
      const { standings, leagueName, groupStandings } = await fetchTeamStandings(hintLeagueId, sport);
      teamDetails = { ...teamDetails, leagueId: hintLeagueId, standings: standings || [], leagueName: leagueName || teamDetails.leagueName, ...(groupStandings && groupStandings.length > 0 ? { groupStandings } : {}) };
    }

    if (teamDetails && teamDetails.recentMatches) {
      const freshMap = new Map<string, Match>();

      const cachedTeamFixtures = await cacheService.get<Match[]>(`team:fixtures:${id}`);
      if (cachedTeamFixtures) {
        cachedTeamFixtures.forEach(m => freshMap.set(m.id, m));
        if (!(teamDetails as any).fixturesComplete) {
          (teamDetails as any).fixturesComplete = true;
        }
      }

      const liveSoccer = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
      const polledScheduled = await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches');
      const polledFinished = await getMatchesWithExtended<Match>('polling:finished-soccer-matches');
      [...liveSoccer, ...polledScheduled, ...polledFinished]
        .filter(m => m.homeTeamId === id || m.awayTeamId === id)
        .forEach(m => freshMap.set(m.id, m));

      const updatedMatches = teamDetails.recentMatches.map(m =>
        freshMap.has(m.id) ? freshMap.get(m.id)! : m
      );
      const existingIds = new Set(teamDetails.recentMatches.map(m => m.id));
      const newMatches = [...freshMap.values()].filter(m => !existingIds.has(m.id));
      if (updatedMatches.some((m, i) => m !== teamDetails!.recentMatches![i]) || newMatches.length > 0) {
        teamDetails.recentMatches = [...updatedMatches, ...newMatches]
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        await cacheService.set(`team:details:${id}`, teamDetails, 1800, 'medium');
      }
    }

    res.json({
      success: true,
      data: teamDetails,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Get all teams from cache
 */
export async function getTeams(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { limit = '50', offset = '0', search } = req.query;

    let teams = await cacheService.get<Team[]>('data:teams') || [];

    // Apply search filter if provided
    if (search && typeof search === 'string') {
      const searchLower = search.toLowerCase();
      teams = teams.filter(t =>
        t.name.toLowerCase().includes(searchLower) ||
        t.country?.toLowerCase().includes(searchLower)
      );
    }

    // Apply pagination
    const start = parseInt(offset as string);
    const end = start + parseInt(limit as string);
    const paginatedTeams = teams.slice(start, end);

    res.json({
      success: true,
      data: paginatedTeams,
      total: teams.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Fetch league standings for a team's league
 */
async function fetchTeamStandings(
  leagueId?: string,
  sport: string = 'soccer'
): Promise<{ standings?: TeamStandingRow[]; leagueName?: string; groupStandings?: { groupName: string; rows: TeamStandingRow[] }[] }> {
  if (!leagueId) return {};

  const standingsCacheKey = `team:standings:${leagueId}`;
  const cached = await cacheService.get<{ standings: TeamStandingRow[]; leagueName?: string; groupStandings?: { groupName: string; rows: TeamStandingRow[] }[] }>(standingsCacheKey);
  if (cached) return cached;

  try {
    const apiClient = getApiClient();
    const tableResponse = await apiClient.get<any>(`?task=tabledata&league=${leagueId}`);
    const allTables = tableResponse?.results?.overall?.tables || [];
    const tableData = allTables[0];
    if (!tableData?.rows?.length) return {};

    const leagueName = translateLeagueName(tableData.name || tableResponse?.results?.season?.name || '');

    const parseRows = (rows: any[]): TeamStandingRow[] => rows.map((row: any) => ({
      position: parseInt(row.pos) || 0,
      teamId: row.team?.id || '',
      teamName: row.team?.name || '',
      teamLogo: row.team?.id && String(row.team.id) !== '0'
        ? `https://bookiesapi.com/api/team_img/${sport}/${row.team.id}.png`
        : undefined,
      played: parseInt(row.win || '0') + parseInt(row.draw || '0') + parseInt(row.loss || '0'),
      won: parseInt(row.win) || 0,
      drawn: parseInt(row.draw) || 0,
      lost: parseInt(row.loss) || 0,
      goalsFor: parseInt(row.goalsfor) || 0,
      goalsAgainst: parseInt(row.goalsagainst) || 0,
      goalDifference: parseInt(row.goalDiffTotal) || (parseInt(row.goalsfor) || 0) - (parseInt(row.goalsagainst) || 0),
      points: parseInt(row.points) || 0,
      promotion: row.promotion ? { name: row.promotion.name, shortName: row.promotion.shortname } : undefined,
    }));

    const standings = parseRows(tableData.rows);

    let groupStandings: { groupName: string; rows: TeamStandingRow[] }[] | undefined;
    if (allTables.length > 1) {
      groupStandings = allTables
        .map((table: any) => {
          let groupName = table.name || '';
          const groupMatch = groupName.match(/Group\s+([A-Z])/i) || groupName.match(/Группа\s+([A-Я])/i);
          if (groupMatch) {
            groupName = `Группа ${groupMatch[1]}`;
          } else if (groupName.includes(',')) {
            groupName = groupName.split(',').pop()?.trim() || groupName;
          }
          return {
            groupName,
            rows: table.rows ? parseRows(table.rows) : [],
          };
        })
        .filter((g: { rows: TeamStandingRow[] }) => g.rows.length > 0)
        .sort((a: { groupName: string }, b: { groupName: string }) => a.groupName.localeCompare(b.groupName));
    }

    const data = { standings, leagueName, ...(groupStandings && groupStandings.length > 0 ? { groupStandings } : {}) };
    await cacheService.set(standingsCacheKey, data, 3600, 'low');
    return data;
  } catch (error) {
    logger.warn(`Failed to fetch standings for league ${leagueId}:`, error);
    return {};
  }
}

/**
 * Fetch venue and manager info from eventdata of a recent match
 */
async function fetchTeamVenueManagerAndForm(
  teamId: string,
  recentMatches: Match[],
  sport: string
): Promise<{ venue?: TeamVenue; manager?: TeamManager; form?: TeamFormMatch[] }> {
  const venueCacheKey = `team:venue:${teamId}`;
  const formCacheKey = `team:form:${teamId}`;

  const [cachedVenue, cachedForm] = await Promise.all([
    cacheService.get<{ venue?: TeamVenue; manager?: TeamManager }>(venueCacheKey),
    cacheService.get<TeamFormMatch[]>(formCacheKey),
  ]);

  if (cachedVenue && cachedForm) {
    return { ...cachedVenue, form: cachedForm };
  }

  const apiClient = getApiClient();

  const now = Date.now();
  const scheduledIds = recentMatches
    .filter(m => m.id && m.status === 'scheduled' && new Date(m.date).getTime() > now)
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .slice(0, 3)
    .map(m => m.id);

  const finishedIds = recentMatches
    .filter(m => m.id)
    .slice(0, 5)
    .map(m => m.id);

  const matchIdsOrdered = [...new Set([...scheduledIds, ...finishedIds])];

  let venue = cachedVenue?.venue;
  let manager = cachedVenue?.manager;
  let form = cachedForm || undefined;

  for (const matchId of matchIdsOrdered) {
    if (venue && manager && form) break;
    try {
      const eventData = await apiClient.getOnce<any>(`?task=eventdata&game_id=${matchId}`, { timeout: 5000 });
      const result = eventData?.results?.[0];
      if (!result) continue;

      const isHome = result.home?.id === teamId;

      if (result.extra) {
        const extra = result.extra;
        if (extra.stadium_data && isHome && !venue) {
          venue = {
            id: extra.stadium_data.id,
            name: extra.stadium_data.name,
            city: extra.stadium_data.city,
            country: extra.stadium_data.country,
            capacity: extra.stadium_data.capacity,
          };
        }
        const managerData = isHome ? extra.home_manager : extra.away_manager;
        if (managerData?.name && !manager) {
          manager = { id: managerData.id, name: managerData.name, country: managerData.cc };
        }
      }

      if (!form) {
        try {
          const h2hData = await apiClient.getOnce<any>(`?task=h2h&game_id=${matchId}`, { timeout: 5000 });
          if (h2hData?.success && h2hData.results) {
            const homeTeamId = result.home?.id;
            const rawForm = (homeTeamId === teamId) ? h2hData.results.home : h2hData.results.away;
            if (rawForm && Array.isArray(rawForm) && rawForm.length > 0) {
              const parsed = transformTeamForm(rawForm, teamId, sport);
              if (parsed.length > 0) {
                form = parsed;
                await cacheService.set(formCacheKey, form, 1800, 'low');
              }
            }
          }
        } catch (e: any) {
          logger.debug?.(`teams h2h fetch error: ${e?.message}`);
        }
      }
    } catch (e: any) {
      logger.debug?.(`teams eventdata fetch error: ${e?.message}`);
      continue;
    }
  }

  if (!cachedVenue && (venue || manager)) {
    await cacheService.set(venueCacheKey, { venue, manager }, 86400, 'low');
  }

  return { venue, manager, form };
}

/**
 * Get matches for a specific team from all polling caches + league fixtures + on-demand API
 */
async function getTeamMatches(teamId: string, leagueId?: string, teamCountry?: string): Promise<{ matches: Match[]; fixturesComplete: boolean }> {
  const matchMap = new Map<string, Match>();

  const liveSoccer = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
  const scheduled = await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches');
  const finished = await getMatchesWithExtended<Match>('polling:finished-soccer-matches');

  const allPolled = [...liveSoccer, ...scheduled, ...finished];
  const teamPolled = allPolled.filter(m => m.homeTeamId === teamId || m.awayTeamId === teamId);
  teamPolled.forEach(m => matchMap.set(m.id, m));

  const leagueIds = new Set<string>();
  if (leagueId) leagueIds.add(leagueId);
  teamPolled.forEach(m => { if (m.leagueId) leagueIds.add(m.leagueId); });

  if (teamCountry && !INTERNATIONAL_COUNTRY_CODES.has(teamCountry)) {
    const domesticLeagues = COUNTRY_DOMESTIC_LEAGUES[teamCountry];
    if (domesticLeagues) {
      for (const lid of domesticLeagues) {
        if (!leagueIds.has(lid)) {
          const fixtures = await cacheService.get<{ scheduled: Match[]; finished: Match[] }>(`league:fixtures:${lid}`);
          if (fixtures) {
            const inLeague = [...(fixtures.scheduled || []), ...(fixtures.finished || [])]
              .some(m => m.homeTeamId === teamId || m.awayTeamId === teamId);
            if (inLeague) leagueIds.add(lid);
          }
        }
      }
    }
  }

  for (const cupId of EUROPEAN_CUPS) {
    if (leagueIds.has(cupId)) continue;
    const cupFixtures = await cacheService.get<{ scheduled: Match[]; finished: Match[] }>(`league:fixtures:${cupId}`);
    if (cupFixtures) {
      const teamInCup = [...(cupFixtures.scheduled || []), ...(cupFixtures.finished || [])]
        .some(m => m.homeTeamId === teamId || m.awayTeamId === teamId);
      if (teamInCup) leagueIds.add(cupId);
    }
  }

  const polledIds = new Set(matchMap.keys());

  let fixturesComplete = true;
  const uncachedLeagues: string[] = [];
  for (const lid of leagueIds) {
    const leagueFixtures = await cacheService.get<{ scheduled: Match[]; finished: Match[] }>(`league:fixtures:${lid}`);
    if (leagueFixtures) {
      [...(leagueFixtures.scheduled || []), ...(leagueFixtures.finished || [])]
        .filter(m => m.homeTeamId === teamId || m.awayTeamId === teamId)
        .forEach(m => { if (!polledIds.has(m.id)) matchMap.set(m.id, m); });
    } else {
      uncachedLeagues.push(lid);
    }
  }

  const teamFixturesCacheKey = `team:fixtures:${teamId}`;
  const cachedTeamFixtures = await cacheService.get<Match[]>(teamFixturesCacheKey);
  if (cachedTeamFixtures) {
    cachedTeamFixtures.forEach(m => { if (!polledIds.has(m.id)) matchMap.set(m.id, m); });
  } else if (uncachedLeagues.length > 0 || matchMap.size === 0) {
    fixturesComplete = false;
    fetchTeamFixturesSync(teamId, teamFixturesCacheKey, teamCountry).catch((e: any) => {
      logger.debug?.(`teams fixture background fetch error: ${e?.message}`);
    });
  }

  return {
    matches: Array.from(matchMap.values())
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    fixturesComplete,
  };
}

const teamFetchInProgress = new Set<string>();

async function fetchTeamFixturesSync(teamId: string, cacheKey: string, resolvedCountry?: string): Promise<Match[]> {
  if (teamFetchInProgress.has(teamId)) return [];
  teamFetchInProgress.add(teamId);

  try {
    const matchMap = new Map<string, Match>();

    const allTeams = await cacheService.get<Team[]>('data:teams') || [];
    const team = allTeams.find(t => t.id === teamId);

    const leagueIds = new Set<string>();
    if (team?.leagueId) leagueIds.add(team.leagueId);

    let effectiveCountry = (resolvedCountry || team?.country || '').toLowerCase();

    if (!effectiveCountry || INTERNATIONAL_COUNTRY_CODES.has(effectiveCountry)) {
      const cachedVenue = await cacheService.get<{ venue?: TeamVenue; manager?: TeamManager }>(`team:venue:${teamId}`);
      if (cachedVenue?.venue?.country) {
        const venueCode = resolveCountryCode(cachedVenue.venue.country);
        if (venueCode) effectiveCountry = venueCode;
      }
    }

    if (effectiveCountry && !INTERNATIONAL_COUNTRY_CODES.has(effectiveCountry)) {
      const knownLeagues = COUNTRY_DOMESTIC_LEAGUES[effectiveCountry];
      if (knownLeagues) {
        knownLeagues.forEach(lid => leagueIds.add(lid));
      }
      for (const cupId of EUROPEAN_CUPS) {
        const cupFixtures = await cacheService.get<{ scheduled: Match[]; finished: Match[] }>(`league:fixtures:${cupId}`);
        if (cupFixtures) {
          const teamInCup = [...(cupFixtures.scheduled || []), ...(cupFixtures.finished || [])]
            .some(m => m.homeTeamId === teamId || m.awayTeamId === teamId);
          if (teamInCup) leagueIds.add(cupId);
        }
      }
    }

    const domestic = await findDomesticLeagueId(teamId, effectiveCountry);
    if (domestic) {
      leagueIds.add(domestic.leagueId);
    }

    const allMatches = [
      ...(await getMatchesWithExtended<Match>('polling:finished-soccer-matches')),
      ...(await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches')),
    ];
    for (const m of allMatches) {
      if ((m.homeTeamId === teamId || m.awayTeamId === teamId) && m.leagueId) {
        leagueIds.add(m.leagueId);
      }
    }

    const apiClient = getApiClient();

    const fetchLeagueMatches = async (leagueId: string): Promise<Match[]> => {
      const fixCacheKey = `league:fixtures:${leagueId}`;
      const cached = await cacheService.get<{ scheduled: Match[]; finished: Match[] }>(fixCacheKey);
      if (cached) {
        return [...(cached.scheduled || []), ...(cached.finished || [])];
      }

      const fetchWithRetry = async (url: string): Promise<any> => {
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            return await apiClient.getOnce<any>(url, { timeout: 12000 });
          } catch (e: any) {
            logger.debug?.(`teams league fetch retry ${attempt}: ${e?.message}`);
            if (attempt === 3) return null;
          }
        }
        return null;
      };

      const [sData, fData] = await Promise.all([
        fetchWithRetry(`?task=predata&sport=soccer&league=${leagueId}`),
        fetchWithRetry(`?task=enddata&sport=soccer&league=${leagueId}`),
      ]);

      const scheduled = sData ? parseScheduledSoccerMatches(sData) : [];
      const finished = fData ? parseFinishedSoccerMatches(fData) : [];

      if (scheduled.length > 0 || finished.length > 0) {
        await cacheService.set(fixCacheKey, { scheduled, finished }, 1800, 'low');
      }

      return [...scheduled, ...finished];
    };

    const leagueArray = Array.from(leagueIds).slice(0, 8);
    const results = await Promise.allSettled(leagueArray.map(fetchLeagueMatches));

    const seasonStart = new Date();
    seasonStart.setMonth(seasonStart.getMonth() - 12);
    const seasonStartTs = seasonStart.getTime();

    for (const result of results) {
      if (result.status !== 'fulfilled') continue;
      result.value
        .filter(m => {
          if (m.homeTeamId !== teamId && m.awayTeamId !== teamId) return false;
          if (m.date) {
            const matchTs = new Date(m.date).getTime();
            if (!isNaN(matchTs) && matchTs < seasonStartTs) return false;
          }
          return true;
        })
        .forEach(m => matchMap.set(m.id, m));
    }

    const teamMatches = Array.from(matchMap.values());
    if (teamMatches.length > 0) {
      await cacheService.set(cacheKey, teamMatches, 3600, 'medium');
    }

    logger.info(`Sync fetch for team ${teamId}: found ${teamMatches.length} matches from ${leagueArray.length} leagues`);
    return teamMatches;
  } catch (error) {
    logger.warn(`Fixture fetch failed for team ${teamId}:`, error);
    return [];
  } finally {
    teamFetchInProgress.delete(teamId);
  }
}


