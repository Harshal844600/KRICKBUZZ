'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Volume2, VolumeX, Play, ArrowRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';
import { playBatCrack, playStumpRattle } from '@/components/match/cricket-audio';

type ShotOutcome = {
  id: number;
  runs: 0 | 1 | 2 | 4 | 6 | -1; // -1 = bowled
  title: string;
  subtitle: string;
  color: string;
  endX: number;
  endY: number;
};

/**
 * Interactive timing-based mini-cricket swing widget for the Cyber Yellow hero card.
 * Strictly client-side fun; never mutates the live PostgreSQL demo match score.
 */
export function HeroPitchInteractive() {
  const soundOn = useUiStore((s) => s.soundEnabled);
  const toggleSound = useUiStore((s) => s.toggleSound);

  const [mode, setMode] = useState<'idle' | 'bowling' | 'hit'>('idle');
  const [progress, setProgress] = useState(0);
  const [outcome, setOutcome] = useState<ShotOutcome | null>(null);
  const [stats, setStats] = useState({ runs: 0, balls: 0, sixes: 0 });
  const [swingFlash, setSwingFlash] = useState(false);

  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number>(0);
  const pRef = useRef<number>(0);
  const resolvedRef = useRef<boolean>(false);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const finishBall = useCallback(
    (next: ShotOutcome) => {
      if (resolvedRef.current) return;
      resolvedRef.current = true;
      stopLoop();
      setOutcome(next);
      setMode('hit');
      setStats((s) => ({
        runs: s.runs + (next.runs > 0 ? next.runs : 0),
        balls: s.balls + 1,
        sixes: s.sixes + (next.runs === 6 ? 1 : 0),
      }));
      if (soundOn) {
        if (next.runs === -1) playStumpRattle();
        else if (next.runs === 6) playBatCrack('six');
        else if (next.runs === 4) playBatCrack('four');
        else playBatCrack('soft');
      }
    },
    [soundOn, stopLoop],
  );

  const startBowl = useCallback(() => {
    stopLoop();
    resolvedRef.current = false;
    setSwingFlash(false);
    setOutcome(null);
    setProgress(0);
    pRef.current = 0;
    startRef.current = performance.now();
    setMode('bowling');

    const durationMs = 1180 + Math.random() * 300;
    const tick = (now: number) => {
      const p = Math.min(1.05, (now - startRef.current) / durationMs);
      pRef.current = p;
      setProgress(p);
      if (p >= 1.04 && !resolvedRef.current) {
        finishBall({
          id: Date.now(),
          runs: -1,
          title: 'CLEAN BOWLED!',
          subtitle: 'Tap earlier in the yellow zone!',
          color: '#EF4444',
          endX: 52,
          endY: 74,
        });
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [finishBall, stopLoop]);

  const handleAction = useCallback(() => {
    if (mode !== 'bowling') {
      startBowl();
      return;
    }
    setSwingFlash(true);
    const dist = Math.abs(pRef.current - 0.8);
    if (dist <= 0.08) {
      finishBall({
        id: Date.now(),
        runs: 6,
        title: 'CHAKKA — 6!',
        subtitle: 'Middled into the stands!',
        color: '#FDE047',
        endX: 280,
        endY: 18,
      });
    } else if (dist <= 0.16) {
      finishBall({
        id: Date.now(),
        runs: 4,
        title: 'CHAUKA — 4!',
        subtitle: 'Cracked through the covers!',
        color: '#22C55E',
        endX: 294,
        endY: 42,
      });
    } else if (dist <= 0.25) {
      finishBall({
        id: Date.now(),
        runs: 1,
        title: 'SINGLE (+1)',
        subtitle: 'Worked down to mid-on.',
        color: '#60A5FA',
        endX: 180,
        endY: 56,
      });
    } else {
      finishBall({
        id: Date.now(),
        runs: -1,
        title: 'TIMBER! OUT!',
        subtitle: 'Missed the sweet spot!',
        color: '#EF4444',
        endX: 52,
        endY: 72,
      });
    }
  }, [finishBall, mode, startBowl]);

  useEffect(() => () => stopLoop(), [stopLoop]);

  const ballX = mode === 'bowling' ? 286 - Math.min(1, progress) * 234 : mode === 'hit' ? outcome?.endX ?? 120 : 280;
  const ballY =
    mode === 'bowling'
      ? progress < 0.65
        ? 54 + Math.pow(progress / 0.65, 2) * 34
        : 88 - Math.sin(((progress - 0.65) / 0.35) * Math.PI * 0.6) * 20
      : mode === 'hit'
        ? outcome?.endY ?? 68
        : 68;

  return (
    <div className="mt-5 rounded-[28px] border border-white/15 bg-white/[0.06] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-black uppercase tracking-[0.16em] text-[#FDE047]">
          Interactive Nets · {mode === 'bowling' ? 'TAP TO SWING!' : 'Timing Game'}
        </p>
        <div className="flex items-center gap-2">
          <span className="tabular-nums text-[10px] font-bold text-white/75">
            {stats.runs} ({stats.balls}) · {stats.sixes}×6
          </span>
          <button
            type="button"
            onClick={toggleSound}
            aria-label={soundOn ? 'Mute swing sound' : 'Enable swing sound'}
            className={cn(
              'flex h-8 w-8 items-center justify-center rounded-full border transition',
              soundOn
                ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                : 'border-white/20 text-white/60 hover:text-white',
            )}
          >
            {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={handleAction}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleAction();
          }
        }}
        aria-label={mode === 'bowling' ? 'Swing cricket bat now' : 'Start bowling delivery'}
        className="relative mt-2.5 cursor-pointer select-none touch-manipulation overflow-hidden rounded-2xl bg-[#0B160F] px-2 py-1 ring-1 ring-white/10 transition hover:ring-[#FDE047]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
      >
        <svg viewBox="0 0 320 116" className="h-auto w-full select-none">
          <rect x="0" y="90" width="320" height="26" fill="#152B1B" />
          <line x1="0" y1="90" x2="320" y2="90" stroke="#FDE047" strokeOpacity="0.3" strokeWidth="1" />

          {/* Stumps (scatter on bowled!) */}
          {[40, 48, 56].map((sx, idx) => (
            <motion.rect
              key={sx}
              x={sx}
              y="54"
              width="3.5"
              height="38"
              rx="1.5"
              style={{ transformBox: 'fill-box', transformOrigin: 'bottom center' }}
              fill={outcome?.runs === -1 && mode === 'hit' ? '#EF4444' : '#FDE047'}
              animate={
                outcome?.runs === -1 && mode === 'hit'
                  ? { rotate: idx === 0 ? -48 : idx === 2 ? 44 : 18, y: -14, x: idx * 8 - 8 }
                  : { rotate: 0, y: 0, x: 0 }
              }
              transition={{ type: 'spring', stiffness: 280, damping: 14 }}
            />
          ))}
          <motion.rect
            x="39"
            y="51"
            width="21"
            height="3"
            rx="1.5"
            fill="#FFFFFF"
            animate={
              outcome?.runs === -1 && mode === 'hit'
                ? { y: -24, x: -12, rotate: -60, opacity: 0.4 }
                : { y: 0, x: 0, rotate: 0, opacity: 1 }
            }
          />

          {/* Willow Bat */}
          <motion.g
            style={{ originX: '88px', originY: '32px' }}
            animate={swingFlash ? { rotate: [0, 32, -62, 0] } : { rotate: 0 }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
          >
            <rect x="85" y="18" width="6" height="32" rx="3" fill="#262626" stroke="#FDE047" strokeWidth="1" />
            <rect x="78" y="48" width="20" height="40" rx="5" fill="#E8C68E" stroke="#0A0A0A" strokeWidth="1.5" />
            <line x1="88" y1="54" x2="88" y2="82" stroke="#C69D5E" strokeWidth="1.5" />
          </motion.g>

          {/* Hit trajectory */}
          <AnimatePresence>
            {mode === 'hit' && outcome && outcome.runs > 0 ? (
              <motion.path
                key={`trail-${outcome.id}`}
                d={`M 94 72 Q 165 18 ${outcome.endX} ${outcome.endY}`}
                fill="none"
                stroke={outcome.color}
                strokeWidth="2.5"
                strokeDasharray="6 5"
                initial={{ pathLength: 0, opacity: 0.9 }}
                animate={{ pathLength: 1, opacity: 0 }}
                transition={{ duration: 0.6 }}
              />
            ) : null}
          </AnimatePresence>

          {/* Spinning Cricket Ball */}
          <motion.g
            animate={{ x: ballX, y: ballY, rotate: mode === 'bowling' ? progress * 720 : 0 }}
            transition={{ duration: mode === 'bowling' ? 0 : 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <circle cx="0" cy="0" r="8" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1" />
            <path d="M -6 -3 Q 0 0 6 3" stroke="#FDE047" strokeWidth="1.2" strokeDasharray="2 1.5" fill="none" />
          </motion.g>
        </svg>

        {/* Mini sweet-spot timing bar */}
        <div className="relative mx-2 mb-1.5 h-2 overflow-hidden rounded-full bg-white/10">
          <div className="absolute inset-y-0 bg-[#22C55E]/35" style={{ left: '64%', width: '32%' }} />
          <div className="absolute inset-y-0 bg-[#FDE047]/80" style={{ left: '72%', width: '16%' }} />
          <div
            className="absolute inset-y-0 w-1.5 -translate-x-1/2 rounded-full bg-white"
            style={{ left: `${Math.min(100, progress * 100)}%` }}
          />
        </div>

        <div className="flex items-center justify-between px-2 pb-1.5 text-[11px]">
          <span
            className="font-black uppercase tracking-wider"
            style={{ color: mode === 'bowling' ? '#FDE047' : outcome?.color ?? '#FDE047' }}
          >
            {mode === 'bowling' ? 'TAP TO HIT!' : outcome ? outcome.title : 'Tap to bowl'}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-white/60">
            <Play className="h-2.5 w-2.5 fill-current" />
            {mode === 'bowling' ? 'Hit yellow zone' : outcome ? outcome.subtitle : 'Click here'}
          </span>
        </div>
      </div>

      <Link
        href="/play"
        className="mt-3 flex items-center justify-between rounded-full border border-[#FDE047]/35 bg-[#FDE047]/10 px-4 py-1.5 text-[10px] font-black uppercase tracking-[0.14em] text-[#FDE047] transition hover:bg-[#FDE047] hover:text-[#0A0A0A]"
      >
        <span>Play Full 6-Ball Super Over</span>
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}
