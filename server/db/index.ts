import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { existsSync, mkdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import * as schema from './schema.js';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Database file path
const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'wegol.db');

// SQLite database instance
let sqlite: Database.Database | null = null;

// Drizzle ORM instance
let db: ReturnType<typeof drizzle<typeof schema>> | null = null;

/**
 * Initialize the database connection and run migrations
 */
export function initializeDatabase(): void {
  try {
    // Ensure data directory exists
    if (!existsSync(DATA_DIR)) {
      mkdirSync(DATA_DIR, { recursive: true });
      logger.info(`Created data directory: ${DATA_DIR}`);
    }

    // Create SQLite database connection
    sqlite = new Database(DB_PATH);

    // Enable WAL mode for better concurrent read performance
    sqlite.pragma('journal_mode = WAL');

    // Enable foreign keys
    sqlite.pragma('foreign_keys = ON');

    // Create Drizzle ORM instance
    db = drizzle(sqlite, { schema });

    // Run migrations if folder exists
    // Note: We use db:push for development, so migrations may not exist
    const migrationsPath = path.join(__dirname, 'migrations');
    if (existsSync(migrationsPath)) {
      try {
        migrate(db, { migrationsFolder: migrationsPath });
        logger.info('Database migrations completed');
      } catch (migrationError: unknown) {
        // Ignore "table already exists" errors - likely from db:push
        const errorMessage = migrationError instanceof Error ? migrationError.message : String(migrationError);
        const causeMessage = (migrationError as { cause?: Error })?.cause?.message || '';
        if (!errorMessage.includes('already exists') && !causeMessage.includes('already exists')) {
          throw migrationError;
        }
        logger.info('Database schema already up to date');
      }
    } else {
      logger.debug('No migrations folder found - using db:push schema');
    }

    logger.info(`Database initialized at: ${DB_PATH}`);
  } catch (error) {
    logger.error('Failed to initialize database:', error);
    throw error;
  }
}

/**
 * Get the raw better-sqlite3 instance for direct SQL access
 */
export function getSqlite(): Database.Database {
  if (!sqlite) {
    throw new Error('Database not initialized. Call initializeDatabase() first.');
  }
  return sqlite;
}

/**
 * Get the database instance
 * Throws if database is not initialized
 */
export function getDb(): ReturnType<typeof drizzle<typeof schema>> {
  if (!db) {
    throw new Error('Database not initialized. Call initializeDatabase() first.');
  }
  return db;
}

/**
 * Close the database connection
 */
export function closeDatabase(): void {
  if (sqlite) {
    sqlite.close();
    sqlite = null;
    db = null;
    logger.info('Database connection closed');
  }
}

// Export schema for convenience
export * from './schema.js';
