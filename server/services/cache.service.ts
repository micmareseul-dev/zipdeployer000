import NodeCache from 'node-cache';
import Redis from 'ioredis';
import { cacheConfig } from '../config/index.js';
import { CacheEntry, CacheStats } from '../types/index.js';
import logger from '../utils/logger.js';

export interface ICacheService {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T, ttl?: number, priority?: 'high' | 'medium' | 'low'): Promise<void>;
  del(key: string): Promise<void>;
  clear(): Promise<void>;
  has(key: string): Promise<boolean>;
  getStats(): CacheStats;
}

// In-memory cache implementation using node-cache
class MemoryCacheService implements ICacheService {
  private cache: NodeCache;
  private stats = {
    hits: 0,
    misses: 0,
  };

  constructor() {
    this.cache = new NodeCache({
      stdTTL: cacheConfig.defaultTTL,
      checkperiod: 120, // Check for expired keys every 120 seconds
      useClones: false, // Better performance, but be careful with mutations
    });

    logger.info('Memory cache service initialized');
  }

  async get<T>(key: string): Promise<T | null> {
    const value = this.cache.get<CacheEntry<T>>(key);

    if (value === undefined) {
      this.stats.misses++;
      return null;
    }

    this.stats.hits++;
    return value.data;
  }

  async set<T>(
    key: string,
    value: T,
    ttl: number = cacheConfig.defaultTTL,
    priority: 'high' | 'medium' | 'low' = 'medium'
  ): Promise<void> {
    const entry: CacheEntry<T> = {
      data: value,
      expiresAt: Date.now() + ttl * 1000,
      priority,
    };

    this.cache.set(key, entry, ttl);
  }

  async del(key: string): Promise<void> {
    this.cache.del(key);
  }

  async clear(): Promise<void> {
    this.cache.flushAll();
    logger.info('Memory cache cleared');
  }

  async has(key: string): Promise<boolean> {
    return this.cache.has(key);
  }

  getStats(): CacheStats {
    const keys = this.cache.keys();
    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      size: keys.length,
      memoryUsage: process.memoryUsage().heapUsed,
    };
  }
}

// Redis cache implementation
class RedisCacheService implements ICacheService {
  private client: Redis;
  private stats = {
    hits: 0,
    misses: 0,
  };

  constructor() {
    if (!cacheConfig.redisUrl) {
      throw new Error('Redis URL not configured');
    }

    this.client = new Redis(cacheConfig.redisUrl, {
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
    });

    this.client.on('connect', () => {
      logger.info('Redis cache service connected');
    });

    this.client.on('error', (err) => {
      logger.error('Redis error:', err);
    });
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.client.get(key);

      if (value === null) {
        this.stats.misses++;
        return null;
      }

      this.stats.hits++;
      const entry: CacheEntry<T> = JSON.parse(value);
      return entry.data;
    } catch (error) {
      logger.error('Redis get error:', error);
      return null;
    }
  }

  async set<T>(
    key: string,
    value: T,
    ttl: number = cacheConfig.defaultTTL,
    priority: 'high' | 'medium' | 'low' = 'medium'
  ): Promise<void> {
    try {
      const entry: CacheEntry<T> = {
        data: value,
        expiresAt: Date.now() + ttl * 1000,
        priority,
      };

      await this.client.set(key, JSON.stringify(entry), 'EX', ttl);
    } catch (error) {
      logger.error('Redis set error:', error);
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch (error) {
      logger.error('Redis del error:', error);
    }
  }

  async clear(): Promise<void> {
    try {
      await this.client.flushdb();
      logger.info('Redis cache cleared');
    } catch (error) {
      logger.error('Redis clear error:', error);
    }
  }

  async has(key: string): Promise<boolean> {
    try {
      const exists = await this.client.exists(key);
      return exists === 1;
    } catch (error) {
      logger.error('Redis has error:', error);
      return false;
    }
  }

  getStats(): CacheStats {
    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      size: 0, // Would need to implement key counting
    };
  }

  async disconnect(): Promise<void> {
    await this.client.quit();
  }
}

// Factory to create the appropriate cache service
export function createCacheService(): ICacheService {
  if (cacheConfig.provider === 'redis' && cacheConfig.redisUrl) {
    return new RedisCacheService();
  }

  return new MemoryCacheService();
}

// Singleton instance
let cacheService: ICacheService;

export function getCacheService(): ICacheService {
  if (!cacheService) {
    cacheService = createCacheService();
  }
  return cacheService;
}

export default getCacheService;
