import { Request, Response, NextFunction } from 'express';
import { getCacheService } from '../services/cache.service.js';
import { SearchResults, Team, League, Player, IndividualAthlete, Match } from '../../shared/types/index.js';
import { ValidationError } from '../utils/errors.js';
import { getMatchesWithExtended } from '../utils/cache-helpers.js';
import { STATIC_TO_API_ID } from '../data/static-leagues.js';

const COUNTRY_NAMES: Record<string, string> = {
  'ru': 'россия', 'gb': 'англия', 'es': 'испания', 'de': 'германия', 'it': 'италия', 'fr': 'франция',
  'nl': 'нидерланды', 'pt': 'португалия', 'be': 'бельгия', 'tr': 'турция', 'dk': 'дания', 'ch': 'швейцария',
  'at': 'австрия', 'pl': 'польша', 'cz': 'чехия', 'hr': 'хорватия', 'rs': 'сербия', 'gr': 'греция',
  'ro': 'румыния', 'bg': 'болгария', 'il': 'израиль', 'no': 'норвегия', 'se': 'швеция', 'sk': 'словакия',
  'si': 'словения', 'br': 'бразилия', 'ar': 'аргентина', 'co': 'колумбия', 'cl': 'чили', 'uy': 'уругвай',
  'py': 'парагвай', 'pe': 'перу', 'ec': 'эквадор', 'sa': 'саудовская аравия', 'us': 'сша', 'jp': 'япония',
  'kr': 'южная корея', 'au': 'австралия', 'in': 'индия', 'cn': 'китай', 'mx': 'мексика', 'ua': 'украина',
  'hu': 'венгрия', 'fi': 'финляндия', 'cy': 'кипр', 'kz': 'казахстан', 'by': 'беларусь', 'am': 'армения',
  'ge': 'грузия', 'az': 'азербайджан', 'uz': 'узбекистан', 'ae': 'оаэ', 'qa': 'катар', 'ir': 'иран',
  'th': 'таиланд', 'eg': 'египет', 'ma': 'марокко', 'tn': 'тунис', 'za': 'юар', 'ng': 'нигерия',
  'ie': 'ирландия', 'is': 'исландия', 'ba': 'босния', 'md': 'молдова', 'al': 'албания', 'me': 'черногория',
  'ca': 'канада', 'hk': 'гонконг', 'mt': 'мальта', 'bh': 'бахрейн', 'iq': 'ирак', 'kw': 'кувейт',
  'fo': 'фарерские острова', 'kh': 'камбоджа', 'sc': 'шотландия',
};

const LEAGUE_PRIORITY: Record<string, number> = {
  '1040': 10, '1067': 11, '34541': 12, '1102': 13, '1131': 14, '32482': 15, '445': 16,
  '153': 20, 'static_ru_1': 20, '94': 21, 'static_gb_1': 21, '38223': 22, 'static_es_1': 22,
  '123': 23, 'static_de_1': 23, '199': 24, 'static_it_1': 24, '99': 25, 'static_fr_1': 25,
  '66': 26, 'static_nl_1': 26, '172': 27, 'static_pt_1': 27, '95': 28, 'static_be_1': 28,
  '901': 30, '39111': 31, '49': 32, '74': 33, '166': 34, '125': 35, '39163': 36,
  '30613': 37, '175': 38, '910': 39, '2780': 40, '203': 41, '230': 42, '921': 43,
  '880': 50, '221': 51, '72': 52, '190': 53, '876': 54, '21843': 55, '527': 56,
  '916': 57, '39135': 58, '103': 60, '63': 61,
  '587': 70, '39645': 71, '170': 72, '523': 74, '611': 75,
  '155': 80, '26549': 81, '254': 82, '39728': 83, '243': 84, '257': 85, '34422': 86, '34423': 87,
  '34172': 90, '242': 91, '895': 92, '8910': 93, '1727': 94, '1559': 95,
};

const COUNTRY_PRI: Record<string, number> = {
  'ru': 20, 'gb': 21, 'es': 22, 'de': 23, 'it': 24, 'fr': 25, 'nl': 26, 'pt': 27, 'be': 28,
  'tr': 31, 'dk': 32, 'ch': 33, 'at': 34, 'pl': 35, 'cz': 36, 'hr': 37, 'rs': 38, 'gr': 39,
  'ro': 40, 'bg': 41, 'il': 42, 'no': 43, 'se': 44,
  'br': 80, 'ar': 81, 'co': 82, 'ua': 100, 'us': 91, 'jp': 92, 'kr': 93, 'au': 94,
};

const cacheService = getCacheService();

function matchesWordStart(text: string, query: string): boolean {
  if (text.startsWith(query)) return true;
  const separators = /[\s\-–—_.,:;()/\\|]+/;
  const words = text.split(separators);
  return words.some(word => word.startsWith(query));
}

