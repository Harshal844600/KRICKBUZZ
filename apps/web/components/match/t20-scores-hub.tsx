'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  Bell,
  BellRing,
  Calendar,
  CheckCircle2,
  MapPin,
  Radio,
  Users,
  AlertCircle,
  ExternalLink,
  ClipboardList,
  RefreshCw,
} from 'lucide-react';
import type { MatchListItem, MatchStatus } from '@krikbuzz/shared';
import { api } from '@/lib/api';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { useToastStore } from '@/stores/toast-store';
import { formatIST } from '@/lib/india-cricket';
import { computeRealMatchInsight } from '@/lib/real-match-utils';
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
    return `Starts in ${Math.floor(hrs / 24)}d ${hrs % 24}h`;
  }
  if (hrs > 0) return `Starts in ${hrs}h ${mins}m`;
  return `Starts in ${Math.max(1, mins)}m`;
}

/** Parses team scores like "SA-W 67/1*  ·  IND-W 378/5" for visual dashboard bars. */
function parseScoreSides(summaryScore: string | null | undefined): Array<{
  label: string;
  runs: number;
  wickets: string;
  batting: boolean;
}> {
  if (!summaryScore) return [];
  return summaryScore
    .split('·')
    .map((part) => part.trim())
    .map((part) => {
      const m = part.match(/^([A-Z0-9-]+)\s+(\d+)(?:\/(\d+))?(\*?)/i);
      if (!m) return null;
      return {
        label: m[1]!,
        runs: Number(m[2]!),
        wickets: m[3] ?? '0',
        batting: m[4] === '*',
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

function InlineScorecardPanel({
  match,
  updatedAt,
  onViewSquad,
}: {
  match: MatchListItem;
  updatedAt?: string | null;
  onViewSquad: (id: string) => void;
}) {
  const isRealApi = match.id.startsWith('real:');
  const isRealRss = match.id.startsWith('rss:');
  const canLoadCard = isRealApi || isRealRss;

  const realCardQuery = useQuery({
    queryKey: ['real-scorecard', match.id],
    queryFn: () => api.getRealScorecard(match.id),
    enabled: canLoadCard,
    staleTime: 10 * 60_000,
    refetchInterval: match.status === 'completed' ? false : 10 * 60_000,
  });

  const parsedSides = parseScoreSides(match.summaryScore);
  const maxRuns = Math.max(1, ...parsedSides.map((s) => s.runs));
  const [innTab, setInnTab] = useState(0);

  useEffect(() => {
    setInnTab(0);
  }, [match.id]);

  return (
    <motion.section
      key={match.id}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Live inline scorecard"
      className="scroll-mt-28 overflow-hidden rounded-[28px] border border-[#FDE047]/45 bg-gradient-to-br from-[#191919] via-[#111111] to-[#0A0A0A] p-4 shadow-glass sm:rounded-[32px] sm:p-6 md:p-7"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={match.status === 'live' ? 'cyber' : 'info'}>
              <ClipboardList className="h-3 w-3" />
              {match.status === 'live' ? 'Live Scorecard' : 'Match Scorecard'}
            </Badge>
            {match.sourceLabel ? <Badge variant="success">{match.sourceLabel}</Badge> : null}
            {updatedAt ? (
              <span className="tabular-nums text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Updated {formatIST(updatedAt)}
              </span>
            ) : null}
          </div>
          <h3 className="mt-2 text-xl font-black uppercase tracking-tight text-white sm:text-2xl">
            {match.name}
          </h3>
          {match.resultText ? (
            <p className="mt-0.5 text-xs font-bold text-[#FDE047]">{match.resultText}</p>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link href={`/matches/${encodeURIComponent(match.id)}`}>
              Full Match Centre <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
          {canLoadCard ? (
            <Button size="sm" variant="glass" onClick={() => onViewSquad(match.id)}>
              <Users className="h-3.5 w-3.5" /> Full Squad
            </Button>
          ) : null}
          {isRealRss && match.externalUrl ? (
            <Button asChild size="sm" variant="outline">
              <a href={match.externalUrl} target="_blank" rel="noopener noreferrer">
                ESPNcricinfo Details <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Full Batting / Bowling Tables (auto-resolved for real & RSS matches) */}
      {canLoadCard && realCardQuery.data?.scorecard && realCardQuery.data.scorecard.innings.length > 0 ? (
          <div className="mt-5 space-y-5">
            {realCardQuery.data.scorecard.toss ? (
              <p className="text-xs text-[#A3A3A3]">{realCardQuery.data.scorecard.toss}</p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {realCardQuery.data.scorecard.innings.map((inn, i) => (
                <button
                  key={inn.inning}
                  type="button"
                  onClick={() => setInnTab(i)}
                  className={cn(
                    'rounded-full px-4 py-1.5 text-xs font-black uppercase tracking-wider transition',
                    innTab === i
                      ? 'bg-[#FDE047] text-[#0A0A0A]'
                      : 'border border-white/15 bg-white/[0.06] text-white/80 hover:text-white',
                  )}
                >
                  {inn.inning}
                  {inn.totals ? ` · ${inn.totals.r}/${inn.totals.w} (${inn.totals.o})` : ''}
                </button>
              ))}
            </div>

            {(() => {
              const active =
                realCardQuery.data.scorecard.innings[innTab] ??
                realCardQuery.data.scorecard.innings[0]!;
              return (
                <div className="grid gap-5 lg:grid-cols-2">
                  {/* Batting */}
                  <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
                    <table className="w-full min-w-[400px] text-left text-xs">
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
                        {active.batting.map((b, i) => (
                          <tr key={`${b.name}-${i}`}>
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

                  {/* Bowling */}
                  <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.03]">
                    <table className="w-full min-w-[360px] text-left text-xs">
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
                        {active.bowling.map((bw, i) => (
                          <tr key={`${bw.name}-${i}`}>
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
        /* Live Visual Scorecard Summary */
        <div className="mt-5 space-y-4">
          {realCardQuery.isLoading ? (
            <div className="flex items-center gap-2 text-xs text-[#A3A3A3]">
              <RefreshCw className="h-4 w-4 animate-spin text-[#FDE047]" />
              Loading full player batting &amp; bowling scorecard…
            </div>
          ) : null}
          {parsedSides.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {parsedSides.map((s) => {
                const pct = Math.max(8, Math.round((s.runs / maxRuns) * 100));
                return (
                  <div
                    key={s.label}
                    className={cn(
                      'rounded-3xl border p-5',
                      s.batting
                        ? 'border-[#FDE047]/55 bg-[#FDE047]/10'
                        : 'border-white/15 bg-white/[0.04]',
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black uppercase tracking-[0.16em] text-white/85">
                        {s.label}
                      </span>
                      {s.batting ? (
                        <span className="rounded-full bg-[#FDE047] px-2.5 py-0.5 text-[9px] font-black uppercase text-[#0A0A0A]">
                          ● Batting
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold uppercase text-[#A3A3A3]">
                          Innings
                        </span>
                      )}
                    </div>
                    <p className="tabular-nums mt-2 text-5xl font-black text-white">
                      {s.runs}
                      <span className="text-[#FDE047]">/{s.wickets}</span>
                    </p>
                    <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${pct}%` }}
                        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                        className={cn(
                          'h-full rounded-full',
                          s.batting ? 'bg-[#FDE047]' : 'bg-[#22C55E]',
                        )}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-white/15 p-6 text-center text-xs text-[#A3A3A3]">
              Match has not started yet — live scores will appear right here as soon as the toss and first innings begin.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-[11px] text-[#A3A3A3]">
            <span>
              {realCardQuery.data?.reason === 'quota_exceeded'
                ? 'Daily scorecard feed limit reached — showing verified match totals until reset.'
                : 'Live verified score summary synced automatically — full player-by-player tables appear once published for this fixture.'}
            </span>
            <Link href={`/matches/${encodeURIComponent(match.id)}`} className="shrink-0 font-black uppercase text-[#FDE047] hover:underline">
              Open Full Match Centre →
            </Link>
          </div>
        </div>
      )}
    </motion.section>
  );
}

function MatchCard({
  match,
  selected,
  reminded,
  nowMs,
  onSelect,
  onToggleRemind,
  onViewSquad,
}: {
  match: MatchListItem;
  selected: boolean;
  reminded: boolean;
  nowMs: number;
  onSelect: (m: MatchListItem) => void;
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

  const countdown = match.status === 'upcoming' ? formatCountdown(match.startedAt, nowMs) : null;
  const insight = !match.isDemo && match.status === 'live' ? computeRealMatchInsight(match) : null;

  return (
    <article
      onClick={() => onSelect(match)}
      className={cn(
        'group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-[28px] border p-5 transition duration-200 hover:translate-y-[-2px]',
        selected
          ? 'border-[#FDE047] bg-gradient-to-br from-[#FDE047]/20 via-[#161616] to-[#0A0A0A] ring-2 ring-[#FDE047]/50 shadow-cyber'
          : match.status === 'live'
            ? 'border-[#FDE047]/50 bg-gradient-to-br from-[#FDE047]/10 via-[#161616] to-[#0A0A0A]'
            : match.status === 'upcoming'
              ? 'border-white/15 bg-gradient-to-br from-[#1A1A1A] to-[#0D0D0D]'
              : 'border-[#22C55E]/30 bg-gradient-to-br from-[#22C55E]/10 via-[#151515] to-[#0A0A0A]',
      )}
    >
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
            {selected ? <Badge variant="cyber">Viewing</Badge> : null}
          </div>
          <span className="text-[10px] font-black uppercase tracking-[0.14em] text-[#A3A3A3]">
            {match.format}
          </span>
        </div>

        {/* Teams */}
        <div className="mt-4 space-y-2.5">
          {[match.teamA, match.teamB].map((team) => (
            <div key={team.id} className="flex items-center gap-3">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-[10px] font-black shadow-sm"
                style={{
                  backgroundColor: team.primaryColor,
                  color:
                    team.primaryColor.toLowerCase() === '#fde047' ||
                    team.primaryColor.toLowerCase() === '#facc15'
                      ? '#0A0A0A'
                      : '#FFFFFF',
                }}
              >
                {team.shortName}
              </span>
              <p className="truncate text-sm font-black tracking-tight text-white">{team.name}</p>
            </div>
          ))}
        </div>

        {/* Live Score Strip */}
        {match.summaryScore ? (
          <div className="mt-3 space-y-2 rounded-2xl bg-white/[0.06] px-3.5 py-2.5">
            <p className="tabular-nums text-xs font-extrabold text-[#FDE047]">
              {match.summaryScore}
            </p>
            {insight?.equation ? (
              <>
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold">
                  <span className="truncate text-white/85">{insight.equation}</span>
                  {insight.pressureLabel ? (
                    <span
                      className="shrink-0 uppercase"
                      style={{ color: insight.pressureColor }}
                    >
                      {insight.pressureLabel}
                    </span>
                  ) : null}
                </div>
                {insight.chasePct !== null ? (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${insight.chasePct}%`,
                        backgroundColor: insight.pressureColor,
                      }}
                    />
                  </div>
                ) : null}
              </>
            ) : null}
          </div>
        ) : null}

        <div className="mt-3 space-y-1 border-t border-white/10 pt-3">
          {match.status === 'live' && liveInn ? (
            <p className="text-xs font-bold text-[#FDE047]">
              CRR {liveInn.runRate.toFixed(2)} · Cycle #{demoBucket?.scoreboard?.cycle ?? match.currentCycle}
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

      {/* Action Buttons */}
      <div
        className="mt-4 flex flex-wrap items-center justify-between gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <Button size="sm" variant={selected ? 'cyber' : 'outline'} onClick={() => onSelect(match)}>
          <ClipboardList className="h-3.5 w-3.5" />
          {selected ? 'Showing Below' : 'Scorecard'}
        </Button>

        {match.status === 'upcoming' ? (
          <button
            type="button"
            onClick={() => onToggleRemind(match)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[10px] font-black uppercase tracking-wider transition',
              reminded
                ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                : 'border-white/20 bg-white/[0.06] text-white/85 hover:border-[#FDE047]/60',
            )}
          >
            {reminded ? <BellRing className="h-3 w-3" /> : <Bell className="h-3 w-3" />}
            <span>{reminded ? 'Saved' : 'Remind'}</span>
          </button>
        ) : isRealApi && rawRealId && onViewSquad ? (
          <Button size="sm" variant="glass" onClick={() => onViewSquad(rawRealId)}>
            <Users className="h-3.5 w-3.5" /> Squads
          </Button>
        ) : (
          <Button asChild size="sm" variant="glass">
            <Link href={`/matches/${encodeURIComponent(match.id)}`}>
              Match Centre <ArrowRight className="h-3 w-3" />
            </Link>
          </Button>
        )}
      </div>
    </article>
  );
}

export function T20ScoresHub({
  compact = false,
  heading = 'LIVE SCORES & SCORECARD.',
  showSetupBanner = true,
  initialMatches,
  initialSource,
  initialUpdatedAt,
}: {
  compact?: boolean;
  heading?: string;
  showSetupBanner?: boolean;
  initialMatches?: MatchListItem[];
  initialSource?: 'cricketdata_api' | 'espncricinfo_rss' | 'none';
  initialUpdatedAt?: string | null;
}) {
  const pushToast = useToastStore((s) => s.push);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reminders, setReminders] = useState<string[]>([]);
  const [nowMs, setNowMs] = useState(0);
  const [squadMatchId, setSquadMatchId] = useState<string | null>(null);
  const scorecardAnchorRef = useRef<HTMLDivElement | null>(null);

  function selectMatch(m: MatchListItem) {
    setSelectedId(m.id);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setTimeout(() => {
        scorecardAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }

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
    refetchInterval: 60_000,
    ...(initialMatches && initialMatches.length > 0
      ? {
          initialData: {
            matches: initialMatches,
            realFeedConfigured: true,
            realFeedSource: initialSource ?? 'espncricinfo_rss',
            realFeedUpdatedAt: initialUpdatedAt ?? null,
            showOnlyReal: true,
            source: initialSource ?? 'espncricinfo_rss',
          },
        }
      : {}),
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
        description: exists ? m.name : `${m.name}`,
        variant: exists ? 'default' : 'success',
      });
      return next;
    });
  }

  const allMatches = data?.matches ?? [];
  const filtered = allMatches.filter((m) =>
    filter === 'all' ? true : m.status === (filter as MatchStatus),
  );
  const displayList = compact ? filtered.slice(0, 6) : filtered;
  const liveCount = allMatches.filter((m) => m.status === 'live').length;
  const upcomingCount = allMatches.filter((m) => m.status === 'upcoming').length;

  const selectedMatch =
    allMatches.find((m) => m.id === selectedId) ??
    allMatches.find((m) => m.status === 'live') ??
    allMatches[0] ??
    null;

  return (
    <section aria-label="Live scores and dashboard scorecard" className="w-full min-w-0 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            Live Matchday Dashboard · IST
          </p>
          <h2 className="mt-1.5 text-3xl font-black uppercase tracking-tight text-white sm:text-4xl">
            {heading}
          </h2>
        </div>

        <div className="no-scrollbar flex w-full flex-nowrap items-center gap-2 overflow-x-auto pb-1 sm:w-auto sm:flex-wrap sm:overflow-visible sm:pb-0">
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
                'shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider transition',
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

      {/* Compact pro status ribbon */}
      {showSetupBanner && !isLoading && !isError && (data?.realFeedSource === 'espncricinfo_rss' || data?.realFeedSource === 'cricketdata_api') ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-full border border-[#22C55E]/40 bg-[#22C55E]/10 px-4 py-2 text-xs text-[#86EFAC] sm:px-5"
        >
          <span className="inline-flex items-center gap-2 font-bold">
            <Radio className="h-3.5 w-3.5 shrink-0 animate-pulse text-[#22C55E]" />
            <span>
              {data?.realFeedSource === 'cricketdata_api'
                ? 'Live Full Scorecards · CricketData API'
                : 'Live Real Scores · ESPNcricinfo Feed'}
            </span>
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void refetch()}
              className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-white/80 hover:text-[#FDE047]"
            >
              <RefreshCw className="h-3 w-3" /> Sync
            </button>
            {compact ? (
              <Link
                href="/matches"
                className="shrink-0 text-[11px] font-black uppercase tracking-wider text-[#FDE047] hover:underline"
              >
                View All →
              </Link>
            ) : null}
          </div>
        </div>
      ) : showSetupBanner && !isLoading && !isError && !data?.realFeedConfigured ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 rounded-3xl border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-5 py-2.5 text-xs text-[#FDE68A]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-[#F59E0B]" />
          <span>External live feed unreachable right now — showing local demo fallback.</span>
        </div>
      ) : null}

      {/* Match Cards Grid */}
      {isLoading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-56 rounded-[28px]" />
          <Skeleton className="h-56 rounded-[28px]" />
          <Skeleton className="h-56 rounded-[28px]" />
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
        <div className="no-scrollbar flex w-full min-w-0 snap-x snap-mandatory gap-4 overflow-x-auto pb-2 md:grid md:grid-cols-2 md:gap-5 md:overflow-visible md:pb-0 lg:grid-cols-3">
          {displayList.map((m) => (
            <div key={m.id} className="w-[82vw] max-w-[340px] shrink-0 snap-start md:w-auto md:max-w-none md:shrink">
              <MatchCard
                match={m}
                selected={selectedMatch?.id === m.id}
                reminded={reminders.includes(m.id)}
                nowMs={nowMs}
                onSelect={selectMatch}
                onToggleRemind={toggleReminder}
                onViewSquad={setSquadMatchId}
              />
            </div>
          ))}
        </div>
      )}

      {/* EMBEDDED INLINE SCORECARD DIRECTLY ON THE DASHBOARD */}
      <div ref={scorecardAnchorRef} className="scroll-mt-28">
        <AnimatePresence mode="wait">
          {selectedMatch ? (
            <InlineScorecardPanel
              key={selectedMatch.id}
              match={selectedMatch}
              updatedAt={data?.realFeedUpdatedAt ?? selectedMatch.updatedAtLabel}
              onViewSquad={setSquadMatchId}
            />
          ) : null}
        </AnimatePresence>
      </div>

      {/* Official Live Squads Bottom Sheet (mobile) / Modal (desktop) */}
      {squadMatchId ? (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/75 backdrop-blur-md sm:items-center sm:p-4"
          onClick={() => setSquadMatchId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85dvh] w-full max-w-2xl overflow-y-auto rounded-t-[32px] border border-[#22C55E]/40 bg-[#141414] p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] shadow-glass sm:rounded-[32px] sm:p-6"
          >
            <div className="mx-auto mb-3 h-1 w-12 rounded-full bg-white/20 sm:hidden" aria-hidden="true" />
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
