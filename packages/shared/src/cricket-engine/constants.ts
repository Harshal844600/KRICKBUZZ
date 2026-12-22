export const PREDICTION_BUCKETS = ['0-5', '6-10', '11+'] as const;
export type PredictionBucket = (typeof PREDICTION_BUCKETS)[number];

export const PREDICTION_POINTS = {
  EXACT: 10,
  ADJACENT: 3,
  MISS: 0,
} as const;

export const EXTRA_TYPES = ['wide', 'noball', 'bye', 'legbye'] as const;
export type ExtraType = (typeof EXTRA_TYPES)[number];

export const WICKET_TYPES = [
  'bowled',
  'caught',
  'lbw',
  'run_out',
  'stumped',
  'hit_wicket',
] as const;
export type WicketType = (typeof WICKET_TYPES)[number];

/** Wicket types credited to the bowler's tally (run_out is team/fielding only). */
export const BOWLER_CREDITED_WICKETS: ReadonlySet<WicketType> = new Set<WicketType>([
  'bowled',
  'caught',
  'lbw',
  'stumped',
  'hit_wicket',
]);

export const LEGAL_BALLS_PER_OVER = 6;
export const MAX_WICKETS_PER_INNINGS = 10;
export const DEFAULT_DEMO_MAX_OVERS = 6;

export const CHAT_MAX_LENGTH = 400;
export const CHAT_RATE_LIMIT_MAX_MESSAGES = 5;
export const CHAT_RATE_LIMIT_WINDOW_MS = 10_000;

export const DEMO_MATCH_ID = 'demo';
