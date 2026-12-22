'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Bell,
  BellRing,
  Calendar,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Radio,
  Users,
  AlertCircle,
  ExternalLink,
} from 'lucide-react';
import type { MatchListItem, MatchStatus } from '@krikbuzz/shared';
import { api } from '@/lib/api';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { useToastStore } from '@/stores/toast-store';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type FilterKey = 'all' | 'live' | 'upcoming' | 'completed';

const REMIND_KEY = 'krikbuzz-reminders';

function formatKickoffIST(iso: string | null | undefined): string {
  if (!iso) return 'TBA IST';
  try {
    const dt = new Date(iso);
    const day = dt.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });
    const time = dt.toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    return `${day} · ${time.toUpperCase()} IST`;
  } catch {
    return 'TBA IST';
  }
}

function formatCountdown(iso: string | null | undefined, nowMs: number): string | null {
  if (!iso || nowMs === 0) return null;
  const diff = new Date(iso).getTime() - nowMs;
  if (!Number.isFinite(diff) || diff <= 0) return 'Starting soon';
  const hrs = Math.floor(diff / 3_600_000);
  const mins = Math.floor((diff % 3_600_000) / 60_000);
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    return `Starts in ${days}d ${hrs % 24}h`;
  }
  if (hrs > 0) return `Starts in ${hrs}h ${mins}m`;
  return `Starts in ${Math.max(1, mins)}m`;
}

