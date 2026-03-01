// Type definitions for the application
// Mock data has been removed - these types remain for structure

export interface MatchTeam {
  id?: string;
  name: string;
  score?: number;
  logo?: string;
  sets?: number[];
  cc?: string;
}

export interface TennisSet {
  homeGames: number | null;
  awayGames: number | null;
  homeTiebreak?: number;
  awayTiebreak?: number;
}

export interface Match {
  id: string;
  homeTeam: MatchTeam;
  awayTeam: MatchTeam;
  homeScore?: number;
  awayScore?: number;
  league: string;
  leagueId?: string;
  status: 'live' | 'finished' | 'scheduled' | 'LIVE' | 'FINISHED' | 'SCHEDULED';
  time?: string;
  date?: string;
  country?: string;
  homeTeamLogo?: string;
  awayTeamLogo?: string;
  odds?: {
    home?: number;
    draw?: number;
    away?: number;
    p1?: number;
    x?: number;
    p2?: number;
  };
  minute?: number;
  isLive?: boolean;
  sport?: 'soccer' | 'tennis' | 'basketball' | 'icehockey';
  /** Pre-computed YYYY-MM-DD in user timezone for fast date filtering */
  dateKey?: string;
  liveData?: {
    currentMinute?: number;
    possession?: { home: number; away: number };
    corners?: { home: number; away: number };
    yellowCards?: { home: number; away: number };
    redCards?: { home: number; away: number };
  };
  // Extended match details
  events?: MatchEvent[];
  stats?: DetailedMatchStats;
  halfTimeScore?: {
    home: number;
    away: number;
  };
  fullTimeScore?: {
    home: number;
    away: number;
  };
  statistics?: MatchStatistics;
  homeTeamId?: string;
  awayTeamId?: string;
  homeCc?: string;
  awayCc?: string;
  rawScore?: string;
  sets?: TennisSet[];
  gamePoints?: string;
  serving?: 'home' | 'away';
  homePlayersCc?: string[];
  awayPlayersCc?: string[];
  matchPhase?: '1H' | '2H' | 'HT' | 'ET1' | 'ET2' | 'BET' | 'PEN' | 'FT' | 'AET' | string;
  addedTime?: number;
  penaltyScore?: { home: number; away: number };
  round?: string;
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
}

export interface Team {
  id: string;
  name: string;
  logo?: string;
  country?: string;
}

export interface Player {
  id: string;
  name: string;
  team: string;
  position?: string;
  number?: number;
}

export interface IndividualAthlete {
  id: string;
  name: string;
  country?: string;
  ranking?: number;
}

export interface TennisLeague {
  id: string;
  name: string;
  country?: string;
}

export interface LeagueTable {
  position: number;
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
}

// Extended Match Details types (from API)
export interface MatchDetails extends Match {
  venue?: MatchVenue;
  referee?: MatchReferee;
  homeManager?: MatchManager;
  awayManager?: MatchManager;
  homeForm?: TeamFormMatch[];
  awayForm?: TeamFormMatch[];
  h2h?: TeamFormMatch[];
  leagueTable?: LeagueTableRow[];
  lineup?: MatchLineup;
  scores?: { [period: string]: { home: string; away: string } };
  extraTimeScore?: { home: number; away: number };
  extra?: {
    length?: number;
    numberOfPeriods?: string;
    periodLength?: string;
    round?: string;
  };
  hasLineup?: boolean;
  lineupSource?: 'lineup' | 'squad';
  apiHomeTeam?: string;
  apiAwayTeam?: string;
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

export interface PlayerSeasonStats {
  appearances: number;
  minutesPlayed: number;
  goals: number;
  assists: number;
  yellowCards: number;
  redCards: number;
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

// League Details types (from tabledata and leagueinfodata API endpoints)
export interface LeagueDetails {
  id: string;
  name: string;
  country?: string;
  countryCode?: string;
  season?: LeagueSeason;
  standings: LeagueTableRow[];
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
  value: number;
  matches?: number;
  minutesPlayed?: number;
  penalties?: number;
}

// Empty data arrays - replace with API calls
export const LEAGUES: League[] = [];
export const MATCHES: Match[] = [];
export const TEAMS: Team[] = [];
export const PLAYERS: Player[] = [];
export const INDIVIDUAL_ATHLETES: IndividualAthlete[] = [];
export const TENNIS_LEAGUES: TennisLeague[] = [];
export const SPARTAK_MATCHES: Match[] = [];
export const LEAGUE_TABLE_RPL: LeagueTable[] = [];
export const LEAGUES_DATA: League[] = [];
