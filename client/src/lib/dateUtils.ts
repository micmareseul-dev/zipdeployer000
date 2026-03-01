import { isSameDay, format } from 'date-fns';
import { toZonedTime } from 'date-fns-tz';

// Cache timezone — never changes during a session
let _cachedTimezone: string | null = null;

/**
 * Get the user's IANA timezone string (e.g., "Europe/Moscow", "America/New_York")
 * Cached after first call — Intl.DateTimeFormat construction is expensive.
 */
export function getUserTimezone(): string {
  if (!_cachedTimezone) {
    _cachedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  }
  return _cachedTimezone;
}

/**
 * Convert a UTC ISO date string to a YYYY-MM-DD key in the user's local timezone.
 * Used to pre-compute date keys on match objects so date filtering is a string comparison.
 */
export function getDateKeyFromISO(utcDateString: string | undefined): string {
  if (!utcDateString) return '';
  const tz = getUserTimezone();
  const local = toZonedTime(new Date(utcDateString), tz);
  return format(local, 'yyyy-MM-dd');
}

/**
 * Format a local Date object to a YYYY-MM-DD key for comparison with match dateKeys.
 */
export function formatLocalDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

/**
 * Fast date match: uses pre-computed dateKey if available, falls back to computing on the fly.
 * Use this in page filters for robustness (handles stale HMR state gracefully).
 */
export function matchesDateKey(match: { dateKey?: string; date?: string }, selectedDateKey: string): boolean {
  if (match.dateKey) return match.dateKey === selectedDateKey;
  // Fallback: compute on the fly (only for matches without pre-computed dateKey)
  return getDateKeyFromISO(match.date) === selectedDateKey;
}

/**
 * Check if a UTC date string falls on the same calendar day as the selected date
 * in the user's local timezone.
 *
 * NOTE: For bulk filtering, prefer pre-computed dateKey + formatLocalDateKey() instead.
 * This function is kept for cases where dateKey is not available.
 */
export function isSameDayInUserTimezone(
  utcDateString: string | undefined,
  selectedDate: Date
): boolean {
  if (!utcDateString) return false;

  const userTimezone = getUserTimezone();

  // Convert UTC date to user's local timezone
  const matchDateInUserTz = toZonedTime(new Date(utcDateString), userTimezone);

  // Compare calendar days (both now in user's local timezone)
  return isSameDay(matchDateInUserTz, selectedDate);
}
