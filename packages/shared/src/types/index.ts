import type { ExtraType, PredictionBucket, WicketType } from '../cricket-engine/constants.js';

export type UserRole = 'fan' | 'admin';
export type MatchStatus = 'upcoming' | 'live' | 'completed';
export type InningsStatus = 'scheduled' | 'live' | 'completed';
export type PredictionStatus = 'pending' | 'scored' | 'void';
export type ModerationStatus = 'approved' | 'rejected' | 'flagged';
export type CommentaryStatus = 'pending' | 'generated' | 'unavailable';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl?: string | null;
}

export interface AuthResponse {
  token: string;
  refreshToken?: string;
  user: AuthUser;
}

export interface TeamInfo {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  logoUrl?: string | null;
}

export interface PlayerInfo {
  id: string;
  teamId: string;
  name: string;
  role: 'batter' | 'bowler' | 'allrounder' | 'keeper';
  battingOrder: number;
  isBowler: boolean;
  avatarUrl?: string | null;
}

/**
 * Canonical persisted ball record (snake_case DB mapped to camelCase).
 */
export interface BallRecord {
  id: string;
  matchId: string;
  inningsId: string;
  cycle: number;
  inningsNumber: number; // 1 or 2
  seq: number; // Strictly monotonically increasing per match_id across cycles
  overNumber: number; // 1-indexed over (1..maxOvers)
  ballNumber: number; // 1-indexed ball count within over (includes legal/illegal delivery ordinal)
  batterId: string;
  nonStrikerId: string;
  bowlerId: string;
  batterRuns: number;
  extras: number;
  extraType: ExtraType | null;
  totalRuns: number;
  wicket: boolean;
  wicketType: WicketType | null;
  dismissedPlayerId: string | null;
  legalDelivery: boolean;
  timestamp: string;
}

/**
 * Mandatory WebSocket / REST ball event payload.
 * Preserves every required field from API contract Section 9.1.
 */
export interface BallEvent {
  type: 'ball';
  seq: number;
  matchId: string;
  cycle: number;
  innings: number;
  over: number;
  ball: number;
  batterRuns: number;
  totalRuns: number;
  wicket: boolean;
  extras: number;
  legal: boolean;
  timestamp: string;
  // Extended rich metadata
  id?: string;
  extraType?: ExtraType | null;
  wicketType?: WicketType | null;
  batterId?: string;
  batterName?: string;
  nonStrikerId?: string;
  nonStrikerName?: string;
  bowlerId?: string;
  bowlerName?: string;
  dismissedPlayerId?: string | null;
  dismissedPlayerName?: string | null;
  score?: {
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
  };
  replayed?: boolean;
}

export interface CommentaryUpdateEvent {
  type: 'commentary';
  matchId: string;
  ballId: string;
  seq: number;
  cycle: number;
  commentary: string;
  status: CommentaryStatus;
  provider?: string | null;
  timestamp: string;
}

export interface ChatBroadcastEvent {
  type: 'chat';
  matchId: string;
  id: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  avatarUrl?: string | null;
  text: string;
  createdAt: string;
}

export interface ScoreboardUpdateEvent {
  type: 'scoreboard';
  matchId: string;
  cycle: number;
  scoreboard: MatchScoreboard;
  timestamp: string;
}

export interface LeaderboardUpdateEvent {
  type: 'leaderboard';
  matchId: string;
  over: number;
  innings: number;
  entries: LeaderboardEntry[];
  timestamp: string;
}

export interface SummaryReadyEvent {
  type: 'innings_summary';
  matchId: string;
  cycle: number;
  innings: number;
  summary: InningsSummaryData;
  timestamp: string;
}

export interface SystemNoticeEvent {
  type: 'system';
  matchId: string;
  event:
    | 'connected'
    | 'replay_complete'
    | 'cycle_started'
    | 'innings_started'
    | 'innings_completed'
    | 'match_completed'
    | 'pong'
    | 'error';
  message: string;
  lastSeq?: number;
  cycle?: number;
  timestamp: string;
}

export type ServerWsEvent =
  | BallEvent
  | CommentaryUpdateEvent
  | ChatBroadcastEvent
  | ScoreboardUpdateEvent
  | LeaderboardUpdateEvent
  | SummaryReadyEvent
  | SystemNoticeEvent;

export interface BatterStat {
  playerId: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissalText: string;
  onStrike: boolean;
  battingPosition: number;
}

export interface BowlerStat {
  playerId: string;
  name: string;
  legalBalls: number;
  overs: string;
  maidens: number;
  runs: number;
  wickets: number;
  wides: number;
  noBalls: number;
  dots: number;
  economy: number;
  isCurrent: boolean;
}

export interface FallOfWicket {
  wicketNumber: number;
  score: number;
  overs: string;
  playerId: string;
  playerName: string;
  dismissalText: string;
  bowlerName: string;
  seq: number;
}

export interface Partnership {
  batter1Id: string;
  batter1Name: string;
  batter2Id: string;
  batter2Name: string;
  runs: number;
  balls: number;
  isCurrent: boolean;
}

