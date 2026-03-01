import React, { createContext, useContext, useState, ReactNode, useEffect, useRef, useCallback, useMemo } from 'react';
import { Match } from '@/types';
import { useWebSocket, WebSocketMessage } from '@/hooks/useWebSocket';
import { getDateKeyFromISO } from '@/lib/dateUtils';

interface MatchesContextType {
  matches: Match[];
  liveMatches: Match[];
  scheduledMatches: Match[];
  finishedMatches: Match[];
  isLoading: boolean;
  isWebSocketConnected: boolean;
  getMatchById: (id: string) => Promise<any>;
  refreshMatches: () => Promise<void>;
  fetchMatchesByDate: (dateKey: string) => Promise<void>;
  isDateLoading: boolean;
}

const MatchesContext = createContext<MatchesContextType | undefined>(undefined);

export function MatchesProvider({ children }: { children: ReactNode }) {
  const [matches, setMatches] = useState<Match[]>([]);
  const [scheduledMatches, setScheduledMatches] = useState<Match[]>([]);
  const [finishedMatches, setFinishedMatches] = useState<Match[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDateLoading, setIsDateLoading] = useState(false);
  const isFirstFetch = useRef(true);
  const fetchedDates = useRef(new Map<string, number>());

  const transformMatch = useCallback((match: any): Match => {
    const status = (match.status || 'scheduled') as Match['status'];
    const isLive = status === 'live' || status === 'LIVE';
    const minuteFromTimer = match.time ? parseInt(String(match.time).split(':')[0], 10) : undefined;
    const minute = match.liveData?.currentMinute ?? match.minute ?? (isLive ? minuteFromTimer : undefined);
    return {
      id: match.id,
      homeTeam: {
        id: match.homeTeamId,
        name: match.homeTeam,
        score: match.homeScore,
        logo: match.homeTeamLogo,
        cc: match.homeCc,
      },
      awayTeam: {
        id: match.awayTeamId,
        name: match.awayTeam,
        score: match.awayScore,
        logo: match.awayTeamLogo,
        cc: match.awayCc,
      },
      homeScore: match.homeScore,
      awayScore: match.awayScore,
      league: match.league,
      leagueId: match.leagueId || '',
      country: match.country,
      status,
      time: match.time,
      date: match.date,
      homeTeamLogo: match.homeTeamLogo,
      awayTeamLogo: match.awayTeamLogo,
      homeTeamId: match.homeTeamId,
      awayTeamId: match.awayTeamId,
      homeCc: match.homeCc,
      awayCc: match.awayCc,
      rawScore: match.rawScore,
      sets: match.sets,
      gamePoints: match.gamePoints,
      serving: match.serving,
      homePlayersCc: match.homePlayersCc,
      awayPlayersCc: match.awayPlayersCc,
      liveData: match.liveData,
      statistics: match.statistics,
      sport: match.sport || 'soccer',
      dateKey: getDateKeyFromISO(match.date),
      minute,
      matchPhase: match.matchPhase,
      addedTime: match.addedTime,
      penaltyScore: match.penaltyScore,
    };
  }, []);

  // Helper to generate a lightweight fingerprint for change detection
  const matchFingerprint = useCallback((matches: Match[]): string => {
    // Fast fingerprint: count + sorted IDs + scores (covers additions, removals, score changes)
    if (matches.length === 0) return '0';
    let fp = String(matches.length);
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      fp += `|${m.id}:${m.homeTeam.score ?? ''}:${m.awayTeam.score ?? ''}:${m.minute ?? ''}:${m.dateKey ?? ''}:${m.gamePoints ?? ''}:${m.serving ?? ''}:${m.matchPhase ?? ''}:${m.addedTime ?? ''}:${m.penaltyScore ? `${m.penaltyScore.home}-${m.penaltyScore.away}` : ''}`;
    }
    return fp;
  }, []);

  const dedup = useCallback((arr: Match[]): Match[] => {
    const seen = new Set<string>();
    return arr.filter(m => {
      if (seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
  }, []);

  // Helper to merge matches by sport: replace only matches for the given sport, keep others
  // Returns prev reference if data is unchanged to avoid unnecessary re-renders
  const mergeMatchesBySport = useCallback((prev: Match[], incoming: Match[], sport?: string): Match[] => {
    if (!sport) {
      // No sport tag = full replace (legacy behavior)
      const deduped = dedup(incoming);
      if (matchFingerprint(prev) === matchFingerprint(deduped)) return prev;
      return deduped;
    }
    const existingForSport = prev.filter(m => m.sport === sport);
    // Quick check: if incoming matches are identical to existing ones for this sport, skip update
    if (matchFingerprint(existingForSport) === matchFingerprint(incoming)) return prev;
    const filtered = prev.filter(m => m.sport !== sport);
    return dedup([...filtered, ...incoming]);
  }, [matchFingerprint, dedup]);

  // Guard: don't replace non-empty sport data with empty during transient API gaps
  const guardedMerge = useCallback((prev: Match[], incoming: Match[], sport?: string): Match[] => {
    if (incoming.length === 0) {
      // If we had data (globally or for this sport), keep it — transient gap
      if (sport) {
        if (prev.some(m => m.sport === sport)) return prev;
      } else {
        if (prev.length > 0) return prev;
      }
    }
    return mergeMatchesBySport(prev, incoming, sport);
  }, [mergeMatchesBySport]);

  const mergeById = useCallback((prev: Match[], incoming: Match[]): Match[] => {
    if (incoming.length === 0 && prev.length > 0) return prev;
    const map = new Map<string, Match>();
    for (const m of prev) map.set(m.id, m);
    for (const m of incoming) map.set(m.id, m);
    const merged = Array.from(map.values());
    if (matchFingerprint(prev) === matchFingerprint(merged)) return prev;
    return merged;
  }, [matchFingerprint]);

  // WebSocket message handler
  const handleWebSocketMessage = useCallback((message: WebSocketMessage) => {
    switch (message.type) {
      case 'live_matches_update':
        if (message.data?.matches) {
          const incoming = message.data.matches.map(transformMatch);
          const sport = message.data.sport;
          setMatches(prev => guardedMerge(prev, incoming, sport));
        }
        break;
      case 'scheduled_matches_update':
        if (message.data?.matches) {
          const incoming = message.data.matches.map(transformMatch);
          const sport = message.data.sport;
          setScheduledMatches(prev => guardedMerge(prev, incoming, sport));
        }
        break;
      case 'finished_matches_update':
        if (message.data?.matches) {
          const incoming = message.data.matches.map(transformMatch);
          const sport = message.data.sport;
          setFinishedMatches(prev => guardedMerge(prev, incoming, sport));
        }
        break;
      case 'match_update':
        // Update individual match in the appropriate list
        if (message.data) {
          const updatedMatch = transformMatch(message.data);
          const st = (updatedMatch.status || '').toLowerCase();
          if (st === 'live') {
            setMatches(prev =>
              prev.map(m => m.id === updatedMatch.id ? updatedMatch : m)
            );
          } else if (st === 'scheduled') {
            setScheduledMatches(prev =>
              prev.map(m => m.id === updatedMatch.id ? updatedMatch : m)
            );
          } else if (st === 'finished') {
            setFinishedMatches(prev =>
              prev.map(m => m.id === updatedMatch.id ? updatedMatch : m)
            );
          }
        }
        break;
    }
  }, [transformMatch, guardedMerge]);

  // Initialize WebSocket connection
  const { isConnected } = useWebSocket({
    onMessage: handleWebSocketMessage,
    onConnect: () => {
      console.log('WebSocket connected - real-time updates active');
    },
    onDisconnect: () => {
      console.log('WebSocket disconnected - falling back to polling');
    },
    reconnectAttempts: 10,
    reconnectInterval: 2000,
  });

  const fetchAllMatches = useCallback(async () => {
    const fetchLive = async () => {
      try {
        const res = await fetch('/api/matches/live');
        const data = await res.json();
        if (data.success && data.data) {
          const incoming = dedup(data.data.map(transformMatch));
          setMatches(prev => {
            if (incoming.length === 0 && prev.length > 0) return prev;
            if (matchFingerprint(prev) === matchFingerprint(incoming)) return prev;
            return incoming;
          });
        }
      } catch (e) {
        console.error('Error loading /api/matches/live:', e);
      }
    };

    const fetchMerge = async (url: string, setter: React.Dispatch<React.SetStateAction<Match[]>>) => {
      try {
        const res = await fetch(url);
        const data = await res.json();
        if (data.success && data.data) {
          const incoming = dedup(data.data.map(transformMatch));
          setter(prev => mergeById(prev, incoming));
        }
      } catch (e) {
        console.error(`Error loading ${url}:`, e);
      }
    };

    const livePromise = fetchLive();
    const scheduledPromise = fetchMerge('/api/matches/scheduled', setScheduledMatches);
    const finishedPromise = fetchMerge('/api/matches/finished', setFinishedMatches);

    livePromise.then(() => {
      if (isFirstFetch.current) {
        setIsLoading(false);
        isFirstFetch.current = false;
      }
    });

    await Promise.all([livePromise, scheduledPromise, finishedPromise]);
  }, [transformMatch, matchFingerprint, dedup, mergeById]);

  // Initial load via HTTP
  useEffect(() => {
    fetchAllMatches();
  }, [fetchAllMatches]);

  const liveFetchingRef = useRef(false);
  const fetchLiveOnly = useCallback(async () => {
    if (liveFetchingRef.current) return;
    liveFetchingRef.current = true;
    try {
      const res = await fetch('/api/matches/live');
      const data = await res.json();
      if (data.success && data.data) {
        const incoming = data.data.map(transformMatch);
        setMatches(prev => {
          // Don't flash empty state during transient API gaps
          if (incoming.length === 0 && prev.length > 0) return prev;
          return mergeMatchesBySport(prev, incoming);
        });
      }
    } catch (e) {
      // silent - will retry on next interval
    } finally {
      liveFetchingRef.current = false;
    }
  }, [transformMatch, mergeMatchesBySport]);

  // HTTP polling — conditional on WebSocket status to avoid double updates
  useEffect(() => {
    if (isConnected) {
      // WebSocket active: only do infrequent full refresh as safety net
      const fullInterval = setInterval(fetchAllMatches, 60000);
      return () => clearInterval(fullInterval);
    } else {
      // WebSocket down: poll aggressively via HTTP
      const liveInterval = setInterval(fetchLiveOnly, 5000);
      const fullInterval = setInterval(fetchAllMatches, 30000);
      return () => {
        clearInterval(liveInterval);
        clearInterval(fullInterval);
      };
    }
  }, [isConnected, fetchLiveOnly, fetchAllMatches]);

  const liveMatches = useMemo(() => matches.filter(m => {
    const s = (m.status || '').toLowerCase();
    return s === 'live';
  }), [matches]);

  const fetchMatchesByDate = useCallback(async (dateKey: string) => {
    const now = Date.now();
    const lastFetched = fetchedDates.current.get(dateKey);
    if (lastFetched && now - lastFetched < 4 * 60 * 1000) return;
    fetchedDates.current.set(dateKey, now);
    setIsDateLoading(true);
    try {
      const res = await fetch(`/api/matches/by-date/${dateKey}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.success && data.data) {
        const { scheduled, finished, live } = data.data;
        if (Array.isArray(scheduled) && scheduled.length > 0) {
          const incoming = scheduled.map(transformMatch);
          setScheduledMatches(prev => {
            const existingIds = new Set(prev.map(m => m.id));
            const newMatches = incoming.filter(m => !existingIds.has(m.id));
            return newMatches.length > 0 ? [...prev, ...newMatches] : prev;
          });
        }
        if (Array.isArray(finished) && finished.length > 0) {
          const incoming = finished.map(transformMatch);
          setFinishedMatches(prev => {
            const existingIds = new Set(prev.map(m => m.id));
            const newMatches = incoming.filter(m => !existingIds.has(m.id));
            return newMatches.length > 0 ? [...prev, ...newMatches] : prev;
          });
        }
        if (Array.isArray(live) && live.length > 0) {
          const incoming = live.map(transformMatch);
          setMatches(prev => {
            const existingIds = new Set(prev.map(m => m.id));
            const newMatches = incoming.filter(m => !existingIds.has(m.id));
            return newMatches.length > 0 ? [...prev, ...newMatches] : prev;
          });
        }
      }
    } catch (e) {
      fetchedDates.current.delete(dateKey);
      console.error(`Error fetching matches for date ${dateKey}:`, e);
    } finally {
      setIsDateLoading(false);
    }
  }, [transformMatch]);

  const getMatchById = async (id: string) => {
    try {
      const response = await fetch(`/api/matches/${id}`);
      const data = await response.json();
      return data.success ? data.data : null;
    } catch (error) {
      console.error('Error fetching match:', error);
      return null;
    }
  };

  return (
    <MatchesContext.Provider value={{
      matches,
      liveMatches,
      scheduledMatches,
      finishedMatches,
      isLoading,
      isDateLoading,
      isWebSocketConnected: isConnected,
      getMatchById,
      refreshMatches: fetchAllMatches,
      fetchMatchesByDate,
    }}>
      {children}
    </MatchesContext.Provider>
  );
}

export function useMatches() {
  const context = useContext(MatchesContext);
  if (context === undefined) {
    throw new Error('useMatches must be used within a MatchesProvider');
  }
  return context;
}
