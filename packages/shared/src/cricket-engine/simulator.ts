import {
  LEGAL_BALLS_PER_OVER,
  MAX_WICKETS_PER_INNINGS,
  type ExtraType,
  type WicketType,
} from './constants.js';
import type { BallRecord, InningsScoreboard, PlayerInfo } from '../types/index.js';

export interface GeneratedDelivery {
  overNumber: number;
  ballNumber: number;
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
}

export interface SimulatorContext {
  inningsState: InningsScoreboard;
  previousBallsInInnings: BallRecord[];
  battingSquad: PlayerInfo[];
  bowlingSquad: PlayerInfo[];
  rng?: () => number;
}

function pickWeighted<T>(items: Array<{ value: T; weight: number }>, r: number): T {
  const total = items.reduce((acc, item) => acc + item.weight, 0);
  let cursor = r * total;
  for (const item of items) {
    cursor -= item.weight;
    if (cursor <= 0) return item.value;
  }
  return items[items.length - 1]!.value;
}

function chooseBowler(
  bowlingSquad: PlayerInfo[],
  previousBalls: BallRecord[],
  overNumber: number,
  rng: () => number,
): string {
  const currentOverBall = previousBalls.find((b) => b.overNumber === overNumber);
  if (currentOverBall) {
    return currentOverBall.bowlerId;
  }

  const prevOverBall = previousBalls.find((b) => b.overNumber === overNumber - 1);
  const previousBowlerId = prevOverBall?.bowlerId ?? null;

  const designatedBowlers = bowlingSquad.filter((p) => p.isBowler);
  const pool = designatedBowlers.length >= 2 ? designatedBowlers : bowlingSquad;
  const eligible = pool.filter((p) => p.id !== previousBowlerId);
  const candidates = eligible.length > 0 ? eligible : pool;

  const idx = Math.floor(rng() * candidates.length);
  return candidates[Math.min(idx, candidates.length - 1)]!.id;
}

/**
 * Generates the next legal or illegal cricket delivery consistent with MCC/ICC rules.
 * Guarantees valid striker, non-striker, bowler, over/ball coordinates, and dismissal legality.
 */
export function generateNextDelivery(ctx: SimulatorContext): GeneratedDelivery {
  const rng = ctx.rng ?? Math.random;
  const { inningsState, previousBallsInInnings, battingSquad, bowlingSquad } = ctx;

  if (inningsState.isComplete || inningsState.wickets >= MAX_WICKETS_PER_INNINGS) {
    throw new Error('Cannot generate delivery for a completed innings');
  }

  const orderedBatters = [...battingSquad].sort((a, b) => a.battingOrder - b.battingOrder);
  const strikerId = inningsState.currentStrikerId ?? orderedBatters[0]!.id;
  const nonStrikerId =
    inningsState.currentNonStrikerId ??
    orderedBatters.find((p) => p.id !== strikerId)?.id ??
    orderedBatters[1]!.id;

  // Determine overNumber and ballNumber
  const lastOver = inningsState.oversBreakdown[inningsState.oversBreakdown.length - 1];
  const overNumber = lastOver
    ? lastOver.isComplete
      ? lastOver.overNumber + 1
      : lastOver.overNumber
    : 1;

  const deliveriesInCurrentOver = previousBallsInInnings.filter(
    (b) => b.overNumber === overNumber,
  ).length;
  const ballNumber = deliveriesInCurrentOver + 1;

  const bowlerId = chooseBowler(bowlingSquad, previousBallsInInnings, overNumber, rng);

  // Slightly increase aggression in death overs or high-chase situations
  const oversRatio = Math.min(1, overNumber / Math.max(1, inningsState.maxOvers));
  const isDeath = oversRatio >= 0.7;

  const outcome = pickWeighted<
    'dot' | 'one' | 'two' | 'three' | 'four' | 'six' | 'wicket' | 'wide' | 'noball' | 'bye' | 'legbye'
  >(
    [
      { value: 'dot', weight: isDeath ? 18 : 26 },
      { value: 'one', weight: 30 },
      { value: 'two', weight: 10 },
      { value: 'three', weight: 2 },
      { value: 'four', weight: isDeath ? 16 : 12 },
      { value: 'six', weight: isDeath ? 11 : 6 },
      { value: 'wicket', weight: isDeath ? 6 : 4.5 },
      { value: 'wide', weight: 4 },
      { value: 'noball', weight: 2 },
      { value: 'bye', weight: 1.5 },
      { value: 'legbye', weight: 2 },
    ],
    rng(),
  );

  let batterRuns = 0;
  let extras = 0;
  let extraType: ExtraType | null = null;
  let wicket = false;
  let wicketType: WicketType | null = null;
  let dismissedPlayerId: string | null = null;
  let legalDelivery = true;

  switch (outcome) {
    case 'dot':
      batterRuns = 0;
      break;
    case 'one':
      batterRuns = 1;
      break;
    case 'two':
      batterRuns = 2;
      break;
    case 'three':
      batterRuns = 3;
      break;
    case 'four':
      batterRuns = 4;
      break;
    case 'six':
      batterRuns = 6;
      break;
    case 'wide':
      legalDelivery = false;
      extraType = 'wide';
      extras = rng() < 0.85 ? 1 : 2;
      // Rare stumping or run out off a wide is valid in cricket
      if (rng() < 0.03) {
        wicket = true;
        wicketType = rng() < 0.6 ? 'stumped' : 'run_out';
        dismissedPlayerId = wicketType === 'run_out' && rng() < 0.4 ? nonStrikerId : strikerId;
      }
      break;
    case 'noball':
      legalDelivery = false;
      extraType = 'noball';
      extras = 1;
      batterRuns = pickWeighted(
        [
          { value: 0, weight: 30 },
          { value: 1, weight: 30 },
          { value: 2, weight: 10 },
          { value: 4, weight: 18 },
          { value: 6, weight: 12 },
        ],
        rng(),
      );
      // Only run_out is valid off a noball (no bowled/caught/lbw/stumped)
      if (rng() < 0.04) {
        wicket = true;
        wicketType = 'run_out';
        dismissedPlayerId = rng() < 0.5 ? strikerId : nonStrikerId;
      }
      break;
    case 'bye':
      extraType = 'bye';
      extras = rng() < 0.78 ? 1 : 4;
      break;
    case 'legbye':
      extraType = 'legbye';
      extras = rng() < 0.82 ? 1 : 2;
      break;
    case 'wicket':
      wicket = true;
      wicketType = pickWeighted<WicketType>(
        [
          { value: 'caught', weight: 46 },
          { value: 'bowled', weight: 22 },
          { value: 'lbw', weight: 14 },
          { value: 'run_out', weight: 11 },
          { value: 'stumped', weight: 5 },
          { value: 'hit_wicket', weight: 2 },
        ],
        rng(),
      );
      dismissedPlayerId = wicketType === 'run_out' && rng() < 0.4 ? nonStrikerId : strikerId;
      break;
  }

  // Defensive invariant: never surpass legal ball count beyond over limit
  const totalRuns = batterRuns + extras;
  if (inningsState.legalBalls >= inningsState.maxOvers * LEGAL_BALLS_PER_OVER) {
    throw new Error('Innings overs already completed');
  }

  return {
    overNumber,
    ballNumber,
    batterId: strikerId,
    nonStrikerId,
    bowlerId,
    batterRuns,
    extras,
    extraType,
    totalRuns,
    wicket,
    wicketType,
    dismissedPlayerId,
    legalDelivery,
  };
}
