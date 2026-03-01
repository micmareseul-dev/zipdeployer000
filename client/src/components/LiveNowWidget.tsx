import { useMemo, useRef, useEffect, useState, useCallback } from "react";
import { Link, useLocation } from "wouter";
import { Star, ArrowRight } from "lucide-react";
import { TeamLogo } from "@/components/TeamLogo";
import { cn } from "@/lib/utils";
import { Match } from "@/types";
import { useMatches } from "@/context/MatchesContext";
import { useFavorites } from "@/context/FavoritesContext";
import { getLeaguePriority } from "@/lib/leaguePriority";

type Sport = 'soccer' | 'tennis' | 'basketball' | 'icehockey';

interface LiveNowWidgetProps {
  sport?: Sport;
  maxItems?: number;
}

const SPORT_CONFIG: Record<Sport, { title: string; liveHref: string; emptyText: string; emptyIcon: string | null; sportFilter: string }> = {
  soccer: { title: 'Live Сейчас', liveHref: '/live', emptyText: 'Нет Live матчей', emptyIcon: null, sportFilter: 'soccer' },
  tennis: { title: 'Live Сейчас', liveHref: '/tennis/live', emptyText: 'Нет Live матчей', emptyIcon: '🎾', sportFilter: 'tennis' },
  basketball: { title: 'Live Сейчас', liveHref: '/basketball/live', emptyText: 'Нет Live матчей', emptyIcon: '🏀', sportFilter: 'basketball' },
  icehockey: { title: 'Live Сейчас', liveHref: '/hockey/live', emptyText: 'Нет Live матчей', emptyIcon: '🏒', sportFilter: 'icehockey' },
};

function getScore(m: Match): string {
  const home = m.homeTeam?.score ?? m.homeScore ?? 0;
  const away = m.awayTeam?.score ?? m.awayScore ?? 0;
  return `${home} - ${away}`;
}

