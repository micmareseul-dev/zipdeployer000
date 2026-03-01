// Shared types used across frontend and backend

// Re-export settings types
export * from './settings.js';
import type { UserSettings } from './settings.js';

export interface Match {
  id: string;
  homeTeam: string;
  awayTeam: string;
  homeScore?: number;
  awayScore?: number;
  league: string;
  leagueId: string;
  status: 'live' | 'finished' | 'scheduled';
  time?: string;
  date: string;
  country?: string;
  homeTeamLogo?: string;
  awayTeamLogo?: string;
  homeTeamId?: string;
  awayTeamId?: string;
  odds?: MatchOdds;
  liveData?: LiveMatchData;
  statistics?: MatchStatistics;
  sport: 'soccer' | 'tennis' | 'basketball' | 'icehockey';
  round?: string;
  homeCc?: string;
  awayCc?: string;
  rawScore?: string;
  homePlayersCc?: string[];
  awayPlayersCc?: string[];
  matchPhase?: '1H' | '2H' | 'HT' | 'ET1' | 'ET2' | 'BET' | 'PEN' | 'FT' | 'AET' | string;
  addedTime?: number;
  penaltyScore?: { home: number; away: number };
}

export interface MatchOdds {
  home: number;
  draw?: number;
  away: number;
  updatedAt?: string;
}

export interface LiveMatchData {
  currentMinute?: number;
  possession?: {
    home: number;
    away: number;
  };
  corners?: {
    home: number;
    away: number;
  };
  offsides?: {
    home: number;
    away: number;
  };
  fouls?: {
    home: number;
    away: number;
  };
  goalAttempts?: {
    home: number;
    away: number;
  };
  saves?: {
    home: number;
    away: number;
  };
  yellowCards?: {
    home: number;
    away: number;
  };
  redCards?: {
    home: number;
    away: number;
  };
}

export interface MatchStatistics {
  shotsOnTarget?: { home: number; away: number };
  shotsOffTarget?: { home: number; away: number };
  attacks?: { home: number; away: number };
  dangerousAttacks?: { home: number; away: number };
}

export interface League {
  id: string;
  name: string;
  country: string;
  logo?: string;
  flag?: string;
  priority?: number; // For caching strategy (higher = cache longer)
}

export interface Team {
  id: string;
  name: string;
  logo?: string;
  country?: string;
  leagueId?: string;
}

export interface TeamVenue {
  id?: string;
  name: string;
  city?: string;
  country?: string;
  capacity?: string;
}

export interface TeamManager {
  id?: string;
  name: string;
  country?: string;
}

export interface TeamDetails extends Team {
  squad?: SquadPlayer[];
  recentMatches?: Match[];
  venue?: TeamVenue;
  manager?: TeamManager;
  standings?: TeamStandingRow[];
  leagueName?: string;
  form?: TeamFormMatch[];
}

export interface TeamStandingRow {
  position: number;
  teamId: string;
  teamName: string;
  teamLogo?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  promotion?: { name: string; shortName: string };
}

export interface SquadPlayer {
  id: string;
  name: string;
  nameOriginal?: string;
  country?: string;
  birthdate?: string;
  position?: 'Goalkeeper' | 'Defender' | 'Midfielder' | 'Forward' | string;
  height?: number;
  weight?: number;
  foot?: 'Right' | 'Left' | 'Both' | string;
  shirtNumber?: string;
  marketValue?: string;
  memberSince?: string;
  stats?: PlayerSeasonStats;
}

export interface PlayerSeasonStats {
  appearances: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
}

export interface Player {
  id: string;
  name: string;
  teamId: string;
  position?: string;
  number?: number;
  country?: string;
}

export interface IndividualAthlete {
  id: string;
  name: string;
  country?: string;
  ranking?: number;
  sport: 'tennis' | 'other';
}

export interface TennisMatch extends Match {
  sets?: TennisSet[];
  surface?: 'hard' | 'clay' | 'grass' | 'carpet';
  gamePoints?: string;
  serving?: 'home' | 'away';
}

export interface TennisSet {
  homeGames: number | null;
  awayGames: number | null;
  homeTiebreak?: number;
  awayTiebreak?: number;
}

export interface BasketballMatch extends Match {
  quarters?: {
    q1?: { home: number; away: number };
    q2?: { home: number; away: number };
    q3?: { home: number; away: number };
    q4?: { home: number; away: number };
    ot?: { home: number; away: number };
  };
}

export interface HockeyMatch extends Match {
  periods?: {
    p1?: { home: number; away: number };
    p2?: { home: number; away: number };
    p3?: { home: number; away: number };
    ot?: { home: number; away: number };
  };
}

export interface LeagueTable {
  leagueId: string;
  season: string;
  standings: TeamStanding[];
  updatedAt: string;
}

export interface TeamStanding {
  position: number;
  teamId: string;
  teamName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form?: string[]; // ['W', 'L', 'D', 'W', 'W']
}

// API Response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  timestamp: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

// User and Authentication types
export interface User {
  id: string;
  email: string;
  username: string;
  createdAt: string;
  favorites?: UserFavorites;
  settings?: UserSettings;
}

export interface UserFavorites {
  teams: string[];
  leagues: string[];
  matches: string[];
  players: string[];
}

// UserPreferences is now UserSettings from './settings.js'
// Keeping this for backwards compatibility during migration
/** @deprecated Use UserSettings from './settings.js' instead */
export interface LegacyUserPreferences {
  language: 'en' | 'ru';
  timezone: string;
  showOdds: boolean;
  notifications: LegacyNotificationSettings;
}

