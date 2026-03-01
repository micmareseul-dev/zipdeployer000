import { useParams, useLocation } from "wouter";
import { Link } from "wouter";
import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { LiveNowWidget } from "@/components/LiveNowWidget";
import { MATCHES, TENNIS_LEAGUES, MatchDetails as MatchDetailsType, LineupPlayer } from "@/types";
import { FLAGS } from "@/lib/assets";
import { LeagueFlag } from "@/components/LeagueFlag";
import { TeamLogo } from "@/components/TeamLogo";
import { BookmakerLogo } from "@/components/BookmakerLogo";
import { PlayoffBracket } from "@/components/PlayoffBracket";
import { MatchRow } from "@/components/MatchRow";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, Star, Trophy, Activity, Timer, TrendingUp, BarChart2, Users, Table as TableIcon, Info, MapPin, User, Zap, Loader2, Target, CornerDownRight, ArrowLeftRight, Circle, ChevronUp, ChevronDown, Plus, Minus } from "lucide-react";
import { useState, useEffect, useRef, useCallback } from "react";
import { cn } from "@/lib/utils";
import { parseLeagueName, getCountryName } from "@/lib/countryNames";
import { ChevronRight } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from "recharts";
import { format } from "date-fns";
import { ru } from "date-fns/locale";
import { useMatches } from "@/context/MatchesContext";
import { memo, useMemo } from "react";
import type { JSX } from "react";

const TOURNAMENT_LEAGUE_IDS = new Set([
  '1040', '1067', '34541',
  '309', '32482',
  '36174',
  '38252', '38266',
  '251', '308',
  '438', '451',
  '1268',
]);

type StandingsSubTab = 'league_phase' | 'playoff';

const BOOKIE_DOMAINS: Record<string, string> = {
  'bet365': 'bet365.com',
  '1xbet': '1xbet.com',
  'fonbet': 'fonbet.com',
  'marathonbet': 'marathonbet.com',
  'pinnaclesports': 'pinnacle.com',
  'pinnacle': 'pinnacle.com',
  'williamhill': 'williamhill.com',
  'bwin': 'bwin.com',
  'unibet': 'unibet.com',
  'betsson': 'betsson.com',
  'ladbrokes': 'ladbrokes.com',
  'leon': 'leon.ru',
  'ggbet': 'gg.bet',
  'betway': 'betway.com',
  'betfair': 'betfair.com',
  'olimpbet': 'olimpbet.com',
  'betcity': 'betcity.ru',
  'parimatch': 'parimatch.com',
  'melbet': 'melbet.com',
  'ligastavok': 'ligastavok.ru',
  'winline': 'winline.ru',
  'mostbet': 'mostbet.com',
  'polymarket': 'polymarket.com',
  'tonybet': 'tonybet.com',
  'betano': 'betano.com',
  'sbobet': 'sbobet.com',
  'dafabet': 'dafabet.com',
  '188bet': '188bet.com',
  '10bet': '10bet.com',
  'comeon': 'comeon.com',
  'nordicbet': 'nordicbet.com',
  'betboom': 'betboom.ru',
  'pari': 'pari.ru',
  'betvictor': 'betvictor.com',
  'sportingbet': 'sportingbet.com',
  'interwetten': 'interwetten.com',
  'tipico': 'tipico.com',
  'betclic': 'betclic.com',
  'cashpoint': 'cashpoint.com',
  'coral': 'coral.co.uk',
  'paddypower': 'paddypower.com',
  '888sport': '888sport.com',
  'betfred': 'betfred.com',
  'draftkings': 'draftkings.com',
  'fanduel': 'fanduel.com',
  'betmgm': 'betmgm.com',
  'cloudbet': 'cloudbet.com',
  'coolbet': 'coolbet.com',
  'betwinner': 'betwinner.com',
};

function getBookieLogoUrl(name: string): string | null {
  const key = name.toLowerCase().replace(/[\s\-_.]+/g, '');
  const domain = BOOKIE_DOMAINS[key];
  if (!domain) {
    for (const [k, v] of Object.entries(BOOKIE_DOMAINS)) {
      if (key.includes(k) || k.includes(key)) return `https://logo.clearbit.com/${v}`;
    }
    return null;
  }
  return `https://logo.clearbit.com/${domain}`;
}

const logoErrorCache = new Set<string>();

const OddsCellInner = ({ odds, bookmaker }: { odds: number; bookmaker: string }) => {
  const logoUrl = getBookieLogoUrl(bookmaker);
  const hasFailed = logoUrl ? logoErrorCache.has(logoUrl) : true;
  return (
    <div className="flex flex-col items-center py-1">
      <span className="text-[11px] font-bold text-white bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5">{odds.toFixed(2)}</span>
      <div className="flex items-center justify-center mt-0.5">
        {logoUrl && !hasFailed ? (
          <img
            src={logoUrl}
            alt={bookmaker}
            className="h-3 max-w-[60px] object-contain opacity-70"
            onError={(e) => {
              logoErrorCache.add(logoUrl);
              (e.target as HTMLImageElement).style.display = 'none';
              const next = (e.target as HTMLElement).nextElementSibling as HTMLElement;
              if (next) next.style.display = 'block';
            }}
          />
        ) : null}
        <span className={cn("text-[7px] font-semibold text-gray-500 uppercase tracking-wide whitespace-nowrap", logoUrl && !hasFailed && "hidden")}>{bookmaker}</span>
      </div>
    </div>
  );
};
const OddsCell = memo(OddsCellInner);

function filterOddsOutliers(bookmakers: any[], field: string) {
  const vals = bookmakers.map(b => b[field]).filter((v: any) => v && v >= 1.01).sort((a: number, b: number) => a - b);
  if (vals.length < 3) return bookmakers;
  const median = vals[Math.floor(vals.length / 2)];
  const threshold = median * 0.15;
  return bookmakers.filter(b => !b[field] || (Math.abs(b[field] - median) <= threshold));
}

function getBestFilteredOdds(bookmakers: any[], field: string) {
  const filtered = filterOddsOutliers(bookmakers.filter((b: any) => b[field] && b[field] >= 1.01), field);
  return filtered.reduce((best: any, b: any) => (!best || b[field] > best[field]) ? b : best, null);
}

const positionRu: Record<string, string> = {
  'Goalkeeper': 'Вратарь', 'Guard': 'Вратарь', 'Keeper': 'Вратарь', 'GK': 'Вратарь',
  'Defender': 'Защитник', 'Centre-Back': 'Центр. защитник', 'Left-Back': 'Лев. защитник', 'Right-Back': 'Прав. защитник', 'CB': 'Защитник', 'LB': 'Лев. защитник', 'RB': 'Прав. защитник',
  'Midfielder': 'Полузащитник', 'Central Midfield': 'Центр. полузащитник', 'Defensive Midfield': 'Опорн. полузащитник', 'Attacking Midfield': 'Атак. полузащитник', 'Left Midfield': 'Лев. полузащитник', 'Right Midfield': 'Прав. полузащитник', 'CM': 'Полузащитник', 'CDM': 'Опорн. полузащитник', 'CAM': 'Атак. полузащитник', 'LM': 'Лев. полузащитник', 'RM': 'Прав. полузащитник',
  'Forward': 'Нападающий', 'Striker': 'Нападающий', 'Centre-Forward': 'Центр. нападающий', 'Left Winger': 'Лев. вингер', 'Right Winger': 'Прав. вингер', 'ST': 'Нападающий', 'CF': 'Нападающий', 'LW': 'Лев. вингер', 'RW': 'Прав. вингер',
};
const translatePosition = (pos: string | undefined) => {
  if (!pos) return pos;
  return positionRu[pos] || positionRu[pos.trim()] || pos;
};

const footRuMatch = (foot?: string) => {
  if (!foot) return '';
  switch (foot.toLowerCase()) {
    case 'right': return 'Правая';
    case 'left': return 'Левая';
    case 'both': return 'Обе';
    default: return foot;
  }
};

const formatMarketValue = (val?: string) => {
  if (!val) return '';
  const num = parseInt(val.replace(/[^\d]/g, ''), 10);
  if (isNaN(num) || num === 0) return '';
  if (num >= 1_000_000_000) return `€${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} млрд`;
  if (num >= 1_000_000) return `€${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')} млн`;
  if (num >= 1_000) return `€${(num / 1_000).toFixed(0)} тыс`;
  return `€${num}`;
};

const calcAge = (birthdate?: string) => {
  if (!birthdate) return 0;
  const bd = new Date(birthdate);
  if (isNaN(bd.getTime())) return 0;
  const now = new Date();
  let age = now.getFullYear() - bd.getFullYear();
  if (now.getMonth() < bd.getMonth() || (now.getMonth() === bd.getMonth() && now.getDate() < bd.getDate())) age--;
  return age > 0 ? age : 0;
};

