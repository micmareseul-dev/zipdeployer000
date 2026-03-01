import { Match, League, Team, TennisMatch, BasketballMatch, HockeyMatch, SquadPlayer } from '../../shared/types/index.js';
import logger from '../utils/logger.js';
import { setPlayerCc, getPlayerCc } from './tennis-player-cache.js';
import { getSqlite } from '../db/index.js';

type CardsCacheEntry = { redCards?: { home: number; away: number }; yellowCards?: { home: number; away: number }; updatedAt: number };
const matchCardsCache = new Map<string, CardsCacheEntry>();

type PenaltyCacheEntry = { penaltyScore?: { home: number; away: number }; updatedAt: number };
const matchPenaltyCache = new Map<string, PenaltyCacheEntry>();

const CARDS_CACHE_TTL = 4 * 60 * 60 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const [id, entry] of matchCardsCache) {
    if (now - entry.updatedAt > CARDS_CACHE_TTL) {
      matchCardsCache.delete(id);
    }
  }
  for (const [id, entry] of matchPenaltyCache) {
    if (now - entry.updatedAt > CARDS_CACHE_TTL) {
      matchPenaltyCache.delete(id);
    }
  }
}, 30 * 60 * 1000);

let penaltyTableCreated = false;
function ensurePenaltyTable() {
  if (penaltyTableCreated) return;
  try {
    const sqlite = getSqlite();
    sqlite.exec(`CREATE TABLE IF NOT EXISTS match_penalties (
      match_id TEXT PRIMARY KEY,
      home_score INTEGER NOT NULL,
      away_score INTEGER NOT NULL,
      rt_home INTEGER NOT NULL DEFAULT 0,
      rt_away INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    )`);
    try {
      sqlite.exec(`ALTER TABLE match_penalties ADD COLUMN rt_home INTEGER NOT NULL DEFAULT 0`);
    } catch {}
    try {
      sqlite.exec(`ALTER TABLE match_penalties ADD COLUMN rt_away INTEGER NOT NULL DEFAULT 0`);
    } catch {}
    penaltyTableCreated = true;
  } catch (e: any) { logger.debug(`SQLite ensurePenaltyTable failed: ${e?.message}`); }
}

export function getMatchCardsCache() {
  return matchCardsCache;
}

export function setMatchPenalty(matchId: string, penaltyScore: { home: number; away: number }, regularTimeScore?: { home: number; away: number }) {
  matchPenaltyCache.set(matchId, { penaltyScore, updatedAt: Date.now() });
  try {
    ensurePenaltyTable();
    const sqlite = getSqlite();
    const rtHome = regularTimeScore?.home ?? 0;
    const rtAway = regularTimeScore?.away ?? 0;
    sqlite.prepare(
      `INSERT OR REPLACE INTO match_penalties (match_id, home_score, away_score, rt_home, rt_away, updated_at) VALUES (?, ?, ?, ?, ?, ?)`
    ).run(matchId, penaltyScore.home, penaltyScore.away, rtHome, rtAway, Date.now());
  } catch (e: any) { logger.debug(`SQLite setMatchPenalty failed for ${matchId}: ${e?.message}`); }
}

export type PenaltyData = { penaltyScore: { home: number; away: number }; rtScore: { home: number; away: number } };

export function getMatchPenaltyPersistent(matchId: string): PenaltyData | undefined {
  const mem = matchPenaltyCache.get(matchId);
  if (mem?.penaltyScore) {
    try {
      ensurePenaltyTable();
      const sqlite = getSqlite();
      const row = sqlite.prepare(`SELECT rt_home, rt_away FROM match_penalties WHERE match_id = ?`).get(matchId) as { rt_home: number; rt_away: number } | undefined;
      return { penaltyScore: mem.penaltyScore, rtScore: { home: row?.rt_home ?? 0, away: row?.rt_away ?? 0 } };
    } catch (e: any) { logger.debug(`SQLite getMatchPenaltyPersistent read failed for ${matchId}: ${e?.message}`); }
    return { penaltyScore: mem.penaltyScore, rtScore: { home: 0, away: 0 } };
  }
  try {
    ensurePenaltyTable();
    const sqlite = getSqlite();
    const row = sqlite.prepare(`SELECT home_score, away_score, rt_home, rt_away FROM match_penalties WHERE match_id = ?`).get(matchId) as { home_score: number; away_score: number; rt_home: number; rt_away: number } | undefined;
    if (row) {
      const ps = { home: row.home_score, away: row.away_score };
      matchPenaltyCache.set(matchId, { penaltyScore: ps, updatedAt: Date.now() });
      return { penaltyScore: ps, rtScore: { home: row.rt_home, away: row.rt_away } };
    }
  } catch (e: any) { logger.debug(`SQLite getMatchPenaltyPersistent fallback failed: ${e?.message}`); }
  return undefined;
}

export function getAllPenalties(): Map<string, PenaltyData> {
  const result = new Map<string, PenaltyData>();
  try {
    ensurePenaltyTable();
    const sqlite = getSqlite();
    const rows = sqlite.prepare(`SELECT match_id, home_score, away_score, rt_home, rt_away FROM match_penalties`).all() as Array<{ match_id: string; home_score: number; away_score: number; rt_home: number; rt_away: number }>;
    for (const row of rows) {
      result.set(row.match_id, {
        penaltyScore: { home: row.home_score, away: row.away_score },
        rtScore: { home: row.rt_home, away: row.rt_away },
      });
    }
  } catch (e: any) { logger.debug(`SQLite getAllPenalties failed: ${e?.message}`); }
  return result;
}

export function parsePeriodScore(p: any): { home: number; away: number } | null {
  if (!p) return null;
  if (typeof p === 'string') {
    const pp = p.split(/[:\-]/);
    return { home: parseInt(pp[0]) || 0, away: parseInt(pp[1]) || 0 };
  }
  if (p?.home !== undefined) {
    return { home: parseInt(p.home) || 0, away: parseInt(p.away) || 0 };
  }
  return null;
}

function detectPenaltyFromScores(scores: any): { penaltyScore?: { home: number; away: number }; rtHome: number; rtAway: number } {
  if (!scores) return { rtHome: 0, rtAway: 0 };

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

  const lastRegPeriod = penaltyScore
    ? (scores['3'] ? '3' : (scores['2'] ? '2' : '1'))
    : (scores['3'] ? '3' : (scores['2'] ? '2' : '1'));
  const rtParsed = parsePeriodScore(scores[lastRegPeriod]);
  const rtHome = rtParsed?.home ?? 0;
  const rtAway = rtParsed?.away ?? 0;

  return { penaltyScore, rtHome, rtAway };
}

