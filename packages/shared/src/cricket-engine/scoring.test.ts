import { describe, expect, it } from 'vitest';
import {
  computeInningsScoreboard,
  computeMatchScoreboard,
  formatOvers,
  calculateRunRate,
  calculateRequiredRunRate,
} from './scoring.js';
import { getBucketForRuns, isOverLocked, scorePrediction } from './predictions.js';
import { generateNextDelivery } from './simulator.js';
import type { BallRecord, PlayerInfo, TeamInfo } from '../types/index.js';

const teamA: TeamInfo = {
  id: 'team-a',
  name: 'Mumbai Mavericks',
  shortName: 'MM',
  primaryColor: '#FDE047',
  secondaryColor: '#0A0A0A',
};

const teamB: TeamInfo = {
  id: 'team-b',
  name: 'Bengaluru Blaze',
  shortName: 'BB',
  primaryColor: '#EF4444',
  secondaryColor: '#171717',
};

const makeSquad = (prefix: string, teamId: string): PlayerInfo[] =>
  Array.from({ length: 11 }, (_, i) => ({
    id: `${prefix}-${i + 1}`,
    teamId,
    name: `${prefix.toUpperCase()} Player ${i + 1}`,
    role: i === 0 ? 'keeper' : i >= 6 ? 'bowler' : 'batter',
    battingOrder: i + 1,
    isBowler: i >= 6,
  }));

const squadA = makeSquad('mm', teamA.id);
const squadB = makeSquad('bb', teamB.id);

function makeBall(overrides: Partial<BallRecord> & { seq: number }): BallRecord {
  return {
    id: `ball-${overrides.seq}`,
    matchId: 'demo',
    inningsId: 'inn-1',
    cycle: 1,
    inningsNumber: 1,
    overNumber: 1,
    ballNumber: overrides.seq,
    batterId: squadA[0]!.id,
    nonStrikerId: squadA[1]!.id,
    bowlerId: squadB[6]!.id,
    batterRuns: 0,
    extras: 0,
    extraType: null,
    totalRuns: 0,
    wicket: false,
    wicketType: null,
    dismissedPlayerId: null,
    legalDelivery: true,
    timestamp: new Date(1700000000000 + overrides.seq * 3000).toISOString(),
    ...overrides,
  };
}