export function LiveNowWidget({ sport = 'soccer', maxItems = 5 }: LiveNowWidgetProps) {
  const { liveMatches } = useMatches();
  const { favoriteMatches } = useFavorites();
  const [, setLocation] = useLocation();
  const config = SPORT_CONFIG[sport];

  const [tick, setTick] = useState(0);
  const minuteOffsetsRef = useRef<Map<string, { base: number; time: number }>>(new Map());

  useEffect(() => {
    if (liveMatches.length === 0) return;
    const interval = setInterval(() => setTick(t => t + 1), 10000);
    return () => clearInterval(interval);
  }, [liveMatches.length]);

  useEffect(() => {
    liveMatches.forEach(m => {
      if (m.minute !== undefined) {
        const prev = minuteOffsetsRef.current.get(m.id);
        if (!prev || prev.base !== m.minute) {
          minuteOffsetsRef.current.set(m.id, { base: m.minute, time: Date.now() });
        }
      }
    });
  }, [liveMatches]);

  const getLiveMinute = useCallback((m: Match): number | undefined => {
    const offset = minuteOffsetsRef.current.get(m.id);
    if (!offset) return m.minute;
    const elapsed = Math.floor((Date.now() - offset.time) / 60000);
    const newMin = offset.base + elapsed;
    const max = offset.base <= 45 ? 45 : 90;
    return Math.min(newMin, max);
  }, [tick]);

  // Track seen match IDs for entrance animation
  const seenIdsRef = useRef<Set<string>>(new Set());
  const [newIds, setNewIds] = useState<Set<string>>(new Set());

  const matchesToShow = useMemo(() => {
    const sportMatches = liveMatches.filter(m => m.sport === config.sportFilter);
    const favLive = sportMatches.filter(m => favoriteMatches.includes(m.id));
    const nonFav = sportMatches.filter(m => !favoriteMatches.includes(m.id));

    const sortByLeaguePriority = (a: Match, b: Match) => {
      const pa = getLeaguePriority(a.league || '', a.country || '', a.leagueId);
      const pb = getLeaguePriority(b.league || '', b.country || '', b.leagueId);
      if (pa !== pb) return pa - pb;
      return a.id.localeCompare(b.id);
    };

    const sortedFav = [...favLive].sort(sortByLeaguePriority);
    const remaining = maxItems - sortedFav.length;
    const sortedNonFav = remaining > 0 ? [...nonFav].sort(sortByLeaguePriority).slice(0, remaining) : [];

    return [...sortedFav, ...sortedNonFav];
  }, [liveMatches, favoriteMatches, config.sportFilter, maxItems]);

  // Detect newly appearing matches for entrance animation
  useEffect(() => {
    const currentIds = new Set(matchesToShow.map(m => m.id));
    const fresh = new Set<string>();
    currentIds.forEach(id => {
      if (!seenIdsRef.current.has(id)) {
        fresh.add(id);
      }
    });
    if (fresh.size > 0) {
      setNewIds(fresh);
      // Clear animation class after transition completes
      const timer = setTimeout(() => {
        setNewIds(new Set());
      }, 500);
      // Update seen set
      seenIdsRef.current = currentIds;
      return () => clearTimeout(timer);
    }
    seenIdsRef.current = currentIds;
  }, [matchesToShow]);

  return (
    <div className="glass-card rounded-2xl p-5 border border-white/5">
      <div className="flex items-center justify-between mb-4">
        <h4 className="font-bold text-sm text-white flex items-center gap-2">
          <div className="w-2 h-2 rounded-full animate-pulse" style={{backgroundColor: '#e84545'}} />
          {config.title}
        </h4>
        <Link href={config.liveHref}>
          <ArrowRight className="w-4 h-4 text-gray-500 cursor-pointer hover:text-white transition-colors" />
        </Link>
      </div>

      <div className="space-y-2">
        {matchesToShow.length === 0 ? (
          <div className="text-center py-6 text-gray-500">
            {config.emptyIcon ? (
              <span className="text-2xl block mb-2">{config.emptyIcon}</span>
            ) : (
              <Star className="w-8 h-8 mx-auto mb-2 opacity-30" />
            )}
            <p className="text-xs">{config.emptyText}</p>
          </div>
        ) : (
          matchesToShow.map((m) => (
            <div
              key={m.id}
              className={cn(
                "flex items-center justify-between p-3 rounded-lg bg-white/[0.02] border border-white/5 hover:bg-white/[0.05] cursor-pointer transition-all duration-300 group",
                newIds.has(m.id) && "animate-in fade-in slide-in-from-top-2 duration-500"
              )}
              onClick={() => setLocation(`/match/${m.id}`)}
            >
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="flex items-center gap-1.5">
                  {config.emptyIcon === null ? (
                    <span className={`fi fi-${m.country?.toLowerCase() || 'eu'} fis`} style={{ width: '12px', height: '9px' }} />
                  ) : (
                    <span className="text-[10px]">{config.emptyIcon}</span>
                  )}
                  <span className="text-[10px] font-bold text-gray-500 tracking-wider uppercase truncate">
                    {m.league?.slice(0, 15)}
                  </span>
                  <span className="text-[10px] font-bold ml-auto shrink-0 tabular-nums" style={{ color: '#e84545' }}>{getLiveMinute(m) ? `${getLiveMinute(m)}'` : 'LIVE'}</span>
                </div>
                <div className="text-xs font-bold text-gray-200 space-y-0.5">
                  <div className="flex items-center gap-1.5 group-hover:text-white transition-colors truncate">
                    <TeamLogo teamName={m.homeTeam?.name || ''} logoUrl={m.homeTeamLogo || m.homeTeam?.logo} size="xs" />
                    <span className="truncate">{m.homeTeam?.name || ''}</span>
                  </div>
                  <div className="flex items-center gap-1.5 group-hover:text-white transition-colors truncate">
                    <TeamLogo teamName={m.awayTeam?.name || ''} logoUrl={m.awayTeamLogo || m.awayTeam?.logo} size="xs" />
                    <span className="truncate">{m.awayTeam?.name || ''}</span>
                  </div>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0 ml-2">
                <div className="text-xs font-black px-2 py-0.5 rounded tabular-nums border" style={{ color: '#e84545', backgroundColor: 'rgba(232,69,69,0.1)', borderColor: 'rgba(232,69,69,0.15)' }}>
                  {getScore(m)}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

    </div>
  );
}
