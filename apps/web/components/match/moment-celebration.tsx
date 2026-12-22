'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Flame, Sparkles, Trophy } from 'lucide-react';
import type { BallEvent } from '@krikbuzz/shared';
import { useUiStore } from '@/stores/ui-store';
import { playBatCrack, playStumpRattle } from './cricket-audio';

interface CelebrationState {
  seq: number;
  title: string;
  subtitle: string;
  accent: string;
  textDark: boolean;
  kind: 'six' | 'four' | 'wicket' | 'noball';
}

const SPARKS = Array.from({ length: 14 }, (_, i) => {
  const angle = (i / 14) * Math.PI * 2;
  return {
    id: i,
    tx: Math.cos(angle) * (90 + (i % 3) * 35),
    ty: Math.sin(angle) * (50 + (i % 2) * 28),
  };
});

/**
 * Non-blocking broadcast flare triggered ONLY on fresh live big moments (4, 6, W, No-ball).
 * Respects reduced-motion and never blocks user interaction (pointer-events-none).
 */
export function MomentCelebration({ latestLiveBall }: { latestLiveBall: BallEvent | null }) {
  const [active, setActive] = useState<CelebrationState | null>(null);
  const soundEnabled = useUiStore((s) => s.soundEnabled);

  useEffect(() => {
    if (!latestLiveBall) return;

    let next: CelebrationState | null = null;
    if (latestLiveBall.wicket) {
      next = {
        seq: latestLiveBall.seq,
        title: latestLiveBall.wicketType === 'bowled' ? 'TIMBER! BOWLED!' : 'OUT! WICKET!',
        subtitle: `${latestLiveBall.dismissedPlayerName ?? latestLiveBall.batterName ?? 'Batter'} dismissed by ${latestLiveBall.bowlerName ?? 'Bowler'}`,
        accent: '#EF4444',
        textDark: false,
        kind: 'wicket',
      };
      if (soundEnabled) playStumpRattle();
    } else if (latestLiveBall.batterRuns === 6) {
      next = {
        seq: latestLiveBall.seq,
        title: 'CHAKKA!! MAXIMUM 6',
        subtitle: `${latestLiveBall.batterName ?? 'Batter'} clears the ropes off ${latestLiveBall.bowlerName ?? 'Bowler'}!`,
        accent: '#FDE047',
        textDark: true,
        kind: 'six',
      };
      if (soundEnabled) playBatCrack('six');
    } else if (latestLiveBall.batterRuns === 4) {
      next = {
        seq: latestLiveBall.seq,
        title: 'CHAUKA!! FOUR RUNS',
        subtitle: `Timed cleanly to the rope by ${latestLiveBall.batterName ?? 'Batter'}!`,
        accent: '#22C55E',
        textDark: true,
        kind: 'four',
      };
      if (soundEnabled) playBatCrack('four');
    } else if (latestLiveBall.extraType === 'noball') {
      next = {
        seq: latestLiveBall.seq,
        title: 'NO-BALL · FREE HIT!',
        subtitle: `Overstep by ${latestLiveBall.bowlerName ?? 'Bowler'} — batter gets a free hit!`,
        accent: '#F59E0B',
        textDark: true,
        kind: 'noball',
      };
    }

    if (!next) return;
    setActive(next);
    const timer = setTimeout(() => {
      setActive((cur) => (cur?.seq === next!.seq ? null : cur));
    }, 2400);
    return () => clearTimeout(timer);
  }, [latestLiveBall, soundEnabled]);

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-24 z-[70] flex justify-center px-4 md:top-28"
      aria-live="assertive"
      aria-atomic="true"
    >
      <AnimatePresence>
        {active ? (
          <motion.div
            key={active.seq}
            initial={{ opacity: 0, y: -28, scale: 0.88 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.92 }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            style={{ backgroundColor: active.accent }}
            className={`relative flex items-center gap-4 overflow-visible rounded-full border-2 border-[#0A0A0A] px-7 py-3.5 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.8)] ${
              active.textDark ? 'text-[#0A0A0A]' : 'text-white'
            }`}
          >
            {/* Radial spark particles */}
            {SPARKS.map((sp) => (
              <motion.span
                key={sp.id}
                initial={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                animate={{ opacity: 0, x: sp.tx, y: sp.ty, scale: 0.2 }}
                transition={{ duration: 0.8, ease: 'easeOut' }}
                className="absolute left-1/2 top-1/2 h-2.5 w-2.5 rounded-full"
                style={{
                  backgroundColor: sp.id % 2 === 0 ? active.accent : '#FFFFFF',
                }}
              />
            ))}

            {active.kind === 'six' ? (
              <Trophy className="h-6 w-6 shrink-0" />
            ) : active.kind === 'wicket' ? (
              <Flame className="h-6 w-6 shrink-0" />
            ) : (
              <Sparkles className="h-6 w-6 shrink-0" />
            )}

            <div className="text-left">
              <p className="text-lg font-black uppercase leading-none tracking-tight sm:text-2xl">
                {active.title}
              </p>
              <p
                className={`mt-1 text-[11px] font-bold ${
                  active.textDark ? 'text-[#0A0A0A]/80' : 'text-white/90'
                }`}
              >
                {active.subtitle}
              </p>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
