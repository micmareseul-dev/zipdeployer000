import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { MatchRow } from "@/components/MatchRow";
import { LiveNowWidget } from "@/components/LiveNowWidget";
import { NavigationFilters } from "@/components/NavigationFilters";
import { DateSelector } from "@/components/DateSelector";
import { LeagueFlag } from "@/components/LeagueFlag";
import { useMatches } from "@/context/MatchesContext";
import { GoalSoundToggle, useGoalSoundDetection } from "@/components/GoalSoundToggle";
import { OddsToggle } from "@/components/OddsToggle";
import { MatchOfDay } from "@/components/MatchOfDay";
import { ChevronRight, Trophy, Pin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "wouter";
import { useState, useMemo, useEffect, useRef } from "react";
import { MatchesLoading } from "@/components/MatchesLoading";
import { useFavorites } from "@/context/FavoritesContext";
import { useSettings } from "@/context/SettingsContext";
import { useScrollPosition } from "@/hooks/useScrollPosition";
import { useSportTransition } from "@/context/SportTransitionContext";
import { cn } from "@/lib/utils";
import { formatLocalDateKey, matchesDateKey } from "@/lib/dateUtils";
import { sortLeagueGroups } from "@/lib/leaguePriority";
import { parseLeagueName } from "@/lib/countryNames";


const bannerImage = '/generated/dynamic_soccer_stadium_banner_background.png';

export default function Home() {
  const { favoriteMatches, pinnedLeagues, isPinnedLeague, togglePinnedLeague } = useFavorites();
  const { settings } = useSettings();
  const { liveMatches, scheduledMatches, finishedMatches, isLoading, fetchMatchesByDate, isDateLoading } = useMatches();
  const { isSportSwitching } = useSportTransition();

  // Filter for soccer matches only (Home page is for soccer)
  const soccerLiveMatches = useMemo(() => {
    return liveMatches.filter(m => m.sport === 'soccer');
  }, [liveMatches]);

  const soccerScheduledMatches = useMemo(() => {
    return scheduledMatches.filter(m => m.sport === 'soccer');
  }, [scheduledMatches]);

  const soccerFinishedMatches = useMemo(() => {
    return finishedMatches.filter(m => m.sport === 'soccer');
  }, [finishedMatches]);

  const [location] = useLocation();
  const isFavoritesPage = location.endsWith('/favorites');
  const isLiveTab = location === '/live';
  const scrollRef = useScrollPosition();

  useGoalSoundDetection(soccerLiveMatches);

  const TODAY = useMemo(() => new Date(), []);
  const [selectedDate, setSelectedDate] = useState<Date>(TODAY);
  const allMatches = useMemo(() => {
    const seen = new Set<string>();
    const result: typeof soccerLiveMatches = [];
    for (const m of [...soccerLiveMatches, ...soccerFinishedMatches, ...soccerScheduledMatches]) {
      if (!seen.has(m.id)) {
        seen.add(m.id);
        result.push(m);
      }
    }
    return result;
  }, [soccerLiveMatches, soccerScheduledMatches, soccerFinishedMatches]);

  const selectedDateKey = useMemo(() => formatLocalDateKey(selectedDate), [selectedDate]);

  useEffect(() => {
    fetchMatchesByDate(selectedDateKey);
  }, [selectedDateKey, fetchMatchesByDate]);

  const prevLocationRef = useRef(location);
  const [isTabSwitching, setIsTabSwitching] = useState(false);
  const prevLeagueOrderRef = useRef<string[]>([]);

  useEffect(() => {
    if (prevLocationRef.current !== location) {
      prevLocationRef.current = location;
      prevLeagueOrderRef.current = [];
      setIsTabSwitching(true);
      const raf = requestAnimationFrame(() => {
        setIsTabSwitching(false);
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [location]);

  useEffect(() => {
    prevLeagueOrderRef.current = [];
  }, [selectedDateKey]);
  const prevPinnedRef = useRef(pinnedLeagues);
  useEffect(() => {
    prevPinnedRef.current = pinnedLeagues;
  }, [pinnedLeagues]);

  const matchesByLeague = useMemo(() => {
    let matchesToShow: typeof allMatches;
    if (location === '/live') {
      matchesToShow = soccerLiveMatches;
    } else if (location === '/schedule') {
      matchesToShow = soccerScheduledMatches;
    } else if (location === '/finished') {
      matchesToShow = soccerFinishedMatches;
    } else {
      matchesToShow = allMatches;
    }

    const isLive = location === '/live';
    const grouped: Record<string, { id: string; name: string; country: string; matches: typeof allMatches }> = {};
    for (const match of matchesToShow) {
      if (!isLive && !matchesDateKey(match, selectedDateKey)) continue;
      if (isFavoritesPage && !favoriteMatches.includes(match.id)) continue;
      const leagueKey = match.leagueId || match.league;
      if (!grouped[leagueKey]) {
        grouped[leagueKey] = { id: leagueKey, name: match.league, country: match.country || '', matches: [] };
      }
      grouped[leagueKey].matches.push(match);
    }
    const sorted = sortLeagueGroups(Object.values(grouped).filter(g => g.matches.length > 0));
    const pinnedSet = new Set(sorted.filter(g => isPinnedLeague(g.id, g.name, g.country)).map(g => g.id));
    const sortedById = new Map(sorted.map(g => [g.id, g]));
    const pinned = pinnedLeagues
      .map(pl => sortedById.get(pl.id))
      .filter((g): g is NonNullable<typeof g> => g != null);
    const unpinnedSorted = sorted.filter(g => !pinnedSet.has(g.id));
    const result = [...pinned, ...unpinnedSorted];
    return result;
  }, [soccerLiveMatches, soccerScheduledMatches, soccerFinishedMatches, allMatches, selectedDateKey, isFavoritesPage, favoriteMatches, location, pinnedLeagues]);

  return (
    <div className="min-h-screen bg-background font-sans flex flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-background to-background">
      <Header />
      
      <div className="flex flex-1 container mx-auto max-w-[1600px] px-4 py-6 gap-6">
        <Sidebar />

        <main className="flex-1 min-w-0 space-y-6">
          {/* Hero Banner Area */}
          <div className="relative rounded-xl overflow-hidden min-h-[90px] shadow-2xl group cursor-pointer flex items-center">
             {/* Background Image */}
             <div 
                className="absolute inset-0 bg-cover bg-center transition-transform duration-700 group-hover:scale-105"
                style={{ backgroundImage: `url(${bannerImage})` }}
             />
             {/* Overlay Gradient */}
             <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/70 to-transparent" />
             
             {/* Content */}
             <div className="relative z-10 px-6 flex items-center justify-between w-full h-full">
               <div className="flex flex-col justify-center">
                 <div className="flex items-center gap-2 text-accent font-bold text-[10px] uppercase tracking-widest mb-0.5">
                   <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse"></span>
                   Главное событие
                 </div>
                 <h2 className="text-xl font-bold text-white leading-none drop-shadow-lg flex items-center gap-2 font-['Outfit'] tracking-widest">
                   ЭЛЬ КЛАСИКО 
                   <span className="text-base font-normal text-transparent bg-clip-text bg-gradient-to-r from-primary to-emerald-200 hidden sm:inline-block font-sans tracking-normal">— УЖЕ СЕГОДНЯ</span>
                 </h2>
               </div>
               
               <div className="flex gap-2">
                 <Button size="sm" className="h-8 bg-primary hover:bg-primary/90 text-primary-foreground font-bold rounded-full px-4 shadow-lg shadow-primary/25 text-xs">
                   Смотреть
                 </Button>
                 <Button size="sm" variant="outline" className="h-8 border-white/20 hover:bg-white/10 text-white rounded-full px-4 backdrop-blur-sm text-xs hidden sm:flex">
                   Подробнее
                 </Button>
               </div>
             </div>
          </div>

          {/* Main Content Card */}
          <div className="glass-card rounded-2xl overflow-hidden min-h-[600px]">

            <DateSelector
              selectedDate={selectedDate}
              onDateChange={setSelectedDate}
              today={TODAY}
            />
            
            {/* Controls Bar */}
            <div className="flex flex-col lg:flex-row items-center justify-between p-4 border-b border-white/5 gap-4 bg-white/[0.02]">
              <div ref={scrollRef} className="w-full lg:w-auto overflow-x-auto no-scrollbar -mx-4 px-4 lg:mx-0 lg:px-0">
                  <NavigationFilters sport="soccer" selectedDate={selectedDate} />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {(isLiveTab || isFavoritesPage) && <GoalSoundToggle />}
                <OddsToggle />
              </div>
            </div>

            {/* Matches List */}
            <div className="pb-8">
              {(isSportSwitching || isTabSwitching || (isDateLoading && matchesByLeague.length === 0)) ? (
                <MatchesLoading />
              ) : matchesByLeague.length > 0 ? (
                matchesByLeague.map((league) => (
                  <div key={league.id} className="border-b border-white/5 last:border-0">
                    {/* League Header */}
                    <div className="bg-black/90 px-4 py-[7px] flex items-center gap-3 border-y border-white/5 sticky top-0 z-20">
                       <Link href={`/league/${encodeURIComponent(league.id)}`} className="flex-1 min-w-0">
                         <div className="flex items-center gap-2.5 cursor-pointer hover:opacity-80 transition-opacity group/league">
                            <LeagueFlag leagueName={league.name} countryCode={(league.country || 'eu').toLowerCase()} size="md" className="flex-shrink-0" />
                            <span className="text-xs font-semibold text-white leading-none truncate">
                              {parseLeagueName(league.name, league.country || '').tournament}
                            </span>
                            <ChevronRight className="h-3 w-3 text-white/40 group-hover/league:text-white/70 group-hover/league:translate-x-0.5 transition-all flex-shrink-0" />
                            <span className="text-[10px] text-white/40 leading-none truncate">
                              {parseLeagueName(league.name, league.country || '').country}
                            </span>
                         </div>
                       </Link>
                       <Button 
                          onClick={() => togglePinnedLeague({ id: league.id, name: league.name, country: league.country, countryCode: league.country?.toLowerCase() || 'eu' })}
                          variant="ghost" 
                          size="icon" 
                          className={cn(
                            "h-6 w-6 rounded-full transition-colors flex-shrink-0",
                            isPinnedLeague(league.id, league.name, league.country) 
                              ? "text-accent hover:text-accent/80 bg-accent/10" 
                              : "text-gray-600 hover:text-gray-400 hover:bg-white/5"
                          )}
                       >
                         <Pin className={cn(
                           "h-3 w-3 rotate-45", 
                           isPinnedLeague(league.id, league.name, league.country) && "fill-accent text-accent"
                         )} />
                       </Button>
                    </div>
                    
                    <div className="divide-y divide-white/5">
                      {league.matches.map((match, index) => (
                        <MatchRow
                          key={match.id}
                          match={match}
                          isLast={index === league.matches.length - 1}
                          hideOdds={!settings.display.showOdds}
                          hideDate={true}
                        />
                      ))}
                    </div>
                  </div>
                ))
              ) : !isLoading ? (
                <div className="p-20 text-center flex flex-col items-center justify-center">
                  <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4">
                    <Trophy className="h-8 w-8 text-muted-foreground/50" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">Матчей не найдено</h3>
                  <p className="text-muted-foreground text-sm">Попробуйте выбрать другую дату или турнир</p>
                </div>
              ) : null}
            </div>

          </div>
          
          {/* SEO Text / Footer (Styled) */}
          <div className="rounded-2xl border border-white/5 bg-black/20 p-8 backdrop-blur-sm">
              <div className="flex items-center gap-3 mb-4">
                 <div className="p-2 rounded-lg bg-accent/10">
                   <Trophy className="h-5 w-5 text-accent" />
                 </div>
                 <h3 className="text-lg font-bold text-white">О сервисе MYGOL</h3>
              </div>
              <div className="grid md:grid-cols-2 gap-8 text-sm text-muted-foreground leading-relaxed">
                <p>
                  Спортивный трекер - это удобная платформа для отслеживания спортивных событий в реальном времени.
                  Мы предоставляем актуальную информацию о матчах, результатах, расписании и статистике по различным видам спорта и лигам.
                </p>
                <p>
                  Наш сервис позволяет добавлять любимые команды в избранное, получать уведомления о начале матчей и следить за турнирными таблицами.
                  Все данные представлены в компактном и удобном формате для быстрого доступа к нужной информации.
                </p>
              </div>
            </div>
        </main>

        {/* Right Sidebar */}
        <aside className="w-72 hidden lg:block h-fit space-y-6 flex-shrink-0">
           <MatchOfDay sport="soccer" />

           <LiveNowWidget sport="soccer" />
        </aside>
      </div>
    </div>
  );
}
