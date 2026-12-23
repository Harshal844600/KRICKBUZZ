import type { MatchListItem } from '@krikbuzz/shared';

export interface CricScoreEntry {
  id: string;
  dateTimeGMT?: string;
  matchType?: string;
  status?: string;
  ms?: 'fixture' | 'live' | 'result' | string;
  t1?: string;
  t2?: string;
  t1s?: string;
  t2s?: string;
  t1img?: string;
  t2img?: string;
  series?: string;
}

export interface NormalizedScorecard {
  id: string;
  name: string;
  status: string;
  venue: string;
  toss: string | null;
  score: Array<{ r: number; w: number; o: number; inning: string }>;
  innings: Array<{
    inning: string;
    batting: Array<{
      name: string;
      dismissal: string;
      r: number;
      b: number;
      fours: number;
      sixes: number;
      sr: number;
    }>;
    bowling: Array<{
      name: string;
      o: string;
      m: number;
      r: number;
      w: number;
      eco: number;
    }>;
    totals?: { r: number; w: number; o: string };
  }>;
}

export interface NormalizedSquad {
  teamName: string;
  shortName: string;
  players: Array<{ id: string; name: string; role: string }>;
}

const CRICSCORE_TTL_MS = 30 * 60_000; // 30m cache (1 hit / 30m for 207 matches!)
const SCORECARD_LIVE_TTL_MS = 15 * 60_000; // 15m cache for live match scorecards
const SCORECARD_DONE_TTL_MS = 24 * 60 * 60_000; // 24h cache for completed match scorecards
const SQUAD_TTL_MS = 2 * 60 * 60_000; // 2h cache

const g = globalThis as typeof globalThis & {
  __krikbuzzCricScoreCache?: { expiresAt: number; entries: CricScoreEntry[] };
  __krikbuzzScorecardCache?: Map<string, { expiresAt: number; scorecard: NormalizedScorecard }>;
  __krikbuzzSquadCache?: Map<string, { expiresAt: number; squads: NormalizedSquad[] }>;
};

export function cleanTeamLabel(raw: string | undefined): { name: string; short: string } {
  if (!raw) return { name: 'Team', short: 'TBD' };
  const bracket = raw.match(/\[([^\]]+)\]/);
  const name = raw.replace(/\s*\[[^\]]+\]\s*/g, '').replace(/\s+/g, ' ').trim();
  const short = bracket?.[1]?.replace(/\s+/g, '').toUpperCase().slice(0, 6) ?? '';
  return { name: name || raw.trim(), short };
}

