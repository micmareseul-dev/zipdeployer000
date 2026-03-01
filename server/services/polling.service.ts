import { pollingConfig, extendedPollingConfig, cacheConfig, formatDateYYYYMMDD } from '../config/index.js';

const INTERNATIONAL_LEAGUE_COUNTRIES = new Set(['eu', 'world', 'int', 'africa', 'asia', 'southamerica', 'northamerica', 'oceania']);
import { getApiClient } from './api-client.service.js';
import { getCacheService } from './cache.service.js';
import { getWebSocketService } from './websocket.service.js';
import logger from '../utils/logger.js';
import { PollingEndpoint } from '../types/index.js';
import { Match, Team, LeagueDetails, LeagueTableRow, LeagueTopPlayer, LeagueSeason } from '../../shared/types/index.js';
import {
  parseScheduledSoccerMatches,
  parseFinishedSoccerMatches,
  parseScheduledTennisMatches,
  parseFinishedTennisMatches,
  parseScheduledBasketballMatches,
  parseFinishedBasketballMatches,
  parseScheduledHockeyMatches,
  parseFinishedHockeyMatches,
  extractLeagues,
  extractTeams,
  parseTennisSets,
  fixTennisScores,
} from './parsers.js';
import { getTennisGamePoints, enrichFinishedTennisScores } from './tennis-points.service.js';
import { STATIC_FOOTBALL_LEAGUES, STATIC_TO_API_ID } from '../data/static-leagues.js';
import { parseBookiesOdds } from '../controllers/matches.controller.js';

const TOP_LEAGUE_IDS = new Set([
  '94',    // Англия - Премьер-лига
  '38223', // Испания - Ла Лига
  '123',   // Германия - Бундеслига I
  '99',    // Франция - Лига 1
  '207',   // Италия - Серия А
  '172',   // Португалия - Примейра-лига
  '66',    // Нидерланды - Эредивизи
  '880',   // Англия - Чемпионшип
  '221',   // Испания - Сегунда
  '876',   // Франция - Лига 2
  '190',   // Италия - Серия Б
  '95',    // Бельгия - Первый дивизион A
  '920',   // Венгрия - НБ I
  '173',   // Румыния - Лига I
  '242',   // США - МЛС
  '254',   // Колумбия - Примера А
  '34422', // Перу - Лига 1
  '34423', // Эквадор - ЛигаПро
  '26549', // Аргентина - Лига Професиональ
  '34172', // Саудовская Аравия - Про-лига
  '921',   // Норвегия - Элитсерия
  '230',   // Израиль - Премьер-лига
]);

// Very long TTL for polling data - effectively permanent until next update
const POLLING_CACHE_TTL = 86400; // 24 hours - data is refreshed by polling, not TTL expiration

/** Configuration for extended (non-today) date polling */
interface ExtendedPollConfig {
  sport: string;           // internal sport: 'soccer', 'tennis', 'basketball', 'icehockey'
  apiSport: string;        // API param: 'soccer', 'tennis', 'basketball', 'icehockey'
  status: 'scheduled' | 'finished';
  task: string;            // API task: 'predata' or 'enddata'
  parser: (data: any) => any[];
  baseCacheKey: string;    // e.g. 'polling:scheduled-soccer-matches'
}

/** Extended polling configurations (all sports) */
const EXTENDED_POLL_CONFIGS: ExtendedPollConfig[] = [
  { sport: 'soccer', apiSport: 'soccer', status: 'scheduled', task: 'predata', parser: parseScheduledSoccerMatches, baseCacheKey: 'polling:scheduled-soccer-matches' },
  { sport: 'soccer', apiSport: 'soccer', status: 'finished', task: 'enddata', parser: parseFinishedSoccerMatches, baseCacheKey: 'polling:finished-soccer-matches' },
  { sport: 'basketball', apiSport: 'basketball', status: 'scheduled', task: 'predata', parser: parseScheduledBasketballMatches, baseCacheKey: 'polling:scheduled-basketball-matches' },
  { sport: 'basketball', apiSport: 'basketball', status: 'finished', task: 'enddata', parser: parseFinishedBasketballMatches, baseCacheKey: 'polling:finished-basketball-matches' },
  { sport: 'icehockey', apiSport: 'icehockey', status: 'scheduled', task: 'predata', parser: parseScheduledHockeyMatches, baseCacheKey: 'polling:scheduled-hockey-matches' },
  { sport: 'icehockey', apiSport: 'icehockey', status: 'finished', task: 'enddata', parser: parseFinishedHockeyMatches, baseCacheKey: 'polling:finished-hockey-matches' },
];

export class PollingService {
  private intervals: Map<string, NodeJS.Timeout> = new Map();
  private extendedIntervals: Map<string, NodeJS.Timeout> = new Map();
  private inFlight = new Set<string>(); // guard against overlapping fetches
  private isRunning = false;
  private _warmingUp = true;
  private _scanMode = false;
  private apiClient = getApiClient();
  private cacheService = getCacheService();

