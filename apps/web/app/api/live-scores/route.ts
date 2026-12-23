import { NextResponse } from 'next/server';
import type { MatchListItem } from '@krikbuzz/shared';
import {
  cleanTeamLabel,
  findBestCricScoreMatch,
  getCricScoreIndex,
  getCricketDataApiKey,
  type CricScoreIndexResult,
  type CricScoreEntry,
} from '@/lib/cricscore-resolver';

export const dynamic = 'force-dynamic';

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
  MM: '#FDE047',
  BS: '#EF4444',
  DS: '#60A5FA',
  TOK: '#A855F7',
  AS: '#38BDF8',
  ST: '#22C55E',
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

function safeCricinfoUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const normalized = decodeXml(raw).replace(/^http:\/\//i, 'https://');
  try {
    const u = new URL(normalized);
    if (u.protocol !== 'https:') return null;
    if (
      u.hostname !== 'www.espncricinfo.com' &&
      u.hostname !== 'espncricinfo.com' &&
      u.hostname !== 'www.cricinfo.com' &&
      u.hostname !== 'cricinfo.com' &&
      u.hostname !== 'static.cricinfo.com' &&
      !u.hostname.endsWith('.espncricinfo.com')
    ) {
      return null;
    }
    return u.toString();
  } catch {
    return null;
  }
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
    Ireland: 'IRE',
    Zimbabwe: 'ZIM',
    Scotland: 'SCO',
    Netherlands: 'NED',
  };
  if (known[base]) return isWomen ? `${known[base]}-W` : known[base]!;
  const words = base.split(' ').filter(Boolean);
  if (words.length >= 2) {
    const initials = words.map((w) => w[0] ?? '').join('').slice(0, 3).toUpperCase();
    return isWomen ? `${initials}W` : initials;
  }
  return base.slice(0, 3).toUpperCase();
}

function splitTeamAndScore(segment: string): { team: string; score: string | null; batting: boolean } {
  const trimmed = segment.trim();
  const match = trimmed.match(/^(.+?)\s+(\d+(?:\/\d+)?(?:\s*&\s*\d+(?:\/\d+)?)?\s*\*?)$/);
  if (match) {
    const rawScore = match[2]!.trim();
    return {
      team: match[1]!.trim(),
      score: rawScore.replace(/\*$/, '').trim(),
      batting: rawScore.endsWith('*'),
    };
  }
  return { team: trimmed, score: null, batting: false };
}

function parseRssSafely(xml: string): { matches: MatchListItem[]; pubDate: string | null } {
  if (!xml || xml.length > 2_000_000 || /<!DOCTYPE|<!ENTITY/i.test(xml)) {
    return { matches: [], pubDate: null };
  }
  const pubRaw = xml.match(/<pubDate>([^<]{1,80})<\/pubDate>/i)?.[1];
  const pubMs = pubRaw ? Date.parse(pubRaw.trim()) : NaN;
  const pubDate = Number.isFinite(pubMs) ? new Date(pubMs).toISOString() : null;

  const items: MatchListItem[] = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
  for (const m of itemMatches) {
    if (items.length >= 40) break;
    const block = m[1] ?? '';
    const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1];
    if (!titleRaw) continue;
    const title = decodeXml(titleRaw);
    const link = safeCricinfoUrl(block.match(/<link>([\s\S]*?)<\/link>/i)?.[1]);
    const matchIdNum =
      link?.match(/match\/(\d+)\.html/i)?.[1] ??
      title.replace(/[^a-z0-9]+/gi, '-').toLowerCase();

    const parts = title.split(/\s+v\s+/i);
    if (parts.length !== 2) continue;

    const sideA = splitTeamAndScore(parts[0]!);
    const sideB = splitTeamAndScore(parts[1]!);
    const shortA = makeShortCode(sideA.team);
    const shortB = makeShortCode(sideB.team);
    const hasScores = Boolean(sideA.score || sideB.score);
    const summaryScore = hasScores
      ? `${shortA} ${sideA.score ?? 'Yet to bat'}${sideA.batting ? '*' : ''}  ·  ${shortB} ${sideB.score ?? 'Yet to bat'}${sideB.batting ? '*' : ''}`
      : null;

    const battingTeam = sideA.batting ? sideA.team : sideB.batting ? sideB.team : null;
    items.push({
      id: `rss:${matchIdNum}`,
      name: `${sideA.team} vs ${sideB.team}`,
      venue: 'Official ESPNcricinfo Live Feed',
      format:
        /women/i.test(title) && (sideA.score?.startsWith('3') || sideB.score?.startsWith('3'))
          ? 'ODI / INTL'
          : hasScores
            ? 'LIVE MATCH'
            : 'UPCOMING',
      status: hasScores ? 'live' : 'upcoming',
      currentCycle: 1,
      maxOvers: 20,
      lastSeq: 0,
      teamA: {
        id: `rss-ta-${matchIdNum}`,
        name: sideA.team,
        shortName: shortA,
        primaryColor: TEAM_COLORS[shortA] ?? '#FDE047',
        secondaryColor: '#0A0A0A',
      },
      teamB: {
        id: `rss-tb-${matchIdNum}`,
        name: sideB.team,
        shortName: shortB,
        primaryColor: TEAM_COLORS[shortB] ?? '#60A5FA',
        secondaryColor: '#0A0A0A',
      },
      summaryScore,
      resultText: battingTeam
        ? `${battingTeam} currently batting`
        : hasScores
          ? 'Live in progress'
          : 'Scheduled fixture',
      startedAt: pubDate,
      completedAt: null,
      isDemo: false,
      externalUrl: link,
      sourceLabel: 'ESPNcricinfo RSS',
      updatedAtLabel: pubDate,
    });
  }

  return { matches: items, pubDate };
}

