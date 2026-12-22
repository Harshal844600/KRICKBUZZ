'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  MapPin,
  Radio,
  Calendar,
  CheckCircle2,
  Users,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import type { MatchStatus } from '@krikbuzz/shared';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type Filter = 'all' | 'real' | MatchStatus;

export default function MatchesPage() {
  const [filter, setFilter] = useState<Filter>('all');
  const [squadMatchId, setSquadMatchId] = useState<string | null>(null);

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

  const realFeedConfigured = Boolean(data?.realFeedConfigured);
  const showOnlyReal = Boolean(data?.showOnlyReal);

  const matches = (data?.matches ?? []).filter((m) => {
    if (filter === 'all') return true;
    if (filter === 'real') return m.id.startsWith('real:');
    return m.status === filter;
  });

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 pb-28 pt-28 md:px-6 md:pt-36">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            {showOnlyReal ? 'Real Live Cricket Feed' : 'Match Discovery'}
          </p>
          <h1 className="mt-2 text-4xl font-black uppercase tracking-tight sm:text-5xl">
            {showOnlyReal ? 'LIVE MATCHES NOW.' : 'ARENAS & FIXTURES.'}
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['all', 'real', 'live', 'upcoming', 'completed'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={cn(
                'rounded-full px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider transition',
                filter === f
                  ? 'bg-[#FDE047] text-[#0A0A0A]'
                  : 'border border-white/15 bg-white/[0.06] text-white/75 hover:text-white',
              )}
            >
              {f === 'real' ? 'Real Live' : f}
            </button>
          ))}
        </div>
      </div>

      {/* Honest status banner when CRICKETDATA_API_KEY is missing */}
      {!isLoading && !realFeedConfigured ? (
        <div
          role="status"
          className="flex flex-wrap items-start justify-between gap-4 rounded-[28px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 px-5 py-4 text-xs text-[#FDE68A]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#F59E0B]" />
            <div>
              <p className="font-black uppercase tracking-wider text-[#FDE047]">
                Real-Match Live Feed Not Connected Yet
              </p>
              <p className="mt-1 leading-relaxed text-white/80">
                To show <strong>only real live cricket matches with real player names</strong>, add a free{' '}
                <code className="rounded bg-black/40 px-1.5 py-0.5 text-[#FDE047]">CRICKETDATA_API_KEY</code>{' '}
                (from CricketData.org) and{' '}
                <code className="rounded bg-black/40 px-1.5 py-0.5 text-[#FDE047]">SHOW_ONLY_REAL_MATCHES=true</code>{' '}
                to <code className="rounded bg-black/40 px-1.5 py-0.5">.env</code>. Below shows the
                clearly labeled local <strong>Demo Simulation</strong> (never represented as a real live match).
              </p>
            </div>
          </div>
          <Button asChild size="sm" variant="glass">
            <Link href="/chat">
              <MessageSquare className="h-3.5 w-3.5" /> Live Chat
            </Link>
          </Button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="grid gap-5 md:grid-cols-2">
          <Skeleton className="h-56 rounded-[32px]" />
          <Skeleton className="h-56 rounded-[32px]" />
        </div>
      ) : isError ? (
        <div className="glass-panel-dark p-10 text-center">
          <p className="text-sm font-bold text-[#FCA5A5]">Failed to load matches from API.</p>
          <Button onClick={() => void refetch()} variant="glass" size="sm" className="mt-4">
            Retry
          </Button>
        </div>
      ) : matches.length === 0 ? (
        <div className="glass-panel-dark p-12 text-center">
          <p className="text-base font-black text-white">No matches in this filter right now.</p>
          <p className="mt-1 text-xs text-[#A3A3A3]">
            {filter === 'real' && !realFeedConfigured
              ? 'Connect CRICKETDATA_API_KEY to stream real matches happening right now.'
              : 'Try switching filters or refreshing.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {matches.map((m) => {
            const isReal = m.id.startsWith('real:');
            const rawRealId = isReal ? m.id.slice(5) : null;
            return (
              <article
                key={m.id}
                className={cn(
                  'group relative overflow-hidden rounded-[32px] border p-6 transition hover:scale-[1.01]',
                  isReal
                    ? 'border-[#22C55E]/50 bg-gradient-to-br from-[#22C55E]/15 via-[#171717] to-[#0A0A0A]'
                    : m.isDemo
                      ? 'border-[#FDE047]/60 bg-gradient-to-br from-[#FDE047]/15 via-[#171717] to-[#0A0A0A]'
                      : 'border-white/15 bg-[#171717]/80',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        isReal
                          ? 'success'
                          : m.status === 'live'
                            ? 'cyber'
                            : m.status === 'upcoming'
                              ? 'info'
                              : 'success'
                      }
                    >
                      {m.status === 'live' ? (
                        <Radio className="h-3 w-3 animate-pulse" />
                      ) : m.status === 'upcoming' ? (
                        <Calendar className="h-3 w-3" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      {isReal ? 'REAL LIVE' : m.status}
                    </Badge>
                    {m.isDemo ? <Badge variant="warning">Demo Simulation</Badge> : null}
                  </div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    {m.format}
                  </span>
                </div>

                <div className="mt-5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span
                      className="flex h-12 w-12 items-center justify-center rounded-2xl text-xs font-black text-[#0A0A0A]"
                      style={{ backgroundColor: m.teamA.primaryColor }}
                    >
                      {m.teamA.shortName}
                    </span>
                    <span className="text-xs font-black text-[#A3A3A3]">VS</span>
                    <span
                      className="flex h-12 w-12 items-center justify-center rounded-2xl text-xs font-black text-white"
                      style={{ backgroundColor: m.teamB.primaryColor }}
                    >
                      {m.teamB.shortName}
                    </span>
                  </div>
                  <span className="tabular-nums text-[11px] font-bold text-white/60">
                    {m.maxOvers} OV
                  </span>
                </div>

                <h2 className="mt-4 text-xl font-black tracking-tight text-white">{m.name}</h2>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-[#A3A3A3]">
                  <MapPin className="h-3.5 w-3.5" />
                  {m.venue}
                </p>

                {m.summaryScore ? (
                  <p className="tabular-nums mt-3 rounded-2xl bg-white/[0.06] px-4 py-2 text-sm font-bold text-[#FDE047]">
                    {m.summaryScore}
                  </p>
                ) : null}

                {m.resultText ? (
                  <p className="mt-2 text-xs font-semibold text-[#86EFAC]">{m.resultText}</p>
                ) : null}

                <div className="mt-5 flex flex-wrap justify-end gap-2">
                  {isReal && rawRealId ? (
                    <Button
                      size="sm"
                      variant="cyber"
                      onClick={() => setSquadMatchId(rawRealId)}
                    >
                      <Users className="h-3.5 w-3.5" />
                      Real Squads
                    </Button>
                  ) : (
                    <Button asChild size="sm" variant={m.isDemo ? 'cyber' : 'glass'}>
                      <Link href={`/matches/${encodeURIComponent(m.id)}`}>
                        {m.status === 'live' ? 'Enter Arena' : 'View Scorecard'}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Real Player Squad Drawer */}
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
                Official Live Squads (Real Players)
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
              <p className="mt-6 text-sm text-[#A3A3A3]">Loading real player squads…</p>
            ) : (squadQuery.data?.squads ?? []).length === 0 ? (
              <p className="mt-6 text-sm text-[#A3A3A3]">
                Squad list not published yet for this match.
              </p>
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
    </div>
  );
}