  get scanMode(): boolean { return this._scanMode; }
  set scanMode(v: boolean) {
    this._scanMode = v;
    logger.info(`Polling scan mode: ${v ? 'ON (reduced frequency)' : 'OFF (normal)'}`);
  }

  constructor() {
    logger.info('Polling service initialized');
  }

  /**
   * Start polling all configured endpoints
   */
  start(): void {
    if (this.isRunning) {
      logger.warn('Polling service already running');
      return;
    }

    this.isRunning = true;
    logger.info('Starting polling service');

    this.loadStaticLeagues();

    // Start polling each endpoint (today's data)
    pollingConfig.endpoints.forEach((endpoint) => {
      this.startEndpointPolling(endpoint);
    });

    // Start extended polling (non-today dates), then pre-fetch league details after it completes
    this.startExtendedPolling().then(() => {
      this._warmingUp = false;
      logger.info('Extended polling initial fetch done, warming up complete. Starting league pre-fetch in 10s...');
      setTimeout(() => this.prefetchLeagueDetails(), 10000);
      setTimeout(() => this.prefetchTopLeagueOdds(), 20000);
      this.startOddsPrefetchInterval();
    });
  }

  /**
   * Stop all polling
   */
  stop(): void {
    if (!this.isRunning) {
      return;
    }

    logger.info('Stopping polling service');
    this.intervals.forEach((interval, name) => {
      clearInterval(interval);
      logger.debug(`Stopped polling for ${name}`);
    });
    this.intervals.clear();

    // Stop extended polling
    this.extendedIntervals.forEach((interval, name) => {
      clearInterval(interval);
      logger.debug(`Stopped extended polling for ${name}`);
    });
    this.extendedIntervals.clear();

    this.isRunning = false;
  }

  /**
   * Load static football leagues into cache as baseline data
   */
  private normalizeName(name: string): string {
    return name.toLowerCase()
      .replace(/[^a-zа-яё0-9]/gi, '')
      .trim();
  }

  private isDuplicateLeague(staticName: string, dynamicNames: string[]): boolean {
    const norm = this.normalizeName(staticName);
    return dynamicNames.some(dn => {
      const dnNorm = this.normalizeName(dn);
      return dnNorm.includes(norm) || norm.includes(dnNorm);
    });
  }

  private async loadStaticLeagues(): Promise<void> {
    try {
      const existingLeagues = await this.cacheService.get<any[]>('data:leagues') || [];
      const leagueMap = new Map(existingLeagues.map(l => [l.id, l]));

      const dynamicByCountry = new Map<string, string[]>();
      for (const league of existingLeagues) {
        if (league.country && !league.id.toString().startsWith('static_')) {
          if (!dynamicByCountry.has(league.country)) {
            dynamicByCountry.set(league.country, []);
          }
          dynamicByCountry.get(league.country)!.push(league.name || '');
        }
      }

      let addedCount = 0;
      let skippedCount = 0;
      STATIC_FOOTBALL_LEAGUES.forEach(league => {
        if (leagueMap.has(league.id)) return;

        const dynamicNames = dynamicByCountry.get(league.country) || [];
        if (dynamicNames.length > 0 && this.isDuplicateLeague(league.name, dynamicNames)) {
          skippedCount++;
          return;
        }

        leagueMap.set(league.id, {
          id: league.id,
          name: league.name,
          country: league.country,
          priority: 50,
        });
        addedCount++;
      });

      await this.cacheService.set('data:leagues', Array.from(leagueMap.values()), POLLING_CACHE_TTL, 'low');
      logger.info(`Loaded ${addedCount} static leagues, skipped ${skippedCount} duplicates. Total: ${leagueMap.size}`);
    } catch (error) {
      logger.error('Failed to load static leagues:', error);
    }
  }

  /**
   * Start polling a specific endpoint
   */
  private startEndpointPolling(endpoint: PollingEndpoint): void {
    const { name, url, interval, parser, priority } = endpoint;

    // Initial fetch
    this.fetchAndCache(name, url, parser, priority);

    let scanSkipCounter = 0;
    const intervalId = setInterval(() => {
      if (this.inFlight.has(name)) {
        return;
      }
      if (this._scanMode) {
        if (name !== 'live-soccer-matches') return;
        scanSkipCounter++;
        if (scanSkipCounter % 2 !== 0) return;
      }
      this.fetchAndCache(name, url, parser, priority);
    }, interval);

    this.intervals.set(name, intervalId);
    logger.info(`Started polling ${name} every ${interval}ms`);
  }

