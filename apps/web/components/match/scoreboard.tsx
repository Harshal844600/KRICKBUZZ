'use client';

import { motion, AnimatePresence } from 'framer-motion';
import type { BallEvent, MatchScoreboard } from '@krikbuzz/shared';
import type { ConnectionState } from '@/stores/live-match-store';
import { ballBadgeClasses, ballTokenLabel, cn } from '@/lib/utils';
import { ConnectionBadge } from './connection-badge';
import { Badge } from '@/components/ui/badge';

export function Scoreboard({
  scoreboard,
  recentBalls,
  connectionState,
  lastSystemNotice,
  compact = false,
}: {
  scoreboard: MatchScoreboard;
  recentBalls: BallEvent[];
  connectionState: ConnectionState;
  lastSystemNotice?: string | null;
  compact?: boolean;
}) {
  const activeInn =
    scoreboard.innings.find((i) => i.inningsNumber === scoreboard.currentInningsNumber) ??
    scoreboard.innings[scoreboard.innings.length - 1];
  const prevInn =
    scoreboard.innings.length > 1
      ? scoreboard.innings.find((i) => i.inningsNumber === 1)
      : null;

  const striker = activeInn?.batters.find((b) => b.playerId === activeInn.currentStrikerId);
  const nonStriker = activeInn?.batters.find((b) => b.playerId === activeInn.currentNonStrikerId);
  const bowler = activeInn?.bowlers.find((b) => b.playerId === activeInn.currentBowlerId);
  const latestBall = recentBalls[0];

  return (
    <section
      aria-label="Live match scoreboard"
      className={cn(
        'relative overflow-hidden rounded-[32px] border border-white/20 bg-gradient-to-br from-[#171717]/95 via-[#111111]/95 to-[#0A0A0A] shadow-glass backdrop-blur-xl',
        compact ? 'p-5 md:p-6' : 'p-6 md:p-8',
      )}
    >
      {/* Subtle Cyber Yellow ambient accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#FDE047]/15 blur-3xl"
      />

      <div className="relative flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={scoreboard.status === 'live' ? 'cyber' : 'glass'}>
            {scoreboard.status === 'live' ? '● LIVE' : scoreboard.status.toUpperCase()}
          </Badge>
          <Badge variant="glass">Cycle #{scoreboard.cycle}</Badge>
          <Badge variant="info">{scoreboard.maxOvers}-Over Blitz</Badge>
        </div>
        <ConnectionBadge state={connectionState} lastSeq={scoreboard.lastSeq} />
      </div>

      {/* Team header & Dominant score */}
      <div className="relative mt-6 grid gap-6 md:grid-cols-[1.2fr_1fr] md:items-end">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            {scoreboard.matchName}
          </p>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 className="text-xl font-black uppercase tracking-tight text-white/90 sm:text-2xl">
              {activeInn?.battingTeamName ?? scoreboard.teamA.name}
            </h2>
            {prevInn && activeInn?.inningsNumber === 2 ? (
              <span className="tabular-nums text-xs font-semibold text-[#A3A3A3]">
                {prevInn.battingTeamShort}: {prevInn.runs}/{prevInn.wickets} ({prevInn.overs})
              </span>
            ) : null}
          </div>

          <div className="mt-2 flex flex-wrap items-baseline gap-4">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={`${scoreboard.cycle}-${activeInn?.inningsNumber}-${activeInn?.runs}-${activeInn?.wickets}`}
                initial={{ opacity: 0.4, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0.4, y: 6 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  'tabular-nums font-black leading-none tracking-tight text-white',
                  compact ? 'text-5xl sm:text-6xl' : 'text-6xl sm:text-7xl lg:text-8xl',
                )}
                aria-live="polite"
                aria-atomic="true"
              >
                {activeInn?.runs ?? 0}
                <span className="text-[#FDE047]">/{activeInn?.wickets ?? 0}</span>
              </motion.div>
            </AnimatePresence>

            <div className="space-y-1">
              <div className="tabular-nums text-xl font-bold text-white/85 sm:text-2xl">
                {activeInn?.overs ?? '0.0'}{' '}
                <span className="text-sm font-semibold uppercase text-[#A3A3A3]">
                  / {scoreboard.maxOvers} OV
                </span>
              </div>
              <div className="flex flex-wrap gap-3 text-xs font-semibold uppercase tracking-wider text-[#A3A3A3]">
                <span>
                  CRR{' '}
                  <strong className="tabular-nums text-white">
                    {activeInn?.runRate.toFixed(2) ?? '0.00'}
                  </strong>
                </span>
                {activeInn?.targetRuns ? (
                  <>
                    <span>
                      Target{' '}
                      <strong className="tabular-nums text-[#FDE047]">
                        {activeInn.targetRuns}
                      </strong>
                    </span>
                    <span>
                      RRR{' '}
                      <strong className="tabular-nums text-[#FDE047]">
                        {activeInn.requiredRunRate?.toFixed(2) ?? '-'}
                      </strong>
                    </span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          {activeInn?.targetRuns && activeInn.runsNeeded !== null && activeInn.runsNeeded > 0 ? (
            <p className="mt-3 text-sm font-semibold text-[#FDE047]">
              Need <span className="tabular-nums font-black">{activeInn.runsNeeded}</span> runs
              from <span className="tabular-nums font-black">{activeInn.ballsRemaining}</span> balls
            </p>
          ) : scoreboard.resultText ? (
            <p className="mt-3 text-sm font-semibold text-[#22C55E]">
              Last result: {scoreboard.resultText}
            </p>
          ) : null}
        </div>

        {/* Current Batters & Bowler strip */}
        {!compact && activeInn ? (
          <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
            <div className="rounded-3xl border border-white/15 bg-white/[0.06] p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#A3A3A3]">
                At the Crease
              </p>
              <div className="mt-2 space-y-1.5 text-sm">
                {[striker, nonStriker].filter(Boolean).map((b) => (
                  <div key={b!.playerId} className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold text-white">
                      {b!.name}
                      {b!.onStrike ? (
                        <span className="ml-1 text-[#FDE047]" title="On strike">
                          *
                        </span>
                      ) : null}
                    </span>
                    <span className="tabular-nums shrink-0 font-bold text-[#FDE047]">
                      {b!.runs}{' '}
                      <span className="text-xs font-medium text-[#A3A3A3]">({b!.balls})</span>
                    </span>
                  </div>
                ))}
                {!striker ? (
                  <p className="text-xs text-[#A3A3A3]">Waiting for opening ball…</p>
                ) : null}
              </div>
            </div>

            <div className="rounded-3xl border border-white/15 bg-white/[0.06] p-4">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#A3A3A3]">
                Bowling
              </p>
              {bowler ? (
                <div className="mt-2">
                  <p className="truncate text-sm font-bold text-white">{bowler.name}</p>
                  <p className="tabular-nums mt-1 text-lg font-black text-[#FDE047]">
                    {bowler.wickets}/{bowler.runs}{' '}
                    <span className="text-xs font-semibold text-[#A3A3A3]">
                      ({bowler.overs} ov · Econ {bowler.economy})
                    </span>
                  </p>
                </div>
              ) : (
                <p className="mt-2 text-xs text-[#A3A3A3]">Next bowler ready…</p>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* Recent Deliveries Ribbon */}
      <div className="relative mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.16em] text-[#A3A3A3]">
            This Feed
          </span>
          {recentBalls.slice(0, 12).map((ball) => (
            <motion.span
              key={ball.seq}
              initial={{ scale: 0.7, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              title={`Seq #${ball.seq} · Over ${ball.over}.${ball.ball}`}
              className={cn(
                'tabular-nums inline-flex h-9 min-w-[36px] shrink-0 items-center justify-center rounded-full border px-2 text-xs font-black',
                ballBadgeClasses({
                  wicket: ball.wicket,
                  batterRuns: ball.batterRuns,
                  extraType: ball.extraType,
                }),
              )}
            >
              {ballTokenLabel(ball)}
            </motion.span>
          ))}
          {recentBalls.length === 0 ? (
            <span className="text-xs text-[#A3A3A3]">First delivery arriving shortly…</span>
          ) : null}
        </div>

        {latestBall ? (
          <div className="tabular-nums text-[11px] font-bold uppercase tracking-wider text-white/70">
            Last: <span className="text-[#FDE047]">{latestBall.over}.{latestBall.ball}</span>
          </div>
        ) : null}
      </div>

      {lastSystemNotice ? (
        <div
          role="status"
          className="relative mt-4 rounded-2xl border border-[#FDE047]/30 bg-[#FDE047]/10 px-4 py-2 text-xs font-semibold text-[#FDE047]"
        >
          {lastSystemNotice}
        </div>
      ) : null}
    </section>
  );
}
