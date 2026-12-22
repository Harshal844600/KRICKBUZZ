import { NextResponse } from 'next/server';
import type { MatchListItem } from '@krikbuzz/shared';

export const revalidate = 120; // Respects ESPNcricinfo RSS <ttl>2</ttl>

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

export async function GET() {
  try {
    const res = await fetch(RSS_FEED_URL, {
      next: { revalidate: 120 },
      headers: { 'User-Agent': 'KrikbuzzLive/1.0 (+RSS-reader)' },
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) {
      return NextResponse.json(
        { matches: [], realFeedConfigured: false, realFeedSource: 'none', realFeedUpdatedAt: null },
        { status: 502 },
      );
    }
    const xml = await res.text();
    const { matches, pubDate } = parseRssSafely(xml);
    return NextResponse.json({
      matches,
      realFeedConfigured: matches.length > 0,
      realFeedSource: matches.length > 0 ? 'espncricinfo_rss' : 'none',
      realFeedUpdatedAt: pubDate,
      showOnlyReal: true,
      source: 'espncricinfo_rss',
    });
  } catch {
    return NextResponse.json(
      { matches: [], realFeedConfigured: false, realFeedSource: 'none', realFeedUpdatedAt: null },
      { status: 502 },
    );
  }
}
