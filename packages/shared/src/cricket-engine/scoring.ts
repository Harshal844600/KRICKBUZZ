import {
  BOWLER_CREDITED_WICKETS,
  LEGAL_BALLS_PER_OVER,
  MAX_WICKETS_PER_INNINGS,
  type ExtraType,
  type WicketType,
} from './constants.js';
import type {
  BallEvent,
  BallRecord,
  BatterStat,
  BowlerStat,
  ExtrasBreakdown,
  FallOfWicket,
  InningsScoreboard,
  InningsStatus,
  MatchScoreboard,
  MatchStatus,
  OverBreakdown,
  Partnership,
  PlayerInfo,
  TeamInfo,
} from '../types/index.js';

/**
 * Format overs strictly using integer arithmetic from legal deliveries.
 * Example: 0 -> "0.0", 5 -> "0.5", 6 -> "1.0", 50 -> "8.2".
 */
export function formatOvers(legalBalls: number): string {
  const safeBalls = Math.max(0, Math.floor(legalBalls));
  const completed = Math.floor(safeBalls / LEGAL_BALLS_PER_OVER);
  const rem = safeBalls % LEGAL_BALLS_PER_OVER;
  return `${completed}.${rem}`;
}

export function calculateRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * LEGAL_BALLS_PER_OVER) / legalBalls).toFixed(2));
}

export function calculateRequiredRunRate(
  runsNeeded: number,
  ballsRemaining: number,
): number | null {
  if (runsNeeded <= 0) return 0;
  if (ballsRemaining <= 0) return null;
  return Number(((runsNeeded * LEGAL_BALLS_PER_OVER) / ballsRemaining).toFixed(2));
}

export function formatDismissalText(
  wicketType: WicketType | null,
  bowlerName: string,
): string {
  switch (wicketType) {
    case 'bowled':
      return `b ${bowlerName}`;
    case 'caught':
      return `c field b ${bowlerName}`;
    case 'lbw':
      return `lbw b ${bowlerName}`;
    case 'stumped':
      return `st keeper b ${bowlerName}`;
    case 'hit_wicket':
      return `hit wicket b ${bowlerName}`;
    case 'run_out':
      return 'run out';
    default:
      return 'out';
  }
}

export function getShortBallToken(ball: Pick<BallRecord, 'wicket' | 'extraType' | 'extras' | 'batterRuns' | 'totalRuns'>): string {
  if (ball.wicket) return ball.extraType === 'noball' ? 'Nb+W' : ball.extraType === 'wide' ? 'Wd+W' : 'W';
  if (ball.extraType === 'wide') return ball.extras > 1 ? `${ball.extras}Wd` : 'Wd';
  if (ball.extraType === 'noball') return ball.batterRuns > 0 ? `Nb+${ball.batterRuns}` : 'Nb';
  if (ball.extraType === 'bye') return `${ball.extras}B`;
  if (ball.extraType === 'legbye') return `${ball.extras}Lb`;
  return String(ball.batterRuns);
}

/**
 * Determine if the batters swap ends solely due to runs run between wickets on this delivery.
 */
export function shouldRotateStrikeOnRuns(
  batterRuns: number,
  extras: number,
  extraType: ExtraType | null,
): boolean {
  if (extraType === 'wide') {
    // 1 run is the automatic wide penalty; additional runs are run between wickets
    const runExtras = Math.max(0, extras - 1);
    return runExtras % 2 === 1;
  }
  if (extraType === 'noball') {
    // 1 run is the automatic noball penalty; batter runs + any bye/legbye running count
    const running = batterRuns + Math.max(0, extras - 1);
    return running % 2 === 1;
  }
  if (extraType === 'bye' || extraType === 'legbye') {
    return extras % 2 === 1;
  }
  return batterRuns % 2 === 1;
}

export interface ComputeInningsInput {
  inningsNumber: number;
  battingTeam: TeamInfo;
  bowlingTeam: TeamInfo;
  battingSquad: PlayerInfo[];
  bowlingSquad: PlayerInfo[];
  balls: BallRecord[];
  maxOvers: number;
  targetRuns: number | null;
  status: InningsStatus;
}

