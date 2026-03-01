import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import Tennis from "@/pages/Tennis";
import Basketball from "@/pages/Basketball";
import Hockey from "@/pages/Hockey";
import MatchDetails from "@/pages/MatchDetails";
import TeamDetails from "@/pages/TeamDetails";
import AdminParser from "@/pages/AdminParser";
import LeagueDetails from "@/pages/LeagueDetails";
import { AuthProvider } from "@/context/AuthContext";
import { SettingsProvider } from "@/context/SettingsContext";
import { FavoritesProvider } from "@/context/FavoritesContext";
import { MatchesProvider } from "@/context/MatchesContext";
import { LeaguesProvider } from "@/context/LeaguesContext";
import { SportTransitionProvider } from "@/context/SportTransitionContext";
import { GoalSoundProvider } from "@/components/GoalSoundToggle";
import { Footer } from "@/components/Footer";
import { AgeGate } from "@/components/AgeGate";
import { WelcomeModal } from "@/components/WelcomeModal";
import { BottomNav } from "@/components/BottomNav";
import { CookieConsentBanner } from "@/components/CookieConsentBanner";
import { useMemo } from "react";

const SOCCER_PATHS = ['/', '/live', '/favorites', '/finished', '/schedule'];
const TENNIS_PATHS = ['/tennis', '/tennis/live', '/tennis/finished', '/tennis/schedule', '/tennis/favorites'];
const BASKETBALL_PATHS = ['/basketball', '/basketball/live', '/basketball/finished', '/basketball/schedule'];
const HOCKEY_PATHS = ['/hockey', '/hockey/live', '/hockey/finished', '/hockey/schedule'];

function Router() {
  const [location] = useLocation();

  const activeSport = useMemo(() => {
    if (SOCCER_PATHS.includes(location)) return 'soccer';
    if (TENNIS_PATHS.includes(location)) return 'tennis';
    if (BASKETBALL_PATHS.includes(location)) return 'basketball';
    if (HOCKEY_PATHS.includes(location)) return 'hockey';
    return null;
  }, [location]);

  if (activeSport) {
    return (
      <>
        {activeSport === 'soccer' && <Home />}
        {activeSport === 'tennis' && <Tennis />}
        {activeSport === 'basketball' && <Basketball />}
        {activeSport === 'hockey' && <Hockey />}
      </>
    );
  }

  return (
    <Switch>
      <Route path="/match/:id" component={MatchDetails} />
      <Route path="/team/:id" component={TeamDetails} />
      <Route path="/league/:id" component={LeagueDetails} />
      <Route path="/admin/parser" component={AdminParser} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <SettingsProvider>
          <FavoritesProvider>
            <MatchesProvider>
              <LeaguesProvider>
                <TooltipProvider>
                  <SportTransitionProvider>
                    <GoalSoundProvider>
                      <Toaster />
                      <AgeGate />
                      <WelcomeModal />
                      <CookieConsentBanner />
                      <div className="flex flex-col min-h-screen">
                        <div className="flex-1 pb-14 md:pb-0">
                          <Router />
                        </div>
                        <Footer />
                        <BottomNav />
                      </div>
                    </GoalSoundProvider>
                  </SportTransitionProvider>
                </TooltipProvider>
              </LeaguesProvider>
            </MatchesProvider>
          </FavoritesProvider>
        </SettingsProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
