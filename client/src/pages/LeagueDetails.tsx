import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { LeagueDetails as LeagueDetailsType, LeagueTableRow, LeagueTopPlayer, Match } from "@/types";
import { TeamLogo } from "@/components/TeamLogo";
import { MatchRow } from "@/components/MatchRow";
import { LeagueFlag } from "@/components/LeagueFlag";
import { PlayoffBracket } from "@/components/PlayoffBracket";
import { useParams, Link } from "wouter";
import { useFavorites } from "@/context/FavoritesContext";
import { cn } from "@/lib/utils";
import { Star, Pin, Trophy, ArrowLeft, Calendar, Table2, Loader2, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState, useEffect, useMemo } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type TabType = 'tournament' | 'calendar' | 'standings';
type StandingsSubTab = 'league_phase' | 'playoff';

const TOURNAMENT_LEAGUE_IDS = new Set([
  '1040', '1067', '34541',
  '309', '32482',
  '36174',
  '38252', '38266',
  '251', '308',
  '438', '451',
  '1268',
]);

type MatchType = {
  id: string;
  date: string;
  time: string;
  status: 'LIVE' | 'FINISHED' | 'SCHEDULED';
  homeTeam: { id?: string; name: string; logo: string; score?: number };
  awayTeam: { id?: string; name: string; logo: string; score?: number };
  round: number;
  minute?: number;
  isLive?: boolean;
  leagueId?: string;
  sport?: string;
};