describe('cricket scoring engine', () => {
  it('formats overs strictly from integer legal balls', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(1)).toBe('0.1');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(14)).toBe('2.2');
    expect(formatOvers(120)).toBe('20.0');
  });

  it('calculates run rate and required run rate safely', () => {
    expect(calculateRunRate(0, 0)).toBe(0);
    expect(calculateRunRate(12, 6)).toBe(12);
    expect(calculateRunRate(15, 10)).toBe(9);
    expect(calculateRequiredRunRate(36, 18)).toBe(12);
    expect(calculateRequiredRunRate(0, 12)).toBe(0);
    expect(calculateRequiredRunRate(10, 0)).toBeNull();
  });

  it('handles wides and no-balls without advancing legal balls or over count', () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, ballNumber: 1, extraType: 'wide', extras: 1, totalRuns: 1, legalDelivery: false }),
      makeBall({ seq: 2, ballNumber: 2, extraType: 'noball', extras: 1, batterRuns: 4, totalRuns: 5, legalDelivery: false }),
      makeBall({ seq: 3, ballNumber: 3, batterRuns: 1, totalRuns: 1, legalDelivery: true }),
    ];

    const inn = computeInningsScoreboard({
      inningsNumber: 1,
      battingTeam: teamA,
      bowlingTeam: teamB,
      battingSquad: squadA,
      bowlingSquad: squadB,
      balls,
      maxOvers: 6,
      targetRuns: null,
      status: 'live',
    });

    expect(inn.runs).toBe(7);
    expect(inn.legalBalls).toBe(1);
    expect(inn.overs).toBe('0.1');
    expect(inn.extras.total).toBe(2);
    expect(inn.extras.wides).toBe(1);
    expect(inn.extras.noBalls).toBe(1);

    // Wide does not count as ball faced; no-ball DOES count as ball faced (ICC rules)
    const opener = inn.batters.find((b) => b.playerId === squadA[0]!.id)!;
    expect(opener.runs).toBe(5);
    expect(opener.balls).toBe(2);
    expect(opener.fours).toBe(1);

    // Odd run rotated strike to player 2
    expect(inn.currentStrikerId).toBe(squadA[1]!.id);
  });

  it('does not charge byes or leg byes to bowler runs conceded, keeps legal balls', () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, extraType: 'bye', extras: 4, totalRuns: 4, legalDelivery: true }),
      makeBall({ seq: 2, extraType: 'legbye', extras: 1, totalRuns: 1, legalDelivery: true }),
    ];

    const inn = computeInningsScoreboard({
      inningsNumber: 1,
      battingTeam: teamA,
      bowlingTeam: teamB,
      battingSquad: squadA,
      bowlingSquad: squadB,
      balls,
      maxOvers: 6,
      targetRuns: null,
      status: 'live',
    });

    expect(inn.runs).toBe(5);
    expect(inn.legalBalls).toBe(2);
    expect(inn.extras.byes).toBe(4);
    expect(inn.extras.legByes).toBe(1);
    expect(inn.bowlers[0]!.runs).toBe(0);
    expect(inn.bowlers[0]!.overs).toBe('0.2');
    // 1 leg bye rotated strike
    expect(inn.currentStrikerId).toBe(squadA[1]!.id);
  });

  it('separates run-outs from bowler-credited wickets and updates fall of wickets', () => {
    const balls: BallRecord[] = [
      makeBall({
        seq: 1,
        wicket: true,
        wicketType: 'bowled',
        dismissedPlayerId: squadA[0]!.id,
      }),
      makeBall({
        seq: 2,
        batterId: squadA[2]!.id,
        nonStrikerId: squadA[1]!.id,
        batterRuns: 1,
        totalRuns: 1,
        wicket: true,
        wicketType: 'run_out',
        dismissedPlayerId: squadA[1]!.id,
      }),
    ];

    const inn = computeInningsScoreboard({
      inningsNumber: 1,
      battingTeam: teamA,
      bowlingTeam: teamB,
      battingSquad: squadA,
      bowlingSquad: squadB,
      balls,
      maxOvers: 6,
      targetRuns: null,
      status: 'live',
    });

    expect(inn.wickets).toBe(2);
    expect(inn.bowlers[0]!.wickets).toBe(1); // Only bowled, NOT run_out
    expect(inn.fallOfWickets).toHaveLength(2);
    expect(inn.fallOfWickets[0]!.dismissalText).toContain('b ');
    expect(inn.fallOfWickets[1]!.dismissalText).toBe('run out');
  });

  it('rotates strike at end of over and detects maidens', () => {
    const balls: BallRecord[] = Array.from({ length: 6 }, (_, i) =>
      makeBall({ seq: i + 1, ballNumber: i + 1, batterRuns: 0, totalRuns: 0 }),
    );

    const inn = computeInningsScoreboard({
      inningsNumber: 1,
      battingTeam: teamA,
      bowlingTeam: teamB,
      battingSquad: squadA,
      bowlingSquad: squadB,
      balls,
      maxOvers: 6,
      targetRuns: null,
      status: 'live',
    });

    expect(inn.overs).toBe('1.0');
    expect(inn.bowlers[0]!.maidens).toBe(1);
    expect(inn.bowlers[0]!.dots).toBe(6);
    expect(inn.currentStrikerId).toBe(squadA[1]!.id);
    expect(inn.oversBreakdown[0]!.isComplete).toBe(true);
    expect(inn.activeOverNumber).toBe(2);
    expect(inn.nextPredictableOver).toBe(2);
  });

  it('computes match result accurately when chase target is achieved', () => {
    const firstInnBalls: BallRecord[] = Array.from({ length: 6 }, (_, i) =>
      makeBall({ seq: i + 1, inningsNumber: 1, ballNumber: i + 1, batterRuns: 2, totalRuns: 2 }),
    );
    const secondInnBalls: BallRecord[] = [
      makeBall({
        seq: 7,
        inningsId: 'inn-2',
        inningsNumber: 2,
        ballNumber: 1,
        batterId: squadB[0]!.id,
        nonStrikerId: squadB[1]!.id,
        bowlerId: squadA[6]!.id,
        batterRuns: 6,
        totalRuns: 6,
      }),
      makeBall({
        seq: 8,
        inningsId: 'inn-2',
        inningsNumber: 2,
        ballNumber: 2,
        batterId: squadB[0]!.id,
        nonStrikerId: squadB[1]!.id,
        bowlerId: squadA[6]!.id,
        batterRuns: 6,
        totalRuns: 6,
      }),
      makeBall({
        seq: 9,
        inningsId: 'inn-2',
        inningsNumber: 2,
        ballNumber: 3,
        batterId: squadB[0]!.id,
        nonStrikerId: squadB[1]!.id,
        bowlerId: squadA[6]!.id,
        batterRuns: 1,
        totalRuns: 1,
      }),
    ];

    const match = computeMatchScoreboard({
      matchId: 'demo',
      matchName: 'MM vs BB',
      status: 'completed',
      cycle: 1,
      maxOvers: 1,
      teamA,
      teamB,
      teamAPlayers: squadA,
      teamBPlayers: squadB,
      inningsMeta: [
        { inningsNumber: 1, battingTeamId: teamA.id, bowlingTeamId: teamB.id, targetRuns: null, status: 'completed' },
        { inningsNumber: 2, battingTeamId: teamB.id, bowlingTeamId: teamA.id, targetRuns: 13, status: 'completed' },
      ],
      balls: [...firstInnBalls, ...secondInnBalls],
      lastSeq: 9,
      updatedAt: new Date().toISOString(),
    });

    expect(match.innings[1]!.isComplete).toBe(true);
    expect(match.resultText).toBe('Bengaluru Blaze won by 10 wickets');
  });
});

