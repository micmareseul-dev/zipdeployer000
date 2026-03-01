import { Fragment, useMemo, useState, useEffect, useRef, useCallback } from "react";
import { Link } from "wouter";
import { cn } from "@/lib/utils";
import { ChevronRight, ChevronLeft } from "lucide-react";
import type { Match } from "@/types";

interface BracketTeamData {
  teamId?: string;
  teamName: string;
  teamLogo?: string;
  position: number;
  points: number;
  promotion?: { name?: string; shortName?: string };
}

interface QpTie {
  team1: BracketTeamData;
  team2: BracketTeamData;
  leg1?: Match;
  leg2?: Match;
  winnerId?: string;
  aggregate?: [number, number];
}

interface KnockoutSlot {
  team1?: BracketTeamData;
  team2?: BracketTeamData;
  seedPair?: [BracketTeamData, BracketTeamData];
  qpLabel?: boolean;
  leg1?: Match;
  leg2?: Match;
  winnerId?: string;
  aggregate?: [number, number];
  singleLeg?: boolean;
}

interface GroupStandingsRow {
  groupName: string;
  rows: BracketTeamData[];
}

interface PlayoffBracketProps {
  standings: BracketTeamData[];
  matches?: Match[];
  highlightTeamId?: string;
  leagueId?: string;
  hasGroupStage?: boolean;
  groupStandings?: GroupStandingsRow[];
  regionalMode?: boolean;
}

function getTeamId(m: Match, side: 'home' | 'away'): string {
  return side === 'home'
    ? (m.homeTeamId || m.homeTeam?.id || '')
    : (m.awayTeamId || m.awayTeam?.id || '');
}

function findTieMatches(matches: Match[], id1?: string, id2?: string, afterDate?: Date): Match[] {
  if (!id1 || !id2 || !matches.length) return [];
  const filtered = matches
    .filter(m => {
      const hid = getTeamId(m, 'home');
      const aid = getTeamId(m, 'away');
      if (!((hid === id1 && aid === id2) || (hid === id2 && aid === id1))) return false;
      const matchDate = m.date ? new Date(m.date) : null;
      const isAfterCutoff = afterDate && matchDate && matchDate >= afterDate;
      if (!isAfterCutoff) {
        const round = Number((m as any).round);
        if (!isNaN(round) && round >= 1 && round <= 8) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const da = a.date ? new Date(a.date).getTime() : 0;
      const db = b.date ? new Date(b.date).getTime() : 0;
      return da - db;
    });
  return filtered.length > 2 ? filtered.slice(-2) : filtered;
}

function findKnockoutMatchesForTeam(matches: Match[], teamId: string, excludeOpponentId: string, afterDate?: Date): Match[] {
  return matches.filter(m => {
    const hid = getTeamId(m, 'home');
    const aid = getTeamId(m, 'away');
    if (hid !== teamId && aid !== teamId) return false;
    const otherId = hid === teamId ? aid : hid;
    if (otherId === excludeOpponentId) return false;
    const matchDate = m.date ? new Date(m.date) : null;
    const isAfterCutoff = afterDate && matchDate && matchDate >= afterDate;
    if (!isAfterCutoff) {
      const round = Number((m as any).round);
      if (!isNaN(round) && round >= 1 && round <= 8) return false;
    }
    if (afterDate && matchDate && matchDate < afterDate) return false;
    return true;
  }).sort((a, b) => {
    const da = a.date ? new Date(a.date).getTime() : 0;
    const db = b.date ? new Date(b.date).getTime() : 0;
    return da - db;
  });
}

function getR16MatchesForTeam(matches: Match[], teamId: string, qpOpponentId: string, afterDate?: Date): Match[] {
  const all = findKnockoutMatchesForTeam(matches, teamId, qpOpponentId, afterDate);
  if (all.length === 0) return [];
  const first = all[0];
  const opponentId = getTeamId(first, 'home') === teamId
    ? getTeamId(first, 'away')
    : getTeamId(first, 'home');
  return all.filter(m => {
    const hid = getTeamId(m, 'home');
    const aid = getTeamId(m, 'away');
    return hid === opponentId || aid === opponentId;
  }).slice(0, 2);
}

function buildTeamDataFromMatch(m: Match, teamId: string): BracketTeamData {
  const isHome = getTeamId(m, 'home') === teamId;
  const team = isHome ? m.homeTeam : m.awayTeam;
  return {
    teamId,
    teamName: team?.name || 'Unknown',
    teamLogo: team?.logo,
    position: 0,
    points: 0,
  };
}

function calcAggregate(leg1: Match, leg2: Match, team1Id: string, team2Id: string): { winner?: string; agg: [number, number] } {
  let t1 = 0, t2 = 0;
  for (const leg of [leg1, leg2]) {
    const hid = getTeamId(leg, 'home');
    const hs = leg.homeScore ?? leg.homeTeam?.score ?? 0;
    const as_ = leg.awayScore ?? leg.awayTeam?.score ?? 0;
    if (hid === team1Id) { t1 += hs; t2 += as_; }
    else { t2 += hs; t1 += as_; }
  }
  let winner: string | undefined;
  const penLeg = leg2?.penaltyScore ? leg2 : (leg1?.penaltyScore ? leg1 : undefined);
  if (penLeg?.penaltyScore) {
    const hid = getTeamId(penLeg, 'home');
    const pH = penLeg.penaltyScore.home;
    const pA = penLeg.penaltyScore.away;
    if (pH > pA) winner = hid === team1Id ? team1Id : team2Id;
    else if (pA > pH) winner = hid === team1Id ? team2Id : team1Id;
  } else if (t1 > t2) winner = team1Id;
  else if (t2 > t1) winner = team2Id;
  return { winner, agg: [t1, t2] };
}


function deriveRoundDates(matches: Match[]): string {
  if (!matches.length) return '';
  const dates = matches
    .map(m => m.date ? new Date(m.date) : null)
    .filter((d): d is Date => d !== null && !isNaN(d.getTime()))
    .sort((a, b) => a.getTime() - b.getTime());
  if (!dates.length) return '';
  const months = ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];

  const leg1Dates = new Set<string>();
  const leg2Dates = new Set<string>();
  const half = Math.ceil(dates.length / 2);
  dates.forEach((d, i) => {
    const key = `${d.getDate()}`;
    if (i < half) leg1Dates.add(key);
    else leg2Dates.add(key);
  });

  const allDays = Array.from(new Set(dates.map(d => d.getDate()))).sort((a, b) => a - b);
  const allMonths = Array.from(new Set(dates.map(d => d.getMonth())));

  if (allDays.length <= 1) return `${allDays[0]} ${months[allMonths[0]]}`;

  if (allMonths.length === 1) {
    const leg1 = Array.from(leg1Dates).sort().join('/');
    const leg2 = Array.from(leg2Dates).sort().join('/');
    if (leg1 && leg2 && leg1 !== leg2) return `${leg1} и ${leg2} ${months[allMonths[0]]}`;
    return `${allDays.join('/')} ${months[allMonths[0]]}`;
  }

  const firstMonth = dates[0].getMonth();
  const lastMonth = dates[dates.length - 1].getMonth();
  const firstDays = Array.from(new Set(dates.filter(d => d.getMonth() === firstMonth).map(d => d.getDate()))).sort((a, b) => a - b);
  const lastDays = Array.from(new Set(dates.filter(d => d.getMonth() === lastMonth).map(d => d.getDate()))).sort((a, b) => a - b);
  return `${firstDays.join('/')} ${months[firstMonth]} и ${lastDays.join('/')} ${months[lastMonth]}`;
}

const SKIP_PREFIXES = new Set(['ФК', 'СК', 'ФШ', 'ФШМ', 'АФК', 'ПФК', 'МФК', 'ГФК', 'FC', 'SK', 'SC', 'AC', 'AS', 'US', 'SS', 'NK', 'FK', 'IF', 'BK', 'IK', 'KF', 'CF']);

function shortName(name: string): string {
  if (name.length <= 3) return name.toUpperCase();
  const words = name.split(/\s+/).filter(Boolean);
  const meaningful = words.length > 1 && SKIP_PREFIXES.has(words[0].toUpperCase())
    ? words.slice(1)
    : words;
  const base = meaningful.join(' ');
  if (base.length <= 3) return base.toUpperCase();
  if (meaningful.length >= 3) return meaningful.map(w => w[0]).join('').toUpperCase().slice(0, 3);
  return base.slice(0, 3).toUpperCase();
}

function TeamLogo({ teamId, logo, className }: { teamId?: string; logo?: string; className?: string }) {
  const isUrl = logo && (logo.startsWith('http') || logo.startsWith('/'));
  const src = isUrl ? logo : (teamId ? `https://bookiesapi.com/api/team_img/soccer/${teamId}.png` : (logo ? `https://bookiesapi.com/api/team_img/soccer/${logo}.png` : ''));
  if (!src) return null;
  return (
    <img src={src} alt="" className={cn("w-4 h-4 object-contain shrink-0", className)}
      onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
  );
}

function TeamLink({ teamId, leagueId, children }: { teamId?: string; leagueId?: string; children: React.ReactNode }) {
  if (!teamId) return <>{children}</>;
  return <Link href={`/team/${teamId}${leagueId ? `?leagueId=${leagueId}` : ''}`}>{children}</Link>;
}

function formatLegDates(leg1?: Match, leg2?: Match): string {
  const months = ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
  const fmt = (dateStr?: string) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    return `${d.getDate()} ${months[d.getMonth()]}`;
  };
  const d1 = fmt(leg1?.date);
  const d2 = fmt(leg2?.date);
  if (d1 && d2) return `${d1} и ${d2}`;
  if (d1) return d1;
  if (d2) return d2;
  return '';
}


