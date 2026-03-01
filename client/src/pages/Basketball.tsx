import { Header } from "@/components/Header";
import { Sidebar } from "@/components/Sidebar";
import { MatchRow } from "@/components/MatchRow";
import { LiveNowWidget } from "@/components/LiveNowWidget";
import { NavigationFilters } from "@/components/NavigationFilters";
import { DateSelector } from "@/components/DateSelector";
import { GoalSoundToggle, useGoalSoundDetection } from "@/components/GoalSoundToggle";
import { OddsToggle } from "@/components/OddsToggle";
import { Trophy, ArrowRight, Star, Pin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link, useLocation } from "wouter";
import { useState, useMemo, useEffect, useRef } from "react";
import { MatchesLoading } from "@/components/MatchesLoading";
import { useFavorites } from "@/context/FavoritesContext";
import { useMatches } from "@/context/MatchesContext";
import { useScrollPosition } from "@/hooks/useScrollPosition";
import { sortLeagueGroups } from "@/lib/leaguePriority";
import { parseLeagueName } from "@/lib/countryNames";
import { useSportTransition } from "@/context/SportTransitionContext";
import type { Match } from "@/types";
import { cn } from "@/lib/utils";
import { formatLocalDateKey, matchesDateKey } from "@/lib/dateUtils";

const bannerImage = 'https://images.unsplash.com/photo-1546519638-68e109498ffc?q=80&w=3270&auto=format&fit=crop';