const TRANSLITERATION_MAP: Record<string, string> = {
  'a': 'а', 'b': 'б', 'c': 'к', 'd': 'д', 'e': 'е', 'f': 'ф', 'g': 'г',
  'h': 'х', 'i': 'и', 'j': 'дж', 'k': 'к', 'l': 'л', 'm': 'м', 'n': 'н',
  'o': 'о', 'p': 'п', 'q': 'к', 'r': 'р', 's': 'с', 't': 'т', 'u': 'у',
  'v': 'в', 'w': 'в', 'x': 'кс', 'y': 'и', 'z': 'з',
};

const DIGRAPH_MAP: Record<string, string> = {
  'sh': 'ш', 'ch': 'ч', 'th': 'т', 'zh': 'ж', 'ph': 'ф', 'kh': 'х',
  'ck': 'к', 'gh': 'г', 'wh': 'в', 'sch': 'ш', 'tch': 'тч',
  'tion': 'шн', 'sion': 'жн',
  'ee': 'и', 'oo': 'у', 'ou': 'ау', 'ea': 'и',
  'ai': 'ей', 'ay': 'ей', 'ey': 'ей',
  'ow': 'оу', 'aw': 'о',
  'ie': 'и', 'ei': 'ей',
};

function transliterateWord(word: string): string {
  if (/[а-яА-ЯёЁ]/.test(word)) return word;
  if (!/[a-zA-Z]/.test(word)) return word;

  const upper = word === word.toUpperCase() && word.length > 1;
  const titleCase = word[0] === word[0].toUpperCase() && word.length > 1;
  const lower = word.toLowerCase();
  let result = '';
  let i = 0;

  while (i < lower.length) {
    let matched = false;
    for (let len = 4; len >= 2; len--) {
      const chunk = lower.substring(i, i + len);
      if (DIGRAPH_MAP[chunk]) {
        result += DIGRAPH_MAP[chunk];
        i += len;
        matched = true;
        break;
      }
    }
    if (!matched) {
      const ch = lower[i];
      result += TRANSLITERATION_MAP[ch] || ch;
      i++;
    }
  }

  if (upper) return result.toUpperCase();
  if (titleCase) return result.charAt(0).toUpperCase() + result.slice(1);
  return result;
}

const TRANSLITERATE_EXCEPTIONS = new Set(['fifa', 'uefa']);

function transliterate(text: string): string {
  if (!text) return text;
  if (/[а-яА-ЯёЁ]/.test(text)) return text;
  return text.replace(/[a-zA-Z]+/g, (word) => {
    if (TRANSLITERATE_EXCEPTIONS.has(word.toLowerCase())) return word.toUpperCase();
    return transliterateWord(word);
  });
}

const LEAGUE_NAME_FIXES: [RegExp, string][] = [
  [/(?:УЕФА|UEFA)\s*Чампионс Лигуе/i, 'Лига Чемпионов UEFA'],
  [/(?:УЕФА|UEFA)\s*Еуропа Конференке Лигуе/i, 'Лига Конференций UEFA'],
  [/(?:УЕФА|UEFA)\s*Еуропа Лигуе/i, 'Лига Европы UEFA'],
  [/(?:УЕФА|UEFA)\s*Супер Куп/i, 'Суперкубок UEFA'],
  [/(?:УЕФА|UEFA)\s*Нашнс Лигуе/i, 'Лига Наций UEFA'],
  [/Чампионс Лигуе/i, 'Лига Чемпионов'],
  [/Еуропа Конференке Лигуе/i, 'Лига Конференций'],
  [/Еуропа Лигуе/i, 'Лига Европы'],
  [/УЕФА/g, 'UEFA'],
  [/^Лигуе 1\b/i, 'Лига 1'],
  [/^Лигуе 2\b/i, 'Лига 2'],
  [/^Примера Дивисион\b/i, 'Примера Дивизион'],
  [/^Ла Лига\b/i, 'Ла Лига'],
  [/^Премьер Лигуе\b/i, 'Премьер-Лига'],
  [/^Премиер Лигуе\b/i, 'Премьер-Лига'],
  [/^Бундеслига\b/i, 'Бундеслига'],
  [/^Серие А\b/i, 'Серия А'],
  [/^Серие Б\b/i, 'Серия Б'],
  [/^Ередивисие\b/i, 'Эредивизи'],
  [/^Супер Лиг\b/i, 'Суперлига'],
  [/^Копа Либертадорес\b/i, 'Кубок Либертадорес'],
  [/^Копа Судамерикана\b/i, 'Кубок Южной Америки'],
  [/^Куп\b/i, 'Кубок'],
  [/\bКвалификашн\b/i, 'Квалификация'],
  [/\bКвал\.\b/i, 'Квал.'],
  [/\bПлаи-оффс?\b/i, 'Плей-офф'],
  [/\bРелегашн\b/i, 'Понижение'],
  [/\bЧемпионшип\b/i, 'Чемпионшип'],
  [/\bСуперкуп\b/i, 'Суперкубок'],
];