  /**
   * Start extended polling for non-today dates (+-N days)
   */
  private async startExtendedPolling(): Promise<void> {
    const { scheduledInterval, finishedInterval } = extendedPollingConfig;
    logger.info(`Starting extended polling: soccer scheduled +${extendedPollingConfig.scheduledDays} days, others +-${extendedPollingConfig.days} days`);

    // Soccer scheduled first (most important for fixtures), then others sequentially
    const soccerScheduled = EXTENDED_POLL_CONFIGS.find(c => c.sport === 'soccer' && c.status === 'scheduled');
    const rest = EXTENDED_POLL_CONFIGS.filter(c => !(c.sport === 'soccer' && c.status === 'scheduled'));

    if (soccerScheduled) {
      await this.fetchExtendedDates(soccerScheduled);
      const intervalId = setInterval(() => {
        if (!this._scanMode) this.fetchExtendedDates(soccerScheduled);
      }, scheduledInterval);
      this.extendedIntervals.set(`extended:scheduled-soccer`, intervalId);
    }

    for (const config of rest) {
      const interval = config.status === 'scheduled' ? scheduledInterval : finishedInterval;
      const timerName = `extended:${config.status}-${config.sport}`;

      if (!this._scanMode) {
        await this.fetchExtendedDates(config);
      }

      const intervalId = setInterval(() => {
        if (!this._scanMode) this.fetchExtendedDates(config);
      }, interval);

      this.extendedIntervals.set(timerName, intervalId);
    }
    logger.info('Extended polling initial fetch completed for all sports');
  }

  /**
   * Fetch all non-today dates for a given sport+status, merge, and cache
   */
  private async fetchExtendedDates(config: ExtendedPollConfig): Promise<void> {
    const days = (config.status === 'scheduled' && config.sport === 'soccer')
      ? extendedPollingConfig.scheduledDays
      : extendedPollingConfig.days;
    const allMatches: any[] = [];

    const offsets = config.status === 'scheduled'
      ? Array.from({ length: days }, (_, i) => i + 1)   // [1, 2, ..., days]
      : Array.from({ length: days }, (_, i) => -(i + 1)); // [-1, -2, ..., -days]

    // Fetch each date sequentially to avoid overwhelming the API
    for (const offset of offsets) {
      const dateStr = formatDateYYYYMMDD(offset);
      const url = `?task=${config.task}&sport=${config.apiSport}&day=${dateStr}`;

      try {
        const rawData = await this.apiClient.get(url);
        const parsed = config.parser(rawData);
        if (Array.isArray(parsed) && parsed.length > 0) {
          allMatches.push(...parsed);
        }
      } catch (error) {
        logger.warn(`Extended poll failed for ${config.sport} ${config.status} day=${dateStr}:`, error);
        // Continue with other dates
      }
    }

    // Enrich finished tennis matches from extended dates
    if (config.sport === 'tennis' && config.status === 'finished' && allMatches.length > 0) {
      try {
        const enriched = await enrichFinishedTennisScores(allMatches);
        allMatches.length = 0;
        allMatches.push(...enriched);
      } catch (e) {
        logger.warn('Failed to enrich extended finished tennis scores:', e);
      }
    }

    // Cache the merged result
    const extCacheKey = `${config.baseCacheKey}:extended`;
    await this.cacheService.set(extCacheKey, allMatches, POLLING_CACHE_TTL, 'low');

    if (allMatches.length > 0) {
      const newLeagues = extractLeagues(allMatches);
      const newTeams = extractTeams(allMatches);

      const existingLeagues = await this.cacheService.get<any[]>('data:leagues') || [];
      const existingTeams = await this.cacheService.get<any[]>('data:teams') || [];

      const leagueMap = new Map(existingLeagues.map(l => [l.id, l]));
      newLeagues.forEach((l: any) => leagueMap.set(l.id, l));

      const newByCountry = new Map<string, string[]>();
      newLeagues.forEach((l: any) => {
        if (l.country) {
          if (!newByCountry.has(l.country)) newByCountry.set(l.country, []);
          newByCountry.get(l.country)!.push(l.name || '');
        }
      });
      for (const [id, league] of leagueMap) {
        if (id.toString().startsWith('static_')) {
          const names = newByCountry.get((league as any).country) || [];
          if (names.length > 0 && this.isDuplicateLeague((league as any).name, names)) {
            leagueMap.delete(id);
          }
        }
      }

      const teamMap = new Map(existingTeams.map(t => [t.id, t]));
      newTeams.forEach((t: any) => {
        const existing = teamMap.get(t.id);
        if (existing && existing.leagueId && t.leagueId) {
          const existingLeague = leagueMap.get(existing.leagueId);
          const newLeague = leagueMap.get(t.leagueId);
          const existingIsDomestic = existingLeague && !INTERNATIONAL_LEAGUE_COUNTRIES.has((existingLeague as any).country?.toLowerCase() || '');
          const newIsInternational = newLeague && INTERNATIONAL_LEAGUE_COUNTRIES.has((newLeague as any).country?.toLowerCase() || '');
          if (existingIsDomestic && newIsInternational) {
            teamMap.set(t.id, { ...t, leagueId: existing.leagueId });
            return;
          }
        }
        teamMap.set(t.id, t);
      });

      await this.cacheService.set('data:leagues', Array.from(leagueMap.values()), POLLING_CACHE_TTL, 'low');
      await this.cacheService.set('data:teams', Array.from(teamMap.values()), POLLING_CACHE_TTL, 'low');
    }

    logger.info(`Extended poll: ${config.sport} ${config.status} — ${allMatches.length} matches across ${days} days`);
  }

