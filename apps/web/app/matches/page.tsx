'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, MapPin, Radio, Calendar, CheckCircle2 } from 'lucide-react';
import type { MatchStatus } from '@krikbuzz/shared';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/input';
import { cn } from '@/lib/utils';

type Filter = 'all' | MatchStatus;

export default function MatchesPage() {
  const [filter, setFilter] = useState<Filter>('all');
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['matches'],
    queryFn: () => api.listMatches(),
    refetchInterval: 8_000,
  });

  const matches = (data?.matches ?? []).filter((m) =>
    filter === 'all' ? true : m.status === filter,
  );

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 pb-28 pt-28 md:px-6 md:pt-36">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            Match Discovery
          </p>
          <h1 className="mt-2 text-4xl font-black uppercase tracking-tight sm:text-5xl">
            ARENAS & FIXTURES.
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          {(['all', 'live', 'upcoming', 'completed'] as const).map((f) => (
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
              {f}
            </button>
          ))}
        </div>
      </div>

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
        <div className="glass-panel-dark p-12 text-center text-sm text-[#A3A3A3]">
          No matches found in this category.
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {matches.map((m) => (
            <article
              key={m.id}
              className={cn(
                'group relative overflow-hidden rounded-[32px] border p-6 transition hover:scale-[1.01]',
                m.isDemo
                  ? 'border-[#FDE047]/60 bg-gradient-to-br from-[#FDE047]/15 via-[#171717] to-[#0A0A0A]'
                  : 'border-white/15 bg-[#171717]/80',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      m.status === 'live'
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
                    {m.status}
                  </Badge>
                  {m.isDemo ? <Badge variant="live">Always-On Demo</Badge> : null}
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                  {m.format}
                </span>
              </div>

              <div className="mt-5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-12 w-12 items-center justify-center rounded-2xl text-sm font-black text-[#0A0A0A]"
                    style={{ backgroundColor: m.teamA.primaryColor }}
                  >
                    {m.teamA.shortName}
                  </span>
                  <span className="text-xs font-black text-[#A3A3A3]">VS</span>
                  <span
                    className="flex h-12 w-12 items-center justify-center rounded-2xl text-sm font-black text-white"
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

              {m.resultText && m.status === 'completed' ? (
                <p className="mt-2 text-xs font-semibold text-[#22C55E]">{m.resultText}</p>
              ) : null}

              <div className="mt-5 flex justify-end">
                <Button asChild size="sm" variant={m.isDemo ? 'cyber' : 'glass'}>
                  <Link href={`/matches/${encodeURIComponent(m.id)}`}>
                    {m.status === 'live' ? 'Enter Arena' : 'View Scorecard'}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