function mapCricScoreToMatchItem(e: CricScoreEntry): MatchListItem {
  const tA = cleanTeamLabel(e.t1);
  const tB = cleanTeamLabel(e.t2);
  const shortA = tA.short || makeShortCode(tA.name);
  const shortB = tB.short || makeShortCode(tB.name);
  const scoreParts = [
    e.t1s ? `${shortA} ${e.t1s}` : null,
    e.t2s ? `${shortB} ${e.t2s}` : null,
  ].filter(Boolean);
  const status: MatchListItem['status'] =
    e.ms === 'live' ? 'live' : e.ms === 'result' ? 'completed' : 'upcoming';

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

export async function GET() {
  const apiKey = getCricketDataApiKey();

  // Fetch both official feeds in parallel:
  // - ESPNcricinfo RSS (keyless, 60s cache) gives ultra-fresh live scores + official external links
  // - CricketData.org /v1/cricScore (30m cache, 1 hit for 207 matches!) unlocks full real-player scorecards
  const [rssRes, cricRes] = await Promise.all([
    fetch(RSS_FEED_URL, {
      next: { revalidate: 60 },
      headers: { 'User-Agent': 'KrikbuzzLive/1.0 (+RSS-reader)' },
      signal: AbortSignal.timeout(7000),
    })
      .then(async (res) => (res.ok ? parseRssSafely(await res.text()) : { matches: [], pubDate: null }))
      .catch(() => ({ matches: [] as MatchListItem[], pubDate: null as string | null })),
    apiKey
      ? getCricScoreIndex(apiKey)
      : Promise.resolve({ entries: [] as CricScoreEntry[], reason: 'missing_key' } as CricScoreIndexResult),
  ]);
  const cricEntries = cricRes.entries;

  const promotedIds = new Set<string>();

  // Cross-match RSS fixtures with cricScore so every matched fixture gets full real-player batting/bowling tables!
  const enrichedRss: MatchListItem[] = rssRes.matches.map((m) => {
    if (cricEntries.length === 0) return m;
    const hit = findBestCricScoreMatch(cricEntries, {
      teamA: m.teamA.name,
      teamB: m.teamB.name,
      summaryScore: m.summaryScore,
    });
    if (!hit) return m;
    promotedIds.add(hit.id);

    const isResult = hit.ms === 'result';
    const mapped = mapCricScoreToMatchItem(hit);
    return {
      ...m,
      id: `real:${hit.id}`,
      venue: mapped.venue,
      format: mapped.format || m.format,
      status: isResult ? 'completed' : m.status,
      resultText: hit.status ?? m.resultText,
      summaryScore: mapped.summaryScore ?? m.summaryScore,
      sourceLabel: 'Live Scorecard',
      teamA: {
        ...m.teamA,
        logoUrl: mapped.teamA.logoUrl,
      },
      teamB: {
        ...m.teamB,
        logoUrl: mapped.teamB.logoUrl,
      },
    };
  });

  // Add non-duplicate matches from cricScore (prioritizing live, upcoming, and recent results)
  const extraFromApi = cricEntries
    .filter((e) => !promotedIds.has(e.id))
    .map(mapCricScoreToMatchItem);

  const liveExtras = extraFromApi.filter((m) => m.status === 'live').slice(0, 10);
  const upcomingExtras = extraFromApi.filter((m) => m.status === 'upcoming').slice(0, 6);
  const completedExtras = extraFromApi
    .filter((m) => m.status === 'completed' && m.summaryScore)
    .sort((a, b) => Date.parse(b.startedAt ?? '') - Date.parse(a.startedAt ?? ''))
    .slice(0, 12);

  const combined = [
    ...enrichedRss.filter((m) => m.status === 'live'),
    ...liveExtras,
    ...enrichedRss.filter((m) => m.status === 'upcoming'),
    ...upcomingExtras,
    ...enrichedRss.filter((m) => m.status === 'completed'),
    ...completedExtras,
  ];

  if (combined.length === 0) {
    return NextResponse.json(
      {
        matches: [],
        realFeedConfigured: Boolean(apiKey),
        realFeedSource: 'none',
        realFeedUpdatedAt: null,
        reason: cricRes.reason ?? 'upstream_error',
      },
      { status: 502, headers: { 'Cache-Control': 'no-store' } },
    );
  }

  const primarySource = cricEntries.length > 0 ? 'cricketdata_api' : 'espncricinfo_rss';
  const cacheHeader =
    cricEntries.length > 0
      ? 'public, s-maxage=300, stale-while-revalidate=1800'
      : 'public, s-maxage=60, stale-while-revalidate=300';

  return NextResponse.json(
    {
      matches: combined,
      realFeedConfigured: true,
      realFeedSource: primarySource,
      realFeedUpdatedAt: rssRes.pubDate ?? new Date().toISOString(),
      showOnlyReal: true,
      source: primarySource,
      scorecardProviderConfigured: Boolean(apiKey),
      reason: cricEntries.length === 0 ? cricRes.reason : undefined,
      hitsToday: cricRes.hitsToday,
      hitsLimit: cricRes.hitsLimit,
    },
    { headers: { 'Cache-Control': cacheHeader } },
  );
}
