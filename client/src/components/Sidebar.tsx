import { Pin, ChevronRight, ChevronDown, Plus, Search, Star, Loader2, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { TENNIS_LEAGUES } from "@/types";
import { cn } from "@/lib/utils";
import { useFavorites, FavoriteTeam, PinnedLeague } from "@/context/FavoritesContext";
import { useLeagues } from "@/context/LeaguesContext";
import { Link, useLocation } from "wouter";
import type { Team, League } from "../../../shared/types";
import { TeamLogo } from "@/components/TeamLogo";
import { LeagueFlag } from "@/components/LeagueFlag";
import { parseLeagueName } from "@/lib/countryNames";

function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);
  useEffect(() => {
    const handler = setTimeout(() => setDebouncedValue(value), delay);
    return () => clearTimeout(handler);
  }, [value, delay]);
  return debouncedValue;
}

const TOP_COMPETITIONS = [
  { name: 'Лига Чемпионов', country: 'UEFA', code: 'eu', id: 'champions-league', logo: '/images/ucl-logo.png' },
  { name: 'Лига Европы', country: 'UEFA', code: 'eu', id: 'europa-league', logo: '/images/uel-logo.png' },
  { name: 'Премьер-лига', country: 'Россия', code: 'ru', id: 'russian-premier-league' },
  { name: 'Премьер-лига', country: 'Англия', code: 'gb-eng', id: 'premier-league' },
  { name: 'Ла Лига', country: 'Испания', code: 'es', id: 'la-liga' },
  { name: 'Серия А', country: 'Италия', code: 'it', id: 'serie-a' },
  { name: 'Бундеслига', country: 'Германия', code: 'de', id: 'bundesliga' },
  { name: 'Лига 1', country: 'Франция', code: 'fr', id: 'ligue-1' },
] as const;

const TOP_REGIONS = [
  { name: 'Россия', code: 'ru' },
  { name: 'Англия', code: 'gb-eng' },
  { name: 'Испания', code: 'es' },
  { name: 'Италия', code: 'it' },
  { name: 'Германия', code: 'de' },
  { name: 'Франция', code: 'fr' },
  { name: 'Португалия', code: 'pt' },
  { name: 'Нидерланды', code: 'nl' },
  { name: 'Бельгия', code: 'be' },
  { name: 'Турция', code: 'tr' },
  { name: 'Бразилия', code: 'br' },
  { name: 'Аргентина', code: 'ar' },
];