function MatchCard({
  match,
  reminded,
  nowMs,
  onToggleRemind,
  onViewSquad,
}: {
  match: MatchListItem;
  reminded: boolean;
  nowMs: number;
  onToggleRemind: (m: MatchListItem) => void;
  onViewSquad?: (cricApiId: string) => void;
}) {
  const demoBucket = useLiveMatchStore((s) => (match.isDemo ? s.matches['demo'] : undefined));
  const isRealApi = match.id.startsWith('real:');
  const isRealRss = match.id.startsWith('rss:');
  const isReal = isRealApi || isRealRss;
  const rawRealId = isRealApi ? match.id.slice(5) : null;

  const liveInn =
    match.isDemo && demoBucket?.scoreboard
      ? demoBucket.scoreboard.innings.find(
          (i) => i.inningsNumber === demoBucket.scoreboard?.currentInningsNumber,
        ) ?? demoBucket.scoreboard.innings[0]
      : null;

  const inn1 = match.isDemo ? demoBucket?.scoreboard?.innings.find((i) => i.inningsNumber === 1) : null;
  const teamAScore =
    match.isDemo && demoBucket?.scoreboard
      ? inn1?.battingTeamId === match.teamA.id
        ? `${inn1.runs}/${inn1.wickets} (${inn1.overs})`
        : liveInn?.battingTeamId === match.teamA.id
          ? `${liveInn.runs}/${liveInn.wickets} (${liveInn.overs})`
          : 'Yet to bat'
      : null;
  const teamBScore =
    match.isDemo && demoBucket?.scoreboard
      ? liveInn?.battingTeamId === match.teamB.id
        ? `${liveInn.runs}/${liveInn.wickets} (${liveInn.overs})`
        : inn1?.battingTeamId === match.teamB.id
          ? `${inn1.runs}/${inn1.wickets} (${inn1.overs})`
          : 'Yet to bat'
      : null;

  const countdown = match.status === 'upcoming' ? formatCountdown(match.startedAt, nowMs) : null;

  return (
    <article
      className={cn(
        'group relative flex flex-col justify-between overflow-hidden rounded-[28px] border p-5 transition duration-200 hover:translate-y-[-2px]',
        match.status === 'live'
          ? 'border-[#FDE047]/65 bg-gradient-to-br from-[#FDE047]/15 via-[#161616] to-[#0A0A0A] shadow-glass'
          : match.status === 'upcoming'
            ? 'border-white/15 bg-gradient-to-br from-[#1A1A1A] to-[#0D0D0D]'
            : 'border-[#22C55E]/30 bg-gradient-to-br from-[#22C55E]/10 via-[#151515] to-[#0A0A0A]',
      )}
    >
      {/* Top Broadcast Metadata */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge
              variant={
                match.status === 'live'
                  ? isReal
                    ? 'success'
                    : 'cyber'
                  : match.status === 'upcoming'
                    ? 'info'
                    : 'success'
              }
            >
              {match.status === 'live' ? (
                <Radio className="h-3 w-3 animate-pulse" />
              ) : match.status === 'upcoming' ? (
                <Calendar className="h-3 w-3" />
              ) : (
                <CheckCircle2 className="h-3 w-3" />
              )}
              {match.status === 'live' ? (isReal ? 'REAL LIVE' : 'LIVE') : match.status}
            </Badge>
            {match.isDemo ? (
              <Badge variant="warning">Demo Sim</Badge>
            ) : match.sourceLabel ? (
              <Badge variant="glass">{match.sourceLabel}</Badge>
            ) : null}
          </div>
          <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[#A3A3A3]">
            {match.format}
          </span>
        </div>

        {/* Teams & Scores (Broadcast Stacked Rows) */}
        <div className="mt-4 space-y-2.5">
          {[
            { team: match.teamA, score: teamAScore, isBatting: liveInn?.battingTeamId === match.teamA.id },
            { team: match.teamB, score: teamBScore, isBatting: liveInn?.battingTeamId === match.teamB.id },
          ].map(({ team, score, isBatting }) => (
            <div key={team.id} className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-[11px] font-black text-[#0A0A0A] shadow-sm"
                  style={{
                    backgroundColor: team.primaryColor,
                    color: team.primaryColor.toLowerCase() === '#fde047' || team.primaryColor.toLowerCase() === '#facc15' ? '#0A0A0A' : '#FFFFFF',
                  }}
                >
                  {team.shortName}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-black tracking-tight text-white">
                    {team.name}
                    {isBatting && match.status === 'live' ? (
                      <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#FDE047]" />
                    ) : null}
                  </p>
                </div>
              </div>
              {score ? (
                <span
                  className={cn(
                    'tabular-nums shrink-0 text-sm font-black',
                    score === 'Yet to bat' ? 'text-[11px] font-semibold text-[#A3A3A3]' : 'text-[#FDE047]',
                  )}
                >
                  {score}
                </span>
              ) : null}
            </div>
          ))}
        </div>

        {/* Fallback summary score for real API / archive matches */}
        {!match.isDemo && match.summaryScore ? (
          <p className="tabular-nums mt-3 rounded-2xl bg-white/[0.06] px-3.5 py-2 text-xs font-extrabold text-[#FDE047]">
            {match.summaryScore}
          </p>
        ) : null}

        {/* Status / Venue / Kickoff Line */}
        <div className="mt-4 space-y-1 border-t border-white/10 pt-3">
          {match.status === 'live' && liveInn ? (
            <p className="text-xs font-bold text-[#FDE047]">
              CRR <span className="tabular-nums">{liveInn.runRate.toFixed(2)}</span>
              {liveInn.targetRuns && liveInn.runsNeeded !== null && liveInn.runsNeeded > 0
                ? ` · Need ${liveInn.runsNeeded} off ${liveInn.ballsRemaining} balls`
                : ` · Cycle #${demoBucket?.scoreboard?.cycle ?? match.currentCycle} streaming live`}
            </p>
          ) : match.status === 'upcoming' ? (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#BFDBFE]">
                {isRealRss ? 'Scheduled · ESPNcricinfo' : formatKickoffIST(match.startedAt)}
              </span>
              {!isRealRss && countdown ? (
                <span className="tabular-nums rounded-full bg-[#60A5FA]/15 px-2 py-0.5 text-[10px] font-black text-[#BFDBFE]">
                  {countdown}
                </span>
              ) : isRealRss ? (
                <span className="rounded-full bg-[#22C55E]/15 px-2 py-0.5 text-[10px] font-black text-[#86EFAC]">
                  Official Feed
                </span>
              ) : null}
            </div>
          ) : match.resultText ? (
            <p className="text-xs font-bold text-[#86EFAC]">{match.resultText}</p>
          ) : null}

          <p className="flex items-center gap-1.5 text-[11px] text-[#A3A3A3]">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="truncate">{match.venue}</span>
          </p>
        </div>
      </div>

      {/* Action Footer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        {match.status === 'live' ? (
          <>
            {isRealRss && match.externalUrl ? (
              <Button asChild size="sm" variant="cyber">
                <a href={match.externalUrl} target="_blank" rel="noopener noreferrer">
                  Live Scorecard <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
            ) : (
              <Button asChild size="sm" variant="cyber">
                <Link href={isRealApi ? '/matches' : `/matches/${encodeURIComponent(match.id)}`}>
                  Enter Live Arena <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
            )}
            {isRealApi && rawRealId && onViewSquad ? (
              <Button size="sm" variant="glass" onClick={() => onViewSquad(rawRealId)}>
                <Users className="h-3.5 w-3.5" /> Squads
              </Button>
            ) : (
              <Button asChild size="sm" variant="glass">
                <Link href="/chat">
                  <MessageSquare className="h-3.5 w-3.5" /> Chat
                </Link>
              </Button>
            )}
          </>
        ) : match.status === 'upcoming' ? (
          <>
            <button
              type="button"
              onClick={() => onToggleRemind(match)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[10px] font-black uppercase tracking-wider transition',
                reminded
                  ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                  : 'border-white/20 bg-white/[0.06] text-white/85 hover:border-[#FDE047]/60',
              )}
            >
              {reminded ? <BellRing className="h-3.5 w-3.5" /> : <Bell className="h-3.5 w-3.5" />}
              <span>{reminded ? 'Reminder Set' : 'Remind Me'}</span>
            </button>
            {isRealRss && match.externalUrl ? (
              <Button asChild size="sm" variant="glass">
                <a href={match.externalUrl} target="_blank" rel="noopener noreferrer">
                  Match Page <ExternalLink className="h-3 w-3" />
                </a>
              </Button>
            ) : (
              <Button asChild size="sm" variant="glass">
                <Link href={isRealApi ? '/matches' : `/matches/${encodeURIComponent(match.id)}`}>
                  Match Info <ArrowRight className="h-3 w-3" />
                </Link>
              </Button>
            )}
          </>
        ) : (
          <Button asChild size="sm" variant="glass" className="w-full">
            <Link href={`/matches/${encodeURIComponent(match.id)}`}>
              View Full Scorecard <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        )}
      </div>
    </article>
  );
}

export function T20ScoresHub({
  compact = false,
  heading = 'LIVE T20 SCORES & UPCOMING.',
  showSetupBanner = true,
}: {
  compact?: boolean;
  heading?: string;
  showSetupBanner?: boolean;
}) {
  const pushToast = useToastStore((s) => s.push);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [reminders, setReminders] = useState<string[]>([]);
  const [nowMs, setNowMs] = useState(0);
  const [squadMatchId, setSquadMatchId] = useState<string | null>(null);

  useEffect(() => {
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    try {
      const raw = window.localStorage.getItem(REMIND_KEY);
      if (raw) setReminders(JSON.parse(raw) as string[]);
    } catch {
      // ignore
    }
    return () => clearInterval(id);
  }, []);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['matches'],
    queryFn: () => api.listMatches(),
    refetchInterval: 15_000,
  });

  const squadQuery = useQuery({
    queryKey: ['real-squad', squadMatchId],
    queryFn: () => api.getRealSquad(squadMatchId!),
    enabled: Boolean(squadMatchId),
  });

  function toggleReminder(m: MatchListItem) {
    setReminders((prev) => {
      const exists = prev.includes(m.id);
      const next = exists ? prev.filter((id) => id !== m.id) : [...prev, m.id];
      try {
        window.localStorage.setItem(REMIND_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      pushToast({
        title: exists ? 'Reminder removed' : 'Matchday reminder saved!',
        description: exists ? m.name : `${m.name} · ${formatKickoffIST(m.startedAt)}`,
        variant: exists ? 'default' : 'success',
      });
      return next;
    });
  }

  const allMatches = data?.matches ?? [];
  // Prefer real live matches over demo simulation when viewing the landing hub
  const prioritized = compact
    ? [
        ...allMatches.filter((m) => (m.id.startsWith('rss:') || m.id.startsWith('real:')) && m.status === 'live'),
        ...allMatches.filter((m) => (m.id.startsWith('rss:') || m.id.startsWith('real:')) && m.status === 'upcoming'),
        ...allMatches.filter((m) => !m.id.startsWith('rss:') && !m.id.startsWith('real:')),
      ]
    : allMatches;
  const filtered = prioritized.filter((m) =>
    filter === 'all' ? true : m.status === (filter as MatchStatus),
  );
  const displayList = compact ? filtered.slice(0, 6) : filtered;
  const liveCount = allMatches.filter((m) => m.status === 'live').length;
  const upcomingCount = allMatches.filter((m) => m.status === 'upcoming').length;

  return (
    <section aria-label="Live T20 scores and upcoming matches" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            Broadcast Match Centre · IST
          </p>
          <h2 className="mt-1.5 text-3xl font-black uppercase tracking-tight text-white sm:text-4xl">
            {heading}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'all', label: `All (${allMatches.length})` },
              { key: 'live', label: `Live (${liveCount})` },
              { key: 'upcoming', label: `Upcoming (${upcomingCount})` },
              { key: 'completed', label: 'Results' },
            ] as const
          ).map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={cn(
                'rounded-full px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider transition',
                filter === f.key
                  ? 'bg-[#FDE047] text-[#0A0A0A]'
                  : 'border border-white/15 bg-white/[0.06] text-white/75 hover:text-white',
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {showSetupBanner && !isLoading && data?.realFeedSource === 'espncricinfo_rss' ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#22C55E]/40 bg-[#22C55E]/10 px-5 py-3 text-xs text-[#86EFAC]"
        >
          <div className="flex items-start gap-2.5">
            <Radio className="mt-0.5 h-4 w-4 shrink-0 animate-pulse text-[#22C55E]" />
            <span>
              <strong>Live Real Scores Active</strong> via official ESPNcricinfo public RSS feed
              (auto-refreshes every 2 min). Add{' '}
              <code className="rounded bg-black/40 px-1.5 py-0.5 text-[#FDE047]">CRICKETDATA_API_KEY</code>{' '}
              to also unlock full real-player squads &amp; ball-by-ball details.
            </span>
          </div>
          {compact ? (
            <Link
              href="/matches"
              className="shrink-0 text-[11px] font-black uppercase tracking-wider text-[#FDE047] hover:underline"
            >
              All Real Matches →
            </Link>
          ) : null}
        </div>
      ) : showSetupBanner && !isLoading && !data?.realFeedConfigured ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-5 py-3 text-xs text-[#FDE68A]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
            <span>
              Showing <strong>Demo Sim</strong> &amp; showcase fixtures. Public RSS feed is temporarily
              unreachable; add <code className="rounded bg-black/40 px-1.5 py-0.5 text-[#FDE047]">CRICKETDATA_API_KEY</code>{' '}
              to <code className="rounded bg-black/40 px-1.5 py-0.5">.env</code> for dedicated live scores &amp; squads.
            </span>
          </div>
          {compact ? (
            <Link
              href="/matches"
              className="shrink-0 text-[11px] font-black uppercase tracking-wider text-[#FDE047] hover:underline"
            >
              Full Schedule →
            </Link>
          ) : null}
        </div>
      ) : null}

      {isLoading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-60 rounded-[28px]" />
          <Skeleton className="h-60 rounded-[28px]" />
          <Skeleton className="h-60 rounded-[28px]" />
        </div>
      ) : isError ? (
        <div className="glass-panel-dark p-10 text-center">
          <p className="text-sm font-bold text-[#FCA5A5]">Failed to load match schedule.</p>
          <Button onClick={() => void refetch()} variant="glass" size="sm" className="mt-4">
            Retry
          </Button>
        </div>
      ) : displayList.length === 0 ? (
        <div className="glass-panel-dark p-10 text-center text-sm text-[#A3A3A3]">
          No matches in this filter right now.
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {displayList.map((m) => (
            <MatchCard
              key={m.id}
              match={m}
              reminded={reminders.includes(m.id)}
              nowMs={nowMs}
              onToggleRemind={toggleReminder}
              onViewSquad={setSquadMatchId}
            />
          ))}
        </div>
      )}

      {/* Official Live Squads Modal (for real API matches) */}
      {squadMatchId ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={() => setSquadMatchId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-[32px] border border-[#22C55E]/40 bg-[#141414] p-6 shadow-glass"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-black uppercase text-[#FDE047]">
                Official Live Squads
              </h3>
              <button
                type="button"
                onClick={() => setSquadMatchId(null)}
                className="rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white hover:bg-white/20"
              >
                Close
              </button>
            </div>
            {squadQuery.isLoading ? (
              <p className="mt-6 text-sm text-[#A3A3A3]">Loading squads…</p>
            ) : (squadQuery.data?.squads ?? []).length === 0 ? (
              <p className="mt-6 text-sm text-[#A3A3A3]">Squad list not published yet.</p>
            ) : (
              <div className="mt-5 grid gap-5 sm:grid-cols-2">
                {squadQuery.data!.squads.map((sq) => (
                  <div key={sq.teamName} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                    <p className="text-xs font-black uppercase tracking-wider text-[#86EFAC]">
                      {sq.teamName} ({sq.shortName})
                    </p>
                    <ul className="mt-3 space-y-1.5 text-xs">
                      {sq.players.map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-2 text-white">
                          <span className="font-semibold">{p.name}</span>
                          <span className="text-[10px] text-[#A3A3A3]">{p.role}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
