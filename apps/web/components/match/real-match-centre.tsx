'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ClipboardList,
  Clock,
  ExternalLink,
  Flame,
  Gamepad2,
  Loader2,
  MapPin,
  MessageSquare,
  Radio,
  RefreshCw,
  TrendingUp,
  Users,
} from 'lucide-react';
import { api } from '@/lib/api';
import { computeRealMatchInsight } from '@/lib/real-match-utils';
import { formatIST } from '@/lib/india-cricket';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type DetailTab = 'overview' | 'scorecard' | 'squads' | 'timeline';

interface ScoreDeltaEntry {
  key: string;
  timestamp: string;
  summary: string;
  note: string;
}

const POLL_SECONDS = 30;

function WicketStumpsMeter({ wickets, label }: { wickets: number; label: string }) {
  const inHand = Math.max(0, 10 - wickets);
  return (
    <div className="mt-3">
      <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
        <span>{label} Wickets in Hand</span>
        <span className="tabular-nums text-white">{inHand}/10</span>
      </div>
      <div className="mt-1.5 flex gap-1" aria-label={`${inHand} wickets remaining`}>
        {Array.from({ length: 10 }, (_, i) => {
          const fallen = i < wickets;
          return (
            <span
              key={i}
              className={cn(
                'h-2.5 flex-1 rounded-sm transition-colors',
                fallen ? 'bg-[#EF4444]' : 'bg-[#22C55E]/70',
              )}
            />
          );
        })}
      </div>
    </div>
  );
}

