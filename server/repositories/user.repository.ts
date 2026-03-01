import { eq, or } from 'drizzle-orm';
import { getDb, users, type User } from '../db/index.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import { createDefaultSettings } from './settings.repository.js';
import crypto from 'crypto';

export interface CreateUserInput {
  email: string;
  username: string;
  passwordHash: string;
}

// User type without password hash (for public API)
export type SafeUser = Omit<User, 'passwordHash'>;

// User type with password hash (for auth operations)
export type UserWithPassword = User;

/**
 * Create a new user
 */
export async function createUser(input: CreateUserInput): Promise<User> {
  const db = getDb();
  const userId = crypto.randomUUID();
  const now = new Date().toISOString();

  // Check for existing user
  const existing = await db
    .select()
    .from(users)
    .where(or(eq(users.email, input.email), eq(users.username, input.username)))
    .limit(1);

  if (existing.length > 0) {
    if (existing[0].email === input.email) {
      throw new ConflictError('User with this email already exists');
    }
    throw new ConflictError('User with this username already exists');
  }

  // Insert user
  const [user] = await db
    .insert(users)
    .values({
      id: userId,
      email: input.email,
      username: input.username,
      passwordHash: input.passwordHash,
      emailVerified: false,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  // Create default settings
  await createDefaultSettings(userId);

  return user;
}

/**
 * Find user by email (includes password hash for authentication)
 */
export async function findUserByEmail(email: string): Promise<UserWithPassword | null> {
  const db = getDb();

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  return user || null;
}

/**
 * Find user by username (includes password hash for authentication)
 */
export async function findUserByUsername(username: string): Promise<UserWithPassword | null> {
  const db = getDb();

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  return user || null;
}

/**
 * Find user by ID (without password hash)
 */
export async function findUserById(id: string): Promise<SafeUser | null> {
  const db = getDb();

  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      username: users.username,
      emailVerified: users.emailVerified,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .where(eq(users.id, id))
    .limit(1);

  return user || null;
}

/**
 * Update user password
 */
export async function updateUserPassword(userId: string, passwordHash: string): Promise<void> {
  const db = getDb();
  const now = new Date().toISOString();

  const result = await db
    .update(users)
    .set({
      passwordHash,
      updatedAt: now,
    })
    .where(eq(users.id, userId));

  if (!result.changes) {
    throw new NotFoundError('User not found');
  }
}

/**
 * Delete user (cascade deletes favorites, preferences, tokens)
 */
export async function deleteUser(userId: string): Promise<void> {
  const db = getDb();

  const result = await db.delete(users).where(eq(users.id, userId));

  if (!result.changes) {
    throw new NotFoundError('User not found');
  }
}

/**
 * Check if email exists
 */
export async function emailExists(email: string): Promise<boolean> {
  const db = getDb();

  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  return !!user;
}

/**
 * Check if username exists
 */
export async function usernameExists(username: string): Promise<boolean> {
  const db = getDb();

  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .limit(1);

  return !!user;
}

/**
 * Mark email as verified (for future use)
 */
export async function verifyEmail(userId: string): Promise<void> {
  const db = getDb();
  const now = new Date().toISOString();

  await db
    .update(users)
    .set({
      emailVerified: true,
      updatedAt: now,
    })
    .where(eq(users.id, userId));
}
