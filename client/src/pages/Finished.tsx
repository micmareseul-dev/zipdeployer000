import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { MatchRow } from "@/components/MatchRow";
import { LiveNowWidget } from "@/components/LiveNowWidget";
import { NavigationFilters } from "@/components/NavigationFilters";
import { DateSelector } from "@/components/DateSelector";
import { LeagueFlag } from "@/components/LeagueFlag";
import { MatchOfDay } from "@/components/MatchOfDay";
import { ChevronRight, CheckCircle2, Pin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { formatLocalDateKey, matchesDateKey } from "@/lib/dateUtils";
import { useState, useMemo, useEffect } from "react";
import { MatchesLoading } from "@/components/MatchesLoading";
import { useFavorites } from "@/context/FavoritesContext";
import { useSettings } from "@/context/SettingsContext";
import { useMatches } from "@/context/MatchesContext";
import { useScrollPosition } from "@/hooks/useScrollPosition";
import { sortLeagueGroups } from "@/lib/leaguePriority";
import { parseLeagueName } from "@/lib/countryNames";

const bannerImage = '/generated/dynamic_soccer_stadium_banner_background.png';

export default function Finished() {
  const scrollRef = useScrollPosition();
  const TODAY = useMemo(() => new Date(), []);
  const [selectedDate, setSelectedDate] = useState<Date>(TODAY);
  const { isPinnedLeague, togglePinnedLeague, favoriteMatches } = useFavorites();
  const { settings } = useSettings();
  const { liveMatches, finishedMatches, fetchMatchesByDate, isDateLoading } = useMatches();

  const selectedDateKey = useMemo(() => formatLocalDateKey(selectedDate), [selectedDate]);

  useEffect(() => {
    fetchMatchesByDate(selectedDateKey);
  }, [selectedDateKey, fetchMatchesByDate]);

  const matchesByLeague = useMemo(() => {
    const filteredMatches = finishedMatches.filter(match =>
      matchesDateKey(match, selectedDateKey)
    );

    // Group matches by league
    const grouped = filteredMatches.reduce((acc, match) => {
      const leagueKey = match.leagueId || match.league;
      if (!acc[leagueKey]) {
        acc[leagueKey] = {
          id: match.leagueId || match.league,
          name: match.league,
          country: match.country || '',
          matches: []
        };
      }
      acc[leagueKey].matches.push(match);
      return acc;
    }, {} as Record<string, { id: string; name: string; country: string; matches: any[] }>);

    return sortLeagueGroups(Object.values(grouped).filter(group => group.matches.length > 0));
  }, [finishedMatches, selectedDateKey]);

  const filteredMatchCount = useMemo(() =>
    matchesByLeague.reduce((sum, league) => sum + league.matches.length, 0),
  [matchesByLeague]);

  const [location, setLocation] = useLocation();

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
                 <div className="flex items-center gap-2 text-gray-400 font-bold text-[10px] uppercase tracking-widest mb-0.5">
                   <CheckCircle2 className="w-3 h-3" />
                   АРХИВ ИГР
                 </div>
                 <h2 className="text-xl font-bold text-white leading-none drop-shadow-lg flex items-center gap-2 font-['Outfit'] tracking-widest">
                   ИТОГИ
                   <span className="text-base font-normal text-transparent bg-clip-text bg-gradient-to-r from-primary to-emerald-200 hidden sm:inline-block font-sans tracking-normal">— {filteredMatchCount} {filteredMatchCount === 1 ? 'матч' : filteredMatchCount >= 2 && filteredMatchCount <= 4 ? 'матча' : 'матчей'} сыграно</span>
                 </h2>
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
            </div>

            {/* Matches List */}
            <div className="pb-8">
              {(isDateLoading && matchesByLeague.length === 0) ? (
                <MatchesLoading />
              ) : matchesByLeague.length > 0 ? (
                matchesByLeague.map((league) => (
                  <div key={league.id} className="border-b border-white/5 last:border-0">
                    {/* League Header */}
                    <div className="bg-white/[0.02] px-6 py-3 flex items-center justify-between border-y border-white/5 backdrop-blur-sm sticky top-0 z-20">
                       <Link href={`/league/${encodeURIComponent(league.id)}`}>
                         <div className="flex items-center gap-3 cursor-pointer hover:opacity-80 transition-opacity group/league">
                            <LeagueFlag leagueName={league.name} countryCode={league.country?.toLowerCase() || 'eu'} size="md" className="flag-hover" />
                            <div className="flex flex-col gap-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[11px] sm:text-xs font-bold text-white leading-none">
                                  {parseLeagueName(league.name, league.country || '').tournament}
                                </span>
                                <ChevronRight className="h-3 w-3 text-muted-foreground group-hover/league:text-accent group-hover/league:translate-x-0.5 transition-all" />
                              </div>
                              <span className="text-[9px] sm:text-[10px] text-muted-foreground leading-none">
                                {parseLeagueName(league.name, league.country || '').country}
                              </span>
                            </div>
                         </div>
                       </Link>
                       <div className="flex items-center gap-2">
                         <Button 
                            onClick={() => togglePinnedLeague({ id: league.id, name: league.name, country: league.country, countryCode: league.country?.toLowerCase() || 'eu' })}
                            variant="ghost" 
                            size="icon" 
                            className={cn(
                              "h-7 w-7 rounded-full transition-colors",
                              isPinnedLeague(league.id, league.name, league.country) 
                                ? "text-accent hover:text-accent/80 bg-accent/10" 
                                : "text-gray-600 hover:text-gray-400 hover:bg-white/5"
                            )}
                         >
                           <Pin className={cn(
                             "h-3.5 w-3.5 rotate-45", 
                             isPinnedLeague(league.id, league.name, league.country) && "fill-accent text-accent"
                           )} />
                         </Button>
                       </div>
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
              ) : (
                <div className="p-20 text-center flex flex-col items-center justify-center">
                  <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4">
                    <CheckCircle2 className="h-8 w-8 text-muted-foreground/50" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">Нет завершенных матчей</h3>
                  <p className="text-muted-foreground text-sm">За этот день завершенных матчей не найдено.</p>
                </div>
              )}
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