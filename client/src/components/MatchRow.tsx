import React, { useState, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { Match } from "@/types";
import { Star, Tv } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLocation } from "wouter";
import { useFavorites } from "@/context/FavoritesContext";
import { useGoalSound } from "@/components/GoalSoundToggle";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { format, parseISO } from "date-fns";
import { TeamLogo } from "@/components/TeamLogo";

function isSetCompleteFn(homeGames: number | null, awayGames: number | null): boolean {
  if (homeGames === null || awayGames === null) return false;
  const max = Math.max(homeGames, awayGames);
  const min = Math.min(homeGames, awayGames);
  if (max >= 6 && max - min >= 2) return true;
  if (max === 7 && min === 6) return true;
  return false;
}

function formatSoccerTime(minute: number, matchPhase?: string, addedTime?: number): string {
  if (matchPhase === 'HT') return 'Перерыв';
  if (matchPhase === 'BET') return 'Перерыв';
  if (matchPhase === 'PEN') return 'ПЕН';
  if (matchPhase === 'FT') return 'Завершён';
  if (matchPhase === 'AET') return 'Завершён (д.в.)';

  const phaseEnd: Record<string, number> = { '1H': 45, '2H': 90, 'ET1': 105, 'ET2': 120 };
  const endMin = matchPhase ? phaseEnd[matchPhase] : undefined;

  if (endMin && minute >= endMin) {
    const extra = minute - endMin;
    return `${endMin}+${Math.max(extra, 1)}'`;
  }

  return `${minute}'`;
}

function useLiveTimer(serverTime: string | undefined, serverMinute: number | undefined, isLive: boolean, isHalfTime: boolean, matchPhase?: string, addedTime?: number): string {
  const parseServerSeconds = (time: string | undefined, minute: number | undefined): number => {
    if (time) {
      const parts = time.split(':');
      if (parts.length === 2) {
        const m = parseInt(parts[0], 10) || 0;
        const s = parseInt(parts[1], 10) || 0;
        return m * 60 + s;
      }
      const m = parseInt(time, 10);
      if (!isNaN(m)) return m * 60;
    }
    if (minute !== undefined) return minute * 60;
    return 0;
  };

  const baseSecondsRef = useRef(parseServerSeconds(serverTime, serverMinute));
  const syncTimeRef = useRef(Date.now());
  const [displayTime, setDisplayTime] = useState(() => {
    const totalSec = baseSecondsRef.current;
    const m = Math.floor(totalSec / 60);
    return formatSoccerTime(m, matchPhase, addedTime);
  });

  useEffect(() => {
    const newBase = parseServerSeconds(serverTime, serverMinute);
    if (newBase !== baseSecondsRef.current) {
      baseSecondsRef.current = newBase;
      syncTimeRef.current = Date.now();
    }
  }, [serverTime, serverMinute]);

  useEffect(() => {
    if (matchPhase === 'HT' || matchPhase === 'BET' || matchPhase === 'PEN' || matchPhase === 'FT' || matchPhase === 'AET') {
      setDisplayTime(formatSoccerTime(0, matchPhase, addedTime));
      return;
    }

    if (!isLive || isHalfTime) {
      if (isHalfTime) {
        setDisplayTime('Перерыв');
      } else if (serverMinute !== undefined) {
        setDisplayTime(formatSoccerTime(serverMinute, matchPhase, addedTime));
      }
      return;
    }

    const tick = () => {
      const elapsed = Math.floor((Date.now() - syncTimeRef.current) / 1000);
      const totalSec = baseSecondsRef.current + elapsed;
      const m = Math.floor(totalSec / 60);
      setDisplayTime(formatSoccerTime(m, matchPhase, addedTime));
    };

    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [isLive, isHalfTime, serverMinute, serverTime, matchPhase, addedTime]);

  return displayTime;
}

function GamePointCell({ value, matchId, side, otherValue }: { value: string; matchId: string; side: 'home' | 'away'; otherValue: string }) {
  const prevRef = useRef(value);
  const prevOtherRef = useRef(otherValue);
  const [flash, setFlash] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const myChanged = prevRef.current !== value;
    const otherChanged = prevOtherRef.current !== otherValue;
    prevRef.current = value;
    prevOtherRef.current = otherValue;
    if (myChanged && !otherChanged && value !== '0') {
      setFlash(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setFlash(false), 3000);
    }
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [value, otherValue]);

  return (
    <span
      data-testid={`game-point-${side}-${matchId}`}
      className={cn(
        "w-7 text-center text-[13px] tabular-nums font-bold text-red-500 rounded-sm transition-all duration-[1500ms]",
        flash && "bg-yellow-400/90 text-gray-900"
      )}
    >{value}</span>
  );
}

function SetScoreCell({ value, setIndex, matchId, side, isCurrentSet }: { value: number | string | null; setIndex: number; matchId: string; side: 'home' | 'away'; isCurrentSet: boolean }) {
  const displayVal = value === null ? '-' : String(value);
  const prevRef = useRef(displayVal);
  const [flash, setFlash] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isCurrentSet && prevRef.current !== displayVal && prevRef.current !== undefined && displayVal !== '0' && displayVal !== '-') {
      setFlash(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setFlash(false), 3000);
    }
    prevRef.current = displayVal;
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [displayVal, isCurrentSet]);

  return (
    <span
      data-testid={`set-score-${side}-${setIndex}-${matchId}`}
      className={cn(
        "w-6 text-center text-[13px] tabular-nums font-bold text-foreground rounded-sm transition-all duration-[1500ms]",
        flash && "bg-yellow-400/90 text-gray-900"
      )}
    >{displayVal}</span>
  );
}

