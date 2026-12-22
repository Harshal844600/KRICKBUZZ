'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Volume2, VolumeX, RotateCw } from 'lucide-react';
import { cn } from '@/lib/utils';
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

const OUTCOMES: Omit<ShotOutcome, 'id'>[] = [
  { runs: 6, title: 'MAXIMUM — 6!', subtitle: 'Launched cleanly over long-on!', color: '#FDE047', endX: 256, endY: 22 },
  { runs: 4, title: 'CRACKING FOUR!', subtitle: 'Timed sweetly through the covers.', color: '#22C55E', endX: 292, endY: 44 },
  { runs: 6, title: 'HUGE SIX!', subtitle: 'Straight back over the bowler!', color: '#FDE047', endX: 160, endY: 16 },
  { runs: 2, title: 'QUICK DOUBLE', subtitle: 'Whipped into the gap for two.', color: '#60A5FA', endX: 215, endY: 66 },
  { runs: -1, title: 'CLEAN BOWLED!', subtitle: 'Timber! Off stump cartwheels.', color: '#EF4444', endX: 60, endY: 74 },
  { runs: 1, title: 'ROTATED STRIKE', subtitle: 'Soft hands down to mid-off.', color: '#FFFFFF', endX: 120, endY: 58 },
];

/**
 * Interactive mini-cricket swing widget for the Cyber Yellow hero section.
 * Strictly client-side fun; never mutates the live PostgreSQL demo match score.
 */
export function HeroPitchInteractive() {
  const [swinging, setSwinging] = useState(false);
  const [outcome, setOutcome] = useState<ShotOutcome | null>(null);
  const [stats, setStats] = useState({ runs: 0, balls: 0, sixes: 0 });
  const [soundOn, setSoundOn] = useState(false);
  const [shotIndex, setShotIndex] = useState(0);

  function swingBat() {
    if (swinging) return;
    setSwinging(true);
    const chosen = OUTCOMES[shotIndex % OUTCOMES.length]!;
    setShotIndex((i) => i + 1);

    setTimeout(() => {
      const nextOutcome: ShotOutcome = { ...chosen, id: Date.now() };
      setOutcome(nextOutcome);
      setStats((s) => ({
        runs: s.runs + (chosen.runs > 0 ? chosen.runs : 0),
        balls: s.balls + 1,
        sixes: s.sixes + (chosen.runs === 6 ? 1 : 0),
      }));

      if (soundOn) {
        if (chosen.runs === -1) playStumpRattle();
        else if (chosen.runs === 6) playBatCrack('six');
        else if (chosen.runs === 4) playBatCrack('four');
        else playBatCrack('soft');
      }
    }, 170);

    setTimeout(() => {
      setSwinging(false);
    }, 680);
  }

  return (
    <div className="mt-5 rounded-[28px] border border-white/15 bg-white/[0.06] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-black uppercase tracking-[0.16em] text-[#FDE047]">
          Interactive Nets · Tap to Swing
        </p>
        <div className="flex items-center gap-2">
          <span className="tabular-nums text-[10px] font-bold text-white/75">
            {stats.runs} ({stats.balls}) · {stats.sixes}×6
          </span>
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            aria-label={soundOn ? 'Mute swing sound' : 'Enable swing sound'}
            className={cn(
              'flex h-6 w-6 items-center justify-center rounded-full border transition',
              soundOn
                ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                : 'border-white/20 text-white/60 hover:text-white',
            )}
          >
            {soundOn ? <Volume2 className="h-3 w-3" /> : <VolumeX className="h-3 w-3" />}
          </button>
        </div>
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={swingBat}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            swingBat();
          }
        }}
        aria-label="Swing cricket bat mini-game"
        className="relative mt-2.5 cursor-pointer overflow-hidden rounded-2xl bg-[#0B160F] px-2 py-1 ring-1 ring-white/10 transition hover:ring-[#FDE047]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]"
      >
        <svg viewBox="0 0 320 120" className="h-auto w-full select-none">
          {/* Turf stripe */}
          <rect x="0" y="92" width="320" height="28" fill="#152B1B" />
          <line x1="0" y1="92" x2="320" y2="92" stroke="#FDE047" strokeOpacity="0.3" strokeWidth="1" />

          {/* Stumps (scatter on bowled!) */}
          {[40, 48, 56].map((sx, idx) => (
            <motion.rect
              key={sx}
              x={sx}
              y="56"
              width="3.5"
              height="38"
              rx="1.5"
              style={{ transformBox: 'fill-box', transformOrigin: 'bottom center' }}
              fill="#FDE047"
              animate={
                outcome?.runs === -1 && swinging
                  ? { rotate: idx === 0 ? -48 : idx === 2 ? 44 : 18, y: -14, x: idx * 8 - 8 }
                  : { rotate: 0, y: 0, x: 0 }
              }
              transition={{ type: 'spring', stiffness: 280, damping: 14 }}
            />
          ))}
          {/* Bails */}
          <motion.rect
            x="39"
            y="53"
            width="21"
            height="3"
            rx="1.5"
            fill="#FFFFFF"
            animate={
              outcome?.runs === -1 && swinging
                ? { y: -24, x: -12, rotate: -60, opacity: 0.4 }
                : { y: 0, x: 0, rotate: 0, opacity: 1 }
            }
          />

          {/* Willow Cricket Bat */}
          <motion.g
            style={{ originX: '88px', originY: '32px' }}
            animate={swinging ? { rotate: [0, 32, -62, 0] } : { rotate: 0 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* Handle */}
            <rect x="85" y="18" width="6" height="32" rx="3" fill="#262626" stroke="#FDE047" strokeWidth="1" />
            {/* Blade */}
            <rect x="78" y="48" width="20" height="42" rx="5" fill="#E8C68E" stroke="#0A0A0A" strokeWidth="1.5" />
            <line x1="88" y1="54" x2="88" y2="84" stroke="#C69D5E" strokeWidth="1.5" />
          </motion.g>

          {/* Animated Delivery / Shot Trajectory */}
          <AnimatePresence>
            {swinging && outcome ? (
              <motion.path
                key={`trail-${outcome.id}`}
                d={
                  outcome.runs === -1
                    ? 'M 250 64 Q 160 88 52 72'
                    : `M 94 74 Q 165 20 ${outcome.endX} ${outcome.endY}`
                }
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

          {/* Spinning Stitched Red Cricket Ball */}
          <motion.g
            animate={
              swinging && outcome
                ? outcome.runs === -1
                  ? { x: [180, -14, -44], y: [0, 14, -2], rotate: [0, -540] }
                  : { x: [180, 0, outcome.endX - 96], y: [0, 10, outcome.endY - 72], rotate: [0, 360, 900] }
                : { x: 185, y: 0, rotate: 0 }
            }
            transition={{ duration: 0.56, ease: [0.22, 1, 0.36, 1] }}
          >
            <circle cx="96" cy="70" r="8.5" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1" />
            <path d="M 89 67 Q 96 70 103 73" stroke="#FDE047" strokeWidth="1.2" strokeDasharray="2 1.5" fill="none" />
          </motion.g>
        </svg>

        {/* Result Pill */}
        <div className="flex items-center justify-between px-2 pb-1.5 text-[11px]">
          <span
            className="font-black uppercase tracking-wider"
            style={{ color: outcome?.color ?? '#FDE047' }}
          >
            {outcome ? `${outcome.title}` : 'Ready on Strike'}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-white/60">
            <RotateCw className="h-3 w-3" />
            {outcome ? outcome.subtitle : 'Click to bowl'}
          </span>
        </div>
      </div>
    </div>
  );
}