const COUNTRY_NAME_TO_CODE: Record<string, string> = {
  'Австралия': 'au', 'Австрия': 'at', 'Азербайджан': 'az', 'Албания': 'al',
  'Алжир': 'dz', 'Англия': 'gb-eng', 'Ангола': 'ao', 'Андорра': 'ad',
  'Аргентина': 'ar', 'Армения': 'am', 'Бангладеш': 'bd', 'Барбадос': 'bb',
  'Бахрейн': 'bh', 'Беларусь': 'by', 'Белиз': 'bz', 'Бельгия': 'be',
  'Болгария': 'bg', 'Боливия': 'bo', 'Босния и Герцеговина': 'ba',
  'Ботсвана': 'bw', 'Бразилия': 'br', 'Буркина-Фасо': 'bf', 'Бурунди': 'bi',
  'Венгрия': 'hu', 'Венесуэла': 've', 'Вьетнам': 'vn', 'Габон': 'ga',
  'Гамбия': 'gm', 'Гана': 'gh', 'Гватемала': 'gt', 'Германия': 'de',
  'Гибралтар': 'gi', 'Гондурас': 'hn', 'Гонконг': 'hk', 'Греция': 'gr',
  'Грузия': 'ge', 'Дания': 'dk', 'Доминиканская Республика': 'do',
  'Египет': 'eg', 'Замбия': 'zm', 'Израиль': 'il', 'Индия': 'in',
  'Индонезия': 'id', 'Иордания': 'jo', 'Ирак': 'iq', 'Иран': 'ir',
  'Ирландия': 'ie', 'Исландия': 'is', 'Испания': 'es', 'Италия': 'it',
  'Казахстан': 'kz', 'Камбоджа': 'kh', 'Камерун': 'cm', 'Канада': 'ca',
  'Катар': 'qa', 'Кения': 'ke', 'Кипр': 'cy', 'Китай': 'cn',
  'Колумбия': 'co', 'Косово': 'xk', 'Коста-Рика': 'cr',
  'Кот-д\'Ивуар': 'ci', 'Кувейт': 'kw', 'Латвия': 'lv', 'Ливан': 'lb',
  'Либерия': 'lr', 'Литва': 'lt', 'Люксембург': 'lu', 'Мавритания': 'mr',
  'Малайзия': 'my', 'Мали': 'ml', 'Мальта': 'mt', 'Марокко': 'ma',
  'Мексика': 'mx', 'Молдова': 'md', 'Мьянма': 'mm', 'Намибия': 'na',
  'Непал': 'np', 'Нигер': 'ne', 'Нигерия': 'ng', 'Никарагуа': 'ni',
  'Нидерланды': 'nl', 'Новая Зеландия': 'nz', 'Норвегия': 'no',
  'ОАЭ': 'ae', 'Оман': 'om', 'Панама': 'pa', 'Парагвай': 'py',
  'Перу': 'pe', 'Польша': 'pl', 'Португалия': 'pt', 'Россия': 'ru',
  'Руанда': 'rw', 'Румыния': 'ro', 'Сальвадор': 'sv', 'Сан-Марино': 'sm',
  'Саудовская Аравия': 'sa', 'Северная Ирландия': 'gb-nir',
  'Северная Македония': 'mk', 'Сейшельские острова': 'sc', 'Сенегал': 'sn',
  'Сент-Китс и Невис': 'kn', 'Сербия': 'rs', 'Сингапур': 'sg',
  'Сирия': 'sy', 'Словакия': 'sk', 'Словения': 'si', 'США': 'us',
  'Суринам': 'sr', 'Сьерра-Леоне': 'sl', 'Тайвань': 'tw', 'Таиланд': 'th',
  'Танзания': 'tz', 'Тунис': 'tn', 'Турция': 'tr', 'Уганда': 'ug',
  'Уэльс': 'gb-wls', 'Украина': 'ua', 'Уругвай': 'uy', 'Фиджи': 'fj',
  'Филиппины': 'ph', 'Финляндия': 'fi', 'Франция': 'fr', 'Хорватия': 'hr',
  'Черногория': 'me', 'Чехия': 'cz', 'Чили': 'cl', 'Швейцария': 'ch',
  'Швеция': 'se', 'Шотландия': 'gb-sct', 'Эквадор': 'ec', 'Эстония': 'ee',
  'Эфиопия': 'et', 'ЮАР': 'za', 'Южная Корея': 'kr', 'Ямайка': 'jm',
  'Япония': 'jp', 'Европа': 'eu',
};

