import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { MatchRow } from "@/components/MatchRow";
import { LiveNowWidget } from "@/components/LiveNowWidget";
import { NavigationFilters } from "@/components/NavigationFilters";
import { GoalSoundToggle, useGoalSoundDetection } from "@/components/GoalSoundToggle";
import { MatchOfDay } from "@/components/MatchOfDay";
import { ChevronRight, Activity, Pin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "wouter";
import { cn } from "@/lib/utils";
import { useMemo } from "react";
import { useMatches } from "@/context/MatchesContext";
import { useFavorites } from "@/context/FavoritesContext";
import { useSettings } from "@/context/SettingsContext";
import { useScrollPosition } from "@/hooks/useScrollPosition";
import { LeagueFlag } from "@/components/LeagueFlag";
import { sortLeagueGroups } from "@/lib/leaguePriority";
import { parseLeagueName } from "@/lib/countryNames";

const bannerImage = '/generated/dynamic_soccer_stadium_banner_background.png';

export default function Live() {
  const scrollRef = useScrollPosition();
  const { liveMatches, isLoading } = useMatches();
  const { isPinnedLeague, togglePinnedLeague, favoriteMatches } = useFavorites();
  const { settings } = useSettings();

  const soccerMatches = useMemo(() => {
    return liveMatches.filter(m => m.sport === 'soccer');
  }, [liveMatches]);

  useGoalSoundDetection(soccerMatches);

  // Group matches by league
  const matchesByLeague = useMemo(() => {
    const grouped = soccerMatches.reduce((acc, match) => {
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
  }, [soccerMatches]);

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
                 <div className="flex items-center gap-2 text-red-500 font-bold text-[10px] uppercase tracking-widest mb-0.5">
                   <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse"></span>
                   СЕЙЧАС В ЭФИРЕ
                 </div>
                 <h2 className="text-xl font-bold text-white leading-none drop-shadow-lg flex items-center gap-2 font-['Outfit'] tracking-widest">
                   LIVE МАТЧИ
                   <span className="text-base font-normal text-transparent bg-clip-text bg-gradient-to-r from-primary to-emerald-200 hidden sm:inline-block font-sans tracking-normal">— {soccerMatches.length} игр прямо сейчас</span>
                 </h2>
               </div>
             </div>
          </div>

          {/* Main Content Card */}
          <div className="glass-card rounded-2xl overflow-hidden min-h-[600px]">
            
            {/* Controls Bar - Desktop only */}
            <div className="hidden lg:flex flex-col lg:flex-row items-center justify-between p-4 border-b border-white/5 gap-4 bg-white/[0.02]">
              <div ref={scrollRef} className="hidden lg:block w-full lg:w-auto overflow-x-auto no-scrollbar -mx-4 px-4 lg:mx-0 lg:px-0">
                  <NavigationFilters sport="soccer" />
              </div>

              <GoalSoundToggle />
            </div>

            {/* Matches List */}
            <div className="pb-8">
              {matchesByLeague.length > 0 ? (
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
              ) : !isLoading ? (
                <div className="p-20 text-center flex flex-col items-center justify-center">
                  <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4 animate-pulse">
                    <Activity className="h-8 w-8 text-muted-foreground/50" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">Нет LIVE матчей</h3>
                  <p className="text-muted-foreground text-sm">Сейчас нет матчей в прямом эфире. Посмотрите расписание.</p>
                </div>
              ) : null}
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