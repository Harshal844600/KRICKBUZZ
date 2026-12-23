import { NextResponse } from 'next/server';
import type { MatchListItem } from '@krikbuzz/shared';

export const revalidate = 60;

const RSS_FEED_URL = 'https://static.cricinfo.com/rss/livescores.xml';

const TEAM_COLORS: Record<string, string> = {
  IND: '#3B82F6',
  'IND-W': '#3B82F6',
  SL: '#1D4ED8',
  AUS: '#FACC15',
  'AUS-W': '#FACC15',
  SA: '#16A34A',
  'SA-W': '#16A34A',
  ENG: '#EF4444',
  'ENG-W': '#EF4444',
  PAK: '#15803D',
  NZ: '#171717',
  'NZ-W': '#171717',
  BAN: '#059669',
  'BAN-W': '#059669',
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

async function fetchCricketDataMatches(apiKey: string): Promise<MatchListItem[]> {
  try {
    const res = await fetch(
      `https://api.cricapi.com/v1/currentMatches?apikey=${encodeURIComponent(apiKey)}&offset=0`,
      { next: { revalidate: 1200 }, signal: AbortSignal.timeout(7000) },
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      status?: string;
      data?: Array<{
        id: string;
        name: string;
        matchType?: string;
        status?: string;
        venue?: string;
        dateTimeGMT?: string;
        teams?: string[];
        teamInfo?: Array<{ name: string; shortname?: string; img?: string }>;
        score?: Array<{ r: number; w: number; o: number; inning: string }>;
        matchStarted?: boolean;
        matchEnded?: boolean;
      }>;
    };
    if (json.status !== 'success' || !Array.isArray(json.data)) return [];
    return json.data.slice(0, 15).map((m) => {
      const tAName = m.teamInfo?.[0]?.name ?? m.teams?.[0] ?? 'Team A';
      const tBName = m.teamInfo?.[1]?.name ?? m.teams?.[1] ?? 'Team B';
      const tAShort = (m.teamInfo?.[0]?.shortname ?? makeShortCode(tAName)).toUpperCase();
      const tBShort = (m.teamInfo?.[1]?.shortname ?? makeShortCode(tBName)).toUpperCase();
      const summaryScore =
        Array.isArray(m.score) && m.score.length > 0
          ? m.score.map((s) => `${s.r}/${s.w} (${s.o})`).join(' · ')
          : null;
      const status: MatchListItem['status'] = m.matchEnded
        ? 'completed'
        : m.matchStarted
          ? 'live'
          : 'upcoming';
      return {
        id: `real:${m.id}`,
        name: m.name,
        venue: m.venue ?? 'International Venue',
        format: (m.matchType ?? 'T20').toUpperCase(),
        status,
        currentCycle: 1,
        maxOvers: m.matchType === 't20' ? 20 : m.matchType === 'odi' ? 50 : 90,
        lastSeq: 0,
        teamA: {
          id: `real-ta-${m.id}`,
          name: tAName,
          shortName: tAShort,
          primaryColor: TEAM_COLORS[tAShort] ?? '#FDE047',
          secondaryColor: '#0A0A0A',
          logoUrl: m.teamInfo?.[0]?.img ?? null,
        },
        teamB: {
          id: `real-tb-${m.id}`,
          name: tBName,
          shortName: tBShort,
          primaryColor: TEAM_COLORS[tBShort] ?? '#60A5FA',
          secondaryColor: '#0A0A0A',
          logoUrl: m.teamInfo?.[1]?.img ?? null,
        },
        summaryScore,
        resultText: m.status ?? null,
        startedAt: m.dateTimeGMT ?? null,
        completedAt: m.matchEnded ? m.dateTimeGMT ?? null : null,
        isDemo: false,
        sourceLabel: 'CricketData API',
        updatedAtLabel: new Date().toISOString(),
      };
    });
  } catch {
    return [];
  }
}

export async function GET() {
  const apiKey = process.env.CRICKETDATA_API_KEY?.trim();

  // Fetch both official feeds in parallel:
  // - ESPNcricinfo RSS (keyless, 60s cache) keeps truly live in-progress scores ultra fresh
  // - CricketData.org API (20m cache protecting 100 hits/day free tier) unlocks real-player scorecards & squads
  const [rssRes, apiMatches] = await Promise.all([
    fetch(RSS_FEED_URL, {
      next: { revalidate: 60 },
      headers: { 'User-Agent': 'KrikbuzzLive/1.0 (+RSS-reader)' },
      signal: AbortSignal.timeout(7000),
    })
      .then(async (res) => (res.ok ? parseRssSafely(await res.text()) : { matches: [], pubDate: null }))
      .catch(() => ({ matches: [] as MatchListItem[], pubDate: null as string | null })),
    apiKey ? fetchCricketDataMatches(apiKey) : Promise.resolve([] as MatchListItem[]),
  ]);

  const combined = [
    ...apiMatches.filter((m) => m.status === 'live'),
    ...rssRes.matches.filter((m) => m.status === 'live'),
    ...apiMatches.filter((m) => m.status === 'upcoming'),
    ...rssRes.matches.filter((m) => m.status === 'upcoming'),
    ...apiMatches.filter((m) => m.status === 'completed'),
  ];

  if (combined.length === 0) {
    return NextResponse.json(
      { matches: [], realFeedConfigured: false, realFeedSource: 'none', realFeedUpdatedAt: null },
      { status: 502 },
    );
  }

  const primarySource =
    apiMatches.length > 0 && rssRes.matches.length > 0
      ? 'cricketdata_api'
      : apiMatches.length > 0
        ? 'cricketdata_api'
        : 'espncricinfo_rss';

  return NextResponse.json({
    matches: combined,
    realFeedConfigured: true,
    realFeedSource: primarySource,
    realFeedUpdatedAt: rssRes.pubDate ?? new Date().toISOString(),
    showOnlyReal: true,
    source: primarySource,
  });
}