export default function MatchDetails() {
  const params = useParams();
  const [location, setLocation] = useLocation();
  const matchId = params?.id;
  const [activeTab, setActiveTab] = useState('матч');
  const [matchDetails, setMatchDetails] = useState<MatchDetailsType | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { matches } = useMatches();

  const [hasFullDetails, setHasFullDetails] = useState(false);
  const isLiveRef = useRef(false);
  const [oddsData, setOddsData] = useState<any>(null);
  const [oddsLoading, setOddsLoading] = useState(false);
  const [oddsError, setOddsError] = useState(false);
  const [oddsFilter, setOddsFilter] = useState('1x2');
  const [oddsSortCol, setOddsSortCol] = useState<string>('home');
  const [oddsSortDir, setOddsSortDir] = useState<'asc' | 'desc'>('desc');
  const [oddsSub, setOddsSub] = useState('outcomes');
  const [selectedTotalLine, setSelectedTotalLine] = useState('2.5');
  const [selectedHandicapLine, setSelectedHandicapLine] = useState('0');
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({ result: true, dc: true, totals: true, handicaps: true, score: true, btts: true, indTotal: true });
  const [expandedOdds, setExpandedOdds] = useState<Record<string, boolean>>({ result: true, dc_open: true, totals_open: true, hcp_open: true });
  const [expandedLineupPlayer, setExpandedLineupPlayer] = useState<string | null>(null);
  const [playerPopup, setPlayerPopup] = useState<{ player: any; teamName?: string } | null>(null);
  const [standingsSubTab, setStandingsSubTab] = useState<StandingsSubTab>('league_phase');
  const [cupPath, setCupPath] = useState<'rpl' | 'regional' | 'playoff'>('rpl');
  const [leagueStandings, setLeagueStandings] = useState<any[]>([]);
  const [leagueGroupStandings, setLeagueGroupStandings] = useState<{ groupName: string; rows: any[] }[]>([]);
  const [leagueAllMatches, setLeagueAllMatches] = useState<any[]>([]);

  const findPlayerByName = useCallback((name: string, side?: 'home' | 'away') => {
    if (!matchDetails?.lineup || !name) return null;
    const normalize = (s: string) => s.toLowerCase().replace(/[ёЁ]/g, 'е').replace(/\s+/g, ' ').trim();
    const norm = normalize(name);
    const allPlayers: { player: any; teamName?: string }[] = [];
    const lineup = matchDetails.lineup;
    if (!side || side === 'home') {
      [...(lineup.home?.starting || []), ...(lineup.home?.substitutes || [])].forEach(p =>
        allPlayers.push({ player: p, teamName: matchDetails.homeTeam?.name }));
    }
    if (!side || side === 'away') {
      [...(lineup.away?.starting || []), ...(lineup.away?.substitutes || [])].forEach(p =>
        allPlayers.push({ player: p, teamName: matchDetails.awayTeam?.name }));
    }
    for (const entry of allPlayers) {
      const pNorm = normalize(entry.player.name || '');
      if (pNorm === norm) return entry;
    }
    for (const entry of allPlayers) {
      const pNorm = normalize(entry.player.name || '');
      if (pNorm.includes(norm) || norm.includes(pNorm)) return entry;
    }
    for (const entry of allPlayers) {
      const aliases: string[] = entry.player.nameAliases || [];
      for (const alias of aliases) {
        const aNorm = normalize(alias);
        if (aNorm === norm || aNorm.includes(norm) || norm.includes(aNorm)) return entry;
      }
    }
    const nameParts = norm.split(' ').filter(w => w.length >= 3);
    for (const part of nameParts) {
      for (const entry of allPlayers) {
        const pNorm = normalize(entry.player.name || '');
        const pParts = pNorm.split(' ');
        if (pParts.some(pp => pp === part)) return entry;
        const aliases: string[] = entry.player.nameAliases || [];
        for (const alias of aliases) {
          const aParts = normalize(alias).split(' ');
          if (aParts.some(ap => ap === part)) return entry;
        }
      }
    }
    for (const part of nameParts) {
      if (part.length >= 3) {
        for (const entry of allPlayers) {
          const pNorm = normalize(entry.player.name || '');
          if (pNorm.includes(part)) return entry;
          const aliases: string[] = entry.player.nameAliases || [];
          if (aliases.some(a => normalize(a).includes(part))) return entry;
        }
      }
    }
    return null;
  }, [matchDetails]);

  const findPlayerById = useCallback((playerId: string): { player: LineupPlayer; teamName: string | undefined } | null => {
    if (!matchDetails?.lineup || !playerId) return null;
    const homeAll = [...(matchDetails.lineup.home?.starting || []), ...(matchDetails.lineup.home?.substitutes || [])];
    const awayAll = [...(matchDetails.lineup.away?.starting || []), ...(matchDetails.lineup.away?.substitutes || [])];
    const homePlayer = homeAll.find(p => p.id === playerId);
    if (homePlayer) {
      const homeName = typeof matchDetails.homeTeam === 'object' ? (matchDetails.homeTeam as any)?.name : matchDetails.homeTeam;
      return { player: homePlayer, teamName: homeName };
    }
    const awayPlayer = awayAll.find(p => p.id === playerId);
    if (awayPlayer) {
      const awayName = typeof matchDetails.awayTeam === 'object' ? (matchDetails.awayTeam as any)?.name : matchDetails.awayTeam;
      return { player: awayPlayer, teamName: awayName };
    }
    return null;
  }, [matchDetails]);

  const handlePlayerClick = useCallback((name: string, side?: 'home' | 'away', originalName?: string, playerId?: string) => {
    if (playerId) {
      const byId = findPlayerById(playerId);
      if (byId) {
        setPlayerPopup(byId);
        return;
      }
    }
    let found = findPlayerByName(name, side);
    if (!found && side) {
      found = findPlayerByName(name);
    }
    if (!found && originalName) {
      found = findPlayerByName(originalName, side);
    }
    if (!found && originalName) {
      found = findPlayerByName(originalName);
    }
    if (found) {
      setPlayerPopup(found);
    } else if (matchDetails?.lineup) {
      setPlayerPopup({ player: { name }, teamName: undefined });
    }
  }, [findPlayerByName, findPlayerById, matchDetails]);

  useEffect(() => {
    setMatchDetails(null);
    setIsLoading(true);
    setHasFullDetails(false);
    setActiveTab('матч');
    setOddsData(null);
    setOddsError(false);
    setOpenSections({ result: true, dc: true, totals: true, handicaps: true, score: true, btts: true, indTotal: true });
  }, [matchId]);

  const fetchOdds = (id: string) => {
    setOddsLoading(true);
    setOddsError(false);
    fetch(`/api/matches/${id}/odds`)
      .then(r => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(json => {
        if (json.success && json.data) {
          setOddsData(json.data);
        } else {
          setOddsError(true);
        }
      })
      .catch(() => setOddsError(true))
      .finally(() => setOddsLoading(false));
  };

  useEffect(() => {
    if ((activeTab !== 'кэфы' && activeTab !== 'анализ') || !matchId || oddsData) return;
    fetchOdds(matchId);
  }, [activeTab, matchId, oddsData]);

  useEffect(() => {
    if (hasFullDetails) return;
    const cachedMatch = matches.find(m => m.id === matchId);
    if (cachedMatch) {
      setMatchDetails({
        ...cachedMatch,
        status: (cachedMatch.status?.toUpperCase() || 'SCHEDULED') as 'LIVE' | 'FINISHED' | 'SCHEDULED',
        isLive: cachedMatch.status?.toLowerCase() === 'live',
      } as MatchDetailsType);
      setIsLoading(false);
    }
  }, [matchId, matches, hasFullDetails]);

  useEffect(() => {
    if (!matchId) return;

    const abortController = new AbortController();
    let isFetching = false;
    let pollTimer: ReturnType<typeof setTimeout> | null = null;

    const transformMatchData = (matchData: any): MatchDetailsType => ({
      id: matchData.id,
      leagueId: matchData.leagueId,
      time: matchData.time,
      status: (matchData.status?.toUpperCase() || 'SCHEDULED') as 'LIVE' | 'FINISHED' | 'SCHEDULED',
      homeTeam: {
        id: matchData.homeTeamId,
        name: matchData.homeTeam,
        score: matchData.homeScore || 0,
        logo: matchData.homeTeamLogo
      },
      awayTeam: {
        id: matchData.awayTeamId,
        name: matchData.awayTeam,
        score: matchData.awayScore || 0,
        logo: matchData.awayTeamLogo
      },
      minute: matchData.liveData?.currentMinute,
      isLive: matchData.status === 'live',
      events: matchData.events,
      stats: matchData.stats,
      halfTimeScore: matchData.halfTimeScore,
      fullTimeScore: matchData.fullTimeScore,
      extraTimeScore: matchData.extraTimeScore,
      penaltyScore: matchData.penaltyScore,
      matchPhase: matchData.matchPhase,
      statistics: matchData.statistics,
      league: matchData.league,
      country: matchData.country,
      date: matchData.date,
      venue: matchData.venue,
      referee: matchData.referee,
      homeManager: matchData.homeManager,
      awayManager: matchData.awayManager,
      homeForm: matchData.homeForm,
      awayForm: matchData.awayForm,
      h2h: matchData.h2h,
      leagueTable: matchData.leagueTable,
      lineup: matchData.lineup,
      scores: matchData.scores,
      extra: matchData.extra,
      hasLineup: matchData.hasLineup,
      lineupSource: matchData.lineupSource,
      liveData: matchData.liveData,
    });

    const schedulePoll = () => {
      if (abortController.signal.aborted) return;
      const delay = isLiveRef.current ? 10000 : 30000;
      pollTimer = setTimeout(fetchMatchDetails, delay);
    };

    async function fetchMatchDetails() {
      if (isFetching || abortController.signal.aborted) {
        schedulePoll();
        return;
      }
      isFetching = true;

      try {
        const response = await fetch(`/api/matches/${matchId}/details`, {
          signal: abortController.signal,
        });
        const data = await response.json();

        if (data.success && data.data) {
          const transformed = transformMatchData(data.data);
          isLiveRef.current = !!transformed.isLive;
          setMatchDetails(transformed);
          setHasFullDetails(true);
        }
      } catch (error: any) {
        if (error.name === 'AbortError') return;
        console.error('Ошибка загрузки деталей матча:', error);
      } finally {
        isFetching = false;
        setIsLoading(false);
        schedulePoll();
      }
    }

    fetchMatchDetails();

    return () => {
      abortController.abort();
      if (pollTimer) clearTimeout(pollTimer);
    };
  }, [matchId]);

  const leagueId = matchDetails?.leagueId;
  const isTournamentMatch = leagueId ? TOURNAMENT_LEAGUE_IDS.has(leagueId) : false;

  useEffect(() => {
    setLeagueStandings([]);
    setLeagueGroupStandings([]);
    setLeagueAllMatches([]);

    if (!leagueId || !isTournamentMatch) return;
    let cancelled = false;
    let formRetryRef: ReturnType<typeof setTimeout>;

    const normalize = (m: any) => {
      const homeTeam = typeof m.homeTeam === 'object' && m.homeTeam
        ? m.homeTeam
        : { id: m.homeTeamId || '', name: typeof m.homeTeam === 'string' ? m.homeTeam : '', score: m.homeScore, logo: m.homeTeamLogo };
      const awayTeam = typeof m.awayTeam === 'object' && m.awayTeam
        ? m.awayTeam
        : { id: m.awayTeamId || '', name: typeof m.awayTeam === 'string' ? m.awayTeam : '', score: m.awayScore, logo: m.awayTeamLogo };

      return {
        id: m.id,
        homeTeam,
        awayTeam,
        homeTeamId: m.homeTeamId || homeTeam.id || '',
        awayTeamId: m.awayTeamId || awayTeam.id || '',
        homeScore: m.homeScore ?? homeTeam.score,
        awayScore: m.awayScore ?? awayTeam.score,
        homeTeamLogo: m.homeTeamLogo || homeTeam.logo,
        awayTeamLogo: m.awayTeamLogo || awayTeam.logo,
        status: m.status,
        date: m.date,
        time: m.time,
        round: m.round || m.extra?.round || 0,
        sport: m.sport || 'soccer',
        league: m.league || '',
        leagueId: m.leagueId || leagueId,
        penaltyScore: m.penaltyScore,
        matchPhase: m.matchPhase,
        country: m.country,
      };
    };

    (async () => {
      try {
        const [leagueRes, fixturesRes] = await Promise.all([
          fetch(`/api/leagues/${leagueId}`).catch(() => null),
          fetch(`/api/leagues/${leagueId}/fixtures`).catch(() => null),
        ]);
        if (cancelled) return;

        const allMatches: any[] = [];
        let standings: any[] = [];

        let groupStandings: { groupName: string; rows: any[] }[] = [];
        if (leagueRes?.ok) {
          const json = await leagueRes.json();
          const data = json.data || json;
          standings = data.standings || [];
          groupStandings = data.groupStandings || [];
          (data.matches || []).forEach((m: any) => allMatches.push(normalize(m)));
        }

        let fixturesComplete = true;
        if (fixturesRes?.ok) {
          const json = await fixturesRes.json();
          const fData = json.data || json;
          fixturesComplete = json.complete !== false;
          [...(fData.finished || []), ...(fData.scheduled || [])].forEach((m: any) => allMatches.push(normalize(m)));
          if (fData.teamForm && !cancelled) {
            setLeagueTeamForm(fData.teamForm);
            setFormComplete(fixturesComplete);
          }
        }

        const deduped = new Map<string, any>();
        for (const m of allMatches) {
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

        if (!cancelled) {
          setLeagueStandings(standings);
          setLeagueGroupStandings(groupStandings);
          setLeagueAllMatches(Array.from(deduped.values()));
          if (!fixturesComplete) {
            let tournRetry = 0;
            let prevMatchSig = '';
            const buildSig = (arr: any[]) => arr.map((m: any) => `${m.id}:${m.penaltyScore ? 'P' : ''}${m.homeScore ?? ''}${m.awayScore ?? ''}`).sort().join(',');
            prevMatchSig = buildSig(Array.from(deduped.values()));
            const retryForm = async () => {
              if (cancelled || tournRetry >= 15) return;
              tournRetry++;
              try {
                const res = await fetch(`/api/leagues/${leagueId}/fixtures`);
                if (!res.ok || cancelled) return;
                const json = await res.json();
                const fData = json.data || json;
                const complete = json.complete !== false;
                if (!cancelled) {
                  if (fData.teamForm) {
                    setLeagueTeamForm(fData.teamForm);
                    setFormComplete(complete);
                  }
                  const retryMatches: any[] = [];
                  [...(fData.finished || []), ...(fData.scheduled || [])].forEach((m: any) => retryMatches.push(normalize(m)));
                  const retryDeduped = new Map<string, any>();
                  for (const m of retryMatches) {
                    if (!m.id) continue;
                    const existing = retryDeduped.get(m.id);
                    if (!existing) {
                      retryDeduped.set(m.id, m);
                    } else {
                      retryDeduped.set(m.id, {
                        ...existing,
                        ...m,
                        penaltyScore: m.penaltyScore || existing.penaltyScore,
                        matchPhase: m.matchPhase || existing.matchPhase,
                      });
                    }
                  }
                  const newSig = buildSig(Array.from(retryDeduped.values()));
                  if (newSig !== prevMatchSig) {
                    prevMatchSig = newSig;
                    setLeagueAllMatches(Array.from(retryDeduped.values()));
                  }
                  if (!complete && tournRetry < 15) {
                    const delay = tournRetry <= 3 ? 3000 : tournRetry <= 8 ? 8000 : 20000;
                    formRetryRef = setTimeout(retryForm, delay);
                  }
                }
              } catch {}
            };
            formRetryRef = setTimeout(retryForm, 3000);
          }
        }
      } catch {
        if (!cancelled) {
          setLeagueStandings([]);
          setLeagueGroupStandings([]);
          setLeagueAllMatches([]);
        }
      }
    })();

    return () => { cancelled = true; clearTimeout(formRetryRef); };
  }, [leagueId, isTournamentMatch]);

  const [leagueTeamForm, setLeagueTeamForm] = useState<Record<string, ('W' | 'D' | 'L')[]>>({});
  const [formComplete, setFormComplete] = useState(false);

  useEffect(() => {
    if (!leagueId || isTournamentMatch) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout>;
    let retryCount = 0;

    const fetchForm = async () => {
      try {
        const res = await fetch(`/api/leagues/${leagueId}/fixtures`);
        if (!res.ok || cancelled) return;
        const json = await res.json();
        const fData = json.data || json;
        const complete = json.complete !== false;
        if (!cancelled && fData.teamForm) {
          setLeagueTeamForm(fData.teamForm);
          setFormComplete(complete);
          if (!complete && retryCount < 15) {
            retryCount++;
            retryTimer = setTimeout(fetchForm, 3000);
          }
        }
      } catch {}
    };

    fetchForm();
    return () => { cancelled = true; clearTimeout(retryTimer); };
  }, [leagueId, isTournamentMatch]);

  const teamFormMap = useMemo(() => {
    const map = new Map<string, ('W' | 'D' | 'L')[]>();
    for (const [teamId, form] of Object.entries(leagueTeamForm)) {
      map.set(teamId, form);
    }
    const homeId = matchDetails?.homeTeam && typeof matchDetails.homeTeam === 'object' ? matchDetails.homeTeam.id : matchDetails?.homeTeamId;
    const awayId = matchDetails?.awayTeam && typeof matchDetails.awayTeam === 'object' ? matchDetails.awayTeam.id : matchDetails?.awayTeamId;
    if (homeId && matchDetails?.homeForm?.length) {
      map.set(String(homeId), matchDetails.homeForm.slice(0, 5).map(m => m.result));
    }
    if (awayId && matchDetails?.awayForm?.length) {
      map.set(String(awayId), matchDetails.awayForm.slice(0, 5).map(m => m.result));
    }
    return map;
  }, [leagueTeamForm, matchDetails?.homeForm, matchDetails?.awayForm, matchDetails?.homeTeam, matchDetails?.awayTeam, matchDetails?.homeTeamId, matchDetails?.awayTeamId]);

  const cupAggregate = useMemo(() => {
    if (!isTournamentMatch || !matchDetails || !leagueAllMatches.length) return null;
    const homeId = matchDetails.homeTeam && typeof matchDetails.homeTeam === 'object' ? matchDetails.homeTeam.id : matchDetails.homeTeamId;
    const awayId = matchDetails.awayTeam && typeof matchDetails.awayTeam === 'object' ? matchDetails.awayTeam.id : matchDetails.awayTeamId;
    if (!homeId || !awayId) return null;

    const tieMatches = leagueAllMatches
      .filter((m: any) => {
        const hid = m.homeTeamId || m.homeTeam?.id;
        const aid = m.awayTeamId || m.awayTeam?.id;
        return (hid === homeId && aid === awayId) || (hid === awayId && aid === homeId);
      })
      .filter((m: any) => m.status === 'finished' || m.status === 'FINISHED')
      .sort((a: any, b: any) => (a.date || '').localeCompare(b.date || ''));

    if (tieMatches.length < 2) return null;

    const lastTwo = tieMatches.slice(-2);
    let aggHome = 0, aggAway = 0;
    for (const m of lastTwo) {
      const mHome = m.homeTeamId || m.homeTeam?.id;
      const hs = m.homeScore ?? m.homeTeam?.score ?? 0;
      const as_ = m.awayScore ?? m.awayTeam?.score ?? 0;
      if (mHome === homeId) { aggHome += hs; aggAway += as_; }
      else { aggHome += as_; aggAway += hs; }
    }

    let penLeg = lastTwo[1]?.penaltyScore ? lastTwo[1] : (lastTwo[0]?.penaltyScore ? lastTwo[0] : null);
    if (!penLeg && matchDetails?.penaltyScore) {
      const currentInTie = lastTwo.find((m: any) => String(m.id) === String(matchId));
      if (currentInTie) {
        penLeg = { ...currentInTie, penaltyScore: matchDetails.penaltyScore };
      }
    }
    if (!penLeg) {
      const penPhaseLeg = lastTwo.find((m: any) => m.matchPhase === 'PEN');
      if (penPhaseLeg) {
        penLeg = penPhaseLeg;
      }
    }
    let penHome: number | undefined, penAway: number | undefined;
    if (penLeg?.penaltyScore) {
      const pHome = penLeg.homeTeamId || penLeg.homeTeam?.id;
      if (pHome === homeId) {
        penHome = penLeg.penaltyScore.home;
        penAway = penLeg.penaltyScore.away;
      } else {
        penHome = penLeg.penaltyScore.away;
        penAway = penLeg.penaltyScore.home;
      }
    }

    const isThisMatch = lastTwo.some((m: any) => String(m.id) === String(matchId));
    if (!isThisMatch) return null;

    return { aggHome, aggAway, penHome, penAway, legCount: lastTwo.length };
  }, [isTournamentMatch, matchDetails, leagueAllMatches, matchId]);

  const staticMatch = MATCHES.find(m => m.id === matchId);
  const match = matchDetails || staticMatch;

  const buildTeamUrl = (teamId: string) => {
    const params = new URLSearchParams();
    if (match?.country) params.set('country', match.country);
    if (match?.leagueId) params.set('leagueId', match.leagueId);
    const qs = params.toString();
    return `/team/${encodeURIComponent(teamId)}${qs ? `?${qs}` : ''}`;
  };

  if (isLoading && !staticMatch) {
    return (
      <div className="min-h-screen bg-background text-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-accent" />
      </div>
    );
  }

  if (!match) {
    return <div className="min-h-screen bg-background text-white flex items-center justify-center">Матч не найден</div>;
  }

  const isLive = match.status === 'LIVE';
  const isTennis = TENNIS_LEAGUES.some(l => l.id === match.leagueId) || (!!match.homeTeam.sets && !!match.awayTeam.sets);
  const bannerImage = '/generated/dynamic_soccer_stadium_banner_background.png';

  // Helper to format name (remove country code for tennis)
  const formatName = (name: string) => {
    if (isTennis) {
        return name.replace(/\s*\([A-Z]{3}\)$/, '');
    }
    return name;
  };

  const extraRound = matchDetails?.extra?.round ? parseInt(matchDetails.extra.round) : 0;
  const isPlayoff = extraRound >= 100;
  const hasLeagueTable = matchDetails?.leagueTable && matchDetails.leagueTable.length > 0;

  const tabs = isTennis ? [
    { id: 'матч', label: 'Live', icon: Timer },
    { id: 'кэфы', label: 'Коэффициенты', icon: TrendingUp },
    { id: 'h2h', label: 'H2H', icon: BarChart2 },
    { id: 'сетка', label: 'Сетка', icon: TableIcon },
  ] : [
    { id: 'матч', label: 'Live', icon: Timer },
    { id: 'кэфы', label: 'Коэффициенты', icon: TrendingUp },
    { id: 'h2h', label: 'H2H', icon: BarChart2 },
    { id: 'анализ', label: 'МАТАНАЛИЗ', icon: Activity },
    { id: 'составы', label: 'Составы', icon: Users },
    { id: 'таблица', label: 'Таблица', icon: TableIcon },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-background to-background" style={{ fontFamily: "'Roboto Condensed', 'Roboto', system-ui, sans-serif" }}>
      <Header />
      
      <div className="flex flex-1 container mx-auto max-w-[1600px] px-4 py-6 gap-6">
        <Sidebar />

        <main className="flex-1 min-w-0 space-y-6">
            {/* Top Header Section */}
            <div className="rounded-t-xl overflow-hidden">
            <div className="bg-black/90 px-4 py-2.5 flex items-center gap-3 border-b border-white/5">
              <button
                onClick={() => window.history.back()}
                className="flex items-center text-white/60 hover:text-white transition-colors"
                data-testid="button-back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              {matchDetails?.country && (
                <LeagueFlag leagueName={matchDetails.league || ''} countryCode={matchDetails.country.toLowerCase()} size="sm" />
              )}
              {matchDetails?.league && (() => {
                const parsed = parseLeagueName(matchDetails.league, matchDetails.country || '');
                return (
                  <>
                    <span className="text-xs font-semibold text-white leading-none truncate" data-testid="text-match-league">
                      {parsed.tournament}
                    </span>
                    <ChevronRight className="h-3 w-3 text-white/40 flex-shrink-0" />
                    <span className="text-[10px] text-white/40 leading-none truncate">
                      {parsed.country}
                    </span>
                  </>
                );
              })()}
            </div>
            <div className="glass-card p-6 border-b border-transparent relative overflow-hidden">
                <div className="flex justify-between items-start relative z-10">
                    {/* Home Team */}
                    <div className="flex flex-col items-center gap-3 w-1/3">
                         <div
                           className="w-16 h-16 relative filter drop-shadow-[0_0_15px_rgba(255,255,255,0.1)] cursor-pointer hover:scale-110 transition-transform flex items-center justify-center"
                           onClick={() => match.homeTeam.id && setLocation(buildTeamUrl(match.homeTeam.id))}
                         >
                            <TeamLogo teamName={match.homeTeam.name} logoUrl={match.homeTeamLogo || match.homeTeam.logo} size="xl" className="w-full h-full" />
                         </div>
                         <div className="flex flex-col items-center">
                             <span 
                               className="font-bold text-base text-center leading-tight text-white drop-shadow-md mb-1 cursor-pointer hover:text-accent hover:underline transition-colors"
                               onClick={() => match.homeTeam.id && setLocation(buildTeamUrl(match.homeTeam.id))}
                             >
                               {formatName(match.homeTeam.name)}
                             </span>
                             {!isTennis && matchDetails?.homeForm && matchDetails.homeForm.length > 0 && (
                                 <div className="flex gap-1">
                                    {matchDetails.homeForm.slice(0, 5).map((m, i) => (
                                       <div key={i} className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${m.result === 'W' ? 'bg-green-500/20' : m.result === 'D' ? 'bg-yellow-500/20' : 'bg-red-500/20'}`}>
                                          {m.result === 'W' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M2.5 6L5 8.5L9.5 3.5" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                                          {m.result === 'D' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M3 6H9" stroke="#eab308" strokeWidth="2" strokeLinecap="round"/></svg>}
                                          {m.result === 'L' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M3 3L9 9M9 3L3 9" stroke="#ef4444" strokeWidth="2" strokeLinecap="round"/></svg>}
                                       </div>
                                    ))}
                                 </div>
                             )}
                         </div>
                    </div>

                    {/* Score Center */}
                    <div className="flex flex-col items-center justify-center w-1/3 mt-10 text-center">
                        <div className="flex flex-col items-center mb-4 gap-0.5">
                            <span className="text-white text-[10px] md:text-xs font-medium tracking-wider">
                                {match.date ? format(new Date(match.date), 'dd.MM.yyyy HH:mm') : match.time}
                            </span>
                        </div>
                        
                        {isTennis ? (
                            <div className="flex flex-col items-center gap-2">
                                {/* Sets Score */}
                                <div className="text-3xl md:text-4xl font-black text-white tracking-widest mb-2 drop-shadow-[0_0_15px_rgba(34,197,94,0.5)] text-center whitespace-nowrap">
                                    {match.homeTeam.score} - {match.awayTeam.score}
                                </div>
                                
                                {/* Sets Detail */}
                                {match.homeTeam.sets && match.awayTeam.sets && (
                                    <div className="flex gap-2 text-lg md:text-xl font-bold text-gray-400">
                                        {match.homeTeam.sets.map((s, i) => (
                                            <div key={i} className="flex flex-col items-center gap-1 px-2 border-r border-transparent last:border-0">
                                                <span className={cn(i === match.homeTeam.sets!.length - 1 && isLive ? "text-primary" : "")}>{s}</span>
                                                <span className={cn(i === match.awayTeam.sets!.length - 1 && isLive ? "text-primary" : "")}>{match.awayTeam.sets![i]}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center">
                                <div className="text-3xl md:text-4xl font-black text-white tracking-widest mb-1 drop-shadow-[0_0_15px_rgba(34,197,94,0.5)] text-center whitespace-nowrap">
                                    {`${match.homeTeam.score} - ${match.awayTeam.score}`}
                                </div>
                                {(matchDetails as any)?.penaltyScore && match.status === 'FINISHED' && (
                                    <span className="text-xs text-amber-400/80 font-bold mb-1" data-testid="text-penalty-score">
                                        пен. {(matchDetails as any).penaltyScore.home} - {(matchDetails as any).penaltyScore.away}
                                    </span>
                                )}
                            </div>
                        )}

                        {isLive && (
                            <div className="text-primary text-[10px] md:text-xs font-bold uppercase tracking-widest mb-1 animate-pulse text-center">
                                {isTennis ? 'LIVE' : '2-й тайм'}
                            </div>
                        )}
                        
                        {!isTennis && isLive && (
                            <span className="text-primary font-bold text-sm md:text-lg text-center">{match.minute}:07</span>
                        )}

                        {match.status === 'FINISHED' && (
                            <span className="text-gray-400 text-xs font-semibold uppercase tracking-widest mt-1">
                              {(matchDetails as any)?.matchPhase === 'PEN' || (matchDetails as any)?.penaltyScore ? 'Завершён (пен.)' :
                               (matchDetails as any)?.matchPhase === 'AET' || (matchDetails as any)?.extraTimeScore ? 'Завершён (д.в.)' : 'Завершён'}
                            </span>
                        )}
                        {cupAggregate && (
                            <div className="flex items-center justify-center mt-1.5 gap-1.5" data-testid="cup-aggregate">
                              <span className="text-gray-400 text-[10px] font-semibold tracking-wide">Общий счёт: {cupAggregate.aggHome}–{cupAggregate.aggAway}</span>
                              {cupAggregate.penHome !== undefined && cupAggregate.penAway !== undefined && (
                                <span className="text-amber-400/80 text-[10px] font-medium">(пен. {cupAggregate.penHome}:{cupAggregate.penAway})</span>
                              )}
                            </div>
                        )}
                    </div>

                    {/* Away Team */}
                    <div className="flex flex-col items-center gap-3 w-1/3">
                         <div
                           className="w-16 h-16 relative filter drop-shadow-[0_0_15px_rgba(255,255,255,0.1)] cursor-pointer hover:scale-110 transition-transform flex items-center justify-center"
                           onClick={() => match.awayTeam.id && setLocation(buildTeamUrl(match.awayTeam.id))}
                         >
                            <TeamLogo teamName={match.awayTeam.name} logoUrl={match.awayTeamLogo || match.awayTeam.logo} size="xl" className="w-full h-full" />
                         </div>
                         <div className="flex flex-col items-center">
                             <span 
                               className="font-bold text-base text-center leading-tight text-white drop-shadow-md mb-1 cursor-pointer hover:text-accent hover:underline transition-colors"
                               onClick={() => match.awayTeam.id && setLocation(buildTeamUrl(match.awayTeam.id))}
                             >
                               {formatName(match.awayTeam.name)}
                             </span>
                             {!isTennis && matchDetails?.awayForm && matchDetails.awayForm.length > 0 && (
                                 <div className="flex gap-1">
                                    {matchDetails.awayForm.slice(0, 5).map((m, i) => (
                                       <div key={i} className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${m.result === 'W' ? 'bg-green-500/20' : m.result === 'D' ? 'bg-yellow-500/20' : 'bg-red-500/20'}`}>
                                          {m.result === 'W' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M2.5 6L5 8.5L9.5 3.5" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                                          {m.result === 'D' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M3 6H9" stroke="#eab308" strokeWidth="2" strokeLinecap="round"/></svg>}
                                          {m.result === 'L' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M3 3L9 9M9 3L3 9" stroke="#ef4444" strokeWidth="2" strokeLinecap="round"/></svg>}
                                       </div>
                                    ))}
                                 </div>
                             )}
                         </div>
                    </div>
                </div>

                {/* Match Meta Info */}
                
                {/* Background Effects */}
                <div className="absolute top-0 left-0 w-full h-full bg-gradient-to-b from-white/5 to-transparent pointer-events-none"></div>
            </div>

            {/* Win Probability Bar */}
            {(() => {
              if (!oddsData?.bookmakers?.length) return null;
              const rawBks = oddsData.bookmakers.filter((b: any) => b.home && b.draw && b.away && b.home >= 1.01 && b.draw >= 1.01 && b.away >= 1.01);
              const filteredBks = (() => {
                if (rawBks.length < 4) return rawBks;
                const median = (arr: number[]) => { const s = [...arr].sort((a: number,b: number)=>a-b); const m = Math.floor(s.length/2); return s.length%2 ? s[m] : (s[m-1]+s[m])/2; };
                const medH = median(rawBks.map((b: any)=>b.home));
                const medD = median(rawBks.map((b: any)=>b.draw));
                const medA = median(rawBks.map((b: any)=>b.away));
                return rawBks.filter((b: any) => Math.abs(b.home - medH) / medH < 0.15 && Math.abs(b.draw - medD) / medD < 0.15 && Math.abs(b.away - medA) / medA < 0.15);
              })();
              const bks = filteredBks.length > 0 ? filteredBks : rawBks;
              const avg = bks.reduce((acc: any, b: any) => {
                acc.home += 1 / b.home;
                acc.draw += 1 / b.draw;
                acc.away += 1 / b.away;
                acc.count++;
                return acc;
              }, { home: 0, draw: 0, away: 0, count: 0 });
              if (avg.count === 0) return null;
              const rawHome = avg.home / avg.count;
              const rawDraw = avg.draw / avg.count;
              const rawAway = avg.away / avg.count;
              const total = rawHome + rawDraw + rawAway;
              if (total === 0) return null;
              const pHome = Math.round((rawHome / total) * 100);
              const pDraw = Math.round((rawDraw / total) * 100);
              const pAway = 100 - pHome - pDraw;
              const maxP = Math.max(pHome, pDraw, pAway);
              const minP = Math.min(pHome, pDraw, pAway);
              const getColor = (p: number) => {
                if (p === maxP) return '#22c55e';
                if (p === minP) return '#ef4444';
                return 'rgba(255,255,255,0.08)';
              };
              const getTextClass = (p: number) => {
                if (p === maxP || p === minP) return 'text-white';
                return 'text-gray-400';
              };
              return (
                <div className="px-4 py-1.5 bg-black/20 border-b border-transparent" data-testid="win-probability-bar">
                  <div className="flex items-center gap-0.5 h-[18px] rounded-full overflow-hidden">
                    <div
                      className="h-full flex items-center justify-center rounded-l-full text-[10px] font-bold transition-all"
                      style={{ width: `${pHome}%`, backgroundColor: getColor(pHome) }}
                    >
                      <span className={getTextClass(pHome)} data-testid="text-prob-home">
                        {pHome}%
                      </span>
                    </div>
                    <div
                      className="h-full flex items-center justify-center text-[10px] font-bold transition-all"
                      style={{ width: `${pDraw}%`, backgroundColor: getColor(pDraw) }}
                    >
                      <span className={getTextClass(pDraw)} data-testid="text-prob-draw">
                        {pDraw}%
                      </span>
                    </div>
                    <div
                      className="h-full flex items-center justify-center rounded-r-full text-[10px] font-bold transition-all"
                      style={{ width: `${pAway}%`, backgroundColor: getColor(pAway) }}
                    >
                      <span className={getTextClass(pAway)} data-testid="text-prob-away">
                        {pAway}%
                      </span>
                    </div>
                  </div>
                </div>
              );
            })()}

            </div>

            {/* Tabs Navigation */}
            <div className="glass-card border-t-0 rounded-none border-b border-transparent px-4 bg-black/20">
                <div className="flex items-center gap-8 overflow-x-auto no-scrollbar justify-center">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={cn(
                                "py-4 text-xs font-bold uppercase tracking-widest border-b-2 transition-all duration-300 flex items-center gap-2",
                                activeTab === tab.id 
                                    ? "border-primary text-primary shadow-[0_10px_20px_-10px_rgba(34,197,94,0.5)]" 
                                    : "border-transparent text-gray-400 hover:text-white"
                            )}
                        >
                            <tab.icon className="w-4 h-4" />
                            {tab.id === 'матч' && isLive && (
                                <span className="relative flex h-2 w-2">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                                </span>
                            )}
                            <span className="hidden md:inline">{tab.label}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Content Area */}
            <div className="glass-card rounded-b-xl p-6 min-h-[500px] relative">
                {activeTab === 'матч' && (
                    <div className="space-y-6">
                        {!hasFullDetails && (
                            <div className="flex items-center justify-center py-8 gap-3">
                                <Loader2 className="w-5 h-5 animate-spin text-accent" />
                                <span className="text-sm text-gray-400">Загрузка данных матча...</span>
                            </div>
                        )}
                        {/* Match Info - Compact inline row */}
                        {(matchDetails?.venue || matchDetails?.referee || matchDetails?.extra?.round || isTennis) && (
                        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 py-2 px-3 text-[13px] text-gray-400">
                            {matchDetails?.referee && (
                              <span className="flex items-center gap-1.5">
                                <svg className="w-4 h-4 text-gray-500 shrink-0" viewBox="0 0 36 28" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                  <circle cx="12" cy="16" r="10" />
                                  <circle cx="5" cy="7" r="2.5" />
                                  <line x1="7" y1="8.5" x2="9" y2="10" />
                                  <path d="M20 10h12v8H20" />
                                  <circle cx="12" cy="16" r="3" fill="currentColor" stroke="none" />
                                </svg>
                                <span>{matchDetails.referee.name}{matchDetails.referee.country ? ` (${matchDetails.referee.country})` : ''}</span>
                              </span>
                            )}
                            {isTennis && matchDetails?.extra?.round && (
                              <span className="flex items-center gap-1.5">
                                <Trophy className="w-3.5 h-3.5 text-gray-500" />
                                <span>Раунд {matchDetails.extra.round}</span>
                              </span>
                            )}
                            {(matchDetails?.venue || isTennis) && (
                              <span className="flex items-center gap-1.5">
                                <svg className="w-4 h-4 text-gray-500 shrink-0" viewBox="0 0 32 32" fill="currentColor">
                                  <ellipse cx="16" cy="14" rx="14" ry="6" fill="none" stroke="currentColor" strokeWidth="2" />
                                  <path d="M2 14v6c0 3.3 6.3 6 14 6s14-2.7 14-6v-6" fill="none" stroke="currentColor" strokeWidth="2" />
                                  <path d="M2 20v4c0 3.3 6.3 6 14 6s14-2.7 14-6v-4" fill="none" stroke="currentColor" strokeWidth="2" />
                                  <line x1="6" y1="10" x2="6" y2="4" stroke="currentColor" strokeWidth="1.5" />
                                  <polygon points="6,4 10,3 6,2" fill="currentColor" />
                                  <line x1="26" y1="10" x2="26" y2="4" stroke="currentColor" strokeWidth="1.5" />
                                  <polygon points="26,4 22,3 26,2" fill="currentColor" />
                                  <ellipse cx="16" cy="14" rx="6" ry="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                                </svg>
                                <span>{isTennis ? 'Корт 1' : matchDetails?.venue?.name}</span>
                              </span>
                            )}
                            {!isTennis && matchDetails?.venue?.capacity && (
                              <span className="flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-gray-500" />
                                <span>{parseInt(matchDetails.venue.capacity).toLocaleString()}</span>
                              </span>
                            )}
                        </div>
                        )}

                        {/* Content Specifics */}
                        {isTennis ? (
                            <div className="glass-card rounded-xl p-6 border border-transparent">
                                <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                                    <BarChart2 className="w-5 h-5 text-primary" />
                                    Статистика матча (LIVE)
                                </h3>
                                <div className="flex justify-between text-sm font-bold text-gray-300 mb-4 px-1">
                                    <span>{matchDetails?.homeTeam?.name}</span>
                                    <span>{matchDetails?.awayTeam?.name}</span>
                                </div>
                                <div className="grid grid-cols-1 gap-6">
                                    {[
                                        { label: '1-я подача %', home: 65, away: 62, color: 'bg-blue-500' },
                                        { label: 'Выиграно на 1-й подаче %', home: 78, away: 70, color: 'bg-green-500' },
                                        { label: 'Выиграно на 2-й подаче %', home: 52, away: 48, color: 'bg-yellow-500' },
                                        { label: 'Эйсы', home: 4, away: 7, color: 'bg-purple-500', max: 15 },
                                        { label: 'Двойные ошибки', home: 2, away: 3, color: 'bg-red-500', max: 10 },
                                        { label: 'Брейк-поинты (реал.)', home: 3, away: 1, color: 'bg-orange-500', max: 5 },
                                    ].map((stat, i) => (
                                        <div key={i} className="group">
                                            <div className="flex justify-between text-xs font-bold mb-2 text-gray-400 group-hover:text-white transition-colors">
                                                <span className="text-left w-10">{stat.home}</span>
                                                <span className="uppercase tracking-wider text-center">{stat.label}</span>
                                                <span className="text-right w-10">{stat.away}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <div className="flex-1 flex justify-end">
                                                    <div className="h-2 bg-white/5 rounded-l-full w-full flex justify-end overflow-hidden">
                                                        <div style={{ width: `${stat.max ? (stat.home / stat.max) * 100 : (stat.home / (stat.home + stat.away)) * 100}%` }} className={`h-full ${stat.color} rounded-l-full shadow-[0_0_10px_rgba(255,255,255,0.1)]`}></div>
                                                    </div>
                                                </div>
                                                <div className="flex-1 flex justify-start">
                                                    <div className="h-2 bg-white/5 rounded-r-full w-full overflow-hidden">
                                                        <div style={{ width: `${stat.max ? (stat.away / stat.max) * 100 : (stat.away / (stat.home + stat.away)) * 100}%` }} className={`h-full ${stat.color === 'bg-red-600' ? 'bg-red-600' : 'bg-gray-600'} opacity-70 rounded-r-full`}></div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            /* Football Timeline - Dynamic from API */
                            <>
                                {/* Match Events from API */}
                                {matchDetails?.events && matchDetails.events.length > 0 ? (
                                <div className="glass-card rounded-xl border border-transparent overflow-hidden">
                                    {(() => {
                                        const homeName = typeof matchDetails.homeTeam === 'string' ? matchDetails.homeTeam : (matchDetails.homeTeam?.name || '');
                                        const awayName = typeof matchDetails.awayTeam === 'string' ? matchDetails.awayTeam : (matchDetails.awayTeam?.name || '');
                                        let runningHome = 0;
                                        let runningAway = 0;
                                        let currentHalf = 0;
                                        const elements: JSX.Element[] = [];

                                        const escHome = homeName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                                        const escAway = awayName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                                        const apiHome = (matchDetails as any).apiHomeTeam || '';
                                        const apiAway = (matchDetails as any).apiAwayTeam || '';

                                        const stripAllParens = (s: string) => {
                                            let prev = '';
                                            while (prev !== s) {
                                                prev = s;
                                                s = s.replace(/\([^()]*\)/g, ' ');
                                            }
                                            s = s.replace(/\([^)]*$/g, '');
                                            s = s.replace(/^[^(]*\)/g, '');
                                            return s.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
                                        };

                                        const buildTeamPatterns = () => {
                                            const names = [homeName, awayName, apiHome, apiAway].filter(Boolean);
                                            const parts: string[] = [];
                                            for (const n of names) {
                                                parts.push(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
                                                const words = n.split(/\s+/).filter((w: string) => w.length > 2);
                                                for (const w of words) {
                                                    parts.push(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
                                                }
                                            }
                                            return parts;
                                        };
                                        const teamPatterns = buildTeamPatterns();

                                        const stripTeamNames = (s: string) => {
                                            let result = s;
                                            for (const pat of teamPatterns) {
                                                result = result.replace(new RegExp(pat, 'gi'), '');
                                            }
                                            return result
                                                .replace(/\(\s*\)/g, '')
                                                .replace(/^\s*\)\s*/, '')
                                                .replace(/\(\s*$/g, '')
                                                .replace(/\(\s*-?\s*\)/g, '')
                                                .replace(/^\s*[-~]\s*/, '')
                                                .replace(/\s*[-~]\s*$/, '')
                                                .trim();
                                        };

                                        const BallIcon = () => (
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="shrink-0">
                                                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" fill="none" />
                                                <polygon points="12,6 15,9 15,14 12,17 9,14 9,9" stroke="currentColor" strokeWidth="1.5" fill="none" />
                                                <line x1="12" y1="2" x2="12" y2="6" stroke="currentColor" strokeWidth="1.5" />
                                                <line x1="22" y1="12" x2="15" y2="9" stroke="currentColor" strokeWidth="1.5" />
                                                <line x1="19" y1="19" x2="15" y2="14" stroke="currentColor" strokeWidth="1.5" />
                                                <line x1="5" y1="19" x2="9" y2="14" stroke="currentColor" strokeWidth="1.5" />
                                                <line x1="2" y1="12" x2="9" y2="9" stroke="currentColor" strokeWidth="1.5" />
                                            </svg>
                                        );

                                        const SubIcon = ({ direction }: { direction: 'in' | 'out' }) => (
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" className="shrink-0">
                                                <path d="M21 2v6h-6" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                <path d="M3 12a9 9 0 0 1 15.36-6.36L21 8" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                <path d="M3 22v-6h6" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                                <path d="M21 12a9 9 0 0 1-15.36 6.36L3 16" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                            </svg>
                                        );

                                        matchDetails.events.forEach((event, i) => {
                                            const text = event.text || '';
                                            const lowerText = text.toLowerCase();

                                            const isAssistEvent = lowerText.includes('голевая передача') || lowerText.includes('assist');
                                            const isGoal = !isAssistEvent && ((lowerText.includes('гол') && !lowerText.includes('автогол') && !lowerText.includes('пенальти забит')) || lowerText.includes('гол с пенальти'));
                                            const isPenaltyGoal = isGoal && (lowerText.includes('пенальти') || lowerText.includes('пеналти') || lowerText.includes('penalty'));
                                            const isOwnGoal = lowerText.includes('автогол');
                                            const isYellow = lowerText.includes('жёлтая карточка') || lowerText.includes('2-я жёлтая');
                                            const isSecondYellow = lowerText.includes('2-я жёлтая');
                                            const isRed = lowerText.includes('красная карточка');
                                            const isSub = lowerText.includes('замена');
                                            const isCorner = lowerText.includes('угловой');
                                            const isRaceToCorners = lowerText.includes('гонка до') && lowerText.includes('угловых');
                                            const isHalfTime = lowerText.includes('счёт после 1-го тайма');
                                            const isFullTime = lowerText.includes('конец матча') || lowerText.includes('итоговый счёт') || lowerText.includes('score after конец матча');
                                            const isPenaltyShootout = lowerText.includes('пенальти') && (lowerText.includes('score') || lowerText.includes('miss') || lowerText.includes('забит') || lowerText.includes('не забит'));
                                            const isPenaltyResult = (lowerText.includes('win') || lowerText.includes('победа')) && (lowerText.includes('penalties') || lowerText.includes('пенальти'));

                                            if (isRaceToCorners) return;

                                            const isSignificantEvent = isGoal || isOwnGoal || isYellow || isRed || isSub || isHalfTime || isFullTime || isPenaltyShootout || isPenaltyResult;
                                            if (!isSignificantEvent) return;

                                            const minuteMatch = text.match(/^(\d+(?:\s*\+\s*\d+)?)'/);
                                            const minute = minuteMatch ? minuteMatch[1].replace(/\s/g, '') + "'" : '';
                                            const minuteNum = minuteMatch ? parseInt(minuteMatch[1]) : 0;

                                            if (isHalfTime) {
                                                currentHalf = 2;
                                                const ht = matchDetails.halfTimeScore;
                                                const halfScore = ht ? `${ht.home} - ${ht.away}` : `${runningHome} - ${runningAway}`;
                                                elements.push(
                                                    <div key={`half-2-header`} className="flex items-center px-4 py-2.5 bg-white/[0.04] border-y border-transparent" data-testid="event-half-2">
                                                        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider shrink-0">2-й тайм</span>
                                                        <span className="flex-1 text-center text-[11px] font-bold text-primary">{halfScore}</span>
                                                    </div>
                                                );
                                                return;
                                            }
                                            if (isFullTime || isPenaltyResult) {
                                                const ftHome = matchDetails.homeScore ?? runningHome;
                                                const ftAway = matchDetails.awayScore ?? runningAway;
                                                const label = isPenaltyResult ? 'Пенальти' : 'Итог';
                                                elements.push(
                                                    <div key={event.id || `ft-${i}`} className="flex items-center px-4 py-2.5 bg-white/[0.04] border-y border-transparent" data-testid={`event-row-${i}`}>
                                                        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider shrink-0">{label}</span>
                                                        <span className="flex-1 text-center text-[11px] font-bold text-primary">{ftHome} - {ftAway}</span>
                                                    </div>
                                                );
                                                return;
                                            }

                                            if (currentHalf === 0 && minuteNum > 0) {
                                                currentHalf = 1;
                                                elements.push(
                                                    <div key="half-1-auto" className="flex items-center px-4 py-2.5 bg-white/[0.04] border-b border-transparent" data-testid="event-half-1">
                                                        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">1-й тайм</span>
                                                    </div>
                                                );
                                            }
                                            if (currentHalf === 1 && minuteNum > 45) {
                                                currentHalf = 2;
                                                elements.push(
                                                    <div key="half-2-auto" className="flex items-center px-4 py-2.5 bg-white/[0.04] border-y border-transparent" data-testid="event-half-2-auto">
                                                        <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider shrink-0">2-й тайм</span>
                                                        <span className="flex-1 text-center text-[11px] font-bold text-primary">{runningHome} - {runningAway}</span>
                                                    </div>
                                                );
                                            }

                                            const isCenterEvent = isPenaltyShootout;

                                            const detectTeamSide = (forGoal = false): 'home' | 'away' | 'center' => {
                                                if (isCenterEvent) return 'center';
                                                if (event.team === 'home') return 'home';
                                                if (event.team === 'away') return 'away';

                                                if (matchDetails?.lineup) {
                                                    const pid = event.scorerPlayerId || event.assistPlayerId;
                                                    if (pid) {
                                                        const allHomePlayers = [...(matchDetails.lineup.home?.starting || []), ...(matchDetails.lineup.home?.substitutes || [])];
                                                        const allAwayPlayers = [...(matchDetails.lineup.away?.starting || []), ...(matchDetails.lineup.away?.substitutes || [])];
                                                        if (allHomePlayers.some(p => p.id === pid)) return 'home';
                                                        if (allAwayPlayers.some(p => p.id === pid)) return 'away';
                                                    }
                                                }

                                                const fuzzyMatch = (haystack: string, needle: string) => {
                                                    if (!needle || needle.length < 3) return false;
                                                    if (haystack.includes(needle)) return true;
                                                    const words = needle.split(/\s+/);
                                                    return words.some(w => w.length >= 3 && haystack.includes(w));
                                                };
                                                const homeFound = fuzzyMatch(text, homeName) || (apiHome && fuzzyMatch(text, apiHome));
                                                const awayFound = fuzzyMatch(text, awayName) || (apiAway && fuzzyMatch(text, apiAway));
                                                if (homeFound && !awayFound) return 'home';
                                                if (awayFound && !homeFound) return 'away';

                                                if (matchDetails?.lineup) {
                                                    const scorerName = event.scorer || '';
                                                    if (scorerName) {
                                                        const inHome = findPlayerByName(scorerName, 'home');
                                                        const inAway = findPlayerByName(scorerName, 'away');
                                                        if (inHome && !inAway) return 'home';
                                                        if (inAway && !inHome) return 'away';
                                                    }
                                                    if (!forGoal) {
                                                        const nameFromText = text
                                                            .replace(/^\d+(?:\s*\+\s*\d+)?'?\s*[-~]?\s*/, '')
                                                            .replace(/(?:Гол|Автогол|Жёлтая карточка|Красная карточка|2-я жёлтая карточка|Замена|Угловой)\s*/gi, '')
                                                            .replace(/\(.*?\)/g, '')
                                                            .replace(/\d+\s*-\s*\d+/g, '')
                                                            .trim().split(/\s{2,}/)[0]?.trim();
                                                        if (nameFromText && nameFromText.length >= 3) {
                                                            const inHome = findPlayerByName(nameFromText, 'home');
                                                            const inAway = findPlayerByName(nameFromText, 'away');
                                                            if (inHome && !inAway) return 'home';
                                                            if (inAway && !inHome) return 'away';
                                                        }
                                                    }
                                                }

                                                return 'center';
                                            };

                                            const cleanText = text
                                                .replace(/^\d+(?:\s*\+\s*\d+)?'?\s*[-~]?\s*/, '')
                                                .replace(/~\s*/g, '')
                                                .trim();

                                            let mainName = '';
                                            let secondaryName = '';
                                            if (isGoal || isOwnGoal) {
                                                if (event.scorer) {
                                                    mainName = event.scorer.replace(/\s*Пенал[ьъ]?ти\s*/gi, ' ').replace(/\s*Penalty\s*/gi, ' ').trim();
                                                    secondaryName = event.assist || '';
                                                } else {
                                                    const extractName = (s: string) => {
                                                        s = stripAllParens(s);
                                                        s = stripTeamNames(s);
                                                        s = s
                                                            .replace(/Гол с пенальти/gi, ' ')
                                                            .replace(/Пенал[ьъ]?ти/gi, ' ')
                                                            .replace(/Penalty/gi, ' ')
                                                            .replace(/Автогол/gi, ' ')
                                                            .replace(/Голевая передача/gi, ' ')
                                                            .replace(/евая передача/gi, ' ')
                                                            .replace(/Удар(?:овой|ом)?\s*(?:головой|в створ|мимо)?/gi, ' ')
                                                            .replace(/Левая нога/gi, ' ')
                                                            .replace(/Правая нога/gi, ' ')
                                                            .replace(/Пас:?\s*/gi, ' ')
                                                            .replace(/Гол/gi, ' ')
                                                            .replace(/\b\d+\s*-\s*\d+\b/g, ' ')
                                                            .replace(/[-~()[\]]/g, ' ')
                                                            .replace(/\s+/g, ' ')
                                                            .trim();
                                                        return s;
                                                    };
                                                    let scorerName = '';
                                                    let assistName = '';
                                                    const pasMatch = cleanText.match(/^(.+?)\(Пас:\s*(.+)/i);
                                                    if (pasMatch) {
                                                        scorerName = extractName(pasMatch[1]);
                                                        assistName = extractName(pasMatch[2]);
                                                    } else {
                                                        const fullClean = extractName(cleanText);
                                                        const parts = fullClean.split(/\s{2,}/).filter(Boolean);
                                                        scorerName = parts[0] || fullClean;
                                                        if (parts.length >= 2) assistName = parts[1];
                                                    }
                                                    mainName = scorerName;
                                                    secondaryName = assistName;
                                                }
                                            } else if (isYellow || isRed) {
                                                let cardText = cleanText
                                                    .replace(/(?:2-я жёлтая карточка|Жёлтая карточка|Красная карточка)\s*/i, '');
                                                cardText = stripAllParens(cardText);
                                                cardText = stripTeamNames(cardText);
                                                cardText = cardText
                                                    .replace(/[-~]/g, ' ')
                                                    .replace(/\s+/g, ' ')
                                                    .trim();
                                                mainName = cardText;
                                            } else if (isSub) {
                                                const raw = stripTeamNames(stripAllParens(cleanText
                                                    .replace(/Замена\s*/i, '')))
                                                    .replace(/[-~]/g, ' ')
                                                    .replace(/\s+/g, ' ')
                                                    .trim();
                                                const words = raw.split(/\s+/).filter(Boolean);
                                                if (words.length >= 2) {
                                                    mainName = words[0];
                                                    secondaryName = words.slice(1).join(' ');
                                                } else {
                                                    mainName = raw;
                                                }
                                            } else if (isPenaltyShootout) {
                                                mainName = cleanText;
                                            }

                                            const cleanParens = (s: string) => s
                                                .replace(/^\d+(?:\s*\+\s*\d+)?'\s*[-~]?\s*/, '')
                                                .replace(/\(\s*\)/g, '')
                                                .replace(/\[\s*\]/g, '')
                                                .replace(/\s*\(\s*-?\s*\)\s*/g, '')
                                                .replace(/\(\s*-\s*\)/g, '')
                                                .replace(/^\s*[\)\]]\s*/, '')
                                                .replace(/\s*[\)\]]\s*$/, '')
                                                .replace(/^\s*[\(\[]\s*$/, '')
                                                .replace(/\)\s*\]/g, '')
                                                .replace(/\[\s*\(/g, '')
                                                .replace(/^\s*[-~]\s*/, '')
                                                .replace(/\s*[-~]\s*$/, '')
                                                .trim();

                                            if (mainName) {
                                                mainName = cleanParens(mainName);
                                            }
                                            if (secondaryName) {
                                                secondaryName = cleanParens(secondaryName);
                                            }

                                            if (event.scorerPlayerId && mainName) {
                                                const resolvedPlayer = findPlayerById(event.scorerPlayerId);
                                                if (resolvedPlayer) {
                                                    mainName = resolvedPlayer.player.name;
                                                }
                                            }
                                            if (event.assistPlayerId && secondaryName) {
                                                const resolvedAssist = findPlayerById(event.assistPlayerId);
                                                if (resolvedAssist) {
                                                    secondaryName = resolvedAssist.player.name;
                                                }
                                            }

                                            let detectedSide: 'home' | 'away' | 'center' = 'center';

                                            if (isGoal || isOwnGoal) {
                                                detectedSide = detectTeamSide(true);
                                                if (detectedSide === 'center' && mainName && matchDetails?.lineup) {
                                                    const inHome = findPlayerByName(mainName, 'home');
                                                    const inAway = findPlayerByName(mainName, 'away');
                                                    if (inHome && !inAway) detectedSide = 'home';
                                                    else if (inAway && !inHome) detectedSide = 'away';
                                                }
                                                if (detectedSide === 'center') {
                                                    const scoreMatch = text.match(/\b(\d+)\s*[-:]\s*(\d+)\b/);
                                                    if (scoreMatch) {
                                                        const s1 = parseInt(scoreMatch[1]);
                                                        const s2 = parseInt(scoreMatch[2]);
                                                        const homeUpNormal = s1 === runningHome + 1 && s2 === runningAway;
                                                        const awayUpNormal = s1 === runningHome && s2 === runningAway + 1;
                                                        const homeUpReversed = s2 === runningHome + 1 && s1 === runningAway;
                                                        const awayUpReversed = s2 === runningHome && s1 === runningAway + 1;
                                                        if (homeUpNormal && !awayUpNormal) {
                                                            detectedSide = isOwnGoal ? 'away' : 'home';
                                                        } else if (awayUpNormal && !homeUpNormal) {
                                                            detectedSide = isOwnGoal ? 'home' : 'away';
                                                        } else if (awayUpReversed && !homeUpReversed) {
                                                            detectedSide = isOwnGoal ? 'home' : 'away';
                                                        } else if (homeUpReversed && !awayUpReversed) {
                                                            detectedSide = isOwnGoal ? 'away' : 'home';
                                                        } else {
                                                            const finalHome = matchDetails?.homeScore ?? 0;
                                                            const finalAway = matchDetails?.awayScore ?? 0;
                                                            const remainingHomeGoals = finalHome - runningHome;
                                                            const remainingAwayGoals = finalAway - runningAway;
                                                            if (remainingAwayGoals > 0 && remainingHomeGoals <= 0) {
                                                                detectedSide = isOwnGoal ? 'home' : 'away';
                                                            } else if (remainingHomeGoals > 0 && remainingAwayGoals <= 0) {
                                                                detectedSide = isOwnGoal ? 'away' : 'home';
                                                            }
                                                        }
                                                    }
                                                }
                                                if (isOwnGoal) {
                                                    if (detectedSide === 'home') runningAway++;
                                                    else runningHome++;
                                                } else {
                                                    if (detectedSide === 'home') runningHome++;
                                                    else runningAway++;
                                                }
                                            } else {
                                                detectedSide = detectTeamSide();
                                                if (detectedSide === 'center' && mainName && matchDetails?.lineup) {
                                                    const inHome = findPlayerByName(mainName, 'home');
                                                    const inAway = findPlayerByName(mainName, 'away');
                                                    if (inHome && !inAway) detectedSide = 'home';
                                                    else if (inAway && !inHome) detectedSide = 'away';
                                                }
                                            }
                                            const side = detectedSide;

                                            const showScore = isGoal || isOwnGoal;
                                            const scoreStr = showScore ? `${runningHome} - ${runningAway}` : '';

                                            const renderIcon = () => {
                                                if (isGoal || isOwnGoal) return <BallIcon />;
                                                if (isSecondYellow) return (
                                                    <div className="relative w-[18px] h-[15px] shrink-0">
                                                        <div className="absolute left-0 top-0 w-[10px] h-[15px] rounded-[1.5px] bg-yellow-400" />
                                                        <div className="absolute left-[6px] top-0 w-[10px] h-[15px] rounded-[1.5px] bg-red-500" />
                                                    </div>
                                                );
                                                if (isRed) return <div className="w-[11px] h-[15px] rounded-[1.5px] bg-red-500 shrink-0" />;
                                                if (isYellow) return <div className="w-[11px] h-[15px] rounded-[1.5px] bg-yellow-400 shrink-0" />;
                                                if (isSub) return <SubIcon direction="in" />;
                                                if (isCorner) return (
                                                    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" className="shrink-0">
                                                        <path d="M2 18 L2 6" stroke="#6b7280" strokeWidth="2" strokeLinecap="round" />
                                                        <path d="M2 18 L14 18" stroke="#6b7280" strokeWidth="2" strokeLinecap="round" />
                                                        <path d="M2 12 Q8 12 8 6" stroke="#6b7280" strokeWidth="1.5" fill="none" />
                                                    </svg>
                                                );
                                                return null;
                                            };

                                            if (isPenaltyShootout) {
                                                elements.push(
                                                    <div key={event.id || i} className="flex items-center px-4 py-2.5 border-b border-transparent" data-testid={`event-row-${i}`}>
                                                        <div className="flex-1 text-center">
                                                            <span className="text-xs text-gray-400">{mainName}</span>
                                                        </div>
                                                    </div>
                                                );
                                                return;
                                            }

                                            const isGoalEvent = isGoal || isOwnGoal;
                                            const assistText = secondaryName ? `(${secondaryName})` : '';

                                            const hasLineup = !!(matchDetails?.lineup);
                                            const evSide = event.team === 'home' ? 'home' as const : event.team === 'away' ? 'away' as const : undefined;
                                            const ClickableName = ({ name, className }: { name: string; className: string }) => {
                                                if (hasLineup) {
                                                    return <span className={cn(className, "cursor-pointer hover:underline hover:text-blue-300 transition-colors")} onClick={(e) => { e.stopPropagation(); handlePlayerClick(name, evSide, event.scorerOriginal, event.scorerPlayerId); }} data-testid={`player-link-${name}`}>{name}</span>;
                                                }
                                                return <span className={className}>{name}</span>;
                                            };
                                            const ClickableAssist = ({ name }: { name: string }) => {
                                                if (hasLineup) {
                                                    return <span className="text-sm text-gray-500 cursor-pointer hover:underline hover:text-blue-300 transition-colors" onClick={(e) => { e.stopPropagation(); handlePlayerClick(name, evSide, event.assistOriginal, event.assistPlayerId); }}>({name})</span>;
                                                }
                                                return <span className="text-sm text-gray-500">({name})</span>;
                                            };

                                            if (side === 'home') {
                                                elements.push(
                                                    <div key={event.id || i} className="flex items-center w-full px-3 py-2.5 border-b border-transparent hover:bg-white/[0.02] transition-colors" data-testid={`event-row-${i}`}>
                                                        <span className="text-[13px] text-gray-500 font-medium w-10 shrink-0 tabular-nums">{minute}</span>
                                                        <div className="flex items-center gap-1.5">
                                                            {renderIcon()}
                                                            {scoreStr && <span className="text-sm font-bold text-gray-200 tabular-nums">{scoreStr}</span>}
                                                            {mainName && <ClickableName name={mainName} className="text-sm font-bold text-gray-100 ml-1" />}
                                                            {isPenaltyGoal && <span className="text-[10px] text-yellow-500/80 font-semibold uppercase tracking-wider ml-1">пен</span>}
                                                            {isGoalEvent && secondaryName && <ClickableAssist name={secondaryName} />}
                                                            {!isGoalEvent && secondaryName && isSub && (
                                                                <span className="text-sm text-gray-500">↔ <ClickableName name={secondaryName} className="text-sm text-gray-500 inline" /></span>
                                                            )}
                                                            {!isGoalEvent && secondaryName && !isSub && <ClickableName name={secondaryName} className="text-sm text-gray-500" />}
                                                        </div>
                                                    </div>
                                                );
                                            } else {
                                                elements.push(
                                                    <div key={event.id || i} className="flex items-center w-full px-3 py-2.5 border-b border-transparent hover:bg-white/[0.02] transition-colors" data-testid={`event-row-${i}`}>
                                                        <div className="flex items-center gap-1.5 ml-auto">
                                                            {!isGoalEvent && secondaryName && isSub && (
                                                                <span className="text-sm text-gray-500"><ClickableName name={secondaryName} className="text-sm text-gray-500 inline" /> ↔</span>
                                                            )}
                                                            {!isGoalEvent && secondaryName && !isSub && <ClickableName name={secondaryName} className="text-sm text-gray-500" />}
                                                            {isGoalEvent && secondaryName && <ClickableAssist name={secondaryName} />}
                                                            {isPenaltyGoal && <span className="text-[10px] text-yellow-500/80 font-semibold uppercase tracking-wider mr-1">пен</span>}
                                                            {mainName && <ClickableName name={mainName} className="text-sm font-bold text-gray-100" />}
                                                            {scoreStr && <span className="text-sm font-bold text-gray-200 tabular-nums">{scoreStr}</span>}
                                                            {renderIcon()}
                                                        </div>
                                                        <span className="text-[13px] text-gray-500 font-medium w-10 text-right shrink-0 tabular-nums ml-1.5">{minute}</span>
                                                    </div>
                                                );
                                            }
                                        });

                                        return elements;
                                    })()}
                                </div>
                                ) : hasFullDetails ? (
                                    <div className="text-center py-8 text-gray-500">
                                        <Activity className="w-8 h-8 mx-auto mb-2 opacity-50" />
                                        <p className="text-sm">Нет событий для отображения</p>
                                    </div>
                                ) : null}

                                {/* Match Stats in Match Tab - Dynamic from API */}
                                {(() => {
                                  const st = matchDetails?.stats as any;
                                  const statistics = matchDetails?.statistics as any;
                                  const hasAnyStats = (st && Object.values(st).some(Boolean)) || (statistics && Object.values(statistics).some(Boolean));
                                  return hasAnyStats;
                                })() && (
                                <div className="glass-card rounded-xl p-6 border border-transparent mt-8">
                                    <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
                                        <BarChart2 className="w-5 h-5 text-primary" />
                                        Статистика матча
                                    </h3>
                                    <div className="flex justify-between text-sm font-bold text-gray-300 mb-4 px-1">
                                        <span data-testid="text-stats-home-team">{matchDetails?.homeTeam?.name}</span>
                                        <span data-testid="text-stats-away-team">{matchDetails?.awayTeam?.name}</span>
                                    </div>
                                    <div className="grid grid-cols-1 gap-6">
                                       {(() => {
                                         const st = matchDetails?.stats as any;
                                         const statistics = matchDetails?.statistics as any;
                                         const v = (val: any): { home: number; away: number } | null => {
                                           if (!val) return null;
                                           if (Array.isArray(val)) return { home: parseInt(val[0]) || 0, away: parseInt(val[1]) || 0 };
                                           if (typeof val === 'object' && ('home' in val || 'away' in val)) return { home: Number(val.home) || 0, away: Number(val.away) || 0 };
                                           return null;
                                         };
                                         const ld = matchDetails?.liveData as any;
                                         const statsArray = [
                                           (v(ld?.possession)) && { label: 'Владение мячом', ...v(ld?.possession)!, color: 'bg-emerald-500', isPercent: true },
                                           (v(st?.onTarget) || v(statistics?.shotsOnTarget)) && { label: 'Удары в створ', ...(v(st?.onTarget) || v(statistics?.shotsOnTarget))!, color: 'bg-green-500' },
                                           (v(st?.offTarget) || v(statistics?.shotsOffTarget)) && { label: 'Удары мимо', ...(v(st?.offTarget) || v(statistics?.shotsOffTarget))!, color: 'bg-gray-500' },
                                           (v(st?.corners) || v(ld?.corners)) && { label: 'Угловые', ...(v(st?.corners) || v(ld?.corners))!, color: 'bg-cyan-500' },
                                           (v(st?.offsides) || v(ld?.offsides)) && { label: 'Офсайды', ...(v(st?.offsides) || v(ld?.offsides))!, color: 'bg-purple-500' },
                                           (v(st?.fouls) || v(ld?.fouls)) && { label: 'Фолы', ...(v(st?.fouls) || v(ld?.fouls))!, color: 'bg-amber-600' },
                                           (v(st?.goalAttempts) || v(ld?.goalAttempts)) && { label: 'Удары по воротам', ...(v(st?.goalAttempts) || v(ld?.goalAttempts))!, color: 'bg-indigo-500' },
                                           (v(st?.saves) || v(ld?.saves)) && { label: 'Сейвы', ...(v(st?.saves) || v(ld?.saves))!, color: 'bg-teal-500' },
                                           (v(st?.attacks) || v(statistics?.attacks)) && { label: 'Атаки', ...(v(st?.attacks) || v(statistics?.attacks))!, color: 'bg-blue-500' },
                                           (v(st?.dangerousAttacks) || v(statistics?.dangerousAttacks)) && { label: 'Опасные атаки', ...(v(st?.dangerousAttacks) || v(statistics?.dangerousAttacks))!, color: 'bg-orange-500' },
                                           (v(st?.yellowCards) || v(ld?.yellowCards)) && { label: 'Жёлтые карточки', ...(v(st?.yellowCards) || v(ld?.yellowCards))!, color: 'bg-yellow-400' },
                                           (v(st?.redCards) || v(ld?.redCards)) && { label: 'Красные карточки', ...(v(st?.redCards) || v(ld?.redCards))!, color: 'bg-red-500' },
                                         ].filter(Boolean) as { label: string; home: number; away: number; color: string; isPercent?: boolean }[];

                                         return statsArray.map((stat, i) => {
                                           if (!stat) return null;
                                           const homeColor = stat.home >= stat.away ? 'bg-green-500' : 'bg-red-500';
                                           const awayColor = stat.away >= stat.home ? 'bg-green-500' : 'bg-red-500';
                                           return (
                                           <div key={i} className="group">
                                              <div className="flex justify-between text-xs font-bold mb-2 text-gray-400 group-hover:text-white transition-colors">
                                                 <span className="text-left w-10 text-white">{stat.home}{stat.isPercent ? '%' : ''}</span>
                                                 <span className="uppercase tracking-wider text-center">{stat.label}</span>
                                                 <span className="text-right w-10 text-white">{stat.away}{stat.isPercent ? '%' : ''}</span>
                                              </div>
                                              <div className="flex items-center gap-2">
                                                 <div className="flex-1 flex justify-end">
                                                    <div className="h-2 bg-white/5 rounded-l-full w-full flex justify-end overflow-hidden">
                                                       <div style={{ width: `${stat.home + stat.away > 0 ? (stat.home / (stat.home + stat.away)) * 100 : 50}%` }} className={`h-full ${homeColor} rounded-l-full shadow-[0_0_10px_rgba(255,255,255,0.1)]`}></div>
                                                    </div>
                                                 </div>
                                                 <div className="flex-1 flex justify-start">
                                                    <div className="h-2 bg-white/5 rounded-r-full w-full overflow-hidden">
                                                       <div style={{ width: `${stat.home + stat.away > 0 ? (stat.away / (stat.home + stat.away)) * 100 : 50}%` }} className={`h-full ${awayColor} rounded-r-full`}></div>
                                                    </div>
                                                 </div>
                                              </div>
                                           </div>
                                           );
                                         });
                                       })()}
                                    </div>
                                </div>
                                )}
                            </>
                        )}
                    </div>
                )}

                {activeTab === 'кэфы' && (
                    <div className="space-y-0">
                        {oddsLoading && (
                          <div className="flex justify-center py-12">
                            <Loader2 className="w-6 h-6 animate-spin text-gray-500" />
                          </div>
                        )}

                        {oddsError && !oddsLoading && (
                          <div className="text-center py-12 text-gray-500 text-sm">
                            <div className="mb-3">Не удалось загрузить данные</div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => matchId && fetchOdds(matchId)}
                              className="text-xs"
                            >
                              Повторить загрузку
                            </Button>
                          </div>
                        )}

                        {!oddsLoading && !oddsError && oddsData?.bookmakers?.length > 0 && (() => {
                          const bks = oddsData.bookmakers;
                          const validBks = bks.filter((b: any) => b.home && b.away && b.home >= 1.01 && b.away >= 1.01);
                          const hasDraw = validBks.some((b: any) => b.draw && b.draw >= 1.01);
                          const homeName = match.homeTeam?.name || 'Хозяева';
                          const awayName = match.awayTeam?.name || 'Гости';

                          const bestHome = validBks.reduce((best: any, b: any) => (!best || b.home > best.home) ? b : best, null);
                          const bestDraw = hasDraw ? validBks.filter((b: any) => b.draw).reduce((best: any, b: any) => (!best || b.draw > best.draw) ? b : best, null) : null;
                          const bestAway = validBks.reduce((best: any, b: any) => (!best || b.away > best.away) ? b : best, null);

                          const totBks = bks.filter((b: any) => b.over && b.under && b.totalLine);
                          const hcpBks = bks.filter((b: any) => b.handicapHome && b.handicapAway && b.handicap);

                          const toggleOddsSection = (key: string) => setExpandedOdds(prev => ({ ...prev, [key]: !prev[key] }));

                          const OddsSectionHeader = ({ title, open, onToggle }: { title: string; open: boolean; onToggle: () => void }) => (
                            <button onClick={onToggle} className="w-full flex items-center justify-between px-4 py-2.5 bg-gradient-to-r from-[#1a2a35] via-[#182230] to-[#151d28] hover:from-[#1e3040] hover:via-[#1c2836] hover:to-[#19212e] transition-colors cursor-pointer border-b border-transparent">
                              <span className="text-[13px] font-bold text-white">{title}</span>
                              <div className="flex items-center gap-2">
                                {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                              </div>
                            </button>
                          );

                          const filteredHome = filterOddsOutliers(validBks.filter((b: any) => b.home >= 1.01), 'home');
                          const filteredAway = filterOddsOutliers(validBks.filter((b: any) => b.away >= 1.01), 'away');
                          const filteredDraw = hasDraw ? filterOddsOutliers(validBks.filter((b: any) => b.draw && b.draw >= 1.01), 'draw') : [];
                          const filteredBkNames = new Set([
                            ...filteredHome.map((b: any) => b.name),
                            ...filteredAway.map((b: any) => b.name),
                            ...filteredDraw.map((b: any) => b.name),
                          ]);
                          const filteredBks = validBks.filter((b: any) => filteredBkNames.has(b.name));

                          const bestHomeF = getBestFilteredOdds(validBks, 'home');
                          const bestDrawF = hasDraw ? getBestFilteredOdds(validBks.filter((b: any) => b.draw), 'draw') : null;
                          const bestAwayF = getBestFilteredOdds(validBks, 'away');

                          return (
                          <div>
                            <OddsSectionHeader title="Результат матча" open={expandedOdds['result'] !== false} onToggle={() => toggleOddsSection('result')} />
                            {expandedOdds['result'] !== false && (
                              <div className="bg-[#1a2332]">
                                <div className={cn("grid text-[11px] text-gray-400 bg-[#141c27] border-b border-transparent", hasDraw ? "grid-cols-[1fr_1fr_1fr_36px]" : "grid-cols-[1fr_1fr_36px]")}>
                                  <div className="py-2.5 text-center font-bold">{homeName}</div>
                                  {hasDraw && <div className="py-2.5 text-center font-bold">Ничья</div>}
                                  <div className="py-2.5 text-center font-bold">{awayName}</div>
                                  <div />
                                </div>
                                <div className={cn("grid border-b border-transparent", hasDraw ? "grid-cols-[1fr_1fr_1fr_36px]" : "grid-cols-[1fr_1fr_36px]")}>
                                  {bestHomeF && <OddsCell odds={bestHomeF.home} bookmaker={bestHomeF.name || 'N/A'} />}
                                  {hasDraw && bestDrawF && <OddsCell odds={bestDrawF.draw} bookmaker={bestDrawF.name || 'N/A'} />}
                                  {bestAwayF && <OddsCell odds={bestAwayF.away} bookmaker={bestAwayF.name || 'N/A'} />}
                                  <button onClick={() => toggleOddsSection('result_all')} className="flex items-center justify-center hover:opacity-70" data-testid="btn-expand-result">
                                    {expandedOdds['result_all'] ? <Minus className="w-3 h-3 text-gray-500" /> : <Plus className="w-3 h-3 text-gray-500" />}
                                  </button>
                                </div>
                                {expandedOdds['result_all'] && (() => {
                                  const sortedHome = [...filteredBks].sort((a: any, b: any) => b.home - a.home);
                                  const sortedDraw = hasDraw ? [...filteredBks].filter((b: any) => b.draw).sort((a: any, b: any) => b.draw - a.draw) : [];
                                  const sortedAway = [...filteredBks].sort((a: any, b: any) => b.away - a.away);
                                  const maxRows = Math.max(sortedHome.length, sortedDraw.length, sortedAway.length);
                                  return Array.from({ length: maxRows }, (_, i) => (
                                    <div key={i} className={cn("grid border-b border-transparent last:border-0 bg-[#1e2a3a]", hasDraw ? "grid-cols-[1fr_1fr_1fr_36px]" : "grid-cols-[1fr_1fr_36px]")} data-testid={`odds-row-result-${i}`}>
                                      {sortedHome[i] ? <OddsCell odds={sortedHome[i].home} bookmaker={sortedHome[i].name || 'N/A'} /> : <div />}
                                      {hasDraw && (sortedDraw[i] ? <OddsCell odds={sortedDraw[i].draw} bookmaker={sortedDraw[i].name || 'N/A'} /> : <div />)}
                                      {sortedAway[i] ? <OddsCell odds={sortedAway[i].away} bookmaker={sortedAway[i].name || 'N/A'} /> : <div />}
                                      <div />
                                    </div>
                                  ));
                                })()}
                              </div>
                            )}

                            {hasDraw && (() => {
                              const dcBks = validBks.filter((b: any) => b.draw);
                              const dcData = dcBks.map((b: any) => ({
                                name: b.name || 'N/A',
                                dc1x: 1/(1/b.home + 1/b.draw),
                                dcx2: 1/(1/b.draw + 1/b.away),
                                dc12: 1/(1/b.home + 1/b.away),
                              }));
                              const filteredDcData = filterOddsOutliers(dcData, 'dc1x');
                              const best1xF = dcData.length ? dcData.reduce((best: any, b: any) => (!best || b.dc1x > best.dc1x) ? b : best, null) : null;
                              const bestX2F = dcData.length ? dcData.reduce((best: any, b: any) => (!best || b.dcx2 > best.dcx2) ? b : best, null) : null;
                              const best12F = dcData.length ? dcData.reduce((best: any, b: any) => (!best || b.dc12 > best.dc12) ? b : best, null) : null;
                              return (
                              <>
                                <OddsSectionHeader title="Двойной шанс" open={!!expandedOdds['dc_open']} onToggle={() => toggleOddsSection('dc_open')} />
                                {expandedOdds['dc_open'] && (
                                  <div className="bg-[#1a2332]">
                                    <div className="grid grid-cols-[1fr_1fr_1fr_36px] text-[11px] text-gray-400 bg-[#141c27] border-b border-transparent">
                                      <div className="py-2.5 text-center font-bold">1X</div>
                                      <div className="py-2.5 text-center font-bold">X2</div>
                                      <div className="py-2.5 text-center font-bold">12</div>
                                      <div />
                                    </div>
                                    <div className="grid grid-cols-[1fr_1fr_1fr_36px] border-b border-transparent">
                                      {best1xF && <OddsCell odds={best1xF.dc1x} bookmaker={best1xF.name} />}
                                      {bestX2F && <OddsCell odds={bestX2F.dcx2} bookmaker={bestX2F.name} />}
                                      {best12F && <OddsCell odds={best12F.dc12} bookmaker={best12F.name} />}
                                      <button onClick={() => toggleOddsSection('dc_all')} className="flex items-center justify-center hover:opacity-70" data-testid="btn-expand-dc">
                                        {expandedOdds['dc_all'] ? <Minus className="w-3 h-3 text-gray-500" /> : <Plus className="w-3 h-3 text-gray-500" />}
                                      </button>
                                    </div>
                                    {expandedOdds['dc_all'] && (() => {
                                      const sorted1x = [...filteredDcData].sort((a, b) => b.dc1x - a.dc1x);
                                      const sortedX2 = [...filteredDcData].sort((a, b) => b.dcx2 - a.dcx2);
                                      const sorted12 = [...filteredDcData].sort((a, b) => b.dc12 - a.dc12);
                                      const maxR = Math.max(sorted1x.length, sortedX2.length, sorted12.length);
                                      return Array.from({ length: maxR }, (_, i) => (
                                        <div key={i} className="grid grid-cols-[1fr_1fr_1fr_36px] border-b border-transparent last:border-0 bg-[#1e2a3a]" data-testid={`odds-row-dc-${i}`}>
                                          {sorted1x[i] ? <OddsCell odds={sorted1x[i].dc1x} bookmaker={sorted1x[i].name} /> : <div />}
                                          {sortedX2[i] ? <OddsCell odds={sortedX2[i].dcx2} bookmaker={sortedX2[i].name} /> : <div />}
                                          {sorted12[i] ? <OddsCell odds={sorted12[i].dc12} bookmaker={sorted12[i].name} /> : <div />}
                                          <div />
                                        </div>
                                      ));
                                    })()}
                                  </div>
                                )}
                              </>
                              );
                            })()}

                            {totBks.length > 0 && (() => {
                              const isAsianLine = (v: number) => { const frac = Math.abs(v % 1); return Math.abs(frac - 0.25) < 0.001 || Math.abs(frac - 0.75) < 0.001; };
                              const totalLines = ([...new Set(totBks.map((b: any) => parseFloat(b.totalLine)))] as number[]).sort((a, b) => a - b).filter(line => {
                                if (isAsianLine(line)) return false;
                                const lineBks = totBks.filter((b: any) => parseFloat(b.totalLine) === line && b.over >= 1.01);
                                return lineBks.length > 2;
                              });
                              return (
                                <>
                                  <OddsSectionHeader title="Тотал" open={expandedOdds['totals_open'] !== false} onToggle={() => toggleOddsSection('totals_open')} />
                                  {expandedOdds['totals_open'] !== false && (
                                    <div className="bg-[#1a2332]">
                                      <div className="grid grid-cols-[60px_1fr_1fr_36px] border-b border-transparent bg-[#141c27]">
                                        <div />
                                        <div className="text-center text-[11px] text-gray-400 font-bold py-2">Больше</div>
                                        <div className="text-center text-[11px] text-gray-400 font-bold py-2">Меньше</div>
                                        <div />
                                      </div>
                                      {totalLines.map((line, i) => {
                                        const lineBks = totBks.filter((b: any) => parseFloat(b.totalLine) === line);
                                        const filteredLineBks = filterOddsOutliers(lineBks.filter((b: any) => b.over >= 1.01), 'over');
                                        const bestOverF = getBestFilteredOdds(lineBks, 'over');
                                        const bestUnderF = getBestFilteredOdds(lineBks, 'under');
                                        return (
                                          <div key={i}>
                                            <div className="grid grid-cols-[60px_1fr_1fr_36px] border-b border-white/[0.06] items-center">
                                              <div className="flex items-center justify-center">
                                                <span className="text-white font-bold text-[13px]">{line}</span>
                                              </div>
                                              {bestOverF && <OddsCell odds={bestOverF.over} bookmaker={bestOverF.name || 'N/A'} />}
                                              {bestUnderF && <OddsCell odds={bestUnderF.under} bookmaker={bestUnderF.name || 'N/A'} />}
                                              <button onClick={() => toggleOddsSection(`t_all_${line}`)} className="flex items-center justify-center hover:opacity-70" data-testid={`btn-expand-total-${line}`}>
                                                {expandedOdds[`t_all_${line}`] ? <Minus className="w-3 h-3 text-gray-500" /> : <Plus className="w-3 h-3 text-gray-500" />}
                                              </button>
                                            </div>
                                            {expandedOdds[`t_all_${line}`] && (() => {
                                              const sortedOver = [...filteredLineBks].sort((a: any, b: any) => b.over - a.over);
                                              const sortedUnder = [...filteredLineBks].sort((a: any, b: any) => b.under - a.under);
                                              const maxR = Math.max(sortedOver.length, sortedUnder.length);
                                              return Array.from({ length: maxR }, (_, j) => (
                                                <div key={j} className="grid grid-cols-[60px_1fr_1fr_36px] border-b border-transparent last:border-0 bg-[#1e2a3a]" data-testid={`odds-row-total-${line}-${j}`}>
                                                  <div />
                                                  {sortedOver[j] ? <OddsCell odds={sortedOver[j].over} bookmaker={sortedOver[j].name || 'N/A'} /> : <div />}
                                                  {sortedUnder[j] ? <OddsCell odds={sortedUnder[j].under} bookmaker={sortedUnder[j].name || 'N/A'} /> : <div />}
                                                  <div />
                                                </div>
                                              ));
                                            })()}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </>
                              );
                            })()}

                            {hcpBks.length > 0 && (() => {
                              const allHcpLines = ([...new Set(hcpBks.map((b: any) => parseFloat(b.handicap)))] as number[]).sort((a, b) => a - b);
                              const isAsianHcpLine = (v: number) => { const frac = Math.abs(v % 1); return Math.abs(frac - 0.25) < 0.001 || Math.abs(frac - 0.75) < 0.001; };
                              const hcpLines = allHcpLines.filter(line => {
                                if (isAsianHcpLine(line)) return false;
                                const lineBks = hcpBks.filter((b: any) => parseFloat(b.handicap) === line && b.handicapHome >= 1.01);
                                return lineBks.length > 2;
                              });
                              return (
                                <>
                                  <OddsSectionHeader title="Форы" open={expandedOdds['hcp_open'] !== false} onToggle={() => toggleOddsSection('hcp_open')} />
                                  {expandedOdds['hcp_open'] !== false && (
                                    <div className="bg-[#1a2332]">
                                      <div className="grid grid-cols-[60px_1fr_1fr_36px] border-b border-transparent bg-[#141c27]">
                                        <div className="text-[11px] text-gray-400 font-bold py-2 px-2">Фора</div>
                                        <div className="text-center text-[11px] text-gray-400 font-bold py-2">{homeName}</div>
                                        <div className="text-center text-[11px] text-gray-400 font-bold py-2">{awayName}</div>
                                        <div />
                                      </div>
                                      {hcpLines.map((line, i) => {
                                        const lineBks = hcpBks.filter((b: any) => parseFloat(b.handicap) === line);
                                        const filteredHcpLineBks = filterOddsOutliers(lineBks.filter((b: any) => b.handicapHome >= 1.01), 'handicapHome');
                                        const bestHF = getBestFilteredOdds(lineBks, 'handicapHome');
                                        const bestAF = getBestFilteredOdds(lineBks, 'handicapAway');
                                        const lineStr = line > 0 ? `+${line}` : line === 0 ? '0' : String(line);
                                        return (
                                          <div key={i}>
                                            <div className="grid grid-cols-[60px_1fr_1fr_36px] border-b border-white/[0.06] items-center">
                                              <div className="flex items-center justify-center">
                                                <span className="text-white font-bold text-[13px]">{lineStr}</span>
                                              </div>
                                              {bestHF && <OddsCell odds={bestHF.handicapHome} bookmaker={bestHF.name || 'N/A'} />}
                                              {bestAF && <OddsCell odds={bestAF.handicapAway} bookmaker={bestAF.name || 'N/A'} />}
                                              <button onClick={() => toggleOddsSection(`h_all_${line}`)} className="flex items-center justify-center hover:opacity-70" data-testid={`btn-expand-hcp-${line}`}>
                                                {expandedOdds[`h_all_${line}`] ? <Minus className="w-3 h-3 text-gray-500" /> : <Plus className="w-3 h-3 text-gray-500" />}
                                              </button>
                                            </div>
                                            {expandedOdds[`h_all_${line}`] && (() => {
                                              const sortedHHome = [...filteredHcpLineBks].sort((a: any, b: any) => b.handicapHome - a.handicapHome);
                                              const sortedHAway = [...filteredHcpLineBks].sort((a: any, b: any) => b.handicapAway - a.handicapAway);
                                              const maxR = Math.max(sortedHHome.length, sortedHAway.length);
                                              return Array.from({ length: maxR }, (_, j) => (
                                                <div key={j} className="grid grid-cols-[60px_1fr_1fr_36px] border-b border-transparent last:border-0 bg-[#1e2a3a]" data-testid={`odds-row-hcp-${line}-${j}`}>
                                                  <div />
                                                  {sortedHHome[j] ? <OddsCell odds={sortedHHome[j].handicapHome} bookmaker={sortedHHome[j].name || 'N/A'} /> : <div />}
                                                  {sortedHAway[j] ? <OddsCell odds={sortedHAway[j].handicapAway} bookmaker={sortedHAway[j].name || 'N/A'} /> : <div />}
                                                  <div />
                                                </div>
                                              ));
                                            })()}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}
                                </>
                              );
                            })()}

                            {(() => {
                              const factorial = (n: number): number => n <= 1 ? 1 : n * factorial(n - 1);
                              const poissonCalc = (k: number, lambda: number): number => (Math.pow(lambda, k) * Math.exp(-lambda)) / factorial(k);

                              const rawBookies = bks.filter((b: any) => b.home && b.draw && b.away && b.home >= 1.01 && b.draw >= 1.01 && b.away >= 1.01);
                              const filterOutliersLocal = (bklist: any[]) => {
                                if (bklist.length < 4) return bklist;
                                const med = (arr: number[]) => { const s = [...arr].sort((a,b)=>a-b); const m = Math.floor(s.length/2); return s.length%2 ? s[m] : (s[m-1]+s[m])/2; };
                                const mH = med(bklist.map(b=>b.home)); const mD = med(bklist.map(b=>b.draw)); const mA = med(bklist.map(b=>b.away));
                                return bklist.filter(b => Math.abs(b.home - mH) / mH < 0.15 && Math.abs(b.draw - mD) / mD < 0.15 && Math.abs(b.away - mA) / mA < 0.15);
                              };
                              const vBookies = filterOutliersLocal(rawBookies);
                              if (vBookies.length === 0) return null;

                              const findExpGoals = (targetOverProb: number, line: number, hStr: number): number => {
                                let lo = 0.5, hi = 8;
                                for (let iter = 0; iter < 30; iter++) {
                                  const mid = (lo + hi) / 2;
                                  const lH = mid * hStr; const lA = mid * (1 - hStr);
                                  let under = 0;
                                  for (let h = 0; h <= 8; h++) for (let a = 0; a <= 8; a++) {
                                    if (h + a < line) under += poissonCalc(h, lH) * poissonCalc(a, lA);
                                  }
                                  if ((1 - under) < targetOverProb) lo = mid; else hi = mid;
                                }
                                return (lo + hi) / 2;
                              };

                              const calcPoisson = (b: any) => {
                                const pH = 1/b.home; const pD = 1/b.draw; const pA = 1/b.away;
                                const tm = pH + pD + pA;
                                const probH = pH / tm; const probA = pA / tm;
                                const rawHs = probH / (probH + probA);
                                const hs = 0.5 + (rawHs - 0.5) * 0.6;
                                let eg = 2.5;
                                if (b.over && b.under && b.totalLine) {
                                  const oP = (1/b.over) / (1/b.over + 1/b.under);
                                  const ml = parseFloat(String(b.totalLine).split(',')[0]);
                                  eg = findExpGoals(oP, ml, hs);
                                }
                                const lambdaH = eg * hs;
                                const lambdaA = eg * (1 - hs);
                                let btts = 0;
                                for (let h = 1; h <= 6; h++) for (let a = 1; a <= 6; a++) btts += poissonCalc(h, lambdaH) * poissonCalc(a, lambdaA);
                                const bttsOddsYes = btts > 0 ? 1 / btts : 99;
                                const bttsOddsNo = (1 - btts) > 0 ? 1 / (1 - btts) : 99;
                                const indLines = [0.5, 1.5, 2.5, 3.5];
                                const indH = indLines.map(line => {
                                  let u = 0; for (let g = 0; g <= 6; g++) { if (g < line) u += poissonCalc(g, lambdaH); }
                                  return { line, overOdds: (1-u) > 0 ? 1/(1-u) : 99, underOdds: u > 0 ? 1/u : 99 };
                                });
                                const indA = indLines.map(line => {
                                  let u = 0; for (let g = 0; g <= 6; g++) { if (g < line) u += poissonCalc(g, lambdaA); }
                                  return { line, overOdds: (1-u) > 0 ? 1/(1-u) : 99, underOdds: u > 0 ? 1/u : 99 };
                                });
                                return { name: b.name, bttsYes: bttsOddsYes, bttsNo: bttsOddsNo, indH, indA };
                              };

                              const perBookie = vBookies.map(calcPoisson);
                              const bestBttsYes = perBookie.reduce((best, b) => (!best || b.bttsYes > best.bttsYes) ? b : best, perBookie[0]);
                              const bestBttsNo = perBookie.reduce((best, b) => (!best || b.bttsNo > best.bttsNo) ? b : best, perBookie[0]);

                              const toggleOddsSec = (key: string) => setExpandedOdds(prev => ({ ...prev, [key]: !prev[key] }));

                              return (
                                <>
                                  <OddsSectionHeader title="Обе забьют (ОЗ)" open={expandedOdds['btts_open'] !== false} onToggle={() => toggleOddsSec('btts_open')} />
                                  {expandedOdds['btts_open'] !== false && (
                                    <div className="bg-[#1a2332]">
                                      <div className="grid grid-cols-[1fr_1fr_36px] border-b border-transparent bg-[#141c27]">
                                        <div className="text-center text-[11px] text-gray-400 font-bold py-2">Да</div>
                                        <div className="text-center text-[11px] text-gray-400 font-bold py-2">Нет</div>
                                        <div />
                                      </div>
                                      <div className="grid grid-cols-[1fr_1fr_36px] border-b border-transparent items-center">
                                        <OddsCell odds={bestBttsYes.bttsYes} bookmaker={bestBttsYes.name} />
                                        <OddsCell odds={bestBttsNo.bttsNo} bookmaker={bestBttsNo.name} />
                                        <button onClick={() => toggleOddsSec('btts_all')} className="flex items-center justify-center hover:opacity-70">
                                          {expandedOdds['btts_all'] ? <Minus className="w-3 h-3 text-gray-500" /> : <Plus className="w-3 h-3 text-gray-500" />}
                                        </button>
                                      </div>
                                      {expandedOdds['btts_all'] && (() => {
                                        const sortedYes = [...perBookie].sort((a, b) => b.bttsYes - a.bttsYes);
                                        const sortedNo = [...perBookie].sort((a, b) => b.bttsNo - a.bttsNo);
                                        const maxR = Math.max(sortedYes.length, sortedNo.length);
                                        return Array.from({ length: maxR }, (_, i) => (
                                          <div key={i} className="grid grid-cols-[1fr_1fr_36px] border-b border-transparent last:border-0 bg-[#1e2a3a]">
                                            {sortedYes[i] ? <OddsCell odds={sortedYes[i].bttsYes} bookmaker={sortedYes[i].name} /> : <div />}
                                            {sortedNo[i] ? <OddsCell odds={sortedNo[i].bttsNo} bookmaker={sortedNo[i].name} /> : <div />}
                                            <div />
                                          </div>
                                        ));
                                      })()}
                                    </div>
                                  )}

                                  <OddsSectionHeader title="Индивидуальный тотал" open={expandedOdds['ind_total_open'] !== false} onToggle={() => toggleOddsSec('ind_total_open')} />
                                  {expandedOdds['ind_total_open'] !== false && (
                                    <div className="bg-[#1a2332]">
                                      <div className="grid grid-cols-[60px_1fr_1fr_36px] border-b border-transparent bg-[#141c27]">
                                        <div className="text-[11px] text-gray-400 font-bold py-2 px-2">{homeName}</div>
                                        <div className="text-center text-[11px] text-gray-400 font-bold py-2">Больше</div>
                                        <div className="text-center text-[11px] text-gray-400 font-bold py-2">Меньше</div>
                                        <div />
                                      </div>
                                      {[0.5, 1.5, 2.5, 3.5].map((line, li) => {
                                        const bestOver = perBookie.reduce((best, b) => (!best || b.indH[li].overOdds > best.indH[li].overOdds) ? b : best, perBookie[0]);
                                        const bestUnder = perBookie.reduce((best, b) => (!best || b.indH[li].underOdds > best.indH[li].underOdds) ? b : best, perBookie[0]);
                                        return (
                                          <div key={li}>
                                            <div className="grid grid-cols-[60px_1fr_1fr_36px] border-b border-white/[0.06] items-center">
                                              <div className="flex items-center justify-center">
                                                <span className="text-white font-bold text-[13px]">{line}</span>
                                              </div>
                                              <OddsCell odds={bestOver.indH[li].overOdds} bookmaker={bestOver.name} />
                                              <OddsCell odds={bestUnder.indH[li].underOdds} bookmaker={bestUnder.name} />
                                              <button onClick={() => toggleOddsSec(`indH_${line}`)} className="flex items-center justify-center hover:opacity-70">
                                                {expandedOdds[`indH_${line}`] ? <Minus className="w-3 h-3 text-gray-500" /> : <Plus className="w-3 h-3 text-gray-500" />}
                                              </button>
                                            </div>
                                            {expandedOdds[`indH_${line}`] && (() => {
                                              const sOver = [...perBookie].sort((a, b) => b.indH[li].overOdds - a.indH[li].overOdds);
                                              const sUnder = [...perBookie].sort((a, b) => b.indH[li].underOdds - a.indH[li].underOdds);
                                              const maxR = Math.max(sOver.length, sUnder.length);
                                              return Array.from({ length: maxR }, (_, j) => (
                                                <div key={j} className="grid grid-cols-[60px_1fr_1fr_36px] border-b border-transparent last:border-0 bg-[#1e2a3a]">
                                                  <div />
                                                  {sOver[j] ? <OddsCell odds={sOver[j].indH[li].overOdds} bookmaker={sOver[j].name} /> : <div />}
                                                  {sUnder[j] ? <OddsCell odds={sUnder[j].indH[li].underOdds} bookmaker={sUnder[j].name} /> : <div />}
                                                  <div />
                                                </div>
                                              ));
                                            })()}
                                          </div>
                                        );
                                      })}
                                      <div className="grid grid-cols-[60px_1fr_1fr_36px] border-b border-transparent bg-[#141c27] border-t border-t-white/8">
                                        <div className="text-[11px] text-gray-400 font-bold py-2 px-2">{awayName}</div>
                                        <div className="text-center text-[11px] text-gray-400 font-bold py-2">Больше</div>
                                        <div className="text-center text-[11px] text-gray-400 font-bold py-2">Меньше</div>
                                        <div />
                                      </div>
                                      {[0.5, 1.5, 2.5, 3.5].map((line, li) => {
                                        const bestOver = perBookie.reduce((best, b) => (!best || b.indA[li].overOdds > best.indA[li].overOdds) ? b : best, perBookie[0]);
                                        const bestUnder = perBookie.reduce((best, b) => (!best || b.indA[li].underOdds > best.indA[li].underOdds) ? b : best, perBookie[0]);
                                        return (
                                          <div key={li}>
                                            <div className="grid grid-cols-[60px_1fr_1fr_36px] border-b border-white/[0.06] items-center">
                                              <div className="flex items-center justify-center">
                                                <span className="text-white font-bold text-[13px]">{line}</span>
                                              </div>
                                              <OddsCell odds={bestOver.indA[li].overOdds} bookmaker={bestOver.name} />
                                              <OddsCell odds={bestUnder.indA[li].underOdds} bookmaker={bestUnder.name} />
                                              <button onClick={() => toggleOddsSec(`indA_${line}`)} className="flex items-center justify-center hover:opacity-70">
                                                {expandedOdds[`indA_${line}`] ? <Minus className="w-3 h-3 text-gray-500" /> : <Plus className="w-3 h-3 text-gray-500" />}
                                              </button>
                                            </div>
                                            {expandedOdds[`indA_${line}`] && (() => {
                                              const sOver = [...perBookie].sort((a, b) => b.indA[li].overOdds - a.indA[li].overOdds);
                                              const sUnder = [...perBookie].sort((a, b) => b.indA[li].underOdds - a.indA[li].underOdds);
                                              const maxR = Math.max(sOver.length, sUnder.length);
                                              return Array.from({ length: maxR }, (_, j) => (
                                                <div key={j} className="grid grid-cols-[60px_1fr_1fr_36px] border-b border-transparent last:border-0 bg-[#1e2a3a]">
                                                  <div />
                                                  {sOver[j] ? <OddsCell odds={sOver[j].indA[li].overOdds} bookmaker={sOver[j].name} /> : <div />}
                                                  {sUnder[j] ? <OddsCell odds={sUnder[j].indA[li].underOdds} bookmaker={sUnder[j].name} /> : <div />}
                                                  <div />
                                                </div>
                                              ));
                                            })()}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}

                                  <div className="text-center text-[10px] text-gray-600 px-2 py-2 bg-[#141c27]">
                                    * Коэффициенты рассчитаны методом Пуассона на основе данных {vBookies.length} букмекеров
                                  </div>
                                </>
                              );
                            })()}

                            <div className="text-center text-[10px] text-gray-600 py-2">
                              На основе данных {filteredBks.length} букмекеров
                            </div>
                          </div>
                          );
                        })()}

                        {!oddsLoading && !oddsError && (!oddsData?.bookmakers || oddsData.bookmakers.length === 0) && (
                          <div className="text-center py-12 text-gray-500 text-sm">
                            <TrendingUp className="w-12 h-12 mx-auto mb-4 opacity-50" />
                            Данные недоступны для этого матча
                          </div>
                        )}
                    </div>
                )}

                {activeTab === 'h2h' && (
                    <div className="space-y-6">
                        {/* H2H - Personal Meetings */}
                        <div className="glass-card rounded-xl overflow-hidden border border-transparent">
                           <div className="bg-white/[0.02] px-4 py-2.5 flex items-center gap-2.5 border-b border-transparent backdrop-blur-sm">
                              <Activity className="w-4 h-4 text-accent" />
                              <span className="text-[11px] sm:text-xs font-bold text-white leading-none uppercase">Личные встречи</span>
                           </div>

                           {matchDetails?.h2h && matchDetails.h2h.length > 0 ? (
                           <>
                           {(() => {
                              const h2hData = matchDetails.h2h.slice(0, 5);
                              const homeTeamName = match.homeTeam.name;
                              const awayTeamName = match.awayTeam.name;
                              let homeWins = 0, draws = 0, awayWins = 0;

                              h2hData.forEach(game => {
                                 if (game.homeScore === game.awayScore) {
                                    draws++;
                                 } else if (
                                    (game.homeTeam === homeTeamName && game.homeScore > game.awayScore) ||
                                    (game.awayTeam === homeTeamName && game.awayScore > game.homeScore)
                                 ) {
                                    homeWins++;
                                 } else {
                                    awayWins++;
                                 }
                              });

                              const total = homeWins + draws + awayWins;
                              const homePercent = total > 0 ? (homeWins / total) * 100 : 0;
                              const drawPercent = total > 0 ? (draws / total) * 100 : 0;
                              const awayPercent = total > 0 ? (awayWins / total) * 100 : 0;

                              return (
                                 <div className="px-4 py-3 border-b border-transparent">
                                    <div className="relative flex items-center text-[11px] font-bold text-gray-400 mb-2 uppercase tracking-wider">
                                       <span className="flex-1 text-left truncate">{homeTeamName} ({homeWins})</span>
                                       <span className="flex-1 text-right truncate">{awayTeamName} ({awayWins})</span>
                                       <span className="absolute left-[calc(50%+36px)] -translate-x-1/2 text-center">Ничья ({draws})</span>
                                    </div>
                                    <div className="h-2.5 w-full flex rounded-full overflow-hidden">
                                       <div className="h-full bg-green-600" style={{ width: `${homePercent}%` }}></div>
                                       <div className="h-full bg-gray-600" style={{ width: `${drawPercent}%` }}></div>
                                       <div className="h-full bg-red-600" style={{ width: `${awayPercent}%` }}></div>
                                    </div>
                                 </div>
                              );
                           })()}

                           <div>
                              {matchDetails.h2h.slice(0, 5).map((game, i) => {
                                 const homeWon = game.homeScore > game.awayScore;
                                 const awayWon = game.awayScore > game.homeScore;
                                 const formattedDate = game.date ? format(new Date(game.date), 'dd.MM.yy') : '';
                                 const isLast = i === Math.min(matchDetails.h2h!.length, 5) - 1;
                                 const logoSport = game.sport || 'soccer';
                                 const homeLogo = game.homeTeamId ? `https://bookiesapi.com/api/team_img/${logoSport}/${game.homeTeamId}.png` : undefined;
                                 const awayLogo = game.awayTeamId ? `https://bookiesapi.com/api/team_img/${logoSport}/${game.awayTeamId}.png` : undefined;

                                 return (
                                 <div key={game.id || `h2h-${i}`} className={cn("flex items-center py-2 px-4 hover:bg-white/[0.02] transition-colors cursor-pointer border-b border-transparent", isLast && "border-b-0")} data-testid={`h2h-match-${i}`} onClick={() => { if (game.id) setLocation(`/match/${game.id}`); }}>
                                    <span className="text-[11px] text-gray-500 font-medium w-[52px] shrink-0 tabular-nums">{formattedDate}</span>
                                    <div className="flex flex-1 items-center min-w-0">
                                       <span className={cn("text-xs font-bold truncate flex-1 text-right", homeWon ? "text-white" : "text-gray-400")}>{game.homeTeam}</span>
                                       <TeamLogo teamName={game.homeTeam} logoUrl={homeLogo} size="xs" className="ml-1.5 shrink-0" />
                                       <div className="flex items-center shrink-0 w-14 justify-center">
                                          <span className={cn("text-xs font-black tabular-nums w-5 text-right", homeWon ? "text-white" : "text-gray-400")}>{game.homeScore}</span>
                                          <span className="text-xs text-gray-500 w-4 text-center font-bold">-</span>
                                          <span className={cn("text-xs font-black tabular-nums w-5 text-left", awayWon ? "text-white" : "text-gray-400")}>{game.awayScore}</span>
                                       </div>
                                       <TeamLogo teamName={game.awayTeam} logoUrl={awayLogo} size="xs" className="mr-1.5 shrink-0" />
                                       <span className={cn("text-xs font-bold truncate flex-1 text-left", awayWon ? "text-white" : "text-gray-400")}>{game.awayTeam}</span>
                                    </div>
                                 </div>
                                 );
                              })}
                           </div>
                           </>
                           ) : (
                              <div className="text-center py-8 text-gray-500">
                                 <Activity className="w-8 h-8 mx-auto mb-2 opacity-50" />
                                 <p className="text-sm">Нет данных о личных встречах</p>
                              </div>
                           )}
                        </div>

                        {/* Home Team - Last 5 Games */}
                        <div className="glass-card rounded-xl overflow-hidden border border-transparent">
                           <div className="bg-white/[0.02] px-4 py-2.5 flex items-center gap-2.5 border-b border-transparent backdrop-blur-sm">
                              <Trophy className="w-4 h-4 text-primary" />
                              <span className="text-[11px] sm:text-xs font-bold text-white leading-none uppercase">{match.homeTeam.name}</span>
                              <span className="text-[10px] text-gray-500 leading-none">последние матчи</span>
                           </div>
                           {matchDetails?.homeForm && matchDetails.homeForm.length > 0 ? (
                           <div>
                              {matchDetails.homeForm.slice(0, 5).map((formMatch, i) => {
                                 const homeWon = formMatch.homeScore > formMatch.awayScore;
                                 const awayWon = formMatch.awayScore > formMatch.homeScore;
                                 const formattedDate = formMatch.date ? format(new Date(formMatch.date), 'dd.MM.yy') : '';
                                 const isLast = i === Math.min(matchDetails.homeForm!.length, 5) - 1;
                                 const logoSport = formMatch.sport || 'soccer';
                                 const homeLogo = formMatch.homeTeamId ? `https://bookiesapi.com/api/team_img/${logoSport}/${formMatch.homeTeamId}.png` : undefined;
                                 const awayLogo = formMatch.awayTeamId ? `https://bookiesapi.com/api/team_img/${logoSport}/${formMatch.awayTeamId}.png` : undefined;

                                 return (
                                 <div key={formMatch.id || `hf-${i}`} className={cn("flex items-center py-2 px-4 hover:bg-white/[0.02] transition-colors cursor-pointer border-b border-transparent", isLast && "border-b-0")} data-testid={`home-form-${i}`} onClick={() => { if (formMatch.id) setLocation(`/match/${formMatch.id}`); }}>
                                    <div className="flex items-center gap-1.5 w-[72px] shrink-0">
                                       <div className={cn(
                                          "w-5 h-5 rounded-full flex items-center justify-center shrink-0",
                                          formMatch.result === 'W' ? "bg-green-500/20" : formMatch.result === 'D' ? "bg-yellow-500/20" : "bg-red-500/20"
                                       )}>
                                          {formMatch.result === 'W' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M2.5 6L5 8.5L9.5 3.5" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                                          {formMatch.result === 'D' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M3 6H9" stroke="#eab308" strokeWidth="2" strokeLinecap="round"/></svg>}
                                          {formMatch.result === 'L' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M3 3L9 9M9 3L3 9" stroke="#ef4444" strokeWidth="2" strokeLinecap="round"/></svg>}
                                       </div>
                                       <span className="text-[11px] text-gray-500 font-medium tabular-nums">{formattedDate}</span>
                                    </div>
                                    <div className="flex flex-1 items-center min-w-0">
                                       <span className={cn("text-xs font-bold truncate flex-1 text-right", homeWon ? "text-white" : "text-gray-400")}>{formMatch.homeTeam}</span>
                                       <TeamLogo teamName={formMatch.homeTeam} logoUrl={homeLogo} size="xs" className="ml-1.5 shrink-0" />
                                       <div className="flex items-center shrink-0 w-14 justify-center">
                                          <span className={cn("text-xs font-black tabular-nums w-5 text-right", homeWon ? "text-white" : "text-gray-400")}>{formMatch.homeScore}</span>
                                          <span className="text-xs text-gray-500 w-4 text-center font-bold">-</span>
                                          <span className={cn("text-xs font-black tabular-nums w-5 text-left", awayWon ? "text-white" : "text-gray-400")}>{formMatch.awayScore}</span>
                                       </div>
                                       <TeamLogo teamName={formMatch.awayTeam} logoUrl={awayLogo} size="xs" className="mr-1.5 shrink-0" />
                                       <span className={cn("text-xs font-bold truncate flex-1 text-left", awayWon ? "text-white" : "text-gray-400")}>{formMatch.awayTeam}</span>
                                    </div>
                                 </div>
                                 );
                              })}
                           </div>
                           ) : (
                              <div className="text-center py-6 text-gray-500 text-sm">Нет данных о форме</div>
                           )}
                        </div>

                        {/* Away Team - Last 5 Games */}
                        <div className="glass-card rounded-xl overflow-hidden border border-transparent">
                           <div className="bg-white/[0.02] px-4 py-2.5 flex items-center gap-2.5 border-b border-transparent backdrop-blur-sm">
                              <Trophy className="w-4 h-4 text-accent" />
                              <span className="text-[11px] sm:text-xs font-bold text-white leading-none uppercase">{match.awayTeam.name}</span>
                              <span className="text-[10px] text-gray-500 leading-none">последние матчи</span>
                           </div>
                           {matchDetails?.awayForm && matchDetails.awayForm.length > 0 ? (
                           <div>
                              {matchDetails.awayForm.slice(0, 5).map((formMatch, i) => {
                                 const homeWon = formMatch.homeScore > formMatch.awayScore;
                                 const awayWon = formMatch.awayScore > formMatch.homeScore;
                                 const formattedDate = formMatch.date ? format(new Date(formMatch.date), 'dd.MM.yy') : '';
                                 const isLast = i === Math.min(matchDetails.awayForm!.length, 5) - 1;
                                 const logoSport = formMatch.sport || 'soccer';
                                 const homeLogo = formMatch.homeTeamId ? `https://bookiesapi.com/api/team_img/${logoSport}/${formMatch.homeTeamId}.png` : undefined;
                                 const awayLogo = formMatch.awayTeamId ? `https://bookiesapi.com/api/team_img/${logoSport}/${formMatch.awayTeamId}.png` : undefined;

                                 return (
                                 <div key={formMatch.id || `af-${i}`} className={cn("flex items-center py-2 px-4 hover:bg-white/[0.02] transition-colors cursor-pointer border-b border-transparent", isLast && "border-b-0")} data-testid={`away-form-${i}`} onClick={() => { if (formMatch.id) setLocation(`/match/${formMatch.id}`); }}>
                                    <div className="flex items-center gap-1.5 w-[72px] shrink-0">
                                       <div className={cn(
                                          "w-5 h-5 rounded-full flex items-center justify-center shrink-0",
                                          formMatch.result === 'W' ? "bg-green-500/20" : formMatch.result === 'D' ? "bg-yellow-500/20" : "bg-red-500/20"
                                       )}>
                                          {formMatch.result === 'W' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M2.5 6L5 8.5L9.5 3.5" stroke="#22c55e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                                          {formMatch.result === 'D' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M3 6H9" stroke="#eab308" strokeWidth="2" strokeLinecap="round"/></svg>}
                                          {formMatch.result === 'L' && <svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M3 3L9 9M9 3L3 9" stroke="#ef4444" strokeWidth="2" strokeLinecap="round"/></svg>}
                                       </div>
                                       <span className="text-[11px] text-gray-500 font-medium tabular-nums">{formattedDate}</span>
                                    </div>
                                    <div className="flex flex-1 items-center min-w-0">
                                       <span className={cn("text-xs font-bold truncate flex-1 text-right", homeWon ? "text-white" : "text-gray-400")}>{formMatch.homeTeam}</span>
                                       <TeamLogo teamName={formMatch.homeTeam} logoUrl={homeLogo} size="xs" className="ml-1.5 shrink-0" />
                                       <div className="flex items-center shrink-0 w-14 justify-center">
                                          <span className={cn("text-xs font-black tabular-nums w-5 text-right", homeWon ? "text-white" : "text-gray-400")}>{formMatch.homeScore}</span>
                                          <span className="text-xs text-gray-500 w-4 text-center font-bold">-</span>
                                          <span className={cn("text-xs font-black tabular-nums w-5 text-left", awayWon ? "text-white" : "text-gray-400")}>{formMatch.awayScore}</span>
                                       </div>
                                       <TeamLogo teamName={formMatch.awayTeam} logoUrl={awayLogo} size="xs" className="mr-1.5 shrink-0" />
                                       <span className={cn("text-xs font-bold truncate flex-1 text-left", awayWon ? "text-white" : "text-gray-400")}>{formMatch.awayTeam}</span>
                                    </div>
                                 </div>
                                 );
                              })}
                           </div>
                           ) : (
                              <div className="text-center py-6 text-gray-500 text-sm">Нет данных о форме</div>
                           )}
                        </div>
                    </div>
                )}

                {activeTab === 'анализ' && (() => {
                    const factorial = (n: number): number => n <= 1 ? 1 : n * factorial(n - 1);
                    const poisson = (k: number, lambda: number): number => (Math.pow(lambda, k) * Math.exp(-lambda)) / factorial(k);

                    const bookmakers = oddsData?.bookmakers || [];
                    const rawBookies = bookmakers.filter((b: any) => b.home && b.draw && b.away && b.home >= 1.01 && b.draw >= 1.01 && b.away >= 1.01);

                    const filterOutliers = (bks: any[]) => {
                      if (bks.length < 4) return bks;
                      const median = (arr: number[]) => { const s = [...arr].sort((a,b)=>a-b); const m = Math.floor(s.length/2); return s.length%2 ? s[m] : (s[m-1]+s[m])/2; };
                      const medH = median(bks.map(b=>b.home));
                      const medD = median(bks.map(b=>b.draw));
                      const medA = median(bks.map(b=>b.away));
                      return bks.filter(b => Math.abs(b.home - medH) / medH < 0.15 && Math.abs(b.draw - medD) / medD < 0.15 && Math.abs(b.away - medA) / medA < 0.15);
                    };
                    const validBookies = filterOutliers(rawBookies);
                    const isFromPrematch = oddsData?.fromPrematch === true;

                    if (oddsLoading) return (
                      <div className="flex justify-center py-12">
                        <Loader2 className="w-6 h-6 animate-spin text-gray-500" />
                      </div>
                    );

                    if (oddsError || !validBookies.length) return (
                      <div className="text-center py-12 text-gray-500 text-sm">
                        <Activity className="w-12 h-12 mx-auto mb-4 opacity-50" />
                        <div className="mb-3">Данные для анализа недоступны</div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => matchId && fetchOdds(matchId)}
                          className="text-xs"
                        >
                          Повторить загрузку
                        </Button>
                      </div>
                    );

                    const avgHome = validBookies.reduce((s: number, b: any) => s + 1 / b.home, 0) / validBookies.length;
                    const avgDraw = validBookies.reduce((s: number, b: any) => s + 1 / b.draw, 0) / validBookies.length;
                    const avgAway = validBookies.reduce((s: number, b: any) => s + 1 / b.away, 0) / validBookies.length;
                    const totalMargin = avgHome + avgDraw + avgAway;
                    const probHome = Math.round((avgHome / totalMargin) * 100);
                    const probDraw = Math.round((avgDraw / totalMargin) * 100);
                    const probAway = 100 - probHome - probDraw;

                    const totalBookies = bookmakers.filter((b: any) => b.over && b.under && b.totalLine);

                    const dcProbs = {
                      dc1x: probHome + probDraw,
                      dcx2: probDraw + probAway,
                      dc12: probHome + probAway,
                    };

                    const rawHomeStrength = probHome / (probHome + probAway);
                    const homeStrength = 0.5 + (rawHomeStrength - 0.5) * 0.6;
                    let expectedGoals = 2.5;
                    if (totalBookies.length > 0) {
                      const avgOver = totalBookies.reduce((s: number, b: any) => s + 1 / b.over, 0) / totalBookies.length;
                      const avgUnder = totalBookies.reduce((s: number, b: any) => s + 1 / b.under, 0) / totalBookies.length;
                      const overProb = avgOver / (avgOver + avgUnder);
                      const mainLine = parseFloat(totalBookies[0].totalLine.split(',')[0]);
                      const findEG = (target: number, ln: number, hs: number): number => {
                        let lo = 0.5, hi = 8;
                        for (let i = 0; i < 30; i++) {
                          const mid = (lo + hi) / 2;
                          const lH = mid * hs; const lA = mid * (1 - hs);
                          let u = 0;
                          for (let h = 0; h <= 8; h++) for (let a = 0; a <= 8; a++) { if (h + a < ln) u += poisson(h, lH) * poisson(a, lA); }
                          if ((1 - u) < target) lo = mid; else hi = mid;
                        }
                        return (lo + hi) / 2;
                      };
                      expectedGoals = findEG(overProb, mainLine, homeStrength);
                    }
                    const lambdaHome = expectedGoals * homeStrength;
                    const lambdaAway = expectedGoals * (1 - homeStrength);

                    const totalLineGroups: Record<number, any[]> = {};
                    totalBookies.forEach((b: any) => {
                      const line = parseFloat(String(b.totalLine).split(',')[0]);
                      if (!isNaN(line)) {
                        if (!totalLineGroups[line]) totalLineGroups[line] = [];
                        totalLineGroups[line].push(b);
                      }
                    });
                    const standardLines = [0.5, 1.5, 2.5, 3.5, 4.5];
                    const allLines = new Set([...standardLines, ...Object.keys(totalLineGroups).map(Number)]);
                    const totalProbs = [...allLines].sort((a, b) => a - b).map(line => {
                      const group = totalLineGroups[line];
                      if (group && group.length > 0) {
                        const avgOv = group.reduce((s: number, b: any) => s + 1 / b.over, 0) / group.length;
                        const avgUn = group.reduce((s: number, b: any) => s + 1 / b.under, 0) / group.length;
                        const margin = avgOv + avgUn;
                        return { line, over: (avgOv / margin) * 100, under: (avgUn / margin) * 100, fromBookmakers: true };
                      }
                      let under = 0;
                      for (let h = 0; h <= 8; h++) for (let a = 0; a <= 8; a++) {
                        if (h + a < line) under += poisson(h, lambdaHome) * poisson(a, lambdaAway);
                      }
                      return { line, over: (1 - under) * 100, under: under * 100, fromBookmakers: false };
                    });

                    const scoreMatrix: { score: string; prob: number }[] = [];
                    for (let h = 0; h <= 5; h++) {
                      for (let a = 0; a <= 5; a++) {
                        const p = poisson(h, lambdaHome) * poisson(a, lambdaAway);
                        scoreMatrix.push({ score: `${h}:${a}`, prob: p * 100 });
                      }
                    }
                    scoreMatrix.sort((a, b) => b.prob - a.prob);

                    const calcBttsFromBookies = () => {
                      const bksWith1x2Total = validBookies.filter((b: any) => b.over && b.under && b.totalLine && b.home >= 1.01 && b.draw >= 1.01 && b.away >= 1.01);
                      if (bksWith1x2Total.length === 0) {
                        let btts = 0;
                        for (let h = 1; h <= 6; h++) for (let a = 1; a <= 6; a++) btts += poisson(h, lambdaHome) * poisson(a, lambdaAway);
                        return btts;
                      }
                      let totalBtts = 0;
                      bksWith1x2Total.forEach((b: any) => {
                        const pH = 1/b.home; const pD = 1/b.draw; const pA = 1/b.away;
                        const tm = pH + pD + pA;
                        if (tm < 0.01) return;
                        const probH2 = pH / tm; const probA2 = pA / tm;
                        const rawHs = probH2 / (probH2 + probA2);
                        const hs = 0.5 + (rawHs - 0.5) * 0.6;
                        if (isNaN(hs) || hs <= 0 || hs >= 1) return;
                        const oP = (1/b.over) / (1/b.over + 1/b.under);
                        const ml = parseFloat(String(b.totalLine).split(',')[0]);
                        if (isNaN(ml) || ml <= 0) return;
                        let lo = 0.1, hi = Math.max(ml * 3, 12);
                        for (let i = 0; i < 25; i++) {
                          const mid = (lo + hi) / 2;
                          const lH = mid * hs; const lA = mid * (1 - hs);
                          let u = 0;
                          for (let h = 0; h <= 8; h++) for (let a = 0; a <= 8; a++) { if (h + a < ml) u += poisson(h, lH) * poisson(a, lA); }
                          if ((1 - u) < oP) lo = mid; else hi = mid;
                        }
                        const eg = (lo + hi) / 2;
                        const lH = eg * hs; const lA = eg * (1 - hs);
                        let btts = 0;
                        for (let h = 1; h <= 6; h++) for (let a = 1; a <= 6; a++) btts += poisson(h, lH) * poisson(a, lA);
                        totalBtts += btts;
                      });
                      return totalBtts / bksWith1x2Total.length;
                    };
                    const bttsYes = calcBttsFromBookies();

                    const calcIndTotals = (isHome: boolean) => {
                      const bksWith1x2Total = validBookies.filter((b: any) => b.over && b.under && b.totalLine && b.home >= 1.01 && b.draw >= 1.01 && b.away >= 1.01);
                      const indLines = [0.5, 1.5, 2.5, 3.5];
                      if (bksWith1x2Total.length === 0) {
                        const lam = isHome ? lambdaHome : lambdaAway;
                        return indLines.map(line => {
                          let u = 0; for (let g = 0; g <= 6; g++) { if (g < line) u += poisson(g, lam); }
                          return { line, over: (1 - u) * 100, under: u * 100 };
                        });
                      }
                      return indLines.map(line => {
                        let totalOver = 0; let validCount = 0;
                        bksWith1x2Total.forEach((b: any) => {
                          const pH = 1/b.home; const pD = 1/b.draw; const pA = 1/b.away;
                          const tm = pH + pD + pA;
                          if (tm < 0.01) return;
                          const probH2 = pH / tm; const probA2 = pA / tm;
                          const rawHs = probH2 / (probH2 + probA2);
                          const hs = 0.5 + (rawHs - 0.5) * 0.6;
                          if (isNaN(hs) || hs <= 0 || hs >= 1) return;
                          const oP = (1/b.over) / (1/b.over + 1/b.under);
                          const ml = parseFloat(String(b.totalLine).split(',')[0]);
                          if (isNaN(ml) || ml <= 0) return;
                          let lo = 0.1, hi = Math.max(ml * 3, 12);
                          for (let i = 0; i < 25; i++) {
                            const mid = (lo + hi) / 2;
                            const lH = mid * hs; const lA = mid * (1 - hs);
                            let u = 0;
                            for (let h = 0; h <= 8; h++) for (let a = 0; a <= 8; a++) { if (h + a < ml) u += poisson(h, lH) * poisson(a, lA); }
                            if ((1 - u) < oP) lo = mid; else hi = mid;
                          }
                          const eg = (lo + hi) / 2;
                          const lam = isHome ? eg * hs : eg * (1 - hs);
                          let u = 0; for (let g = 0; g <= 6; g++) { if (g < line) u += poisson(g, lam); }
                          totalOver += (1 - u);
                          validCount++;
                        });
                        const avgOver = validCount > 0 ? (totalOver / validCount) * 100 : 50;
                        return { line, over: avgOver, under: 100 - avgOver };
                      });
                    };
                    const indTotalHome = calcIndTotals(true);
                    const indTotalAway = calcIndTotals(false);

                    const bestScore = scoreMatrix[0];
                    const tip = probHome > probAway + 10 ? '1' : probAway > probHome + 10 ? '2' : 'X';

                    const hcpBookies = bookmakers.filter((b: any) => b.handicapHome && b.handicapAway && b.handicap);
                    const hcpLineGroups: Record<number, any[]> = {};
                    hcpBookies.forEach((b: any) => {
                      const line = parseFloat(b.handicap);
                      if (!isNaN(line)) {
                        if (!hcpLineGroups[line]) hcpLineGroups[line] = [];
                        hcpLineGroups[line].push(b);
                      }
                    });
                    const standardHcpLines = [-2.5, -1.5, -0.5, 0, 0.5, 1.5, 2.5];
                    const allHcpLines = new Set([...standardHcpLines, ...Object.keys(hcpLineGroups).map(Number)]);
                    const handicapProbs = [...allHcpLines].sort((a, b) => a - b).map(line => {
                      const group = hcpLineGroups[line];
                      if (group && group.length > 0) {
                        const avgH = group.reduce((s: number, b: any) => s + 1 / b.handicapHome, 0) / group.length;
                        const avgA = group.reduce((s: number, b: any) => s + 1 / b.handicapAway, 0) / group.length;
                        const margin = avgH + avgA;
                        return { line, homeProb: (avgH / margin) * 100, awayProb: (avgA / margin) * 100, fromBookmakers: true };
                      }
                      let homeCovers = 0;
                      for (let h = 0; h <= 6; h++) {
                        for (let a = 0; a <= 6; a++) {
                          if ((h + line) > a) homeCovers += poisson(h, lambdaHome) * poisson(a, lambdaAway);
                          else if ((h + line) === a) homeCovers += poisson(h, lambdaHome) * poisson(a, lambdaAway) * 0.5;
                        }
                      }
                      return { line, homeProb: homeCovers * 100, awayProb: (1 - homeCovers) * 100, fromBookmakers: false };
                    });

                    const probToOdds = (p: number) => p > 0 ? (100 / p).toFixed(2) : '—';
                    const fairHome = probToOdds(probHome);
                    const fairDraw = probToOdds(probDraw);
                    const fairAway = probToOdds(probAway);
                    const fair1X = probToOdds(probHome + probDraw);
                    const fairX2 = probToOdds(probDraw + probAway);
                    const fair12 = probToOdds(probHome + probAway);

                    const homeName = matchDetails?.homeTeam?.name || 'Хозяева';
                    const awayName = matchDetails?.awayTeam?.name || 'Гости';

                    const probColor = (p: number) => p > 56 ? "text-green-400" : p >= 45 ? "text-yellow-400" : "text-red-400";

                    const SectionHeader = ({ title, open, onToggle }: { title: string; open: boolean; onToggle: () => void }) => (
                      <button onClick={onToggle} className="w-full flex items-center justify-between px-4 py-2.5 bg-gradient-to-r from-[#1a2a35] via-[#182230] to-[#151d28] hover:from-[#1e3040] hover:via-[#1c2836] hover:to-[#19212e] transition-colors cursor-pointer border-b border-transparent" data-testid={`section-${title}`}>
                        <span className="text-[13px] font-bold text-white">{title}</span>
                        <div className="flex items-center gap-2">
                          {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
                        </div>
                      </button>
                    );

                    const toggleSection = (key: string) => setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));

                    return (
                    <div className="space-y-0 rounded-lg overflow-hidden border border-transparent">
                        <div className="text-center text-[11px] text-white/40 bg-white/[0.03] py-1.5 px-3 border-b border-white/5">
                          Математический анализ актуален только для прематча
                        </div>

                        <div className="bg-[#1a2332] px-4 py-3">
                          <div className="flex items-center justify-center gap-3 mb-4">
                            <div className="relative w-20 h-20 flex items-center justify-center">
                              <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 100 100">
                                <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="5" />
                                <circle cx="50" cy="50" r="44" fill="none" stroke="#14b8a6" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${bestScore.prob * 2.76} ${276 - bestScore.prob * 2.76}`} />
                              </svg>
                              <div className="text-2xl font-black text-white tracking-wider z-10">{bestScore.score}</div>
                            </div>
                            <div className="text-left">
                              <div className="text-sm font-bold text-emerald-400">{bestScore.prob.toFixed(1)}%</div>
                              <div className="text-[10px] text-gray-500">вероятность</div>
                            </div>
                          </div>
                        </div>

                        <SectionHeader title="Результат матча" open={openSections.result} onToggle={() => toggleSection('result')} />
                        {openSections.result && (
                          <div className="bg-[#1a2332]">
                            <table className="w-full text-sm table-fixed">
                              <thead>
                                <tr className="text-[11px] text-gray-400 bg-[#141c27] border-b border-transparent">
                                  <th className="py-2.5 px-4 text-center font-bold w-1/3">{homeName}</th>
                                  <th className="py-2.5 text-center font-bold w-1/3">Ничья</th>
                                  <th className="py-2.5 px-4 text-center font-bold w-1/3">{awayName}</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr className="border-b border-transparent">
                                  <td className="py-2.5 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(probHome))}>{probHome}%</span></td>
                                  <td className="py-2.5 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(probDraw))}>{probDraw}%</span></td>
                                  <td className="py-2.5 px-4 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(probAway))}>{probAway}%</span></td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        )}

                        <SectionHeader title="Двойной шанс" open={openSections.dc} onToggle={() => toggleSection('dc')} />
                        {openSections.dc && (() => {
                          const dc1X = probHome + probDraw;
                          const dcX2 = probDraw + probAway;
                          const dc12 = probHome + probAway;
                          return (
                          <div className="bg-[#1a2332]">
                            <table className="w-full text-sm table-fixed">
                              <thead>
                                <tr className="text-[11px] text-gray-400 bg-[#141c27] border-b border-transparent">
                                  <th className="py-2.5 px-4 text-center font-bold w-1/3">{homeName} или Ничья</th>
                                  <th className="py-2.5 text-center font-bold w-1/3">Ничья или {awayName}</th>
                                  <th className="py-2.5 px-4 text-center font-bold w-1/3">{homeName} или {awayName}</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr className="border-b border-transparent">
                                  <td className="py-2.5 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(dc1X))}>{dc1X}%</span></td>
                                  <td className="py-2.5 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(dcX2))}>{dcX2}%</span></td>
                                  <td className="py-2.5 px-4 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(dc12))}>{dc12}%</span></td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                          );
                        })()}

                        <SectionHeader title="Тотал" open={openSections.totals} onToggle={() => toggleSection('totals')} />
                        {openSections.totals && (
                          <div className="bg-[#1a2332]">
                            <table className="w-full text-sm table-fixed">
                              <thead>
                                <tr className="text-[11px] text-gray-400 bg-[#141c27] border-b border-transparent">
                                  <th className="py-2.5 px-4 text-left font-semibold w-[30%]"></th>
                                  <th className="py-2.5 text-center font-bold w-[35%]">Больше</th>
                                  <th className="py-2.5 px-4 text-center font-bold w-[35%]">Меньше</th>
                                </tr>
                              </thead>
                              <tbody>
                                {totalProbs.map((row, i) => (
                                    <tr key={i} className="border-b border-white/[0.06] last:border-0">
                                      <td className="py-2.5 px-4 text-white font-bold text-[13px]">{row.line}</td>
                                      <td className="py-2.5 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(row.over))}>{row.over.toFixed(0)}%</span></td>
                                      <td className="py-2.5 px-4 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(row.under))}>{row.under.toFixed(0)}%</span></td>
                                    </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        <SectionHeader title="Форы" open={openSections.handicaps} onToggle={() => toggleSection('handicaps')} />
                        {openSections.handicaps && (
                          <div className="bg-[#1a2332]">
                            <table className="w-full text-sm table-fixed">
                              <thead>
                                <tr className="text-[11px] text-gray-400 bg-[#141c27] border-b border-transparent">
                                  <th className="py-2.5 px-4 text-left font-semibold w-[30%]">Фора</th>
                                  <th className="py-2.5 text-center font-bold w-[35%]">{homeName}</th>
                                  <th className="py-2.5 px-4 text-center font-bold w-[35%]">{awayName}</th>
                                </tr>
                              </thead>
                              <tbody>
                                {handicapProbs.map((row, i) => {
                                  const lineStr = row.line > 0 ? `+${row.line}` : row.line === 0 ? '0' : String(row.line);
                                  return (
                                    <tr key={i} className="border-b border-white/[0.06] last:border-0">
                                      <td className="py-2.5 px-4 text-white font-bold text-[13px]">{lineStr}</td>
                                      <td className="py-2.5 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(row.homeProb))}>{row.homeProb.toFixed(0)}%</span></td>
                                      <td className="py-2.5 px-4 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(row.awayProb))}>{row.awayProb.toFixed(0)}%</span></td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        )}

                        <SectionHeader title="Обе забьют (ОЗ)" open={openSections.btts} onToggle={() => toggleSection('btts')} />
                        {openSections.btts && (
                          <div className="bg-[#1a2332]">
                            <div className="grid grid-cols-[1fr_1fr] border-b border-transparent bg-[#141c27]">
                              <div className="text-center text-[11px] text-gray-400 font-bold py-2">Да</div>
                              <div className="text-center text-[11px] text-gray-400 font-bold py-2">Нет</div>
                            </div>
                            <table className="w-full text-sm table-fixed">
                              <tbody>
                                <tr className="border-b border-transparent">
                                  <td className="py-2.5 text-center w-[50%]"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(bttsYes * 100))}>{(bttsYes * 100).toFixed(0)}%</span></td>
                                  <td className="py-2.5 text-center w-[50%]"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor((1 - bttsYes) * 100))}>{((1 - bttsYes) * 100).toFixed(0)}%</span></td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        )}

                        <SectionHeader title="Индивидуальный тотал" open={openSections.indTotal} onToggle={() => toggleSection('indTotal')} />
                        {openSections.indTotal && (
                          <div className="bg-[#1a2332]">
                            <table className="w-full text-sm table-fixed">
                              <thead>
                                <tr className="text-[11px] text-gray-400 bg-[#141c27] border-b border-transparent">
                                  <th className="py-2.5 px-4 text-left font-bold w-[30%]">{homeName}</th>
                                  <th className="py-2.5 text-center font-bold w-[35%]">Больше</th>
                                  <th className="py-2.5 px-4 text-center font-bold w-[35%]">Меньше</th>
                                </tr>
                              </thead>
                              <tbody>
                                {indTotalHome.map((row, i) => (
                                  <tr key={i} className="border-b border-white/[0.06] last:border-0">
                                    <td className="py-2 px-4 text-white font-bold text-[13px]">{row.line}</td>
                                    <td className="py-2 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(row.over))}>{row.over.toFixed(0)}%</span></td>
                                    <td className="py-2 px-4 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(row.under))}>{row.under.toFixed(0)}%</span></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            <table className="w-full text-sm table-fixed">
                              <thead>
                                <tr className="text-[11px] text-gray-400 bg-[#141c27] border-b border-transparent border-t border-t-white/8">
                                  <th className="py-2.5 px-4 text-left font-bold w-[30%]">{awayName}</th>
                                  <th className="py-2.5 text-center font-bold w-[35%]">Больше</th>
                                  <th className="py-2.5 px-4 text-center font-bold w-[35%]">Меньше</th>
                                </tr>
                              </thead>
                              <tbody>
                                {indTotalAway.map((row, i) => (
                                  <tr key={i} className="border-b border-white/[0.06] last:border-0">
                                    <td className="py-2 px-4 text-white font-bold text-[13px]">{row.line}</td>
                                    <td className="py-2 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(row.over))}>{row.over.toFixed(0)}%</span></td>
                                    <td className="py-2 px-4 text-center"><span className={cn("text-[13px] font-bold bg-[#1a2a3d] border border-cyan-800/30 rounded px-2 py-0.5 inline-block", probColor(row.under))}>{row.under.toFixed(0)}%</span></td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}

                        <div className="text-[10px] text-gray-600 px-4 py-3 bg-[#141c27]">
                          * Вероятности рассчитаны по Пуассоновской модели, калиброванной на актуальных статистических данных и скорректированной под текущие коэффициенты ведущих мировых букмекеров.
                        </div>
                    </div>
                    );
                })()}

                {activeTab === 'составы' && (
                    <div className="space-y-8">
                        {matchDetails?.lineup && (matchDetails.hasLineup || matchDetails.lineup.home?.starting?.length > 0 || matchDetails.lineup.away?.starting?.length > 0) ? (
                        <>
                        {matchDetails.lineupSource === 'squad' && (
                          <div className="bg-white/5 rounded-lg px-4 py-2.5 mb-6">
                            <p className="text-gray-400 text-xs text-center">Точная информация о стартовом составе будет опубликована перед началом матча</p>
                          </div>
                        )}
                        {/* Player Lists */}
                        <div className="grid md:grid-cols-2 gap-8">
                           {/* Home Team */}
                           <div>
                              {/* Manager */}
                              {matchDetails.homeManager && (
                              <div className="mb-14">
                                  <div className="flex items-center gap-3 py-1">
                                      <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
                                        <svg viewBox="0 0 40 40" className="w-full h-full">
                                          <circle cx="20" cy="10" r="6" fill="#374151" stroke="#6b7280" strokeWidth="0.8" />
                                          <path d="M8 38 L10 22 Q10 16 16 14 L20 13 L24 14 Q30 16 30 22 L32 38 Z" fill="#1f2937" stroke="#6b7280" strokeWidth="0.8" strokeLinejoin="round" />
                                          <path d="M16 14 L20 20 L24 14" fill="none" stroke="#9ca3af" strokeWidth="0.8" />
                                          <circle cx="20" cy="14.5" r="0.8" fill="#9ca3af" />
                                          <rect x="28" y="24" width="8" height="10" rx="1.5" fill="#374151" stroke="#6b7280" strokeWidth="0.7" />
                                          <line x1="30" y1="27" x2="34" y2="27" stroke="#6b7280" strokeWidth="0.5" />
                                          <line x1="30" y1="29" x2="34" y2="29" stroke="#6b7280" strokeWidth="0.5" />
                                          <line x1="30" y1="31" x2="33" y2="31" stroke="#6b7280" strokeWidth="0.5" />
                                        </svg>
                                      </div>
                                      <div>
                                        <div className="flex items-center gap-1.5">
                                          {matchDetails.homeManager.country && <img src={`https://flagcdn.com/16x12/${matchDetails.homeManager.country.toLowerCase()}.png`} alt="" className="w-4 h-3 rounded-[1px] object-cover shrink-0 opacity-80" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
                                          <span className="text-sm font-bold text-white">{matchDetails.homeManager.name}</span>
                                        </div>
                                        <div className="text-xs text-gray-500 mt-0.5">Главный тренер</div>
                                      </div>
                                  </div>
                              </div>
                              )}

                              {/* Starting XI / Squad */}
                              <div className="mb-8">
                                  <h4 className="font-bold text-white mb-4 border-b border-transparent pb-2 flex justify-between items-center">
                                      <span className="flex items-center gap-2">
                                        <TeamLogo teamName={match.homeTeam.name} logoUrl={match.homeTeamLogo || match.homeTeam.logo} size="sm" className="w-5 h-5" />
                                        {match.homeTeam.name}
                                      </span>
                                      <span className="text-xs text-gray-400 font-normal">
                                        {matchDetails.lineupSource === 'squad' ? 'Состав команды' : 'Основной состав'}
                                      </span>
                                  </h4>
                                  <ul className="space-y-0 text-sm text-gray-300">
                                     {matchDetails.lineup.home.starting.map((player, i) => {
                                       const pKey = `home-s-${player.id || i}`;
                                       const isExp = expandedLineupPlayer === pKey;
                                       const hasInfo = player.birthdate || player.height || player.weight || player.foot || player.marketValue || player.memberSince || player.stats;
                                       const age = calcAge(player.birthdate);
                                       return (
                                       <li key={pKey} data-testid={`lineup-player-${pKey}`}>
                                        <div
                                          className={`flex justify-between items-center py-2 px-1 border-b border-white/[0.04] transition-colors ${hasInfo ? 'cursor-pointer hover:bg-white/[0.03]' : ''}`}
                                          onClick={() => hasInfo && setExpandedLineupPlayer(isExp ? null : pKey)}
                                        >
                                          <div className="flex items-center gap-2.5">
                                            <div className="relative w-6 h-6 flex items-center justify-center shrink-0">
                                              <svg viewBox="0 0 40 36" className="w-full h-full">
                                                <path d="M13 2 L10 3 L2 8 L1 14 L5 16 L9 14 L9 33 L31 33 L31 14 L35 16 L39 14 L38 8 L30 3 L27 2 L23 6 Q20 8 17 6 Z" fill={i === 0 ? '#d97706' : '#1d4ed8'} stroke={i === 0 ? '#fcd34d' : '#93c5fd'} strokeWidth="0.7" strokeLinejoin="round" />
                                                <path d="M13 2 L10 3 L2 8 L1 14 L5 16 L9 14 L9 6 Z" fill={i === 0 ? '#f59e0b' : '#2563eb'} />
                                                <path d="M27 2 L30 3 L38 8 L39 14 L35 16 L31 14 L31 6 Z" fill={i === 0 ? '#f59e0b' : '#2563eb'} />
                                                <path d="M13 2 L17 6 Q20 8 23 6 L27 2 L24 1 Q20 0 16 1 Z" fill={i === 0 ? '#92400e' : '#1e3a8a'} stroke={i === 0 ? '#fcd34d' : '#93c5fd'} strokeWidth="0.5" />
                                              </svg>
                                              <span className="absolute top-[7px] text-[7px] font-extrabold text-white" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}>{player.shirtNumber || '-'}</span>
                                            </div>
                                            {player.country && <img src={`https://flagcdn.com/16x12/${player.country.toLowerCase()}.png`} alt="" className="w-4 h-3 rounded-[1px] object-cover shrink-0 opacity-80" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
                                            <span className={i === 0 ? "text-white font-bold" : ""}>{player.name}</span>
                                          </div>
                                          {player.position && <span className="text-xs text-gray-500">{translatePosition(player.position)}</span>}
                                        </div>
                                        {isExp && (
                                          <div className="bg-white/[0.02] border-b border-white/[0.04] px-3 py-2.5">
                                            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                                              {player.birthdate && <div className="flex justify-between"><span className="text-gray-500">Дата рождения</span><span className="text-gray-300">{new Date(player.birthdate).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span></div>}
                                              {age > 0 && <div className="flex justify-between"><span className="text-gray-500">Возраст</span><span className="text-gray-300">{age} лет</span></div>}
                                              {player.height && <div className="flex justify-between"><span className="text-gray-500">Рост</span><span className="text-gray-300">{player.height} см</span></div>}
                                              {player.weight && <div className="flex justify-between"><span className="text-gray-500">Вес</span><span className="text-gray-300">{player.weight} кг</span></div>}
                                              {player.foot && <div className="flex justify-between"><span className="text-gray-500">Нога</span><span className="text-gray-300">{footRuMatch(player.foot)}</span></div>}
                                              {player.marketValue && formatMarketValue(player.marketValue) && <div className="flex justify-between"><span className="text-gray-500">Стоимость</span><span className="text-gray-300">{formatMarketValue(player.marketValue)}</span></div>}
                                              {player.memberSince && <div className="flex justify-between"><span className="text-gray-500">В клубе с</span><span className="text-gray-300">{new Date(player.memberSince).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span></div>}
                                            </div>
                                            {player.stats && (
                                              <div className="flex items-center gap-3 mt-2 pt-2 border-t border-white/[0.04] text-xs">
                                                <span className="text-gray-500">Сезон:</span>
                                                <span className="text-gray-300">{player.stats.appearances} матч.</span>
                                                <span className="text-gray-300">{player.stats.goals} гол.</span>
                                                <span className="text-gray-300">{player.stats.assists} асс.</span>
                                                {player.stats.yellowCards > 0 && <span className="text-yellow-400">{player.stats.yellowCards} ЖК</span>}
                                                {player.stats.redCards > 0 && <span className="text-red-400">{player.stats.redCards} КК</span>}
                                              </div>
                                            )}
                                          </div>
                                        )}
                                       </li>
                                       );
                                     })}
                                  </ul>
                              </div>

                              {/* Substitutes */}
                              {matchDetails.lineup.home.substitutes.length > 0 && (
                              <div className="mb-8">
                                  <h4 className="font-bold text-white mb-4 border-b border-transparent pb-2 text-xs uppercase tracking-wider text-gray-400">Запасные</h4>
                                  <ul className="space-y-0 text-sm text-gray-400">
                                      {matchDetails.lineup.home.substitutes.map((player, i) => {
                                        const pKey = `home-sub-${player.id || i}`;
                                        const isExp = expandedLineupPlayer === pKey;
                                        const hasInfo = player.birthdate || player.height || player.weight || player.foot || player.marketValue || player.memberSince || player.stats;
                                        const age = calcAge(player.birthdate);
                                        return (
                                        <li key={pKey} data-testid={`lineup-player-${pKey}`}>
                                          <div
                                            className={`flex justify-between items-center py-2 px-1 border-b border-white/[0.04] transition-colors ${hasInfo ? 'cursor-pointer hover:bg-white/[0.03]' : ''}`}
                                            onClick={() => hasInfo && setExpandedLineupPlayer(isExp ? null : pKey)}
                                          >
                                            <div className="flex items-center gap-2.5">
                                              <div className="relative w-6 h-6 flex items-center justify-center shrink-0">
                                                <svg viewBox="0 0 40 36" className="w-full h-full opacity-60">
                                                  <path d="M13 2 L10 3 L2 8 L1 14 L5 16 L9 14 L9 33 L31 33 L31 14 L35 16 L39 14 L38 8 L30 3 L27 2 L23 6 Q20 8 17 6 Z" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="0.7" strokeLinejoin="round" />
                                                  <path d="M13 2 L10 3 L2 8 L1 14 L5 16 L9 14 L9 6 Z" fill="#2563eb" />
                                                  <path d="M27 2 L30 3 L38 8 L39 14 L35 16 L31 14 L31 6 Z" fill="#2563eb" />
                                                  <path d="M13 2 L17 6 Q20 8 23 6 L27 2 L24 1 Q20 0 16 1 Z" fill="#1e3a8a" stroke="#93c5fd" strokeWidth="0.5" />
                                                </svg>
                                                <span className="absolute top-[7px] text-[7px] font-extrabold text-white/60" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}>{player.shirtNumber || '-'}</span>
                                              </div>
                                              {player.country && <img src={`https://flagcdn.com/16x12/${player.country.toLowerCase()}.png`} alt="" className="w-4 h-3 rounded-[1px] object-cover shrink-0 opacity-60" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
                                              <span>{player.name}</span>
                                            </div>
                                            {player.position && <span className="text-xs text-gray-600">{translatePosition(player.position)}</span>}
                                          </div>
                                          {isExp && (
                                            <div className="bg-white/[0.02] border-b border-white/[0.04] px-3 py-2.5">
                                              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                                                {player.birthdate && <div className="flex justify-between"><span className="text-gray-500">Дата рождения</span><span className="text-gray-300">{new Date(player.birthdate).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span></div>}
                                                {age > 0 && <div className="flex justify-between"><span className="text-gray-500">Возраст</span><span className="text-gray-300">{age} лет</span></div>}
                                                {player.height && <div className="flex justify-between"><span className="text-gray-500">Рост</span><span className="text-gray-300">{player.height} см</span></div>}
                                                {player.weight && <div className="flex justify-between"><span className="text-gray-500">Вес</span><span className="text-gray-300">{player.weight} кг</span></div>}
                                                {player.foot && <div className="flex justify-between"><span className="text-gray-500">Нога</span><span className="text-gray-300">{footRuMatch(player.foot)}</span></div>}
                                                {player.marketValue && formatMarketValue(player.marketValue) && <div className="flex justify-between"><span className="text-gray-500">Стоимость</span><span className="text-gray-300">{formatMarketValue(player.marketValue)}</span></div>}
                                                {player.memberSince && <div className="flex justify-between"><span className="text-gray-500">В клубе с</span><span className="text-gray-300">{new Date(player.memberSince).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span></div>}
                                              </div>
                                            </div>
                                          )}
                                        </li>
                                        );
                                      })}
                                  </ul>
                              </div>
                              )}
                           </div>

                           {/* Away Team */}
                           <div>
                              {/* Manager */}
                              {matchDetails.awayManager && (
                              <div className="mb-14">
                                  <div className="flex items-center gap-3 py-1">
                                      <div className="relative w-10 h-10 flex items-center justify-center shrink-0">
                                        <svg viewBox="0 0 40 40" className="w-full h-full">
                                          <circle cx="20" cy="10" r="6" fill="#374151" stroke="#6b7280" strokeWidth="0.8" />
                                          <path d="M8 38 L10 22 Q10 16 16 14 L20 13 L24 14 Q30 16 30 22 L32 38 Z" fill="#1f2937" stroke="#6b7280" strokeWidth="0.8" strokeLinejoin="round" />
                                          <path d="M16 14 L20 20 L24 14" fill="none" stroke="#9ca3af" strokeWidth="0.8" />
                                          <circle cx="20" cy="14.5" r="0.8" fill="#9ca3af" />
                                          <rect x="28" y="24" width="8" height="10" rx="1.5" fill="#374151" stroke="#6b7280" strokeWidth="0.7" />
                                          <line x1="30" y1="27" x2="34" y2="27" stroke="#6b7280" strokeWidth="0.5" />
                                          <line x1="30" y1="29" x2="34" y2="29" stroke="#6b7280" strokeWidth="0.5" />
                                          <line x1="30" y1="31" x2="33" y2="31" stroke="#6b7280" strokeWidth="0.5" />
                                        </svg>
                                      </div>
                                      <div>
                                        <div className="flex items-center gap-1.5">
                                          {matchDetails.awayManager.country && <img src={`https://flagcdn.com/16x12/${matchDetails.awayManager.country.toLowerCase()}.png`} alt="" className="w-4 h-3 rounded-[1px] object-cover shrink-0 opacity-80" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
                                          <span className="text-sm font-bold text-white">{matchDetails.awayManager.name}</span>
                                        </div>
                                        <div className="text-xs text-gray-500 mt-0.5">Главный тренер</div>
                                      </div>
                                  </div>
                              </div>
                              )}

                              {/* Starting XI / Squad */}
                              <div className="mb-8">
                                  <h4 className="font-bold text-white mb-4 border-b border-transparent pb-2 flex justify-between items-center">
                                      <span className="flex items-center gap-2">
                                        <TeamLogo teamName={match.awayTeam.name} logoUrl={match.awayTeamLogo || match.awayTeam.logo} size="sm" className="w-5 h-5" />
                                        {match.awayTeam.name}
                                      </span>
                                      <span className="text-xs text-gray-400 font-normal">
                                        {matchDetails.lineupSource === 'squad' ? 'Состав команды' : 'Основной состав'}
                                      </span>
                                  </h4>
                                  <ul className="space-y-0 text-sm text-gray-300">
                                     {matchDetails.lineup.away.starting.map((player, i) => {
                                       const pKey = `away-s-${player.id || i}`;
                                       const isExp = expandedLineupPlayer === pKey;
                                       const hasInfo = player.birthdate || player.height || player.weight || player.foot || player.marketValue || player.memberSince || player.stats;
                                       const age = calcAge(player.birthdate);
                                       return (
                                       <li key={pKey} data-testid={`lineup-player-${pKey}`}>
                                        <div
                                          className={`flex justify-between items-center py-2 px-1 border-b border-white/[0.04] transition-colors ${hasInfo ? 'cursor-pointer hover:bg-white/[0.03]' : ''}`}
                                          onClick={() => hasInfo && setExpandedLineupPlayer(isExp ? null : pKey)}
                                        >
                                          <div className="flex items-center gap-2.5">
                                            <div className="relative w-6 h-6 flex items-center justify-center shrink-0">
                                              <svg viewBox="0 0 40 36" className="w-full h-full">
                                                <path d="M13 2 L10 3 L2 8 L1 14 L5 16 L9 14 L9 33 L31 33 L31 14 L35 16 L39 14 L38 8 L30 3 L27 2 L23 6 Q20 8 17 6 Z" fill={i === 0 ? '#d97706' : '#dc2626'} stroke={i === 0 ? '#fcd34d' : '#fca5a5'} strokeWidth="0.7" strokeLinejoin="round" />
                                                <path d="M13 2 L10 3 L2 8 L1 14 L5 16 L9 14 L9 6 Z" fill={i === 0 ? '#f59e0b' : '#ef4444'} />
                                                <path d="M27 2 L30 3 L38 8 L39 14 L35 16 L31 14 L31 6 Z" fill={i === 0 ? '#f59e0b' : '#ef4444'} />
                                                <path d="M13 2 L17 6 Q20 8 23 6 L27 2 L24 1 Q20 0 16 1 Z" fill={i === 0 ? '#92400e' : '#991b1b'} stroke={i === 0 ? '#fcd34d' : '#fca5a5'} strokeWidth="0.5" />
                                              </svg>
                                              <span className="absolute top-[7px] text-[7px] font-extrabold text-white" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}>{player.shirtNumber || '-'}</span>
                                            </div>
                                            {player.country && <img src={`https://flagcdn.com/16x12/${player.country.toLowerCase()}.png`} alt="" className="w-4 h-3 rounded-[1px] object-cover shrink-0 opacity-80" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
                                            <span className={i === 0 ? "text-white font-bold" : ""}>{player.name}</span>
                                          </div>
                                          {player.position && <span className="text-xs text-gray-500">{translatePosition(player.position)}</span>}
                                        </div>
                                        {isExp && (
                                          <div className="bg-white/[0.02] border-b border-white/[0.04] px-3 py-2.5">
                                            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                                              {player.birthdate && <div className="flex justify-between"><span className="text-gray-500">Дата рождения</span><span className="text-gray-300">{new Date(player.birthdate).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span></div>}
                                              {age > 0 && <div className="flex justify-between"><span className="text-gray-500">Возраст</span><span className="text-gray-300">{age} лет</span></div>}
                                              {player.height && <div className="flex justify-between"><span className="text-gray-500">Рост</span><span className="text-gray-300">{player.height} см</span></div>}
                                              {player.weight && <div className="flex justify-between"><span className="text-gray-500">Вес</span><span className="text-gray-300">{player.weight} кг</span></div>}
                                              {player.foot && <div className="flex justify-between"><span className="text-gray-500">Нога</span><span className="text-gray-300">{footRuMatch(player.foot)}</span></div>}
                                              {player.marketValue && formatMarketValue(player.marketValue) && <div className="flex justify-between"><span className="text-gray-500">Стоимость</span><span className="text-gray-300">{formatMarketValue(player.marketValue)}</span></div>}
                                              {player.memberSince && <div className="flex justify-between"><span className="text-gray-500">В клубе с</span><span className="text-gray-300">{new Date(player.memberSince).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span></div>}
                                            </div>
                                            {player.stats && (
                                              <div className="flex items-center gap-3 mt-2 pt-2 border-t border-white/[0.04] text-xs">
                                                <span className="text-gray-500">Сезон:</span>
                                                <span className="text-gray-300">{player.stats.appearances} матч.</span>
                                                <span className="text-gray-300">{player.stats.goals} гол.</span>
                                                <span className="text-gray-300">{player.stats.assists} асс.</span>
                                                {player.stats.yellowCards > 0 && <span className="text-yellow-400">{player.stats.yellowCards} ЖК</span>}
                                                {player.stats.redCards > 0 && <span className="text-red-400">{player.stats.redCards} КК</span>}
                                              </div>
                                            )}
                                          </div>
                                        )}
                                       </li>
                                       );
                                     })}
                                  </ul>
                              </div>

                              {/* Substitutes */}
                              {matchDetails.lineup.away.substitutes.length > 0 && (
                              <div className="mb-8">
                                  <h4 className="font-bold text-white mb-4 border-b border-transparent pb-2 text-xs uppercase tracking-wider text-gray-400">Запасные</h4>
                                  <ul className="space-y-0 text-sm text-gray-400">
                                      {matchDetails.lineup.away.substitutes.map((player, i) => {
                                        const pKey = `away-sub-${player.id || i}`;
                                        const isExp = expandedLineupPlayer === pKey;
                                        const hasInfo = player.birthdate || player.height || player.weight || player.foot || player.marketValue || player.memberSince || player.stats;
                                        const age = calcAge(player.birthdate);
                                        return (
                                        <li key={pKey} data-testid={`lineup-player-${pKey}`}>
                                          <div
                                            className={`flex justify-between items-center py-2 px-1 border-b border-white/[0.04] transition-colors ${hasInfo ? 'cursor-pointer hover:bg-white/[0.03]' : ''}`}
                                            onClick={() => hasInfo && setExpandedLineupPlayer(isExp ? null : pKey)}
                                          >
                                            <div className="flex items-center gap-2.5">
                                              <div className="relative w-6 h-6 flex items-center justify-center shrink-0">
                                                <svg viewBox="0 0 40 36" className="w-full h-full opacity-60">
                                                  <path d="M13 2 L10 3 L2 8 L1 14 L5 16 L9 14 L9 33 L31 33 L31 14 L35 16 L39 14 L38 8 L30 3 L27 2 L23 6 Q20 8 17 6 Z" fill="#dc2626" stroke="#fca5a5" strokeWidth="0.7" strokeLinejoin="round" />
                                                  <path d="M13 2 L10 3 L2 8 L1 14 L5 16 L9 14 L9 6 Z" fill="#ef4444" />
                                                  <path d="M27 2 L30 3 L38 8 L39 14 L35 16 L31 14 L31 6 Z" fill="#ef4444" />
                                                  <path d="M13 2 L17 6 Q20 8 23 6 L27 2 L24 1 Q20 0 16 1 Z" fill="#991b1b" stroke="#fca5a5" strokeWidth="0.5" />
                                                </svg>
                                                <span className="absolute top-[7px] text-[7px] font-extrabold text-white/60" style={{ textShadow: '0 1px 2px rgba(0,0,0,0.9)' }}>{player.shirtNumber || '-'}</span>
                                              </div>
                                              {player.country && <img src={`https://flagcdn.com/16x12/${player.country.toLowerCase()}.png`} alt="" className="w-4 h-3 rounded-[1px] object-cover shrink-0 opacity-60" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
                                              <span>{player.name}</span>
                                            </div>
                                            {player.position && <span className="text-xs text-gray-600">{translatePosition(player.position)}</span>}
                                          </div>
                                          {isExp && (
                                            <div className="bg-white/[0.02] border-b border-white/[0.04] px-3 py-2.5">
                                              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                                                {player.birthdate && <div className="flex justify-between"><span className="text-gray-500">Дата рождения</span><span className="text-gray-300">{new Date(player.birthdate).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span></div>}
                                                {age > 0 && <div className="flex justify-between"><span className="text-gray-500">Возраст</span><span className="text-gray-300">{age} лет</span></div>}
                                                {player.height && <div className="flex justify-between"><span className="text-gray-500">Рост</span><span className="text-gray-300">{player.height} см</span></div>}
                                                {player.weight && <div className="flex justify-between"><span className="text-gray-500">Вес</span><span className="text-gray-300">{player.weight} кг</span></div>}
                                                {player.foot && <div className="flex justify-between"><span className="text-gray-500">Нога</span><span className="text-gray-300">{footRuMatch(player.foot)}</span></div>}
                                                {player.marketValue && formatMarketValue(player.marketValue) && <div className="flex justify-between"><span className="text-gray-500">Стоимость</span><span className="text-gray-300">{formatMarketValue(player.marketValue)}</span></div>}
                                                {player.memberSince && <div className="flex justify-between"><span className="text-gray-500">В клубе с</span><span className="text-gray-300">{new Date(player.memberSince).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' })}</span></div>}
                                              </div>
                                            </div>
                                          )}
                                        </li>
                                        );
                                      })}
                                  </ul>
                              </div>
                              )}
                           </div>
                        </div>
                        </>
                        ) : (
                           <div className="text-center py-16 text-gray-500">
                              <Users className="w-12 h-12 mx-auto mb-4 opacity-50" />
                              <p className="text-lg font-medium">Составы недоступны</p>
                              <p className="text-sm mt-2">Информация о составах появится ближе к началу матча</p>
                           </div>
                        )}
                    </div>
                )}

                {activeTab === 'таблица' && (
                  <div className="space-y-4">
                    {isTournamentMatch && leagueId === '1268' && (
                      <div className="flex gap-0 border-b border-white/10 mb-4" data-testid="cup-path-tabs">
                        {([
                          { id: 'rpl' as const, label: 'Путь РПЛ' },
                          { id: 'regional' as const, label: 'Путь регионов' },
                          { id: 'playoff' as const, label: 'Плей-офф' },
                        ]).map(tab => (
                          <button
                            key={tab.id}
                            data-testid={`cup-path-${tab.id}`}
                            onClick={() => {
                              setCupPath(tab.id as any);
                              setStandingsSubTab(tab.id === 'playoff' ? 'playoff' : 'league_phase');
                            }}
                            className={cn(
                              "px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider transition-colors relative",
                              cupPath === tab.id
                                ? "text-orange-400"
                                : "text-muted-foreground hover:text-white"
                            )}
                          >
                            {tab.label}
                            {cupPath === tab.id && (
                              <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-orange-400" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                    {isTournamentMatch && leagueId !== '1268' && (
                      <div className="flex gap-0 border-b border-white/10 mb-4">
                        {([
                          { id: 'league_phase' as StandingsSubTab, label: 'Групповой турнир' },
                          { id: 'playoff' as StandingsSubTab, label: 'Плей-офф' },
                        ]).map(tab => (
                          <button
                            key={tab.id}
                            data-testid={`standings-subtab-${tab.id}`}
                            onClick={() => setStandingsSubTab(tab.id)}
                            className={cn(
                              "px-4 py-2.5 text-[12px] font-semibold uppercase tracking-wider transition-colors relative",
                              standingsSubTab === tab.id
                                ? "text-orange-400"
                                : "text-muted-foreground hover:text-white"
                            )}
                          >
                            {tab.label}
                            {standingsSubTab === tab.id && (
                              <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-orange-400" />
                            )}
                          </button>
                        ))}
                      </div>
                    )}

                    {(!isTournamentMatch || standingsSubTab === 'league_phase') && (
                      <>
                        {leagueGroupStandings.length > 0 ? (
                          <div className="space-y-6">
                            {(leagueId !== '1268' || cupPath === 'rpl') && leagueGroupStandings.length > 0 && leagueGroupStandings.map((group) => (
                              <div key={group.groupName} className="rounded-lg border border-white/10 overflow-hidden" data-testid={`group-${group.groupName}`}>
                                <div className="bg-[#1a1d23] px-4 py-2.5 border-b border-white/10" data-testid={`text-group-header-${group.groupName}`}>
                                  <h3 className="text-sm font-bold text-orange-400 uppercase tracking-wider">{group.groupName}</h3>
                                </div>
                                <div className="overflow-x-auto">
                                  <table className="w-full text-sm">
                                    <thead>
                                      <tr className="text-[11px] text-muted-foreground uppercase border-b border-white/5">
                                        <th className="text-left py-2.5 px-2 w-10">#</th>
                                        <th className="text-left py-2.5 px-2">Команда</th>
                                        <th className="text-center py-2.5 px-2 w-10">И</th>
                                        <th className="text-center py-2.5 px-2 w-10">В</th>
                                        <th className="text-center py-2.5 px-2 w-10">Н</th>
                                        <th className="text-center py-2.5 px-2 w-10">П</th>
                                        <th className="text-center py-2.5 px-2 w-10">ЗМ</th>
                                        <th className="text-center py-2.5 px-2 w-10">ПМ</th>
                                        <th className="text-center py-2.5 px-2 w-10 font-bold">О</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {(group.rows || []).map((row) => {
                                        const isMatchTeam = row.teamId === matchDetails?.homeTeam?.id || row.teamId === matchDetails?.awayTeam?.id;
                                        const isTop2 = row.position <= 2;
                                        return (
                                          <tr
                                            key={row.teamId || row.position}
                                            className={cn(
                                              "border-b border-white/5 hover:bg-white/[0.02] transition-colors",
                                              isMatchTeam && "bg-white/[0.04]"
                                            )}
                                            data-testid={`group-row-${row.teamId || row.position}`}
                                          >
                                            <td className="py-2.5 px-2">
                                              <div className="flex items-center gap-1.5">
                                                <div className={cn(
                                                  "w-0.5 h-5 rounded-full shrink-0",
                                                  isTop2 ? "bg-green-500" : "bg-transparent"
                                                )} />
                                                <span className={cn(
                                                  "text-xs font-bold",
                                                  isTop2 ? "text-green-400" : "text-muted-foreground"
                                                )}>
                                                  {row.position}
                                                </span>
                                              </div>
                                            </td>
                                            <td className="py-2.5 px-2">
                                              <Link href={`/team/${row.teamId}?leagueId=${leagueId}`}>
                                                <div className={cn(
                                                  "flex items-center gap-3 hover:text-accent transition-colors",
                                                  isMatchTeam && "font-bold"
                                                )}>
                                                  <TeamLogo teamName={row.teamName} logoUrl={row.teamId ? `https://bookiesapi.com/api/team_img/soccer/${row.teamId}.png` : undefined} size="md" />
                                                  <span className={cn("font-medium", isMatchTeam ? "text-white font-bold" : "text-white")}>{row.teamName}</span>
                                                </div>
                                              </Link>
                                            </td>
                                            <td className="text-center py-2.5 px-2 text-muted-foreground">{row.played}</td>
                                            <td className="text-center py-2.5 px-2 text-muted-foreground">{row.won}</td>
                                            <td className="text-center py-2.5 px-2 text-muted-foreground">{row.drawn}</td>
                                            <td className="text-center py-2.5 px-2 text-muted-foreground">{row.lost}</td>
                                            <td className="text-center py-2.5 px-2 text-muted-foreground">{row.goalsFor}</td>
                                            <td className="text-center py-2.5 px-2 text-muted-foreground">{row.goalsAgainst}</td>
                                            <td className="text-center py-2.5 px-2 font-bold text-white">{row.points}</td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            ))}
                            {(leagueId !== '1268' || cupPath === 'rpl') && (
                              <div className="flex items-center gap-2 text-xs text-muted-foreground pt-3 pb-1">
                                <div className="w-0.5 h-4 rounded-full bg-green-500" />
                                <span>Выход в плей-офф</span>
                              </div>
                            )}
                            {leagueId === '1268' && cupPath === 'regional' && leagueAllMatches && (() => {
                              const isR0 = (m: any) => !m.round || m.round === 0;
                              const roundDefs: { label: string; filter: (m: any) => boolean }[] = [
                                { label: 'Раунд 1', filter: m => isR0(m) && m.date >= '2025-08-01' && m.date < '2025-08-15' },
                                { label: 'Раунд 2', filter: m => isR0(m) && m.date >= '2025-08-15' && m.date < '2025-09-05' },
                                { label: 'Раунд 3', filter: m => isR0(m) && m.date >= '2025-09-05' && m.date < '2025-09-20' },
                                { label: 'Раунд 4', filter: m => Number(m.round) === 10 && m.date >= '2025-09-01' },
                                { label: 'Раунд 5', filter: m => Number(m.round) === 11 && m.date >= '2025-10-01' },
                                { label: 'Раунд 6', filter: m => Number(m.round) === 12 && m.date >= '2025-10-01' },
                                { label: 'Стыковые матчи', filter: m => Number(m.round) === 122 && m.date >= '2025-11-01' },
                              ];
                              const subRounds: { label: string; matches: any[] }[] = [];
                              for (const def of roundDefs) {
                                const matches = leagueAllMatches.filter(def.filter).sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());
                                if (matches.length > 0) subRounds.push({ label: def.label, matches });
                              }
                              if (subRounds.length === 0) return null;

                              const groupByDate = (matches: any[]) => {
                                const dateMap: Record<string, { ts: number; matches: any[] }> = {};
                                matches.forEach((m: any) => {
                                  const dateObj = m.date ? new Date(m.date) : null;
                                  const d = dateObj && !isNaN(dateObj.getTime())
                                    ? dateObj.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })
                                    : 'Дата не указана';
                                  if (!dateMap[d]) dateMap[d] = { ts: dateObj?.getTime() || 0, matches: [] };
                                  dateMap[d].matches.push(m);
                                });
                                return Object.entries(dateMap).sort((a, b) => a[1].ts - b[1].ts);
                              };

                              return (
                                <div data-testid="regional-path">
                                  <div className="space-y-4">
                                    {subRounds.map(({ label, matches }) => {
                                      const dateGroups = groupByDate(matches);
                                      return (
                                        <div key={label} className="rounded-xl border border-white/5 bg-black/20 overflow-hidden">
                                          <div className="flex items-center gap-2 px-4 py-3 bg-white/[0.05] border-b border-white/5">
                                            <span className="text-sm font-semibold text-gray-300">{label}</span>
                                          </div>
                                          {dateGroups.map(([date, { matches: dateMatches }]) => (
                                            <div key={date}>
                                              <div className="px-4 py-1.5 bg-white/[0.02] border-b border-white/5">
                                                <span className="text-[11px] text-gray-500">{date}</span>
                                              </div>
                                              <div className="divide-y divide-white/5">
                                                {dateMatches.map((match: any, index: number) => (
                                                  <MatchRow
                                                    key={match.id}
                                                    match={match}
                                                    isLast={index === dateMatches.length - 1}
                                                    hideOdds={true}
                                                    hideDate={true}
                                                  />
                                                ))}
                                              </div>
                                            </div>
                                          ))}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        ) : matchDetails?.leagueTable && matchDetails.leagueTable.length > 0 ? (
                          <>
                            <div className="overflow-x-auto">
                              <table className="w-full text-sm">
                                <thead>
                                  <tr className="text-[11px] text-muted-foreground uppercase border-b border-white/5">
                                    <th className="text-left py-3 px-2 w-10">#</th>
                                    <th className="text-left py-3 px-2">Команда</th>
                                    <th className="text-center py-3 px-2 w-20">Ф</th>
                                    <th className="text-center py-3 px-2 w-10">И</th>
                                    <th className="text-center py-3 px-2 w-10">В</th>
                                    <th className="text-center py-3 px-2 w-10">Н</th>
                                    <th className="text-center py-3 px-2 w-10">П</th>
                                    <th className="text-center py-3 px-2 w-10">ЗМ</th>
                                    <th className="text-center py-3 px-2 w-10">ПМ</th>
                                    <th className="text-center py-3 px-2 w-12">РМ</th>
                                    <th className="text-center py-3 px-2 w-10">О</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {matchDetails.leagueTable.map((row) => {
                                    const promo = row.promotion;
                                    const promoName = (promo?.name || '').toLowerCase();
                                    const promoShort = (promo?.shortName || '').toLowerCase();
                                    let zone = '';
                                    if (promoShort === 'rel') zone = 'relegated';
                                    else if (promoShort === 'pro') zone = 'qualified';
                                    else if (promoName === 'playoffs') zone = 'qualified';
                                    else if (promoName.includes('qualification')) zone = 'playoff';
                                    else if (promoShort === 'playoff' || promoName.includes('playoff')) zone = 'playoff';
                                    else if (!promo && row.position >= 25 && matchDetails.leagueTable.length >= 25) {
                                      const hasAnyPromo = matchDetails.leagueTable.some(s => s.promotion);
                                      if (hasAnyPromo) zone = 'eliminated';
                                    }
                                    return (
                                      <tr
                                        key={row.position}
                                        className="border-b border-white/5 hover:bg-white/[0.02] transition-colors"
                                        data-testid={`standings-row-${row.position}`}
                                      >
                                        <td className="py-3 px-2">
                                          <div className="flex items-center gap-1.5">
                                            <div className={cn(
                                              "w-0.5 h-5 rounded-full shrink-0",
                                              zone === 'qualified' ? "bg-green-500" :
                                              zone === 'playoff' ? "bg-amber-500" :
                                              (zone === 'eliminated' || zone === 'relegated') ? "bg-red-500" :
                                              "bg-transparent"
                                            )} />
                                            <span className={cn(
                                              "text-xs font-bold",
                                              zone === 'qualified' ? "text-green-400" :
                                              zone === 'playoff' ? "text-amber-400" :
                                              (zone === 'eliminated' || zone === 'relegated') ? "text-red-400" :
                                              "text-muted-foreground"
                                            )}>
                                              {row.position}
                                            </span>
                                          </div>
                                        </td>
                                        <td className="py-3 px-2">
                                          <Link href={`/team/${row.teamId}?leagueId=${leagueId}`}>
                                            <div className="flex items-center gap-3 hover:text-accent transition-colors">
                                              <TeamLogo teamName={row.teamName} logoUrl={row.teamId ? `https://bookiesapi.com/api/team_img/soccer/${row.teamId}.png` : undefined} size="md" />
                                              <span className="font-medium text-white">{row.teamName}</span>
                                            </div>
                                          </Link>
                                        </td>
                                        <td className="py-3 px-2">
                                          <div className="flex items-center justify-center gap-1" data-testid={`form-dots-${row.position}`}>
                                            {(teamFormMap.get(String(row.teamId)) || []).map((result, i) => (
                                              <div
                                                key={i}
                                                className={cn(
                                                  "w-2 h-2 rounded-full",
                                                  result === 'W' ? "bg-green-500" :
                                                  result === 'L' ? "bg-red-500" :
                                                  "bg-amber-500"
                                                )}
                                              />
                                            ))}
                                          </div>
                                        </td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.played}</td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.won}</td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.drawn}</td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.lost}</td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.goalsFor}</td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.goalsAgainst}</td>
                                        <td className="text-center py-3 px-2 text-muted-foreground">{row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}</td>
                                        <td className="text-center py-3 px-2 font-bold text-white">{row.points}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground pt-3 pb-1">
                              <div className="flex items-center gap-2">
                                <div className="w-0.5 h-4 rounded-full bg-green-500" />
                                <span>{isTournamentMatch ? 'Плей-офф' : 'Выход в еврокубки'}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="w-0.5 h-4 rounded-full bg-amber-500" />
                                <span>{isTournamentMatch ? 'Квал. плей-офф' : 'Стыковые матчи'}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <div className="w-0.5 h-4 rounded-full bg-red-500" />
                                <span>Вылет</span>
                              </div>
                            </div>
                          </>
                        ) : isLoading ? (
                          <div className="py-12 text-center">
                            <Loader2 className="w-8 h-8 text-muted-foreground/50 mx-auto mb-3 animate-spin" />
                            <p className="text-muted-foreground text-sm">Загрузка таблицы...</p>
                          </div>
                        ) : (
                          <div className="py-12 text-center">
                            <Trophy className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
                            <p className="text-muted-foreground text-sm">Нет данных турнирной таблицы</p>
                          </div>
                        )}
                      </>
                    )}

                    {isTournamentMatch && standingsSubTab === 'playoff' && (
                      <>
                        {leagueId === '1268' && (
                          <div className="text-center py-3">
                            <span className="text-lg font-bold text-muted-foreground">Путь РПЛ</span>
                          </div>
                        )}
                        <PlayoffBracket
                          standings={leagueStandings.length > 0 ? leagueStandings : (matchDetails?.leagueTable || [])}
                          matches={leagueAllMatches}
                          leagueId={leagueId || ''}
                          hasGroupStage={leagueGroupStandings.length > 0}
                        />
                        {leagueId === '1268' && (
                          <>
                            <div className="text-center py-3">
                              <span className="text-lg font-bold text-muted-foreground">Путь регионов</span>
                            </div>
                            <PlayoffBracket
                              standings={leagueStandings.length > 0 ? leagueStandings : (matchDetails?.leagueTable || [])}
                              matches={leagueAllMatches}
                              leagueId={leagueId || ''}
                              hasGroupStage={leagueGroupStandings.length > 0}
                              regionalMode
                            />
                          </>
                        )}
                      </>
                    )}
                  </div>
                )}
            </div>
        </main>

        {/* Right Sidebar */}
        <aside className="w-80 hidden xl:block h-fit space-y-6">
           {/* TODO: Match of the Day widget - needs API endpoint for featured/highlighted matches
           <div className="glass-card rounded-2xl p-5 relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                 <Star className="w-24 h-24 text-white rotate-12" />
              </div>

              <div className="flex items-center justify-between mb-4 relative z-10">
                <h4 className="font-black text-sm uppercase tracking-widest text-white flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-accent shadow-[0_0_10px_#0ea5e9]"></div>
                  Матч дня
                </h4>
                <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold text-white border border-transparent">
                  {featuredMatch?.league}
                </span>
              </div>

              <div className="flex flex-col items-center relative z-10">
                  <div className="flex items-center justify-center w-full mb-4 gap-4">
                      <div className="flex flex-col items-center gap-2">
                        <div className="w-14 h-14 rounded-full bg-gradient-to-br from-white/10 to-white/5 border border-transparent flex items-center justify-center shadow-xl">
                           <span className="font-black text-sm text-white">{featuredMatch?.homeTeam?.name?.slice(0,2)}</span>
                        </div>
                        <span className="text-xs font-bold text-gray-300">{featuredMatch?.homeTeam?.name}</span>
                      </div>

                      <div className="flex flex-col items-center">
                        <span className="text-2xl font-black text-white leading-none mb-1">VS</span>
                        <span className="text-xs font-bold text-accent bg-accent/10 px-2 py-0.5 rounded">{featuredMatch?.time}</span>
                      </div>

                      <div className="flex flex-col items-center gap-2">
                        <div className="w-14 h-14 rounded-full bg-gradient-to-br from-white/10 to-white/5 border border-transparent flex items-center justify-center shadow-xl">
                           <span className="font-black text-sm text-white">{featuredMatch?.awayTeam?.name?.slice(0,2)}</span>
                        </div>
                        <span className="text-xs font-bold text-gray-300">{featuredMatch?.awayTeam?.name}</span>
                      </div>
                  </div>

                  <Button className="w-full bg-white/5 hover:bg-accent hover:text-white text-gray-300 border border-transparent transition-all duration-300 group-hover:shadow-[0_0_20px_rgba(14,165,233,0.3)] font-bold">
                    Статистика и прогнозы
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
              </div>
           </div>
           */}

           <LiveNowWidget sport="soccer" />
        </aside>
      </div>

      {playerPopup && (() => {
        const p = playerPopup.player;
        const age = calcAge(p.birthdate);
        const normalize = (s: string) => s.toLowerCase().replace(/[ёЁ]/g, 'е').replace(/\s+/g, ' ').trim();
        const playerNorm = normalize(p.name || '');
        const playerLastName = playerNorm.split(' ').pop() || playerNorm;
        const playerAliases: string[] = (p.nameAliases || []).map((a: string) => normalize(a));
        const nameMatch = (candidate: string) => {
          if (!candidate || !playerNorm) return false;
          const cn = normalize(candidate);
          if (cn === playerNorm || playerNorm === cn) return true;
          if (cn.includes(playerNorm) || playerNorm.includes(cn)) return true;
          const cLast = cn.split(' ').pop() || cn;
          if (playerLastName.length >= 4 && cLast.length >= 4 && playerLastName === cLast) return true;
          for (const alias of playerAliases) {
            if (cn === alias || cn.includes(alias) || alias.includes(cn)) return true;
            const aliasLast = alias.split(' ').pop() || alias;
            if (aliasLast.length >= 4 && cLast.length >= 4 && aliasLast === cLast) return true;
          }
          return false;
        };
        const nameInEventText = (text: string) => {
          const normText = normalize(text);
          if (normText.includes(playerNorm)) return true;
          for (const alias of playerAliases) {
            if (alias.length >= 3 && normText.includes(alias)) return true;
          }
          if (playerLastName.length >= 5) {
            const words = normText.split(/\s+/);
            return words.some(w => w === playerLastName);
          }
          return false;
        };
        const matchEventsForPlayer: { type: string; minute: string; detail?: string }[] = [];
        if (matchDetails?.events && playerNorm) {
          for (const ev of matchDetails.events) {
            const evText = ev.text || '';
            const lowerText = evText.toLowerCase();
            const min = ev.minute ? ev.minute + "'" : (() => { const m = evText.match(/^(\d+(?:\s*\+\s*\d+)?)'/); return m ? m[1].replace(/\s/g, '') + "'" : ''; })();
            const scorerNorm = normalize(ev.scorer || '');
            const assistNorm = normalize(ev.assist || '');
            const isGoalEv = (lowerText.includes('гол') && !lowerText.includes('автогол')) || ev.eventType === 'goal';
            const isOwnGoalEv = lowerText.includes('автогол') || ev.eventType === 'own_goal';
            const isYellowEv = lowerText.includes('жёлтая карточка');
            const isSecondYellowEv = lowerText.includes('2-я жёлтая');
            const isRedEv = lowerText.includes('красная карточка');
            const isSubEv = lowerText.includes('замена');
            const scorerById = p.id && ev.scorerPlayerId === p.id;
            const assistById = p.id && ev.assistPlayerId === p.id;
            const scorerHit = scorerById || (scorerNorm ? nameMatch(scorerNorm) : false);
            const assistHit = assistById || (assistNorm ? nameMatch(assistNorm) : false);
            const textHit = nameInEventText(evText);
            if (isGoalEv || isOwnGoalEv) {
              if (scorerHit || (!scorerNorm && textHit)) {
                if (isOwnGoalEv) {
                  matchEventsForPlayer.push({ type: 'own_goal', minute: min });
                } else if (lowerText.includes('пенальти') || lowerText.includes('penalty')) {
                  matchEventsForPlayer.push({ type: 'penalty_goal', minute: min });
                } else {
                  matchEventsForPlayer.push({ type: 'goal', minute: min });
                }
              }
            }
            if (assistHit) {
              matchEventsForPlayer.push({ type: 'assist', minute: min });
            }
            if ((isYellowEv || isRedEv) && textHit) {
              if (isSecondYellowEv) {
                matchEventsForPlayer.push({ type: 'second_yellow', minute: min });
              } else if (isYellowEv) {
                matchEventsForPlayer.push({ type: 'yellow', minute: min });
              }
              if (isRedEv) {
                matchEventsForPlayer.push({ type: 'red', minute: min });
              }
            }
            if (isSubEv && textHit) {
              const stripped = evText
                .replace(/^\d+(?:\s*\+\s*\d+)?'?\s*[-~]?\s*/, '')
                .replace(/(?:Замена|Substitution)\s*/i, '')
                .replace(/\([^)]*\)/g, '')
                .trim();
              const parts = stripped.split(/\s+/).filter(Boolean);
              if (parts.length >= 2) {
                const firstPlayerName = normalize(parts[0]);
                if (nameMatch(firstPlayerName) || (playerLastName.length >= 4 && firstPlayerName === playerLastName)) {
                  matchEventsForPlayer.push({ type: 'sub_out', minute: min });
                } else {
                  matchEventsForPlayer.push({ type: 'sub_in', minute: min });
                }
              }
            }
          }
        }
        const isStarting = matchDetails?.lineup ? (
          [...(matchDetails.lineup.home?.starting || []), ...(matchDetails.lineup.away?.starting || [])].some(pl => pl.id === p.id)
        ) : false;
        const isSub = matchDetails?.lineup ? (
          [...(matchDetails.lineup.home?.substitutes || []), ...(matchDetails.lineup.away?.substitutes || [])].some(pl => pl.id === p.id)
        ) : false;
        return (
          <div className="fixed inset-0 z-[100] flex items-center justify-center" onClick={() => setPlayerPopup(null)} data-testid="player-popup-overlay">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
            <div className="relative w-[340px] max-w-[90vw] rounded-xl border border-white/10 bg-[#0f1923] shadow-2xl overflow-hidden max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()} data-testid="player-popup">
              <div className="bg-gradient-to-r from-blue-600/20 to-blue-400/10 px-5 py-4 border-b border-white/5">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-white/10 border border-white/10 flex items-center justify-center">
                    {p.shirtNumber ? (
                      <span className="text-lg font-black text-white">{p.shirtNumber}</span>
                    ) : (
                      <User className="w-6 h-6 text-white/50" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-base font-bold text-white truncate">{p.name}</div>
                    <div className="flex items-center gap-2 mt-0.5">
                      {p.country && <img src={`https://flagcdn.com/16x12/${p.country.toLowerCase()}.png`} alt="" className="w-4 h-3 rounded-[1px] object-cover opacity-80" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />}
                      {p.position && <span className="text-xs text-gray-400">{translatePosition(p.position)}</span>}
                      {playerPopup.teamName && <span className="text-xs text-gray-500">• {playerPopup.teamName}</span>}
                    </div>
                  </div>
                  <button onClick={() => setPlayerPopup(null)} className="w-7 h-7 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-400 hover:text-white transition-colors" data-testid="button-close-player-popup">
                    <span className="text-lg leading-none">×</span>
                  </button>
                </div>
              </div>
              {matchEventsForPlayer.length > 0 && (
                <div className="px-5 py-3 border-b border-white/5">
                  <div className="text-[11px] text-gray-500 uppercase tracking-wider font-medium mb-2">В этом матче</div>
                  <div className="flex flex-wrap gap-1.5">
                    {matchEventsForPlayer.map((ev, idx) => {
                      let icon: JSX.Element | null = null;
                      let label = '';
                      let color = 'bg-white/[0.06] text-gray-300';
                      if (ev.type === 'goal') { icon = <span className="text-[11px]">⚽</span>; label = `Гол ${ev.minute}`; color = 'bg-green-500/15 text-green-400'; }
                      else if (ev.type === 'penalty_goal') { icon = <span className="text-[11px]">⚽</span>; label = `Пен ${ev.minute}`; color = 'bg-green-500/15 text-green-400'; }
                      else if (ev.type === 'own_goal') { icon = <span className="text-[11px]">⚽</span>; label = `Автогол ${ev.minute}`; color = 'bg-red-500/15 text-red-400'; }
                      else if (ev.type === 'assist') { icon = <span className="text-[11px]">👟</span>; label = `Ассист ${ev.minute}`; color = 'bg-blue-500/15 text-blue-400'; }
                      else if (ev.type === 'yellow') { icon = <div className="w-2.5 h-3.5 rounded-[1px] bg-yellow-400 shrink-0" />; label = ev.minute; color = 'bg-yellow-500/15 text-yellow-400'; }
                      else if (ev.type === 'second_yellow') { icon = <div className="relative w-4 h-3.5 shrink-0"><div className="absolute left-0 top-0 w-2.5 h-3.5 rounded-[1px] bg-yellow-400" /><div className="absolute left-1.5 top-0 w-2.5 h-3.5 rounded-[1px] bg-red-500" /></div>; label = ev.minute; color = 'bg-red-500/15 text-red-400'; }
                      else if (ev.type === 'red') { icon = <div className="w-2.5 h-3.5 rounded-[1px] bg-red-500 shrink-0" />; label = ev.minute; color = 'bg-red-500/15 text-red-400'; }
                      else if (ev.type === 'sub_in') { icon = <span className="text-green-400 text-xs">▲</span>; label = `Вышел ${ev.minute}`; color = 'bg-green-500/10 text-green-400'; }
                      else if (ev.type === 'sub_out') { icon = <span className="text-red-400 text-xs">▼</span>; label = `Заменён ${ev.minute}`; color = 'bg-red-500/10 text-red-400'; }
                      return (
                        <span key={idx} className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium ${color}`}>
                          {icon} {label}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
              {(isStarting || isSub) && matchEventsForPlayer.length === 0 && (
                <div className="px-5 py-3 border-b border-white/5">
                  <div className="text-[11px] text-gray-500 uppercase tracking-wider font-medium mb-2">В этом матче</div>
                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-white/[0.06] text-gray-400">
                    {isStarting ? '⬆ В стартовом составе' : '🪑 В запасе'}
                  </span>
                </div>
              )}
              {(() => {
                const validHeight = p.height && p.height > 0;
                const validWeight = p.weight && p.weight > 0;
                const validMarketValue = p.marketValue && formatMarketValue(p.marketValue);
                const validMemberSince = p.memberSince && new Date(p.memberSince).getFullYear() > 1971;
                const hasAnyInfo = p.birthdate || validHeight || validWeight || p.foot || validMarketValue || validMemberSince || p.stats;
                if (!hasAnyInfo && matchEventsForPlayer.length === 0 && !isStarting && !isSub) {
                  return (
                    <div className="px-5 py-6 text-center">
                      <p className="text-sm text-gray-500">Подробная информация недоступна</p>
                    </div>
                  );
                }
                if (!hasAnyInfo) return null;
                return (
                  <div className="px-5 py-4 space-y-2.5">
                    {p.birthdate && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-gray-500">Дата рождения</span>
                        <span className="text-sm text-gray-200">{new Date(p.birthdate).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                      </div>
                    )}
                    {age > 0 && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-gray-500">Возраст</span>
                        <span className="text-sm text-gray-200">{age} {age % 10 === 1 && age % 100 !== 11 ? 'год' : (age % 10 >= 2 && age % 10 <= 4 && (age % 100 < 10 || age % 100 >= 20)) ? 'года' : 'лет'}</span>
                      </div>
                    )}
                    {validHeight && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-gray-500">Рост</span>
                        <span className="text-sm text-gray-200">{p.height} см</span>
                      </div>
                    )}
                    {validWeight && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-gray-500">Вес</span>
                        <span className="text-sm text-gray-200">{p.weight} кг</span>
                      </div>
                    )}
                    {p.foot && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-gray-500">Рабочая нога</span>
                        <span className="text-sm text-gray-200">{footRuMatch(p.foot)}</span>
                      </div>
                    )}
                    {validMarketValue && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-gray-500">Рыночная стоимость</span>
                        <span className="text-sm font-semibold text-green-400">{validMarketValue}</span>
                      </div>
                    )}
                    {validMemberSince && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-gray-500">В клубе с</span>
                        <span className="text-sm text-gray-200">{new Date(p.memberSince).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}</span>
                      </div>
                    )}
                  </div>
                );
              })()}
              {p.stats && (
                <div className="px-5 py-4 border-t border-white/5">
                  <div className="text-[11px] text-gray-500 uppercase tracking-wider font-medium mb-3">Статистика сезона</div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="bg-white/[0.03] rounded-lg p-2.5 text-center">
                      <div className="text-lg font-bold text-white">{p.stats.appearances}</div>
                      <div className="text-[10px] text-gray-500 mt-0.5">Матчи</div>
                    </div>
                    <div className="bg-white/[0.03] rounded-lg p-2.5 text-center">
                      <div className="text-lg font-bold text-white">{p.stats.goals}</div>
                      <div className="text-[10px] text-gray-500 mt-0.5">Голы</div>
                    </div>
                    <div className="bg-white/[0.03] rounded-lg p-2.5 text-center">
                      <div className="text-lg font-bold text-white">{p.stats.assists}</div>
                      <div className="text-[10px] text-gray-500 mt-0.5">Ассисты</div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-2">
                    <div className="bg-white/[0.03] rounded-lg p-2.5 text-center">
                      <div className="text-lg font-bold text-white">{p.stats.minutesPlayed}'</div>
                      <div className="text-[10px] text-gray-500 mt-0.5">Минуты</div>
                    </div>
                    <div className="bg-white/[0.03] rounded-lg p-2.5 text-center">
                      <div className="text-lg font-bold text-yellow-400">{p.stats.yellowCards}</div>
                      <div className="text-[10px] text-gray-500 mt-0.5">ЖК</div>
                    </div>
                    <div className="bg-white/[0.03] rounded-lg p-2.5 text-center">
                      <div className="text-lg font-bold text-red-400">{p.stats.redCards}</div>
                      <div className="text-[10px] text-gray-500 mt-0.5">КК</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}