export interface OverBreakdown {
  overNumber: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  cumulativeRuns: number;
  cumulativeWickets: number;
  isComplete: boolean;
  balls: string[]; // short display tokens e.g. '0', '4', 'W', 'Wd', '6'
  bowlerName: string;
}

export interface ExtrasBreakdown {
  total: number;
  wides: number;
  noBalls: number;
  byes: number;
  legByes: number;
}

export interface InningsScoreboard {
  inningsNumber: number;
  battingTeamId: string;
  battingTeamName: string;
  battingTeamShort: string;
  bowlingTeamId: string;
  bowlingTeamName: string;
  bowlingTeamShort: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  totalDeliveries: number;
  overs: string;
  maxOvers: number;
  runRate: number;
  targetRuns: number | null;
  runsNeeded: number | null;
  ballsRemaining: number;
  requiredRunRate: number | null;
  extras: ExtrasBreakdown;
  batters: BatterStat[];
  bowlers: BowlerStat[];
  currentStrikerId: string | null;
  currentNonStrikerId: string | null;
  currentBowlerId: string | null;
  fallOfWickets: FallOfWicket[];
  partnerships: Partnership[];
  oversBreakdown: OverBreakdown[];
  isComplete: boolean;
  activeOverNumber: number; // 1-indexed over currently underway or next to bowl
  nextPredictableOver: number; // 1-indexed over that has NOT started yet
  status: InningsStatus;
}

export interface MatchScoreboard {
  matchId: string;
  matchName: string;
  status: MatchStatus;
  cycle: number;
  maxOvers: number;
  teamA: TeamInfo;
  teamB: TeamInfo;
  currentInningsNumber: number;
  innings: InningsScoreboard[];
  resultText: string | null;
  lastSeq: number;
  updatedAt: string;
  recentBalls: BallEvent[];
}

export interface MatchListItem {
  id: string;
  name: string;
  venue: string;
  format: string;
  status: MatchStatus;
  currentCycle: number;
  maxOvers: number;
  teamA: TeamInfo;
  teamB: TeamInfo;
  lastSeq: number;
  summaryScore?: string | null;
  resultText?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
  isDemo: boolean;
  externalUrl?: string | null;
  sourceLabel?: string | null;
  updatedAtLabel?: string | null;
}

export interface PredictionRecord {
  id: string;
  userId: string;
  matchId: string;
  inningsId: string;
  cycle: number;
  inningsNumber: number;
  overNumber: number;
  bucket: PredictionBucket;
  actualRuns?: number | null;
  actualBucket?: PredictionBucket | null;
  points: number;
  status: PredictionStatus;
  createdAt: string;
  scoredAt?: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  avatarUrl?: string | null;
  totalPoints: number;
  correctPredictions: number;
  adjacentPredictions: number;
  totalPredictions: number;
  accuracyPercent: number;
}

export interface ChatMessageItem {
  id: string;
  matchId: string;
  userId: string;
  userName: string;
  userRole: UserRole;
  avatarUrl?: string | null;
  text: string;
  moderationStatus: ModerationStatus;
  createdAt: string;
}

export interface CommentaryItem {
  id: string;
  ballId: string;
  matchId: string;
  seq: number;
  cycle: number;
  commentary: string;
  generationStatus: CommentaryStatus;
  provider?: string | null;
  createdAt: string;
}

export interface InningsSummaryData {
  id?: string;
  matchId: string;
  cycle: number;
  inningsNumber: number;
  battingTeamName: string;
  scoreText: string;
  highlights: string[];
  topBatter: { name: string; runs: number; balls: number } | null;
  bestBowler: { name: string; wickets: number; runs: number; overs: string } | null;
  keyOver: { overNumber: number; runs: number; wickets: number } | null;
  summary: string;
  provider?: string | null;
  createdAt: string;
}

export interface AskMatchResponse {
  answer: string;
  intent: string;
  grounded: boolean;
  insufficientData: boolean;
  factsUsed: Record<string, string | number | boolean | null>;
  provider: string;
}

export interface AdminTelemetry {
  simulator: {
    matchId: string;
    running: boolean;
    ownerId: string | null;
    intervalMs: number;
    cycle: number;
    lastSeq: number;
    lastTickAt: string | null;
    leaseMode: 'redis' | 'postgres';
  };
  realtime: {
    connectedClients: number;
    clientsByMatch: Record<string, number>;
    busMode: 'redis' | 'local-dev';
    redisConnected: boolean;
  };
  database: {
    mode: 'postgres' | 'pglite-dev';
    healthy: boolean;
    totalFans: number;
    totalBalls: number;
    totalPredictions: number;
    pendingPredictions: number;
  };
  moderation: {
    approvedChat: number;
    rejectedChat: number;
  };
  ai: {
    configuredProvider: string;
    commentaryGenerated: number;
    commentaryPending: number;
    commentaryUnavailable: number;
  };
  recentErrors: Array<{
    timestamp: string;
    scope: string;
    message: string;
  }>;
  uptimeSeconds: number;
}
