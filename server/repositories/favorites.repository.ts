import { eq, and } from 'drizzle-orm';
import { getDb, userFavorites } from '../db/index.js';
import crypto from 'crypto';

export type FavoriteType = 'team' | 'league' | 'match' | 'player';

export interface FavoriteItem {
  entityId: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface UserFavoritesResponse {
  teams: FavoriteItem[];
  leagues: FavoriteItem[];
  matches: FavoriteItem[];
  players: FavoriteItem[];
}

export interface SyncFavoritesInput {
  teams?: Array<{ entityId: string; metadata?: Record<string, unknown> }>;
  leagues?: Array<{ entityId: string; metadata?: Record<string, unknown> }>;
  matches?: Array<{ entityId: string; metadata?: Record<string, unknown> }>;
}

/**
 * Get all favorites for a user, grouped by type
 */
export async function getUserFavorites(userId: string): Promise<UserFavoritesResponse> {
  const db = getDb();

  const favorites = await db
    .select()
    .from(userFavorites)
    .where(eq(userFavorites.userId, userId));

  const result: UserFavoritesResponse = {
    teams: [],
    leagues: [],
    matches: [],
    players: [],
  };

  for (const fav of favorites) {
    const item: FavoriteItem = {
      entityId: fav.entityId,
      createdAt: fav.createdAt,
    };

    if (fav.metadata) {
      try {
        item.metadata = JSON.parse(fav.metadata);
      } catch {
        // Ignore parse errors
      }
    }

    switch (fav.favoriteType) {
      case 'team':
        result.teams.push(item);
        break;
      case 'league':
        result.leagues.push(item);
        break;
      case 'match':
        result.matches.push(item);
        break;
      case 'player':
        result.players.push(item);
        break;
    }
  }

  return result;
}

/**
 * Add a favorite
 */
export async function addFavorite(
  userId: string,
  type: FavoriteType,
  entityId: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const db = getDb();
  const now = new Date().toISOString();

  // Check if already exists
  const existing = await db
    .select()
    .from(userFavorites)
    .where(
      and(
        eq(userFavorites.userId, userId),
        eq(userFavorites.favoriteType, type),
        eq(userFavorites.entityId, entityId)
      )
    )
    .limit(1);

  if (existing.length > 0) {
    // Already exists, update metadata if provided
    if (metadata) {
      await db
        .update(userFavorites)
        .set({ metadata: JSON.stringify(metadata) })
        .where(eq(userFavorites.id, existing[0].id));
    }
    return;
  }

  // Insert new favorite
  await db.insert(userFavorites).values({
    id: crypto.randomUUID(),
    userId,
    favoriteType: type,
    entityId,
    metadata: metadata ? JSON.stringify(metadata) : null,
    createdAt: now,
  });
}

/**
 * Remove a favorite
 */
export async function removeFavorite(
  userId: string,
  type: FavoriteType,
  entityId: string
): Promise<void> {
  const db = getDb();

  await db
    .delete(userFavorites)
    .where(
      and(
        eq(userFavorites.userId, userId),
        eq(userFavorites.favoriteType, type),
        eq(userFavorites.entityId, entityId)
      )
    );
}

/**
 * Sync favorites - merge client favorites with server favorites
 */
export async function syncFavorites(
  userId: string,
  clientFavorites: SyncFavoritesInput
): Promise<UserFavoritesResponse> {
  const db = getDb();

  // Get existing server favorites
  const serverFavorites = await getUserFavorites(userId);

  // Merge function: union of server + client (client metadata takes precedence)
  const mergeArrays = (
    serverItems: FavoriteItem[],
    clientItems: Array<{ entityId: string; metadata?: Record<string, unknown> }> | undefined,
    type: FavoriteType
  ): Array<{ entityId: string; metadata?: Record<string, unknown> }> => {
    const merged = new Map<string, { entityId: string; metadata?: Record<string, unknown> }>();

    // Add server items
    for (const item of serverItems) {
      merged.set(item.entityId, { entityId: item.entityId, metadata: item.metadata });
    }

    // Add/update with client items
    if (clientItems) {
      for (const item of clientItems) {
        merged.set(item.entityId, item);
      }
    }

    return Array.from(merged.values());
  };

  const mergedTeams = mergeArrays(serverFavorites.teams, clientFavorites.teams, 'team');
  const mergedLeagues = mergeArrays(serverFavorites.leagues, clientFavorites.leagues, 'league');
  const mergedMatches = mergeArrays(serverFavorites.matches, clientFavorites.matches, 'match');

  // Delete all existing favorites for this user and insert merged
  await db.delete(userFavorites).where(eq(userFavorites.userId, userId));

  const now = new Date().toISOString();
  const allFavorites = [
    ...mergedTeams.map(t => ({
      id: crypto.randomUUID(),
      userId,
      favoriteType: 'team' as const,
      entityId: t.entityId,
      metadata: t.metadata ? JSON.stringify(t.metadata) : null,
      createdAt: now,
    })),
    ...mergedLeagues.map(l => ({
      id: crypto.randomUUID(),
      userId,
      favoriteType: 'league' as const,
      entityId: l.entityId,
      metadata: l.metadata ? JSON.stringify(l.metadata) : null,
      createdAt: now,
    })),
    ...mergedMatches.map(m => ({
      id: crypto.randomUUID(),
      userId,
      favoriteType: 'match' as const,
      entityId: m.entityId,
      metadata: m.metadata ? JSON.stringify(m.metadata) : null,
      createdAt: now,
    })),
  ];

  if (allFavorites.length > 0) {
    await db.insert(userFavorites).values(allFavorites);
  }

  // Return the merged result
  return getUserFavorites(userId);
}

// Note: User preferences/settings have been moved to settings.repository.ts
// Use getUserSettings and updateUserSettings from that module instead
