import crypto from 'crypto';
import logger from '../utils/logger.js';

/**
 * In-memory token blacklist for access token invalidation
 * Tokens are stored with their expiration time and automatically cleaned up
 */

interface BlacklistEntry {
  expiresAt: number; // Unix timestamp in milliseconds
}

// Map of token hash -> expiration timestamp
const blacklist = new Map<string, BlacklistEntry>();

// Cleanup interval handle
let cleanupInterval: NodeJS.Timeout | null = null;

// Cleanup every 5 minutes
const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Hash a token for storage (we don't store the raw token)
 */
function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Add a token to the blacklist
 * @param token The JWT access token to blacklist
 * @param expiresAt Token expiration time (from JWT exp claim)
 */
export function blacklistToken(token: string, expiresAt: number): void {
  const tokenHash = hashToken(token);
  blacklist.set(tokenHash, { expiresAt });
  logger.debug(`Token blacklisted, expires at ${new Date(expiresAt).toISOString()}`);
}

/**
 * Check if a token is blacklisted
 * @param token The JWT access token to check
 * @returns true if the token is blacklisted and not yet expired
 */
export function isTokenBlacklisted(token: string): boolean {
  const tokenHash = hashToken(token);
  const entry = blacklist.get(tokenHash);

  if (!entry) {
    return false;
  }

  // If the entry has expired, remove it and return false
  if (Date.now() > entry.expiresAt) {
    blacklist.delete(tokenHash);
    return false;
  }

  return true;
}

/**
 * Remove expired entries from the blacklist
 * @returns Number of entries removed
 */
export function cleanupExpiredTokens(): number {
  const now = Date.now();
  let removed = 0;

  blacklist.forEach((entry, hash) => {
    if (now > entry.expiresAt) {
      blacklist.delete(hash);
      removed++;
    }
  });

  if (removed > 0) {
    logger.debug(`Cleaned up ${removed} expired tokens from blacklist`);
  }

  return removed;
}

/**
 * Get the current size of the blacklist
 */
export function getBlacklistSize(): number {
  return blacklist.size;
}

/**
 * Clear the entire blacklist (for testing or emergency use)
 */
export function clearBlacklist(): void {
  blacklist.clear();
  logger.info('Token blacklist cleared');
}

/**
 * Start the automatic cleanup interval
 */
export function scheduleTokenCleanup(): void {
  if (cleanupInterval) {
    return; // Already scheduled
  }

  cleanupInterval = setInterval(() => {
    cleanupExpiredTokens();
  }, CLEANUP_INTERVAL_MS);

  logger.info(`Token blacklist cleanup scheduled every ${CLEANUP_INTERVAL_MS / 1000}s`);
}

/**
 * Stop the automatic cleanup interval
 */
export function stopTokenCleanup(): void {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
    logger.info('Token blacklist cleanup stopped');
  }
}