describe('prediction scoring engine', () => {
  it('maps runs to buckets and awards 10/3/0 points by adjacency', () => {
    expect(getBucketForRuns(0)).toBe('0-5');
    expect(getBucketForRuns(5)).toBe('0-5');
    expect(getBucketForRuns(6)).toBe('6-10');
    expect(getBucketForRuns(10)).toBe('6-10');
    expect(getBucketForRuns(11)).toBe('11+');
    expect(getBucketForRuns(24)).toBe('11+');

    expect(scorePrediction('0-5', 4)).toEqual({ actualBucket: '0-5', points: 10, outcome: 'exact' });
    expect(scorePrediction('0-5', 8)).toEqual({ actualBucket: '6-10', points: 3, outcome: 'adjacent' });
    expect(scorePrediction('0-5', 14)).toEqual({ actualBucket: '11+', points: 0, outcome: 'miss' });
    expect(scorePrediction('6-10', 15)).toEqual({ actualBucket: '11+', points: 3, outcome: 'adjacent' });
    expect(scorePrediction('11+', 2)).toEqual({ actualBucket: '0-5', points: 0, outcome: 'miss' });
  });

  it('locks over as soon as 1 delivery is recorded', () => {
    expect(isOverLocked(0)).toBe(false);
    expect(isOverLocked(1)).toBe(true);
  });
});

describe('cricket simulator engine', () => {
  it('simulates a complete valid 2-over innings without invalid cricket states', () => {
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const balls: BallRecord[] = [];
    let seq = 1;
    let safety = 0;

    while (safety < 60) {
      safety += 1;
      const state = computeInningsScoreboard({
        inningsNumber: 1,
        battingTeam: teamA,
        bowlingTeam: teamB,
        battingSquad: squadA,
        bowlingSquad: squadB,
        balls,
        maxOvers: 2,
        targetRuns: null,
        status: 'live',
      });
      if (state.isComplete) break;

      const d = generateNextDelivery({
        inningsState: state,
        previousBallsInInnings: balls,
        battingSquad: squadA,
        bowlingSquad: squadB,
        rng,
      });

      // Invariants
      expect(d.totalRuns).toBe(d.batterRuns + d.extras);
      expect(d.batterId).not.toBe(d.nonStrikerId);
      if (d.extraType === 'noball' && d.wicket) {
        expect(d.wicketType).toBe('run_out');
      }
      if (d.extraType === 'wide') {
        expect(d.legalDelivery).toBe(false);
        expect(d.batterRuns).toBe(0);
      }

      balls.push({
        id: `b-${seq}`,
        matchId: 'demo',
        inningsId: 'inn-1',
        cycle: 1,
        inningsNumber: 1,
        seq,
        ...d,
        timestamp: new Date().toISOString(),
      });
      seq += 1;
    }

    const finalState = computeInningsScoreboard({
      inningsNumber: 1,
      battingTeam: teamA,
      bowlingTeam: teamB,
      battingSquad: squadA,
      bowlingSquad: squadB,
      balls,
      maxOvers: 2,
      targetRuns: null,
      status: 'live',
    });
    expect(finalState.isComplete).toBe(true);
    expect(finalState.legalBalls).toBeLessThanOrEqual(12);
    expect(finalState.wickets).toBeLessThanOrEqual(10);
  });
});
