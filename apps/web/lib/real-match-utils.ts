import type { MatchListItem } from '@krikbuzz/shared';

export interface ParsedScoreSide {
  label: string;
  runs: number;
  wickets: number;
  overs?: string | null;
  batting: boolean;
}

export interface RealMatchInsight {
  sides: ParsedScoreSide[];
  battingSide: ParsedScoreSide | null;
  chasingSide: ParsedScoreSide | null;
  targetSide: ParsedScoreSide | null;
  targetRuns: number | null;
  runsNeeded: number | null;
  wicketsInHand: number | null;
  chasePct: number | null;
  equation: string | null;
  pressureLabel: 'Thriller' | 'High Pressure' | 'In Control' | 'Target Reached' | 'Live' | null;
  pressureColor: string;
}

/**
 * Parses real live score strings from ESPNcricinfo RSS ("SA-W 185/5*  ·  IND-W 378/5")
 * or CricketData API ("185/5 (20) · 168/8 (20)"). Strictly factual — zero invented stats.
 */
export function parseRealScoreSides(match: MatchListItem): ParsedScoreSide[] {
  const summary = match.summaryScore;
  if (!summary) return [];

  const parts = summary
    .split('·')
    .map((p) => p.trim())
    .filter(Boolean);

  const parsed: ParsedScoreSide[] = [];
  parts.forEach((part, idx) => {
    // Pattern 1: "SA-W 185/5*" or "IND-W 378"
    const rss = part.match(/^([A-Za-z0-9-]+)\s+(\d+)(?:\/(\d+))?(\*?)$/);
    if (rss) {
      parsed.push({
        label: rss[1]!.toUpperCase(),
        runs: Number(rss[2]!),
        wickets: rss[3] !== undefined ? Number(rss[3]) : 0,
        overs: null,
        batting: rss[4] === '*',
      });
      return;
    }

    // Pattern 2: "185/5 (20.4)"
    const api = part.match(/^(\d+)(?:\/(\d+))?(?:\s*\(([\d.]+)\))?/);
    if (api) {
      const teamLabel =
        idx === 0 ? match.teamA.shortName : idx === 1 ? match.teamB.shortName : `INN ${idx + 1}`;
      parsed.push({
        label: teamLabel,
        runs: Number(api[1]!),
        wickets: api[2] !== undefined ? Number(api[2]) : 0,
        overs: api[3] ?? null,
        batting: parts.length === 2 && idx === 1,
      });
    }
  });

  return parsed;
}

export function computeRealMatchInsight(match: MatchListItem): RealMatchInsight {
  const sides = parseRealScoreSides(match);
  if (sides.length === 0) {
    return {
      sides: [],
      battingSide: null,
      chasingSide: null,
      targetSide: null,
      targetRuns: null,
      runsNeeded: null,
      wicketsInHand: null,
      chasePct: null,
      equation: null,
      pressureLabel: null,
      pressureColor: '#60A5FA',
    };
  }

  const battingSide = sides.find((s) => s.batting) ?? sides[0] ?? null;
  if (sides.length < 2) {
    return {
      sides,
      battingSide,
      chasingSide: null,
      targetSide: null,
      targetRuns: null,
      runsNeeded: null,
      wicketsInHand: battingSide ? Math.max(0, 10 - battingSide.wickets) : null,
      chasePct: null,
      equation: battingSide
        ? `${battingSide.label} batting · ${Math.max(0, 10 - battingSide.wickets)} wickets in hand`
        : null,
      pressureLabel: 'Live',
      pressureColor: '#FDE047',
    };
  }

  const chasingSide = sides.find((s) => s.batting) ?? sides[1]!;
  const targetSide = sides.find((s) => s !== chasingSide) ?? sides[0]!;
  const targetRuns = targetSide.runs + 1;
  const runsNeeded = Math.max(0, targetRuns - chasingSide.runs);
  const wicketsInHand = Math.max(0, 10 - chasingSide.wickets);
  const chasePct = Math.min(100, Math.max(2, Math.round((chasingSide.runs / Math.max(1, targetRuns)) * 100)));

  if (chasingSide.runs >= targetRuns) {
    return {
      sides,
      battingSide: chasingSide,
      chasingSide,
      targetSide,
      targetRuns,
      runsNeeded: 0,
      wicketsInHand,
      chasePct: 100,
      equation: `${chasingSide.label} ahead by ${chasingSide.runs - targetSide.runs} run${chasingSide.runs - targetSide.runs === 1 ? '' : 's'} · ${wicketsInHand} wkts in hand`,
      pressureLabel: 'Target Reached',
      pressureColor: '#22C55E',
    };
  }

  let pressureLabel: RealMatchInsight['pressureLabel'] = 'Live';
  let pressureColor = '#FDE047';
  if (runsNeeded <= 12 && wicketsInHand <= 3) {
    pressureLabel = 'Thriller';
    pressureColor = '#EF4444';
  } else if (wicketsInHand <= 3 || runsNeeded > 150) {
    pressureLabel = 'High Pressure';
    pressureColor = '#F97316';
  } else if (chasePct >= 65 && wicketsInHand >= 5) {
    pressureLabel = 'In Control';
    pressureColor = '#22C55E';
  }

  return {
    sides,
    battingSide: chasingSide,
    chasingSide,
    targetSide,
    targetRuns,
    runsNeeded,
    wicketsInHand,
    chasePct,
    equation: `${chasingSide.label} need ${runsNeeded} run${runsNeeded === 1 ? '' : 's'} (Target ${targetRuns}) · ${wicketsInHand} wkt${wicketsInHand === 1 ? '' : 's'} left`,
    pressureLabel,
    pressureColor,
  };
}