interface MatchRowProps {
  match: Match;
  isLast?: boolean;
  hideOdds?: boolean;
  hideDate?: boolean;
  sport?: 'football' | 'tennis' | 'basketball' | 'hockey';
}

export const MatchRow = React.memo(function MatchRow({ match, isLast, hideOdds = false, hideDate = false, sport }: MatchRowProps) {
  const [, setLocation] = useLocation();

  const normalizedStatus = (match.status?.toUpperCase() || 'SCHEDULED') as 'LIVE' | 'FINISHED' | 'SCHEDULED';

  // Determine if this is a tennis match layout
  // Either explicitly passed via prop OR inferred from match.sport or presence of sets
  const isTennisLayout = sport === 'tennis' || match.sport === 'tennis' || (!!match.homeTeam.sets && !!match.awayTeam.sets);

  const { isFavoriteMatch, toggleFavoriteMatch } = useFavorites();
  const { goalMatchIds } = useGoalSound();
  const isFavorite = isFavoriteMatch(match.id);
  const hasGoal = !isTennisLayout && goalMatchIds.has(match.id);

  // Compute status display based on match status and time
  const statusDisplay = (() => {
    const matchDate = match.date ? parseISO(match.date) : null;
    const now = new Date();

    const shouldBeLive = normalizedStatus === 'SCHEDULED' && matchDate && now > matchDate;

    if (normalizedStatus === 'LIVE' || shouldBeLive) {
      return { text: 'Live', color: 'text-red-500', isLive: true };
    }

    if (normalizedStatus === 'FINISHED') {
      const finText = match.matchPhase === 'PEN' ? 'ПЕН' : match.matchPhase === 'AET' ? 'ДВ' : 'Итог';
      return { text: finText, color: match.matchPhase === 'PEN' ? 'text-yellow-500' : 'text-muted-foreground', isLive: false };
    }

    if (matchDate) {
      const timeStr = format(matchDate, 'HH:mm');
      return { text: timeStr, color: 'text-muted-foreground', isLive: false };
    }

    return null;
  })();

  const effectivelyLive = !!statusDisplay?.isLive;
  const isHalfTime = match.time === 'HT' || match.matchPhase === 'HT' || match.matchPhase === 'BET';
  const isPenaltyShootout = match.matchPhase === 'PEN';

  // Tennis set-won flash animation
  const homeTotal = Number(match.homeTeam.score) || 0;
  const awayTotal = Number(match.awayTeam.score) || 0;
  const totalSets = homeTotal + awayTotal;
  const prevTotalRef = useRef(totalSets);
  const [rowFlash, setRowFlash] = useState(false);
  const rowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isTennisLayout && effectivelyLive && totalSets > prevTotalRef.current) {
      setRowFlash(true);
      if (rowTimerRef.current) clearTimeout(rowTimerRef.current);
      rowTimerRef.current = setTimeout(() => setRowFlash(false), 4000);
    }
    prevTotalRef.current = totalSets;
    return () => { if (rowTimerRef.current) clearTimeout(rowTimerRef.current); };
  }, [totalSets, isTennisLayout, effectivelyLive]);

  const shortDate = (() => {
    if (hideDate || !match.date) return '';
    const d = parseISO(match.date);
    return format(d, 'dd.MM.');
  })();

  const displayTime = match.time || (() => {
    if (!match.date) return '';
    try {
      return format(parseISO(match.date), 'HH:mm');
    } catch { return ''; }
  })();

  const liveTimer = useLiveTimer(match.time, match.minute, effectivelyLive, isHalfTime, match.matchPhase, match.addedTime);

  const formatName = (name: string) => {
    return name.replace(/\s*\([A-Z]{3}\)$/, '');
  };

  const isFinished = normalizedStatus === 'FINISHED';
  const homeScore = match.homeTeam.score ?? 0;
  const awayScore = match.awayTeam.score ?? 0;
  const homeWon = isFinished && (isPenaltyShootout && match.penaltyScore
    ? match.penaltyScore.home > match.penaltyScore.away
    : homeScore > awayScore);
  const awayWon = isFinished && (isPenaltyShootout && match.penaltyScore
    ? match.penaltyScore.away > match.penaltyScore.home
    : awayScore > homeScore);

  const homeRedCards = match.liveData?.redCards?.home || (match.stats?.redCards ? parseInt(match.stats.redCards[0]) || 0 : 0);
  const awayRedCards = match.liveData?.redCards?.away || (match.stats?.redCards ? parseInt(match.stats.redCards[1]) || 0 : 0);

  return (
    <>
      {/* MOBILE VIEW */}
      <div
        className={cn(
          "grid md:hidden grid-cols-[24px_1fr_auto_44px] items-center py-2.5 px-3 border-b border-white/5 active:bg-white/5 transition-all duration-[1500ms] cursor-pointer gap-2",
          isLast && "border-b-0",
          hasGoal && "animate-goal-flash bg-green-500/15 border-green-500/30",
          rowFlash && "bg-yellow-400/15"
        )}
        onClick={() => setLocation(`/match/${match.id}`)}
      >
        {/* Star Button (Mobile) */}
        <button
            type="button"
            className="w-6 h-6 flex items-center justify-center text-muted-foreground hover:text-yellow-400 transition-colors shrink-0"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleFavoriteMatch(match.id);
            }}
        >
            <Star
              className={cn(
                "h-4 w-4 transition-all",
                isFavorite ? "fill-yellow-400 text-yellow-400" : "hover:fill-yellow-400"
              )}
            />
        </button>

        {/* Teams Column - fills available space, truncates */}
        <div className="flex flex-col gap-2 min-w-0 overflow-hidden">
            {/* Home Team */}
            {isTennisLayout ? (() => {
              const isMobileDoubles = match.homeTeam.name.includes('/');
              const mHomePlayers = isMobileDoubles ? match.homeTeam.name.split('/').map(n => n.trim()) : [match.homeTeam.name];
              const mHomeTextClass = cn(
                "text-xs truncate",
                effectivelyLive ? "text-white font-bold" : homeWon ? "text-white font-bold" : awayWon ? "text-gray-500 font-medium" : "text-gray-300 font-bold"
              );
              const renderMobileFlag = (cc: string | undefined) => cc ? (
                <img src={`https://flagcdn.com/16x12/${cc}.png`} alt={cc} className="w-4 h-3 object-cover shrink-0 rounded-[1px]" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              ) : <span className="w-4 h-3 shrink-0" />;
              return (
                <div className="flex items-center gap-1.5 min-w-0">
                  {isMobileDoubles ? (
                    <>
                      <div className="flex items-center gap-1 shrink-0">
                        {mHomePlayers.map((_, idx) => (
                          <React.Fragment key={`mhf-${idx}`}>
                            {renderMobileFlag(match.homePlayersCc?.[idx] || (idx === 0 ? match.homeTeam.cc : undefined))}
                          </React.Fragment>
                        ))}
                      </div>
                      <span className={mHomeTextClass}>{mHomePlayers.map(p => formatName(p)).join(' / ')}</span>
                    </>
                  ) : (
                    <>
                      {renderMobileFlag(match.homePlayersCc?.[0] || match.homeTeam.cc)}
                      <span className={mHomeTextClass}>{formatName(mHomePlayers[0])}</span>
                    </>
                  )}
                </div>
              );
            })() : (
              <div className="flex items-center gap-2 min-w-0">
                <TeamLogo teamName={match.homeTeam.name} logoUrl={match.homeTeamLogo || match.homeTeam.logo} size="xs" />
                <span className={cn(
                  "text-xs truncate",
                  effectivelyLive ? "text-white font-bold" : homeWon ? "text-white font-bold" : awayWon ? "text-gray-500 font-medium" : "text-gray-300 font-bold"
                )}>
                  {formatName(match.homeTeam.name)}
                </span>
                {homeRedCards > 0 && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    {Array.from({ length: homeRedCards }).map((_, i) => (
                      <div key={i} className="w-[7px] h-[10px] bg-red-600 rounded-[1px]" />
                    ))}
                  </div>
                )}
              </div>
            )}
            {/* Away Team */}
            {isTennisLayout ? (() => {
              const isMobileDoubles = match.awayTeam.name.includes('/');
              const mAwayPlayers = isMobileDoubles ? match.awayTeam.name.split('/').map(n => n.trim()) : [match.awayTeam.name];
              const mAwayTextClass = cn(
                "text-xs truncate",
                effectivelyLive ? "text-white font-bold" : awayWon ? "text-white font-bold" : homeWon ? "text-gray-500 font-medium" : "text-gray-300 font-bold"
              );
              const renderMobileFlag = (cc: string | undefined) => cc ? (
                <img src={`https://flagcdn.com/16x12/${cc}.png`} alt={cc} className="w-4 h-3 object-cover shrink-0 rounded-[1px]" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
              ) : <span className="w-4 h-3 shrink-0" />;
              return (
                <div className="flex items-center gap-1.5 min-w-0">
                  {isMobileDoubles ? (
                    <>
                      <div className="flex items-center gap-1 shrink-0">
                        {mAwayPlayers.map((_, idx) => (
                          <React.Fragment key={`maf-${idx}`}>
                            {renderMobileFlag(match.awayPlayersCc?.[idx] || (idx === 0 ? match.awayTeam.cc : undefined))}
                          </React.Fragment>
                        ))}
                      </div>
                      <span className={mAwayTextClass}>{mAwayPlayers.map(p => formatName(p)).join(' / ')}</span>
                    </>
                  ) : (
                    <>
                      {renderMobileFlag(match.awayPlayersCc?.[0] || match.awayTeam.cc)}
                      <span className={mAwayTextClass}>{formatName(mAwayPlayers[0])}</span>
                    </>
                  )}
                </div>
              );
            })() : (
              <div className="flex items-center gap-2 min-w-0">
                <TeamLogo teamName={match.awayTeam.name} logoUrl={match.awayTeamLogo || match.awayTeam.logo} size="xs" />
                <span className={cn(
                  "text-xs truncate",
                  effectivelyLive ? "text-white font-bold" : awayWon ? "text-white font-bold" : homeWon ? "text-gray-500 font-medium" : "text-gray-300 font-bold"
                )}>
                  {formatName(match.awayTeam.name)}
                </span>
                {awayRedCards > 0 && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    {Array.from({ length: awayRedCards }).map((_, i) => (
                      <div key={i} className="w-[7px] h-[10px] bg-red-600 rounded-[1px]" />
                    ))}
                  </div>
                )}
              </div>
            )}
        </div>

        {/* Odds (Mobile) - Fixed width, always same position */}
        {match.odds && !hideOdds ? (
          <div className="flex items-center gap-0.5 shrink-0">
            <div className="flex flex-col items-center justify-center bg-secondary/50 border border-white/5 rounded w-[28px] py-0.5">
              <span className="text-[6px] text-muted-foreground">1</span>
              <span className="text-[8px] font-bold text-accent">{match.odds.p1?.toFixed(2) ?? '-'}</span>
            </div>
            <div className="flex flex-col items-center justify-center bg-secondary/50 border border-white/5 rounded w-[28px] py-0.5">
              <span className="text-[6px] text-muted-foreground">X</span>
              <span className="text-[8px] font-bold text-accent">{(match.odds.x ?? 0) > 0 ? match.odds.x!.toFixed(2) : '-'}</span>
            </div>
            <div className="flex flex-col items-center justify-center bg-secondary/50 border border-white/5 rounded w-[28px] py-0.5">
              <span className="text-[6px] text-muted-foreground">2</span>
              <span className="text-[8px] font-bold text-accent">{match.odds.p2?.toFixed(2) ?? '-'}</span>
            </div>
          </div>
        ) : (
          <div className="w-0"></div>
        )}

        {/* Score & Time - Fixed width column */}
        <div className="flex items-center justify-center w-[60px] shrink-0">
            {normalizedStatus === 'SCHEDULED' && !statusDisplay?.isLive ? (
                <div className="flex flex-col items-center justify-center gap-0.5">
                  {shortDate && <span className="text-[8px] text-muted-foreground leading-none">{shortDate}</span>}
                  <span className="text-xs font-bold text-white">{displayTime}</span>
                </div>
            ) : effectivelyLive ? (
                <div className="flex flex-col gap-0.5 items-center w-full relative">
                    {hasGoal && (
                      <div className="absolute inset-0 flex items-center justify-center z-20">
                        <span className="text-[11px] font-black text-green-400 animate-pulse tracking-wider">ГОЛ!</span>
                      </div>
                    )}
                    <span className={cn("text-[9px] font-bold tabular-nums leading-none", hasGoal && "opacity-0")} style={{color: '#e84545'}}>{liveTimer}</span>
                    <div className={cn("flex flex-col gap-1 items-center w-full", hasGoal && "opacity-0")}>
                      <span className="text-[11px] font-black w-full text-center tabular-nums" style={{color: '#e84545'}}>{homeScore}</span>
                      <span className="text-[11px] font-black w-full text-center tabular-nums" style={{color: '#e84545'}}>{awayScore}</span>
                    </div>
                    {isPenaltyShootout && match.penaltyScore && (
                      <span className={cn("text-[8px] font-bold tabular-nums leading-none text-yellow-500", hasGoal && "opacity-0")}>
                        пен {match.penaltyScore.home}:{match.penaltyScore.away}
                      </span>
                    )}
                </div>
            ) : normalizedStatus === 'FINISHED' ? (
                <div className="flex flex-col gap-2 items-center w-full">
                    <span className="text-xs font-bold w-full text-center text-white">{homeScore}</span>
                    <span className="text-xs font-bold w-full text-center text-white">{awayScore}</span>
                    {isPenaltyShootout && match.penaltyScore && (
                      <span className="text-[8px] font-bold tabular-nums leading-none text-yellow-500">
                        пен {match.penaltyScore.home}:{match.penaltyScore.away}
                      </span>
                    )}
                </div>
            ) : (
                <div className="flex flex-col gap-2 items-center w-full">
                    <span className="text-xs font-bold w-full text-center text-white">{homeScore}</span>
                    <span className="text-xs font-bold w-full text-center text-white">{awayScore}</span>
                </div>
            )}
        </div>
      </div>

      {/* DESKTOP VIEW */}
      <div
        className={cn(
          "hidden md:flex group relative items-center py-1.5 px-4 hover:bg-white/[0.02] transition-all duration-[1500ms] cursor-pointer border-b border-white/5 min-h-[46px]",
          isLast && "border-b-0",
          hasGoal && "animate-goal-flash bg-green-500/15 border-green-500/30",
          rowFlash && "bg-yellow-400/15"
        )}
        data-testid={`match-row-${match.id}`}
        onClick={() => setLocation(`/match/${match.id}`)}
      >
        {/* Hover Glow Effect */}
        <div className="absolute inset-0 bg-gradient-to-r from-primary/0 via-primary/5 to-primary/0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />

        {/* Left Side: Star & Time */}
        <div className="flex items-center gap-1 z-20 shrink-0 relative">
            <button
              type="button"
              className="w-8 h-8 flex items-center justify-center text-muted-foreground hover:text-yellow-400 transition-colors cursor-pointer rounded-full hover:bg-white/10 focus:outline-none"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                toggleFavoriteMatch(match.id);
              }}
            >
              <Star
                className={cn(
                  "h-4 w-4 transition-all",
                  isFavorite ? "fill-yellow-400 text-yellow-400" : "hover:fill-yellow-400"
                )}
              />
            </button>

            <div className={cn(
              "flex flex-col items-center justify-center text-[10px] font-medium tabular-nums gap-0.5",
              isTennisLayout ? "w-16" : "w-14"
            )}>
              {effectivelyLive ? (
                isTennisLayout ? (
                  (() => {
                    const sets = match.sets || [];
                    const currentSet = sets[sets.length - 1];
                    const completedHomeSets = sets.filter(s => isSetCompleteFn(s.homeGames, s.awayGames) && (s.homeGames ?? 0) > (s.awayGames ?? 0)).length;
                    const completedAwaySets = sets.filter(s => isSetCompleteFn(s.homeGames, s.awayGames) && (s.awayGames ?? 0) > (s.homeGames ?? 0)).length;
                    const isDoublesMatch = match.homeTeam.name.includes('/');
                    const is11ThirdSet = completedHomeSets === 1 && completedAwaySets === 1 && sets.length === 3 && currentSet && !isSetCompleteFn(currentSet.homeGames, currentSet.awayGames);
                    const isChampionTiebreak = is11ThirdSet && (isDoublesMatch || (currentSet && ((currentSet.homeGames ?? 0) >= 8 || (currentSet.awayGames ?? 0) >= 8)));
                    const isSetTiebreak = currentSet && (
                      (currentSet.homeGames === 6 && currentSet.awayGames === 6) ||
                      (currentSet.homeTiebreak !== undefined || currentSet.awayTiebreak !== undefined)
                    );
                    return (
                      <div className="flex flex-col items-center leading-none gap-0.5">
                        {isChampionTiebreak ? (
                          <span className="text-[10px] font-bold text-yellow-500 leading-none">Тай-брейк</span>
                        ) : (
                          <>
                            <span className="text-[10px] font-bold text-red-500 leading-none">
                              Сет {sets.length || match.homeTeam.sets?.length || '1'}
                            </span>
                            {isSetTiebreak && (
                              <span className="text-[8px] font-medium text-yellow-500 leading-none">Тай-брейк</span>
                            )}
                          </>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  <div className="flex flex-col items-center justify-center gap-0.5">
                     <span className="font-bold tabular-nums text-[11px]" style={{color: '#e84545'}}>{liveTimer}</span>
                     {isPenaltyShootout && match.penaltyScore && (
                       <span className="text-[8px] font-bold tabular-nums text-yellow-500 leading-none">
                         пен {match.penaltyScore.home}:{match.penaltyScore.away}
                       </span>
                     )}
                  </div>
                )
              ) : normalizedStatus === 'FINISHED' ? (
                <div className="flex flex-col items-center leading-none gap-0.5">
                   {shortDate && <span className="text-[9px] text-muted-foreground leading-none">{shortDate}</span>}
                   <span className="text-[10px] text-muted-foreground leading-none">{isPenaltyShootout ? 'Пен' : match.matchPhase === 'AET' ? 'ДВ' : 'Итог'}</span>
                   {isPenaltyShootout && match.penaltyScore && (
                     <span className="text-[8px] font-bold tabular-nums text-yellow-500 leading-none">
                       {match.penaltyScore.home}:{match.penaltyScore.away}
                     </span>
                   )}
                </div>
              ) : (
                <div className="flex flex-col items-center leading-none gap-0.5">
                   {shortDate && <span className="text-[9px] text-muted-foreground leading-none">{shortDate}</span>}
                   <span className="text-foreground font-bold text-xs">{displayTime}</span>
                </div>
              )}
            </div>
        </div>

        {/* CONTENT SECTION: Different layouts for Tennis vs Football */}
        {isTennisLayout ? (
          (() => {
            const isDoubles = match.homeTeam.name.includes('/');
            const homePlayers = isDoubles ? match.homeTeam.name.split('/').map(n => n.trim()) : [match.homeTeam.name];
            const awayPlayers = isDoubles ? match.awayTeam.name.split('/').map(n => n.trim()) : [match.awayTeam.name];
            const matchSets = match.sets;
            const homeTextClass = cn(
              "text-[13px] transition-colors truncate",
              effectivelyLive ? "text-foreground font-medium" : homeWon ? "text-foreground font-semibold" : awayWon ? "text-muted-foreground" : "text-foreground font-medium group-hover:text-white"
            );
            const awayTextClass = cn(
              "text-[13px] transition-colors truncate",
              effectivelyLive ? "text-foreground font-medium" : awayWon ? "text-foreground font-semibold" : homeWon ? "text-muted-foreground" : "text-foreground font-medium group-hover:text-white"
            );

            const renderFlag = (cc: string | undefined) => (
              cc ? (
                <img
                  src={`https://flagcdn.com/16x12/${cc}.png`}
                  alt={cc}
                  className="w-4 h-3 object-cover shrink-0 rounded-[1px]"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              ) : (
                <span className="w-4 h-3 shrink-0" />
              )
            );

            const renderSetScores = (side: 'home' | 'away') => {
              if (!matchSets || matchSets.length === 0) {
                // Fallback: use homeTeam.sets / awayTeam.sets from old format
                const fallbackSets = side === 'home' ? match.homeTeam.sets : match.awayTeam.sets;
                if (!fallbackSets || fallbackSets.length === 0) return null;
                return (
                  <div className="flex">
                    {fallbackSets.map((s, i) => (
                      <span key={`${side}-fb-${i}`} className="w-6 text-center text-[13px] tabular-nums font-bold text-foreground">{s}</span>
                    ))}
                  </div>
                );
              }
              return (
                <div className="flex">
                  {matchSets.map((s, i) => {
                    const games = side === 'home' ? s.homeGames : s.awayGames;
                    const isCurrent = i === matchSets.length - 1 && effectivelyLive;
                    return (
                      <SetScoreCell key={`${side}-${i}`} value={games} setIndex={i} matchId={match.id} side={side} isCurrentSet={isCurrent} />
                    );
                  })}
                </div>
              );
            };

            const serveArrow = (
              <svg className="shrink-0 ml-1" width="10" height="10" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg">
                <circle cx="10" cy="10" r="9" fill="#c8e639" stroke="#a0b830" strokeWidth="1.2"/>
                <path d="M3.5 4C6 7, 6 13, 3.5 16" stroke="white" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
                <path d="M16.5 4C14 7, 14 13, 16.5 16" stroke="white" strokeWidth="1.5" strokeLinecap="round" fill="none"/>
              </svg>
            );

            const renderTeamInline = (players: string[], playersCc: string[] | undefined, teamCc: string | undefined, textClass: string, side: 'home' | 'away') => {
              if (isDoubles) {
                return (
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-1 shrink-0">
                      {players.map((_, idx) => (
                        <React.Fragment key={`${side}-flag-${idx}`}>
                          {renderFlag(playersCc?.[idx] || (idx === 0 ? teamCc : undefined))}
                        </React.Fragment>
                      ))}
                    </div>
                    <span className={cn(textClass, "truncate")} data-testid={`tennis-${side}-${match.id}`}>
                      {players.map(p => formatName(p)).join(' / ')}
                    </span>
                    {effectivelyLive && (match.serving ? match.serving === side : ((side === 'home' && homeScore >= awayScore) || (side === 'away' && awayScore > homeScore))) && serveArrow}
                  </div>
                );
              }
              return (
                <div className="flex items-center gap-1.5 min-w-0 flex-1">
                  {renderFlag(playersCc?.[0] || teamCc)}
                  <span className={textClass} data-testid={`tennis-${side}-${match.id}-0`}>
                    {formatName(players[0])}
                  </span>
                  {effectivelyLive && (match.serving ? match.serving === side : ((side === 'home' && homeScore >= awayScore) || (side === 'away' && awayScore > homeScore))) && serveArrow}
                </div>
              );
            };

            return (
              <div className="flex-1 flex items-center z-10 pl-2">
                <div className="flex-1 flex flex-col gap-0.5 min-w-0">
                  <div className="flex items-center">
                    {renderTeamInline(homePlayers, match.homePlayersCc, match.homeTeam.cc, homeTextClass, 'home')}
                  </div>
                  <div className="flex items-center">
                    {renderTeamInline(awayPlayers, match.awayPlayersCc, match.awayTeam.cc, awayTextClass, 'away')}
                  </div>
                </div>
                <div className="shrink-0 flex items-center ml-2" style={{ width: '190px' }}>
                  <div className="flex flex-col gap-0.5 flex-1">
                    <div className="flex items-center">
                      <span className={cn(
                        "w-6 text-center text-[13px] tabular-nums font-bold",
                        effectivelyLive ? "text-red-500" : isFinished ? "text-green-500" : "text-foreground"
                      )}>{isFinished || effectivelyLive ? homeScore : (match.homeTeam.score ?? '')}</span>
                      {renderSetScores('home')}
                    </div>
                    <div className="flex items-center">
                      <span className={cn(
                        "w-6 text-center text-[13px] tabular-nums font-bold",
                        effectivelyLive ? "text-red-500" : isFinished ? "text-green-500" : "text-foreground"
                      )}>{isFinished || effectivelyLive ? awayScore : (match.awayTeam.score ?? '')}</span>
                      {renderSetScores('away')}
                    </div>
                  </div>
                  {effectivelyLive && (
                    <div className="shrink-0 flex flex-col gap-0.5 ml-1.5 items-center w-10">
                      {match.gamePoints ? (() => {
                        const parts = match.gamePoints.split(':');
                        const homePoints = parts[0] || '0';
                        const awayPoints = parts[1] || '0';
                        return (
                          <>
                            <GamePointCell value={homePoints} matchId={match.id} side="home" otherValue={awayPoints} />
                            <GamePointCell value={awayPoints} matchId={match.id} side="away" otherValue={homePoints} />
                          </>
                        );
                      })() : (
                        <>
                          <span className="h-[18px]" />
                          <span className="h-[18px]" />
                        </>
                      )}
                    </div>
                  )}
                </div>
                {/* Tennis Odds - keep full odds display, NOT BET button */}
                {match.odds && !hideOdds && (
                  <div className="shrink-0 flex items-center gap-1.5 ml-2">
                    <div className={cn(
                      "flex flex-col items-center justify-center border rounded px-2 py-1 w-[42px] transition-colors group/odd",
                      normalizedStatus === 'FINISHED'
                        ? "bg-secondary/30 border-white/5 cursor-default opacity-60"
                        : "bg-secondary/50 hover:bg-secondary border-white/5 cursor-pointer"
                    )}>
                      <span className="text-[8px] text-muted-foreground mb-0.5 group-hover/odd:text-white">1</span>
                      <span className={cn(
                        "text-[11px] font-bold",
                        normalizedStatus === 'FINISHED'
                          ? "text-muted-foreground line-through decoration-red-500/70"
                          : "text-accent"
                      )}>{match.odds.p1?.toFixed(2) ?? '-'}</span>
                    </div>
                    {(match.odds.x ?? 0) > 0 && (
                      <div className={cn(
                        "flex flex-col items-center justify-center border rounded px-2 py-1 w-[42px] transition-colors group/odd",
                        normalizedStatus === 'FINISHED'
                          ? "bg-secondary/30 border-white/5 cursor-default opacity-60"
                          : "bg-secondary/50 hover:bg-secondary border-white/5 cursor-pointer"
                      )}>
                        <span className="text-[8px] text-muted-foreground mb-0.5 group-hover/odd:text-white">X</span>
                        <span className={cn(
                          "text-[11px] font-bold",
                          normalizedStatus === 'FINISHED'
                            ? "text-muted-foreground line-through decoration-red-500/70"
                            : "text-accent"
                        )}>{match.odds.x?.toFixed(2)}</span>
                      </div>
                    )}
                    <div className={cn(
                      "flex flex-col items-center justify-center border rounded px-2 py-1 w-[42px] transition-colors group/odd",
                      normalizedStatus === 'FINISHED'
                        ? "bg-secondary/30 border-white/5 cursor-default opacity-60"
                        : "bg-secondary/50 hover:bg-secondary border-white/5 cursor-pointer"
                    )}>
                      <span className="text-[8px] text-muted-foreground mb-0.5 group-hover/odd:text-white">2</span>
                      <span className={cn(
                        "text-[11px] font-bold",
                        normalizedStatus === 'FINISHED'
                          ? "text-muted-foreground line-through decoration-red-500/70"
                          : "text-accent"
                      )}>{match.odds.p2?.toFixed(2) ?? '-'}</span>
                    </div>
                  </div>
                )}
              </div>
            );
          })()
        ) : (
          /* FOOTBALL/OTHER LAYOUT: FLEX (Restored to previous state) */
          <>
            <div className="flex-1 grid grid-cols-[1fr_auto_1fr] gap-2 items-center z-10 pl-2">
              {/* Home Team */}
              <div className="flex items-center justify-end gap-2 min-w-0">
                {homeRedCards > 0 && (
                  <div className="flex items-center gap-0.5 shrink-0" data-testid={`red-card-home-${match.id}`}>
                    {Array.from({ length: homeRedCards }).map((_, i) => (
                      <div key={i} className="w-[8px] h-[11px] bg-red-600 rounded-[1px] shadow-[0_0_4px_rgba(220,38,38,0.5)]" />
                    ))}
                  </div>
                )}
                <span className={cn(
                  "text-xs transition-colors truncate text-right",
                  effectivelyLive ? "text-white font-bold" : homeWon ? "text-white font-bold" : awayWon ? "text-gray-500 font-medium" : "text-gray-300 font-bold group-hover:text-white"
                )}>
                  {formatName(match.homeTeam.name)}
                </span>
                <TeamLogo teamName={match.homeTeam.name} logoUrl={match.homeTeamLogo || match.homeTeam.logo} size="sm" />
              </div>

              {/* Score Board */}
              <div className="flex flex-col items-center justify-center min-w-[78px] max-w-[78px] text-center shrink-0">
                <div className={cn(
                  "w-full h-[24px] rounded-md flex items-center justify-center transition-all duration-300 border font-bold tabular-nums leading-none relative overflow-hidden text-xs",
                  effectivelyLive
                    ? "bg-secondary border-white/10"
                    : "bg-secondary border-white/5 group-hover:border-white/10"
                )}>
                  {normalizedStatus === 'SCHEDULED' ? (
                    <>
                      <span className="absolute inset-0 flex items-center justify-center text-muted-foreground pb-[1px]">:</span>
                      <div className="flex items-center justify-between w-full h-full relative z-10 text-muted-foreground text-[10px]">
                          <span className="flex-1 text-right pr-3">-</span>
                          <span className="flex-1 text-left pl-3">-</span>
                      </div>
                    </>
                  ) : (
                    <>
                      {hasGoal ? (
                        <span className="absolute inset-0 flex items-center justify-center z-20">
                          <span className="text-[11px] font-black text-green-400 animate-pulse tracking-wider">ГОЛ!</span>
                        </span>
                      ) : (
                        <span className={cn("absolute inset-0 flex items-center justify-center pb-[1px]", effectivelyLive ? "text-red-500/40" : "text-white/50")}>-</span>
                      )}
                      <div className={cn("flex items-center justify-between w-full h-full relative z-10", hasGoal && "opacity-0")}>
                        <span className={cn("flex-1 text-right pr-3 font-black", homeWon ? "text-white" : "text-foreground")} style={effectivelyLive ? {color: '#e84545'} : undefined}>{homeScore}</span>
                        <span className={cn("flex-1 text-left pl-3 font-black", awayWon ? "text-white" : "text-foreground")} style={effectivelyLive ? {color: '#e84545'} : undefined}>{awayScore}</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Away Team */}
              <div className="flex items-center justify-start gap-2 min-w-0">
                <TeamLogo teamName={match.awayTeam.name} logoUrl={match.awayTeamLogo || match.awayTeam.logo} size="sm" />
                <span className={cn(
                  "text-xs transition-colors truncate text-left",
                  effectivelyLive ? "text-white font-bold" : awayWon ? "text-white font-bold" : homeWon ? "text-gray-500 font-medium" : "text-gray-300 font-bold group-hover:text-white"
                )}>
                  {formatName(match.awayTeam.name)}
                </span>
                {awayRedCards > 0 && (
                  <div className="flex items-center gap-0.5 shrink-0" data-testid={`red-card-away-${match.id}`}>
                    {Array.from({ length: awayRedCards }).map((_, i) => (
                      <div key={i} className="w-[8px] h-[11px] bg-red-600 rounded-[1px] shadow-[0_0_4px_rgba(220,38,38,0.5)]" />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Side: Odds (ml-auto) */}
            <div className="ml-auto z-20 shrink-0 flex items-center justify-end gap-2">
              {match.odds && !hideOdds && (
                  <div className="flex items-center gap-1 md:gap-1.5 ml-auto pl-2 md:pl-4 z-10">
                    <div className={cn(
                      "flex flex-col items-center justify-center border rounded px-1 md:px-2 py-0.5 md:py-1 w-[32px] md:w-[42px] transition-colors group/odd",
                      normalizedStatus === 'FINISHED'
                        ? "bg-secondary/30 border-white/5 cursor-default opacity-60"
                        : "bg-secondary/50 hover:bg-secondary border-white/5 cursor-pointer"
                    )}>
                      <span className="text-[7px] md:text-[8px] text-muted-foreground mb-0.5 group-hover/odd:text-white">1</span>
                      <span className={cn(
                        "text-[9px] md:text-[11px] font-bold",
                        normalizedStatus === 'FINISHED'
                          ? "text-muted-foreground line-through decoration-red-500/70"
                          : "text-accent"
                      )}>{match.odds.p1?.toFixed(2) ?? '-'}</span>
                    </div>
                    {(match.odds.x ?? 0) > 0 && (
                      <div className={cn(
                        "flex flex-col items-center justify-center border rounded px-1 md:px-2 py-0.5 md:py-1 w-[32px] md:w-[42px] transition-colors group/odd",
                        normalizedStatus === 'FINISHED'
                          ? "bg-secondary/30 border-white/5 cursor-default opacity-60"
                          : "bg-secondary/50 hover:bg-secondary border-white/5 cursor-pointer"
                      )}>
                        <span className="text-[7px] md:text-[8px] text-muted-foreground mb-0.5 group-hover/odd:text-white">X</span>
                        <span className={cn(
                          "text-[9px] md:text-[11px] font-bold",
                          normalizedStatus === 'FINISHED'
                            ? "text-muted-foreground line-through decoration-red-500/70"
                            : "text-accent"
                        )}>{match.odds.x?.toFixed(2)}</span>
                      </div>
                    )}
                    <div className={cn(
                      "flex flex-col items-center justify-center border rounded px-1 md:px-2 py-0.5 md:py-1 w-[32px] md:w-[42px] transition-colors group/odd",
                      normalizedStatus === 'FINISHED'
                        ? "bg-secondary/30 border-white/5 cursor-default opacity-60"
                        : "bg-secondary/50 hover:bg-secondary border-white/5 cursor-pointer"
                    )}>
                      <span className="text-[7px] md:text-[8px] text-muted-foreground mb-0.5 group-hover/odd:text-white">2</span>
                      <span className={cn(
                        "text-[9px] md:text-[11px] font-bold",
                        normalizedStatus === 'FINISHED'
                          ? "text-muted-foreground line-through decoration-red-500/70"
                          : "text-accent"
                      )}>{match.odds.p2?.toFixed(2) ?? '-'}</span>
                    </div>
                  </div>
                )}
            </div>
          </>
        )}

         {/* Actions Section (Shared) */}
         <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity ml-2 w-8 justify-end">
           <TooltipProvider>
             <Tooltip>
               <TooltipTrigger asChild>
                 <Button
                   variant="ghost"
                   size="icon"
                   className="h-7 w-7 rounded-full bg-secondary hover:bg-accent hover:text-white transition-colors"
                   onClick={(e) => e.stopPropagation()}
                 >
                   <Tv className="w-3.5 h-3.5" />
                 </Button>
               </TooltipTrigger>
               <TooltipContent className="bg-slate-900 border-white/10 text-white text-xs p-2">
                 <div className="font-bold mb-1 text-accent">Где смотреть:</div>
                 <ul className="space-y-0.5 text-gray-300">
                   <li>📺 Матч ТВ</li>
                   <li>📺 Setanta Sports</li>
                   <li>🌐 Okko Спорт</li>
                 </ul>
               </TooltipContent>
             </Tooltip>
           </TooltipProvider>
         </div>
      </div>
    </>
  );
});