export function Sidebar() {
  const [location] = useLocation();
  const isTennis = location.startsWith('/tennis');
  const isBasketball = location.startsWith('/basketball');
  const isHockey = location.startsWith('/hockey');
  const currentSport = isTennis ? 'tennis' : isBasketball ? 'basketball' : isHockey ? 'hockey' : 'soccer';

  const favoritesPath = isTennis ? '/tennis/favorites' : '/favorites';
  const [expandedCountries, setExpandedCountries] = useState<string[]>([]);
  const [showAllRegions, setShowAllRegions] = useState(false);
  const { favoriteTeams, toggleFavoriteTeam, pinnedLeagues, togglePinnedLeague, isFavoriteTeam, isPinnedLeague, favoriteMatches } = useFavorites();
  const { getLeaguesForCountry, hasLeaguesForCountry, countriesWithLeagues } = useLeagues();

  const [searchQuery, setSearchQuery] = useState("");
  const [teamSearchResults, setTeamSearchResults] = useState<Team[]>([]);
  const [tournamentSearchResults, setTournamentSearchResults] = useState<League[]>([]);
  const [isSearchLoading, setIsSearchLoading] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchTab, setSearchTab] = useState<'all' | 'tournament' | 'team'>('all');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchOpen(false);
      }
    }
    if (isSearchOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isSearchOpen]);

  const debouncedSearchQuery = useDebounce(searchQuery, 300);

  const searchAll = useCallback(async (query: string) => {
    if (query.length < 2) { setTeamSearchResults([]); setTournamentSearchResults([]); return; }
    setIsSearchLoading(true);
    try {
      const sportParam = `&sport=${currentSport}`;
      const [teamsRes, leaguesRes] = await Promise.all([
        fetch(`/api/search?q=${encodeURIComponent(query)}&type=teams&limit=20${sportParam}`),
        fetch(`/api/search?q=${encodeURIComponent(query)}&type=leagues&limit=20${sportParam}`),
      ]);
      const [teamsData, leaguesData] = await Promise.all([teamsRes.json(), leaguesRes.json()]);
      if (teamsData.success && teamsData.data?.teams) setTeamSearchResults(teamsData.data.teams);
      else setTeamSearchResults([]);
      if (leaguesData.success && leaguesData.data?.leagues) setTournamentSearchResults(leaguesData.data.leagues);
      else setTournamentSearchResults([]);
    } catch (e) { console.error('Search failed:', e); setTeamSearchResults([]); setTournamentSearchResults([]); }
    finally { setIsSearchLoading(false); }
  }, [currentSport]);

  useEffect(() => { searchAll(debouncedSearchQuery); }, [debouncedSearchQuery, searchAll]);

  const getCountryCode = (countryName: string): string => {
    if (COUNTRY_NAME_TO_CODE[countryName]) return COUNTRY_NAME_TO_CODE[countryName];
    if (/^[a-z]{2}(-[a-z]+)?$/.test(countryName)) return countryName;
    return 'eu';
  };

  const handleToggleFavoriteTeam = (team: Team) => {
    toggleFavoriteTeam({ id: team.id, name: team.name, logo: team.logo, country: team.country });
  };

  const handleTogglePinnedLeague = (league: League) => {
    togglePinnedLeague({ id: league.id, name: league.name, country: league.country, countryCode: getCountryCode(league.country) });
  };

  const toggleCountry = (countryName: string) => {
    setExpandedCountries(prev =>
      prev.includes(countryName) ? prev.filter(c => c !== countryName) : [...prev, countryName]
    );
  };

  const tennisCategories = Array.from(new Set(TENNIS_LEAGUES.map(l => l.country))).filter((c): c is string => !!c);
  const getTennisTournamentsForCategory = (categoryName: string) => TENNIS_LEAGUES.filter(l => l.country === categoryName);

  if (isTennis) {
    return (
      <aside className="w-64 hidden lg:flex flex-col bg-card/50 backdrop-blur-md rounded-xl border border-white/5 min-h-[calc(100vh-6rem)] pb-10 overflow-hidden">
        <div className="pt-4">
          <div className="px-4 py-2 flex items-center gap-2 text-[10px] font-bold text-muted-foreground uppercase mb-1 tracking-wider">
            <Trophy className="h-3 w-3 text-accent" />
            <span>ТУРНИРЫ</span>
          </div>
          <div className="space-y-0.5 px-2">
            {tennisCategories.map((category) => {
              const isExpanded = expandedCountries.includes(category);
              const tournaments = getTennisTournamentsForCategory(category);
              return (
                <div key={category} className="space-y-0.5">
                  <button
                    onClick={() => toggleCountry(category)}
                    className={cn(
                      "w-full flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-white/5 text-sm transition-all group",
                      isExpanded && "bg-white/5 text-white"
                    )}
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <div className="w-5 h-5 min-w-5 min-h-5 rounded-full bg-white/5 flex items-center justify-center border border-white/10">
                        <span className="text-[8px] font-bold text-accent">
                          {category.includes('ATP') ? 'ATP' : category.includes('WTA') ? 'WTA' : category.includes('ITF') ? 'ITF' : 'CH'}
                        </span>
                      </div>
                      <span className={cn("font-medium transition-colors truncate text-xs uppercase", isExpanded ? "text-white" : "text-gray-400 group-hover:text-white")} title={category}>{category}</span>
                    </div>
                    <ChevronDown className={cn("h-3 w-3 text-gray-600 group-hover:text-accent transition-transform duration-300", isExpanded ? "rotate-180 text-accent" : "-rotate-90")} />
                  </button>
                  {isExpanded && (
                    <div className="pl-4 pr-1 py-1 space-y-0.5 animate-in slide-in-from-top-2 fade-in duration-200">
                      {tournaments.map(tournament => (
                        <button key={tournament.id} className="w-full flex items-center gap-3 px-3 py-2 rounded-md hover:bg-white/5 text-xs transition-all text-gray-400 hover:text-white group/league border-l border-white/10 ml-2">
                          <div className="w-1.5 h-1.5 rounded-full bg-white/10 group-hover/league:bg-accent transition-colors"></div>
                          <span className="text-left line-clamp-2">{tournament.name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        <div className="mt-6 mb-4">
          <div className="px-4 py-2 flex items-center justify-between text-[10px] font-bold text-muted-foreground uppercase mb-1 tracking-wider">
            <span>Мои Игроки</span>
            <button onClick={() => { setIsSearchOpen(true); setSearchTab('team'); setTimeout(() => searchInputRef.current?.focus(), 100); }} className="p-1 hover:bg-white/10 rounded-md transition-colors text-accent hover:text-white"><Plus className="h-3 w-3" /></button>
          </div>
          <div className="space-y-0.5 px-2">
            {favoriteTeams.length > 0 ? favoriteTeams.map(team => (
              <div key={team.id} className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-white/5 text-sm transition-all group cursor-pointer">
                <div className="flex items-center gap-3">
                  <TeamLogo teamName={team.name} logoUrl={team.logo} size="sm" />
                  <span className="text-gray-300 group-hover:text-white font-medium truncate max-w-[120px] text-left">{team.name}</span>
                </div>
                <div onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavoriteTeam(team); }} className="p-1 hover:bg-white/10 rounded-full transition-colors">
                  <Star className="h-3 w-3 text-yellow-400 fill-yellow-400" />
                </div>
              </div>
            )) : (
              <div className="px-3 py-4 text-center">
                <p className="text-[10px] text-muted-foreground mb-2">Добавьте любимых игроков</p>
                <Button variant="outline" size="sm" className="w-full h-7 text-xs border-dashed border-white/20 hover:border-accent hover:text-accent" onClick={() => { setIsSearchOpen(true); setSearchTab('team'); setTimeout(() => searchInputRef.current?.focus(), 100); }}>
                  <Plus className="mr-1 h-3 w-3" />Добавить
                </Button>
              </div>
            )}
          </div>
        </div>
      </aside>
    );
  }

  const allCountriesWithLeagues = useMemo(() => {
    const result: { name: string; code: string }[] = [];
    const added = new Set<string>();
    countriesWithLeagues.forEach(countryName => {
      if (countryName === 'unknown' || added.has(countryName)) return;
      const code = COUNTRY_NAME_TO_CODE[countryName] || 'eu';
      result.push({ name: countryName, code });
      added.add(countryName);
    });
    result.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    return result;
  }, [countriesWithLeagues]);

  const topRegionsWithLeagues = TOP_REGIONS.filter(r => hasLeaguesForCountry(r.name));
  const regionsToShow = showAllRegions ? allCountriesWithLeagues : topRegionsWithLeagues;

  return (
    <>
    <aside className="w-64 hidden lg:flex flex-col bg-card/50 backdrop-blur-md rounded-xl border border-white/5 min-h-[calc(100vh-6rem)] pb-10 overflow-y-auto overflow-x-hidden">

      {/* Inline Search */}
      <div ref={searchContainerRef} className="relative border-b border-white/5">
        <div className="px-3 pt-3 pb-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input
              ref={searchInputRef}
              placeholder="Поиск..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); if (!isSearchOpen) setIsSearchOpen(true); }}
              onFocus={() => setIsSearchOpen(true)}
              className="w-full pl-8 pr-3 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] focus:bg-white/[0.08] text-[12px] text-white placeholder:text-muted-foreground outline-none border border-transparent focus:border-white/10 transition-colors"
            />
            {isSearchOpen && (
              <button onClick={() => { setIsSearchOpen(false); setSearchQuery(""); setTeamSearchResults([]); setTournamentSearchResults([]); setSearchTab('all'); }} className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white">
                <ChevronDown className="h-3.5 w-3.5 rotate-180" />
              </button>
            )}
          </div>
        </div>

        {isSearchOpen && (
          <div className="relative z-50 animate-in slide-in-from-top-2 fade-in duration-200">
            <div className="flex gap-1.5 px-3 pb-2">
              {([['all', 'Все'], ['tournament', 'Турнир'], ['team', 'Команда']] as const).map(([tab, label]) => (
                <button
                  key={tab}
                  onClick={() => setSearchTab(tab)}
                  className={cn(
                    "flex-1 py-1 rounded-full text-[11px] font-medium transition-colors text-center",
                    searchTab === tab
                      ? "bg-white text-slate-900"
                      : "bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-white"
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="max-h-[50vh] overflow-y-auto px-2 pb-2">
              {isSearchLoading ? (
                <div className="flex items-center justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-accent" /></div>
              ) : searchQuery.length < 2 ? null : (
                <>
                  <div className="px-2 py-1 text-[10px] font-medium text-muted-foreground">Результаты поиска</div>
                  {(searchTab === 'all' || searchTab === 'tournament') && tournamentSearchResults.length > 0 && (
                    <>
                      {searchTab === 'all' && teamSearchResults.length > 0 && <div className="px-2 py-1 text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Турниры</div>}
                      {tournamentSearchResults.map(league => (
                        <Link key={league.id} href={`/league/${encodeURIComponent(league.id)}`} onClick={() => { setIsSearchOpen(false); setSearchQuery(""); }}>
                          <div className="w-full flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer">
                            <LeagueFlag leagueName={league.name} countryCode={getCountryCode(league.country)} size="md" />
                            <div className="text-left min-w-0 flex-1">
                              <div className="text-[12px] font-semibold text-white truncate">{league.name}</div>
                              <div className="flex items-center gap-1 text-[9px] text-muted-foreground">
                                <span className={`fi fi-${getCountryCode(league.country)} fis`} style={{ fontSize: '8px' }}></span>
                                <span>{league.country}</span>
                                <span className="text-white/20">·</span>
                                <span>Футбол</span>
                              </div>
                            </div>
                            <Pin
                              onClick={(e) => { e.preventDefault(); e.stopPropagation(); handleTogglePinnedLeague(league); }}
                              className={cn("h-3.5 w-3.5 shrink-0 transition-colors cursor-pointer", isPinnedLeague(league.id, league.name, league.country) ? "fill-accent text-accent" : "text-muted-foreground hover:text-white")}
                            />
                          </div>
                        </Link>
                      ))}
                    </>
                  )}
                  {(searchTab === 'all' || searchTab === 'team') && teamSearchResults.length > 0 && (
                    <>
                      {searchTab === 'all' && tournamentSearchResults.length > 0 && <div className="px-2 py-1 mt-0.5 text-[9px] font-bold text-muted-foreground uppercase tracking-wider">Команды</div>}
                      {teamSearchResults.map(team => (
                        <Link key={team.id} href={`/team/${team.id}`} onClick={() => { setIsSearchOpen(false); setSearchQuery(""); }}>
                          <div className="w-full flex items-center gap-2.5 px-2 py-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer">
                            <TeamLogo teamName={team.name} logoUrl={team.logo} size="lg" />
                            <div className="text-left min-w-0 flex-1">
                              <div className="text-[12px] font-semibold text-white truncate">{team.name}</div>
                              <div className="flex items-center gap-1 text-[9px] text-muted-foreground">
                                {team.country && <span className={`fi fi-${getCountryCode(team.country)} fis`} style={{ fontSize: '8px' }}></span>}
                                <span className="text-white/20">·</span>
                                <span>Футбол</span>
                              </div>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </>
                  )}
                  {((searchTab === 'all' && teamSearchResults.length === 0 && tournamentSearchResults.length === 0) ||
                    (searchTab === 'team' && teamSearchResults.length === 0) ||
                    (searchTab === 'tournament' && tournamentSearchResults.length === 0)) && (
                    <div className="text-center py-6 text-muted-foreground text-[11px]">Ничего не найдено</div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* My Teams */}
      {favoriteTeams.length > 0 && (
        <div className="border-b border-white/5">
          <div className="px-2 py-1">
            {favoriteTeams.map(team => (
              <Link key={team.id} href={`/team/${team.id}`}>
                <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/[0.04] transition-colors cursor-pointer group">
                  <TeamLogo teamName={team.name} logoUrl={team.logo} size="sm" />
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[13px] font-semibold text-white truncate leading-tight">{team.name}</span>
                    <span className="text-[10px] text-muted-foreground leading-tight">{team.country || ''}</span>
                  </div>
                  <div
                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); toggleFavoriteTeam(team); }}
                    className="p-1 rounded-full transition-colors invisible group-hover:visible"
                  >
                    <Star className="h-3.5 w-3.5 text-yellow-400 fill-yellow-400" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* COMPETITIONS section — livescore style */}
      <div className="border-b border-white/5">
        <div className="px-4 pt-4 pb-2">
          <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Популярное</span>
        </div>
        <div className="px-2 pb-2">
          {TOP_COMPETITIONS.map((comp) => {
            const countryLeagues = getLeaguesForCountry(comp.country);
            const compLower = comp.name.toLowerCase();
            const matchedLeague = countryLeagues.find(l => {
              const n = l.name.toLowerCase();
              if (compLower === 'бундеслига') {
                return n.includes('бундеслига i') && !n.includes('ii') && !n.includes('u19') && !n.includes('женщ');
              }
              return n.includes(compLower);
            });
            const leagueHref = matchedLeague ? `/league/${encodeURIComponent(matchedLeague.id)}` : undefined;
            const Wrapper = leagueHref ? Link : 'div' as any;
            const wrapperProps = leagueHref ? { href: leagueHref } : {};
            return (
              <Wrapper key={comp.id} {...wrapperProps}>
                <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/[0.04] transition-colors cursor-pointer group">
                  {'logo' in comp && comp.logo ? (
                    <img src={comp.logo} alt={comp.name} className="shrink-0 rounded-[4px]" style={{ width: 24, height: 18, objectFit: 'cover' }} />
                  ) : (
                    <span className={`fi fi-${comp.code} fis flag-icon flag-md`}></span>
                  )}
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[13px] font-semibold text-white truncate leading-tight group-hover:text-accent transition-colors">{comp.name}</span>
                    <span className="text-[10px] text-muted-foreground leading-tight">{comp.country}</span>
                  </div>
                </div>
              </Wrapper>
            );
          })}
        </div>
      </div>

      {/* REGION section — livescore style */}
      <div>
        <div className="px-4 pt-4 pb-2">
          <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">Страна</span>
        </div>
        <div className="px-2 pb-2">
          {regionsToShow.map((region: { name: string; code: string }) => {
            const isExpanded = expandedCountries.includes(region.name);
            const leagues = getLeaguesForCountry(region.name);

            return (
              <div key={region.name}>
                <button
                  onClick={() => toggleCountry(region.name)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-white/[0.04] transition-colors group"
                >
                  <span className={`fi fi-${region.code} fis flag-icon flag-md`}></span>
                  <span className={cn(
                    "text-[13px] font-medium transition-colors truncate flex-1 text-left",
                    isExpanded ? "text-white" : "text-gray-400 group-hover:text-white"
                  )}>{region.name}</span>
                  <ChevronDown className={cn(
                    "h-3.5 w-3.5 text-gray-600 transition-transform duration-200 shrink-0",
                    isExpanded ? "rotate-180 text-accent" : ""
                  )} />
                </button>

                {isExpanded && leagues.length > 0 && (
                  <div className="pl-5 pr-1 pb-1 space-y-0.5">
                    {leagues.map(league => {
                      const parsed = parseLeagueName(league.name, region.code);
                      return (
                        <Link key={league.id} href={`/league/${encodeURIComponent(league.id)}`}>
                          <div className="flex items-center gap-2.5 px-3 py-2 rounded-md hover:bg-white/[0.04] text-xs transition-colors text-gray-400 hover:text-white cursor-pointer">
                            <div className="w-1 h-1 rounded-full bg-white/20 shrink-0"></div>
                            <span className="text-left truncate">{parsed.tournament}</span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          {!showAllRegions && allCountriesWithLeagues.length > topRegionsWithLeagues.length && (
            <button
              onClick={() => setShowAllRegions(true)}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 mt-1 rounded-lg hover:bg-white/[0.04] transition-colors text-[12px] text-muted-foreground hover:text-white"
            >
              Показать все страны
              <ChevronDown className="h-3 w-3" />
            </button>
          )}
          {showAllRegions && (
            <button
              onClick={() => setShowAllRegions(false)}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-2.5 mt-1 rounded-lg hover:bg-white/[0.04] transition-colors text-[12px] text-muted-foreground hover:text-white"
            >
              Скрыть
              <ChevronDown className="h-3 w-3 rotate-180" />
            </button>
          )}
        </div>
      </div>
    </aside>

    </>
  );
}