  /**
   * Fetch data from API and cache it
   * Only updates cache when valid data is received - preserves old data on failure
   */
  private async fetchAndCache(
    name: string,
    url: string,
    parser: (data: any) => any,
    priority: 'high' | 'medium' | 'low'
  ): Promise<void> {
    this.inFlight.add(name);
    try {
      logger.debug(`Polling ${name} from ${url}`);

      // Fetch data from external API
      const rawData = await this.apiClient.get(url);

      // Parse the data using the provided parser
      let parsedData = parser(rawData);

      // Enrich finished tennis matches: fix incomplete scores via eventdata API
      if (name === 'finished-tennis-matches' && Array.isArray(parsedData) && parsedData.length > 0) {
        try {
          parsedData = await enrichFinishedTennisScores(parsedData);
        } catch (e) {
          logger.warn('Failed to enrich finished tennis scores:', e);
        }
      }

      // Only update cache if we got valid data
      // This ensures we never lose data due to a failed/empty API response
      if (!parsedData) {
        logger.warn(`${name}: Parser returned no data, keeping existing cache`);
        return;
      }

      // Special handling for endpoints that return { matches, leagues, teams }
      if (parsedData.matches !== undefined && parsedData.leagues && parsedData.teams) {
        // Guard against transient empty API responses for live endpoints:
        // If we previously had matches and the API returns empty, keep old data
        if (Array.isArray(parsedData.matches) && parsedData.matches.length === 0 && name.includes('live')) {
          const existing = await this.cacheService.get<any[]>(`polling:${name}`);
          if (existing && existing.length > 0) {
            logger.warn(`${name}: API returned empty but cache has ${existing.length} matches — keeping existing data`);
            return;
          }
        }

        // For live soccer: preserve PEN matchPhase from previous polls
        // The API only briefly reports time_status=7 (PEN) during the shootout,
        // then switches to time_status=3 (FT). We preserve the PEN state so it's
        // visible when the match transitions to finished.
        if (name === 'live-soccer-matches' && Array.isArray(parsedData.matches)) {
          const existing = await this.cacheService.get<any[]>(`polling:${name}`) || [];
          const penMatchIds = new Map<string, any>();
          for (const m of existing) {
            if (m.matchPhase === 'PEN') {
              penMatchIds.set(m.id, m);
            }
          }
          if (penMatchIds.size > 0) {
            for (const m of parsedData.matches) {
              const prev = penMatchIds.get(m.id);
              if (prev && m.matchPhase !== 'PEN') {
                m.matchPhase = 'PEN';
                m.penaltyScore = prev.penaltyScore || m.penaltyScore;
              }
            }
          }
        }

        // For scheduled/finished endpoints: merge by ID to prevent losing data during partial API responses
        let matchesToCache = parsedData.matches;
        if (!name.includes('live') && Array.isArray(parsedData.matches)) {
          const existing = await this.cacheService.get<any[]>(`polling:${name}`) || [];
          if (existing.length > 0) {
            const map = new Map(existing.map((m: any) => [m.id, m]));
            for (const m of parsedData.matches) map.set(m.id, m);
            matchesToCache = Array.from(map.values());
          }
        }

        await this.cacheService.set(
          `polling:${name}`,
          matchesToCache,
          POLLING_CACHE_TTL,
          priority
        );

        // Merge leagues and teams from all sources
        const existingLeagues = await this.cacheService.get<any[]>('data:leagues') || [];
        const existingTeams = await this.cacheService.get<any[]>('data:teams') || [];

        const leagueMap = new Map(existingLeagues.map(l => [l.id, l]));
        parsedData.leagues.forEach((l: any) => leagueMap.set(l.id, l));

        const newByCountry = new Map<string, string[]>();
        parsedData.leagues.forEach((l: any) => {
          if (l.country) {
            if (!newByCountry.has(l.country)) newByCountry.set(l.country, []);
            newByCountry.get(l.country)!.push(l.name || '');
          }
        });
        for (const [id, league] of leagueMap) {
          if (id.toString().startsWith('static_')) {
            const names = newByCountry.get((league as any).country) || [];
            if (names.length > 0 && this.isDuplicateLeague((league as any).name, names)) {
              leagueMap.delete(id);
            }
          }
        }

        const teamMap = new Map(existingTeams.map(t => [t.id, t]));
        parsedData.teams.forEach((t: any) => {
          const existing = teamMap.get(t.id);
          if (existing && existing.leagueId && t.leagueId) {
            const existingLeague = leagueMap.get(existing.leagueId);
            const newLeague = leagueMap.get(t.leagueId);
            const existingIsDomestic = existingLeague && !INTERNATIONAL_LEAGUE_COUNTRIES.has((existingLeague as any).country?.toLowerCase() || '');
            const newIsInternational = newLeague && INTERNATIONAL_LEAGUE_COUNTRIES.has((newLeague as any).country?.toLowerCase() || '');
            if (existingIsDomestic && newIsInternational) {
              teamMap.set(t.id, { ...t, leagueId: existing.leagueId });
              return;
            }
          }
          teamMap.set(t.id, t);
        });

        await this.cacheService.set(
          'data:leagues',
          Array.from(leagueMap.values()),
          POLLING_CACHE_TTL,
          'low'
        );
        await this.cacheService.set(
          'data:teams',
          Array.from(teamMap.values()),
          POLLING_CACHE_TTL,
          'low'
        );

        // Broadcast via WebSocket based on endpoint type (includes extended data)
        this.broadcastMatchesUpdate(name, parsedData.matches);
      } else {
        // For simple data (arrays of matches)
        let dataToCache = parsedData;
        if (!name.includes('live') && Array.isArray(parsedData) && parsedData.length > 0) {
          const existing = await this.cacheService.get<any[]>(`polling:${name}`) || [];
          if (existing.length > 0) {
            const map = new Map(existing.map((m: any) => [m.id, m]));
            for (const m of parsedData) map.set(m.id, m);
            dataToCache = Array.from(map.values());
          }
        } else if (Array.isArray(parsedData) && parsedData.length === 0 && !name.includes('live')) {
          const existing = await this.cacheService.get<any[]>(`polling:${name}`) || [];
          if (existing.length > 0) {
            logger.warn(`${name}: API returned empty but cache has ${existing.length} matches — keeping existing data`);
            return;
          }
        }
        await this.cacheService.set(
          `polling:${name}`,
          dataToCache,
          POLLING_CACHE_TTL,
          priority
        );

        // Broadcast non-soccer match updates via WebSocket too
        if (Array.isArray(dataToCache)) {
          this.broadcastMatchesUpdate(name, dataToCache);
        }
      }

      logger.debug(`Successfully polled and cached ${name}`);
    } catch (error) {
      // On error, keep existing cached data - don't clear it
      logger.error(`Failed to poll ${name} (keeping existing cache):`, error);
    } finally {
      this.inFlight.delete(name);
    }
  }