export function RealMatchCentre({ matchId }: { matchId: string }) {
  const isRealApi = matchId.startsWith('real:');
  const isRealRss = matchId.startsWith('rss:');
  const canLoadStats = isRealApi || isRealRss;

  const [tab, setTab] = useState<DetailTab>('overview');
  const [countdown, setCountdown] = useState(POLL_SECONDS);
  const [timeline, setTimeline] = useState<ScoreDeltaEntry[]>([]);
  const [innTab, setInnTab] = useState(0);

  const matchesQuery = useQuery({
    queryKey: ['matches'],
    queryFn: () => api.listMatches(),
    refetchInterval: POLL_SECONDS * 1000,
  });

  const scorecardQuery = useQuery({
    queryKey: ['real-scorecard', matchId],
    queryFn: () => api.getRealScorecard(matchId),
    enabled: canLoadStats,
    staleTime: 10 * 60_000,
    refetchInterval: 10 * 60_000,
  });

  const squadQuery = useQuery({
    queryKey: ['real-squad', matchId],
    queryFn: () => api.getRealSquad(matchId),
    enabled: canLoadStats && tab === 'squads',
  });

  const match = matchesQuery.data?.matches.find((m) => m.id === matchId) ?? null;
  const insight = match ? computeRealMatchInsight(match) : null;

  // Countdown tick toward next automatic sync
  useEffect(() => {
    setCountdown(POLL_SECONDS);
    const id = setInterval(() => {
      setCountdown((c) => (c <= 1 ? POLL_SECONDS : c - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [matchesQuery.dataUpdatedAt]);

  // Persist genuine real score updates detected across polls
  useEffect(() => {
    if (!match?.summaryScore) return;
    const storageKey = `krikbuzz-timeline:${matchId}`;
    let existing: ScoreDeltaEntry[] = [];
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) existing = JSON.parse(raw) as ScoreDeltaEntry[];
    } catch {
      existing = [];
    }

    const latest = existing[0];
    if (!latest || latest.summary !== match.summaryScore) {
      const entry: ScoreDeltaEntry = {
        key: `${Date.now()}`,
        timestamp: new Date().toISOString(),
        summary: match.summaryScore,
        note: latest ? 'Score updated from live feed' : 'Initial live score captured',
      };
      const updated = [entry, ...existing].slice(0, 20);
      setTimeline(updated);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(updated));
      } catch {
        // ignore quota errors
      }
    } else {
      setTimeline(existing);
    }
  }, [matchId, match?.summaryScore]);

  async function refreshNow() {
    setCountdown(POLL_SECONDS);
    await Promise.all([
      matchesQuery.refetch(),
      canLoadStats ? scorecardQuery.refetch() : Promise.resolve(),
    ]);
  }

  if (matchesQuery.isLoading) {
    return (
      <div className="mx-auto flex min-h-[70dvh] max-w-3xl items-center justify-center px-4 pb-28 pt-28 md:px-6 md:pt-36">
        <div className="w-full rounded-[32px] border border-[#FDE047]/35 bg-[#141414] p-8 text-center shadow-glass">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FDE047] text-[#0A0A0A]">
            <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
          </span>
          <p className="mt-4 text-[11px] font-black uppercase tracking-[0.18em] text-[#FDE047]">
            Real-Time Match Centre
          </p>
          <h1 className="mt-1.5 text-2xl font-black uppercase tracking-tight text-white">
            Loading live match details…
          </h1>
          <p className="mt-2 text-xs text-[#A3A3A3]">
            Fetching the latest score, equation, and scorecard from our live cricket feed.
          </p>
        </div>
      </div>
    );
  }

  if (!match || !insight) {
    return (
      <div className="mx-auto max-w-3xl px-4 pb-28 pt-32 text-center md:px-6 md:pt-40">
        <div className="glass-panel-dark p-8 sm:p-10">
          <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#FDE047]">
            Live Feed Sync
          </p>
          <h1 className="mt-2 text-2xl font-black uppercase text-white sm:text-3xl">
            Match not in active feed right now.
          </h1>
          <p className="mt-2 text-sm text-[#A3A3A3]">
            This fixture may have concluded or been rotated out of the live RSS window.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button asChild size="md">
              <Link href="/matches">Browse Live Matches</Link>
            </Button>
            <Button asChild variant="glass" size="md">
              <Link href="/live">Try Live Ball-by-Ball Arena</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-28 pt-28 sm:space-y-6 md:px-6 md:pt-36">
      {/* Top Breadcrumb + Live Sync Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/matches"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-white/85 hover:border-[#FDE047]/60 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> All Matches
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <span className="tabular-nums inline-flex items-center gap-1.5 rounded-full border border-[#22C55E]/35 bg-[#22C55E]/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#86EFAC]">
            <Clock className="h-3 w-3" /> Next sync {countdown}s
          </span>
          <button
            type="button"
            onClick={() => void refreshNow()}
            disabled={matchesQuery.isFetching}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#FDE047] px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#0A0A0A] transition hover:bg-[#FEF08A] disabled:opacity-60"
          >
            <RefreshCw className={cn('h-3 w-3', matchesQuery.isFetching ? 'animate-spin' : '')} />
            Refresh
          </button>
        </div>
      </div>

      {/* Dominant Broadcast Scoreboard */}
      <section
        aria-label="Real-time match scoreboard"
        className="relative w-full min-w-0 overflow-hidden rounded-[32px] border border-[#FDE047]/40 bg-gradient-to-br from-[#191919] via-[#111111] to-[#0A0A0A] p-5 shadow-glass sm:p-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#FDE047]/15 blur-3xl"
        />

        <div className="relative flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={match.status === 'live' ? 'cyber' : 'info'}>
              <Radio className={cn('h-3 w-3', match.status === 'live' ? 'animate-pulse' : '')} />
              {match.status === 'live' ? 'REAL LIVE' : match.status.toUpperCase()}
            </Badge>
            <Badge variant="glass">{match.format}</Badge>
            {match.sourceLabel ? <Badge variant="success">{match.sourceLabel}</Badge> : null}
          </div>

          {insight.pressureLabel ? (
            <span
              className="inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-wider"
              style={{
                borderColor: `${insight.pressureColor}66`,
                backgroundColor: `${insight.pressureColor}1A`,
                color: insight.pressureColor,
              }}
            >
              <Flame className="h-3 w-3" />
              {insight.pressureLabel}
            </span>
          ) : null}
        </div>

        <h1 className="relative mt-4 text-2xl font-black uppercase tracking-tight text-white sm:text-3xl md:text-4xl">
          {match.name}
        </h1>
        <p className="relative mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#A3A3A3]">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-[#FDE047]" />
            {match.venue}
          </span>
          {matchesQuery.data?.realFeedUpdatedAt ? (
            <span className="tabular-nums">
              Feed time: {formatIST(matchesQuery.data.realFeedUpdatedAt)}
            </span>
          ) : null}
        </p>

        {/* Team-by-Team Score Cards + Stump Meters */}
        {insight.sides.length > 0 ? (
          <div className="relative mt-6 grid gap-4 md:grid-cols-2">
            {insight.sides.map((s) => (
              <div
                key={s.label}
                className={cn(
                  'rounded-3xl border p-5 transition',
                  s.batting
                    ? 'border-[#FDE047]/60 bg-[#FDE047]/10'
                    : 'border-white/15 bg-white/[0.04]',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-[0.16em] text-white">
                    {s.label}
                  </span>
                  {s.batting ? (
                    <span className="rounded-full bg-[#FDE047] px-2.5 py-0.5 text-[9px] font-black uppercase text-[#0A0A0A]">
                      ● Batting
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold uppercase text-[#A3A3A3]">
                      Posted
                    </span>
                  )}
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="tabular-nums text-5xl font-black text-white sm:text-6xl">
                    {s.runs}
                    <span className="text-[#FDE047]">/{s.wickets}</span>
                  </span>
                  {s.overs ? (
                    <span className="tabular-nums text-base font-bold text-[#A3A3A3]">
                      ({s.overs} ov)
                    </span>
                  ) : null}
                </div>
                <WicketStumpsMeter wickets={s.wickets} label={s.label} />
              </div>
            ))}
          </div>
        ) : (
          <div className="relative mt-6 rounded-3xl border border-dashed border-white/20 bg-white/[0.04] p-6 text-center">
            <p className="text-sm font-black uppercase text-[#FDE047]">Fixture Scheduled</p>
            <p className="mt-1 text-xs text-[#A3A3A3]">
              Live scores, chase equation, and updates will appear here automatically once play begins.
            </p>
          </div>
        )}

        {/* Live Equation & Chase Progress Bar */}
        {insight.equation ? (
          <div className="relative mt-5 rounded-2xl border border-white/15 bg-white/[0.05] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-black uppercase tracking-wide text-[#FDE047] sm:text-sm">
                {insight.equation}
              </p>
              {insight.chasePct !== null ? (
                <span className="tabular-nums text-xs font-black text-white">
                  {insight.chasePct}% of target
                </span>
              ) : null}
            </div>
            {insight.chasePct !== null ? (
              <div className="mt-2.5 h-3 w-full overflow-hidden rounded-full bg-white/10">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${insight.chasePct}%` }}
                  transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    'h-full rounded-full',
                    insight.pressureLabel === 'Target Reached'
                      ? 'bg-[#22C55E]'
                      : insight.pressureLabel === 'Thriller'
                        ? 'bg-gradient-to-r from-[#F97316] to-[#EF4444]'
                        : 'bg-gradient-to-r from-[#F97316] via-[#FDE047] to-[#22C55E]',
                  )}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Action Strip */}
        <div className="relative mt-5 flex flex-wrap gap-2.5">
          {match.externalUrl ? (
            <Button asChild size="sm">
              <a href={match.externalUrl} target="_blank" rel="noopener noreferrer">
                Official Ball-by-Ball <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          ) : null}
          <Button asChild size="sm" variant="glass">
            <Link href="/chat">
              <MessageSquare className="h-3.5 w-3.5" /> Fan Chat
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/play">
              <Gamepad2 className="h-3.5 w-3.5" /> Super Over Arcade
            </Link>
          </Button>
        </div>
      </section>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Real match details sections"
        className="no-scrollbar flex w-full snap-x items-center gap-1.5 overflow-x-auto rounded-full border border-white/15 bg-white/[0.06] p-1.5"
      >
        {(
          [
            { key: 'overview', label: 'Match Pulse', icon: TrendingUp },
            { key: 'scorecard', label: 'Scorecard', icon: ClipboardList },
            { key: 'squads', label: 'Squads', icon: Users },
            { key: 'timeline', label: `Updates (${timeline.length})`, icon: Radio },
          ] as const
        ).map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={cn(
              'inline-flex min-h-[38px] shrink-0 snap-start items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider transition',
              tab === key
                ? 'bg-[#FDE047] text-[#0A0A0A]'
                : 'text-white/75 hover:bg-white/10 hover:text-white',
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <AnimatePresence mode="wait">
        {tab === 'overview' ? (
          <motion.section
            key="overview"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="grid gap-4 md:grid-cols-2"
          >
            <div className="glass-panel-dark p-6">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#FDE047]">
                Verified Live Snapshot
              </p>
              <dl className="mt-4 space-y-3 text-xs">
                <div className="flex justify-between gap-2 border-b border-white/10 pb-2">
                  <dt className="text-[#A3A3A3]">Match Status</dt>
                  <dd className="font-bold text-white">{match.resultText ?? match.status}</dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-white/10 pb-2">
                  <dt className="text-[#A3A3A3]">Data Source</dt>
                  <dd className="font-bold text-[#86EFAC]">{match.sourceLabel ?? 'Live Feed'}</dd>
                </div>
                <div className="flex justify-between gap-2 border-b border-white/10 pb-2">
                  <dt className="text-[#A3A3A3]">Format</dt>
                  <dd className="font-bold text-white">{match.format}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#A3A3A3]">Auto-Refresh</dt>
                  <dd className="tabular-nums font-bold text-[#FDE047]">Every {POLL_SECONDS}s</dd>
                </div>
              </dl>
            </div>

            <div className="glass-panel-dark p-6">
              <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#FDE047]">
                Full Player Stats &amp; Squads
              </p>
              {scorecardQuery.data?.scorecard?.innings.length ? (
                <>
                  <p className="mt-3 text-sm text-white/85">
                    Verified batting tables, bowling figures, and match status are live for this fixture. Switch to the <strong className="text-[#FDE047]">Scorecard</strong> or <strong className="text-[#FDE047]">Squads</strong> tab to explore every player.
                  </p>
                  <Button size="sm" className="mt-4" onClick={() => setTab('scorecard')}>
                    <ClipboardList className="h-3.5 w-3.5" /> Open Full Scorecard
                  </Button>
                </>
              ) : (
                <>
                  <p className="mt-3 text-xs leading-relaxed text-[#A3A3A3]">
                    {scorecardQuery.isLoading
                      ? 'Syncing live batting and bowling figures for this fixture…'
                      : 'Verified team scores, wickets in hand, and chase status are live above. Individual batting & bowling tables appear automatically as soon as the official scorecard is published.'}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button size="sm" variant="glass" onClick={() => setTab('scorecard')}>
                      Check Scorecard
                    </Button>
                    {match.externalUrl ? (
                      <Button asChild size="sm" variant="outline">
                        <a href={match.externalUrl} target="_blank" rel="noopener noreferrer">
                          Official Commentary <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    ) : null}
                  </div>
                </>
              )}
            </div>
          </motion.section>
        ) : null}

        {tab === 'scorecard' ? (
          <motion.section
            key="scorecard"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="glass-panel-dark p-5 sm:p-6"
          >
            {canLoadStats && scorecardQuery.data?.scorecard?.innings.length ? (
              <div className="space-y-5">
                {scorecardQuery.data.scorecard.toss ? (
                  <p className="text-xs font-semibold text-[#FDE047]">
                    {scorecardQuery.data.scorecard.toss}
                  </p>
                ) : null}
                <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
                  {scorecardQuery.data.scorecard.innings.map((inn, i) => (
                    <button
                      key={inn.inning}
                      type="button"
                      onClick={() => setInnTab(i)}
                      className={cn(
                        'shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-xs font-black uppercase tracking-wider transition',
                        innTab === i
                          ? 'bg-[#FDE047] text-[#0A0A0A]'
                          : 'border border-white/15 bg-white/[0.06] text-white/80',
                      )}
                    >
                      {inn.inning}
                      {inn.totals ? ` · ${inn.totals.r}/${inn.totals.w} (${inn.totals.o})` : ''}
                    </button>
                  ))}
                </div>
                {(() => {
                  const active =
                    scorecardQuery.data.scorecard.innings[innTab] ??
                    scorecardQuery.data.scorecard.innings[0]!;
                  return (
                    <div className="grid gap-5 lg:grid-cols-2">
                      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
                        <table className="w-full min-w-[380px] text-left text-xs">
                          <thead>
                            <tr className="border-b border-white/10 text-[10px] font-bold uppercase tracking-wider text-[#FDE047]">
                              <th className="px-4 py-2.5">Batter</th>
                              <th className="px-2 py-2.5 text-right">R</th>
                              <th className="px-2 py-2.5 text-right">B</th>
                              <th className="px-2 py-2.5 text-right">4s</th>
                              <th className="px-2 py-2.5 text-right">6s</th>
                              <th className="px-4 py-2.5 text-right">SR</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.06]">
                            {active.batting.map((b, idx) => (
                              <tr key={`${b.name}-${idx}`}>
                                <td className="px-4 py-2.5">
                                  <p className="font-bold text-white">{b.name}</p>
                                  <p className="text-[10px] text-[#A3A3A3]">{b.dismissal}</p>
                                </td>
                                <td className="tabular-nums px-2 py-2.5 text-right font-black text-white">
                                  {b.r}
                                </td>
                                <td className="tabular-nums px-2 py-2.5 text-right text-[#A3A3A3]">
                                  {b.b}
                                </td>
                                <td className="tabular-nums px-2 py-2.5 text-right text-[#A3A3A3]">
                                  {b.fours}
                                </td>
                                <td className="tabular-nums px-2 py-2.5 text-right text-[#A3A3A3]">
                                  {b.sixes}
                                </td>
                                <td className="tabular-nums px-4 py-2.5 text-right font-bold text-[#FDE047]">
                                  {b.sr.toFixed(1)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
                        <table className="w-full min-w-[340px] text-left text-xs">
                          <thead>
                            <tr className="border-b border-white/10 text-[10px] font-bold uppercase tracking-wider text-[#FDE047]">
                              <th className="px-4 py-2.5">Bowler</th>
                              <th className="px-2 py-2.5 text-right">O</th>
                              <th className="px-2 py-2.5 text-right">M</th>
                              <th className="px-2 py-2.5 text-right">R</th>
                              <th className="px-2 py-2.5 text-right">W</th>
                              <th className="px-4 py-2.5 text-right">ECO</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/[0.06]">
                            {active.bowling.map((bw, idx) => (
                              <tr key={`${bw.name}-${idx}`}>
                                <td className="px-4 py-2.5 font-bold text-white">{bw.name}</td>
                                <td className="tabular-nums px-2 py-2.5 text-right text-white/85">
                                  {bw.o}
                                </td>
                                <td className="tabular-nums px-2 py-2.5 text-right text-[#A3A3A3]">
                                  {bw.m}
                                </td>
                                <td className="tabular-nums px-2 py-2.5 text-right text-[#A3A3A3]">
                                  {bw.r}
                                </td>
                                <td className="tabular-nums px-2 py-2.5 text-right font-black text-[#FDE047]">
                                  {bw.w}
                                </td>
                                <td className="tabular-nums px-4 py-2.5 text-right text-white/85">
                                  {bw.eco.toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <div className="space-y-4 py-6 text-center">
                {canLoadStats && scorecardQuery.isLoading ? (
                  <>
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#FDE047]" aria-hidden="true" />
                    <p className="text-sm font-black text-white">Loading full player scorecard…</p>
                    <p className="mx-auto max-w-md text-xs text-[#A3A3A3]">
                      Fetching verified batting and bowling figures directly from our live cricket feed.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-black text-white">
                      {scorecardQuery.data?.reason === 'quota_exceeded'
                        ? 'Daily scorecard sync limit reached'
                        : 'Player-by-player scorecard not published yet'}
                    </p>
                    <p className="mx-auto max-w-md text-xs text-[#A3A3A3]">
                      {scorecardQuery.data?.reason === 'quota_exceeded'
                        ? 'Showing verified live match totals above. Full batting & bowling tables automatically resume when the daily feed quota resets.'
                        : match.summaryScore
                          ? `Current verified score: ${match.summaryScore}. Full batting and bowling tables will appear here automatically once available from the official feed.`
                          : 'Full batting and bowling tables will appear here automatically once play begins and the official scorecard is published.'}
                    </p>
                    {match.externalUrl ? (
                      <Button asChild size="sm">
                        <a href={match.externalUrl} target="_blank" rel="noopener noreferrer">
                          Open Official ESPNcricinfo Scorecard <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    ) : null}
                  </>
                )}
              </div>
            )}
          </motion.section>
        ) : null}

        {tab === 'squads' ? (
          <motion.section
            key="squads"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="glass-panel-dark p-5 sm:p-6"
          >
            {canLoadStats && (squadQuery.data?.squads.length ?? 0) > 0 ? (
              <div className="grid gap-4 sm:grid-cols-2">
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
            ) : (
              <div className="py-6 text-center">
                {canLoadStats && squadQuery.isLoading ? (
                  <>
                    <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#FDE047]" aria-hidden="true" />
                    <p className="mt-2 text-sm font-black text-white">Loading official squads…</p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-black text-white">Official squads not published yet</p>
                    <p className="mt-1 text-xs text-[#A3A3A3]">
                      Verified playing XIs and squad lists will display here once released by the official match feed.
                    </p>
                  </>
                )}
              </div>
            )}
          </motion.section>
        ) : null}

        {tab === 'timeline' ? (
          <motion.section
            key="timeline"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="glass-panel-dark p-5 sm:p-6"
          >
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-[#FDE047]">
              Detected Live Score Changes
            </p>
            <div className="mt-4 space-y-3">
              {timeline.length === 0 ? (
                <p className="text-xs text-[#A3A3A3]">Waiting for first score capture…</p>
              ) : (
                timeline.map((entry, idx) => (
                  <div
                    key={entry.key}
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-xs',
                      idx === 0
                        ? 'border-[#FDE047]/45 bg-[#FDE047]/10'
                        : 'border-white/10 bg-white/[0.04]',
                    )}
                  >
                    <div>
                      <p className="tabular-nums font-black text-white">{entry.summary}</p>
                      <p className="text-[10px] text-[#A3A3A3]">{entry.note}</p>
                    </div>
                    <span className="tabular-nums text-[10px] font-bold text-[#FDE047]">
                      {formatIST(entry.timestamp)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </motion.section>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