export function computeInningsScoreboard(input: ComputeInningsInput): InningsScoreboard {
  const {
    inningsNumber,
    battingTeam,
    bowlingTeam,
    battingSquad,
    bowlingSquad,
    maxOvers,
    targetRuns,
    status,
  } = input;

  const sortedBalls = [...input.balls].sort((a, b) => a.seq - b.seq);
  const playerMap = new Map<string, PlayerInfo>();
  for (const p of [...battingSquad, ...bowlingSquad]) {
    playerMap.set(p.id, p);
  }
  const getName = (id: string | null) =>
    (id && playerMap.get(id)?.name) || 'Unknown Player';

  const maxLegalBalls = maxOvers * LEGAL_BALLS_PER_OVER;

  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  const extras: ExtrasBreakdown = { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 };

  const batterStats = new Map<string, BatterStat>();
  const bowlerStats = new Map<string, BowlerStat>();
  const fallOfWickets: FallOfWicket[] = [];
  const partnerships: Partnership[] = [];
  const overMap = new Map<number, OverBreakdown>();

  // Track bowler runs conceded in each over for maiden calculation
  const overBowlerRuns = new Map<string, { runs: number; legalBalls: number; bowlerId: string }>();

  let battingPosCounter = 0;
  const ensureBatter = (id: string): BatterStat => {
    let st = batterStats.get(id);
    if (!st) {
      battingPosCounter += 1;
      st = {
        playerId: id,
        name: getName(id),
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        isOut: false,
        dismissalText: 'not out',
        onStrike: false,
        battingPosition: battingPosCounter,
      };
      batterStats.set(id, st);
    }
    return st;
  };

  const ensureBowler = (id: string): BowlerStat => {
    let st = bowlerStats.get(id);
    if (!st) {
      st = {
        playerId: id,
        name: getName(id),
        legalBalls: 0,
        overs: '0.0',
        maidens: 0,
        runs: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
        dots: 0,
        economy: 0,
        isCurrent: false,
      };
      bowlerStats.set(id, st);
    }
    return st;
  };

  // Pick initial openers if no balls bowled yet
  const orderedBatters = [...battingSquad].sort((a, b) => a.battingOrder - b.battingOrder);
  let currentStrikerId: string | null = orderedBatters[0]?.id ?? null;
  let currentNonStrikerId: string | null = orderedBatters[1]?.id ?? null;
  let currentBowlerId: string | null = null;
  const outPlayerIds = new Set<string>();
  const usedPlayerIds = new Set<string>();

  let activePartnership: Partnership | null = null;
  if (currentStrikerId && currentNonStrikerId) {
    activePartnership = {
      batter1Id: currentStrikerId,
      batter1Name: getName(currentStrikerId),
      batter2Id: currentNonStrikerId,
      batter2Name: getName(currentNonStrikerId),
      runs: 0,
      balls: 0,
      isCurrent: true,
    };
  }

  for (const ball of sortedBalls) {
    const batter = ensureBatter(ball.batterId);
    ensureBatter(ball.nonStrikerId);
    const bowler = ensureBowler(ball.bowlerId);

    usedPlayerIds.add(ball.batterId);
    usedPlayerIds.add(ball.nonStrikerId);

    currentStrikerId = ball.batterId;
    currentNonStrikerId = ball.nonStrikerId;
    currentBowlerId = ball.bowlerId;

    if (
      !activePartnership ||
      (![activePartnership.batter1Id, activePartnership.batter2Id].includes(ball.batterId) &&
        ![activePartnership.batter1Id, activePartnership.batter2Id].includes(ball.nonStrikerId))
    ) {
      activePartnership = {
        batter1Id: ball.batterId,
        batter1Name: getName(ball.batterId),
        batter2Id: ball.nonStrikerId,
        batter2Name: getName(ball.nonStrikerId),
        runs: 0,
        balls: 0,
        isCurrent: true,
      };
    }

    runs += ball.totalRuns;
    extras.total += ball.extras;
    if (ball.extraType === 'wide') {
      extras.wides += ball.extras;
      bowler.wides += 1;
    } else if (ball.extraType === 'noball') {
      extras.noBalls += 1;
      bowler.noBalls += 1;
    } else if (ball.extraType === 'bye') {
      extras.byes += ball.extras;
    } else if (ball.extraType === 'legbye') {
      extras.legByes += ball.extras;
    }

    // Batter accounting (ICC Law: wide does NOT count as ball faced; noball DOES)
    if (ball.extraType !== 'wide') {
      batter.balls += 1;
      batter.runs += ball.batterRuns;
      if (ball.batterRuns === 4) batter.fours += 1;
      if (ball.batterRuns === 6) batter.sixes += 1;
    }

    // Bowler runs conceded: wides, noballs, and batter runs count; byes/legbyes do NOT
    const bowlerRunsThisBall =
      ball.extraType === 'bye' || ball.extraType === 'legbye'
        ? 0
        : ball.extraType === 'noball'
          ? 1 + ball.batterRuns
          : ball.totalRuns;
    bowler.runs += bowlerRunsThisBall;

    if (ball.legalDelivery) {
      legalBalls += 1;
      bowler.legalBalls += 1;
      if (bowlerRunsThisBall === 0 && !ball.wicket) {
        bowler.dots += 1;
      } else if (ball.totalRuns === 0) {
        bowler.dots += 1;
      }
    }

    // Partnership accounting
    if (activePartnership) {
      activePartnership.runs += ball.totalRuns;
      if (ball.legalDelivery) {
        activePartnership.balls += 1;
      }
    }

    // Over breakdown
    let ov = overMap.get(ball.overNumber);
    if (!ov) {
      ov = {
        overNumber: ball.overNumber,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        cumulativeRuns: runs,
        cumulativeWickets: wickets,
        isComplete: false,
        balls: [],
        bowlerName: bowler.name,
      };
      overMap.set(ball.overNumber, ov);
    }
    ov.runs += ball.totalRuns;
    ov.balls.push(getShortBallToken(ball));
    if (ball.legalDelivery) {
      ov.legalBalls += 1;
    }

    // Bowler-over tracking for maidens
    const overKey = `${ball.overNumber}:${ball.bowlerId}`;
    const ob = overBowlerRuns.get(overKey) ?? {
      runs: 0,
      legalBalls: 0,
      bowlerId: ball.bowlerId,
    };
    ob.runs += bowlerRunsThisBall;
    if (ball.legalDelivery) ob.legalBalls += 1;
    overBowlerRuns.set(overKey, ob);

    // Wicket handling
    if (ball.wicket) {
      wickets += 1;
      ov.wickets += 1;
      const dismissedId = ball.dismissedPlayerId ?? ball.batterId;
      const dismissedBatter = ensureBatter(dismissedId);
      dismissedBatter.isOut = true;
      dismissedBatter.dismissalText = formatDismissalText(ball.wicketType, bowler.name);
      outPlayerIds.add(dismissedId);

      if (ball.wicketType && BOWLER_CREDITED_WICKETS.has(ball.wicketType)) {
        bowler.wickets += 1;
      }

      fallOfWickets.push({
        wicketNumber: wickets,
        score: runs,
        overs: formatOvers(legalBalls),
        playerId: dismissedId,
        playerName: dismissedBatter.name,
        dismissalText: dismissedBatter.dismissalText,
        bowlerName: bowler.name,
        seq: ball.seq,
      });

      if (activePartnership) {
        partnerships.push({ ...activePartnership, isCurrent: false });
        activePartnership = null;
      }

      // Bring in next available batter if not all out
      const remainingBatter = orderedBatters.find(
        (p) => !outPlayerIds.has(p.id) && !usedPlayerIds.has(p.id),
      );
      if (dismissedId === currentStrikerId) {
        currentStrikerId = remainingBatter?.id ?? null;
      } else if (dismissedId === currentNonStrikerId) {
        currentNonStrikerId = remainingBatter?.id ?? null;
      }
      if (remainingBatter) {
        usedPlayerIds.add(remainingBatter.id);
      }
    }

    // Strike rotation on runs
    if (shouldRotateStrikeOnRuns(ball.batterRuns, ball.extras, ball.extraType)) {
      const tmp = currentStrikerId;
      currentStrikerId = currentNonStrikerId;
      currentNonStrikerId = tmp;
    }

    // End of over check (6th legal ball in this over)
    if (ball.legalDelivery && ov.legalBalls === LEGAL_BALLS_PER_OVER) {
      ov.isComplete = true;
      const tmp = currentStrikerId;
      currentStrikerId = currentNonStrikerId;
      currentNonStrikerId = tmp;
    }

    ov.cumulativeRuns = runs;
    ov.cumulativeWickets = wickets;

    // Initialize next partnership cleanly if a wicket fell and innings continues
    if (ball.wicket && currentStrikerId && currentNonStrikerId && wickets < MAX_WICKETS_PER_INNINGS) {
      activePartnership = {
        batter1Id: currentStrikerId,
        batter1Name: getName(currentStrikerId),
        batter2Id: currentNonStrikerId,
        batter2Name: getName(currentNonStrikerId),
        runs: 0,
        balls: 0,
        isCurrent: true,
      };
    }
  }

  // Finalize maiden overs
  for (const ob of overBowlerRuns.values()) {
    if (ob.legalBalls === LEGAL_BALLS_PER_OVER && ob.runs === 0) {
      const b = bowlerStats.get(ob.bowlerId);
      if (b) b.maidens += 1;
    }
  }

  // Finalize strike rates, economy, onStrike, isCurrent
  const batters = [...batterStats.values()]
    .sort((a, b) => a.battingPosition - b.battingPosition)
    .map((b) => ({
      ...b,
      strikeRate: b.balls > 0 ? Number(((b.runs * 100) / b.balls).toFixed(2)) : 0,
      onStrike: !b.isOut && b.playerId === currentStrikerId,
    }));

  const bowlers = [...bowlerStats.values()].map((b) => ({
    ...b,
    overs: formatOvers(b.legalBalls),
    economy: calculateRunRate(b.runs, b.legalBalls),
    isCurrent: b.playerId === currentBowlerId,
  }));

  if (activePartnership && sortedBalls.length > 0) {
    partnerships.push({ ...activePartnership, isCurrent: true });
  }

  const oversBreakdown = [...overMap.values()].sort((a, b) => a.overNumber - b.overNumber);

  const reachedTarget = targetRuns !== null && runs >= targetRuns;
  const allOut = wickets >= MAX_WICKETS_PER_INNINGS;
  const oversComplete = legalBalls >= maxLegalBalls;
  const isComplete = status === 'completed' || reachedTarget || allOut || oversComplete;

  const ballsRemaining = Math.max(0, maxLegalBalls - legalBalls);
  const runsNeeded = targetRuns !== null ? Math.max(0, targetRuns - runs) : null;
  const requiredRunRate =
    targetRuns !== null && !isComplete
      ? calculateRequiredRunRate(runsNeeded ?? 0, ballsRemaining)
      : targetRuns !== null && reachedTarget
        ? 0
        : null;

  // Determine 1-indexed active over and next predictable over
  const lastOverObj = oversBreakdown[oversBreakdown.length - 1];
  let activeOverNumber = 1;
  let nextPredictableOver = 1;

  if (lastOverObj) {
    if (lastOverObj.isComplete) {
      activeOverNumber = Math.min(maxOvers, lastOverObj.overNumber + 1);
      nextPredictableOver = lastOverObj.overNumber + 1;
    } else {
      activeOverNumber = lastOverObj.overNumber;
      nextPredictableOver = lastOverObj.overNumber + 1;
    }
  }

  return {
    inningsNumber,
    battingTeamId: battingTeam.id,
    battingTeamName: battingTeam.name,
    battingTeamShort: battingTeam.shortName,
    bowlingTeamId: bowlingTeam.id,
    bowlingTeamName: bowlingTeam.name,
    bowlingTeamShort: bowlingTeam.shortName,
    runs,
    wickets,
    legalBalls,
    totalDeliveries: sortedBalls.length,
    overs: formatOvers(legalBalls),
    maxOvers,
    runRate: calculateRunRate(runs, legalBalls),
    targetRuns,
    runsNeeded,
    ballsRemaining,
    requiredRunRate,
    extras,
    batters,
    bowlers,
    currentStrikerId,
    currentNonStrikerId,
    currentBowlerId,
    fallOfWickets,
    partnerships,
    oversBreakdown,
    isComplete,
    activeOverNumber,
    nextPredictableOver,
    status: isComplete ? 'completed' : status,
  };
}