  /**
   * Add a new endpoint to poll
   */
  addEndpoint(endpoint: PollingEndpoint): void {
    // Check if already polling this endpoint
    if (this.intervals.has(endpoint.name)) {
      logger.warn(`Already polling ${endpoint.name}`);
      return;
    }

    // Add to config
    pollingConfig.endpoints.push(endpoint);

    // Start polling if service is running
    if (this.isRunning) {
      this.startEndpointPolling(endpoint);
    }
  }

  /**
   * Remove an endpoint from polling
   */
  removeEndpoint(name: string): void {
    const interval = this.intervals.get(name);
    if (interval) {
      clearInterval(interval);
      this.intervals.delete(name);
      logger.info(`Removed polling for ${name}`);
    }

    // Remove from config
    const index = pollingConfig.endpoints.findIndex(ep => ep.name === name);
    if (index > -1) {
      pollingConfig.endpoints.splice(index, 1);
    }
  }

  /**
   * Get the current status of all polling endpoints
   */
  get warmingUp(): boolean {
    return this._warmingUp;
  }

  getStatus(): { name: string; active: boolean; interval: number }[] {
    return pollingConfig.endpoints.map(endpoint => ({
      name: endpoint.name,
      active: this.intervals.has(endpoint.name),
      interval: endpoint.interval,
    }));
  }

  /**
   * Force fetch for a specific endpoint (bypass interval)
   */
  async forceFetch(name: string): Promise<void> {
    const endpoint = pollingConfig.endpoints.find(ep => ep.name === name);
    if (!endpoint) {
      throw new Error(`Endpoint ${name} not found`);
    }

    await this.fetchAndCache(
      endpoint.name,
      endpoint.url,
      endpoint.parser,
      endpoint.priority
    );
  }

  /**
   * Extract sport identifier from endpoint name (e.g. 'live-basketball-matches' -> 'basketball')
   */
  private getSportFromEndpointName(endpointName: string): string {
    if (endpointName.includes('soccer')) return 'soccer';
    if (endpointName.includes('tennis')) return 'tennis';
    if (endpointName.includes('basketball')) return 'basketball';
    if (endpointName.includes('hockey')) return 'icehockey';
    return 'soccer';
  }

