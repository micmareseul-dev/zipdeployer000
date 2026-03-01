import dotenv from 'dotenv';
import { ServerConfig, ExternalApiConfig, PollingConfig } from '../types/index.js';
import {
  parseLiveSoccerMatches,
  parseLiveTennisMatches,
  parseSoccerStats,
  parseScheduledSoccerMatches,
  parseFinishedSoccerMatches,
  parseScheduledTennisMatches,
  parseFinishedTennisMatches,
  parseLiveBasketballMatches,
  parseScheduledBasketballMatches,
  parseFinishedBasketballMatches,
  parseLiveHockeyMatches,
  parseScheduledHockeyMatches,
  parseFinishedHockeyMatches,
  extractLeagues,
  extractTeams,
} from '../services/parsers.js';

// Load environment variables
dotenv.config();

export const config: ServerConfig = {
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: (process.env.NODE_ENV as 'development' | 'production' | 'test') || 'development',
  apiUrl: process.env.EXTERNAL_API_URL || '',
  apiKey: process.env.EXTERNAL_API_KEY,
  sessionSecret: process.env.SESSION_SECRET || 'default-secret-change-in-production',
  corsOrigins: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:5000'],
  redisUrl: process.env.REDIS_URL,
};

export const externalApiConfig: ExternalApiConfig = {
  baseUrl: process.env.EXTERNAL_API_URL || '',
  apiKey: process.env.EXTERNAL_API_KEY,
  timeout: parseInt(process.env.API_TIMEOUT || '10000', 10),
  retryAttempts: parseInt(process.env.API_RETRY_ATTEMPTS || '3', 10),
  retryDelay: parseInt(process.env.API_RETRY_DELAY || '1000', 10),
};

// Bookies API credentials
export const bookiesApiConfig = {
  username: process.env.EXTERNAL_API_USERNAME || '',
  token: process.env.EXTERNAL_API_KEY || '',
};

export const pollingConfig: PollingConfig = {
  endpoints: [
    // Live soccer matches - uses livedatasoccerstats endpoint which provides
    // all match data plus detailed statistics (possession, corners, shots, etc.)
    // Note: This replaces the redundant livedata&sport=soccer endpoint
    {
      name: 'live-soccer-matches',
      url: `?task=livedatasoccerstats`,
      interval: parseInt(process.env.POLL_LIVE_SOCCER_INTERVAL || '2000', 10),
      parser: (data) => {
        const matches = parseSoccerStats(data);
        const leagues = extractLeagues(matches);
        const teams = extractTeams(matches);
        return { matches, leagues, teams };
      },
      priority: 'high',
    },
    {
      name: 'scheduled-soccer-matches',
      url: `?task=predata&sport=soccer&day=today`,
      interval: parseInt(process.env.POLL_SCHEDULED_INTERVAL || '60000', 10),
      parser: (data) => {
        const matches = parseScheduledSoccerMatches(data);
        const leagues = extractLeagues(matches);
        const teams = extractTeams(matches);
        return { matches, leagues, teams };
      },
      priority: 'low',
    },
    {
      name: 'finished-soccer-matches',
      url: `?task=enddata&sport=soccer&day=today`,
      interval: parseInt(process.env.POLL_FINISHED_INTERVAL || '30000', 10),
      parser: (data) => {
        const matches = parseFinishedSoccerMatches(data);
        const leagues = extractLeagues(matches);
        const teams = extractTeams(matches);
        return { matches, leagues, teams };
      },
      priority: 'medium',
    },
    {
      name: 'live-basketball-matches',
      url: `?task=livedata&sport=basketball`,
      interval: parseInt(process.env.POLL_LIVE_BASKETBALL_INTERVAL || '5000', 10),
      parser: parseLiveBasketballMatches,
      priority: 'high',
    },
    {
      name: 'scheduled-basketball-matches',
      url: `?task=predata&sport=basketball&day=today`,
      interval: parseInt(process.env.POLL_SCHEDULED_BASKETBALL_INTERVAL || '60000', 10),
      parser: parseScheduledBasketballMatches,
      priority: 'low',
    },
    {
      name: 'finished-basketball-matches',
      url: `?task=enddata&sport=basketball&day=today`,
      interval: parseInt(process.env.POLL_FINISHED_BASKETBALL_INTERVAL || '30000', 10),
      parser: parseFinishedBasketballMatches,
      priority: 'medium',
    },
    {
      name: 'live-hockey-matches',
      url: `?task=livedata&sport=icehockey`,
      interval: parseInt(process.env.POLL_LIVE_HOCKEY_INTERVAL || '5000', 10),
      parser: parseLiveHockeyMatches,
      priority: 'high',
    },
    {
      name: 'scheduled-hockey-matches',
      url: `?task=predata&sport=icehockey&day=today`,
      interval: parseInt(process.env.POLL_SCHEDULED_HOCKEY_INTERVAL || '60000', 10),
      parser: parseScheduledHockeyMatches,
      priority: 'low',
    },
    {
      name: 'finished-hockey-matches',
      url: `?task=enddata&sport=icehockey&day=today`,
      interval: parseInt(process.env.POLL_FINISHED_HOCKEY_INTERVAL || '30000', 10),
      parser: parseFinishedHockeyMatches,
      priority: 'medium',
    },

    // TODO: Re-enable for multi-sport launch
    // {
    //   name: 'live-tennis-matches',
    //   url: `?task=livedata&sport=tennis`,
    //   interval: parseInt(process.env.POLL_LIVE_TENNIS_INTERVAL || '2000', 10),
    //   parser: parseLiveTennisMatches,
    //   priority: 'high',
    // },
    // {
    //   name: 'scheduled-tennis-matches',
    //   url: `?task=predata&sport=tennis&day=today`,
    //   interval: parseInt(process.env.POLL_SCHEDULED_TENNIS_INTERVAL || '60000', 10),
    //   parser: parseScheduledTennisMatches,
    //   priority: 'low',
    // },
    // {
    //   name: 'finished-tennis-matches',
    //   url: `?task=enddata&sport=tennis&day=today`,
    //   interval: parseInt(process.env.POLL_FINISHED_TENNIS_INTERVAL || '60000', 10),
    //   parser: parseFinishedTennisMatches,
    //   priority: 'low',
    // },
  ],
};

