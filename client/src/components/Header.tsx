import { Search, User, Star, ChevronDown, MoreHorizontal, X, ChevronRight, FileText, Lock, UserX, LogOut, Percent, Loader2, Zap, Calendar, CheckCircle, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Link, useLocation, useLocation as useWouterLocation } from "wouter";
import { useFavorites } from "@/context/FavoritesContext";
import { useSettings } from "@/context/SettingsContext";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";
import { useState, useEffect, useRef, useCallback } from "react";
import { FLAGS } from "@/lib/assets";
import type { SearchResults, Team, Match, League } from "@shared/types";
import { LeagueFlag } from "@/components/LeagueFlag";

export function Header() {
  const { favoriteMatches } = useFavorites();
  const { settings, toggleShowOdds, updateNotificationSettings, updatePrivacySettings } = useSettings();
  const { user, isAuthenticated, logout, changePassword } = useAuth();
  const [location, setLocation] = useWouterLocation();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResults | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutsideProfile(event: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutsideProfile);
    return () => document.removeEventListener("mousedown", handleClickOutsideProfile);
  }, []);

  const handleLogout = async () => {
    setShowProfileMenu(false);
    await logout();
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword) {
      setPasswordError('Заполните все поля');
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError('Новый пароль должен быть не менее 8 символов');
      return;
    }

    setPasswordError('');
    setIsChangingPassword(true);

    try {
      await changePassword(currentPassword, newPassword);
      setShowPasswordModal(false);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Ошибка смены пароля');
    } finally {
      setIsChangingPassword(false);
    }
  };

  // Close search when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) {
        setShowResults(false);
        setIsSearchOpen(false);
        setSearchQuery("");
        setSearchResults(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [searchRef]);

  // Focus input when search opens
  useEffect(() => {
    if (isSearchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isSearchOpen]);

  // Handle search with debouncing
  useEffect(() => {
    if (searchQuery.trim().length < 2) {
      setSearchResults(null);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);

    const debounceTimer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(searchQuery)}&limit=5`);
        if (response.ok) {
          const data = await response.json();
          if (data.success) {
            setSearchResults(data.data);
          }
        }
      } catch (error) {
        console.error('Search error:', error);
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => clearTimeout(debounceTimer);
  }, [searchQuery]);

  const handleTeamClick = (teamId: string) => {
    setLocation(`/team/${teamId}`);
    setSearchQuery("");
    setShowResults(false);
    setIsSearchOpen(false);
  };

  const handleMatchClick = (matchId: string) => {
    setLocation(`/match/${matchId}`);
    setSearchQuery("");
    setShowResults(false);
    setIsSearchOpen(false);
  };

  const handleLeagueClick = (leagueId: string) => {
    setLocation(`/league/${leagueId}`);
    setSearchQuery("");
    setShowResults(false);
    setIsSearchOpen(false);
  };

  const handleCloseSearch = () => {
    setSearchQuery("");
    setSearchResults(null);
    setShowResults(false);
    setIsSearchOpen(false);
  };

  const sports = [
    { name: 'Футбол', icon: '⚽', path: '/' },
    { name: 'Теннис', icon: '🎾', path: '/tennis' },
    { name: 'Баскетбол', icon: '🏀', path: '/basketball' },
    { name: 'Хоккей', icon: '🏒', path: '/hockey' },
    { name: 'Волейбол', icon: '🏐', path: '/volleyball' },
    { name: 'Киберспорт', icon: '🎮', path: '/esports' },
  ];

  const isActiveSport = (sportPath: string) => {
    if (sportPath === '/') {
      return location === '/' || location.startsWith('/league') || location.startsWith('/match') || location.startsWith('/team');
    }
    return location.startsWith(sportPath);
  };

  return (
    <div className="flex flex-col w-full z-50 bg-background border-b border-white/5">
      {/* Top Bar */}
      <header className="h-16">
        <div className="mx-auto max-w-[1600px] px-4 h-full flex items-center justify-between">
          <div className="flex items-center gap-10">
            {/* Logo */}
            <Link href="/">
              <div className="flex flex-col items-start justify-center group cursor-pointer relative py-1">
                <div className="flex items-center gap-2 z-10">
                   <svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-10 h-10 group-hover:scale-105 transition-transform duration-300">
                     <path d="M6 38 Q14 30 22 22" stroke="url(#streak1)" strokeWidth="4" strokeLinecap="round" opacity="0.5" />
                     <path d="M10 40 Q18 30 28 18" stroke="url(#streak2)" strokeWidth="5" strokeLinecap="round" opacity="0.7" />
                     <path d="M16 42 Q24 30 34 14" stroke="url(#streak3)" strokeWidth="6" strokeLinecap="round" />
                     <circle cx="35" cy="11" r="6" fill="url(#ballGrad)" />
                     <circle cx="35" cy="11" r="6" stroke="white" strokeWidth="0.5" opacity="0.3" />
                     <path d="M32 8.5 Q35 6 38 8.5" stroke="white" strokeWidth="0.8" fill="none" opacity="0.5" />
                     <path d="M32 13 Q35 16 38 13" stroke="white" strokeWidth="0.8" fill="none" opacity="0.5" />
                     <defs>
                       <linearGradient id="streak1" x1="6" y1="38" x2="22" y2="22" gradientUnits="userSpaceOnUse">
                         <stop stopColor="#67e8f9" stopOpacity="0" />
                         <stop offset="1" stopColor="#67e8f9" />
                       </linearGradient>
                       <linearGradient id="streak2" x1="10" y1="40" x2="28" y2="18" gradientUnits="userSpaceOnUse">
                         <stop stopColor="#22d3ee" stopOpacity="0" />
                         <stop offset="1" stopColor="#22d3ee" />
                       </linearGradient>
                       <linearGradient id="streak3" x1="16" y1="42" x2="34" y2="14" gradientUnits="userSpaceOnUse">
                         <stop stopColor="#0ea5e9" stopOpacity="0.1" />
                         <stop offset="1" stopColor="#0ea5e9" />
                       </linearGradient>
                       <radialGradient id="ballGrad" cx="33" cy="9" r="6" gradientUnits="userSpaceOnUse">
                         <stop stopColor="#38bdf8" />
                         <stop offset="1" stopColor="#0284c7" />
                       </radialGradient>
                     </defs>
                   </svg>
                   <span className="font-black text-[22px] uppercase tracking-[0.15em] text-white group-hover:text-white/90 transition-colors" style={{ fontFamily: "'Inter', Arial, sans-serif" }}>
                     MY<span className="text-accent">GOL</span>
                   </span>
                </div>
              </div>
            </Link>

          </div>

          <div className="flex items-center gap-1 lg:w-72 lg:justify-start">
             {/* Search Icon and Expandable Search */}
             <div className="flex items-center relative" ref={searchRef}>
               {!isSearchOpen ? (
                 <Button
                   variant="ghost"
                   size="icon"
                   onClick={() => setIsSearchOpen(true)}
                   className="text-muted-foreground hover:text-foreground hover:bg-white/5"
                   data-testid="button-search"
                 >
                   <Search className="h-5 w-5" />
                 </Button>
               ) : (
                 <div className="flex items-center gap-2 bg-slate-900 border border-white/10 rounded-full px-3 py-1.5 animate-in slide-in-from-right-4 duration-200">
                   <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                   <input
                     ref={searchInputRef}
                     type="text"
                     value={searchQuery}
                     onChange={(e) => {
                       setSearchQuery(e.target.value);
                       setShowResults(true);
                     }}
                     onFocus={() => setShowResults(true)}
                     placeholder="Команды, лиги, матчи"
                     className="bg-transparent border-none outline-none text-sm text-foreground placeholder:text-muted-foreground w-40 sm:w-48"
                     data-testid="input-search"
                   />
                   <button
                     onClick={handleCloseSearch}
                     className="text-muted-foreground hover:text-white shrink-0"
                     data-testid="button-close-search"
                   >
                     <X className="h-4 w-4" />
                   </button>
                 </div>
               )}

               {/* Search Results Dropdown */}
               {isSearchOpen && showResults && searchQuery.length >= 2 && (
                 <div className="absolute top-full right-0 mt-2 w-[calc(100vw-2rem)] sm:w-96 bg-slate-900 border border-white/10 rounded-xl shadow-2xl overflow-hidden z-50 max-h-[70vh] overflow-y-auto">
                   {isSearching ? (
                     <div className="p-8 flex items-center justify-center">
                       <Loader2 className="h-5 w-5 animate-spin text-accent" />
                     </div>
                   ) : searchResults && (
                     searchResults.teams.length > 0 ||
                     searchResults.leagues.length > 0 ||
                     searchResults.matches.live.length > 0 ||
                     searchResults.matches.scheduled.length > 0 ||
                     searchResults.matches.finished.length > 0
                   ) ? (
                     <div className="py-2">
                       {/* Teams Section */}
                       {searchResults && searchResults.teams.length > 0 && (
                         <>
                           <div className="px-4 py-2 text-[10px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                             <User className="h-3 w-3" />
                             Команды
                           </div>
                           {searchResults.teams.map((team: Team) => (
                             <button
                               key={team.id}
                               onClick={() => handleTeamClick(team.id)}
                               className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-white/5 transition-colors text-left group/item"
                               data-testid={`search-result-team-${team.id}`}
                             >
                               <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center shrink-0 border border-white/5 group-hover/item:border-accent/20 transition-colors">
                                 {team.logo ? (
                                   <img
                                     src={`https://assets.b365api.com/images/team/m/${team.logo}.png`}
                                     alt={team.name}
                                     className="w-5 h-5 object-contain"
                                     onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                   />
                                 ) : (
                                   <span className="text-[10px] font-bold text-white">{team.name.substring(0, 2)}</span>
                                 )}
                               </div>
                               <div className="flex flex-col">
                                 <span className="text-sm font-medium text-white group-hover/item:text-accent transition-colors">{team.name}</span>
                                 {team.country && <span className="text-[10px] text-muted-foreground">{team.country}</span>}
                               </div>
                             </button>
                           ))}
                         </>
                       )}

                       {/* Leagues Section */}
                       {searchResults && searchResults.leagues.length > 0 && (
                         <>
                           <div className="px-4 py-2 text-[10px] font-bold text-orange-400 uppercase tracking-wider flex items-center gap-2 mt-1 border-t border-white/5 pt-3">
                             <Trophy className="h-3 w-3" />
                             Лиги
                           </div>
                           {searchResults.leagues.map((league: League) => (
                             <button
                               key={league.id}
                               onClick={() => handleLeagueClick(league.id)}
                               className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-white/5 transition-colors text-left group/item"
                               data-testid={`search-result-league-${league.id}`}
                             >
                               <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center shrink-0 border border-white/5 group-hover/item:border-accent/20 transition-colors overflow-hidden">
                                 <LeagueFlag country={league.country} size="sm" />
                               </div>
                               <div className="flex flex-col">
                                 <span className="text-sm font-medium text-white group-hover/item:text-accent transition-colors">{league.name}</span>
                                 {league.country && <span className="text-[10px] text-muted-foreground">{league.country}</span>}
                               </div>
                             </button>
                           ))}
                         </>
                       )}

                       {/* Live Matches Section */}
                       {searchResults && searchResults.matches.live.length > 0 && (
                         <>
                           <div className="px-4 py-2 text-[10px] font-bold text-red-400 uppercase tracking-wider flex items-center gap-2 mt-1 border-t border-white/5 pt-3">
                             <Zap className="h-3 w-3" />
                             Live
                           </div>
                           {searchResults.matches.live.map((match: Match) => (
                             <button
                               key={match.id}
                               onClick={() => handleMatchClick(match.id)}
                               className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-white/5 transition-colors text-left group/item"
                               data-testid={`search-result-live-${match.id}`}
                             >
                               <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse shrink-0" />
                               <div className="flex-1 min-w-0">
                                 <div className="text-sm text-white group-hover/item:text-accent transition-colors truncate">
                                   {match.homeTeam} <span className="text-accent font-bold">{match.homeScore}</span>
                                   <span className="text-muted-foreground mx-1">-</span>
                                   <span className="text-accent font-bold">{match.awayScore}</span> {match.awayTeam}
                                 </div>
                                 <div className="text-[10px] text-muted-foreground truncate">{match.league}</div>
                               </div>
                             </button>
                           ))}
                         </>
                       )}

                       {/* Scheduled Matches Section */}
                       {searchResults && searchResults.matches.scheduled.length > 0 && (
                         <>
                           <div className="px-4 py-2 text-[10px] font-bold text-blue-400 uppercase tracking-wider flex items-center gap-2 mt-1 border-t border-white/5 pt-3">
                             <Calendar className="h-3 w-3" />
                             Запланированные
                           </div>
                           {searchResults.matches.scheduled.map((match: Match) => (
                             <button
                               key={match.id}
                               onClick={() => handleMatchClick(match.id)}
                               className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-white/5 transition-colors text-left group/item"
                               data-testid={`search-result-scheduled-${match.id}`}
                             >
                               <Calendar className="h-4 w-4 text-blue-400 shrink-0" />
                               <div className="flex-1 min-w-0">
                                 <div className="text-sm text-white group-hover/item:text-accent transition-colors truncate">
                                   {match.homeTeam} <span className="text-muted-foreground">vs</span> {match.awayTeam}
                                 </div>
                                 <div className="text-[10px] text-muted-foreground truncate">
                                   {match.league} • {new Date(match.date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                 </div>
                               </div>
                             </button>
                           ))}
                         </>
                       )}

                       {/* Finished Matches Section */}
                       {searchResults && searchResults.matches.finished.length > 0 && (
                         <>
                           <div className="px-4 py-2 text-[10px] font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2 mt-1 border-t border-white/5 pt-3">
                             <CheckCircle className="h-3 w-3" />
                             Завершённые
                           </div>
                           {searchResults.matches.finished.map((match: Match) => (
                             <button
                               key={match.id}
                               onClick={() => handleMatchClick(match.id)}
                               className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-white/5 transition-colors text-left group/item"
                               data-testid={`search-result-finished-${match.id}`}
                             >
                               <CheckCircle className="h-4 w-4 text-gray-500 shrink-0" />
                               <div className="flex-1 min-w-0">
                                 <div className="text-sm text-white group-hover/item:text-accent transition-colors truncate">
                                   {match.homeTeam} <span className="text-white/70 font-medium">{match.homeScore}</span>
                                   <span className="text-muted-foreground mx-1">-</span>
                                   <span className="text-white/70 font-medium">{match.awayScore}</span> {match.awayTeam}
                                 </div>
                                 <div className="text-[10px] text-muted-foreground truncate">
                                   {match.league} • {new Date(match.date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })}
                                 </div>
                               </div>
                             </button>
                           ))}
                         </>
                       )}
                     </div>
                   ) : (
                     <div className="p-8 text-center text-muted-foreground text-sm">
                       Ничего не найдено
                     </div>
                   )}
                 </div>
               )}
             </div>

             <Button variant="ghost" className="gap-2 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-white/5 hidden sm:flex">
               <span>RU</span>
               <ChevronDown className="h-3 w-3 opacity-50" />
             </Button>
             
             <div className="h-8 w-[1px] bg-white/10 mx-1 hidden sm:block"></div>
             
             {isAuthenticated ? (
               <div className="relative" ref={profileRef}>
                 <Button
                   variant="ghost"
                   onClick={() => setShowProfileMenu(!showProfileMenu)}
                   className="gap-1.5 text-muted-foreground hover:text-white hover:bg-white/5 text-sm font-medium px-3 h-8"
                   data-testid="button-profile"
                 >
                   <User className="h-3.5 w-3.5" />
                   {user?.username || 'Профиль'}
                 </Button>
                 
                 {showProfileMenu && (
                   <div className="absolute right-0 top-full mt-2 w-56 bg-secondary rounded-lg shadow-xl border border-white/10 py-2 z-50">
                     <button 
                       onClick={() => { setShowAccountModal(true); setShowProfileMenu(false); }}
                       className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-300 hover:text-white hover:bg-white/5 transition-colors text-sm"
                     >
                       <FileText className="h-4 w-4 text-muted-foreground" />
                       Аккаунт
                     </button>
                     <button 
                       onClick={() => { setShowPasswordModal(true); setShowProfileMenu(false); }}
                       className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-300 hover:text-white hover:bg-white/5 transition-colors text-sm"
                     >
                       <Lock className="h-4 w-4 text-muted-foreground" />
                       Изменить пароль
                     </button>
                     <div className="h-px bg-white/10 my-1"></div>
                     <button 
                       onClick={handleLogout}
                       className="w-full flex items-center gap-3 px-4 py-2.5 text-red-400 hover:text-red-300 hover:bg-white/5 transition-colors text-sm"
                     >
                       <LogOut className="h-4 w-4" />
                       Выйти
                     </button>
                   </div>
                 )}
               </div>
             ) : (
               <Button 
                 onClick={() => window.dispatchEvent(new Event('showWelcomeModal'))}
                 className="bg-accent hover:bg-accent/90 text-white font-bold rounded-full px-6 shadow-[0_0_15px_rgba(14,165,233,0.3)]"
                 data-testid="button-login"
               >
                 Войти
               </Button>
             )}
          </div>
        </div>
      </header>

      {/* Sports Navigation Bar */}
      <div className="bg-white/[0.02] border-b border-white/5">
        {/* Desktop (lg+): Sports aligned with main content */}
        <div className="hidden lg:block">
          <div className="container mx-auto max-w-[1600px] px-4 py-2">
            <div className="flex gap-6">
              {/* Sidebar area spacer */}
              <div className="w-64 shrink-0" />
              {/* Sports - matches center block boundaries */}
              <div className="flex-1 min-w-0 flex items-center justify-between">
                {sports.map((sport) => (
                  <Link key={sport.name} href={sport.path}>
                    <button 
                      className={cn(
                        "flex items-center gap-1.5 whitespace-nowrap transition-all duration-200",
                        isActiveSport(sport.path) 
                          ? "text-primary font-semibold" 
                          : "text-gray-400 hover:text-white"
                      )}
                    >
                      <span>{sport.icon}</span>
                      <span className="text-[13px]">{sport.name}</span>
                    </button>
                  </Link>
                ))}
                <span className="text-gray-500 text-[13px] cursor-pointer hover:text-white transition-colors">...</span>
              </div>
              {/* Right sidebar placeholder */}
              <div className="w-72 shrink-0"></div>
            </div>
          </div>
        </div>

        {/* Tablet (md to lg): Centered sports */}
        <div className="hidden md:flex lg:hidden justify-center py-2">
          <div className="flex items-center gap-6">
            {sports.map((sport) => (
              <Link key={sport.name} href={sport.path}>
                <button 
                  className={cn(
                    "flex items-center gap-1.5 whitespace-nowrap transition-all duration-200",
                    isActiveSport(sport.path) 
                      ? "text-primary font-semibold" 
                      : "text-gray-400 hover:text-white"
                  )}
                >
                  <span>{sport.icon}</span>
                  <span className="text-[13px]">{sport.name}</span>
                </button>
              </Link>
            ))}
            <span className="text-gray-500 text-[13px] cursor-pointer hover:text-white transition-colors">...</span>
          </div>
        </div>

        {/* Mobile: Icons only */}
        <div className="flex md:hidden justify-center gap-4 py-3">
          {sports.map((sport) => (
            <Link key={sport.name} href={sport.path}>
              <button 
                className={cn(
                  "w-10 h-10 flex items-center justify-center rounded-full text-xl transition-all duration-200",
                  isActiveSport(sport.path) 
                    ? "bg-primary/20 border border-primary/40 shadow-[0_0_10px_rgba(14,165,233,0.2)]" 
                    : "bg-white/5 border border-white/10 hover:bg-white/10 hover:border-white/20 hover:scale-110"
                )}
                title={sport.name}
              >
                {sport.icon}
              </button>
            </Link>
          ))}
        </div>
      </div>

      {showAccountModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="relative bg-secondary rounded-2xl shadow-2xl border border-white/10 max-w-md w-full mx-4 overflow-hidden">
            <button
              onClick={() => setShowAccountModal(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="p-6">
              <h2 className="text-white font-bold text-xl text-center mb-1">
                Информация об аккаунте
              </h2>
              <div className="text-muted-foreground text-sm text-center mb-6 space-y-1">
                <p>{user?.email}</p>
                <p>Имя пользователя: {user?.username}</p>
                <p>Дата регистрации: {user?.createdAt ? new Date(user.createdAt).toLocaleDateString('ru-RU') : '-'}</p>
              </div>

              <h3 className="text-white font-semibold text-center mb-4">
                Маркетинговое согласие
              </h3>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-gray-300 text-sm pr-4">
                    Получать персонализированный контент и предложения от MyGol и наших партнёров.
                  </span>
                  <Switch
                    checked={settings.privacy.marketingConsent}
                    onCheckedChange={(checked) => updatePrivacySettings({ marketingConsent: checked })}
                    className="data-[state=checked]:bg-primary shrink-0"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-gray-300 text-sm">Email</span>
                  <Switch
                    checked={settings.notifications.email}
                    onCheckedChange={(checked) => updateNotificationSettings({ email: checked })}
                    className="data-[state=checked]:bg-primary"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-gray-300 text-sm">Push-уведомления</span>
                  <Switch
                    checked={settings.notifications.push}
                    onCheckedChange={(checked) => updateNotificationSettings({ push: checked })}
                    className="data-[state=checked]:bg-primary"
                  />
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-gray-300 text-sm">Сообщения в приложении</span>
                  <Switch
                    checked={settings.notifications.inApp}
                    onCheckedChange={(checked) => updateNotificationSettings({ inApp: checked })}
                    className="data-[state=checked]:bg-primary"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showPasswordModal && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-sm">
          <div className="relative bg-secondary rounded-2xl shadow-2xl border border-white/10 max-w-sm w-full mx-4 overflow-hidden">
            <button
              onClick={() => { setShowPasswordModal(false); setCurrentPassword(''); setNewPassword(''); setPasswordError(''); }}
              className="absolute top-4 right-4 text-gray-400 hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="p-6">
              <h2 className="text-white font-bold text-xl text-center mb-6">
                Изменить пароль
              </h2>

              {passwordError && (
                <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-400 text-sm text-center">
                  {passwordError}
                </div>
              )}

              <div className="space-y-4">
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Текущий пароль"
                  disabled={isChangingPassword}
                  className="w-full px-4 py-3 bg-background border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-primary disabled:opacity-50"
                />
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Новый пароль (минимум 8 символов)"
                  disabled={isChangingPassword}
                  className="w-full px-4 py-3 bg-background border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-primary disabled:opacity-50"
                />
              </div>

              <button
                onClick={handleChangePassword}
                disabled={isChangingPassword}
                className="w-full mt-6 bg-primary hover:bg-primary/90 text-white font-medium py-3 px-4 rounded-lg transition-colors uppercase tracking-wider text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isChangingPassword && <Loader2 className="w-4 h-4 animate-spin" />}
                Изменить пароль
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
