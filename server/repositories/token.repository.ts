import { eq, and, lt } from 'drizzle-orm';
import { getDb, refreshTokens, type RefreshToken } from '../db/index.js';
import crypto from 'crypto';

/**
 * Hash a token using SHA-256
 */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generate a secure random token
 */
export function generateToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Create a new refresh token
 */
export async function createRefreshToken(
  userId: string,
  token: string,
  expiresAt: Date
): Promise<void> {
  const db = getDb();
  const tokenHash = hashToken(token);
  const now = new Date().toISOString();

  await db.insert(refreshTokens).values({
    id: crypto.randomUUID(),
    userId,
    tokenHash,
    expiresAt: expiresAt.toISOString(),
    revoked: false,
    createdAt: now,
  });
}

/**
 * Find a refresh token by its hash
 */
export async function findRefreshToken(token: string): Promise<RefreshToken | null> {
  const db = getDb();
  const tokenHash = hashToken(token);

  const [refreshToken] = await db
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, tokenHash))
    .limit(1);

  return refreshToken || null;
}

/**
 * Validate a refresh token (not expired, not revoked)
 */
export async function validateRefreshToken(token: string): Promise<{ valid: boolean; userId?: string }> {
  const refreshToken = await findRefreshToken(token);

  if (!refreshToken) {
    return { valid: false };
  }

  if (refreshToken.revoked) {
    return { valid: false };
  }

  const now = new Date();
  const expiresAt = new Date(refreshToken.expiresAt);

  if (now > expiresAt) {
    return { valid: false };
  }

  return { valid: true, userId: refreshToken.userId };
}

/**
 * Revoke a specific refresh token
 */
export async function revokeRefreshToken(token: string): Promise<void> {
  const db = getDb();
  const tokenHash = hashToken(token);

  await db
    .update(refreshTokens)
    .set({ revoked: true })
    .where(eq(refreshTokens.tokenHash, tokenHash));
}

/**
 * Revoke all refresh tokens for a user
 */
export async function revokeAllUserTokens(userId: string): Promise<void> {
  const db = getDb();

  await db
    .update(refreshTokens)
    .set({ revoked: true })
    .where(eq(refreshTokens.userId, userId));
}

/**
 * Delete a specific refresh token
 */
export async function deleteRefreshToken(token: string): Promise<void> {
  const db = getDb();
  const tokenHash = hashToken(token);

  await db.delete(refreshTokens).where(eq(refreshTokens.tokenHash, tokenHash));
}

/**
 * Cleanup expired tokens (returns count of deleted tokens)
 */
export async function cleanupExpiredTokens(): Promise<number> {
  const db = getDb();
  const now = new Date().toISOString();

  const result = await db
    .delete(refreshTokens)
    .where(lt(refreshTokens.expiresAt, now));

  return result.changes;
}

/**
 * Get all active refresh tokens for a user
 */
export async function getUserActiveTokens(userId: string): Promise<RefreshToken[]> {
  const db = getDb();
  const now = new Date().toISOString();

  return db
    .select()
    .from(refreshTokens)
    .where(
      and(
        eq(refreshTokens.userId, userId),
        eq(refreshTokens.revoked, false)
      )
    );
}