export function ballRecordToEvent(
  ball: BallRecord,
  playerNames: Map<string, string>,
  scoreSnapshot?: { runs: number; wickets: number; overs: string; runRate: number },
  replayed = false,
): BallEvent {
  return {
    type: 'ball',
    id: ball.id,
    seq: ball.seq,
    matchId: ball.matchId,
    cycle: ball.cycle,
    innings: ball.inningsNumber,
    over: ball.overNumber,
    ball: ball.ballNumber,
    batterRuns: ball.batterRuns,
    totalRuns: ball.totalRuns,
    wicket: ball.wicket,
    extras: ball.extras,
    legal: ball.legalDelivery,
    timestamp: ball.timestamp,
    extraType: ball.extraType,
    wicketType: ball.wicketType,
    batterId: ball.batterId,
    batterName: playerNames.get(ball.batterId) ?? 'Batter',
    nonStrikerId: ball.nonStrikerId,
    nonStrikerName: playerNames.get(ball.nonStrikerId) ?? 'Non-striker',
    bowlerId: ball.bowlerId,
    bowlerName: playerNames.get(ball.bowlerId) ?? 'Bowler',
    dismissedPlayerId: ball.dismissedPlayerId,
    dismissedPlayerName: ball.dismissedPlayerId
      ? (playerNames.get(ball.dismissedPlayerId) ?? 'Batter')
      : null,
    score: scoreSnapshot,
    ...(replayed ? { replayed: true } : {}),
  };
}

