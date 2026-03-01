import { useLocation } from 'wouter';
import { cn } from '@/lib/utils';
import { useState, useEffect, useCallback, useMemo } from 'react';
import { Star } from 'lucide-react';
import { useFavorites } from '@/context/FavoritesContext';

type Sport = 'soccer' | 'tennis' | 'basketball' | 'hockey';

interface TabConfig {
  key: string;
  label: string;
  path: string;
  hasIndicator?: boolean;
  icon?: 'star';
}

interface NavigationFiltersProps {
  sport?: Sport;
  className?: string;
  selectedDate?: Date;
}

const TABS_CONFIG: Record<Sport, TabConfig[]> = {
  soccer: [
    { key: 'all', label: 'Все', path: '/' },
    { key: 'live', label: 'Live', path: '/live', hasIndicator: true },
    { key: 'schedule', label: 'Скоро', path: '/schedule' },
    { key: 'finished', label: 'Итоги', path: '/finished' },
    { key: 'favorites', label: 'Избранное', path: '/favorites', icon: 'star' },
  ],
  tennis: [
    { key: 'all', label: 'Все', path: '/tennis' },
    { key: 'live', label: 'Live', path: '/tennis/live', hasIndicator: true },
    { key: 'schedule', label: 'Скоро', path: '/tennis/schedule' },
    { key: 'finished', label: 'Итоги', path: '/tennis/finished' },
    { key: 'favorites', label: 'Избранное', path: '/tennis/favorites', icon: 'star' },
  ],
  basketball: [
    { key: 'all', label: 'Все', path: '/basketball' },
    { key: 'live', label: 'Live', path: '/basketball/live', hasIndicator: true },
    { key: 'schedule', label: 'Скоро', path: '/basketball/schedule' },
    { key: 'finished', label: 'Итоги', path: '/basketball/finished' },
    { key: 'favorites', label: 'Избранное', path: '/basketball/favorites', icon: 'star' },
  ],
  hockey: [
    { key: 'all', label: 'Все', path: '/hockey' },
    { key: 'live', label: 'Live', path: '/hockey/live', hasIndicator: true },
    { key: 'schedule', label: 'Скоро', path: '/hockey/schedule' },
    { key: 'finished', label: 'Итоги', path: '/hockey/finished' },
    { key: 'favorites', label: 'Избранное', path: '/hockey/favorites', icon: 'star' },
  ],
};

const getTabStyles = (key: string, isActive: boolean) => {
  const base = "px-4 py-2 text-xs font-bold transition-colors duration-75 whitespace-nowrap text-center justify-center border-b-2";
  const inactive = "text-muted-foreground hover:text-white border-transparent";

  if (!isActive) return cn(base, inactive);

  return cn(base, "text-white border-emerald-400");
};

export function NavigationFilters({ sport = 'soccer', className, selectedDate }: NavigationFiltersProps) {
  const [location, setLocation] = useLocation();
  const { favoriteMatches } = useFavorites();
  const hasFavorites = favoriteMatches.length > 0;
  const allTabs = TABS_CONFIG[sport];

  const isFutureDate = useMemo(() => {
    if (!selectedDate) return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const selected = new Date(selectedDate);
    selected.setHours(0, 0, 0, 0);
    return selected > today;
  }, [selectedDate]);

  const tabs = useMemo(() => {
    if (isFutureDate) {
      return allTabs.filter(tab => tab.key !== 'finished');
    }
    return allTabs;
  }, [allTabs, isFutureDate]);

  const [activeTab, setActiveTab] = useState(location);

  useEffect(() => {
    setActiveTab(location);
  }, [location]);

  const isFavoritesPage = location.endsWith('/favorites');

  const handleTabClick = useCallback((path: string) => {
    setActiveTab(path);
    requestAnimationFrame(() => {
      setLocation(path);
    });
  }, [setLocation]);

  return (
    <div className={cn("flex items-center gap-2 w-full p-1", className)}>
      {tabs.map((tab) => {
        let isActive = activeTab === tab.path;

        if (tab.key === 'all' && isFavoritesPage) {
          isActive = false;
        }

        return (
          <button
            key={tab.key}
            onClick={() => handleTabClick(tab.path)}
            className={cn(
              getTabStyles(tab.key, isActive),
              (tab.hasIndicator || tab.icon) && "flex items-center gap-1.5",
              tab.key !== 'favorites' && "flex-1",
              tab.key === 'favorites' && "ml-auto"
            )}
            data-testid={`nav-tab-${tab.key}`}
          >
            {tab.hasIndicator && (
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
            )}
            {tab.icon === 'star' && (
              <Star className={cn("h-3 w-3", (isActive || hasFavorites) ? "fill-current" : "fill-none", !isActive && "text-amber-400")} />
            )}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
