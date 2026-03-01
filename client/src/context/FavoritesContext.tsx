import React, { createContext, useContext, useState, ReactNode, useEffect, useCallback, useRef } from 'react';
import { setCookie, getCookie, hasCookieConsent } from '@/lib/cookies';
import { useAuth } from '@/context/AuthContext';
import { apiClient } from '@/lib/api';

export interface PinnedLeague {
  id: string;
  name: string;
  country: string;
  countryCode?: string;
}

export interface FavoriteTeam {
  id: string;
  name: string;
  logo?: string;
  country?: string;
}

interface FavoritesContextType {
  favoriteMatches: string[];
  favoriteTeams: FavoriteTeam[];
  pinnedLeagues: PinnedLeague[];
  isSyncing: boolean;
  toggleFavoriteMatch: (matchId: string) => void;
  isFavoriteMatch: (matchId: string) => boolean;
  toggleFavoriteTeam: (team: FavoriteTeam) => void;
  isFavoriteTeam: (teamId: string) => boolean;
  togglePinnedLeague: (league: PinnedLeague) => void;
  isPinnedLeague: (leagueId: string, leagueName?: string, leagueCountry?: string) => boolean;
}

const FavoritesContext = createContext<FavoritesContextType | undefined>(undefined);

// Storage keys
const STORAGE_KEYS = {
  favoriteMatches: 'wg_favorite_matches',
  favoriteTeams: 'wg_favorite_teams',
  pinnedLeagues: 'wg_pinned_leagues',
} as const;

/**
 * Get stored value from cookie (if consent given) or localStorage as fallback
 */
function getStoredValue<T>(key: string, defaultValue: T): T {
  // Try cookie first if consent is given
  if (hasCookieConsent()) {
    const cookieValue = getCookie<T>(key);
    if (cookieValue !== null) {
      return cookieValue;
    }
  }

  // Fallback to localStorage for migration
  try {
    const stored = localStorage.getItem(key);
    if (stored) {
      return JSON.parse(stored) as T;
    }
  } catch {
    // Ignore parse errors
  }

  return defaultValue;
}

/**
 * Save value to cookie (if consent given) and localStorage
 */
function saveValue<T>(key: string, value: T): void {
  // Always save to cookie if consent is given
  if (hasCookieConsent()) {
    setCookie(key, value);
  }

  // Also save to localStorage as backup
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage errors (quota exceeded, etc.)
  }
}

/**
 * Migrate old favoriteTeams format (string[]) to new format (FavoriteTeam[])
 */