export interface ComputeMatchScoreboardInput {
  matchId: string;
  matchName: string;
  status: MatchStatus;
  cycle: number;
  maxOvers: number;
  teamA: TeamInfo;
  teamB: TeamInfo;
  teamAPlayers: PlayerInfo[];
  teamBPlayers: PlayerInfo[];
  inningsMeta: Array<{
    inningsNumber: number;
    battingTeamId: string;
    bowlingTeamId: string;
    targetRuns: number | null;
    status: InningsStatus;
  }>;
  balls: BallRecord[];
  lastSeq: number;
  updatedAt: string;
}

export function computeMatchScoreboard(input: ComputeMatchScoreboardInput): MatchScoreboard {
  const playerNames = new Map<string, string>();
  for (const p of [...input.teamAPlayers, ...input.teamBPlayers]) {
    playerNames.set(p.id, p.name);
  }

  const innings: InningsScoreboard[] = [];
  const sortedMeta = [...input.inningsMeta].sort((a, b) => a.inningsNumber - b.inningsNumber);

  for (const meta of sortedMeta) {
    const battingIsA = meta.battingTeamId === input.teamA.id;
    const battingTeam = battingIsA ? input.teamA : input.teamB;
    const bowlingTeam = battingIsA ? input.teamB : input.teamA;
    const battingSquad = battingIsA ? input.teamAPlayers : input.teamBPlayers;
    const bowlingSquad = battingIsA ? input.teamBPlayers : input.teamAPlayers;
    const innBalls = input.balls.filter((b) => b.inningsNumber === meta.inningsNumber);
    const derivedTarget =
      meta.targetRuns ??
      (meta.inningsNumber === 2 && innings[0] ? innings[0].runs + 1 : null);

    innings.push(
      computeInningsScoreboard({
        inningsNumber: meta.inningsNumber,
        battingTeam,
        bowlingTeam,
        battingSquad,
        bowlingSquad,
        balls: innBalls,
        maxOvers: input.maxOvers,
        targetRuns: derivedTarget,
        status: meta.status,
      }),
    );
  }

  const liveInn = innings.find((i) => i.status === 'live');
  const currentInningsNumber = liveInn
    ? liveInn.inningsNumber
    : (innings[innings.length - 1]?.inningsNumber ?? 1);

  let resultText: string | null = null;
  if (innings.length >= 2) {
    const first = innings[0]!;
    const second = innings[1]!;
    if (second.isComplete) {
      if (second.runs >= (second.targetRuns ?? first.runs + 1)) {
        const wicketsLeft = MAX_WICKETS_PER_INNINGS - second.wickets;
        resultText = `${second.battingTeamName} won by ${wicketsLeft} wicket${wicketsLeft === 1 ? '' : 's'}`;
      } else if (second.runs === first.runs) {
        resultText = 'Match Tied';
      } else {
        const margin = first.runs - second.runs;
        resultText = `${first.battingTeamName} won by ${margin} run${margin === 1 ? '' : 's'}`;
      }
    }
  }

  const recentRecords = [...input.balls].sort((a, b) => b.seq - a.seq).slice(0, 24);
  const recentBalls = recentRecords.map((b) => ballRecordToEvent(b, playerNames));

  return {
    matchId: input.matchId,
    matchName: input.matchName,
    status: input.status,
    cycle: input.cycle,
    maxOvers: input.maxOvers,
    teamA: input.teamA,
    teamB: input.teamB,
    currentInningsNumber,
    innings,
    resultText,
    lastSeq: input.lastSeq,
    updatedAt: input.updatedAt,
    recentBalls,
  };
}
