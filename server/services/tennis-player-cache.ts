import { getSqlite } from '../db/index.js';
import logger from '../utils/logger.js';
import { TENNIS_PLAYER_FALLBACK } from './tennis-player-fallback.js';

let initialized = false;
let memCache = new Map<string, string>();
let insertStmt: any = null;
let selectStmt: any = null;

function ensureTable(): void {
  if (initialized) return;
  try {
    const db = getSqlite();
    db.exec(`
      CREATE TABLE IF NOT EXISTS tennis_player_cc (
        name TEXT PRIMARY KEY,
        cc TEXT NOT NULL
      )
    `);
    insertStmt = db.prepare('INSERT OR REPLACE INTO tennis_player_cc (name, cc) VALUES (?, ?)');
    selectStmt = db.prepare('SELECT cc FROM tennis_player_cc WHERE name = ?');

    const rows = db.prepare('SELECT name, cc FROM tennis_player_cc').all() as { name: string; cc: string }[];
    for (const row of rows) {
      memCache.set(row.name, row.cc);
    }
    logger.info(`Tennis player CC cache loaded: ${memCache.size} players from DB, ${Object.keys(TENNIS_PLAYER_FALLBACK).length} in fallback`);
    initialized = true;
  } catch (e) {
    logger.warn('Tennis player CC cache init failed, using memory only');
  }
}

export function setPlayerCc(name: string, cc: string): void {
  if (!name || !cc) return;
  if (memCache.get(name) === cc) return;
  memCache.set(name, cc);
  try {
    ensureTable();
    insertStmt?.run(name, cc);
  } catch (e) {
    logger.warn(`Tennis player CC cache write failed for "${name}":`, e);
  }
}

export function getPlayerCc(name: string): string {
  ensureTable();
  const cached = memCache.get(name);
  if (cached) return cached;
  try {
    const row = selectStmt?.get(name) as { cc: string } | undefined;
    if (row?.cc) {
      memCache.set(name, row.cc);
      return row.cc;
    }
  } catch (e) {
    logger.warn(`Tennis player CC cache read failed for "${name}":`, e);
  }
  const fallback = TENNIS_PLAYER_FALLBACK[name];
  if (fallback) {
    setPlayerCc(name, fallback);
    return fallback;
  }
  return '';
}

export function getCacheSize(): number {
  return memCache.size;
}
