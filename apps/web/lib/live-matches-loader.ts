import type { MatchListItem } from '@krikbuzz/shared';
import {
  cleanTeamLabel,
  findBestCricScoreMatch,
  getCricScoreIndex,
  getCricketDataApiKey,
  type CricScoreEntry,
} from './cricscore-resolver';

const RSS_FEED_URL = 'https://static.cricinfo.com/rss/livescores.xml';

const TEAM_COLORS: Record<string, string> = {
  IND: '#3B82F6',
  'IND-W': '#3B82F6',
  INDW: '#3B82F6',
  SL: '#1D4ED8',
  AUS: '#FACC15',
  'AUS-W': '#FACC15',
  AUSW: '#FACC15',
  SA: '#16A34A',
  'SA-W': '#16A34A',
  ENG: '#EF4444',
  'ENG-W': '#EF4444',
  PAK: '#15803D',
  NZ: '#171717',
  'NZ-W': '#171717',
  NZW: '#171717',
  BAN: '#059669',
  'BAN-W': '#059669',
  BANW: '#059669',
  WI: '#7F1D1D',
  AFG: '#2563EB',
};

function decodeXml(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function makeShortCode(teamName: string): string {
  const clean = teamName.replace(/\s+/g, ' ').trim();
  const isWomen = /\bWomen\b/i.test(clean);
  const base = clean.replace(/\bWomen\b/i, '').trim();
  const known: Record<string, string> = {
    India: 'IND',
    'South Africa': 'SA',
    'Sri Lanka': 'SL',
    Australia: 'AUS',
    England: 'ENG',
    Pakistan: 'PAK',
    'New Zealand': 'NZ',
    Bangladesh: 'BAN',
    'West Indies': 'WI',
    Afghanistan: 'AFG',
  };
  if (known[base]) return isWomen ? `${known[base]}-W` : known[base]!;
  const words = base.split(' ').filter(Boolean);
  if (words.length >= 2) {
    return words.map((w) => w[0] ?? '').join('').slice(0, 3).toUpperCase();
  }
  return base.slice(0, 3).toUpperCase();
}

function splitTeamAndScore(segment: string): { team: string; score: string | null; batting: boolean } {
  const trimmed = segment.trim();
  const match = trimmed.match(/^(.+?)\s+(\d+(?:\/\d+)?(?:\s*&\s*\d+(?:\/\d+)?)?\s*\*?)$/);
  if (match) {
    const rawScore = match[2]!.trim();
    return { team: match[1]!.trim(), score: rawScore.replace(/\*$/, '').trim(), batting: rawScore.endsWith('*') };
  }
  return { team: trimmed, score: null, batting: false };
}

function mapCricScoreItem(e: CricScoreEntry): MatchListItem {
  const tA = cleanTeamLabel(e.t1);
  const tB = cleanTeamLabel(e.t2);
  const shortA = tA.short || makeShortCode(tA.name);
  const shortB = tB.short || makeShortCode(tB.name);
  const scoreParts = [e.t1s ? `${shortA} ${e.t1s}` : null, e.t2s ? `${shortB} ${e.t2s}` : null].filter(Boolean);
  const status: MatchListItem['status'] = e.ms === 'live' ? 'live' : e.ms === 'result' ? 'completed' : 'upcoming';
  return {
    id: `real:${e.id}`,
    name: `${tA.name} vs ${tB.name}`,
    venue: e.series ?? 'International Venue',
    format: (e.matchType ?? 'MATCH').toUpperCase(),
    status,
    currentCycle: 1,
    maxOvers: e.matchType === 't20' ? 20 : e.matchType === 'odi' ? 50 : 90,
    lastSeq: 0,
    teamA: {
      id: `real-ta-${e.id}`,
      name: tA.name,
      shortName: shortA,
      primaryColor: TEAM_COLORS[shortA] ?? '#FDE047',
      secondaryColor: '#0A0A0A',
      logoUrl: e.t1img ?? null,
    },
    teamB: {
      id: `real-tb-${e.id}`,
      name: tB.name,
      shortName: shortB,
      primaryColor: TEAM_COLORS[shortB] ?? '#60A5FA',
      secondaryColor: '#0A0A0A',
      logoUrl: e.t2img ?? null,
    },
    summaryScore: scoreParts.length > 0 ? scoreParts.join('  ·  ') : null,
    resultText: e.status ?? null,
    startedAt: e.dateTimeGMT ?? null,
    completedAt: status === 'completed' ? e.dateTimeGMT ?? null : null,
    isDemo: false,
    sourceLabel: 'Live Scorecard',
    updatedAtLabel: new Date().toISOString(),
  };
}

export async function loadLiveMatchesForSsr(): Promise<{
  matches: MatchListItem[];
  source: 'cricketdata_api' | 'espncricinfo_rss' | 'none';
  updatedAt: string | null;
}> {
  const apiKey = getCricketDataApiKey();
  try {
    const [rssItems, cricRes] = await Promise.all([
      fetch(RSS_FEED_URL, {
        next: { revalidate: 60 },
        headers: { 'User-Agent': 'KrikbuzzLive/1.0 (+RSS-reader)' },
        signal: AbortSignal.timeout(3500),
      })
        .then(async (res) => {
          if (!res.ok) return [] as MatchListItem[];
          const xml = await res.text();
          if (xml.length > 2_000_000 || /<!DOCTYPE|<!ENTITY/i.test(xml)) return [] as MatchListItem[];
          const out: MatchListItem[] = [];
          for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
            if (out.length >= 16) break;
            const block = m[1] ?? '';
            const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1];
            if (!titleRaw) continue;
            const title = decodeXml(titleRaw);
            const parts = title.split(/\s+v\s+/i);
            if (parts.length !== 2) continue;
            const sideA = splitTeamAndScore(parts[0]!);
            const sideB = splitTeamAndScore(parts[1]!);
            const shortA = makeShortCode(sideA.team);
            const shortB = makeShortCode(sideB.team);
            const hasScores = Boolean(sideA.score || sideB.score);
            const linkRaw = block.match(/<link>([\s\S]*?)<\/link>/i)?.[1];
            const link = linkRaw ? decodeXml(linkRaw).replace(/^http:\/\//i, 'https://') : null;
            const idNum = link?.match(/match\/(\d+)\.html/i)?.[1] ?? title.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
            out.push({
              id: `rss:${idNum}`,
              name: `${sideA.team} vs ${sideB.team}`,
              venue: 'Official ESPNcricinfo Live Feed',
              format: hasScores ? 'LIVE MATCH' : 'UPCOMING',
              status: hasScores ? 'live' : 'upcoming',
              currentCycle: 1,
              maxOvers: 20,
              lastSeq: 0,
              teamA: {
                id: `rss-ta-${idNum}`,
                name: sideA.team,
                shortName: shortA,
                primaryColor: TEAM_COLORS[shortA] ?? '#FDE047',
                secondaryColor: '#0A0A0A',
              },
              teamB: {
                id: `rss-tb-${idNum}`,
                name: sideB.team,
                shortName: shortB,
                primaryColor: TEAM_COLORS[shortB] ?? '#60A5FA',
                secondaryColor: '#0A0A0A',
              },
              summaryScore: hasScores
                ? `${shortA} ${sideA.score ?? 'Yet to bat'}${sideA.batting ? '*' : ''}  ·  ${shortB} ${sideB.score ?? 'Yet to bat'}${sideB.batting ? '*' : ''}`
                : null,
              resultText: hasScores ? 'Live in progress' : 'Scheduled fixture',
              startedAt: null,
              completedAt: null,
              isDemo: false,
              externalUrl: link,
              sourceLabel: 'ESPNcricinfo RSS',
            });
          }
          return out;
        })
        .catch(() => [] as MatchListItem[]),
      apiKey ? getCricScoreIndex(apiKey) : Promise.resolve({ entries: [] as CricScoreEntry[] }),
    ]);

    const cricEntries = cricRes.entries;
    const promoted = new Set<string>();
    const enrichedRss = rssItems.map((m) => {
      const hit = cricEntries.length
        ? findBestCricScoreMatch(cricEntries, { teamA: m.teamA.name, teamB: m.teamB.name, summaryScore: m.summaryScore })
        : null;
      if (!hit) return m;
      promoted.add(hit.id);
      const mapped = mapCricScoreItem(hit);
      return {
        ...m,
        id: `real:${hit.id}`,
        venue: mapped.venue,
        format: mapped.format || m.format,
        status: hit.ms === 'result' ? ('completed' as const) : m.status,
        summaryScore: mapped.summaryScore ?? m.summaryScore,
        resultText: hit.status ?? m.resultText,
        sourceLabel: 'Live Scorecard',
      };
    });

    const extras = cricEntries.filter((e) => !promoted.has(e.id)).map(mapCricScoreItem);
    const combined = [
      ...enrichedRss.filter((m) => m.status === 'live'),
      ...extras.filter((m) => m.status === 'live').slice(0, 6),
      ...enrichedRss.filter((m) => m.status === 'upcoming'),
      ...extras.filter((m) => m.status === 'upcoming').slice(0, 6),
      ...enrichedRss.filter((m) => m.status === 'completed'),
      ...extras.filter((m) => m.status === 'completed' && m.summaryScore).slice(0, 8),
    ];
    if (combined.length === 0) return { matches: [], source: 'none', updatedAt: null };
    return {
      matches: combined,
      source: cricEntries.length > 0 ? 'cricketdata_api' : 'espncricinfo_rss',
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return { matches: [], source: 'none', updatedAt: null };
  }
}
