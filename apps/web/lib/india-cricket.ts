import type { BallEvent, InningsScoreboard, MatchScoreboard } from '@krikbuzz/shared';

export function formatIST(iso: string | Date): string {
  try {
    const date = typeof iso === 'string' ? new Date(iso) : iso;
    return `${date.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })} IST`;
  } catch {
    return 'IST';
  }
}

export interface MatchPhaseInfo {
  id: 'powerplay' | 'middle' | 'death';
  label: string;
  shortLabel: string;
  classes: string;
}

export function getMatchPhase(
  legalBalls: number,
  maxOvers: number,
): MatchPhaseInfo {
  const currentOver = Math.floor(legalBalls / 6) + 1;
  const ppEnd = Math.max(1, Math.round(maxOvers * 0.3));
  const deathStart = Math.max(ppEnd + 1, maxOvers - Math.max(1, Math.round(maxOvers * 0.3)) + 1);

  if (currentOver <= ppEnd) {
    return {
      id: 'powerplay',
      label: 'POWERPLAY',
      shortLabel: 'PP',
      classes: 'bg-[#FDE047]/20 text-[#FDE047] border-[#FDE047]/50',
    };
  }
  if (currentOver >= deathStart) {
    return {
      id: 'death',
      label: 'DEATH OVERS',
      shortLabel: 'DEATH',
      classes: 'bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/50',
    };
  }
  return {
    id: 'middle',
    label: 'MIDDLE OVERS',
    shortLabel: 'MID',
    classes: 'bg-[#60A5FA]/20 text-[#BFDBFE] border-[#60A5FA]/45',
  };
}

export interface BallHypeCallout {
  tag: string;
  headline: string;
  accentColor: string;
  isBigMoment: boolean;
}

export function getBallHypeCallout(ball: BallEvent): BallHypeCallout {
  if (ball.wicket) {
    const isBowled = ball.wicketType === 'bowled';
    return {
      tag: isBowled ? 'TIMBER!' : 'WICKET!',
      headline: isBowled
        ? 'Danda udd gaya! Clean bowled!'
        : `Gone! ${ball.dismissedPlayerName ?? ball.batterName ?? 'Batter'} walks back!`,
      accentColor: '#EF4444',
      isBigMoment: true,
    };
  }
  if (ball.extraType === 'noball') {
    return {
      tag: 'NO-BALL · FREE HIT',
      headline:
        ball.batterRuns >= 4
          ? `Huge hit off a No-Ball (+${ball.totalRuns})! Free hit next!`
          : `Overstep! Free hit coming up!`,
      accentColor: '#F59E0B',
      isBigMoment: true,
    };
  }
  if (ball.extraType === 'wide') {
    return {
      tag: 'WIDE',
      headline: `Drifts down the line (+${ball.extras} extra).`,
      accentColor: '#F59E0B',
      isBigMoment: false,
    };
  }
  if (ball.batterRuns === 6) {
    return {
      tag: 'CHAKKA · 6',
      headline: `Maximum! Launched into the stands by ${ball.batterName ?? 'the batter'}!`,
      accentColor: '#FDE047',
      isBigMoment: true,
    };
  }
  if (ball.batterRuns === 4) {
    return {
      tag: 'CHAUKA · 4',
      headline: `Bullet to the rope! Four runs for ${ball.batterName ?? 'the batter'}!`,
      accentColor: '#22C55E',
      isBigMoment: true,
    };
  }
  if (ball.totalRuns === 0) {
    return {
      tag: 'DOT',
      headline: 'Tight line — building dot-ball pressure.',
      accentColor: '#A3A3A3',
      isBigMoment: false,
    };
  }
  return {
    tag: `${ball.totalRuns} RUN${ball.totalRuns > 1 ? 'S' : ''}`,
    headline: 'Smart rotation — keeping the scoreboard ticking.',
    accentColor: '#60A5FA',
    isBigMoment: false,
  };
}

/**
 * Outcome-derived momentum gauge (NOT a betting odd or external ML model).
 * Returns batting team momentum share in [18..82].
 */
export function computeMomentumPercent(
  inn: InningsScoreboard | undefined,
  scoreboard: MatchScoreboard,
): number {
  if (!inn || inn.legalBalls === 0) return 50;

  let score = 50;
  if (inn.targetRuns !== null && inn.requiredRunRate !== null) {
    const rrrDiff = inn.runRate - inn.requiredRunRate;
    score += rrrDiff * 5;
    score -= inn.wickets * 4.5;
  } else {
    // Batting first: compare CRR against aggressive par (9.5 in blitz, 8.2 in longer)
    const parRr = scoreboard.maxOvers <= 8 ? 9.5 : 8.2;
    score += (inn.runRate - parRr) * 6;
    score -= inn.wickets * 4;
  }
  return Math.max(18, Math.min(82, Math.round(score)));
}

export const STADIUM_CHANT_CHIPS = [
  'CHAKKA!!',
  'Shabash bowl!',
  'Full paisa vasool!',
  'What a yorker!',
  'Jeetega bhai!',
  'Chai-time thriller!',
  'Wankhede vibes!',
  'Boundary aa rahi hai!',
] as const;

export const TEAM_SHORT_NICKNAMES: Record<string, string> = {
  MM: 'Mavericks · Mumbai',
  BB: 'Blaze · Bengaluru',
  CC: 'Chargers · Chennai',
  KK: 'Kings · Kolkata',
  DD: 'Dynamos · Delhi',
  HH: 'Hawks · Hyderabad',
};
