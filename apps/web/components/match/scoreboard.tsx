'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';
import type { BallEvent, MatchScoreboard } from '@krikbuzz/shared';
import type { ConnectionState } from '@/stores/live-match-store';
import { ballBadgeClasses, ballTokenLabel, cn } from '@/lib/utils';
import {
  computeMomentumPercent,
  formatIST,
  getBallHypeCallout,
  getMatchPhase,
} from '@/lib/india-cricket';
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
  const [inspectedSeq, setInspectedSeq] = useState<number | null>(null);
  const inspectedBall =
    inspectedSeq !== null ? recentBalls.find((b) => b.seq === inspectedSeq) ?? null : null;
  const phase = activeInn ? getMatchPhase(activeInn.legalBalls, scoreboard.maxOvers) : null;
  const latestHype = latestBall ? getBallHypeCallout(latestBall) : null;
  const momentumPct = computeMomentumPercent(activeInn, scoreboard);
  const totalFours = activeInn?.batters.reduce((a, b) => a + b.fours, 0) ?? 0;
  const totalSixes = activeInn?.batters.reduce((a, b) => a + b.sixes, 0) ?? 0;
  const projectedScore =
    activeInn && activeInn.targetRuns === null && activeInn.legalBalls > 0
      ? Math.round(activeInn.runRate * scoreboard.maxOvers)
      : null;

  return (
    <section
      aria-label="Live match scoreboard"
      className={cn(
        'relative w-full min-w-0 overflow-hidden rounded-[28px] border border-white/20 bg-gradient-to-br from-[#171717]/95 via-[#111111]/95 to-[#0A0A0A] shadow-glass backdrop-blur-xl sm:rounded-[32px]',
        compact ? 'p-4 sm:p-5 md:p-6' : 'p-4 sm:p-6 md:p-8',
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
          {phase ? (
            <span
              className={cn(
                'inline-flex items-center rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em]',
                phase.classes,
              )}
            >
              {phase.label}
            </span>
          ) : null}
          <Badge variant="glass">Cycle #{scoreboard.cycle}</Badge>
          <Badge variant="info">{scoreboard.maxOvers}-Over Blitz</Badge>
        </div>
        <ConnectionBadge state={connectionState} lastSeq={scoreboard.lastSeq} />
      </div>

      {/* Big-moment Indian stadium callout flash */}
      {latestHype && latestHype.isBigMoment ? (
        <motion.div
          key={`hype-${latestBall?.seq}`}
          initial={{ opacity: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="relative mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-2 text-xs font-extrabold uppercase tracking-wider"
          style={{
            borderColor: `${latestHype.accentColor}66`,
            backgroundColor: `${latestHype.accentColor}1A`,
            color: latestHype.accentColor,
          }}
        >
          <span>{latestHype.tag} — {latestHype.headline}</span>
          {latestBall ? (
            <span className="tabular-nums text-[10px] text-white/70">
              {formatIST(latestBall.timestamp)}
            </span>
          ) : null}
        </motion.div>
      ) : null}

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
                  compact ? 'text-[44px] sm:text-6xl' : 'text-[52px] sm:text-7xl lg:text-8xl',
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
                <span>
                  4s/6s{' '}
                  <strong className="tabular-nums text-white">
                    {totalFours}/{totalSixes}
                  </strong>
                </span>
                {projectedScore !== null ? (
                  <span>
                    Proj{' '}
                    <strong className="tabular-nums text-[#FDE047]">
                      {projectedScore}
                    </strong>
                  </span>
                ) : null}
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

      {/* Outcome-derived Team Momentum Bar */}
      {activeInn && activeInn.legalBalls > 0 ? (
        <div className="relative mt-5 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5">
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-[0.14em]">
            <span className="text-[#FDE047]">
              {activeInn.battingTeamShort} · {momentumPct}%
            </span>
            <span className="hidden text-white/50 sm:inline">Momentum (derived from live RR & wickets)</span>
            <span className="text-white/50 sm:hidden">Momentum</span>
            <span className="text-[#60A5FA]">
              {100 - momentumPct}% · {activeInn.bowlingTeamShort}
            </span>
          </div>
          <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-[#60A5FA]/35">
            <motion.div
              animate={{ width: `${momentumPct}%` }}
              transition={{ type: 'spring', stiffness: 120, damping: 20 }}
              className="h-full rounded-full bg-gradient-to-r from-[#F97316] via-[#FDE047] to-[#22C55E]"
            />
          </div>
        </div>
      ) : null}

      {/* Recent Deliveries Ribbon (click any ball to inspect) */}
      <div className="relative mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          <span className="shrink-0 text-[10px] font-bold uppercase tracking-[0.16em] text-[#A3A3A3]">
            This Feed
          </span>
          {recentBalls.slice(0, 12).map((ball) => {
            const isInspected = inspectedSeq === ball.seq;
            return (
              <motion.button
                type="button"
                key={ball.seq}
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: isInspected ? 1.12 : 1, opacity: 1 }}
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.92 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => setInspectedSeq((prev) => (prev === ball.seq ? null : ball.seq))}
                aria-label={`Inspect delivery over ${ball.over}.${ball.ball}`}
                aria-pressed={isInspected}
                title={`Click to inspect · Seq #${ball.seq} · Over ${ball.over}.${ball.ball}`}
                className={cn(
                  'tabular-nums inline-flex h-10 min-w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full border px-2 text-xs font-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047] sm:h-9 sm:min-w-[36px]',
                  ballBadgeClasses({
                    wicket: ball.wicket,
                    batterRuns: ball.batterRuns,
                    extraType: ball.extraType,
                  }),
                  isInspected ? 'ring-2 ring-[#FDE047] ring-offset-2 ring-offset-[#111111]' : '',
                )}
              >
                {ballTokenLabel(ball)}
              </motion.button>
            );
          })}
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

      {/* Inline Delivery Inspector Drawer */}
      <AnimatePresence>
        {inspectedBall ? (
          <motion.div
            key={`insp-${inspectedBall.seq}`}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="relative overflow-hidden"
          >
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FDE047]/35 bg-[#FDE047]/10 px-4 py-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="tabular-nums font-black text-[#FDE047]">
                  Over {inspectedBall.over}.{inspectedBall.ball} · Seq #{inspectedBall.seq}
                </span>
                <span className="font-bold text-white">
                  {inspectedBall.bowlerName ?? 'Bowler'} → {inspectedBall.batterName ?? 'Batter'}
                </span>
                <span className="tabular-nums text-white/80">
                  +{inspectedBall.totalRuns} run{inspectedBall.totalRuns === 1 ? '' : 's'}
                  {inspectedBall.extraType ? ` (${inspectedBall.extraType})` : ''}
                  {inspectedBall.wicket
                    ? ` · WICKET (${inspectedBall.wicketType?.replace('_', ' ') ?? 'out'})`
                    : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setInspectedSeq(null)}
                aria-label="Close delivery inspector"
                className="rounded-full p-1 text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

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