function fixLeagueName(name: string): string {
  if (!name) return name;
  let result = name;
  for (const [pattern, replacement] of LEAGUE_NAME_FIXES) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

/**
 * Build team logo URL from team ID
 * Returns undefined if teamId is missing or '0'
 */
function buildTeamLogoUrl(teamId: string | undefined, sport: 'soccer' | 'tennis' | 'basketball' | 'icehockey' = 'soccer'): string | undefined {
  if (!teamId || teamId === '0') return undefined;
  return `https://bookiesapi.com/api/team_img/${sport}/${teamId}.png`;
}

/** Filter out eSoccer/cyber-soccer matches from raw API data */
function isEsoccer(game: any): boolean {
  const name = game.league?.name || '';
  return /^esoccer/i.test(name);
}

/**
 * Parse live soccer matches from Bookies API
 */
export function parseLiveSoccerMatches(rawData: any): Match[] {
  try {
    if (!rawData || !rawData.games_live) {
      logger.warn('No games_live data in response');
      return [];
    }

    const filteredGames = rawData.games_live.filter((game: any) => !isEsoccer(game));

    const matches = filteredGames.map((game: any): Match => {
      // Parse score (format: "1:2")
      const scoreParts = game.score?.split(':') || [];
      const homeScore = scoreParts[0] ? parseInt(scoreParts[0], 10) : undefined;
      const awayScore = scoreParts[1] ? parseInt(scoreParts[1], 10) : undefined;

      const phaseData = detectSoccerPhase(game);

      let correctedHomeScore = homeScore;
      let correctedAwayScore = awayScore;

      if (phaseData.matchPhase === 'PEN' && phaseData.penaltyScore) {
        const detected = detectPenaltyFromScores(game.scores);
        setMatchPenalty(game.game_id, phaseData.penaltyScore, { home: detected.rtHome, away: detected.rtAway });
        correctedHomeScore = detected.rtHome;
        correctedAwayScore = detected.rtAway;
      }

      return {
        id: game.game_id,
        homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
        awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
        homeScore: correctedHomeScore,
        awayScore: correctedAwayScore,
        league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown League',
        leagueId: game.league?.id || '',
        status: 'live',
        time: game.timer || '',
        date: new Date(parseInt(game.time) * 1000).toISOString(),
        country: game.league?.cc || '',
        homeTeamId: game.home?.id || '',
        awayTeamId: game.away?.id || '',
        homeTeamLogo: buildTeamLogoUrl(game.home?.id, 'soccer'),
        awayTeamLogo: buildTeamLogoUrl(game.away?.id, 'soccer'),
        liveData: {
          currentMinute: parseMinute(game.timer),
        },
        sport: 'soccer',
        matchPhase: phaseData.matchPhase as any,
        addedTime: phaseData.addedTime,
        penaltyScore: phaseData.penaltyScore,
      };
    });

    logger.info(`Parsed ${matches.length} live soccer matches`);
    return matches;
  } catch (error) {
    logger.error('Error parsing live soccer matches:', error);
    return [];
  }
}

/**
 * Parse live tennis matches from Bookies API
 */
export function parseLiveTennisMatches(rawData: any): TennisMatch[] {
  try {
    if (!rawData || !rawData.games_live) {
      logger.warn('No games_live data in tennis response');
      return [];
    }

    const matches = rawData.games_live.map((game: any): TennisMatch => {
      const sets = parseTennisSets(game.score);

      const homeSets = sets.filter(s => isSetComplete(s.homeGames, s.awayGames) && (s.homeGames ?? 0) > (s.awayGames ?? 0)).length;
      const awaySets = sets.filter(s => isSetComplete(s.homeGames, s.awayGames) && (s.awayGames ?? 0) > (s.homeGames ?? 0)).length;

      const allSetsComplete = sets.length > 0 && sets.every(s => isSetComplete(s.homeGames, s.awayGames));
      const isDoubles = (game.home?.name || '').includes('/');
      const isChampionTiebreak = homeSets === 1 && awaySets === 1 && sets.length === 3 && isDoubles;
      const lastSet = sets[sets.length - 1];
      const championTiebreakFinished = isChampionTiebreak && lastSet &&
        lastSet.homeGames !== null && lastSet.awayGames !== null &&
        (Math.max(lastSet.homeGames, lastSet.awayGames) >= 10) &&
        (Math.abs(lastSet.homeGames - lastSet.awayGames) >= 2);
      const singlesHighScoreTiebreak = !isDoubles && homeSets === 1 && awaySets === 1 && sets.length === 3 && lastSet &&
        lastSet.homeGames !== null && lastSet.awayGames !== null &&
        (Math.max(lastSet.homeGames, lastSet.awayGames) >= 10) &&
        (Math.abs(lastSet.homeGames - lastSet.awayGames) >= 2);
      const matchFinishedByScore = (allSetsComplete && (homeSets >= 2 || awaySets >= 2)) || championTiebreakFinished || singlesHighScoreTiebreak;

      let finalHomeSets = homeSets;
      let finalAwaySets = awaySets;
      if ((championTiebreakFinished || singlesHighScoreTiebreak) && lastSet) {
        if ((lastSet.homeGames ?? 0) > (lastSet.awayGames ?? 0)) finalHomeSets++;
        else finalAwaySets++;
      }

      const match: TennisMatch = {
        id: game.game_id,
        homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
        awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
        homeScore: finalHomeSets,
        awayScore: finalAwaySets,
        league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown Tournament',
        leagueId: game.league?.id || '',
        status: matchFinishedByScore ? 'finished' : 'live',
        date: new Date(parseInt(game.time) * 1000).toISOString(),
        country: game.league?.cc || '',
        homeTeamId: game.home?.id || '',
        awayTeamId: game.away?.id || '',
        homeCc: game.home?.cc || '',
        awayCc: game.away?.cc || '',
        rawScore: game.score || '',
        sets,
        sport: 'tennis',
      };

      if (!game.home?.name?.includes('/') && game.home?.cc) {
        setPlayerCc(match.homeTeam, game.home.cc);
      }
      if (!game.away?.name?.includes('/') && game.away?.cc) {
        setPlayerCc(match.awayTeam, game.away.cc);
      }

      if (game.home?.name?.includes('/')) {
        const homePlayers = match.homeTeam.split('/').map((n: string) => n.trim());
        match.homePlayersCc = homePlayers.map((name: string) => getPlayerCc(name));
        const awayPlayers = match.awayTeam.split('/').map((n: string) => n.trim());
        match.awayPlayersCc = awayPlayers.map((name: string) => getPlayerCc(name));
      } else {
        if (!match.homeCc) match.homeCc = getPlayerCc(match.homeTeam);
        if (!match.awayCc) match.awayCc = getPlayerCc(match.awayTeam);
      }

      return match;
    });

    const seen = new Set<string>();
    const deduped = matches.filter((m: TennisMatch) => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
    logger.info(`Parsed ${deduped.length} live tennis matches`);
    return deduped;
  } catch (error) {
    logger.error('Error parsing live tennis matches:', error);
    return [];
  }
}

/**
 * Parse soccer matches with detailed statistics
 */
export function parseSoccerStats(rawData: any): Match[] {
  try {
    if (!rawData || !rawData.results) {
      logger.warn('No results data in soccer stats response');
      return [];
    }

    const filteredResults = rawData.results.filter((game: any) => !isEsoccer(game));

    const matches = filteredResults.map((game: any): Match => {
      // Parse score (format: "2-0" in stats endpoint, different from "2:0" in live)
      const scoreParts = game.ss?.split('-') || [];
      const homeScore = scoreParts[0] ? parseInt(scoreParts[0], 10) : undefined;
      const awayScore = scoreParts[1] ? parseInt(scoreParts[1], 10) : undefined;

      // Parse timer object (tm = minute, ts = seconds)
      const timerStr = game.timer?.tm ? `${game.timer.tm}:${String(game.timer.ts || 0).padStart(2, '0')}` : '';

      // Detect match phase using timer object + time_status + scores
      const phase = detectSoccerPhase(game);

      const redCards = game.stats?.redcards ? {
        home: parseInt(game.stats.redcards[0]),
        away: parseInt(game.stats.redcards[1]),
      } : undefined;
      const yellowCards = game.stats?.yellowcards ? {
        home: parseInt(game.stats.yellowcards[0]),
        away: parseInt(game.stats.yellowcards[1]),
      } : undefined;

      if (redCards || yellowCards) {
        matchCardsCache.set(game.id, { redCards, yellowCards, updatedAt: Date.now() });
      }

      return {
        id: game.id,
        homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
        awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
        homeScore,
        awayScore,
        league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown League',
        leagueId: game.league?.id || '',
        status: 'live',
        time: timerStr,
        date: new Date(parseInt(game.time) * 1000).toISOString(),
        country: game.league?.cc || '',
        homeTeamId: game.home?.id || '',
        awayTeamId: game.away?.id || '',
        homeTeamLogo: buildTeamLogoUrl(game.home?.id, 'soccer'),
        awayTeamLogo: buildTeamLogoUrl(game.away?.id, 'soccer'),
        liveData: {
          currentMinute: game.timer?.tm,
          possession: game.stats?.possession_rt ? {
            home: parseInt(game.stats.possession_rt[0]),
            away: parseInt(game.stats.possession_rt[1]),
          } : undefined,
          corners: game.stats?.corners ? {
            home: parseInt(game.stats.corners[0]),
            away: parseInt(game.stats.corners[1]),
          } : undefined,
          offsides: game.stats?.offsides ? {
            home: parseInt(game.stats.offsides[0]),
            away: parseInt(game.stats.offsides[1]),
          } : undefined,
          fouls: game.stats?.fouls ? {
            home: parseInt(game.stats.fouls[0]),
            away: parseInt(game.stats.fouls[1]),
          } : undefined,
          goalAttempts: game.stats?.goalattempts ? {
            home: parseInt(game.stats.goalattempts[0]),
            away: parseInt(game.stats.goalattempts[1]),
          } : undefined,
          saves: game.stats?.saves ? {
            home: parseInt(game.stats.saves[0]),
            away: parseInt(game.stats.saves[1]),
          } : undefined,
          yellowCards,
          redCards,
        },
        statistics: game.stats ? {
          shotsOnTarget: game.stats.on_target ? {
            home: parseInt(game.stats.on_target[0]),
            away: parseInt(game.stats.on_target[1]),
          } : undefined,
          shotsOffTarget: game.stats.off_target ? {
            home: parseInt(game.stats.off_target[0]),
            away: parseInt(game.stats.off_target[1]),
          } : undefined,
          attacks: game.stats.attacks ? {
            home: parseInt(game.stats.attacks[0]),
            away: parseInt(game.stats.attacks[1]),
          } : undefined,
          dangerousAttacks: game.stats.dangerous_attacks ? {
            home: parseInt(game.stats.dangerous_attacks[0]),
            away: parseInt(game.stats.dangerous_attacks[1]),
          } : undefined,
        } : undefined,
        matchPhase: phase.matchPhase as Match['matchPhase'],
        addedTime: phase.addedTime,
        penaltyScore: phase.penaltyScore,
        sport: 'soccer',
      };
    });

    logger.info(`Parsed ${matches.length} matches with statistics`);
    return matches;
  } catch (error) {
    logger.error('Error parsing soccer stats:', error);
    return [];
  }
}

/**
 * Parse scheduled soccer matches from Bookies API
 */
export function parseScheduledSoccerMatches(rawData: any): Match[] {
  try {
    if (!rawData || !rawData.games_pre) {
      logger.warn('No games_pre data in response');
      return [];
    }

    const matches = rawData.games_pre.filter((game: any) => !isEsoccer(game)).map((game: any): Match => {
      return {
        id: game.game_id,
        homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
        awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
        homeScore: undefined,
        awayScore: undefined,
        league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown League',
        leagueId: game.league?.id || '',
        status: 'scheduled',
        time: '',
        date: new Date(parseInt(game.time) * 1000).toISOString(),
        country: game.league?.cc || '',
        homeTeamId: game.home?.id || '',
        awayTeamId: game.away?.id || '',
        homeTeamLogo: buildTeamLogoUrl(game.home?.id, 'soccer'),
        awayTeamLogo: buildTeamLogoUrl(game.away?.id, 'soccer'),
        sport: 'soccer',
        round: game.round || game.extra?.round || undefined,
      };
    });

    logger.info(`Parsed ${matches.length} scheduled soccer matches`);
    return matches;
  } catch (error) {
    logger.error('Error parsing scheduled soccer matches:', error);
    return [];
  }
}

/**
 * Parse finished soccer matches from Bookies API
 */
export function parseFinishedSoccerMatches(rawData: any): Match[] {
  try {
    if (!rawData || !rawData.games_end) {
      logger.warn('No games_end data in response');
      return [];
    }

    const matches = rawData.games_end
      .filter((game: any) => !isEsoccer(game) && game.score && game.score !== '')
      .map((game: any): Match => {
        let scoreParts = game.score?.split(':') || [];
        let homeScore = scoreParts[0] ? parseInt(scoreParts[0], 10) : undefined;
        let awayScore = scoreParts[1] ? parseInt(scoreParts[1], 10) : undefined;

        const cachedCards = matchCardsCache.get(game.game_id);

        const timeStatus = game.time_status !== undefined ? String(game.time_status) : '';
        let matchPhase: string | undefined;
        let penaltyScore: { home: number; away: number } | undefined;

        if (timeStatus === '7') {
          matchPhase = 'PEN';
          const penScore = game.extra?.penaltyScore || game.extra?.pen_score;
          if (penScore) {
            const parsed = parsePeriodScore(penScore);
            if (parsed) penaltyScore = parsed;
          }
        } else if (timeStatus === '6') {
          matchPhase = 'AET';
        }

        if (game.scores) {
          const detected = detectPenaltyFromScores(game.scores);
          if (detected.penaltyScore) {
            if (!penaltyScore) penaltyScore = detected.penaltyScore;
            if (!matchPhase) matchPhase = 'PEN';
          }
        }

        if (!matchPhase || !penaltyScore) {
          const cachedPen = matchPenaltyCache.get(game.game_id);
          if (cachedPen?.penaltyScore) {
            if (!matchPhase) matchPhase = 'PEN';
            if (!penaltyScore) penaltyScore = cachedPen.penaltyScore;
          }
        }

        if (!matchPhase || !penaltyScore) {
          const cachedPenData = getMatchPenaltyPersistent(game.game_id);
          if (cachedPenData) {
            if (!matchPhase) matchPhase = 'PEN';
            if (!penaltyScore) penaltyScore = cachedPenData.penaltyScore;
            homeScore = cachedPenData.rtScore.home;
            awayScore = cachedPenData.rtScore.away;
          }
        }

        if (penaltyScore && game.scores) {
          const detected = detectPenaltyFromScores(game.scores);
          homeScore = detected.rtHome;
          awayScore = detected.rtAway;
          setMatchPenalty(game.game_id, penaltyScore, { home: detected.rtHome, away: detected.rtAway });
        } else if (penaltyScore) {
          const totalHome = scoreParts[0] ? parseInt(scoreParts[0], 10) : undefined;
          const totalAway = scoreParts[1] ? parseInt(scoreParts[1], 10) : undefined;
          if (totalHome !== undefined && totalAway !== undefined) {
            const computedRtHome = totalHome - penaltyScore.home;
            const computedRtAway = totalAway - penaltyScore.away;
            if (computedRtHome >= 0 && computedRtAway >= 0) {
              homeScore = computedRtHome;
              awayScore = computedRtAway;
              setMatchPenalty(game.game_id, penaltyScore, { home: computedRtHome, away: computedRtAway });
            } else {
              const cachedPenData = getMatchPenaltyPersistent(game.game_id);
              if (cachedPenData) {
                homeScore = cachedPenData.rtScore.home;
                awayScore = cachedPenData.rtScore.away;
              }
            }
          } else {
            const cachedPenData = getMatchPenaltyPersistent(game.game_id);
            if (cachedPenData) {
              homeScore = cachedPenData.rtScore.home;
              awayScore = cachedPenData.rtScore.away;
            }
          }
        }

        if (!matchPhase) {
          matchPhase = 'FT';
        }

        return {
          id: game.game_id,
          homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
          awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
          homeScore,
          awayScore,
          league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown League',
          leagueId: game.league?.id || '',
          status: 'finished',
          time: '',
          date: new Date(parseInt(game.time) * 1000).toISOString(),
          country: game.league?.cc || '',
          homeTeamId: game.home?.id || '',
          awayTeamId: game.away?.id || '',
          homeTeamLogo: buildTeamLogoUrl(game.home?.id, 'soccer'),
          awayTeamLogo: buildTeamLogoUrl(game.away?.id, 'soccer'),
          liveData: cachedCards ? {
            redCards: cachedCards.redCards,
            yellowCards: cachedCards.yellowCards,
          } : undefined,
          matchPhase: matchPhase as Match['matchPhase'],
          penaltyScore,
          sport: 'soccer',
          round: game.round || game.extra?.round || undefined,
        };
      });

    logger.info(`Parsed ${matches.length} finished soccer matches`);
    return matches;
  } catch (error) {
    logger.error('Error parsing finished soccer matches:', error);
    return [];
  }
}

/**
 * Parse scheduled tennis matches from predata API endpoint
 */
export function parseScheduledTennisMatches(rawData: any): Match[] {
  try {
    if (!rawData?.games_pre || !Array.isArray(rawData.games_pre)) {
      logger.warn('No scheduled tennis matches data in response');
      return [];
    }

    const matches = rawData.games_pre.map((game: any): Match => {
      const match: Match = {
        id: game.game_id,
        homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
        awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
        homeScore: undefined,
        awayScore: undefined,
        league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown Tournament',
        leagueId: game.league?.id || '',
        status: 'scheduled',
        time: '',
        date: new Date(parseInt(game.time) * 1000).toISOString(),
        country: game.league?.cc || '',
        homeTeamId: game.home?.id || '',
        awayTeamId: game.away?.id || '',
        homeCc: game.home?.cc || '',
        awayCc: game.away?.cc || '',
        sport: 'tennis',
      };

      if (!game.home?.name?.includes('/') && game.home?.cc) {
        setPlayerCc(match.homeTeam, game.home.cc);
      }
      if (!game.away?.name?.includes('/') && game.away?.cc) {
        setPlayerCc(match.awayTeam, game.away.cc);
      }

      if (game.home?.name?.includes('/')) {
        const homePlayers = match.homeTeam.split('/').map((n: string) => n.trim());
        match.homePlayersCc = homePlayers.map((name: string) => getPlayerCc(name));
        const awayPlayers = match.awayTeam.split('/').map((n: string) => n.trim());
        match.awayPlayersCc = awayPlayers.map((name: string) => getPlayerCc(name));
      } else {
        if (!match.homeCc) match.homeCc = getPlayerCc(match.homeTeam);
        if (!match.awayCc) match.awayCc = getPlayerCc(match.awayTeam);
      }

      return match;
    });

    logger.info(`Parsed ${matches.length} scheduled tennis matches`);
    return matches;
  } catch (error) {
    logger.error('Error parsing scheduled tennis matches:', error);
    return [];
  }
}

/**
 * Parse finished tennis matches from enddata API endpoint
 */
export function parseFinishedTennisMatches(rawData: any): TennisMatch[] {
  try {
    if (!rawData?.games_end || !Array.isArray(rawData.games_end)) {
      logger.warn('No finished tennis matches data in response');
      return [];
    }

    const matches = rawData.games_end
      .filter((game: any) => game.score && game.score !== '')
      .map((game: any): TennisMatch => {
        const sets = parseTennisSets(game.score);
        let homeSets = 0;
        let awaySets = 0;
        for (let i = 0; i < sets.length; i++) {
          const s = sets[i];
          const h = s.homeGames ?? 0;
          const a = s.awayGames ?? 0;
          if (isSetComplete(h, a)) {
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

        const match: TennisMatch = {
          id: game.game_id,
          homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
          awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
          homeScore: homeSets,
          awayScore: awaySets,
          league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown Tournament',
          leagueId: game.league?.id || '',
          status: 'finished',
          time: '',
          date: new Date(parseInt(game.time) * 1000).toISOString(),
          country: game.league?.cc || '',
          homeTeamId: game.home?.id || '',
          awayTeamId: game.away?.id || '',
          homeCc: game.home?.cc || '',
          awayCc: game.away?.cc || '',
          sets,
          sport: 'tennis',
        };

        if (!game.home?.name?.includes('/') && game.home?.cc) {
          setPlayerCc(match.homeTeam, game.home.cc);
        }
        if (!game.away?.name?.includes('/') && game.away?.cc) {
          setPlayerCc(match.awayTeam, game.away.cc);
        }

        if (game.home?.name?.includes('/')) {
          const homePlayers = match.homeTeam.split('/').map((n: string) => n.trim());
          match.homePlayersCc = homePlayers.map((name: string) => getPlayerCc(name));
          const awayPlayers = match.awayTeam.split('/').map((n: string) => n.trim());
          match.awayPlayersCc = awayPlayers.map((name: string) => getPlayerCc(name));
        } else {
          if (!match.homeCc) match.homeCc = getPlayerCc(match.homeTeam);
          if (!match.awayCc) match.awayCc = getPlayerCc(match.awayTeam);
        }

        return match;
      });

    logger.info(`Parsed ${matches.length} finished tennis matches`);
    return matches;
  } catch (error) {
    logger.error('Error parsing finished tennis matches:', error);
    return [];
  }
}

/**
 * Parse live basketball matches from Bookies API
 */
export function parseLiveBasketballMatches(rawData: any): BasketballMatch[] {
  try {
    if (!rawData || !rawData.games_live) {
      logger.warn('No games_live data in basketball response');
      return [];
    }

    const matches = rawData.games_live.map((game: any): BasketballMatch => {
      // Parse score (format: "78:65")
      const scoreParts = game.score?.split(':') || [];
      const homeScore = scoreParts[0] ? parseInt(scoreParts[0], 10) : undefined;
      const awayScore = scoreParts[1] ? parseInt(scoreParts[1], 10) : undefined;

      return {
        id: game.game_id,
        homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
        awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
        homeScore,
        awayScore,
        league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown League',
        leagueId: game.league?.id || '',
        status: 'live',
        time: game.timer || '',
        date: new Date(parseInt(game.time) * 1000).toISOString(),
        country: game.league?.cc || '',
        homeTeamId: game.home?.id || '',
        awayTeamId: game.away?.id || '',
        homeTeamLogo: buildTeamLogoUrl(game.home?.id, 'basketball'),
        awayTeamLogo: buildTeamLogoUrl(game.away?.id, 'basketball'),
        sport: 'basketball',
      };
    });

    logger.info(`Parsed ${matches.length} live basketball matches`);
    return matches;
  } catch (error) {
    logger.error('Error parsing live basketball matches:', error);
    return [];
  }
}

/**
 * Parse scheduled basketball matches from Bookies API
 */
export function parseScheduledBasketballMatches(rawData: any): Match[] {
  try {
    if (!rawData?.games_pre || !Array.isArray(rawData.games_pre)) {
      logger.warn('No scheduled basketball matches data in response');
      return [];
    }

    const matches = rawData.games_pre.map((game: any): Match => {
      return {
        id: game.game_id,
        homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
        awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
        homeScore: undefined,
        awayScore: undefined,
        league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown League',
        leagueId: game.league?.id || '',
        status: 'scheduled',
        time: '',
        date: new Date(parseInt(game.time) * 1000).toISOString(),
        country: game.league?.cc || '',
        homeTeamId: game.home?.id || '',
        awayTeamId: game.away?.id || '',
        homeTeamLogo: buildTeamLogoUrl(game.home?.id, 'basketball'),
        awayTeamLogo: buildTeamLogoUrl(game.away?.id, 'basketball'),
        sport: 'basketball',
      };
    });

    logger.info(`Parsed ${matches.length} scheduled basketball matches`);
    return matches;
  } catch (error) {
    logger.error('Error parsing scheduled basketball matches:', error);
    return [];
  }
}

/**
 * Parse finished basketball matches from Bookies API
 */
export function parseFinishedBasketballMatches(rawData: any): Match[] {
  try {
    if (!rawData?.games_end || !Array.isArray(rawData.games_end)) {
      logger.warn('No finished basketball matches data in response');
      return [];
    }

    const matches = rawData.games_end
      .filter((game: any) => game.score && game.score !== '')
      .map((game: any): Match => {
        const scoreParts = game.score?.split(':') || [];
        const homeScore = scoreParts[0] ? parseInt(scoreParts[0], 10) : undefined;
        const awayScore = scoreParts[1] ? parseInt(scoreParts[1], 10) : undefined;

        return {
          id: game.game_id,
          homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
          awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
          homeScore,
          awayScore,
          league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown League',
          leagueId: game.league?.id || '',
          status: 'finished',
          time: '',
          date: new Date(parseInt(game.time) * 1000).toISOString(),
          country: game.league?.cc || '',
          homeTeamId: game.home?.id || '',
          awayTeamId: game.away?.id || '',
          homeTeamLogo: buildTeamLogoUrl(game.home?.id, 'basketball'),
          awayTeamLogo: buildTeamLogoUrl(game.away?.id, 'basketball'),
          sport: 'basketball',
        };
      });

    logger.info(`Parsed ${matches.length} finished basketball matches`);
    return matches;
  } catch (error) {
    logger.error('Error parsing finished basketball matches:', error);
    return [];
  }
}

/**
 * Parse live hockey matches from Bookies API
 */
export function parseLiveHockeyMatches(rawData: any): HockeyMatch[] {
  try {
    if (!rawData || !rawData.games_live) {
      logger.warn('No games_live data in hockey response');
      return [];
    }

    const matches = rawData.games_live.map((game: any): HockeyMatch => {
      // Parse score (format: "3:2")
      const scoreParts = game.score?.split(':') || [];
      const homeScore = scoreParts[0] ? parseInt(scoreParts[0], 10) : undefined;
      const awayScore = scoreParts[1] ? parseInt(scoreParts[1], 10) : undefined;

      return {
        id: game.game_id,
        homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
        awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
        homeScore,
        awayScore,
        league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown League',
        leagueId: game.league?.id || '',
        status: 'live',
        time: game.timer || '',
        date: new Date(parseInt(game.time) * 1000).toISOString(),
        country: game.league?.cc || '',
        homeTeamId: game.home?.id || '',
        awayTeamId: game.away?.id || '',
        homeTeamLogo: buildTeamLogoUrl(game.home?.id, 'icehockey'),
        awayTeamLogo: buildTeamLogoUrl(game.away?.id, 'icehockey'),
        sport: 'icehockey',
      };
    });

    logger.info(`Parsed ${matches.length} live hockey matches`);
    return matches;
  } catch (error) {
    logger.error('Error parsing live hockey matches:', error);
    return [];
  }
}

/**
 * Parse scheduled hockey matches from Bookies API
 */
export function parseScheduledHockeyMatches(rawData: any): Match[] {
  try {
    if (!rawData?.games_pre || !Array.isArray(rawData.games_pre)) {
      logger.warn('No scheduled hockey matches data in response');
      return [];
    }

    const matches = rawData.games_pre.map((game: any): Match => {
      return {
        id: game.game_id,
        homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
        awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
        homeScore: undefined,
        awayScore: undefined,
        league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown League',
        leagueId: game.league?.id || '',
        status: 'scheduled',
        time: '',
        date: new Date(parseInt(game.time) * 1000).toISOString(),
        country: game.league?.cc || '',
        homeTeamId: game.home?.id || '',
        awayTeamId: game.away?.id || '',
        homeTeamLogo: buildTeamLogoUrl(game.home?.id, 'icehockey'),
        awayTeamLogo: buildTeamLogoUrl(game.away?.id, 'icehockey'),
        sport: 'icehockey',
      };
    });

    logger.info(`Parsed ${matches.length} scheduled hockey matches`);
    return matches;
  } catch (error) {
    logger.error('Error parsing scheduled hockey matches:', error);
    return [];
  }
}

/**
 * Parse finished hockey matches from Bookies API
 */
export function parseFinishedHockeyMatches(rawData: any): Match[] {
  try {
    if (!rawData?.games_end || !Array.isArray(rawData.games_end)) {
      logger.warn('No finished hockey matches data in response');
      return [];
    }

    const matches = rawData.games_end
      .filter((game: any) => game.score && game.score !== '')
      .map((game: any): Match => {
        const scoreParts = game.score?.split(':') || [];
        const homeScore = scoreParts[0] ? parseInt(scoreParts[0], 10) : undefined;
        const awayScore = scoreParts[1] ? parseInt(scoreParts[1], 10) : undefined;

        return {
          id: game.game_id,
          homeTeam: game.home?.name ? transliterate(game.home.name) : 'Unknown',
          awayTeam: game.away?.name ? transliterate(game.away.name) : 'Unknown',
          homeScore,
          awayScore,
          league: game.league?.name ? fixLeagueName(transliterate(game.league.name)) : 'Unknown League',
          leagueId: game.league?.id || '',
          status: 'finished',
          time: '',
          date: new Date(parseInt(game.time) * 1000).toISOString(),
          country: game.league?.cc || '',
          homeTeamId: game.home?.id || '',
          awayTeamId: game.away?.id || '',
          homeTeamLogo: buildTeamLogoUrl(game.home?.id, 'icehockey'),
          awayTeamLogo: buildTeamLogoUrl(game.away?.id, 'icehockey'),
          sport: 'icehockey',
        };
      });

    logger.info(`Parsed ${matches.length} finished hockey matches`);
    return matches;
  } catch (error) {
    logger.error('Error parsing finished hockey matches:', error);
    return [];
  }
}

/**
 * Extract unique leagues from match data
 */
export function extractLeagues(matches: Match[]): League[] {
  const leagueMap = new Map<string, League>();

  matches.forEach(match => {
    if (!leagueMap.has(match.leagueId)) {
      leagueMap.set(match.leagueId, {
        id: match.leagueId,
        name: match.league,
        country: match.country || '',
        priority: 50, // Default priority
      });
    }
  });

  return Array.from(leagueMap.values());
}

/**
 * Extract unique teams from match data
 */
export function extractTeams(matches: Match[]): Team[] {
  const teamMap = new Map<string, Team>();

  matches.forEach(match => {
    // Add home team
    if (match.homeTeamId && !teamMap.has(match.homeTeamId)) {
      teamMap.set(match.homeTeamId, {
        id: match.homeTeamId,
        name: match.homeTeam,
        logo: match.homeTeamLogo,
        country: match.country,
        leagueId: match.leagueId,
      });
    }

    // Add away team
    if (match.awayTeamId && !teamMap.has(match.awayTeamId)) {
      teamMap.set(match.awayTeamId, {
        id: match.awayTeamId,
        name: match.awayTeam,
        logo: match.awayTeamLogo,
        country: match.country,
        leagueId: match.leagueId,
      });
    }
  });

  return Array.from(teamMap.values());
}

/**
 * Helper: Parse minute from timer string (e.g., "93:31" -> 93)
 */
function parseMinute(timer: string): number | undefined {
  if (!timer) return undefined;
  const parts = timer.split(':');
  return parts[0] ? parseInt(parts[0], 10) : undefined;
}

/**
 * Detect soccer match phase and added time from API data.
 * 
 * API timer object fields (from livedatasoccerstats):
 *   tm = current minute
 *   ts = current second
 *   tt = "1" if timer is ticking, "0" if stopped (break/HT/FT)
 *   ta = added time announced by referee
 *   md = match period/half number
 * 
 * time_status field:
 *   1 = in play
 *   2 = to be started  
 *   3 = ended/finished
 *   6 = after extra time
 *   7 = penalties
 *
 * scores object has period keys: "1" = 1st half, "2" = 2nd half, etc.
 */
function detectSoccerPhase(game: any): { matchPhase?: string; addedTime?: number; penaltyScore?: { home: number; away: number } } {
  const result: { matchPhase?: string; addedTime?: number; penaltyScore?: { home: number; away: number } } = {};

  const timer = game.timer;
  const isTimerObject = timer && typeof timer === 'object' && timer.tm !== undefined;
  
  const minute = isTimerObject ? (timer.tm || 0) : (parseMinute(timer || '') || 0);
  const timerTicking = isTimerObject ? timer.tt : undefined;
  const addedTimeAnnounced = isTimerObject ? (timer.ta || 0) : 0;
  const timeStatus = game.time_status !== undefined ? String(game.time_status) : '';
  const scores = game.scores || {};
  const has1stHalfScore = !!scores['1'];
  const has2ndHalfScore = !!scores['2'];

  if (timeStatus === '3' || timeStatus === '6') {
    const cachedPen = matchPenaltyCache.get(game.game_id);
    if (cachedPen) {
      result.matchPhase = 'PEN';
      result.penaltyScore = cachedPen.penaltyScore;
      return result;
    }
    result.matchPhase = timeStatus === '6' ? 'AET' : 'FT';
    return result;
  }

  if (timeStatus === '7') {
    result.matchPhase = 'PEN';
    const penScore = game.extra?.penaltyScore || game.extra?.pen_score;
    if (penScore) {
      const parsed = parsePeriodScore(penScore);
      if (parsed) result.penaltyScore = parsed;
    }
    if (!result.penaltyScore && game.scores) {
      const detected = detectPenaltyFromScores(game.scores);
      if (detected.penaltyScore) result.penaltyScore = detected.penaltyScore;
    }
    return result;
  }

  const extraStatus = game.extra?.status || game.extra?.game_status || '';
  const statusLower = String(extraStatus).toLowerCase();
  if (statusLower === 'ht' || statusLower === 'halftime' || statusLower === 'half time' || statusLower === 'break') {
    result.matchPhase = 'HT';
    return result;
  }
  if (statusLower === 'pen' || statusLower === 'penalties' || statusLower === 'penalty' || statusLower === 'shootout') {
    result.matchPhase = 'PEN';
    return result;
  }

  if (timerTicking === '0' || timerTicking === 0) {
    if (minute >= 45 && minute <= 55) {
      result.matchPhase = 'HT';
      return result;
    }
    if (minute >= 90) {
      result.matchPhase = 'FT';
      return result;
    }
    if (minute < 45) {
      result.matchPhase = '1H';
      return result;
    }
  }

  if (minute > 45) {
    result.matchPhase = '2H';
    if (minute > 90) {
      result.addedTime = minute - 90;
    } else if (addedTimeAnnounced > 0 && minute === 90) {
      result.addedTime = 0;
    }
  } else {
    result.matchPhase = '1H';
    if (addedTimeAnnounced > 0 && minute === 45) {
      result.addedTime = 0;
    }
  }

  return result;
}

/**
 * Helper: Parse tennis score into sets
 * Format: "2:6,6:4,1:" -> [{homeGames: 2, awayGames: 6}, {homeGames: 6, awayGames: 4}, {homeGames: 1, awayGames: 0}]
 */
export function isSetComplete(homeGames: number | null, awayGames: number | null): boolean {
  if (homeGames === null || awayGames === null) return false;
  const max = Math.max(homeGames, awayGames);
  const min = Math.min(homeGames, awayGames);
  if (max >= 6 && max - min >= 2) return true;
  if (max === 7 && min === 6) return true;
  return false;
}

export function parseTennisSets(score: string) {
  if (!score) return [];

  const parts = score.split(',');
  const result: { homeGames: number | null; awayGames: number | null; homeTiebreak?: number; awayTiebreak?: number }[] = [];

  for (let idx = 0; idx < parts.length; idx++) {
    const colonParts = parts[idx].split(':');
    const homeStr = colonParts[0];
    const awayStr = colonParts[1];
    const isLast = idx === parts.length - 1;
    const home = homeStr && homeStr.trim() !== '' ? parseInt(homeStr, 10) : null;
    const away = awayStr !== undefined && awayStr.trim() !== '' ? parseInt(awayStr, 10) : null;

    const prev = result[result.length - 1];
    if (prev && prev.homeGames === 6 && prev.awayGames === 6) {
      prev.homeTiebreak = (home !== null && !isNaN(home)) ? home : 0;
      prev.awayTiebreak = (away !== null && !isNaN(away)) ? away : undefined;
    } else {
      const completedHomeSets = result.filter(s => isSetComplete(s.homeGames, s.awayGames) && (s.homeGames ?? 0) > (s.awayGames ?? 0)).length;
      const completedAwaySets = result.filter(s => isSetComplete(s.homeGames, s.awayGames) && (s.awayGames ?? 0) > (s.homeGames ?? 0)).length;
      const isMatchTiebreak = completedHomeSets === 1 && completedAwaySets === 1;

      const homeVal = (home !== null && !isNaN(home)) ? home : (isLast && !isMatchTiebreak ? null : 0);
      const awayVal = (away !== null && !isNaN(away)) ? away : (isLast && !isMatchTiebreak ? null : 0);
      result.push({ homeGames: homeVal, awayGames: awayVal });
    }
  }

  return result.filter((set, i) => i === result.length - 1 || (set.homeGames !== null && set.homeGames > 0) || (set.awayGames !== null && set.awayGames > 0));
}

export function calcTennisSetsWon(sets: any[]): { homeSets: number; awaySets: number } {
  let homeSets = 0;
  let awaySets = 0;
  for (let i = 0; i < sets.length; i++) {
    const s = sets[i];
    const h = s.homeGames ?? 0;
    const a = s.awayGames ?? 0;
    if (isSetComplete(h, a)) {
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

export function calcFinishedTennisSetsWon(sets: any[]): { homeSets: number; awaySets: number } {
  let homeSets = 0;
  let awaySets = 0;
  for (let i = 0; i < sets.length; i++) {
    const s = sets[i];
    const h = s.homeGames ?? 0;
    const a = s.awayGames ?? 0;
    if (isSetComplete(h, a)) {
      if (h > a) homeSets++;
      else awaySets++;
    } else if (homeSets === 1 && awaySets === 1 && i === sets.length - 1) {
      const max = Math.max(h, a);
      const diff = Math.abs(h - a);
      if (max >= 10 && diff >= 2) {
        if (h > a) homeSets++;
        else awaySets++;
      } else if (h > a) {
        homeSets++;
      } else if (a > h) {
        awaySets++;
      }
    } else if (h !== a) {
      if (h > a) homeSets++;
      else awaySets++;
    }
  }
  return { homeSets, awaySets };
}

export function fixTennisScores(matches: any[]): any[] {
  return matches.map((m: any) => {
    if (m.sport !== 'tennis' || !m.sets || m.sets.length === 0) return m;
    const { homeSets, awaySets } = calcTennisSetsWon(m.sets);

    if (m.status === 'finished' && Math.max(homeSets, awaySets) < 2) {
      const finished = calcFinishedTennisSetsWon(m.sets);
      if (Math.max(finished.homeSets, finished.awaySets) >= 2) {
        return { ...m, homeScore: finished.homeSets, awayScore: finished.awaySets };
      }
    }

    if (homeSets !== m.homeScore || awaySets !== m.awayScore) {
      return { ...m, homeScore: homeSets, awayScore: awaySets };
    }
    return m;
  });
}

/**
 * Parse squad data from Bookies API
 * Endpoint: ?task=squaddata&team={team_id}
 */
export function parseSquadData(rawData: any): SquadPlayer[] {
  try {
    if (!rawData || !rawData.results || !Array.isArray(rawData.results)) {
      logger.warn('No results data in squad response');
      return [];
    }

    const players = rawData.results.map((player: any): SquadPlayer => {
      const hasStatsFields = 'appearances' in player || 'minutes' in player || 'goals' in player || 'assists' in player || 'yellowcards' in player || 'redcards' in player;
      const rawName = player.name || '';
      const translitName = transliterate(rawName);
      return {
        id: player.id || '',
        name: translitName,
        ...(rawName !== translitName ? { nameOriginal: rawName } : {}),
        country: player.cc || undefined,
        birthdate: player.birthdate || undefined,
        position: player.position || undefined,
        height: player.height && player.height !== '0' ? parseInt(player.height, 10) : undefined,
        weight: player.weight && player.weight !== '0' ? parseInt(player.weight, 10) : undefined,
        foot: player.foot || undefined,
        shirtNumber: player.shirtnumber || undefined,
        marketValue: player.marketvalue && player.marketvalue !== '0' ? player.marketvalue : undefined,
        memberSince: player.membersince && parseInt(player.membersince) > 86400 ? new Date(parseInt(player.membersince) * 1000).toISOString() : undefined,
        ...(hasStatsFields ? {
          stats: {
            appearances: parseInt(player.appearances || '0', 10),
            minutesPlayed: parseInt(player.minutes || '0', 10),
            goals: parseInt(player.goals || '0', 10),
            assists: parseInt(player.assists || '0', 10),
            yellowCards: parseInt(player.yellowcards || '0', 10),
            redCards: parseInt(player.redcards || '0', 10),
          }
        } : {}),
      };
    });

    logger.info(`Parsed ${players.length} squad players`);
    return players;
  } catch (error) {
    logger.error('Error parsing squad data:', error);
    return [];
  }
}
