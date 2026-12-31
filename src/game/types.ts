export type TeamId =
  | 'MI'
  | 'CSK'
  | 'RCB'
  | 'KKR'
  | 'SRH'
  | 'RR'
  | 'PBKS'
  | 'DC'
  | 'LSG'
  | 'GT';

export type PlayerCategory =
  | 'Batsmen'
  | 'Bowlers'
  | 'Wicket keepers'
  | 'All-rounders';

export type PlayerRole = 'Batter' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';

export type BowlingStyle = 'Pace' | 'Spin' | 'Medium' | 'None';

export type AppScreen =
  | 'intro'
  | 'modeSelect'
  | 'lobby'
  | 'character'
  | 'teamRetention'
  | 'auction'
  | 'league'
  | 'match'
  | 'ceremony'
  | 'summary';

export type LotStage =
  | 'idle'
  | 'bidding'
  | 'goingOnce'
  | 'goingTwice'
  | 'sold'
  | 'unsold';

export type CameraPreset = 'hall' | 'stage' | 'myTable' | 'overhead';

export interface PlayableCharacter {
  id: string;
  name: string;
  gender: 'female' | 'male';
  title: string;
  skinTone: string;
  hairColor: string;
  hairStyle: 'bun' | 'waves' | 'bob' | 'ponytail' | 'slick' | 'short' | 'beard' | 'quiff' | 'classic';
  suitColor: string;
  accentColor: string;
  shirtColor: string;
  glasses?: boolean;
}

export interface Team {
  id: TeamId;
  name: string;
  shortName: string;
  city: string;
  stadium: string;
  managerName: string;
  titles: number;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  darkBg: string;
  lightBg: string;
  motto: string;
  tableIndex: number;
  strengthBias: Record<PlayerRole, number>;
  aggression: number;
}

export interface CricketPlayer {
  id: string;
  name: string;
  role: PlayerRole;
  category: PlayerCategory;
  bowlingStyle: BowlingStyle;
  set: string;
  setNumber: number; // 1..33 for auction players, 0 for retained pool
  country: string;
  isOverseas: boolean;
  isUncapped: boolean;
  age: number;
  basePriceLakhs: number; // Integer lakhs (e.g., 200 = ₹2.00 Cr)
  retentionPriceLakhs?: number; // Used for pre-auction retention stars
  rating: number; // 68..96
  matches: number;
  primaryStatLabel: string;
  primaryStatValue: string;
  secondaryStatLabel: string;
  secondaryStatValue: string;
  previousTeamId?: TeamId;
}

export interface AuctionSetMeta {
  setNumber: number;
  name: string;
  category: PlayerCategory;
  count: number;
}

export interface BoughtPlayer {
  player: CricketPlayer;
  priceLakhs: number;
  retained?: boolean;
}

export interface TeamState {
  teamId: TeamId;
  purseLakhs: number;
  rtmRemaining: number;
  squad: BoughtPlayer[];
}

export interface BidEntry {
  teamId: TeamId;
  amountLakhs: number;
  timestamp: number;
}

export interface SoldRecord {
  player: CricketPlayer;
  winnerTeamId: TeamId | null; // null = unsold
  finalPriceLakhs: number;
}

export interface AuctionLotState {
  playerIndex: number;
  player: CricketPlayer;
  currentBidLakhs: number;
  leadingTeamId: TeamId | null;
  stage: LotStage;
  timerSeconds: number;
  timerMaxSeconds: number;
  bidHistory: BidEntry[];
  lastBidderFlashTime: number;
  playerPassed: boolean;
}

export interface SledgeLine {
  id: string;
  text: string;
  hindiSpeech: string;
}

export interface SledgeEvent {
  id: number;
  fromTeamId: TeamId;
  toTeamId: TeamId;
  text: string;
  isReply: boolean;
}

export interface InningsSummary {
  battingTeamId: TeamId;
  runs: number;
  wickets: number;
  overs: number; // 0..20 (integer or decimal)
  balls: number; // 0..120
  fours: number;
  sixes: number;
}