  /**
   * Broadcast matches update via WebSocket based on endpoint type.
   * For scheduled/finished broadcasts, includes extended (non-today) data.
   */
  private async broadcastMatchesUpdate(endpointName: string, todayMatches: any[]): Promise<void> {
    try {
      const wsService = getWebSocketService();
      const sport = this.getSportFromEndpointName(endpointName);

      if (endpointName.includes('live')) {
        let enriched = todayMatches;
        if (sport === 'tennis') {
          enriched = todayMatches.map((m: any) => {
            const pts = getTennisGamePoints(m.id, m.rawScore);
            if (pts) {
              const enrichedMatch: any = { ...m, gamePoints: pts.gamePoints, serving: pts.serving };
              if (pts.eventdataScore && pts.eventdataScore !== m.rawScore) {
                const liveSets = m.sets || parseTennisSets(m.rawScore || '');
                const lastSet = liveSets.length > 0 ? liveSets[liveSets.length - 1] : null;
                const lastSetIncomplete = lastSet && (lastSet.awayGames === null || lastSet.awayGames === undefined);
                if (lastSetIncomplete) {
                  enrichedMatch.rawScore = pts.eventdataScore;
                  enrichedMatch.sets = parseTennisSets(pts.eventdataScore);
                }
              }
              return enrichedMatch;
            }
            return m;
          });
        }
        wsService.broadcastLiveMatches(enriched, 'polling', sport);
      } else if (endpointName.includes('scheduled')) {
        // Include extended data in broadcast so client has full picture
        const extendedMatches = await this.cacheService.get<any[]>(`polling:${endpointName}:extended`) || [];
        const combined = [...todayMatches, ...extendedMatches];
        wsService.broadcastScheduledMatches(combined, 'polling', sport);
      } else if (endpointName.includes('finished')) {
        const extendedMatches = await this.cacheService.get<any[]>(`polling:${endpointName}:extended`) || [];
        let combined = [...todayMatches, ...extendedMatches];
        if (sport === 'tennis') {
          combined = fixTennisScores(combined);
        }
        wsService.broadcastFinishedMatches(combined, 'polling', sport);
      }
    } catch (error) {
      // Don't let broadcast failures affect polling
      logger.error(`Failed to broadcast ${endpointName} update:`, error);
    }
  }
  /**
   * Pre-fetch league details (standings, top scorers) for all leagues with matches
   * Runs once after initial polling data is loaded
   */
  private async prefetchLeagueDetails(): Promise<void> {
    try {
      const liveSoccer = await this.cacheService.get<Match[]>('polling:live-soccer-matches') || [];
      const scheduledSoccer = await this.cacheService.get<Match[]>('polling:scheduled-soccer-matches') || [];
      const finishedSoccer = await this.cacheService.get<Match[]>('polling:finished-soccer-matches') || [];
      const allMatches = [...liveSoccer, ...scheduledSoccer, ...finishedSoccer];

      const leagueIds = new Set<string>();
      allMatches.forEach(m => { if (m.leagueId) leagueIds.add(m.leagueId); });

      const staticApiIds = new Set(Object.values(STATIC_TO_API_ID));
      for (const apiId of staticApiIds) {
        leagueIds.add(apiId);
      }

      const uncachedIds: string[] = [];
      const leagueIdArr = Array.from(leagueIds);
      for (let i = 0; i < leagueIdArr.length; i++) {
        const cached = await this.cacheService.get(`league:details:${leagueIdArr[i]}`);
        if (!cached) uncachedIds.push(leagueIdArr[i]);
      }

      if (uncachedIds.length === 0) {
        logger.info('All league details already cached');
        return;
      }

      logger.info(`Pre-fetching league details for ${uncachedIds.length} leagues (including ${staticApiIds.size} static league API IDs)...`);

      let cached = 0;
      for (let i = 0; i < uncachedIds.length; ) {
        if (this._scanMode) {
          await new Promise(r => setTimeout(r, 2000));
          continue;
        }
        const batch = uncachedIds.slice(i, i + 6);
        const results = await Promise.allSettled(batch.map(id => this.fetchAndCacheLeagueDetails(id)));
        cached += results.filter(r => r.status === 'fulfilled').length;
        i += 6;
        if (i > 0 && i % 60 === 0) {
          logger.info(`Pre-fetch progress: ${cached}/${uncachedIds.length} leagues cached`);
        }
      }

      logger.info(`Finished pre-fetching league details`);
    } catch (error) {
      logger.error('Failed to pre-fetch league details:', error);
    }
  }

