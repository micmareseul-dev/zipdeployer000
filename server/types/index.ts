// Server-side only types

export interface ServerConfig {
  port: number;
  nodeEnv: 'development' | 'production' | 'test';
  apiUrl: string;
  apiKey?: string;
  sessionSecret: string;
  corsOrigins: string[];
  redisUrl?: string;
}

export interface ExternalApiConfig {
  baseUrl: string;
  apiKey?: string;
  timeout: number;
  retryAttempts: number;
  retryDelay: number;
}

export interface PollingConfig {
  endpoints: PollingEndpoint[];
}

export interface PollingEndpoint {
  name: string;
  url: string;
  interval: number; // polling interval in milliseconds
  parser: (data: any) => any;
  priority: 'high' | 'medium' | 'low';
}

export interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  priority: 'high' | 'medium' | 'low';
}

export interface CacheStats {
  hits: number;
  misses: number;
  size: number;
  memoryUsage?: number;
}

export interface ServiceHealth {
  service: string;
  status: 'healthy' | 'degraded' | 'down';
  lastCheck: string;
  details?: any;
}

export type WebSocketMessageType =
  | 'match_update'
  | 'goal'
  | 'card'
  | 'substitution'
  | 'match_end'
  | 'odds_update'
  | 'live_matches_update'
  | 'scheduled_matches_update'
  | 'finished_matches_update'
  | 'team_update'
  | 'league_update'
  | 'match_details_update'
  | 'connection_status'
  | 'subscribe_ack'
  | 'pong'
  | 'error';

export interface WebSocketMessage {
  type: WebSocketMessageType;
  matchId: string;
  data: any;
  timestamp: string;
  source?: 'polling' | 'on_demand';
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  resetAt: Date;
}
