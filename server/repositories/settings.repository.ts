import { eq } from 'drizzle-orm';
import { getDb, userSettings } from '../db/index.js';
import {
  type UserSettings,
  type DeepPartial,
  mergeWithDefaults,
  mergeSettings,
  DEFAULT_USER_SETTINGS,
} from '../../shared/types/settings.js';

/**
 * Get user settings, merged with defaults for any missing fields
 */
export async function getUserSettings(userId: string): Promise<UserSettings> {
  const db = getDb();

  const [row] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);

  if (!row) {
    return { ...DEFAULT_USER_SETTINGS };
  }

  let stored: DeepPartial<UserSettings> = {};
  try {
    stored = JSON.parse(row.settingsJson);
  } catch {
    // Use defaults on parse error
  }

  return mergeWithDefaults(stored);
}

/**
 * Update user settings with partial updates
 * Creates the settings row if it doesn't exist
 */
export async function updateUserSettings(
  userId: string,
  updates: DeepPartial<UserSettings>
): Promise<UserSettings> {
  const db = getDb();
  const now = new Date().toISOString();

  // Get current settings (or defaults)
  const current = await getUserSettings(userId);

  // Merge updates
  const merged = mergeSettings(current, updates);

  // Check if row exists
  const [existing] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);

  if (existing) {
    await db
      .update(userSettings)
      .set({
        settingsJson: JSON.stringify(merged),
        updatedAt: now,
      })
      .where(eq(userSettings.userId, userId));
  } else {
    await db.insert(userSettings).values({
      userId,
      settingsJson: JSON.stringify(merged),
      updatedAt: now,
    });
  }

  return merged;
}

/**
 * Create default settings for a new user
 */
export async function createDefaultSettings(userId: string): Promise<UserSettings> {
  const db = getDb();
  const now = new Date().toISOString();

  await db.insert(userSettings).values({
    userId,
    settingsJson: JSON.stringify(DEFAULT_USER_SETTINGS),
    updatedAt: now,
  });

  return { ...DEFAULT_USER_SETTINGS };
}

/**
 * Delete user settings (usually handled by cascade on user deletion)
 */
export async function deleteUserSettings(userId: string): Promise<void> {
  const db = getDb();
  await db.delete(userSettings).where(eq(userSettings.userId, userId));
}