export default function LeagueDetails() {
  const { id } = useParams<{ id: string }>();
  const { isPinnedLeague, togglePinnedLeague, isFavoriteMatch, toggleFavoriteMatch } = useFavorites();
  const [activeTab, setActiveTab] = useState<TabType>('tournament');
  const [selectedSeason, setSelectedSeason] = useState('2025/2026');
  const [calendarSubTab, setCalendarSubTab] = useState<'upcoming' | 'finished' | 'rounds'>('upcoming');
  const [standingsSubTab, setStandingsSubTab] = useState<StandingsSubTab>('league_phase');
  const [cupPath, setCupPath] = useState<'rpl' | 'regional' | 'playoff'>('rpl');

  // API state
  const [leagueData, setLeagueData] = useState<LeagueDetailsType | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fixturesData, setFixturesData] = useState<{ scheduled: any[]; finished: any[]; teamForm?: Record<string, ('W' | 'D' | 'L')[]> } | null>(null);
  const [dataComplete, setDataComplete] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    const fetchData = async () => {
      setIsLoading(true);
      setError(null);
      setDataComplete(false);

      try {
        const res = await fetch(`/api/leagues/${id}`);
        const json = await res.json();
        if (cancelled) return;

        if (json.success && json.data) {
          setLeagueData(json.data);
          if (json.data.matches && json.data.matches.length > 0) {
            const scheduled = json.data.matches.filter((m: any) => m.status !== 'finished');
            const finished = json.data.matches.filter((m: any) => m.status === 'finished');
            scheduled.sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime());
            finished.sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
            setFixturesData({ scheduled, finished });
          }
        } else {
          setError('League not found');
        }
      } catch (err) {
        console.error('Error fetching league data:', err);
        if (!cancelled) {
          setError('Failed to load league data');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    fetchData();
    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    if (!id || isLoading) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout>;
    let attempts = 0;

    const fetchFixtures = async () => {
      try {
        const res = await fetch(`/api/leagues/${id}/fixtures`);
        const json = await res.json();
        if (cancelled) return;

        if (json.success && json.data) {
          setFixturesData(json.data);
          setDataComplete(!!json.complete);

          if (!json.complete) {
            attempts++;
            const delay = attempts <= 3 ? 3000 : attempts <= 8 ? 8000 : 20000;
            if (attempts < 30) {
              retryTimer = setTimeout(fetchFixtures, delay);
            }
          }
        }
      } catch (err) {
        console.error('Error fetching fixtures:', err);
      }
    };

    fetchFixtures();
    return () => { cancelled = true; clearTimeout(retryTimer); };
  }, [id, isLoading]);

  const LEAGUE_NAME_RU: Record<string, string> = {
    'Premier League': 'Премьер-лига',
    'La Liga': 'Ла Лига',
    'LaLiga': 'Ла Лига',
    'LaLiga2': 'Ла Лига 2',
    'Serie A': 'Серия А',
    'Serie B': 'Серия Б',
    'Serie C': 'Серия С',
    'Bundesliga': 'Бундеслига',
    'Ligue 1': 'Лига 1',
    'Ligue 2': 'Лига 2',
    'Süper Lig': 'Суперлига',
    'J1 League': 'Джей-лига 1',
    'J2 League': 'Джей-лига 2',
    'K League 1': 'К-лига 1',
    'K League 2': 'К-лига 2',
    'A-League': 'А-лига',
    'Brasileirão': 'Бразилейран',
    'Liga Portugal': 'Лига Португалии',
    'Champions League': 'Лига чемпионов',
    'Europa League': 'Лига Европы',
    'Europa Conference League': 'Лига конференций',
    'Championship': 'Чемпионшип',
    'Eredivisie': 'Эредивизие',
    'Primeira Liga': 'Примейра лига',
    'Super Lig': 'Суперлига',
    'Premier Liga': 'Премьер-лига',
    'Jupiler Pro League': 'Жюпиле Про-лига',
    'Super League': 'Суперлига',
    'Premiership': 'Премьершип',
    'MLS': 'МЛС',
    'World Cup': 'Чемпионат мира',
    'Euro': 'Чемпионат Европы',
    'Nations League': 'Лига наций',
    'FA Cup': 'Кубок Англии',
    'Copa del Rey': 'Кубок Испании',
    'DFB Pokal': 'Кубок Германии',
    'Coppa Italia': 'Кубок Италии',
    'Coupe de France': 'Кубок Франции',
    '1. Liga': 'Первая лига (ФНЛ)',
    '2. Liga': 'Вторая лига',
    'Liga Nacional': 'Национальная лига',
    'Liga MX': 'Лига МХ',
    'Liga Profesional': 'Профессиональная лига',
    'Liga BetPlay': 'Лига БетПлэй',
    'Primera Division': 'Первый дивизион',
    'Segunda Division': 'Второй дивизион',
    'Superliga': 'Суперлига',
    'Ekstraklasa': 'Экстракласса',
    'Allsvenskan': 'Алльсвенскан',
    'Eliteserien': 'Элитесерия',
    'Veikkausliiga': 'Вейккауслиига',
    'Pro League': 'Про-лига',
    'First League': 'Первая лига',
    'Second League': 'Вторая лига',
    'Third League': 'Третья лига',
    'Cup': 'Кубок',
    'League Cup': 'Кубок лиги',
    'Super Cup': 'Суперкубок',
  };
  const LEAGUE_PARTS_RU: Record<string, string> = {
    'Clausura': 'Клаусура',
    'Apertura': 'Апертура',
    'Playoffs': 'Плей-офф',
    'Play-offs': 'Плей-офф',
    'Qualification': 'Квалификация',
    'Relegation': 'Плей-аут',
    'Group Stage': 'Групповой этап',
    'Round of 16': '1/8 финала',
    'Quarter-finals': 'Четвертьфинал',
    'Semi-finals': 'Полуфинал',
    'Final': 'Финал',
    'Regular Season': 'Регулярный сезон',
    'Championship Round': 'Чемпионский раунд',
    'Relegation Round': 'Раунд на вылет',
  };
  const rawLeagueName = leagueData?.name || `League ${id}`;
  const translateLeagueName = (name: string): string => {
    if (LEAGUE_NAME_RU[name]) return LEAGUE_NAME_RU[name];
    for (const [eng, rus] of Object.entries(LEAGUE_NAME_RU)) {
      if (name.startsWith(eng + ' ') || name.startsWith(eng + ',')) {
        let result = rus + name.slice(eng.length);
        for (const [part, partRu] of Object.entries(LEAGUE_PARTS_RU)) {
          result = result.replace(part, partRu);
        }
        return result;
      }
      if (name === eng) return rus;
    }
    let result = name;
    for (const [part, partRu] of Object.entries(LEAGUE_PARTS_RU)) {
      result = result.replace(part, partRu);
    }
    return result;
  };
  const strippedCountryName = rawLeagueName.includes(' - ') ? rawLeagueName.split(' - ').slice(1).join(' - ') : rawLeagueName;
  const translatedName = translateLeagueName(strippedCountryName);
  const leagueName = translatedName.replace(/\s+\d{2}\/\d{2}$/, '').replace(/\s+\d{4}\/\d{4}$/, '').replace(/\s+I$/, '');
  const COUNTRY_CODE_RU: Record<string, string> = {
    'gb': 'Англия', 'en': 'Англия', 'es': 'Испания', 'it': 'Италия',
    'de': 'Германия', 'fr': 'Франция', 'pt': 'Португалия', 'nl': 'Нидерланды',
    'be': 'Бельгия', 'tr': 'Турция', 'ru': 'Россия', 'ua': 'Украина',
    'pl': 'Польша', 'cz': 'Чехия', 'at': 'Австрия', 'ch': 'Швейцария',
    'se': 'Швеция', 'no': 'Норвегия', 'dk': 'Дания', 'fi': 'Финляндия',
    'br': 'Бразилия', 'ar': 'Аргентина', 'mx': 'Мексика', 'us': 'США',
    'jp': 'Япония', 'kr': 'Южная Корея', 'cn': 'Китай', 'au': 'Австралия',
    'sa': 'Саудовская Аравия', 'ae': 'ОАЭ', 'qa': 'Катар', 'il': 'Израиль',
    'gr': 'Греция', 'hr': 'Хорватия', 'rs': 'Сербия', 'ro': 'Румыния',
    'bg': 'Болгария', 'sk': 'Словакия', 'si': 'Словения', 'hu': 'Венгрия',
    'ie': 'Ирландия', 'sc': 'Шотландия', 'cy': 'Кипр', 'is': 'Исландия',
    'ee': 'Эстония', 'lv': 'Латвия', 'lt': 'Литва', 'by': 'Беларусь',
    'ge': 'Грузия', 'az': 'Азербайджан', 'kz': 'Казахстан', 'uz': 'Узбекистан',
    'cl': 'Чили', 'co': 'Колумбия', 'pe': 'Перу', 'ec': 'Эквадор',
    'uy': 'Уругвай', 'py': 'Парагвай', 've': 'Венесуэла', 'bo': 'Боливия',
  };
  const rawCountry = leagueData?.country || '';
  const leagueCountry = COUNTRY_CODE_RU[rawCountry.toLowerCase()] || rawCountry;
  const countryCode = leagueData?.countryCode || '';
  const standings = leagueData?.standings || [];
  const groupStandings = (leagueData as any)?.groupStandings || [];
  const topScorers = leagueData?.topScorers || [];
  const topAssists = leagueData?.topAssists || [];
  const season = leagueData?.season;
  const isTournament = id ? TOURNAMENT_LEAGUE_IDS.has(id) : false;

  // Helper to convert raw API match to MatchType
  const convertApiMatch = (m: any): MatchType => ({
    id: m.id,
    leagueId: m.leagueId,
    time: m.time || '',
    date: m.date || '',
    status: (m.status?.toUpperCase() || 'SCHEDULED') as 'LIVE' | 'FINISHED' | 'SCHEDULED',
    homeTeam: {
      id: m.homeTeamId || m.homeTeam?.id || '',
      name: typeof m.homeTeam === 'string' ? m.homeTeam : m.homeTeam?.name || '',
      score: m.homeScore,
      logo: m.homeTeamLogo || ''
    },
    awayTeam: {
      id: m.awayTeamId || m.awayTeam?.id || '',
      name: typeof m.awayTeam === 'string' ? m.awayTeam : m.awayTeam?.name || '',
      score: m.awayScore,
      logo: m.awayTeamLogo || ''
    },
    minute: m.liveData?.currentMinute,
    isLive: m.status === 'live',
    round: m.round || m.extra?.round || 0,
    sport: m.sport,
  });

  // Transform API matches from league details
  const convertedMatches: MatchType[] = (leagueData?.matches || []).map(convertApiMatch);

  // Transform fixtures from dedicated endpoint (all upcoming + finished)
  const fixtureScheduled: MatchType[] = (fixturesData?.scheduled || []).map(convertApiMatch);
  const fixtureFinished: MatchType[] = (fixturesData?.finished || []).map(convertApiMatch);

  const teamFormMap = useMemo(() => {
    const serverForm = fixturesData?.teamForm;
    if (serverForm && typeof serverForm === 'object') {
      const map = new Map<string, ('W' | 'D' | 'L')[]>();
      for (const [teamId, form] of Object.entries(serverForm)) {
        map.set(teamId, form as ('W' | 'D' | 'L')[]);
      }
      return map;
    }
    return new Map<string, ('W' | 'D' | 'L')[]>();
  }, [fixturesData?.teamForm]);

  // Convert MatchType to Match for MatchRow component (runtime shape has homeTeam as object)
  const toMatch = (m: MatchType): any => ({
    id: m.id,
    homeTeam: m.homeTeam,
    awayTeam: m.awayTeam,
    homeScore: m.homeTeam.score,
    awayScore: m.awayTeam.score,
    homeTeamId: m.homeTeam.id || '',
    awayTeamId: m.awayTeam.id || '',
    homeTeamLogo: m.homeTeam.logo,
    awayTeamLogo: m.awayTeam.logo,
    league: leagueData?.name || '',
    leagueId: m.leagueId,
    status: m.status.toLowerCase(),
    time: m.time,
    date: m.date,
    minute: m.minute,
    round: m.round,
    sport: m.sport || 'soccer',
    penaltyScore: m.penaltyScore,
  });

  // Merge fixtures + league matches, deduplicate by ID with status priority: LIVE > FINISHED > SCHEDULED
  // When same status, prefer fixture data (has richer round info)
  const mergeMatches = (sources: MatchType[][]): MatchType[] => {
    const map = new Map<string, MatchType>();
    const statusPriority = (s: string) => s === 'LIVE' ? 3 : s === 'FINISHED' ? 2 : 1;
    for (const arr of sources) {
      for (const m of arr) {
        const existing = map.get(m.id);
        if (!existing) {
          map.set(m.id, m);
        } else if (statusPriority(m.status) > statusPriority(existing.status)) {
          map.set(m.id, { ...m, round: m.round || existing.round });
        } else if (statusPriority(m.status) === statusPriority(existing.status) && m.round && !existing.round) {
          map.set(m.id, { ...existing, round: m.round });
        }
      }
    }
    return Array.from(map.values());
  };
  const allMatches = mergeMatches([
    convertedMatches.filter(m => m.status === 'LIVE'),
    fixtureFinished,
    convertedMatches.filter(m => m.status === 'FINISHED'),
    fixtureScheduled,
    convertedMatches.filter(m => m.status === 'SCHEDULED'),
  ]);

  const tabs = [
    { id: 'tournament' as TabType, label: 'Сводка', icon: Info },
    { id: 'calendar' as TabType, label: 'Календарь', icon: Calendar },
    { id: 'standings' as TabType, label: 'Турнирная таблица', icon: Table2 },
  ];

  const seasons = ['2025/2026', '2024/2025', '2023/2024', '2022/2023', '2021/2022'];

  const groupMatchesByRound = (matches: MatchType[], skipNoRound = false) => {
    const grouped: { [key: number]: MatchType[] } = {};
    matches.forEach(match => {
      const round = match.round || 0;
      if (skipNoRound && round === 0) return;
      if (!grouped[round]) grouped[round] = [];
      grouped[round].push(match);
    });
    return grouped;
  };

  const availableRounds = Array.from(new Set(allMatches.map(m => m.round))).sort((a, b) => b - a);

  const renderMatchRow = (match: MatchType, showRound: boolean = true) => (
    <Link key={match.id} href={`/match/${match.id}`}>
      <div
        className="flex items-center py-3 px-4 border-b border-white/5 hover:bg-white/[0.03] transition-colors group cursor-pointer"
        data-testid={`match-row-${match.id}`}
      >
        {showRound && (
          <div className="w-16 flex-shrink-0 text-center">
            <div className="text-xs text-muted-foreground">{match.round}-й тур</div>
          </div>
        )}

        <div className="w-24 flex-shrink-0 text-center">
          <div className="text-xs text-muted-foreground">{match.date}</div>
          <div className="text-sm text-white font-medium">{match.time}</div>
        </div>

        <div className="flex-1 min-w-0 px-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-1 min-w-0">
              <TeamLogo teamName={match.homeTeam.name} logoUrl={match.homeTeam.logo} size="md" />
              <span className="text-sm text-white font-medium truncate">{match.homeTeam.name}</span>
            </div>

            {match.status === 'FINISHED' ? (
              <div className="flex items-center gap-1 px-3 py-1 rounded bg-white/5 flex-shrink-0">
                <span className="text-sm font-bold text-white">{match.homeTeam.score}</span>
                <span className="text-sm text-muted-foreground">:</span>
                <span className="text-sm font-bold text-white">{match.awayTeam.score}</span>
              </div>
            ) : match.status === 'LIVE' ? (
              <div className="flex items-center gap-1 px-3 py-1 rounded flex-shrink-0" style={{backgroundColor: 'rgba(232,69,69,0.1)'}}>
                <div className="w-1.5 h-1.5 rounded-full animate-pulse" style={{backgroundColor: '#e84545'}}></div>
                <span className="text-sm font-bold" style={{color: '#e84545'}}>{match.homeTeam.score} : {match.awayTeam.score}</span>
              </div>
            ) : (
              <div className="px-3 py-1 rounded bg-white/5 flex-shrink-0">
                <span className="text-sm text-muted-foreground">—</span>
              </div>
            )}

            <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
              <span className="text-sm text-white font-medium truncate text-right">{match.awayTeam.name}</span>
              <TeamLogo teamName={match.awayTeam.name} logoUrl={match.awayTeam.logo} size="md" />
            </div>
          </div>
        </div>

        <button
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavoriteMatch(match.id); }}
          className="ml-2 p-2 opacity-0 group-hover:opacity-100 transition-opacity"
          data-testid={`button-favorite-${match.id}`}
        >
          <Star className={cn(
            "w-4 h-4 transition-colors",
            isFavoriteMatch(match.id)
              ? "fill-yellow-400 text-yellow-400"
              : "text-muted-foreground hover:text-yellow-400"
          )} />
        </button>
      </div>
    </Link>
  );

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-background font-sans flex flex-col">
        <Header />
        <div className="flex flex-1 container mx-auto max-w-[1600px] px-4 py-4 gap-6">
          <Sidebar />
          <main className="flex-1 min-w-0 flex items-center justify-center">
            <div className="text-center">
              <Loader2 className="w-8 h-8 animate-spin text-muted-foreground mx-auto mb-4" />
              <p className="text-muted-foreground">Loading league data...</p>
            </div>
          </main>
        </div>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div className="min-h-screen bg-background font-sans flex flex-col">
        <Header />
        <div className="flex flex-1 container mx-auto max-w-[1600px] px-4 py-4 gap-6">
          <Sidebar />
          <main className="flex-1 min-w-0">
            <div className="bg-secondary/50 rounded-xl overflow-hidden border border-white/5 p-8 text-center">
              <button onClick={() => window.history.back()} className="flex items-center gap-1.5 text-muted-foreground hover:text-white transition-colors text-xs mb-4 mx-auto" data-testid="button-back">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Назад</span>
                </button>
              <Trophy className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
              <h2 className="text-lg font-bold text-white mb-2">League Not Found</h2>
              <p className="text-muted-foreground text-sm">{error}</p>
            </div>
          </main>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background font-sans flex flex-col">
      <Header />

      <div className="flex flex-1 container mx-auto max-w-[1600px] px-4 py-4 gap-6">
        <Sidebar />

        <main className="flex-1 min-w-0">
          <div className="bg-secondary/50 rounded-xl overflow-hidden border border-white/5">
            <div className="bg-black/90 px-4 py-2.5 flex items-center gap-3 border-b border-white/5">
              <button onClick={() => window.history.back()} className="flex items-center text-white/60 hover:text-white transition-colors" data-testid="button-back">
                <ArrowLeft className="w-4 h-4" />
              </button>
              {countryCode && (
                <LeagueFlag leagueName={leagueData?.name || ''} countryCode={countryCode.toLowerCase()} size="sm" />
              )}
              <span data-testid="text-league-name" className="text-sm text-gray-300 truncate">{leagueCountry} — {leagueName}</span>
              <span className="text-xs text-white/50 whitespace-nowrap ml-auto">{selectedSeason}</span>
            </div>
            <div className="flex items-center gap-0.5 px-4 pt-6 pb-1.5 border-b border-white/5 overflow-x-auto no-scrollbar bg-black/10">
              {tabs.map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap rounded",
                    activeTab === tab.id
                      ? "text-white bg-white/10"
                      : "text-muted-foreground hover:text-white hover:bg-white/5"
                  )}
                  data-testid={`tab-${tab.id}`}
                >
                  <tab.icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-4">
              {activeTab === 'tournament' && (() => {
                const groupByDateInRoundOverview = (matches: MatchType[]) => {
                  const dateMap: { [key: string]: { ts: number; matches: MatchType[] } } = {};
                  matches.forEach(m => {
                    const dateObj = m.date ? new Date(m.date) : null;
                    const d = dateObj && !isNaN(dateObj.getTime())
                      ? dateObj.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
                      : 'Дата не указана';
                    if (!dateMap[d]) dateMap[d] = { ts: dateObj?.getTime() || 0, matches: [] };
                    dateMap[d].matches.push(m);
                  });
                  return Object.entries(dateMap).sort((a, b) => a[1].ts - b[1].ts);
                };

                const allRoundsGrouped = Object.entries(groupMatchesByRound(allMatches, true))
                  .map(([round, ms]) => ({
                    round: Number(round),
                    matches: ms.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
                    finishedCount: ms.filter(m => m.status === 'FINISHED').length,
                    scheduledCount: ms.filter(m => m.status !== 'FINISHED').length,
                    totalCount: ms.length,
                  }))
                  .filter(r => r.round > 0)
                  .sort((a, b) => a.round - b.round);

                const apiCurrentRound = leagueData?.season?.currentRound;

                let currentRoundNum = apiCurrentRound || 0;
                if (!currentRoundNum) {
                  const lastFullyFinished = [...allRoundsGrouped].reverse().find(r => r.finishedCount === r.totalCount);
                  currentRoundNum = lastFullyFinished ? lastFullyFinished.round + 1 : 1;
                }

                const currentRoundData = allRoundsGrouped.find(r => r.round === currentRoundNum);
                const nextRoundData = allRoundsGrouped.find(r => r.round === currentRoundNum + 1);
                const prevRoundData = allRoundsGrouped.find(r => r.round === currentRoundNum - 1);

                const overviewRounds: { round: number; matches: MatchType[]; order: number }[] = [];

                if (currentRoundData) {
                  overviewRounds.push({ ...currentRoundData, order: 0 });
                }

                if (nextRoundData) {
                  overviewRounds.push({ ...nextRoundData, order: 1 });
                }

                const shownRounds = new Set([currentRoundNum, currentRoundNum + 1, currentRoundNum - 1]);
                const postponedByRound = new Map<number, MatchType[]>();
                allRoundsGrouped.forEach(r => {
                  if (r.round < currentRoundNum && r.scheduledCount > 0 && !shownRounds.has(r.round)) {
                    const unplayed = r.matches.filter(m => m.status !== 'FINISHED');
                    if (unplayed.length > 0) {
                      postponedByRound.set(r.round, unplayed);
                    }
                  }
                });

                if (postponedByRound.size > 0) {
                  const nextRoundFirstDate = nextRoundData?.matches[0]?.date
                    ? new Date(nextRoundData.matches[0].date).getTime() : Infinity;

                  const postponedEntries = Array.from(postponedByRound.entries())
                    .map(([round, matches]) => ({
                      round,
                      matches,
                      earliestDate: Math.min(...matches.map(m => new Date(m.date).getTime())),
                    }))
                    .sort((a, b) => a.earliestDate - b.earliestDate);

                  postponedEntries.forEach((entry, idx) => {
                    const isBeforeNext = entry.earliestDate <= nextRoundFirstDate;
                    const order = isBeforeNext ? 1.5 + idx * 0.01 : 2 + idx * 0.01;
                    overviewRounds.push({
                      round: -(entry.round),
                      matches: entry.matches,
                      postponedRoundNum: entry.round,
                      order,
                      totalCount: entry.matches.length,
                      finishedCount: 0,
                      scheduledCount: entry.matches.length,
                    } as any);
                  });
                }

                if (prevRoundData) {
                  overviewRounds.push({ ...prevRoundData, order: 3 });
                }

                overviewRounds.sort((a, b) => a.order - b.order);

                const initialLoading = isLoading && allMatches.length === 0;
                const hasNoData = overviewRounds.length === 0;
                const stillFetching = !dataComplete;

                const renderRoundBlock = (round: number, matches: MatchType[], postponedRoundNum?: number) => {
                  const dateGroups = groupByDateInRoundOverview(matches);
                  let roundLabel: string;
                  if (round < 0 && postponedRoundNum) {
                    roundLabel = `${postponedRoundNum}-й тур (перенесён)`;
                  } else if (round > 0) {
                    roundLabel = `${round}-й тур`;
                  } else {
                    roundLabel = 'Перенесённые матчи';
                  }
                  return (
                    <div key={round} className="rounded-xl border border-white/5 bg-black/20 overflow-hidden">
                      <div className="flex items-center gap-2 px-4 py-3 bg-white/[0.05] border-b border-white/5">
                        <span className="text-sm font-semibold text-gray-300">{roundLabel}</span>
                      </div>
                      {dateGroups.map(([date, { matches: dateMatches }]) => (
                        <div key={date}>
                          <div className="px-4 py-1.5 bg-white/[0.02] border-b border-white/5">
                            <span className="text-[11px] text-gray-500">{date}</span>
                          </div>
                          <div className="divide-y divide-white/5">
                            {dateMatches.map((match, index) => (
                              <MatchRow
                                key={match.id}
                                match={toMatch(match)}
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
                };

                return (
                <div className="space-y-4">
                  {initialLoading ? (
                    <div className="py-12 flex flex-col items-center gap-3">
                      <Loader2 className="w-6 h-6 text-gray-500 animate-spin" />
                      <span className="text-xs text-gray-500">Загрузка расписания...</span>
                    </div>
                  ) : (
                    <>
                      {overviewRounds.map(({ round, matches, ...rest }) => (
                        <div key={round}>
                          {renderRoundBlock(round, matches, (rest as any).postponedRoundNum)}
                        </div>
                      ))}

                      {hasNoData && stillFetching && (
                        <div className="py-8 flex flex-col items-center gap-3">
                          <Loader2 className="w-5 h-5 text-gray-500 animate-spin" />
                          <span className="text-xs text-gray-500">Загрузка матчей...</span>
                        </div>
                      )}

                      {hasNoData && !stillFetching && (
                        <div className="py-8 text-center text-gray-500 text-xs">Нет данных</div>
                      )}
                    </>
                  )}
                </div>
                );
              })()}

              {activeTab === 'calendar' && (() => {
                const calendarSubTabs = [
                  { id: 'upcoming' as const, label: 'Предстоящие' },
                  { id: 'finished' as const, label: 'Завершённые' },
                  { id: 'rounds' as const, label: 'Все туры' },
                ];

                const allRounds = Object.entries(groupMatchesByRound(allMatches))
                  .map(([round, matches]) => ({
                    round: Number(round),
                    matches: matches.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
                  }))
                  .filter(r => r.round > 0)
                  .sort((a, b) => a.round - b.round);

                const groupByDateInRound = (matches: MatchType[]) => {
                  const dateMap: { [key: string]: { ts: number; matches: MatchType[] } } = {};
                  matches.forEach(m => {
                    const dateObj = m.date ? new Date(m.date) : null;
                    const d = dateObj && !isNaN(dateObj.getTime())
                      ? dateObj.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
                      : 'Дата не указана';
                    if (!dateMap[d]) dateMap[d] = { ts: dateObj?.getTime() || 0, matches: [] };
                    dateMap[d].matches.push(m);
                  });
                  return Object.entries(dateMap).sort((a, b) => a[1].ts - b[1].ts);
                };

                const calendarInitialLoading = isLoading && allMatches.length === 0;
                const calendarStillFetching = !dataComplete;

                const renderRoundsList = (matches: MatchType[], emptyText: string, sortAsc: boolean) => {
                  if (calendarInitialLoading) {
                    return (
                      <div className="py-12 flex flex-col items-center gap-3">
                        <Loader2 className="w-6 h-6 text-gray-500 animate-spin" />
                        <span className="text-xs text-gray-500">Загрузка матчей...</span>
                      </div>
                    );
                  }

                  if (matches.length === 0) {
                    if (calendarStillFetching) {
                      return (
                        <div className="py-8 flex flex-col items-center gap-3">
                          <Loader2 className="w-5 h-5 text-gray-500 animate-spin" />
                          <span className="text-xs text-gray-500">Загрузка матчей...</span>
                        </div>
                      );
                    }
                    return (
                      <div className="py-12 text-center">
                        <Calendar className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
                        <p className="text-muted-foreground text-sm">{emptyText}</p>
                      </div>
                    );
                  }

                  const rounds = Object.entries(groupMatchesByRound(matches))
                    .map(([round, ms]) => ({
                      round: Number(round),
                      matches: ms.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
                    }))
                    .filter(r => r.round > 0)
                    .sort((a, b) => sortAsc ? a.round - b.round : b.round - a.round);

                  return (
                    <div className="space-y-4">
                      {rounds.map(({ round, matches: roundMatches }) => {
                        const dateGroups = groupByDateInRound(roundMatches);
                        return (
                          <div key={round} className="rounded-xl border border-white/5 bg-black/20 overflow-hidden">
                            <div className="flex items-center gap-2 px-4 py-3 bg-white/[0.05] border-b border-white/5">
                              <span className="text-sm font-semibold text-gray-300">{round}-й тур</span>
                            </div>
                            {dateGroups.map(([date, { matches: dateMatches }]) => (
                              <div key={date}>
                                <div className="px-4 py-1.5 bg-white/[0.02] border-b border-white/5">
                                  <span className="text-[11px] text-gray-500">{date}</span>
                                </div>
                                <div className="divide-y divide-white/5">
                                  {dateMatches.map((match, index) => (
                                    <MatchRow
                                      key={match.id}
                                      match={toMatch(match)}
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
                  );
                };

                return (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 flex-wrap" data-testid="calendar-subtabs">
                    {calendarSubTabs.map(tab => (
                      <button
                        key={tab.id}
                        onClick={() => setCalendarSubTab(tab.id)}
                        className={cn(
                          "px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap rounded",
                          calendarSubTab === tab.id
                            ? "bg-white/10 text-white"
                            : "text-muted-foreground hover:text-white hover:bg-white/5"
                        )}
                        data-testid={`button-calendar-${tab.id}`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {calendarSubTab === 'upcoming' && renderRoundsList(allMatches.filter(m => m.status !== 'FINISHED'), 'Нет предстоящих матчей', true)}

                  {calendarSubTab === 'finished' && renderRoundsList(
                    allMatches.filter(m => m.status === 'FINISHED'),
                    'Нет завершённых матчей',
                    false
                  )}

                  {calendarSubTab === 'rounds' && (
                    <>
                      {calendarInitialLoading ? (
                        <div className="py-12 flex flex-col items-center gap-3">
                          <Loader2 className="w-6 h-6 text-gray-500 animate-spin" />
                          <span className="text-xs text-gray-500">Загрузка матчей...</span>
                        </div>
                      ) : allRounds.length > 0 ? (
                        <div className="space-y-4">
                          {allRounds.map(({ round, matches }) => {
                            const dateGroups = groupByDateInRound(matches);
                            const finCount = matches.filter(m => m.status === 'FINISHED').length;
                            const schedCount = matches.length - finCount;
                            return (
                              <div key={round} className="rounded-xl border border-white/5 bg-black/20 overflow-hidden">
                                <div className="flex items-center gap-2 px-4 py-3 bg-white/[0.05] border-b border-white/5">
                                  <span className="text-sm font-semibold text-gray-300">{round}-й тур</span>
                                </div>
                                {dateGroups.map(([date, { matches: dateMatches }]) => (
                                  <div key={date}>
                                    <div className="px-4 py-1.5 bg-white/[0.02] border-b border-white/5">
                                      <span className="text-[11px] text-gray-500">{date}</span>
                                    </div>
                                    <div className="divide-y divide-white/5">
                                      {dateMatches.map((match, index) => (
                                        <MatchRow
                                          key={match.id}
                                          match={toMatch(match)}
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
                      ) : calendarStillFetching ? (
                        <div className="py-8 flex flex-col items-center gap-3">
                          <Loader2 className="w-5 h-5 text-gray-500 animate-spin" />
                          <span className="text-xs text-gray-500">Загрузка матчей...</span>
                        </div>
                      ) : (
                        <div className="py-12 text-center">
                          <Calendar className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
                          <p className="text-muted-foreground text-sm">Нет матчей</p>
                        </div>
                      )}
                    </>
                  )}
                </div>
                );
              })()}

              {activeTab === 'standings' && (
                <div className="space-y-4">
                  {isTournament && id === '1268' && (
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
                            setCupPath(tab.id);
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
                  {isTournament && id !== '1268' && (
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

                  {(!isTournament || standingsSubTab === 'league_phase') && (
                    <>
                      {groupStandings.length > 0 ? (
                        <div className="space-y-6">
                          {(id !== '1268' || cupPath === 'rpl') && (
                            <>
                              {groupStandings.map((group: any) => (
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
                                        {(group.rows || []).map((row: any) => {
                                          const isTop2 = row.position <= 2;
                                          return (
                                            <tr
                                              key={row.teamId || row.position}
                                              className="border-b border-white/5 hover:bg-white/[0.02] transition-colors"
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
                                                <Link href={`/team/${row.teamId}?leagueId=${id}`}>
                                                  <div className="flex items-center gap-3 hover:text-accent transition-colors">
                                                    <TeamLogo teamName={row.teamName} logoUrl={row.teamId ? `https://bookiesapi.com/api/team_img/soccer/${row.teamId}.png` : undefined} size="md" />
                                                    <span className="font-medium text-white">{row.teamName}</span>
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
                              <div className="flex items-center gap-2 text-xs text-muted-foreground pt-3 pb-1">
                                <div className="w-0.5 h-4 rounded-full bg-green-500" />
                                <span>{id === '1268' ? 'Выход в 1/8 финала' : 'Выход в плей-офф'}</span>
                              </div>
                            </>
                          )}

                          {id === '1268' && cupPath === 'regional' && (() => {
                            const allFixtures = [...fixtureFinished, ...fixtureScheduled];
                            const isR0 = (m: MatchType) => !m.round || m.round === 0;
                            const roundDefs: { label: string; filter: (m: MatchType) => boolean }[] = [
                              { label: 'Раунд 1', filter: m => isR0(m) && m.date >= '2025-08-01' && m.date < '2025-08-15' },
                              { label: 'Раунд 2', filter: m => isR0(m) && m.date >= '2025-08-15' && m.date < '2025-09-05' },
                              { label: 'Раунд 3', filter: m => isR0(m) && m.date >= '2025-09-05' && m.date < '2025-09-20' },
                              { label: 'Раунд 4', filter: m => Number(m.round) === 10 && m.date >= '2025-09-01' },
                              { label: 'Раунд 5', filter: m => Number(m.round) === 11 && m.date >= '2025-10-01' },
                              { label: 'Раунд 6', filter: m => Number(m.round) === 12 && m.date >= '2025-10-01' },
                              { label: 'Стыковые матчи', filter: m => Number(m.round) === 122 && m.date >= '2025-11-01' },
                            ];
                            const subRounds: { label: string; matches: MatchType[] }[] = [];
                            for (const def of roundDefs) {
                              const matches = allFixtures.filter(def.filter).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
                              if (matches.length > 0) subRounds.push({ label: def.label, matches });
                            }
                            if (subRounds.length === 0) return null;

                            const groupByDate = (matches: MatchType[]) => {
                              const dateMap: Record<string, { ts: number; matches: MatchType[] }> = {};
                              matches.forEach(m => {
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
                                              {dateMatches.map((match, index) => (
                                                <MatchRow
                                                  key={match.id}
                                                  match={toMatch(match)}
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
                      ) : standings.length > 0 ? (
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
                                {standings.map((row) => {
                                  const promo = row.promotion;
                                  const promoName = (promo?.name || '').toLowerCase();
                                  const promoShort = (promo?.shortName || '').toLowerCase();
                                  let zone = '';
                                  if (promoShort === 'rel') zone = 'relegated';
                                  else if (promoShort === 'pro') zone = 'qualified';
                                  else if (promoName === 'playoffs') zone = 'qualified';
                                  else if (promoName.includes('qualification')) zone = 'playoff';
                                  else if (promoShort === 'playoff' || promoName.includes('playoff')) zone = 'playoff';
                                  else if (!promo && row.position >= 25 && standings.length >= 25) {
                                    const hasAnyPromo = standings.some(s => s.promotion);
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
                                        <Link href={`/team/${row.teamId}?leagueId=${id}`}>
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
                              <span>{isTournament ? 'Плей-офф' : 'Выход в еврокубки'}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="w-0.5 h-4 rounded-full bg-amber-500" />
                              <span>{isTournament ? 'Квал. плей-офф' : 'Стыковые матчи'}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <div className="w-0.5 h-4 rounded-full bg-red-500" />
                              <span>{isTournament ? 'Вылет' : 'Вылет'}</span>
                            </div>
                          </div>
                        </>
                      ) : (
                        <div className="py-12 text-center">
                          <Table2 className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
                          <p className="text-muted-foreground text-sm">Нет данных турнирной таблицы</p>
                        </div>
                      )}
                    </>
                  )}

                  {isTournament && standingsSubTab === 'playoff' && (() => {
                    const bracketMatches = [...fixtureFinished, ...fixtureScheduled, ...allMatches].reduce((acc, m) => {
                      if (!acc.some(x => x.id === m.id)) acc.push(m);
                      return acc;
                    }, [] as typeof allMatches).map(toMatch);
                    return (
                      <>
                        {id === '1268' && (
                          <div className="text-center py-3">
                            <span className="text-lg font-bold text-muted-foreground">Путь РПЛ</span>
                          </div>
                        )}
                        <PlayoffBracket standings={standings} matches={bracketMatches} leagueId={id} hasGroupStage={groupStandings.length > 0} groupStandings={groupStandings} />
                        {id === '1268' && (
                          <>
                            <div className="text-center py-3">
                              <span className="text-lg font-bold text-muted-foreground">Путь регионов</span>
                            </div>
                            <PlayoffBracket standings={standings} matches={bracketMatches} leagueId={id} hasGroupStage={groupStandings.length > 0} groupStandings={groupStandings} regionalMode />
                          </>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}

            </div>
          </div>
        </main>

        {/* Right Sidebar */}
        <aside className="w-72 hidden xl:block h-fit space-y-4">
          {/* Top Scorers Widget */}
          <div className="bg-secondary/50 rounded-lg p-4 border border-white/5">
            <h4 className="text-xs font-medium text-gray-400 mb-3">Top Scorers</h4>

            {topScorers.length > 0 ? (
              <div className="space-y-2">
                {topScorers.slice(0, 5).map((player) => (
                  <div key={player.playerId} className="flex items-center justify-between py-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-500 w-4">{player.rank}</span>
                      <div>
                        <div className="text-xs font-medium text-white">{player.playerName}</div>
                        <div className="text-[10px] text-gray-500">{player.teamName}</div>
                      </div>
                    </div>
                    <span className="text-xs text-white">{player.value}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground text-center py-4">No data available</p>
            )}
          </div>

          {/* Top Assistants Widget */}
          <div className="bg-secondary/50 rounded-lg p-4 border border-white/5">
            <h4 className="text-xs font-medium text-gray-400 mb-3">Top Assists</h4>

            {topAssists.length > 0 ? (
              <div className="space-y-2">
                {topAssists.slice(0, 5).map((player) => (
                  <div key={player.playerId} className="flex items-center justify-between py-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-500 w-4">{player.rank}</span>
                      <div>
                        <div className="text-xs font-medium text-white">{player.playerName}</div>
                        <div className="text-[10px] text-gray-500">{player.teamName}</div>
                      </div>
                    </div>
                    <span className="text-xs text-white">{player.value}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground text-center py-4">No data available</p>
            )}
          </div>

          {/* League Info Widget */}
          <div className="bg-secondary/50 rounded-lg p-4 border border-white/5">
            <h4 className="text-xs font-medium text-gray-400 mb-3">Season Info</h4>

            <div className="space-y-2 text-xs">
              {season?.startTime && (
                <div className="flex items-center justify-between py-1 border-b border-white/5">
                  <span className="text-gray-500">Start</span>
                  <span className="text-white">{new Date(season.startTime).toLocaleDateString()}</span>
                </div>
              )}
              {season?.endTime && (
                <div className="flex items-center justify-between py-1 border-b border-white/5">
                  <span className="text-gray-500">End</span>
                  <span className="text-white">{new Date(season.endTime).toLocaleDateString()}</span>
                </div>
              )}
              {season?.currentRound && season?.maxRounds && (
                <div className="flex items-center justify-between py-1 border-b border-white/5">
                  <span className="text-gray-500">Round</span>
                  <span className="text-white">{season.currentRound} / {season.maxRounds}</span>
                </div>
              )}
              <div className="flex items-center justify-between py-1">
                <span className="text-gray-500">Teams</span>
                <span className="text-white">{standings.length || '-'}</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