function formatMatchDate(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const matchDay = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = (matchDay.getTime() - today.getTime()) / 86400000;
  const time = d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (diff === 0) return `Сегодня, ${time}`;
  if (diff === 1) return `Завтра, ${time}`;
  if (diff === -1) return `Вчера`;
  const months = ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
  return `${d.getDate()} ${months[d.getMonth()]}, ${time}`;
}

function formatLegDate(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const months = ['янв.', 'февр.', 'мар.', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.'];
  return `${d.getDate()} ${months[d.getMonth()]}`;
}

function getLegScore(leg: Match, teamId?: string): number | undefined {
  if (!teamId) return undefined;
  const hid = getTeamId(leg, 'home');
  if (hid === teamId) return leg.homeScore ?? leg.homeTeam?.score;
  return leg.awayScore ?? leg.awayTeam?.score;
}

type PathGroup = 'silver' | 'blue' | 'orange';

function highlightBg(group: PathGroup) {
  if (group === 'orange') return "bg-orange-500/15";
  return "bg-blue-500/15";
}

function highlightText(group: PathGroup) {
  if (group === 'orange') return "text-orange-300 font-semibold";
  return "text-blue-300 font-semibold";
}

function cardBorderClass(isHighlight: boolean, group: PathGroup) {
  if (isHighlight) {
    if (group === 'silver') return "border-[rgba(200,210,230,0.6)] shadow-[0_0_8px_rgba(200,210,230,0.2)]";
    if (group === 'orange') return "border-[rgba(249,150,50,0.7)] shadow-[0_0_8px_rgba(249,115,22,0.25)]";
    return "border-blue-400/50 shadow-[0_0_8px_rgba(59,130,246,0.2)]";
  }
  if (group === 'silver') return "border-[rgba(160,170,190,0.35)]";
  if (group === 'orange') return "border-[rgba(249,150,50,0.5)]";
  return "border-[rgba(96,165,250,0.25)]";
}

function getTeamLegScore(leg: Match | undefined, teamId?: string): number | string {
  if (!leg || !teamId) return '';
  const finished = leg.status?.toUpperCase() === 'FINISHED';
  const live = leg.status?.toUpperCase() === 'LIVE';
  if (!finished && !live) return '';
  const hid = getTeamId(leg, 'home');
  if (hid === teamId) return leg.homeScore ?? leg.homeTeam?.score ?? 0;
  return leg.awayScore ?? leg.awayTeam?.score ?? 0;
}

function MatchCard({ team1, team2, leg1, leg2, winnerId, aggregate, isHighlight, highlightTeamId, leagueId, pathGroup, showSeedPair, seedPair, qpLabel, singleLeg }: {
  team1?: BracketTeamData; team2?: BracketTeamData; leg1?: Match; leg2?: Match; winnerId?: string;
  aggregate?: [number, number];
  isHighlight: boolean; highlightTeamId?: string; leagueId?: string; pathGroup: PathGroup;
  showSeedPair?: boolean; seedPair?: [BracketTeamData, BracketTeamData]; qpLabel?: boolean; singleLeg?: boolean;
}) {
  const hasLegs = !!leg1 || !!leg2;
  const isLive = (leg1?.status?.toUpperCase() === 'LIVE') || (leg2?.status?.toUpperCase() === 'LIVE');
  const currentLeg = leg2 || leg1;
  const bothFinished = leg1?.status?.toUpperCase() === 'FINISHED' && leg2?.status?.toUpperCase() === 'FINISHED';
  const tieFinished = winnerId !== undefined || bothFinished;
  const leg1Finished = leg1?.status?.toUpperCase() === 'FINISHED';

  const renderTeamRow = (team: BracketTeamData | undefined, idx: number) => {
    const isWinner = team && winnerId === team.teamId;
    const isLoser = team && winnerId && winnerId !== team.teamId;
    const isTeamHighlight = team && highlightTeamId === team.teamId;
    const l1Score = team ? getTeamLegScore(leg1, team.teamId) : '';
    const l2Score = team ? getTeamLegScore(leg2, team.teamId) : '';

    if (!team) {
      if (qpLabel && idx === 0) {
        return (
          <div className="flex items-center px-3 py-2 min-h-[32px]">
            <span className="text-[11px] text-white/50 italic">Победитель стыков</span>
          </div>
        );
      }
      if (showSeedPair && seedPair && idx === 1) {
        return (
          <div className="flex items-center gap-1 px-2.5 py-2 min-h-[32px] overflow-hidden">
            <span className="text-[10px] text-white/70 w-3 text-right shrink-0">{seedPair[0].position}</span>
            <TeamLogo teamId={seedPair[0].teamId} logo={seedPair[0].teamLogo} className="w-3.5 h-3.5" />
            <span className="text-[10px] text-white/70 shrink-0">{shortName(seedPair[0].teamName)}</span>
            <span className="text-[8px] text-white/40 shrink-0 mx-0.5">или</span>
            <span className="text-[10px] text-white/70 shrink-0">{seedPair[1].position}</span>
            <TeamLogo teamId={seedPair[1].teamId} logo={seedPair[1].teamLogo} className="w-3.5 h-3.5" />
            <span className="text-[10px] text-white/70 shrink-0">{shortName(seedPair[1].teamName)}</span>
          </div>
        );
      }
      return (
        <div className="flex items-center px-3 py-2 min-h-[32px]">
          <span className="text-[11px] text-white/40 italic">Ожидается</span>
        </div>
      );
    }

    return (
      <TeamLink teamId={team.teamId} leagueId={leagueId}>
        <div className={cn(
          "flex items-center gap-2 px-3 py-2 min-h-[32px]",
          isTeamHighlight && highlightBg(pathGroup),
          isWinner && !isTeamHighlight && "bg-green-500/[0.07]",
          team.teamId && "hover:bg-white/[0.06] cursor-pointer transition-colors"
        )}>
          <TeamLogo teamId={team.teamId} logo={team.teamLogo} className="w-4 h-4" />
          <span className={cn(
            "truncate text-[12px] flex-1",
            isTeamHighlight ? highlightText(pathGroup) :
            isLoser ? "text-white/40" :
            isWinner ? "text-white font-semibold" : "text-white"
          )}>{team.teamName}</span>
          {hasLegs && (
            singleLeg ? (
              <span className={cn(
                "text-[12px] tabular-nums w-4 text-center font-medium",
                isWinner ? "text-white" : isLoser ? "text-white/40" : "text-white/80"
              )}>{l1Score}</span>
            ) : (
              <>
                <span className={cn(
                  "text-[12px] tabular-nums w-4 text-center font-medium",
                  isWinner ? "text-white" : isLoser ? "text-white/40" : "text-white/80"
                )}>{l1Score}</span>
                <span className={cn(
                  "text-[12px] tabular-nums w-4 text-center font-medium",
                  isWinner ? "text-white" : isLoser ? "text-white/40" : "text-white/80"
                )}>{l2Score}</span>
              </>
            )
          )}
        </div>
      </TeamLink>
    );
  };

  const renderHeader = () => {
    if (!hasLegs && !team1 && !team2) return null;
    if (!hasLegs) return null;

    if (isLive) {
      return (
        <div className="px-3 py-1 border-b border-white/5">
          <span className="text-[9px] text-red-400 font-semibold">
            LIVE {currentLeg?.minute ? currentLeg.minute + "'" : ''}
          </span>
        </div>
      );
    }

    if (singleLeg && leg1Finished) {
      return (
        <div className="px-3 py-1 border-b border-white/5">
          <span className="text-[9px] text-white/50">{formatMatchDate(leg1!.date)}</span>
        </div>
      );
    }

    if (tieFinished && aggregate) {
      const penLeg = leg2?.penaltyScore ? leg2 : (leg1?.penaltyScore ? leg1 : undefined);
      let penT1: number | undefined, penT2: number | undefined;
      if (penLeg?.penaltyScore) {
        const hid = getTeamId(penLeg, 'home');
        if (hid === team1?.teamId) {
          penT1 = penLeg.penaltyScore.home;
          penT2 = penLeg.penaltyScore.away;
        } else {
          penT1 = penLeg.penaltyScore.away;
          penT2 = penLeg.penaltyScore.home;
        }
      }
      return (
        <div className="px-3 py-1 border-b border-white/5">
          <div className="flex items-center gap-1.5">
            <span className="text-[9px] text-white/70">Общий счёт: {aggregate[0]}–{aggregate[1]}</span>
            {penT1 !== undefined && penT2 !== undefined && (
              <span className="text-[9px] text-amber-400/80 font-medium">(пен. {penT1}:{penT2})</span>
            )}
          </div>
        </div>
      );
    }

    if (currentLeg?.date) {
      return (
        <div className="px-3 py-1 border-b border-white/5">
          <span className="text-[9px] text-white/50">{formatMatchDate(currentLeg.date)}</span>
        </div>
      );
    }

    return null;
  };

  const renderLegFooter = () => {
    if (!hasLegs || !team1 || !team2) return null;

    const renderLegRow = (leg: Match, label: string) => {
      const s1 = getLegScore(leg, team1?.teamId);
      const s2 = getLegScore(leg, team2?.teamId);
      const finished = leg.status?.toUpperCase() === 'FINISHED';
      const live = leg.status?.toUpperCase() === 'LIVE';
      const hasPen = finished && leg.penaltyScore;
      return (
        <div className="flex items-center justify-between text-[9px] text-white/50 px-3 py-0.5">
          <span>{label ? `${label}: ` : ''}{formatLegDate(leg.date)}</span>
          <span className="flex items-center gap-1">
            {finished && s1 !== undefined && s2 !== undefined && (
              <span className="text-white/70 font-medium tabular-nums">{s1}:{s2}</span>
            )}
            {hasPen && (() => {
              const hid = getTeamId(leg, 'home');
              const pT1 = hid === team1?.teamId ? leg.penaltyScore!.home : leg.penaltyScore!.away;
              const pT2 = hid === team1?.teamId ? leg.penaltyScore!.away : leg.penaltyScore!.home;
              return <span className="text-amber-400/70 font-medium tabular-nums">(пен. {pT1}:{pT2})</span>;
            })()}
            {live && (
              <span className="text-red-400 font-semibold">LIVE {leg.minute ? leg.minute + "'" : ''}</span>
            )}
          </span>
        </div>
      );
    };

    return (
      <div className="border-t border-white/5">
        {leg1 && leg2 ? (
          <>
            {renderLegRow(leg1, '1-й')}
            {renderLegRow(leg2, '2-й')}
          </>
        ) : leg1 ? (
          <>
            {renderLegRow(leg1, singleLeg ? '' : '1-й')}
            {!singleLeg && leg1Finished && (
              <div className="flex items-center justify-between text-[9px] text-white/50 px-3 py-0.5">
                <span>2-й: дата уточн.</span>
                <span className="italic">предстоит</span>
              </div>
            )}
          </>
        ) : null}
      </div>
    );
  };

  return (
    <div className={cn(
      "rounded-lg border overflow-hidden h-full flex flex-col",
      isLive && "ring-1 ring-red-500/30",
      cardBorderClass(isHighlight, pathGroup)
    )} data-testid={team1?.teamId ? `match-card-${team1.teamId}` : undefined}>
      {renderHeader()}
      {renderTeamRow(team1, 0)}
      <div className="h-px bg-white/[0.06]" />
      {renderTeamRow(team2, 1)}
      <div className="flex-1" />
      {renderLegFooter()}
    </div>
  );
}

function computeAggregate(leg1?: Match, leg2?: Match, team1Id?: string, team2Id?: string): [number, number] | undefined {
  if (!leg1 || !team1Id || !team2Id) return undefined;
  const { agg } = calcAggregate(leg1, leg2 || leg1, team1Id, team2Id);
  if (leg2) return agg;
  if (leg1.status?.toUpperCase() === 'FINISHED') return agg;
  return undefined;
}

function QpTieCard({ tie, isHighlight, highlightTeamId, leagueId, pathGroup }: {
  tie: QpTie; isHighlight: boolean; highlightTeamId?: string; leagueId?: string; pathGroup: PathGroup;
}) {
  const agg = computeAggregate(tie.leg1, tie.leg2, tie.team1?.teamId, tie.team2?.teamId);
  return (
    <MatchCard
      team1={tie.team1} team2={tie.team2} leg1={tie.leg1} leg2={tie.leg2} winnerId={tie.winnerId}
      aggregate={agg}
      isHighlight={isHighlight} highlightTeamId={highlightTeamId} leagueId={leagueId} pathGroup={pathGroup}
    />
  );
}

function R16SlotCard({ slot, isHighlight, highlightTeamId, leagueId, pathGroup }: {
  slot: KnockoutSlot; isHighlight: boolean; highlightTeamId?: string; leagueId?: string; pathGroup: PathGroup;
}) {
  const agg = computeAggregate(slot.leg1, slot.leg2, slot.team1?.teamId, slot.team2?.teamId);
  return (
    <MatchCard
      team1={slot.team1} team2={slot.team2} leg1={slot.leg1} leg2={slot.leg2} winnerId={slot.winnerId}
      aggregate={agg}
      isHighlight={isHighlight} highlightTeamId={highlightTeamId} leagueId={leagueId} pathGroup={pathGroup}
      showSeedPair={!slot.team2} seedPair={slot.seedPair} qpLabel={slot.qpLabel}
    />
  );
}

function GenericSlotCard({ slot, isHighlight, highlightTeamId, leagueId, pathGroup }: {
  slot: KnockoutSlot; isHighlight: boolean; highlightTeamId?: string; leagueId?: string; pathGroup: PathGroup;
}) {
  const agg = slot.singleLeg ? undefined : computeAggregate(slot.leg1, slot.leg2, slot.team1?.teamId, slot.team2?.teamId);
  return (
    <MatchCard
      team1={slot.team1} team2={slot.team2} leg1={slot.leg1} leg2={slot.leg2} winnerId={slot.winnerId}
      aggregate={agg}
      isHighlight={isHighlight} highlightTeamId={highlightTeamId} leagueId={leagueId} pathGroup={pathGroup}
      singleLeg={slot.singleLeg}
    />
  );
}

function BracketConnector({ fromCount, toCount, pathFromIdx, altColor }: {
  fromCount: number; toCount: number; pathFromIdx: number; altColor?: 'blue' | 'orange';
}) {
  const viewH = 1000;
  const halfFrom = Math.ceil(fromCount / 2);
  const silverColor = "rgba(180,190,210,0.45)";
  const secondColor = altColor === 'orange' ? "rgba(249,150,50,0.55)" : "rgba(96,165,250,0.45)";

  type Seg = { x1: number; y1: number; x2: number; y2: number; highlight: boolean; group: 'silver' | 'second' };
  const segs: Seg[] = [];

  const slotY = (idx: number, total: number) => total > 0 ? viewH * (2 * idx + 1) / (2 * total) : 0;
  const getGroup = (fromIdx: number): 'silver' | 'second' => fromIdx < halfFrom ? 'silver' : 'second';

  if (fromCount === toCount) {
    for (let i = 0; i < fromCount; i++) {
      const y = slotY(i, fromCount);
      segs.push({ x1: 0, y1: y, x2: 100, y2: y, highlight: pathFromIdx === i, group: getGroup(i) });
    }
  } else {
    const ratio = fromCount / toCount;
    for (let j = 0; j < toCount; j++) {
      const topIdx = j * ratio;
      const botIdx = j * ratio + ratio - 1;
      const yTop = slotY(topIdx, fromCount);
      const yBot = slotY(botIdx, fromCount);
      const yMid = slotY(j, toCount);
      const isPairOnPath = pathFromIdx >= topIdx && pathFromIdx <= botIdx;
      const topGrp = getGroup(topIdx);
      const botGrp = getGroup(botIdx);
      segs.push({ x1: 0, y1: yTop, x2: 40, y2: yTop, highlight: isPairOnPath && pathFromIdx === topIdx, group: topGrp });
      segs.push({ x1: 0, y1: yBot, x2: 40, y2: yBot, highlight: isPairOnPath && pathFromIdx === botIdx, group: botGrp });
      if (topGrp !== botGrp) {
        const splitY = (yTop + yBot) / 2;
        segs.push({ x1: 40, y1: yTop, x2: 40, y2: splitY, highlight: isPairOnPath, group: topGrp });
        segs.push({ x1: 40, y1: splitY, x2: 40, y2: yBot, highlight: isPairOnPath, group: botGrp });
      } else {
        segs.push({ x1: 40, y1: yTop, x2: 40, y2: yBot, highlight: isPairOnPath, group: topGrp });
      }
      segs.push({ x1: 40, y1: yMid, x2: 100, y2: yMid, highlight: isPairOnPath, group: topGrp });
    }
  }

  return (
    <div className="flex flex-col shrink-0" style={{ width: 16 }}>
      <div style={{ minHeight: 36 }} />
      <div className="flex-1 relative">
        <svg className="absolute inset-0 w-full h-full" viewBox={`0 0 100 ${viewH}`} preserveAspectRatio="none">
          {segs.map((s, i) => (
            <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2}
              stroke={s.group === 'silver' ? silverColor : secondColor} strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
      </div>
    </div>
  );
}

const UCL_PATH_NAMES = ['СЕРЕБРЯНЫЙ ПУТЬ', 'СИНИЙ ПУТЬ'] as const;
const UEL_PATH_NAMES = ['СЕРЕБРЯНЫЙ ПУТЬ', 'ОРАНЖЕВЫЙ ПУТЬ'] as const;
const UEL_LEAGUE_ID = '1067';
const UECL_LEAGUE_ID = '34541';
const RUSSIAN_CUP_ID = '1268';

function findMatchesBetweenTeams(allMatches: Match[], id1: string, id2: string, excludeMatchIds?: Set<string>, afterDate?: string): Match[] {
  return allMatches
    .filter(m => {
      if (excludeMatchIds && m.id && excludeMatchIds.has(m.id)) return false;
      if (afterDate && m.date && m.date < afterDate) return false;
      const hid = getTeamId(m, 'home');
      const aid = getTeamId(m, 'away');
      return (hid === id1 && aid === id2) || (hid === id2 && aid === id1);
    })
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
}

function buildRussianCupQF(
  groupStandings: GroupStandingsRow[],
  allMatches: Match[],
  teamById: Map<string, BracketTeamData>,
): KnockoutSlot[] {
  if (groupStandings.length < 2) return Array.from({ length: 4 }, () => ({} as KnockoutSlot));

  const groups = groupStandings.slice().sort((a, b) => a.groupName.localeCompare(b.groupName));
  const getTeam = (groupIdx: number, pos: number): BracketTeamData | undefined => {
    const group = groups[groupIdx];
    if (!group) return undefined;
    const row = group.rows.find(r => r.position === pos);
    if (!row) return undefined;
    return teamById.get(row.teamId || '') || row;
  };

  const pairings: [BracketTeamData | undefined, BracketTeamData | undefined][] = [];
  const numGroups = groups.length;
  if (numGroups === 4) {
    pairings.push([getTeam(2, 1), getTeam(3, 2)]);
    pairings.push([getTeam(0, 1), getTeam(1, 2)]);
    pairings.push([getTeam(3, 1), getTeam(2, 2)]);
    pairings.push([getTeam(1, 1), getTeam(0, 2)]);
  } else if (numGroups === 2) {
    pairings.push([getTeam(0, 1), getTeam(1, 2)]);
    pairings.push([getTeam(1, 1), getTeam(0, 2)]);
  } else {
    for (let i = 0; i < numGroups && pairings.length < 4; i++) {
      const j = (i + 1) % numGroups;
      pairings.push([getTeam(i, 1), getTeam(j, 2)]);
    }
  }

  while (pairings.length < 4) pairings.push([undefined, undefined]);

  return pairings.map(([t1, t2]) => {
    if (!t1?.teamId || !t2?.teamId) return { team1: t1, team2: t2 } as KnockoutSlot;

    const matches = findMatchesBetweenTeams(allMatches, t1.teamId, t2.teamId);
    if (matches.length === 0) return { team1: t1, team2: t2 } as KnockoutSlot;

    const leg1 = matches[matches.length >= 2 ? matches.length - 2 : 0];
    const leg2 = matches.length >= 2 ? matches[matches.length - 1] : undefined;

    let winnerId: string | undefined;
    let aggregate: [number, number] | undefined;

    if (leg1 && leg2 && leg2.status?.toUpperCase() === 'FINISHED') {
      const result = calcAggregate(leg1, leg2, t1.teamId, t2.teamId);
      winnerId = result.winner;
      aggregate = result.agg;
    } else if (leg1 && leg1.status?.toUpperCase() === 'FINISHED' && !leg2) {
      const hid = getTeamId(leg1, 'home');
      const hs = leg1.homeScore ?? 0;
      const as_ = leg1.awayScore ?? 0;
      aggregate = hid === t1.teamId ? [hs, as_] : [as_, hs];
    }

    return { team1: t1, team2: t2, leg1, leg2, winnerId, aggregate } as KnockoutSlot;
  });
}

function inferWinnerFromNextRound(slot: KnockoutSlot, allMatches: Match[]): string | undefined {
  if (slot.winnerId) return slot.winnerId;
  const t1 = slot.team1?.teamId;
  const t2 = slot.team2?.teamId;
  if (!t1 || !t2) return undefined;
  const latestLeg = slot.leg2 || slot.leg1;
  const latestDate = latestLeg?.date || '';
  const candidateIds = new Set([t1, t2]);
  const otherTeamIds = new Set<string>();
  for (const m of allMatches) {
    if (m.status?.toUpperCase() !== 'FINISHED') continue;
    if (m.date && m.date > latestDate) {
      const hid = getTeamId(m, 'home');
      const aid = getTeamId(m, 'away');
      if (candidateIds.has(hid) && !candidateIds.has(aid)) otherTeamIds.add(hid);
      if (candidateIds.has(aid) && !candidateIds.has(hid)) otherTeamIds.add(aid);
    }
  }
  if (otherTeamIds.size === 1) return otherTeamIds.values().next().value;
  if (otherTeamIds.has(t1) && !otherTeamIds.has(t2)) return t1;
  if (otherTeamIds.has(t2) && !otherTeamIds.has(t1)) return t2;
  return undefined;
}

function getEarliestDate(slots: KnockoutSlot[]): string | undefined {
  let earliest: string | undefined;
  for (const s of slots) {
    for (const leg of [s.leg1, s.leg2]) {
      if (leg?.date && (!earliest || leg.date < earliest)) earliest = leg.date;
    }
  }
  return earliest;
}

function buildLaterRoundsFromPrev(prevSlots: KnockoutSlot[], count: number, allMatches: Match[], usedMatchIds?: Set<string>): KnockoutSlot[] {
  const prevEarliestDate = getEarliestDate(prevSlots);

  const resolvedPrev = prevSlots.map(slot => {
    if (slot?.winnerId || !slot?.team1?.teamId || !slot?.team2?.teamId) return slot;
    const inferred = inferWinnerFromNextRound(slot, allMatches);
    if (inferred) return { ...slot, winnerId: inferred };
    return slot;
  });

  const slots: KnockoutSlot[] = [];
  for (let i = 0; i < count; i++) {
    const p1 = resolvedPrev[i * 2];
    const p2 = resolvedPrev[i * 2 + 1];
    const w1 = p1?.winnerId ? (p1.winnerId === p1.team1?.teamId ? p1.team1 : p1.team2) : undefined;
    const w2 = p2?.winnerId ? (p2.winnerId === p2.team1?.teamId ? p2.team1 : p2.team2) : undefined;
    if (w1?.teamId && w2?.teamId) {
      const tieMatches = findMatchesBetweenTeams(allMatches, w1.teamId, w2.teamId, usedMatchIds, prevEarliestDate);
      if (tieMatches.length > 0) {
        const leg1 = tieMatches[tieMatches.length >= 2 ? tieMatches.length - 2 : 0];
        const leg2 = tieMatches.length >= 2 ? tieMatches[tieMatches.length - 1] : undefined;
        let winnerId: string | undefined;
        let aggregate: [number, number] | undefined;
        if (leg1 && leg2 && leg2.status?.toUpperCase() === 'FINISHED') {
          const result = calcAggregate(leg1, leg2, w1.teamId, w2.teamId);
          winnerId = result.winner;
          aggregate = result.agg;
        } else if (leg1 && leg1.status?.toUpperCase() === 'FINISHED' && !leg2) {
          const hid = getTeamId(leg1, 'home');
          const hs = leg1.homeScore ?? 0;
          const as_ = leg1.awayScore ?? 0;
          aggregate = hid === w1.teamId ? [hs, as_] : [as_, hs];
        }
        slots.push({ team1: w1, team2: w2, leg1, leg2, winnerId, aggregate });
        continue;
      }
    }
    slots.push({ team1: w1, team2: w2 });
  }
  return slots;
}

function buildRegionalPathQF(allMatches: Match[], teamById: Map<string, BracketTeamData>): KnockoutSlot[] {
  const regionalMatches = allMatches
    .filter(m => String(m.round) === '3' && m.date && m.date >= '2026-01-01')
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

  const tieMap = new Map<string, Match[]>();
  for (const m of regionalMatches) {
    const hid = getTeamId(m, 'home');
    const aid = getTeamId(m, 'away');
    if (!hid || !aid) continue;
    const key = [hid, aid].sort().join('-');
    const arr = tieMap.get(key) || [];
    arr.push(m);
    tieMap.set(key, arr);
  }

  const slots: KnockoutSlot[] = Array.from(tieMap.values()).map(legs => {
    legs.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
    const hid = getTeamId(legs[0], 'home');
    const aid = getTeamId(legs[0], 'away');
    const t1 = teamById.get(hid) || buildTeamDataFromMatch(legs[0], hid);
    const t2 = teamById.get(aid) || buildTeamDataFromMatch(legs[0], aid);
    const leg1 = legs[0];
    const leg2 = legs.length >= 2 ? legs[1] : undefined;
    const isSingleLeg = !leg2;

    let winnerId: string | undefined;
    let aggregate: [number, number] | undefined;

    if (leg2 && leg2.status?.toUpperCase() === 'FINISHED' && t1.teamId && t2.teamId) {
      const result = calcAggregate(leg1, leg2, t1.teamId, t2.teamId);
      winnerId = result.winner;
      aggregate = result.agg;
    } else if (isSingleLeg && leg1.status?.toUpperCase() === 'FINISHED' && t1.teamId && t2.teamId) {
      const hs = leg1.homeScore ?? 0;
      const as_ = leg1.awayScore ?? 0;
      const homeId = getTeamId(leg1, 'home');
      if (hs > as_) winnerId = homeId === t1.teamId ? t1.teamId : t2.teamId;
      else if (as_ > hs) winnerId = homeId === t1.teamId ? t2.teamId : t1.teamId;
      aggregate = homeId === t1.teamId ? [hs, as_] : [as_, hs];
    }

    return { team1: t1, team2: t2, leg1, leg2, winnerId, aggregate, singleLeg: isSingleLeg } as KnockoutSlot;
  });

  while (slots.length < 4) slots.push({} as KnockoutSlot);
  return slots;
}



function inferQpWinnerFromR16(allMatches: Match[], id1: string, id2: string, afterDate?: Date): string | undefined {
  const r16_1 = getR16MatchesForTeam(allMatches, id1, id2, afterDate);
  const r16_2 = getR16MatchesForTeam(allMatches, id2, id1, afterDate);
  if (r16_1.length > 0 && r16_2.length === 0) return id1;
  if (r16_2.length > 0 && r16_1.length === 0) return id2;
  return undefined;
}

function deriveQpTiesFromMatches(
  matches: Match[],
  qualPlayoff: BracketTeamData[],
  teamById: Map<string, BracketTeamData>,
): QpTie[] {
  const qpTeamIds = new Set(qualPlayoff.map(t => t.teamId).filter(Boolean));

  let lastLeaguePhaseDate = 0;
  for (const m of matches) {
    const round = Number((m as any).round);
    if (!isNaN(round) && round >= 1 && round <= 8 && m.date) {
      const hid = getTeamId(m, 'home');
      const aid = getTeamId(m, 'away');
      const bothQp = qpTeamIds.has(hid) && qpTeamIds.has(aid);
      const hData = bothQp ? teamById.get(hid) : undefined;
      const aData = bothQp ? teamById.get(aid) : undefined;
      const isPositionPair = hData && aData &&
        !(Math.min(hData.position, aData.position) > 16 || Math.max(hData.position, aData.position) < 17);
      if (!isPositionPair) {
        const d = new Date(m.date).getTime();
        if (d > lastLeaguePhaseDate) lastLeaguePhaseDate = d;
      }
    }
  }
  const leaguePhaseCutoff = lastLeaguePhaseDate > 0 ? lastLeaguePhaseDate + 14 * 86400000 : 0;

  const knockoutMatches = matches.filter(m => {
    const hid = getTeamId(m, 'home');
    const aid = getTeamId(m, 'away');
    if (!qpTeamIds.has(hid) || !qpTeamIds.has(aid)) return false;
    const round = Number(m.round);
    const matchTime = m.date ? new Date(m.date).getTime() : 0;
    if (!isNaN(round) && round >= 1 && round <= 8 && matchTime < leaguePhaseCutoff) return false;
    const hData = teamById.get(hid);
    const aData = teamById.get(aid);
    if (!hData || !aData) return false;
    if (Math.min(hData.position, aData.position) > 16 || Math.max(hData.position, aData.position) < 17) return false;
    return true;
  });

  const pairKey = (a: string, b: string) => [a, b].sort().join('-');
  const pairMap = new Map<string, Match[]>();

  for (const m of knockoutMatches) {
    const hid = getTeamId(m, 'home');
    const aid = getTeamId(m, 'away');
    const key = pairKey(hid, aid);
    if (!pairMap.has(key)) pairMap.set(key, []);
    pairMap.get(key)!.push(m);
  }

  const ties: QpTie[] = [];
  for (const [, pairMatches] of pairMap) {
    const sorted = pairMatches.sort((a, b) => {
      const da = a.date ? new Date(a.date).getTime() : 0;
      const db = b.date ? new Date(b.date).getTime() : 0;
      return da - db;
    });
    const lastTwo = sorted.length > 2 ? sorted.slice(-2) : sorted;
    const leg1 = lastTwo[0];
    const leg2 = lastTwo[1];

    const hid1 = getTeamId(leg1, 'home');
    const aid1 = getTeamId(leg1, 'away');
    const t1Data = teamById.get(aid1);
    const t2Data = teamById.get(hid1);
    if (!t1Data || !t2Data) continue;

    const higherSeed = t1Data.position < t2Data.position ? t1Data : t2Data;
    const lowerSeed = t1Data.position < t2Data.position ? t2Data : t1Data;

    let winnerId: string | undefined;
    let aggregate: [number, number] | undefined;

    if (leg1 && leg2 && higherSeed.teamId && lowerSeed.teamId) {
      const bothFinished = leg1.status?.toUpperCase() === 'FINISHED' && leg2.status?.toUpperCase() === 'FINISHED';
      if (bothFinished) {
        const result = calcAggregate(leg1, leg2, higherSeed.teamId!, lowerSeed.teamId!);
        winnerId = result.winner;
        aggregate = result.agg;
      } else if (leg1.status?.toUpperCase() === 'FINISHED') {
        const hid = getTeamId(leg1, 'home');
        const hs = leg1.homeScore ?? leg1.homeTeam?.score ?? 0;
        const as_ = leg1.awayScore ?? leg1.awayTeam?.score ?? 0;
        aggregate = hid === higherSeed.teamId ? [hs, as_] : [as_, hs];
      }
    } else if (leg1 && !leg2 && leg1.status?.toUpperCase() === 'FINISHED' && higherSeed.teamId && lowerSeed.teamId) {
      const hid = getTeamId(leg1, 'home');
      const hs = leg1.homeScore ?? 0;
      const as_ = leg1.awayScore ?? 0;
      aggregate = hid === higherSeed.teamId ? [hs, as_] : [as_, hs];
    }

    ties.push({ team1: higherSeed, team2: lowerSeed, leg1, leg2, winnerId, aggregate });
  }

  return ties;
}

function getBracketSlot(higherSeedPos: number): number {
  const SLOT_MAP: Record<number, number> = {
    9: 7, 10: 8, 11: 6, 12: 5, 13: 4, 14: 3, 15: 2, 16: 1
  };
  return SLOT_MAP[higherSeedPos] ?? 0;
}

function createEmptyTieForPos(pos: number, teamByPos: Map<number, BracketTeamData>, allMatches?: Match[]): QpTie {
  const opponent = 33 - pos;
  const t1 = teamByPos.get(pos);
  const t2 = teamByPos.get(opponent);
  const team1 = t1 || { teamName: `Позиция ${pos}`, position: pos, points: 0 };
  const team2 = t2 || { teamName: `Позиция ${opponent}`, position: opponent, points: 0 };

  if (allMatches && team1.teamId && team2.teamId) {
    const tieMatches = findTieMatches(allMatches, team1.teamId, team2.teamId);
    if (tieMatches.length > 0) {
      const leg1 = tieMatches[0];
      const leg2 = tieMatches[1];
      let winnerId: string | undefined;
      let aggregate: [number, number] | undefined;

      if (leg1 && leg2) {
        const bothFinished = leg1.status?.toUpperCase() === 'FINISHED' && leg2.status?.toUpperCase() === 'FINISHED';
        if (bothFinished) {
          const result = calcAggregate(leg1, leg2, team1.teamId!, team2.teamId!);
          winnerId = result.winner;
          aggregate = result.agg;
        } else if (leg1.status?.toUpperCase() === 'FINISHED') {
          const hid = getTeamId(leg1, 'home');
          const hs = leg1.homeScore ?? leg1.homeTeam?.score ?? 0;
          const as_ = leg1.awayScore ?? leg1.awayTeam?.score ?? 0;
          aggregate = hid === team1.teamId ? [hs, as_] : [as_, hs];
        }
      } else if (leg1 && leg1.status?.toUpperCase() === 'FINISHED') {
        const hid = getTeamId(leg1, 'home');
        const hs = leg1.homeScore ?? 0;
        const as_ = leg1.awayScore ?? 0;
        aggregate = hid === team1.teamId ? [hs, as_] : [as_, hs];
      }

      return { team1, team2, leg1, leg2, winnerId, aggregate };
    }
  }

  return { team1, team2 };
}

export function PlayoffBracket({ standings, matches = [], highlightTeamId, leagueId, hasGroupStage, groupStandings = [], regionalMode }: PlayoffBracketProps) {
  const isEuropaLeague = leagueId === UEL_LEAGUE_ID || leagueId === UECL_LEAGUE_ID;
  const secondPathColor: 'blue' | 'orange' = isEuropaLeague ? 'orange' : 'blue';
  const pathNames = isEuropaLeague ? UEL_PATH_NAMES : UCL_PATH_NAMES;
  const secondPathGroup: PathGroup = isEuropaLeague ? 'orange' : 'blue';

  const [leagueMatches, setLeagueMatches] = useState<Match[]>([]);

  useEffect(() => {
    if (!leagueId) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout>;
    let attempts = 0;
    const normalize = (m: any): Match => ({
      id: m.id,
      homeTeam: typeof m.homeTeam === 'string' ? { id: m.homeTeamId, name: m.homeTeam, score: m.homeScore, logo: m.homeTeamLogo } : m.homeTeam,
      awayTeam: typeof m.awayTeam === 'string' ? { id: m.awayTeamId, name: m.awayTeam, score: m.awayScore, logo: m.awayTeamLogo } : m.awayTeam,
      homeTeamId: m.homeTeamId || m.homeTeam?.id || '',
      awayTeamId: m.awayTeamId || m.awayTeam?.id || '',
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      status: m.status,
      date: m.date,
      time: m.time,
      round: m.round,
      sport: m.sport,
      league: m.league,
      leagueId: m.leagueId,
      penaltyScore: m.penaltyScore,
      matchPhase: m.matchPhase,
    });
    const fetchData = async () => {
      try {
        const [leagueRes, fixturesRes] = await Promise.all([
          fetch(`/api/leagues/${leagueId}`).catch(() => null),
          fetch(`/api/leagues/${leagueId}/fixtures`).catch(() => null),
        ]);
        if (cancelled) return;
        const all: Match[] = [];
        let fixturesComplete = true;
        if (leagueRes?.ok) {
          const json = await leagueRes.json();
          const data = json.data || json;
          (data.matches || []).forEach((m: any) => all.push(normalize(m)));
        }
        if (fixturesRes?.ok) {
          const json = await fixturesRes.json();
          const data = json.data || json;
          fixturesComplete = !!json.complete;
          [...(data.finished || []), ...(data.scheduled || [])].forEach((m: any) => all.push(normalize(m)));
        }
        const deduped = new Map<string, Match>();
        for (const m of all) {
          if (!m.id) continue;
          const existing = deduped.get(m.id);
          if (!existing) {
            deduped.set(m.id, m);
          } else {
            deduped.set(m.id, {
              ...existing,
              ...m,
              penaltyScore: m.penaltyScore || existing.penaltyScore,
              matchPhase: m.matchPhase || existing.matchPhase,
            });
          }
        }
        setLeagueMatches(Array.from(deduped.values()));
        if (!fixturesComplete && !cancelled) {
          attempts++;
          const delay = attempts <= 3 ? 3000 : attempts <= 8 ? 8000 : 20000;
          if (attempts < 20) {
            retryTimer = setTimeout(fetchData, delay);
          }
        }
      } catch {}
    };
    fetchData();
    return () => { cancelled = true; clearTimeout(retryTimer); };
  }, [leagueId]);

  const allBracketMatches = useMemo(() => {
    const map = new Map<string, Match>();
    for (const m of leagueMatches) { if (m.id) map.set(m.id, m); }
    const mergeMatch = (m: Match) => {
      if (!m.id) return;
      const existing = map.get(m.id);
      if (!existing) {
        map.set(m.id, m);
      } else {
        map.set(m.id, {
          ...existing,
          ...m,
          penaltyScore: existing.penaltyScore || m.penaltyScore,
          matchPhase: existing.matchPhase || m.matchPhase,
          homeScore: existing.homeScore ?? m.homeScore,
          awayScore: existing.awayScore ?? m.awayScore,
        });
      }
    };
    if (leagueId) {
      for (const m of matches) {
        if (String(m.leagueId) === String(leagueId)) mergeMatch(m);
      }
    } else {
      for (const m of matches) { mergeMatch(m); }
    }
    return Array.from(map.values());
  }, [matches, leagueMatches, leagueId]);

  const bracketData = useMemo(() => {
    const direct = standings
      .filter(r => r.promotion?.name === 'Playoffs')
      .sort((a, b) => a.position - b.position);
    const qualPlayoff = hasGroupStage ? [] : standings
      .filter(r => r.promotion?.name === 'Qualification Playoffs')
      .sort((a, b) => a.position - b.position);
    const eliminated = standings.filter(r => !r.promotion);

    const teamByPos = new Map<number, BracketTeamData>();
    const teamById = new Map<string, BracketTeamData>();
    standings.forEach(t => {
      teamByPos.set(t.position, t);
      if (t.teamId) teamById.set(t.teamId, t);
    });

    const rawTies = hasGroupStage ? [] : deriveQpTiesFromMatches(allBracketMatches, qualPlayoff, teamById);

    const tieBySlot = new Map<number, QpTie>();
    for (const tie of rawTies) {
      const slot = getBracketSlot(tie.team1.position);
      if (slot > 0) tieBySlot.set(slot, tie);
    }

    const SILVER_SLOTS = [5, 3, 7, 1];
    const ORANGE_SLOTS = [6, 4, 8, 2];
    const SILVER_SEED_POS = [12, 14, 9, 16];
    const ORANGE_SEED_POS = [11, 13, 10, 15];

    const topHalf: QpTie[] = hasGroupStage ? [] : SILVER_SLOTS.map((slot, i) =>
      tieBySlot.get(slot) || createEmptyTieForPos(SILVER_SEED_POS[i], teamByPos, allBracketMatches)
    );
    const bottomHalf: QpTie[] = hasGroupStage ? [] : ORANGE_SLOTS.map((slot, i) =>
      tieBySlot.get(slot) || createEmptyTieForPos(ORANGE_SEED_POS[i], teamByPos, allBracketMatches)
    );

    const qpTies = [...topHalf, ...bottomHalf];

    let latestQpDate: Date | undefined;
    for (const tie of qpTies) {
      for (const leg of [tie.leg1, tie.leg2]) {
        if (leg?.date) {
          const d = new Date(leg.date);
          if (!latestQpDate || d > latestQpDate) latestQpDate = d;
        }
      }
    }
    const r16AfterDate = latestQpDate
      ? new Date(latestQpDate.getTime() + 24 * 60 * 60 * 1000)
      : new Date(new Date().getFullYear(), 0, 1);

    const SEED_PAIR_BY_SLOT: Record<number, [number, number]> = {
      1: [1, 2], 2: [1, 2],
      3: [3, 4], 4: [3, 4],
      5: [5, 6], 6: [5, 6],
      7: [7, 8], 8: [7, 8],
    };

    const getSeedPairForTie = (tie: QpTie): [BracketTeamData, BracketTeamData] | undefined => {
      const slot = getBracketSlot(tie.team1.position);
      if (slot <= 0) return undefined;
      const [seedPos1, seedPos2] = SEED_PAIR_BY_SLOT[slot] || [];
      if (!seedPos1 || !seedPos2) return undefined;
      const s1 = teamByPos.get(seedPos1);
      const s2 = teamByPos.get(seedPos2);
      if (!s1 || !s2) return undefined;
      return [s1, s2];
    };

    let r16Slots: KnockoutSlot[];
    const isRussianCup = leagueId === RUSSIAN_CUP_ID;

    if (isRussianCup && (hasGroupStage || regionalMode)) {
      r16Slots = [];
    } else if (hasGroupStage) {
      const roundKeywords = ['1/8', 'round of 16', 'eighth', 'octavos'];
      const r16Matches = allBracketMatches.filter(m => {
        const round = String((m as any).round || '').toLowerCase();
        return roundKeywords.some(k => round.includes(k));
      });

      const tieMap = new Map<string, Match[]>();
      for (const m of r16Matches) {
        const hid = getTeamId(m, 'home');
        const aid = getTeamId(m, 'away');
        if (!hid || !aid) continue;
        const key = [hid, aid].sort().join('-');
        const arr = tieMap.get(key) || [];
        arr.push(m);
        tieMap.set(key, arr);
      }

      if (tieMap.size > 0) {
        r16Slots = Array.from(tieMap.values()).map(legs => {
          legs.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
          const hid = getTeamId(legs[0], 'home');
          const aid = getTeamId(legs[0], 'away');
          const t1 = teamById.get(hid) || buildTeamDataFromMatch(legs[0], hid);
          const t2 = teamById.get(aid) || buildTeamDataFromMatch(legs[0], aid);
          const leg1 = legs[0];
          const leg2 = legs[1];
          let winnerId: string | undefined;
          let aggregate: [number, number] | undefined;
          if (leg1 && leg2 && leg2.status?.toUpperCase() === 'FINISHED' && t1.teamId && t2.teamId) {
            const result = calcAggregate(leg1, leg2, t1.teamId, t2.teamId);
            winnerId = result.winner;
            aggregate = result.agg;
          }
          return { team1: t1, team2: t2, leg1, leg2, winnerId, aggregate } as KnockoutSlot;
        });
        while (r16Slots.length < 8) {
          r16Slots.push({} as KnockoutSlot);
        }
      } else {
        r16Slots = Array.from({ length: 8 }, () => ({} as KnockoutSlot));
      }
    } else {
      r16Slots = qpTies.map((qp) => {
        const t1Id = qp.team1.teamId || '';
        const t2Id = qp.team2.teamId || '';
        const seedPair = getSeedPairForTie(qp);

        const t1R16 = getR16MatchesForTeam(allBracketMatches, t1Id, t2Id, r16AfterDate);
        const t2R16 = getR16MatchesForTeam(allBracketMatches, t2Id, t1Id, r16AfterDate);

        let qpWinnerId = qp.winnerId;
        if (!qpWinnerId) {
          if (t1R16.length > 0 && t2R16.length === 0) qpWinnerId = t1Id;
          else if (t2R16.length > 0 && t1R16.length === 0) qpWinnerId = t2Id;
          else if (t1R16.length > 0 && t2R16.length > 0) {
            const t1Earliest = t1R16[0].date ? new Date(t1R16[0].date).getTime() : Infinity;
            const t2Earliest = t2R16[0].date ? new Date(t2R16[0].date).getTime() : Infinity;
            qpWinnerId = t1Earliest <= t2Earliest ? t1Id : t2Id;
          }
        }

        const qpWinner = qpWinnerId === t1Id ? qp.team1 : qpWinnerId === t2Id ? qp.team2 : undefined;
        const r16Matches = qpWinnerId === t1Id ? t1R16 : qpWinnerId === t2Id ? t2R16 : [];

        if (r16Matches.length > 0 && qpWinner) {
          const firstMatch = r16Matches[0];
          const opponentId = getTeamId(firstMatch, 'home') === qpWinner.teamId
            ? getTeamId(firstMatch, 'away')
            : getTeamId(firstMatch, 'home');

          let opponent = teamById.get(opponentId);
          if (!opponent) {
            opponent = buildTeamDataFromMatch(firstMatch, opponentId);
          }

          const leg1 = r16Matches[0];
          const leg2 = r16Matches[1];
          let winnerId: string | undefined;
          let aggregate: [number, number] | undefined;
          if (leg1 && leg2 && leg2.status?.toUpperCase() === 'FINISHED' && qpWinner.teamId && opponent.teamId) {
            const result = calcAggregate(leg1, leg2, qpWinner.teamId, opponent.teamId);
            winnerId = result.winner;
            aggregate = result.agg;
          }
          return { team1: qpWinner, team2: opponent, seedPair, leg1, leg2, winnerId, aggregate } as KnockoutSlot;
        }

        if (qpWinner) {
          return { team1: qpWinner, seedPair } as KnockoutSlot;
        }

        return { qpLabel: true, seedPair } as KnockoutSlot;
      });
    }

    const qfCount = isRussianCup ? 4 : Math.ceil(r16Slots.length / 2);
    const sfCount = Math.ceil(qfCount / 2);

    const buildLaterRounds = (prevSlots: KnockoutSlot[], count: number): KnockoutSlot[] => {
      const slots: KnockoutSlot[] = [];
      for (let i = 0; i < count; i++) {
        const p1 = prevSlots[i * 2];
        const p2 = prevSlots[i * 2 + 1];
        const w1 = p1?.winnerId ? (p1.winnerId === p1.team1?.teamId ? p1.team1 : p1.team2) : undefined;
        const w2 = p2?.winnerId ? (p2.winnerId === p2.team1?.teamId ? p2.team1 : p2.team2) : undefined;
        if (w1 && w2) {
          const tieM = findTieMatches(allBracketMatches, w1.teamId, w2.teamId, r16AfterDate);
          if (tieM.length > 0) {
            let winnerId: string | undefined;
            let aggregate: [number, number] | undefined;
            if (tieM.length >= 2 && tieM[1].status?.toUpperCase() === 'FINISHED' && w1.teamId && w2.teamId) {
              const result = calcAggregate(tieM[0], tieM[1], w1.teamId, w2.teamId);
              winnerId = result.winner;
              aggregate = result.agg;
            }
            slots.push({ team1: w1, team2: w2, leg1: tieM[0], leg2: tieM[1], winnerId, aggregate });
            continue;
          }
        }
        slots.push({ team1: w1, team2: w2 });
      }
      return slots;
    };

    let qfSlots: KnockoutSlot[];
    let sfSlots: KnockoutSlot[];
    let fSlots: KnockoutSlot[];
    let regionalStykoviSlots: KnockoutSlot[] = [];

    if (isRussianCup && regionalMode) {
      qfSlots = buildRegionalPathQF(allBracketMatches, teamById);
      const regQfUsedIds = new Set<string>();
      for (const s of qfSlots) {
        if (s.leg1?.id) regQfUsedIds.add(s.leg1.id);
        if (s.leg2?.id) regQfUsedIds.add(s.leg2.id);
      }
      sfSlots = buildLaterRoundsFromPrev(qfSlots, 2, allBracketMatches, regQfUsedIds);
      const regSfUsedIds = new Set(regQfUsedIds);
      for (const s of sfSlots) {
        if (s.leg1?.id) regSfUsedIds.add(s.leg1.id);
        if (s.leg2?.id) regSfUsedIds.add(s.leg2.id);
      }
      fSlots = buildLaterRoundsFromPrev(sfSlots, 1, allBracketMatches, regSfUsedIds);

      const stykoviMatches = allBracketMatches
        .filter(m => String((m as any).round) === '122' && m.date && m.date >= '2025-07-01')
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

      const rawStykovi: KnockoutSlot[] = stykoviMatches.map(m => {
        const hid = getTeamId(m, 'home');
        const aid = getTeamId(m, 'away');
        const t1 = teamById.get(hid) || buildTeamDataFromMatch(m, hid);
        const t2 = teamById.get(aid) || buildTeamDataFromMatch(m, aid);
        let winnerId: string | undefined;
        if (m.status?.toUpperCase() === 'FINISHED') {
          const hs = m.homeScore ?? 0;
          const as_ = m.awayScore ?? 0;
          if (hs > as_) winnerId = hid;
          else if (as_ > hs) winnerId = aid;
          else if (m.penaltyScore) {
            if (m.penaltyScore.home > m.penaltyScore.away) winnerId = hid;
            else if (m.penaltyScore.away > m.penaltyScore.home) winnerId = aid;
          }
        }
        return { team1: t1, team2: t2, leg1: m, singleLeg: true, winnerId } as KnockoutSlot;
      });

      const paired: KnockoutSlot[] = [];
      const usedIdx = new Set<number>();
      for (const qf of qfSlots) {
        let found = -1;
        const qfIds = [qf.team1?.teamId, qf.team2?.teamId].filter(Boolean);
        for (let i = 0; i < rawStykovi.length; i++) {
          if (usedIdx.has(i)) continue;
          const sIds = [rawStykovi[i].team1?.teamId, rawStykovi[i].team2?.teamId];
          if (qfIds.some(id => sIds.includes(id))) { found = i; break; }
        }
        if (found >= 0) { usedIdx.add(found); paired.push(rawStykovi[found]); }
        else paired.push({} as KnockoutSlot);
      }
      for (let i = 0; i < rawStykovi.length; i++) {
        if (!usedIdx.has(i)) paired.push(rawStykovi[i]);
      }
      while (paired.length < qfSlots.length) paired.push({} as KnockoutSlot);

      for (let i = 0; i < paired.length && i < qfSlots.length; i++) {
        const s = paired[i];
        if (s.team1 && s.team2 && !s.winnerId) {
          const qfIds = [qfSlots[i].team1?.teamId, qfSlots[i].team2?.teamId];
          if (qfIds.includes(s.team1.teamId)) paired[i] = { ...s, winnerId: s.team1.teamId };
          else if (qfIds.includes(s.team2.teamId)) paired[i] = { ...s, winnerId: s.team2.teamId };
        }
      }

      regionalStykoviSlots = paired;
    } else if (isRussianCup && hasGroupStage) {
      const sameGroupTeams = new Map<string, Set<string>>();
      for (const group of groupStandings) {
        const teamIds = group.rows.map(r => r.teamId).filter(Boolean) as string[];
        for (const tid of teamIds) {
          const set = sameGroupTeams.get(tid) || new Set<string>();
          for (const oid of teamIds) { if (oid !== tid) set.add(oid); }
          sameGroupTeams.set(tid, set);
        }
      }
      const groupMatchIds = new Set<string>();
      for (const m of allBracketMatches) {
        const hid = getTeamId(m, 'home');
        const aid = getTeamId(m, 'away');
        if (hid && aid && sameGroupTeams.get(hid)?.has(aid)) {
          if (m.id) groupMatchIds.add(m.id);
        }
      }
      qfSlots = buildRussianCupQF(groupStandings, allBracketMatches, teamById);
      const qfUsedIds = new Set(groupMatchIds);
      for (const s of qfSlots) {
        if (s.leg1?.id) qfUsedIds.add(s.leg1.id);
        if (s.leg2?.id) qfUsedIds.add(s.leg2.id);
      }
      sfSlots = buildLaterRoundsFromPrev(qfSlots, 2, allBracketMatches, qfUsedIds);
      const sfUsedIds = new Set(qfUsedIds);
      for (const s of sfSlots) {
        if (s.leg1?.id) sfUsedIds.add(s.leg1.id);
        if (s.leg2?.id) sfUsedIds.add(s.leg2.id);
      }
      fSlots = buildLaterRoundsFromPrev(sfSlots, 1, allBracketMatches, sfUsedIds);
    } else {
      qfSlots = buildLaterRounds(r16Slots, qfCount);
      sfSlots = buildLaterRounds(qfSlots, sfCount);
      fSlots = buildLaterRounds(sfSlots, 1);
    }

    const collectMatches = (ties: { leg1?: Match; leg2?: Match }[]) =>
      ties.flatMap(t => [t.leg1, t.leg2].filter(Boolean) as Match[]);

    const FALLBACK_DATES: Record<string, Record<string, string>> = {
      default: {
        r16: '4/5 и 11/12 мар.',
        qf: '8/9 и 15/16 апр.',
        sf: '29/30 апр. и 6/7 мая',
        f: '31 мая',
      },
      '1268': {
        r16: '',
        qf: '',
        sf: '',
        f: '',
      },
    };
    const dates = FALLBACK_DATES[leagueId || ''] || FALLBACK_DATES.default;

    return {
      qpTies, r16Slots, qfSlots, sfSlots, fSlots, eliminated,
      qpDates: deriveRoundDates(collectMatches(qpTies)),
      r16Dates: deriveRoundDates(collectMatches(r16Slots)) || dates.r16,
      qfDates: deriveRoundDates(collectMatches(qfSlots)) || dates.qf,
      sfDates: deriveRoundDates(collectMatches(sfSlots)) || dates.sf,
      fDates: deriveRoundDates(collectMatches(fSlots)) || dates.f,
      regionalStykoviSlots,
    };
  }, [standings, allBracketMatches, highlightTeamId, hasGroupStage, leagueId, regionalMode]);

  const { qpTies, r16Slots, qfSlots, sfSlots, fSlots, eliminated, qpDates, r16Dates, qfDates, sfDates, fDates, regionalStykoviSlots } = bracketData;

  const isRussianCup = leagueId === RUSSIAN_CUP_ID;

  type PathKey = 'qp' | 'r16' | 'qf' | 'sf' | 'f';
  let teamPath: Record<PathKey, number> | null = null;
  if (highlightTeamId) {
    if (isRussianCup && hasGroupStage) {
      for (let i = 0; i < qfSlots.length; i++) {
        const s = qfSlots[i];
        if (s.team1?.teamId === highlightTeamId || s.team2?.teamId === highlightTeamId) {
          teamPath = { qp: -1, r16: -1, qf: i, sf: Math.floor(i / 2), f: 0 };
          break;
        }
      }
    }
    if (!teamPath) {
      for (let i = 0; i < qpTies.length; i++) {
        if (qpTies[i].team1.teamId === highlightTeamId || qpTies[i].team2.teamId === highlightTeamId) {
          teamPath = { qp: i, r16: i, qf: Math.floor(i / 2), sf: Math.floor(i / 4), f: 0 };
          break;
        }
      }
    }
    if (!teamPath) {
      for (let i = 0; i < r16Slots.length; i++) {
        const s = r16Slots[i];
        if (s.team1?.teamId === highlightTeamId || s.team2?.teamId === highlightTeamId ||
            s.seedPair?.some(t => t.teamId === highlightTeamId)) {
          teamPath = { qp: -1, r16: i, qf: Math.floor(i / 2), sf: Math.floor(i / 4), f: 0 };
          break;
        }
      }
    }
  }

  const baseRounds: { name: string; dates: string; key: PathKey; count: number; weight: number }[] = [];
  if (qpTies.length > 0) baseRounds.push({ name: 'СТЫКОВЫЕ МАТЧИ', dates: qpDates, key: 'qp', count: qpTies.length, weight: 1 });
  if (r16Slots.length > 0) baseRounds.push({ name: '1/8 ФИНАЛА', dates: r16Dates, key: 'r16', count: r16Slots.length, weight: 1 });
  baseRounds.push({ name: '1/4 ФИНАЛА', dates: qfDates, key: 'qf', count: qfSlots.length, weight: isRussianCup ? 1 : 0.85 });
  baseRounds.push({ name: 'ПОЛУФИНАЛЫ', dates: sfDates, key: 'sf', count: sfSlots.length, weight: isRussianCup ? 1 : 0.8 });
  baseRounds.push({ name: 'ФИНАЛ', dates: fDates, key: 'f', count: fSlots.length, weight: isRussianCup ? 0.9 : 0.75 });

  const maxSlots = Math.max(qpTies.length, r16Slots.length, qfSlots.length, 4);
  const hasQp = qpTies.length > 0;
  const bracketHeight = Math.max(maxSlots * (hasQp ? 170 : 115), isRussianCup ? 600 : 520) + 4;
  const halfCount = Math.ceil(maxSlots / 2);

  const CONNECTOR_W = 16;
  const PATH_LABEL_W = hasQp ? 20 : 0;
  const VISIBLE_ROUNDS = 3;

  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(600);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => setContainerWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const [scrollPage, setScrollPage] = useState(0);
  const maxPage = Math.max(0, baseRounds.length - VISIBLE_ROUNDS);

  const pageStart = scrollPage;
  const pageEnd = Math.min(scrollPage + VISIBLE_ROUNDS, baseRounds.length);
  const pageLabel = pageStart === 0 ? PATH_LABEL_W : 0;
  const pageConns = Math.max(0, pageEnd - pageStart - 1);
  const availableForRounds = containerWidth - pageLabel - pageConns * CONNECTOR_W;
  const pageWeightSum = baseRounds.slice(pageStart, pageEnd).reduce((s, r) => s + r.weight, 0);
  const unitWidth = availableForRounds / pageWeightSum;

  const visibleRounds = baseRounds.slice(pageStart, pageEnd).map(r => ({ ...r, width: Math.round(unitWidth * r.weight) }));

  const scrollToPage = useCallback((page: number) => {
    const clamped = Math.max(0, Math.min(page, maxPage));
    setScrollPage(clamped);
  }, [maxPage]);


  const renderSlots = (round: typeof visibleRounds[0]) => {
    const getSlots = (): KnockoutSlot[] | QpTie[] => {
      switch (round.key) {
        case 'qp': return qpTies;
        case 'r16': return r16Slots;
        case 'qf': return qfSlots;
        case 'sf': return sfSlots;
        case 'f': return fSlots;
      }
    };
    const slots = getSlots();

    return slots.map((slot, matchIdx) => {
      const isOnPath = !!teamPath && teamPath[round.key] === matchIdx;
      const halfSlots = Math.ceil(slots.length / 2);
      const group: PathGroup = slots.length <= 1 ? 'silver' : matchIdx < halfSlots ? 'silver' : secondPathGroup;
      return (
        <div key={matchIdx} className="flex-1 flex items-center px-0.5 py-1 min-h-0 overflow-hidden">
          <div className="w-full">
            {round.key === 'qp' ? (
              <QpTieCard tie={slot as QpTie} isHighlight={isOnPath} highlightTeamId={highlightTeamId} leagueId={leagueId} pathGroup={group} />
            ) : round.key === 'r16' ? (
              <R16SlotCard slot={slot as KnockoutSlot} isHighlight={isOnPath} highlightTeamId={highlightTeamId} leagueId={leagueId} pathGroup={group} />
            ) : (
              <GenericSlotCard slot={slot as KnockoutSlot} isHighlight={isOnPath} highlightTeamId={highlightTeamId} leagueId={leagueId} pathGroup={group} />
            )}
          </div>
        </div>
      );
    });
  };

  if (regionalMode) {
    const qfEtap2Display = qfSlots.map(s => ({
      team1: s.team1, team2: s.team2,
      leg1: s.leg1, singleLeg: true,
    } as KnockoutSlot));

    const sfEtap1Display: KnockoutSlot[] = sfSlots.map(s => ({
      team1: s.team1, team2: s.team2,
      leg1: s.leg1, singleLeg: true,
    } as KnockoutSlot));
    const sfEtap2Display: KnockoutSlot[] = sfSlots.map(s => ({
      team1: s.team1, team2: s.team2,
      leg1: s.leg2, singleLeg: true,
    } as KnockoutSlot));
    while (sfEtap1Display.length < 2) sfEtap1Display.push({} as KnockoutSlot);
    while (sfEtap2Display.length < 2) sfEtap2Display.push({} as KnockoutSlot);

    const isOnTeamPath = (slot: KnockoutSlot) =>
      !!highlightTeamId && (slot.team1?.teamId === highlightTeamId || slot.team2?.teamId === highlightTeamId);

    const regWeights = { qf: 1, sf: 1, f: 0.9 };
    const regWeightSum = regWeights.qf + regWeights.sf + regWeights.f;
    const regConns = 2;
    const regAvailable = containerWidth - regConns * CONNECTOR_W;
    const regUnit = regAvailable / regWeightSum;
    const qfW = Math.round(regUnit * regWeights.qf);
    const sfW = Math.round(regUnit * regWeights.sf);
    const fW = Math.round(regUnit * regWeights.f);

    const renderRegionalColumn = (
      label: string,
      etap1Slots: KnockoutSlot[],
      etap2Slots: KnockoutSlot[],
      width: number,
    ) => (
      <div className="flex flex-col shrink-0" style={{ width }}>
        <div className="flex flex-col justify-end pb-1" style={{ minHeight: 36 }}>
          <span className="text-[12px] font-bold text-white uppercase tracking-wider text-center leading-tight">
            {label}
          </span>
          <div className="flex mt-1 mb-1">
            <span className="flex-1 text-[9px] text-white text-center uppercase tracking-wide">Этап 1</span>
            <span className="flex-1 text-[9px] text-white text-center uppercase tracking-wide">Этап 2</span>
          </div>
        </div>
        <div className="flex-1 flex flex-col overflow-hidden">
          {etap1Slots.map((slot, i) => (
            <div key={i} className="flex-1 flex min-h-0">
              <div className="flex-1 flex items-center px-0.5 py-1 min-w-0">
                <div className="w-full">
                  <GenericSlotCard slot={slot} isHighlight={isOnTeamPath(slot)} highlightTeamId={highlightTeamId} leagueId={leagueId} pathGroup="silver" />
                </div>
              </div>
              <div className="w-px bg-white/10 shrink-0 my-1" />
              <div className="flex-1 flex items-center px-0.5 py-1 min-w-0">
                <div className="w-full">
                  <GenericSlotCard slot={etap2Slots[i] || ({} as KnockoutSlot)} isHighlight={isOnTeamPath(etap2Slots[i] || ({} as KnockoutSlot))} highlightTeamId={highlightTeamId} leagueId={leagueId} pathGroup="silver" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );

    return (
      <div className="relative mt-4" data-testid="playoff-bracket-wrapper">
        <div ref={containerRef} style={{ width: '100%', overflow: 'hidden' }}>
          <div className="flex items-stretch" style={{ minHeight: 550 }} data-testid="playoff-bracket">
            {renderRegionalColumn('1/4 ФИНАЛА', regionalStykoviSlots, qfEtap2Display, qfW)}

            <BracketConnector fromCount={4} toCount={2} pathFromIdx={teamPath ? teamPath.qf : -1} />

            {renderRegionalColumn('ПОЛУФИНАЛЫ', sfEtap1Display, sfEtap2Display, sfW)}

            <BracketConnector fromCount={2} toCount={1} pathFromIdx={teamPath ? teamPath.sf : -1} />

            <div className="flex flex-col shrink-0" style={{ width: fW }}>
              <div className="flex flex-col justify-end pb-1" style={{ minHeight: 36 }}>
                <span className="text-[12px] font-bold text-white uppercase tracking-wider text-center leading-tight">
                  ФИНАЛ
                </span>
                <div className="mt-1 mb-1">
                  <span className="text-[9px] text-transparent uppercase tracking-wide">&nbsp;</span>
                </div>
              </div>
              <div className="flex-1 flex flex-col">
                {fSlots.map((slot, i) => (
                  <div key={i} className="flex-1 flex items-center px-0.5 py-1 min-h-0 overflow-hidden">
                    <div className="w-full">
                      <GenericSlotCard slot={slot} isHighlight={isOnTeamPath(slot)} highlightTeamId={highlightTeamId} leagueId={leagueId} pathGroup="silver" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative" data-testid="playoff-bracket-wrapper">
      <div className="flex items-center justify-between mb-2">
        <div className="shrink-0">
          {scrollPage > 0 && (
            <button
              onClick={() => scrollToPage(scrollPage - 1)}
              className="w-7 h-7 rounded-full border border-white/20 flex items-center justify-center text-white/60 hover:text-white hover:border-white/40 hover:bg-white/[0.06] transition-all"
              data-testid="bracket-scroll-left"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="shrink-0">
          {scrollPage < maxPage && (
            <button
              onClick={() => scrollToPage(scrollPage + 1)}
              className="w-7 h-7 rounded-full border border-white/20 flex items-center justify-center text-white/60 hover:text-white hover:border-white/40 hover:bg-white/[0.06] transition-all"
              data-testid="bracket-scroll-right"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      <div ref={containerRef} style={{ width: '100%', overflow: 'hidden' }}>
        <div style={{ width: containerWidth, height: bracketHeight + 32, display: 'flex', alignItems: 'stretch' }} data-testid="playoff-bracket">
          {scrollPage === 0 && qpTies.length > 0 && (
            <div className="flex flex-col shrink-0 justify-center" style={{ width: 20 }}>
              <div style={{ minHeight: 36 }} />
              <div className="flex-1 flex flex-col">
                <div className="flex-1 flex items-center justify-center" style={{ maxHeight: `${(halfCount / maxSlots) * 100}%` }}>
                  <span className="text-[8px] font-semibold uppercase tracking-widest whitespace-nowrap"
                    style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)', color: 'rgba(180,190,210,0.5)' }}>
                    {pathNames[0]}
                  </span>
                </div>
                <div className="flex-1 flex items-center justify-center" style={{ maxHeight: `${(halfCount / maxSlots) * 100}%` }}>
                  <span className={cn("text-[8px] font-semibold uppercase tracking-widest whitespace-nowrap", isEuropaLeague ? "text-orange-400/60" : "text-blue-400/60")}
                    style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>
                    {pathNames[1]}
                  </span>
                </div>
              </div>
            </div>
          )}

          {visibleRounds.map((round, roundIdx) => {
            const isLast = roundIdx === visibleRounds.length - 1;
            return (
              <Fragment key={round.key}>
                <div className="flex flex-col shrink-0 relative" style={{ width: round.width }}>
                  <div className="flex flex-col justify-end pb-1" style={{ paddingLeft: 36, minHeight: 36 }}>
                    <span className="text-[12px] font-bold text-white uppercase tracking-wider whitespace-nowrap leading-tight">
                      {round.name}
                    </span>
                  </div>
                  <div className="flex-1 flex flex-col">
                    {renderSlots(round)}
                  </div>
                </div>
                {!isLast && (
                  <BracketConnector
                    fromCount={round.count}
                    toCount={visibleRounds[roundIdx + 1].count}
                    pathFromIdx={teamPath ? teamPath[round.key] : -1}
                    altColor={secondPathColor}
                  />
                )}
              </Fragment>
            );
          })}
        </div>
      </div>

    </div>
  );
}