  private async fetchAndCacheLeagueDetails(id: string): Promise<void> {
    const cacheKey = `league:details:${id}`;
    try {
      const [tableResponse, infoResponse] = await Promise.all([
        this.apiClient.get<any>(`?task=tabledata&league=${id}`).catch(() => null),
        this.apiClient.get<any>(`?task=leagueinfodata&league=${id}`).catch(() => null),
      ]);

      const seasonData = tableResponse?.results?.season;
      const tableData = tableResponse?.results?.overall?.tables?.[0];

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

      const standings: LeagueTableRow[] = tableData?.rows
        ? tableData.rows.map((row: any) => ({
            position: parseInt(row.pos) || 0,
            teamId: row.team?.id || '',
            teamName: row.team?.name || '',
            teamLogo: row.team?.image_id,
            played: parseInt(row.win || '0') + parseInt(row.draw || '0') + parseInt(row.loss || '0'),
            won: parseInt(row.win) || 0,
            drawn: parseInt(row.draw) || 0,
            lost: parseInt(row.loss) || 0,
            goalsFor: parseInt(row.goalsfor) || 0,
            goalsAgainst: parseInt(row.goalsagainst) || 0,
            goalDifference: parseInt(row.goalDiffTotal) || (parseInt(row.goalsfor) || 0) - (parseInt(row.goalsagainst) || 0),
            points: parseInt(row.points) || 0,
            promotion: row.promotion ? { name: row.promotion.name, shortName: row.promotion.shortname } : undefined,
          }))
        : [];

      const transformTopPlayers = (players: any[], type: 'goals' | 'assists' | 'cards'): LeagueTopPlayer[] => {
        return players.slice(0, 10).map((p: any, index: number) => {
          let value = 0;
          if (type === 'goals') value = parseInt(p.goals) || parseInt(p.goal_points) || 0;
          else if (type === 'assists') value = parseInt(p.assists) || parseInt(p.assist_points) || 0;
          else if (type === 'cards') value = parseInt(p.cards) || parseInt(p.yellowcards) || 0;
          return {
            rank: index + 1,
            playerId: p.player?.id || '',
            playerName: p.player?.name || '',
            playerCountry: p.player?.cc,
            teamId: p.team?.id || '',
            teamName: p.team?.name || '',
            teamLogo: p.team?.image_id,
            value,
            matches: p.matches ? parseInt(p.matches) : undefined,
            minutesPlayed: p.minutes_played ? parseInt(p.minutes_played) : undefined,
            penalties: type === 'goals' && p.penalties ? parseInt(p.penalties) : undefined,
          };
        });
      };

      const topScorers = infoResponse?.results?.topgoals ? transformTopPlayers(infoResponse.results.topgoals, 'goals') : [];
      const topAssists = infoResponse?.results?.topassists ? transformTopPlayers(infoResponse.results.topassists, 'assists') : [];
      const topCards = infoResponse?.results?.topcards ? transformTopPlayers(infoResponse.results.topcards, 'cards') : [];

      const firstTeam = tableData?.rows?.[0];
      const leagueName = tableData?.name || seasonData?.name || `League ${id}`;
      const leagueCountry = firstTeam?.team?.cc || '';

      const countryNames: Record<string, string> = {
        'ru': 'Россия', 'en': 'Англия', 'gb': 'Великобритания', 'de': 'Германия', 'es': 'Испания',
        'it': 'Италия', 'fr': 'Франция', 'pt': 'Португалия', 'nl': 'Нидерланды', 'tr': 'Турция',
        'br': 'Бразилия', 'ar': 'Аргентина', 'mx': 'Мексика', 'us': 'США', 'jp': 'Япония',
      };

      const leagues = await this.cacheService.get<any[]>('data:leagues') || [];
      const leagueInfo = leagues.find((l: any) => l.id === id);

      const liveSoccer = await this.cacheService.get<Match[]>('polling:live-soccer-matches') || [];
      const scheduledToday = await this.cacheService.get<Match[]>('polling:scheduled-soccer-matches') || [];
      const scheduledExtended = await this.cacheService.get<Match[]>('polling:scheduled-soccer-matches:extended') || [];
      const finishedToday = await this.cacheService.get<Match[]>('polling:finished-soccer-matches') || [];
      const finishedExtended = await this.cacheService.get<Match[]>('polling:finished-soccer-matches:extended') || [];

      const allScheduled = [...scheduledToday, ...scheduledExtended];
      const allFinished = [...finishedToday, ...finishedExtended];
      const allPollingMatches = [...liveSoccer, ...allScheduled, ...allFinished];

      const leagueMatches = allPollingMatches
        .filter(m => m.leagueId === id)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      const leagueLive = leagueMatches.filter(m => m.status === 'live');
      const leagueScheduled = leagueMatches.filter(m => m.status === 'scheduled')
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      const leagueFinished = leagueMatches.filter(m => m.status === 'finished')
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      const leagueDetails: LeagueDetails = {
        id,
        name: leagueInfo?.name || leagueName,
        country: leagueInfo?.country || (leagueCountry ? (countryNames[leagueCountry.toLowerCase()] || leagueCountry.toUpperCase()) : undefined),
        countryCode: leagueCountry || undefined,
        season,
        standings,
        topScorers,
        topAssists,
        topCards,
        matches: leagueMatches,
      };

      await this.cacheService.set(cacheKey, leagueDetails, cacheConfig.ttl.leagueDetails, 'medium');

      const fixturesCacheKey = `league:fixtures:${id}`;
      const existingFixtures = await this.cacheService.get<{ scheduled: any[]; finished: any[] }>(fixturesCacheKey);
      const newFixturesData = {
        scheduled: [...leagueLive, ...leagueScheduled],
        finished: leagueFinished,
      };
      const existingCount = (existingFixtures?.scheduled?.length || 0) + (existingFixtures?.finished?.length || 0);
      const newCount = newFixturesData.scheduled.length + newFixturesData.finished.length;
      if (!existingFixtures || newCount >= existingCount) {
        await this.cacheService.set(fixturesCacheKey, newFixturesData, 3600, 'medium');
      }

      if (standings.length > 0) {
        await this.mergeTeamsFromStandings(id, standings, leagueCountry);
      }

      logger.info(`Pre-cached league ${id} (${leagueDetails.name}): ${standings.length} teams, ${topScorers.length} scorers, ${leagueMatches.length} matches`);
    } catch (error) {
      logger.debug(`Failed to pre-fetch league ${id}: ${error}`);
    }
  }

