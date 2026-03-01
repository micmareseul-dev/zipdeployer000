/**
 * Migration script: user_preferences -> user_settings
 *
 * This script migrates data from the old user_preferences table
 * to the new unified user_settings table with JSON storage.
 *
 * Run with: npx tsx server/scripts/migrate-settings.ts
 */

import Database from 'better-sqlite3';
import path from 'path';
import { existsSync } from 'fs';
import type { UserSettings } from '../../shared/types/settings.js';
import { DEFAULT_USER_SETTINGS } from '../../shared/types/settings.js';

const DB_PATH = path.join(process.cwd(), 'data', 'wegol.db');

interface OldPreference {
  user_id: string;
  show_odds: number; // SQLite stores booleans as 0/1
  language: string;
  timezone: string;
  notifications_json: string;
  updated_at: string;
}

function migrate() {
  if (!existsSync(DB_PATH)) {
    console.log('Database does not exist yet. No migration needed.');
    return;
  }

  const db = new Database(DB_PATH);
  db.pragma('foreign_keys = OFF'); // Temporarily disable for migration

  try {
    // Check if old table exists
    const oldTableExists = db.prepare(`
      SELECT name FROM sqlite_master
      WHERE type='table' AND name='user_preferences'
    `).get();

    // Check if new table exists
    const newTableExists = db.prepare(`
      SELECT name FROM sqlite_master
      WHERE type='table' AND name='user_settings'
    `).get();

    if (!oldTableExists && newTableExists) {
      console.log('Migration already completed. New table exists, old table does not.');
      return;
    }

    if (!oldTableExists && !newTableExists) {
      console.log('No tables exist yet. Run db:push first to create schema.');
      return;
    }

    // Create new table if it doesn't exist
    if (!newTableExists) {
      console.log('Creating new user_settings table...');
      db.exec(`
        CREATE TABLE user_settings (
          user_id TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          settings_json TEXT NOT NULL DEFAULT '{}',
          updated_at TEXT NOT NULL
        )
      `);
    }

    // Migrate data from old table
    if (oldTableExists) {
      console.log('Migrating data from user_preferences to user_settings...');

      const oldPrefs = db.prepare('SELECT * FROM user_preferences').all() as OldPreference[];
      console.log(`Found ${oldPrefs.length} records to migrate.`);

      const insertStmt = db.prepare(`
        INSERT OR REPLACE INTO user_settings (user_id, settings_json, updated_at)
        VALUES (?, ?, ?)
      `);

      for (const pref of oldPrefs) {
        // Parse old notifications
        let oldNotifications = { matchStart: true, goals: true, finalScore: true };
        try {
          oldNotifications = JSON.parse(pref.notifications_json);
        } catch {
          // Use defaults
        }

        // Build new unified settings
        const newSettings: UserSettings = {
          display: {
            showOdds: pref.show_odds === 1,
            language: (pref.language as 'en' | 'ru') || 'ru',
            timezone: pref.timezone || 'UTC',
          },
          notifications: {
            // Migrate old notification settings
            matchStart: oldNotifications.matchStart ?? true,
            goals: oldNotifications.goals ?? true,
            finalScore: oldNotifications.finalScore ?? true,
            // New notification channels - default to true for existing users
            email: true,
            push: true,
            inApp: true,
          },
          privacy: {
            // Default to false for existing users (GDPR compliance - no assumed consent)
            marketingConsent: false,
          },
        };

        insertStmt.run(
          pref.user_id,
          JSON.stringify(newSettings),
          pref.updated_at
        );
      }

      console.log(`Migrated ${oldPrefs.length} user settings.`);

      // Drop old table
      console.log('Dropping old user_preferences table...');
      db.exec('DROP TABLE IF EXISTS user_preferences');
    }

    console.log('Migration completed successfully!');

  } catch (error) {
    console.error('Migration failed:', error);
    throw error;
  } finally {
    db.pragma('foreign_keys = ON');
    db.close();
  }
}

// Run migration
migrate();