function filterMatchesByTeamName(matches: Match[], query: string, limit: number): Match[] {
  return matches
    .filter(match =>
      matchesWordStart(match.homeTeam.toLowerCase(), query) ||
      matchesWordStart(match.awayTeam.toLowerCase(), query)
    )
    .slice(0, limit);
}

/**
 * Search across teams, leagues, players, and matches
 *
 * Architecture: Reads directly from polling caches without additional result caching.
 * This ensures fresh data and avoids cache bloat from varied search queries.
 */
export async function search(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { q: query, type = 'all', limit = '10', sport } = req.query;

    if (!query || typeof query !== 'string') {
      throw new ValidationError('Search query is required');
    }

    if (query.length < 2) {
      throw new ValidationError('Search query must be at least 2 characters');
    }

    const searchLimit = parseInt(limit as string);
    const searchQuery = query.toLowerCase();

    const results: SearchResults = {
      teams: [],
      leagues: [],
      players: [],
      athletes: [],
      matches: {
        live: [],
        scheduled: [],
        finished: [],
      },
    };

    // Search teams
    if (type === 'all' || type === 'teams') {
      const cachedTeams = await cacheService.get<Team[]>('data:teams') || [];
      const teamMap = new Map<string, Team>();
      for (const t of cachedTeams) teamMap.set(t.id, t);

      const sportFilter = (sport && typeof sport === 'string' && sport !== 'all') ? sport : null;
      const sportsToScan = sportFilter ? [sportFilter] : ['soccer', 'tennis', 'basketball', 'hockey'];
      for (const s of sportsToScan) {
        const sportImgKey = s === 'hockey' ? 'icehockey' : s;
        const keys = [
          `polling:live-${s}-matches`,
          `polling:scheduled-${s}-matches`,
          `polling:finished-${s}-matches`,
          `polling:scheduled-${s}-matches:extended`,
          `polling:finished-${s}-matches:extended`,
        ];
        for (const key of keys) {
          const matches = await cacheService.get<Match[]>(key) || [];
          for (const m of matches) {
            if (m.homeTeamId && !teamMap.has(m.homeTeamId)) {
              teamMap.set(m.homeTeamId, {
                id: m.homeTeamId,
                name: m.homeTeam,
                logo: m.homeTeamLogo || `https://bookiesapi.com/api/team_img/${sportImgKey}/${m.homeTeamId}.png`,
                country: m.country || '',
                leagueId: String(m.leagueId || ''),
              });
            }
            if (m.awayTeamId && !teamMap.has(m.awayTeamId)) {
              teamMap.set(m.awayTeamId, {
                id: m.awayTeamId,
                name: m.awayTeam,
                logo: m.awayTeamLogo || `https://bookiesapi.com/api/team_img/${sportImgKey}/${m.awayTeamId}.png`,
                country: m.country || '',
                leagueId: String(m.leagueId || ''),
              });
            }
          }
        }
      }

      const teams = Array.from(teamMap.values());

      results.teams = teams
        .filter(team => {
          if (sportFilter) {
            const logo = team.logo || '';
            const apiSport = sportFilter === 'hockey' ? 'icehockey' : sportFilter;
            if (!logo.includes(`/team_img/${apiSport}/`)) return false;
          }
          return matchesWordStart(team.name.toLowerCase(), searchQuery) ||
            matchesWordStart(team.country?.toLowerCase() || '', searchQuery);
        })
        .sort((a, b) => {
          const aName = a.name.toLowerCase();
          const bName = b.name.toLowerCase();
          const aExact = aName.startsWith(searchQuery) ? 0 : matchesWordStart(aName, searchQuery) ? 1 : 2;
          const bExact = bName.startsWith(searchQuery) ? 0 : matchesWordStart(bName, searchQuery) ? 1 : 2;
          if (aExact !== bExact) return aExact - bExact;
          const aPri = a.leagueId ? (LEAGUE_PRIORITY[a.leagueId] ?? (COUNTRY_PRI[a.country?.toLowerCase() || ''] ?? 999)) : (COUNTRY_PRI[a.country?.toLowerCase() || ''] ?? 999);
          const bPri = b.leagueId ? (LEAGUE_PRIORITY[b.leagueId] ?? (COUNTRY_PRI[b.country?.toLowerCase() || ''] ?? 999)) : (COUNTRY_PRI[b.country?.toLowerCase() || ''] ?? 999);
          if (aPri !== bPri) return aPri - bPri;
          const aId = parseInt(a.id) || 999999999;
          const bId = parseInt(b.id) || 999999999;
          return aId - bId;
        })
        .slice(0, searchLimit);
    }

    if (type === 'all' || type === 'leagues') {
      const sportFilter = (sport && typeof sport === 'string' && sport !== 'all') ? sport : null;

      const staticLeagues = await cacheService.get<League[]>('data:leagues') || [];

      const leagueMap = new Map<string, League & { sport?: string }>();
      if (!sportFilter || sportFilter === 'soccer') {
        for (const l of staticLeagues) {
          const key = String(l.id || l.name);
          leagueMap.set(key, { ...l, sport: 'soccer' });
        }
      }

      const sportTypes = sportFilter
        ? [sportFilter]
        : ['soccer', 'tennis', 'basketball', 'hockey'];
      const pollKeys = sportTypes.flatMap(s => [
        `polling:live-${s}-matches`,
        `polling:scheduled-${s}-matches`,
        `polling:finished-${s}-matches`,
      ]);
      for (const key of pollKeys) {
        const matches = await cacheService.get<Match[]>(key) || [];
        for (const m of matches) {
          const lid = String(m.leagueId || m.league || '');
          if (lid && !leagueMap.has(lid)) {
            leagueMap.set(lid, {
              id: m.leagueId || '',
              name: m.league,
              country: m.country || '',
              sport: m.sport || 'soccer',
            } as League & { sport?: string });
          }
        }
      }

      const allLeagues = Array.from(leagueMap.values())
        .map(l => {
          const lid = String(l.id);
          if (lid.startsWith('static_')) {
            const realId = STATIC_TO_API_ID[lid];
            if (realId && leagueMap.has(realId)) return null; // duplicate — skip
            if (realId) return { ...l, id: realId }; // shallow copy, don't mutate cache
          }
          return l;
        })
        .filter((l): l is League => l !== null);
      results.leagues = allLeagues
        .filter(league => {
          const name = league.name?.toLowerCase() || '';
          const country = league.country?.toLowerCase() || '';
          const countryName = COUNTRY_NAMES[country] || '';
          return matchesWordStart(name, searchQuery) ||
            matchesWordStart(country, searchQuery) ||
            matchesWordStart(countryName, searchQuery);
        })
        .sort((a, b) => {
          const aName = a.name?.toLowerCase() || '';
          const bName = b.name?.toLowerCase() || '';
          const aExact = matchesWordStart(aName, searchQuery) ? 0 : 1;
          const bExact = matchesWordStart(bName, searchQuery) ? 0 : 1;
          if (aExact !== bExact) return aExact - bExact;
          const aPri = LEAGUE_PRIORITY[a.id] ?? (COUNTRY_PRI[a.country?.toLowerCase()] ?? 999);
          const bPri = LEAGUE_PRIORITY[b.id] ?? (COUNTRY_PRI[b.country?.toLowerCase()] ?? 999);
          if (aPri !== bPri) return aPri - bPri;
          return aName.localeCompare(bName);
        })
        .slice(0, searchLimit);
    }

    // Search players
    if (type === 'all' || type === 'players') {
      const players = await cacheService.get<Player[]>('data:players') || [];
      results.players = players
        .filter(player =>
          player.name.toLowerCase().includes(searchQuery) ||
          player.position?.toLowerCase().includes(searchQuery)
        )
        .slice(0, searchLimit);
    }

    // Search athletes (tennis, etc.)
    if (type === 'all' || type === 'players') {
      const athletes = await cacheService.get<IndividualAthlete[]>('data:athletes') || [];
      results.athletes = athletes
        .filter(athlete =>
          athlete.name.toLowerCase().includes(searchQuery) ||
          athlete.country?.toLowerCase().includes(searchQuery)
        )
        .slice(0, searchLimit);
    }

    // Search matches across all statuses - read directly from polling caches
    if (type === 'all') {
      // Live matches (soccer + tennis)
      const liveSoccer = await cacheService.get<Match[]>('polling:live-soccer-matches') || [];
      const liveTennis = await cacheService.get<Match[]>('polling:live-tennis-matches') || [];
      results.matches.live = filterMatchesByTeamName([...liveSoccer, ...liveTennis], searchQuery, searchLimit);

      // Scheduled matches (including extended dates)
      const scheduledSoccer = await getMatchesWithExtended<Match>('polling:scheduled-soccer-matches');
      const scheduledTennis = await getMatchesWithExtended<Match>('polling:scheduled-tennis-matches');
      results.matches.scheduled = filterMatchesByTeamName([...scheduledSoccer, ...scheduledTennis], searchQuery, searchLimit);

      // Finished matches (including extended dates)
      const finishedSoccer = await getMatchesWithExtended<Match>('polling:finished-soccer-matches');
      const finishedTennis = await getMatchesWithExtended<Match>('polling:finished-tennis-matches');
      results.matches.finished = filterMatchesByTeamName([...finishedSoccer, ...finishedTennis], searchQuery, searchLimit);
    }

    res.json({
      success: true,
      data: results,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
}