export interface LeagueFixture {
  id: string;
  round: number; // 1..14
  homeTeamId: TeamId;
  awayTeamId: TeamId;
  played: boolean;
  firstInnings?: InningsSummary;
  secondInnings?: InningsSummary;
  winnerTeamId?: TeamId;
  marginText?: string;
}

export interface LeagueStanding {
  teamId: TeamId;
  played: number;
  won: number;
  lost: number;
  points: number;
  runsFor: number;
  oversFor: number;
  runsAgainst: number;
  oversAgainst: number;
  nrr: number;
  qualified: boolean;
}

export type KnockoutRoundKey = 'qualifier1' | 'eliminator' | 'qualifier2' | 'final';

export type TournamentStage = 'league' | 'playoffs1' | 'qualifier2' | 'final' | 'complete';

export type PlayerTournamentStatus =
  | 'In League'
  | 'Qualified (Top 4)'
  | 'In Qualifier 1'
  | 'In Eliminator'
  | 'In Qualifier 2'
  | 'In Final'
  | 'PTL Champion'
  | 'Runner-Up'
  | 'Eliminated in Q2'
  | 'Eliminated in Eliminator'
  | 'Eliminated';

export interface KnockoutMatch {
  id: string;
  stage: KnockoutRoundKey;
  label: string; // 'Qualifier 1', 'Eliminator', 'Qualifier 2', 'PTL Final'
  homeTeamId: TeamId | null;
  awayTeamId: TeamId | null;
  homeSeed?: number;
  awaySeed?: number;
  played: boolean;
  firstInnings?: InningsSummary;
  secondInnings?: InningsSummary;
  winnerTeamId?: TeamId;
  loserTeamId?: TeamId;
  marginText?: string;
}

export interface KnockoutBracket {
  stage: TournamentStage;
  qualifiedTeamIds: TeamId[]; // Top 4 from Points Table (#1, #2, #3, #4)
  qualifier1: KnockoutMatch;
  eliminator: KnockoutMatch;
  qualifier2: KnockoutMatch | null;
  finalMatch: KnockoutMatch | null;
  championTeamId: TeamId | null;
  runnerUpTeamId: TeamId | null;
}

export type MatchEventKind = 'dot' | 'run' | '4' | '6' | 'W';

export interface MatchOverBeat {
  innings: 1 | 2;
  overNumber: number; // 1..20
  battingTeamId: TeamId;
  runsThisOver: number;
  wicketsThisOver: number;
  foursThisOver: number;
  sixesThisOver: number;
  totalRuns: number;
  totalWickets: number;
  headlineEvent: MatchEventKind;
  commentary: string;
  isFinalOverOfMatch?: boolean;
}

export interface LiveMatchPlan {
  fixtureId: string;
  round: number;
  firstBattingTeamId: TeamId;
  secondBattingTeamId: TeamId;
  target: number;
  beats: MatchOverBeat[];
  firstInnings: InningsSummary;
  secondInnings: InningsSummary;
  winnerTeamId: TeamId;
  marginText: string;
}

export interface SavedAuctionState {
  version: number;
  characterId: string;
  playerTeamId: TeamId;
  currentPlayerIndex: number;
  teams: Record<TeamId, TeamState>;
  soldRecords: SoldRecord[];
  playerOrderIds: string[];
  completed: boolean;
  savedAt: number;
}

export interface SceneBroadcastPayload {
  playerName: string;
  role: string;
  category: string;
  country: string;
  setName: string;
  setNumber: number;
  totalSets: number;
  rating: number;
  basePriceText: string;
  currentBidText: string;
  leadingTeamName: string;
  leadingTeamAbbr: string;
  leadingTeamColor: string;
  stage: LotStage;
  timerRatio: number;
  statLine: string;
  recentSold: Array<{
    name: string;
    teamAbbr: string;
    teamColor: string;
    priceText: string;
    sold: boolean;
  }>;
  purses: Array<{
    teamId: TeamId;
    abbr: string;
    color: string;
    purseText: string;
    squadCount: number;
  }>;
  activeBidTeamId: TeamId | null;
  winnerTeamId: TeamId | null;
  playerTeamId: TeamId;
}
