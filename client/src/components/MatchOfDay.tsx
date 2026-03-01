import { useMemo } from "react";
import { Link } from "wouter";
import { Star, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TeamLogo } from "@/components/TeamLogo";
import { Match } from "@/types";
import { useMatches } from "@/context/MatchesContext";
import { getLeaguePriority } from "@/lib/leaguePriority";
import { getMatchPopularityScore } from "@/lib/topClubs";
import { parseLeagueName } from "@/lib/countryNames";

interface MatchOfDayProps {
  sport?: 'soccer' | 'tennis' | 'basketball' | 'icehockey';
}

export function MatchOfDay({ sport = 'soccer' }: MatchOfDayProps) {
  const { liveMatches, scheduledMatches } = useMatches();

  const bestMatch = useMemo(() => {
    const sportLive = liveMatches.filter(m => m.sport === sport);
    const sportScheduled = scheduledMatches.filter(m => m.sport === sport);

    const candidates = [...sportLive, ...sportScheduled];
    if (candidates.length === 0) return null;

    const scored = candidates.map(m => {
      const leaguePri = getLeaguePriority(m.league || '', m.country || '', m.leagueId);
      const clubScore = getMatchPopularityScore(
        m.homeTeam?.name || '',
        m.awayTeam?.name || ''
      );
      const isLive = m.status === 'live' || m.status === 'LIVE';

      let totalScore = 0;
      totalScore += clubScore * 10;
      if (leaguePri <= 16) totalScore += 500;
      else if (leaguePri <= 28) totalScore += 400;
      else if (leaguePri <= 44) totalScore += 300;
      else if (leaguePri <= 61) totalScore += 200;
      else if (leaguePri <= 99) totalScore += 100;
      if (isLive) totalScore += 200;

      return { match: m, totalScore, isLive };
    });

    scored.sort((a, b) => b.totalScore - a.totalScore);

    return scored[0]?.match || null;
  }, [liveMatches, scheduledMatches, sport]);

  if (!bestMatch) {
    return null;
  }

  const isLive = bestMatch.status === 'live' || bestMatch.status === 'LIVE';
  const { tournament: leagueName } = parseLeagueName(bestMatch.league || '', bestMatch.country || '');
  const homeScore = bestMatch.homeTeam?.score ?? bestMatch.homeScore;
  const awayScore = bestMatch.awayTeam?.score ?? bestMatch.awayScore;
  const homeName = bestMatch.homeTeam?.name || '';
  const awayName = bestMatch.awayTeam?.name || '';
  const homeShort = homeName.length > 6 ? homeName.slice(0, 6) : homeName;
  const awayShort = awayName.length > 6 ? awayName.slice(0, 6) : awayName;

  const matchTime = (() => {
    if (isLive) {
      if (bestMatch.matchPhase === 'HT' || bestMatch.matchPhase === 'BET') return 'Перерыв';
      if (bestMatch.matchPhase === 'PEN') return 'ПЕН';
      if (bestMatch.addedTime && bestMatch.addedTime > 0) {
        if (bestMatch.matchPhase === '1H') return `45+${bestMatch.addedTime}'`;
        if (bestMatch.matchPhase === '2H') return `90+${bestMatch.addedTime}'`;
        if (bestMatch.matchPhase === 'ET1') return `105+${bestMatch.addedTime}'`;
        if (bestMatch.matchPhase === 'ET2') return `120+${bestMatch.addedTime}'`;
      }
      return bestMatch.minute ? `${bestMatch.minute}'` : 'LIVE';
    }
    if (bestMatch.date) {
      const d = new Date(bestMatch.date);
      return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
    }
    return bestMatch.time || '';
  })();

  return (
    <div className="glass-card rounded-2xl p-5 relative overflow-hidden group">
      <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
        <Star className="w-24 h-24 text-white rotate-12" />
      </div>

      <div className="flex items-center justify-between mb-4 relative z-10">
        <h4 className="font-black text-sm uppercase tracking-widest text-white flex items-center gap-2" data-testid="text-match-of-day-title">
          {isLive && <div className="w-1.5 h-1.5 rounded-full shadow-[0_0_10px_#e84545]" style={{ backgroundColor: '#e84545' }} />}
          {!isLive && <div className="w-1.5 h-1.5 rounded-full bg-accent shadow-[0_0_10px_#0ea5e9]" />}
          Матч дня
        </h4>
        <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold text-white border border-white/10 uppercase truncate max-w-[100px]">
          {leagueName}
        </span>
      </div>

      <Link href={`/match/${bestMatch.id}`}>
        <div className="flex flex-col items-center relative z-10 cursor-pointer">
          <div className="flex items-center justify-center w-full mb-4 gap-4">
            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-white/10 to-white/5 border border-white/10 flex items-center justify-center shadow-xl overflow-hidden">
                <TeamLogo teamName={homeName} logoUrl={bestMatch.homeTeamLogo} size="md" />
              </div>
              <span className="text-xs font-bold text-gray-300 uppercase truncate max-w-[70px]" data-testid="text-motd-home">{homeShort}</span>
            </div>

            <div className="flex flex-col items-center">
              {isLive ? (
                <>
                  <span className="text-2xl font-black text-white leading-none mb-1 tabular-nums">{homeScore ?? 0} - {awayScore ?? 0}</span>
                  <span className="text-xs font-bold px-2 py-0.5 rounded tabular-nums" style={{ color: '#e84545', backgroundColor: 'rgba(232,69,69,0.1)' }}>{matchTime}</span>
                </>
              ) : (
                <>
                  <span className="text-2xl font-black text-white leading-none mb-1">VS</span>
                  <span className="text-xs font-bold text-accent bg-accent/10 px-2 py-0.5 rounded">{matchTime}</span>
                </>
              )}
            </div>

            <div className="flex flex-col items-center gap-2">
              <div className="w-14 h-14 rounded-full bg-gradient-to-br from-white/10 to-white/5 border border-white/10 flex items-center justify-center shadow-xl overflow-hidden">
                <TeamLogo teamName={awayName} logoUrl={bestMatch.awayTeamLogo} size="md" />
              </div>
              <span className="text-xs font-bold text-gray-300 uppercase truncate max-w-[70px]" data-testid="text-motd-away">{awayShort}</span>
            </div>
          </div>

          <Button className="w-full bg-white/5 hover:bg-accent hover:text-white text-gray-300 border border-white/10 transition-all duration-300 group-hover:shadow-[0_0_20px_rgba(14,165,233,0.3)] font-bold" data-testid="button-motd-stats">
            Статистика и прогнозы
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </Link>
    </div>
  );
}