export default function Basketball() {
  const { favoriteMatches, pinnedLeagues, isPinnedLeague, togglePinnedLeague } = useFavorites();
  const { liveMatches, scheduledMatches, finishedMatches, fetchMatchesByDate, isDateLoading } = useMatches();
  const { isSportSwitching } = useSportTransition();
  const [location] = useLocation();
  const isFavoritesPage = location.endsWith('/favorites');
  const isLiveTab = location === '/basketball/live';
  const scrollRef = useScrollPosition();

  const TODAY = useMemo(() => new Date(), []);
  const [selectedDate, setSelectedDate] = useState<Date>(TODAY);


  const liveBasketballMatches = useMemo(() => {
    return liveMatches.filter(m => m.sport === 'basketball');
  }, [liveMatches]);

  const scheduledBasketballMatches = useMemo(() => {
    return scheduledMatches.filter(m => m.sport === 'basketball');
  }, [scheduledMatches]);

  const finishedBasketballMatches = useMemo(() => {
    return finishedMatches.filter(m => m.sport === 'basketball');
  }, [finishedMatches]);

  const allBasketballMatches = useMemo(() => {
    const seen = new Set<string>();
    const result: typeof liveBasketballMatches = [];
    for (const m of [...liveBasketballMatches, ...finishedBasketballMatches, ...scheduledBasketballMatches]) {
      if (!seen.has(m.id)) { seen.add(m.id); result.push(m); }
    }
    return result;
  }, [liveBasketballMatches, scheduledBasketballMatches, finishedBasketballMatches]);

  useGoalSoundDetection(liveBasketballMatches);

  const selectedDateKey = useMemo(() => formatLocalDateKey(selectedDate), [selectedDate]);

  useEffect(() => {
    fetchMatchesByDate(selectedDateKey);
  }, [selectedDateKey, fetchMatchesByDate]);

  const prevLocationRef = useRef(location);
  const [isTabSwitching, setIsTabSwitching] = useState(false);

  useEffect(() => {
    if (prevLocationRef.current !== location) {
      prevLocationRef.current = location;
      setIsTabSwitching(true);
      const raf = requestAnimationFrame(() => {
        setIsTabSwitching(false);
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [location]);

  const matchesByLeague = useMemo(() => {
    let matchesToShow: Match[];
    if (location === '/basketball/live') {
      matchesToShow = liveBasketballMatches;
    } else if (location === '/basketball/schedule') {
      matchesToShow = scheduledBasketballMatches;
    } else if (location === '/basketball/finished') {
      matchesToShow = finishedBasketballMatches;
    } else {
      matchesToShow = allBasketballMatches;
    }

    const grouped: Record<string, { id: string; name: string; country: string; matches: Match[] }> = {};
    for (const match of matchesToShow) {
      if (!matchesDateKey(match, selectedDateKey)) continue;
      if (isFavoritesPage && !favoriteMatches.includes(match.id)) continue;
      const leagueKey = match.leagueId || match.league;
      if (!grouped[leagueKey]) {
        grouped[leagueKey] = { id: leagueKey, name: match.league, country: match.country || '', matches: [] };
      }
      grouped[leagueKey].matches.push(match);
    }
    return sortLeagueGroups(Object.values(grouped).filter(g => g.matches.length > 0));
  }, [liveBasketballMatches, scheduledBasketballMatches, finishedBasketballMatches, allBasketballMatches, selectedDateKey, isFavoritesPage, favoriteMatches, location]);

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
                style={{ backgroundImage: `url(${bannerImage})`, backgroundPosition: 'center 30%' }}
             />
             {/* Overlay Gradient */}
             <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/70 to-transparent" />

             {/* Content */}
             <div className="relative z-10 px-6 flex items-center justify-between w-full h-full">
               <div className="flex flex-col justify-center">
                 <div className="flex items-center gap-2 text-orange-400 font-bold text-[10px] uppercase tracking-widest mb-0.5">
                   <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse"></span>
                   NBA & Euroleague
                 </div>
                 <h2 className="text-xl font-bold text-white leading-none drop-shadow-lg flex items-center gap-2 font-['Outfit'] tracking-widest">
                   BASKETBALL
                   <span className="text-base font-normal text-transparent bg-clip-text bg-gradient-to-r from-orange-400 to-amber-200 hidden sm:inline-block font-sans tracking-normal">— LIVE SCORES</span>
                 </h2>
               </div>

               <div className="flex gap-2">
                 <Button size="sm" className="h-8 bg-orange-500 hover:bg-orange-500/90 text-white font-bold rounded-full px-4 shadow-lg shadow-orange-500/25 text-xs">
                   Watch Live
                 </Button>
                 <Button size="sm" variant="outline" className="h-8 border-white/20 hover:bg-white/10 text-white rounded-full px-4 backdrop-blur-sm text-xs hidden sm:flex">
                   Standings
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
                  <NavigationFilters sport="basketball" selectedDate={selectedDate} />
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
                    <div className="bg-white/[0.02] px-6 py-3 flex items-center justify-between border-y border-white/5 backdrop-blur-sm sticky top-0 z-20">
                       <div className="flex items-center gap-3 min-w-0 flex-1 mr-4">
                          {/* Single Line Header Style: CATEGORY: Tournament Name */}
                          <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                             <span className="text-[11px] sm:text-xs font-bold text-white leading-none truncate">
                               {parseLeagueName(league.name, league.country || '').tournament}
                             </span>
                             <span className="text-[9px] sm:text-[10px] text-muted-foreground leading-none truncate">
                               {parseLeagueName(league.name, league.country || '').country}
                             </span>
                          </div>
                       </div>
                       <div className="flex items-center gap-2 shrink-0">
                         {/* Desktop: Pin Button */}
                         <Button
                            onClick={() => togglePinnedLeague({ id: league.id, name: league.name, country: league.country })}
                            variant="ghost"
                            size="icon"
                            className={cn(
                              "h-7 w-7 rounded-full transition-colors hidden md:flex",
                              isPinnedLeague(league.id, league.name, league.country) ? "text-accent hover:text-accent/80 bg-accent/10" : "text-muted-foreground hover:text-white hover:bg-white/5"
                            )}
                         >
                           <Pin className={cn("h-3 w-3", isPinnedLeague(league.id, league.name, league.country) && "fill-accent")} />
                         </Button>

                         {/* Mobile: Pin Button (Replaces Table/Star) */}
                         <Button
                            onClick={() => togglePinnedLeague({ id: league.id, name: league.name, country: league.country })}
                            variant="ghost"
                            size="icon"
                            className={cn(
                              "h-7 w-7 rounded-full transition-colors md:hidden",
                              isPinnedLeague(league.id, league.name, league.country) ? "text-accent hover:text-accent/80 bg-accent/10" : "text-muted-foreground hover:text-white hover:bg-white/5"
                            )}
                         >
                           <Pin className={cn("h-3 w-3", isPinnedLeague(league.id, league.name, league.country) && "fill-accent")} />
                         </Button>
                       </div>
                    </div>

                    <div className="divide-y divide-white/5">
                      {league.matches.map((match, index) => (
                        <MatchRow
                          key={match.id}
                          match={match}
                          isLast={index === league.matches.length - 1}
                          sport="basketball"
                          hideDate={true}
                        />
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="p-20 text-center flex flex-col items-center justify-center">
                  <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-4">
                    <Trophy className="h-8 w-8 text-muted-foreground/50" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">No matches found</h3>
                  <p className="text-muted-foreground text-sm">Try selecting a different date or league</p>
                </div>
              )}
            </div>

          </div>

          {/* SEO Text / Footer (Styled) */}
          <div className="rounded-2xl border border-white/5 bg-black/20 p-8 backdrop-blur-sm">
              <div className="flex items-center gap-3 mb-4">
                 <div className="p-2 rounded-lg bg-orange-500/10">
                   <Trophy className="h-5 w-5 text-orange-400" />
                 </div>
                 <h3 className="text-lg font-bold text-white">Баскетбол на MYGOL</h3>
              </div>
              <div className="grid md:grid-cols-2 gap-8 text-sm text-muted-foreground leading-relaxed">
                <p>
                  Follow all major basketball leagues: NBA, Euroleague, national championships and international tournaments.
                  We provide real-time scores, quarter-by-quarter statistics and live updates.
                </p>
                <p>
                  Add your favorite teams to track their games and never miss a match.
                  All information about upcoming games and past results is always at your fingertips.
                </p>
              </div>
            </div>
        </main>

        {/* Right Sidebar */}
        <aside className="w-80 hidden xl:block h-fit space-y-6">
           {/* Widget 1: Featured Game */}
           <div className="glass-card rounded-2xl p-5 relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                 <Star className="w-24 h-24 text-white rotate-12" />
              </div>

              <div className="flex items-center justify-between mb-4 relative z-10">
                <h4 className="font-black text-sm uppercase tracking-widest text-white flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-orange-400 shadow-[0_0_10px_#f97316]"></div>
                  Game of the Day
                </h4>
                <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold text-white border border-white/10">
                  NBA
                </span>
              </div>

              <div className="flex flex-col items-center relative z-10">
                  <div className="flex items-center justify-center w-full mb-4 gap-4">
                      <div className="flex flex-col items-center gap-2">
                        <div className="w-14 h-14 rounded-full bg-gradient-to-br from-white/10 to-white/5 border border-white/10 flex items-center justify-center shadow-xl">
                           <span className="font-black text-sm text-white">LAL</span>
                        </div>
                        <span className="text-xs font-bold text-gray-300">LAKERS</span>
                      </div>

                      <div className="flex flex-col items-center">
                        <span className="text-2xl font-black text-white leading-none mb-1">VS</span>
                        <span className="text-xs font-bold text-orange-400 bg-orange-400/10 px-2 py-0.5 rounded">21:00</span>
                      </div>

                      <div className="flex flex-col items-center gap-2">
                        <div className="w-14 h-14 rounded-full bg-gradient-to-br from-white/10 to-white/5 border border-white/10 flex items-center justify-center shadow-xl">
                           <span className="font-black text-sm text-white">BOS</span>
                        </div>
                        <span className="text-xs font-bold text-gray-300">CELTICS</span>
                      </div>
                  </div>

                  <Button className="w-full bg-white/5 hover:bg-orange-500 hover:text-white text-gray-300 border border-white/10 transition-all duration-300 group-hover:shadow-[0_0_20px_rgba(249,115,22,0.3)] font-bold">
                    Stats & Predictions
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </Button>
              </div>
           </div>

           <LiveNowWidget sport="basketball" />
        </aside>
      </div>
    </div>
  );
}