// Extended polling configuration (non-today dates)
export const extendedPollingConfig = {
  days: parseInt(process.env.POLL_EXTENDED_DAYS || '6', 10),
  scheduledDays: parseInt(process.env.POLL_EXTENDED_SCHEDULED_DAYS || '6', 10),
  scheduledInterval: parseInt(process.env.POLL_EXTENDED_SCHEDULED_INTERVAL || '3600000', 10), // 1 hour
  finishedInterval: parseInt(process.env.POLL_EXTENDED_FINISHED_INTERVAL || '7200000', 10),   // 2 hours
};

/**
 * Format a date offset from today as YYYYMMDD string for the Bookies API
 */
export function formatDateYYYYMMDD(dayOffset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}${month}${day}`;
}

export const cacheConfig = {
  provider: (process.env.CACHE_PROVIDER as 'memory' | 'redis') || 'memory',
  defaultTTL: 60, // Default TTL for general cache entries
  redisUrl: process.env.REDIS_URL,
  ttl: {
    // TTLs for on-demand API requests and derived data caching
    search: parseInt(process.env.CACHE_TTL_SEARCH || '300', 10),
    matchFiltered: 10,    // Short TTL - source data updates frequently via polling
    matchById: 10,        // Short TTL - derived from polling cache
    matchByLeague: 10,    // Short TTL - derived from polling cache
    matchByTeam: 10,      // Short TTL - derived from polling cache
    matchByDate: 30,      // Slightly longer - date filtering less time-sensitive
    matchDetailsLive: parseInt(process.env.CACHE_TTL_MATCH_DETAILS_LIVE || '10', 10),
    matchDetailsScheduled: parseInt(process.env.CACHE_TTL_MATCH_DETAILS_SCHEDULED || '60', 10),
    matchDetailsFinished: parseInt(process.env.CACHE_TTL_MATCH_DETAILS_FINISHED || '300', 10),
    squadData: parseInt(process.env.CACHE_TTL_SQUAD_DATA || '86400', 10), // 24 hours - squad rarely changes
    teamDetails: parseInt(process.env.CACHE_TTL_TEAM_DETAILS || '3600', 10), // 1 hour for combined team data
    leagueDetails: parseInt(process.env.CACHE_TTL_LEAGUE_DETAILS || '3600', 10), // 1 hour for league standings, top scorers
  },
};

export const authConfig = {
  jwtSecret: process.env.JWT_SECRET || 'jwt-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  sessionMaxAge: parseInt(process.env.SESSION_MAX_AGE || '604800000', 10),
};

export const rateLimitConfig = {
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
  maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
};

export const wsConfig = {
  enabled: process.env.WS_ENABLED === 'true',
  port: parseInt(process.env.WS_PORT || config.port.toString(), 10),
};

export const logConfig = {
  level: process.env.LOG_LEVEL || 'info',
};

// API Rate Limits
const API_RATE_LIMITS = {
  requestsPerHour: 25000,
  requestsPerMonth: 18000000,
} as const;

/**
 * Validate API rate limits based on polling configuration
 * Throws error if configuration would exceed API limits
 */
export function validateApiRateLimits(): void {
  console.log('\n=== Validating API Rate Limits ===');

  // Calculate requests per hour for each endpoint
  let totalRequestsPerHour = 0;
  const endpointStats: Array<{ name: string; interval: number; requestsPerHour: number }> = [];

  for (const endpoint of pollingConfig.endpoints) {
    // Convert interval from milliseconds to hours
    const intervalInHours = endpoint.interval / (1000 * 60 * 60);
    // Calculate requests per hour
    const requestsPerHour = Math.ceil(1 / intervalInHours);

    totalRequestsPerHour += requestsPerHour;
    endpointStats.push({
      name: endpoint.name,
      interval: endpoint.interval,
      requestsPerHour,
    });

    console.log(`  ${endpoint.name}:`);
    console.log(`    Interval: ${endpoint.interval}ms (${(endpoint.interval / 1000).toFixed(1)}s)`);
    console.log(`    Requests/hour: ${requestsPerHour.toLocaleString()}`);
  }

  // Add extended polling requests (non-today dates)
  const extFinishedDays = extendedPollingConfig.days;
  const extScheduledDays = extendedPollingConfig.scheduledDays;
  const sports = 1; // soccer only (leagues extracted from soccer)
  const extScheduledPerHour = Math.ceil((sports * extScheduledDays) / (extendedPollingConfig.scheduledInterval / (1000 * 60 * 60)));
  const extFinishedPerHour = Math.ceil((sports * extFinishedDays) / (extendedPollingConfig.finishedInterval / (1000 * 60 * 60)));
  totalRequestsPerHour += extScheduledPerHour + extFinishedPerHour;

  console.log(`  Extended polling (scheduled: +${extScheduledDays} days, finished: -${extFinishedDays} days):`);
  console.log(`    Scheduled: ${extScheduledPerHour} req/hr (every ${(extendedPollingConfig.scheduledInterval / 60000).toFixed(0)}min)`);
  console.log(`    Finished: ${extFinishedPerHour} req/hr (every ${(extendedPollingConfig.finishedInterval / 60000).toFixed(0)}min)`);

  // TODO: Re-enable for multi-sport launch
  // Tennis points polling: 1 eventdata API call per live tennis match per interval
  // const avgLiveTennisMatches = parseInt(process.env.TENNIS_POINTS_AVG_LIVE_MATCHES || '15', 10);
  // const tennisPointsIntervalSec = parseInt(process.env.TENNIS_POINTS_POLL_INTERVAL || '10000', 10) / 1000;
  // const tennisPointsPollsPerHour = avgLiveTennisMatches * Math.ceil(3600 / tennisPointsIntervalSec);
  // totalRequestsPerHour += tennisPointsPollsPerHour;
  //
  // Tennis finished enrichment: eventdata calls for matches with incomplete scores
  // Runs every 60s, ~20 matches needing enrichment (cached after first call)
  // First hour after restart is worst case; subsequent hours hit cache
  // const tennisEnrichmentPerHour = 20; // cached after first enrichment
  // totalRequestsPerHour += tennisEnrichmentPerHour;
  //
  // console.log(`  Tennis points polling (est. ${avgLiveTennisMatches} live matches × ${tennisPointsIntervalSec}s interval):`);
  // console.log(`    Requests/hour: ${tennisPointsPollsPerHour.toLocaleString()}`);
  // console.log(`  Tennis finished enrichment (cached after first run):`);
  // console.log(`    Requests/hour: ${tennisEnrichmentPerHour}`);

  // Calculate requests per month (assuming 30 days)
  const totalRequestsPerMonth = totalRequestsPerHour * 24 * 30;

  console.log(`\n  Total Requests/hour: ${totalRequestsPerHour.toLocaleString()}`);
  console.log(`  Total Requests/month (30 days): ${totalRequestsPerMonth.toLocaleString()}`);
  console.log(`\n  API Limits:`);
  console.log(`    Max Requests/hour: ${API_RATE_LIMITS.requestsPerHour.toLocaleString()}`);
  console.log(`    Max Requests/month: ${API_RATE_LIMITS.requestsPerMonth.toLocaleString()}`);

  // Check hourly limit
  if (totalRequestsPerHour > API_RATE_LIMITS.requestsPerHour) {
    const excess = totalRequestsPerHour - API_RATE_LIMITS.requestsPerHour;
    const percentageOver = ((excess / API_RATE_LIMITS.requestsPerHour) * 100).toFixed(1);

    console.error(`\n❌ CRITICAL ERROR: Polling configuration exceeds hourly API rate limit!`);
    console.error(`   Current: ${totalRequestsPerHour.toLocaleString()} req/hour`);
    console.error(`   Limit:   ${API_RATE_LIMITS.requestsPerHour.toLocaleString()} req/hour`);
    console.error(`   Excess:  ${excess.toLocaleString()} req/hour (${percentageOver}% over limit)`);
    console.error(`\nPlease adjust polling intervals in .env to reduce API usage.`);
    console.error(`Suggested actions:`);

    // Provide helpful suggestions
    endpointStats
      .sort((a, b) => b.requestsPerHour - a.requestsPerHour)
      .slice(0, 3)
      .forEach(stat => {
        const suggestedInterval = Math.ceil((stat.interval * totalRequestsPerHour) / API_RATE_LIMITS.requestsPerHour);
        console.error(`  - Increase ${stat.name} interval from ${stat.interval}ms to ${suggestedInterval}ms`);
      });

    throw new Error('Polling configuration exceeds API hourly rate limit');
  }

  // Check monthly limit
  if (totalRequestsPerMonth > API_RATE_LIMITS.requestsPerMonth) {
    const excess = totalRequestsPerMonth - API_RATE_LIMITS.requestsPerMonth;
    const percentageOver = ((excess / API_RATE_LIMITS.requestsPerMonth) * 100).toFixed(1);

    console.error(`\n❌ CRITICAL ERROR: Polling configuration exceeds monthly API rate limit!`);
    console.error(`   Current: ${totalRequestsPerMonth.toLocaleString()} req/month`);
    console.error(`   Limit:   ${API_RATE_LIMITS.requestsPerMonth.toLocaleString()} req/month`);
    console.error(`   Excess:  ${excess.toLocaleString()} req/month (${percentageOver}% over limit)`);
    console.error(`\nPlease adjust polling intervals in .env to reduce API usage.`);

    throw new Error('Polling configuration exceeds API monthly rate limit');
  }

  // Calculate utilization percentages
  const hourlyUtilization = ((totalRequestsPerHour / API_RATE_LIMITS.requestsPerHour) * 100).toFixed(1);
  const monthlyUtilization = ((totalRequestsPerMonth / API_RATE_LIMITS.requestsPerMonth) * 100).toFixed(1);

  console.log(`\n✅ Rate limit validation passed!`);
  console.log(`   Hourly utilization:  ${hourlyUtilization}%`);
  console.log(`   Monthly utilization: ${monthlyUtilization}%`);
  console.log(`===================================\n`);
}

// Validation
export function validateConfig(): void {
  const requiredEnvVars = ['SESSION_SECRET', 'JWT_SECRET'];
  const missing = requiredEnvVars.filter(key => !process.env[key] || process.env[key]?.includes('change'));

  if (missing.length > 0 && config.nodeEnv === 'production') {
    throw new Error(`Missing or invalid required environment variables: ${missing.join(', ')}`);
  }

  if (!config.apiUrl && config.nodeEnv === 'production') {
    console.warn('Warning: EXTERNAL_API_URL is not set. External API features will not work.');
  }

  if (!bookiesApiConfig.username || !bookiesApiConfig.token) {
    console.warn('Warning: Bookies API credentials not set. API polling will not work.');
  }

  // Validate API rate limits
  validateApiRateLimits();
}
