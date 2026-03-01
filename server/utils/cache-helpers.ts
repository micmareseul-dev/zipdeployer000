import { getCacheService } from '../services/cache.service.js';

/**
 * Read today's + extended (non-today) matches from a polling cache key pair.
 * Returns merged, deduplicated array (today's data takes priority).
 */
export async function getMatchesWithExtended<T extends { id: string }>(baseKey: string): Promise<T[]> {
  const cacheService = getCacheService();
  const today = await cacheService.get<T[]>(baseKey) || [];
  const extended = await cacheService.get<T[]>(`${baseKey}:extended`) || [];
  if (extended.length === 0) return today;
  // Deduplicate by ID (today's data takes priority)
  const seen = new Set(today.map(m => m.id));
  const unique = extended.filter(m => !seen.has(m.id));
  return [...today, ...unique];
}
