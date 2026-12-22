import {
  PREDICTION_BUCKETS,
  PREDICTION_POINTS,
  type PredictionBucket,
} from './constants.js';

export function getBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return '0-5';
  if (runs <= 10) return '6-10';
  return '11+';
}

export function getBucketIndex(bucket: PredictionBucket): number {
  return PREDICTION_BUCKETS.indexOf(bucket);
}

export interface PredictionScoreResult {
  actualBucket: PredictionBucket;
  points: number;
  outcome: 'exact' | 'adjacent' | 'miss';
}

export function scorePrediction(
  predictedBucket: PredictionBucket,
  actualRuns: number,
): PredictionScoreResult {
  const actualBucket = getBucketForRuns(Math.max(0, Math.floor(actualRuns)));
  const distance = Math.abs(getBucketIndex(predictedBucket) - getBucketIndex(actualBucket));

  if (distance === 0) {
    return { actualBucket, points: PREDICTION_POINTS.EXACT, outcome: 'exact' };
  }
  if (distance === 1) {
    return { actualBucket, points: PREDICTION_POINTS.ADJACENT, outcome: 'adjacent' };
  }
  return { actualBucket, points: PREDICTION_POINTS.MISS, outcome: 'miss' };
}

/**
 * Over is locked once even a single delivery (legal or illegal) for that over has been recorded.
 */
export function isOverLocked(existingDeliveriesInOver: number): boolean {
  return existingDeliveriesInOver > 0;
}
