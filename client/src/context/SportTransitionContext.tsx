import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useLocation } from 'wouter';

function getSportFromPath(path: string): string {
  if (path.startsWith('/tennis')) return 'tennis';
  if (path.startsWith('/basketball')) return 'basketball';
  if (path.startsWith('/hockey')) return 'hockey';
  return 'soccer';
}

interface SportTransitionContextType {
  isSportSwitching: boolean;
}

const SportTransitionContext = createContext<SportTransitionContextType>({ isSportSwitching: false });

export function SportTransitionProvider({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const currentSport = getSportFromPath(location);
  const [displayedSport, setDisplayedSport] = useState(currentSport);
  const isSportSwitching = currentSport !== displayedSport;

  useEffect(() => {
    if (isSportSwitching) {
      // Wait two animation frames so the spinner is painted before clearing
      const raf = requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setDisplayedSport(currentSport);
        });
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [currentSport, isSportSwitching]);

  return (
    <SportTransitionContext.Provider value={{ isSportSwitching }}>
      {children}
    </SportTransitionContext.Provider>
  );
}

export function useSportTransition() {
  return useContext(SportTransitionContext);
}
