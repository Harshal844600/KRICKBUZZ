'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Lock, CheckCircle2, Trophy, Target } from 'lucide-react';
import {
  PREDICTION_BUCKETS,
  type MatchScoreboard,
  type PredictionBucket,
  type PredictionRecord,
} from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const BUCKET_META: Record<PredictionBucket, { label: string; hint: string }> = {
  '0-5': { label: '0–5', hint: 'Tight Spell' },
  '6-10': { label: '6–10', hint: 'Steady Over' },
  '11+': { label: '11+', hint: 'Chakka Alert!' },
};

export function PredictionPanel({
  matchId,
  scoreboard,
}: {
  matchId: string;
  scoreboard: MatchScoreboard | null;
}) {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const pushToast = useToastStore((s) => s.push);

  const [selected, setSelected] = useState<PredictionBucket | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState<PredictionRecord[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const activeInn =
    scoreboard?.innings.find((i) => i.inningsNumber === scoreboard.currentInningsNumber) ??
    scoreboard?.innings[scoreboard.innings.length - 1] ??
    null;

  const targetInnings = activeInn?.inningsNumber ?? 1;
  const maxOvers = scoreboard?.maxOvers ?? 6;
  const nextOver = activeInn?.nextPredictableOver ?? 1;
  const canPredictThisInnings = Boolean(
    scoreboard && scoreboard.status === 'live' && nextOver <= maxOvers,
  );
  // If innings 1's final over has already started, target over 1 of innings 2!
  const effectiveInnings = canPredictThisInnings
    ? targetInnings
    : targetInnings === 1
      ? 2
      : 1;
  const effectiveOver = canPredictThisInnings ? nextOver : 1;
  const cycle = scoreboard?.cycle ?? 1;

  useEffect(() => {
    if (!token) {
      setHistory([]);
      return;
    }
    void api
      .getMatchPredictions(matchId, token)
      .then((res) => setHistory(res.predictions))
      .catch(() => {});
  }, [matchId, token, scoreboard?.lastSeq]);

  const existingForTarget = history.find(
    (p) =>
      p.cycle === cycle &&
      p.inningsNumber === effectiveInnings &&
      p.overNumber === effectiveOver,
  );

  async function handleSubmit() {
    if (!token || !selected) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const { prediction } = await api.submitPrediction(matchId, token, {
        innings: effectiveInnings,
        over: effectiveOver,
        bucket: selected,
      });
      setHistory((prev) => [prediction, ...prev]);
      setSelected(null);
      pushToast({
        title: 'Prediction locked in!',
        description: `Inn ${prediction.inningsNumber}, Over ${prediction.overNumber}: ${prediction.bucket} runs`,
        variant: 'success',
      });
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to submit prediction right now.';
      setErrorMsg(msg);
      pushToast({ title: 'Prediction rejected', description: msg, variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      aria-label="Over prediction panel"
      className="glass-panel-dark p-6 md:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            <Target className="h-3.5 w-3.5" />
            Live Prediction Arena
          </p>
          <h2 className="mt-1 text-2xl font-black uppercase tracking-tight text-white sm:text-3xl">
            CALL THE NEXT OVER.
          </h2>
          <p className="mt-1 text-xs text-[#A3A3A3]">
            Exact bucket: <strong className="text-[#FDE047]">10 pts</strong> · Adjacent:{' '}
            <strong className="text-white">3 pts</strong> · Miss: 0 pts
          </p>
        </div>

        <div className="rounded-2xl border border-[#FDE047]/35 bg-[#FDE047]/10 px-4 py-2 text-right">
          <p className="text-[10px] font-bold uppercase tracking-widest text-[#FDE047]">
            Target Window
          </p>
          <p className="tabular-nums text-lg font-black text-white">
            Inn {effectiveInnings} · Over {effectiveOver}
          </p>
          <p className="text-[10px] font-semibold text-[#A3A3A3]">
            Locks on first delivery
          </p>
        </div>
      </div>

      {!user ? (
        <div className="mt-6 rounded-3xl border border-white/15 bg-white/[0.04] p-6 text-center">
          <p className="text-sm font-bold text-white">Sign in to call the next over</p>
          <p className="mt-1 text-xs text-[#A3A3A3]">
            Compete on the live leaderboard with verified prediction scoring.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <Button asChild size="sm">
              <Link href="/auth/signup">Create Fan Account</Link>
            </Button>
            <Button asChild variant="glass" size="sm">
              <Link href="/auth/login">Log In</Link>
            </Button>
          </div>
        </div>
      ) : existingForTarget ? (
        <div className="mt-6 rounded-3xl border border-[#FDE047]/40 bg-[#FDE047]/10 p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Lock className="h-5 w-5 text-[#FDE047]" />
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#FDE047]">
                  Prediction Submitted
                </p>
                <p className="text-lg font-black text-white">
                  Inn {existingForTarget.inningsNumber}, Over {existingForTarget.overNumber}:{' '}
                  <span className="tabular-nums text-[#FDE047]">{existingForTarget.bucket}</span>{' '}
                  runs
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#0A0A0A] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#FDE047]">
              {existingForTarget.status === 'pending'
                ? 'Awaiting Over Result'
                : `${existingForTarget.points} pts`}
            </span>
          </div>
        </div>
      ) : (
        <div className="mt-6">
          <div
            role="radiogroup"
            aria-label={`Predicted runs for innings ${effectiveInnings}, over ${effectiveOver}`}
            className="grid grid-cols-3 gap-3"
          >
            {PREDICTION_BUCKETS.map((bucket) => {
              const isSelected = selected === bucket;
              return (
                <motion.button
                  key={bucket}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => {
                    setSelected(bucket);
                    setErrorMsg(null);
                  }}
                  className={cn(
                    'flex min-h-[78px] flex-col items-center justify-center rounded-[24px] border px-2 py-4 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047] sm:rounded-[28px] sm:px-3 sm:py-5',
                    isSelected
                      ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A] shadow-cyber'
                      : 'border-white/20 bg-[#171717]/80 text-white backdrop-blur-xl hover:border-[#FDE047]/60 hover:bg-white/10',
                  )}
                >
                  <span className="tabular-nums text-xl font-black sm:text-3xl">
                    {BUCKET_META[bucket].label}
                  </span>
                  <span
                    className={cn(
                      'mt-1 text-[10px] font-bold uppercase tracking-[0.14em]',
                      isSelected ? 'text-[#0A0A0A]/75' : 'text-[#A3A3A3]',
                    )}
                  >
                    {BUCKET_META[bucket].hint}
                  </span>
                </motion.button>
              );
            })}
          </div>

          {errorMsg ? (
            <p role="alert" className="mt-3 text-xs font-semibold text-[#EF4444]">
              {errorMsg}
            </p>
          ) : null}

          <div className="mt-4 flex justify-end">
            <Button
              onClick={handleSubmit}
              disabled={!selected || submitting || scoreboard?.status === 'completed'}
              size="lg"
              className="w-full sm:w-auto"
            >
              {submitting ? 'Locking in…' : 'Lock Prediction'}
            </Button>
          </div>
        </div>
      )}

      {/* Recent Fan Predictions */}
      {user && history.length > 0 ? (
        <div className="mt-8 border-t border-white/10 pt-5">
          <h3 className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#A3A3A3]">
            <Trophy className="h-3.5 w-3.5 text-[#FDE047]" />
            Your Match Calls
          </h3>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {history.slice(0, 6).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs"
              >
                <div>
                  <p className="tabular-nums font-bold text-white">
                    C{p.cycle} · Inn {p.inningsNumber} · Ov {p.overNumber}
                  </p>
                  <p className="text-[#A3A3A3]">
                    Call: <strong className="text-white">{p.bucket}</strong>
                    {p.actualRuns !== null && p.actualRuns !== undefined ? (
                      <span> · Actual: {p.actualRuns} ({p.actualBucket})</span>
                    ) : null}
                  </p>
                </div>
                {p.status === 'scored' ? (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-black uppercase',
                      p.points === 10
                        ? 'bg-[#22C55E]/20 text-[#86EFAC]'
                        : p.points === 3
                          ? 'bg-[#FDE047]/20 text-[#FDE047]'
                          : 'bg-white/10 text-[#A3A3A3]',
                    )}
                  >
                    <CheckCircle2 className="h-3 w-3" />+{p.points}
                  </span>
                ) : p.status === 'void' ? (
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase text-[#A3A3A3]">
                    Void
                  </span>
                ) : (
                  <span className="rounded-full bg-[#60A5FA]/20 px-2.5 py-1 text-[10px] font-bold uppercase text-[#BFDBFE]">
                    Pending
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