  private async mergeTeamsFromStandings(leagueId: string, standings: LeagueTableRow[], countryCode: string): Promise<void> {
    try {
      const existingTeams = await this.cacheService.get<Team[]>('data:teams') || [];
      const teamMap = new Map<string, Team>();
      for (const t of existingTeams) teamMap.set(t.id, t);

      let added = 0;
      for (const row of standings) {
        if (!row.teamId || teamMap.has(row.teamId)) continue;
        teamMap.set(row.teamId, {
          id: row.teamId,
          name: row.teamName,
          logo: row.teamLogo
            ? `https://bookiesapi.com/api/team_img/soccer/${row.teamLogo}.png`
            : `https://bookiesapi.com/api/team_img/soccer/${row.teamId}.png`,
          country: countryCode || '',
          leagueId,
        });
        added++;
      }

      if (added > 0) {
        await this.cacheService.set('data:teams', Array.from(teamMap.values()), POLLING_CACHE_TTL, 'low');
        logger.info(`Merged ${added} teams from league ${leagueId} standings into data:teams (total: ${teamMap.size})`);
      }
    } catch (error) {
      logger.debug(`Failed to merge teams from league ${leagueId}:`, error);
    }
  }

  private async prefetchTopLeagueOdds(): Promise<void> {
    try {
      const allMatches: Match[] = [];
      const today = formatDateYYYYMMDD(0);
      const scheduledCached = await this.cacheService.get<Match[]>(`polling:scheduled-soccer-matches:${today}`);
      if (scheduledCached) allMatches.push(...scheduledCached);
      const liveCached = await this.cacheService.get<Match[]>('polling:live-soccer-matches');
      if (liveCached) allMatches.push(...liveCached);

      const seen = new Set<string>();
      const topMatches = allMatches.filter(m => {
        if (!m.leagueId || !TOP_LEAGUE_IDS.has(m.leagueId)) return false;
        if (seen.has(m.id)) return false;
        seen.add(m.id);
        return true;
      });
      if (topMatches.length === 0) {
        logger.debug('No top-league matches found for odds prefetch');
        return;
      }

      logger.info(`Prefetching odds for ${topMatches.length} top-league matches...`);
      let fetched = 0;
      let skipped = 0;

      for (const match of topMatches) {
        const prematchKey = `match:odds:prematch:${match.id}`;
        const existing = await this.cacheService.get<any>(prematchKey);
        if (existing) {
          skipped++;
          continue;
        }

        try {
          const oddsData = await this.apiClient.getOnce<any>(`?task=odds&game_id=${match.id}`);
          const parsed = parseBookiesOdds(oddsData);
          if (parsed.bookmakers && parsed.bookmakers.length > 0) {
            await this.cacheService.set(prematchKey, parsed, 86400);
            await this.cacheService.set(`match:odds:${match.id}`, parsed, 300);
            fetched++;
          }
        } catch {
          logger.debug(`Odds prefetch failed for match ${match.id}`);
        }

        await new Promise(r => setTimeout(r, 500));
      }

      logger.info(`Odds prefetch done: ${fetched} fetched, ${skipped} already cached, ${topMatches.length} total`);
    } catch (error) {
      logger.error('Error in prefetchTopLeagueOdds:', error);
    }
  }

  private startOddsPrefetchInterval(): void {
    const interval = setInterval(() => {
      this.prefetchTopLeagueOdds();
    }, 15 * 60 * 1000);
    this.intervals.set('odds-prefetch', interval);
    logger.info('Odds prefetch interval started (every 15 min)');
  }
}

// Singleton instance
let pollingService: PollingService;

export function getPollingService(): PollingService {
  if (!pollingService) {
    pollingService = new PollingService();
  }
  return pollingService;
}

export default getPollingService;