/** @deprecated Use NotificationSettings from './settings.js' instead */
export interface LegacyNotificationSettings {
  matchStart: boolean;
  goals: boolean;
  finalScore: boolean;
}

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface AuthResponse {
  user: User;
  token?: string;
}

// Search types
export interface SearchQuery {
  query: string;
  type?: 'all' | 'teams' | 'leagues' | 'players';
  limit?: number;
}

export interface SearchResults {
  teams: Team[];
  leagues: League[];
  players: Player[];
  athletes: IndividualAthlete[];
  matches: {
    live: Match[];
    scheduled: Match[];
    finished: Match[];
  };
}

// Cache types
export interface CacheConfig {
  ttl: number; // Time to live in seconds
  priority: 'high' | 'medium' | 'low';
}

export interface CacheEntry<T> {
  data: T;
  expiresAt: number;
  priority: 'high' | 'medium' | 'low';
}

export interface CacheStats {
  hits: number;
  misses: number;
  size: number;
  memoryUsage?: number;
}

// Match Details types (from eventdata API endpoint)
export interface MatchDetails extends Match {
  events?: MatchEvent[];
  scores?: MatchScores;
  halfTimeScore?: {
    home: number;
    away: number;
  };
  fullTimeScore?: {
    home: number;
    away: number;
  };
  stats?: DetailedMatchStats;
  extraTimeScore?: { home: number; away: number };
  extra?: MatchExtra;
  hasLineup?: boolean;
  lineupSource?: 'lineup' | 'squad'; // 'lineup' = actual match lineup, 'squad' = team roster fallback
  bet365Id?: string;
  // Extended data from h2h and tabledata endpoints
  venue?: MatchVenue;
  referee?: MatchReferee;
  homeManager?: MatchManager;
  awayManager?: MatchManager;
  homeForm?: TeamFormMatch[];
  awayForm?: TeamFormMatch[];
  h2h?: TeamFormMatch[];
  leagueTable?: LeagueTableRow[];
  lineup?: MatchLineup;
  apiHomeTeam?: string;
  apiAwayTeam?: string;
}

export interface MatchExtra {
  length?: number;
  numberOfPeriods?: string;
  periodLength?: string;
  round?: string;
}

export interface MatchVenue {
  id?: string;
  name: string;
  city?: string;
  country?: string;
  capacity?: string;
  googleCoords?: string;
}

export interface MatchReferee {
  id?: string;
  name: string;
  country?: string;
}

export interface MatchManager {
  id?: string;
  name: string;
  country?: string;
}

export interface TeamFormMatch {
  id: string;
  date: string;
  homeTeam: string;
  awayTeam: string;
  homeTeamId?: string;
  awayTeamId?: string;
  homeScore: number;
  awayScore: number;
  isHome: boolean;
  result: 'W' | 'D' | 'L';
  league?: string;
  sport?: string;
}

export interface LeagueTableRow {
  position: number;
  teamId: string;
  teamName: string;
  teamLogo?: string;
  teamLogoUrl?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form?: ('W' | 'D' | 'L')[];
  promotion?: {
    name: string;
    shortName: string;
  };
}

export interface MatchLineup {
  home: {
    starting: LineupPlayer[];
    substitutes: LineupPlayer[];
  };
  away: {
    starting: LineupPlayer[];
    substitutes: LineupPlayer[];
  };
}

export interface LineupPlayer {
  id: string;
  name: string;
  nameAliases?: string[];
  position?: string;
  shirtNumber?: string;
  country?: string;
  birthdate?: string;
  height?: number;
  weight?: number;
  foot?: string;
  marketValue?: string;
  memberSince?: string;
  stats?: PlayerSeasonStats;
}

export interface MatchEvent {
  id: string;
  text: string;
  minute?: string;
  team?: 'home' | 'away';
  scorer?: string;
  scorerOriginal?: string;
  scorerPlayerId?: string;
  assist?: string;
  assistOriginal?: string;
  assistPlayerId?: string;
  eventType?: string;
}

export interface MatchScores {
  [period: string]: {
    home: string;
    away: string;
  };
}

export interface DetailedMatchStats {
  attacks?: [string, string];
  corners?: [string, string];
  corner_f?: [string, string];
  corner_h?: [string, string];
  dangerousAttacks?: [string, string];
  goals?: [string, string];
  fouls?: [string, string];
  goalAttempts?: [string, string];
  saves?: [string, string];
  offsides?: [string, string];
  offTarget?: [string, string];
  onTarget?: [string, string];
  penalties?: [string, string];
  redCards?: [string, string];
  substitutions?: [string, string];
  yellowCards?: [string, string];
}

// League Details types (from tabledata and leagueinfodata API endpoints)
export interface GroupStandings {
  groupName: string;
  rows: LeagueTableRow[];
}

export interface LeagueDetails {
  id: string;
  name: string;
  country?: string;
  countryCode?: string;
  season?: LeagueSeason;
  standings: LeagueTableRow[];
  groupStandings?: GroupStandings[];
  topScorers?: LeagueTopPlayer[];
  topAssists?: LeagueTopPlayer[];
  topCards?: LeagueTopPlayer[];
  matches?: Match[];
}

export interface LeagueSeason {
  name: string;
  startTime?: string;
  endTime?: string;
  currentRound?: number;
  maxRounds?: number;
  hasTopGoals?: boolean;
  hasLeagueTable?: boolean;
  hasLineups?: boolean;
}

export interface LeagueTopPlayer {
  rank: number;
  playerId: string;
  playerName: string;
  playerCountry?: string;
  teamId: string;
  teamName: string;
  teamLogo?: string;
  value: number; // goals, assists, or cards count
  matches?: number;
  minutesPlayed?: number;
  penalties?: number; // for scorers
}