function migrateFavoriteTeams(stored: unknown): FavoriteTeam[] {
  if (!Array.isArray(stored)) return [];

  // Check if already in new format
  if (stored.length > 0 && typeof stored[0] === 'object' && stored[0] !== null && 'id' in stored[0]) {
    return stored as FavoriteTeam[];
  }

  // Old format: string[] - convert to FavoriteTeam[] with minimal data
  // The sidebar will need to look up the full team data
  return (stored as string[]).map(id => ({
    id,
    name: '', // Will be populated when displayed
  }));
}

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [isSyncing, setIsSyncing] = useState(false);
  const hasSynced = useRef(false);

  const [favoriteMatches, setFavoriteMatches] = useState<string[]>(() => {
    return getStoredValue<string[]>(STORAGE_KEYS.favoriteMatches, []);
  });

  const [favoriteTeams, setFavoriteTeams] = useState<FavoriteTeam[]>(() => {
    const stored = getStoredValue<unknown>(STORAGE_KEYS.favoriteTeams, []);
    return migrateFavoriteTeams(stored);
  });

  const [pinnedLeagues, setPinnedLeagues] = useState<PinnedLeague[]>(() => {
    const saved = getStoredValue<unknown>(STORAGE_KEYS.pinnedLeagues, []);
    if (Array.isArray(saved) && saved.length > 0) {
      // Check if old string format
      if (typeof saved[0] === 'string') {
        return [];
      }
      return saved as PinnedLeague[];
    }
    return [];
  });

  // Sync with server when authenticated
  const syncWithServer = useCallback(async () => {
    if (!isAuthenticated || isSyncing) return;

    setIsSyncing(true);
    try {
      // Prepare local favorites for sync
      const localFavorites = {
        teams: favoriteTeams.map(t => ({ entityId: t.id, metadata: t })),
        leagues: pinnedLeagues.map(l => ({ entityId: l.id, metadata: l })),
        matches: favoriteMatches.map(id => ({ entityId: id })),
      };

      // Call sync endpoint
      const response = await apiClient.fetch('/api/user/favorites/sync', {
        method: 'PUT',
        body: JSON.stringify(localFavorites),
      });

      if (response.ok) {
        const data = await response.json();
        if (data.success && data.data) {
          // Update local state with merged result from server
          const serverFavorites = data.data;

          // Convert server format back to our format
          const mergedTeams: FavoriteTeam[] = serverFavorites.teams.map((t: { entityId: string; metadata?: FavoriteTeam }) => ({
            id: t.entityId,
            name: t.metadata?.name || '',
            logo: t.metadata?.logo,
            country: t.metadata?.country,
          }));

          const mergedLeagues: PinnedLeague[] = serverFavorites.leagues.map((l: { entityId: string; metadata?: PinnedLeague }) => ({
            id: l.entityId,
            name: l.metadata?.name || '',
            country: l.metadata?.country || '',
            countryCode: l.metadata?.countryCode,
          }));

          const mergedMatches: string[] = serverFavorites.matches.map((m: { entityId: string }) => m.entityId);

          setFavoriteTeams(mergedTeams);
          setPinnedLeagues(mergedLeagues);
          setFavoriteMatches(mergedMatches);
        }
      }
    } catch (error) {
      console.error('Failed to sync favorites with server:', error);
    } finally {
      setIsSyncing(false);
    }
  }, [isAuthenticated, favoriteTeams, pinnedLeagues, favoriteMatches, isSyncing]);

  // Sync on login (only once)
  useEffect(() => {
    if (isAuthenticated && !authLoading && !hasSynced.current) {
      hasSynced.current = true;
      syncWithServer();
    }

    // Reset sync flag when logged out
    if (!isAuthenticated && !authLoading) {
      hasSynced.current = false;
    }
  }, [isAuthenticated, authLoading, syncWithServer]);

  // Persist changes to local storage
  useEffect(() => {
    saveValue(STORAGE_KEYS.favoriteMatches, favoriteMatches);
  }, [favoriteMatches]);

  useEffect(() => {
    saveValue(STORAGE_KEYS.favoriteTeams, favoriteTeams);
  }, [favoriteTeams]);

  useEffect(() => {
    saveValue(STORAGE_KEYS.pinnedLeagues, pinnedLeagues);
  }, [pinnedLeagues]);

  // Helper to sync a single favorite change to server
  const syncFavoriteToServer = useCallback(async (
    type: 'team' | 'league' | 'match',
    entityId: string,
    metadata: Record<string, unknown> | undefined,
    isAdd: boolean
  ) => {
    if (!isAuthenticated) return;

    try {
      if (isAdd) {
        await apiClient.fetch(`/api/user/favorites/${type}`, {
          method: 'POST',
          body: JSON.stringify({ entityId, metadata }),
        });
      } else {
        await apiClient.fetch(`/api/user/favorites/${type}/${entityId}`, {
          method: 'DELETE',
        });
      }
    } catch (error) {
      console.error(`Failed to sync ${type} favorite to server:`, error);
    }
  }, [isAuthenticated]);

  const toggleFavoriteMatch = useCallback((matchId: string) => {
    setFavoriteMatches(prev => {
      const exists = prev.includes(matchId);
      const newValue = exists ? prev.filter(id => id !== matchId) : [...prev, matchId];

      // Sync to server
      syncFavoriteToServer('match', matchId, undefined, !exists);

      return newValue;
    });
  }, [syncFavoriteToServer]);

  const isFavoriteMatch = useCallback((matchId: string) => {
    return favoriteMatches.includes(matchId);
  }, [favoriteMatches]);

  const toggleFavoriteTeam = useCallback((team: FavoriteTeam) => {
    setFavoriteTeams(prev => {
      const exists = prev.some(t => t.id === team.id);
      const newValue = exists ? prev.filter(t => t.id !== team.id) : [...prev, team];

      // Sync to server
      syncFavoriteToServer('team', team.id, team as unknown as Record<string, unknown>, !exists);

      return newValue;
    });
  }, [syncFavoriteToServer]);

  const isFavoriteTeam = useCallback((teamId: string) => {
    return favoriteTeams.some(t => t.id === teamId);
  }, [favoriteTeams]);

  const togglePinnedLeague = useCallback((league: PinnedLeague) => {
    setPinnedLeagues(prev => {
      const existsById = prev.some(l => l.id === league.id);
      const existsByNameCountry = prev.some(l => l.name === league.name && l.country === league.country);

      let newValue: PinnedLeague[];
      let isAdd: boolean;

      if (existsById) {
        newValue = prev.filter(l => l.id !== league.id);
        isAdd = false;
      } else if (existsByNameCountry) {
        newValue = prev.filter(l => !(l.name === league.name && l.country === league.country));
        isAdd = false;
      } else {
        newValue = [league, ...prev];
        isAdd = true;
      }

      // Sync to server
      syncFavoriteToServer('league', league.id, league as unknown as Record<string, unknown>, isAdd);

      return newValue;
    });
  }, [syncFavoriteToServer]);

  const isPinnedLeague = useCallback((leagueId: string, leagueName?: string, leagueCountry?: string) => {
    const byId = pinnedLeagues.some(l => l.id === leagueId);
    if (byId) return true;
    if (leagueName && leagueCountry) {
      return pinnedLeagues.some(l => l.name === leagueName && l.country === leagueCountry);
    }
    return false;
  }, [pinnedLeagues]);

  return (
    <FavoritesContext.Provider value={{
      favoriteMatches,
      favoriteTeams,
      pinnedLeagues,
      isSyncing,
      toggleFavoriteMatch,
      isFavoriteMatch,
      toggleFavoriteTeam,
      isFavoriteTeam,
      togglePinnedLeague,
      isPinnedLeague,
    }}>
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  const context = useContext(FavoritesContext);
  if (context === undefined) {
    throw new Error('useFavorites must be used within a FavoritesProvider');
  }
  return context;
}