export function normalizeTeamKey(raw: string | undefined): string {
  return cleanTeamLabel(raw)
    .name.toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function extractScoreTokens(text: string | null | undefined): string[] {
  if (!text) return [];
  const matches = text.match(/\b\d+\/\d+\b/g);
  return matches ? Array.from(new Set(matches)) : [];
}

function extractRunTokens(text: string | null | undefined): string[] {
  if (!text) return [];
  const matches = text.match(/\b(\d{2,3})(?:\/\d+)?\b/g);
  return matches ? Array.from(new Set(matches.map((m) => m.split('/')[0]!))) : [];
}

export function findBestCricScoreMatch(
  entries: CricScoreEntry[],
  opts: { teamA: string; teamB: string; summaryScore?: string | null },
): CricScoreEntry | null {
  const keyA = normalizeTeamKey(opts.teamA);
  const keyB = normalizeTeamKey(opts.teamB);
  if (!keyA || !keyB) return null;

  const exactScoreTokens = extractScoreTokens(opts.summaryScore);
  const runTokens = extractRunTokens(opts.summaryScore);

  const candidates = entries.filter((e) => {
    const t1 = normalizeTeamKey(e.t1);
    const t2 = normalizeTeamKey(e.t2);
    if (!t1 || !t2) return false;
    const matchDirect =
      (t1 === keyA || t1.includes(keyA) || keyA.includes(t1)) &&
      (t2 === keyB || t2.includes(keyB) || keyB.includes(t2));
    const matchSwapped =
      (t1 === keyB || t1.includes(keyB) || keyB.includes(t1)) &&
      (t2 === keyA || t2.includes(keyA) || keyA.includes(t2));
    return matchDirect || matchSwapped;
  });

  if (candidates.length === 0) return null;

  const scored = candidates.map((e) => {
    const combinedScore = `${e.t1s ?? ''} ${e.t2s ?? ''}`;
    let score = 0;

    // Strongest match: exact runs/wickets match (e.g. 162/10 and 163/5)
    for (const tok of exactScoreTokens) {
      if (combinedScore.includes(tok)) score += 100;
    }
    // Secondary match: runs match (handles minor wicket/over lag between RSS and API)
    for (const tok of runTokens) {
      if (new RegExp(`\\b${tok}(?:/|\\b)`).test(combinedScore)) score += 20;
    }

    // Prefer live matches slightly, then most recent dateTimeGMT
    if (e.ms === 'live') score += 12;
    else if (e.ms === 'result') score += 6;
    const ts = e.dateTimeGMT ? Date.parse(e.dateTimeGMT) : 0;
    const recencyTieBreak = Number.isFinite(ts) ? ts / 1e13 : 0;

    return { entry: e, score: score + recencyTieBreak };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.entry ?? null;
}

export async function getCricScoreIndex(apiKey: string): Promise<CricScoreEntry[]> {
  const now = Date.now();
  if (g.__krikbuzzCricScoreCache && g.__krikbuzzCricScoreCache.expiresAt > now) {
    return g.__krikbuzzCricScoreCache.entries;
  }

  try {
    const res = await fetch(
      `https://api.cricapi.com/v1/cricScore?apikey=${encodeURIComponent(apiKey)}`,
      { next: { revalidate: 1800 }, signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return g.__krikbuzzCricScoreCache?.entries ?? [];
    const json = (await res.json()) as { status?: string; data?: CricScoreEntry[] };
    if (json.status !== 'success' || !Array.isArray(json.data)) {
      return g.__krikbuzzCricScoreCache?.entries ?? [];
    }
    g.__krikbuzzCricScoreCache = {
      expiresAt: now + CRICSCORE_TTL_MS,
      entries: json.data,
    };
    return json.data;
  } catch {
    return g.__krikbuzzCricScoreCache?.entries ?? [];
  }
}

function formatInningLabel(raw: string | undefined, idx: number): string {
  const cleaned = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return `Innings ${idx + 1}`;
  // Title-case raw CricketData strings like "bangladesh women Inning 1"
  return cleaned
    .replace(/\bInning\s+(\d+)\b/i, 'Innings $1')
    .replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

export async function fetchScorecardById(
  apiKey: string,
  cricApiId: string,
): Promise<NormalizedScorecard | null> {
  if (!g.__krikbuzzScorecardCache) {
    g.__krikbuzzScorecardCache = new Map();
  }
  const now = Date.now();
  const cached = g.__krikbuzzScorecardCache.get(cricApiId);
  if (cached && cached.expiresAt > now) {
    return cached.scorecard;
  }

  try {
    const res = await fetch(
      `https://api.cricapi.com/v1/match_scorecard?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(cricApiId)}`,
      { next: { revalidate: 900 }, signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      status?: string;
      data?: {
        id?: string;
        name?: string;
        status?: string;
        venue?: string;
        tossWinner?: string;
        tossChoice?: string;
        matchEnded?: boolean;
        score?: Array<{ r: number; w: number; o: number; inning: string }>;
        scorecard?: Array<{
          inning?: string;
          batting?: Array<{
            batsman?: { name?: string };
            ['dismissal-text']?: string;
            r?: number;
            b?: number;
            ['4s']?: number;
            ['6s']?: number;
            sr?: number;
          }>;
          bowling?: Array<{
            bowler?: { name?: string };
            o?: number | string;
            m?: number;
            r?: number;
            w?: number;
            eco?: number;
          }>;
          totals?: { R?: number; W?: number; O?: number | string };
        }>;
      };
    };
    if (json.status !== 'success' || !json.data) return null;
    const d = json.data;
    const scorecard: NormalizedScorecard = {
      id: d.id ?? cricApiId,
      name: d.name ?? 'Live Match',
      status: d.status ?? '',
      venue: d.venue ?? 'International Venue',
      toss:
        d.tossWinner && d.tossChoice
          ? `${d.tossWinner} won the toss and opted to ${d.tossChoice}`
          : null,
      score: d.score ?? [],
      innings: (d.scorecard ?? []).map((sc, idx) => ({
        inning: formatInningLabel(sc.inning, idx),
        batting: (sc.batting ?? []).map((b) => ({
          name: b.batsman?.name ?? 'Batter',
          dismissal: b['dismissal-text'] ?? 'not out',
          r: Number(b.r ?? 0),
          b: Number(b.b ?? 0),
          fours: Number(b['4s'] ?? 0),
          sixes: Number(b['6s'] ?? 0),
          sr: Number(b.sr ?? 0),
        })),
        bowling: (sc.bowling ?? []).map((bw) => ({
          name: bw.bowler?.name ?? 'Bowler',
          o: String(bw.o ?? '0'),
          m: Number(bw.m ?? 0),
          r: Number(bw.r ?? 0),
          w: Number(bw.w ?? 0),
          eco: Number(bw.eco ?? 0),
        })),
        totals: sc.totals
          ? {
              r: Number(sc.totals.R ?? 0),
              w: Number(sc.totals.W ?? 0),
              o: String(sc.totals.O ?? '0'),
            }
          : undefined,
      })),
    };

    const isDone =
      Boolean(d.matchEnded) ||
      /\bwon by\b|\bno result\b|\bmatch tied\b|\bdraw\b|\babandoned\b/i.test(d.status ?? '');
    g.__krikbuzzScorecardCache.set(cricApiId, {
      expiresAt: now + (isDone ? SCORECARD_DONE_TTL_MS : SCORECARD_LIVE_TTL_MS),
      scorecard,
    });
    return scorecard;
  } catch {
    return null;
  }
}

export async function fetchSquadById(
  apiKey: string,
  cricApiId: string,
): Promise<NormalizedSquad[]> {
  if (!g.__krikbuzzSquadCache) {
    g.__krikbuzzSquadCache = new Map();
  }
  const now = Date.now();
  const cached = g.__krikbuzzSquadCache.get(cricApiId);
  if (cached && cached.expiresAt > now) {
    return cached.squads;
  }

  try {
    const res = await fetch(
      `https://api.cricapi.com/v1/match_squad?apikey=${encodeURIComponent(apiKey)}&id=${encodeURIComponent(cricApiId)}`,
      { next: { revalidate: 7200 }, signal: AbortSignal.timeout(8000) },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: Array<{
        teamName: string;
        shortname?: string;
        players?: Array<{ id: string; name: string; role?: string }>;
      }>;
    };
    const squads: NormalizedSquad[] = (json.data ?? []).map((s) => ({
      teamName: s.teamName,
      shortName: (s.shortname ?? s.teamName.slice(0, 3)).toUpperCase(),
      players: (s.players ?? []).map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role ?? 'Player',
      })),
    }));
    if (squads.length > 0) {
      g.__krikbuzzSquadCache.set(cricApiId, {
        expiresAt: now + SQUAD_TTL_MS,
        squads,
      });
    }
    return squads;
  } catch {
    return [];
  }
}

export function buildMatchKey(match: Pick<MatchListItem, 'teamA' | 'teamB'>): string {
  const pair = [normalizeTeamKey(match.teamA.name), normalizeTeamKey(match.teamB.name)].sort();
  return pair.join('::');
}
