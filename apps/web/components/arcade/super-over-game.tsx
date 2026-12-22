'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Flame,
  Zap,
  Shield,
} from 'lucide-react';
import { useUiStore } from '@/stores/ui-store';
import {
  playAppealTone,
  playBatCrack,
  playDholBeat,
  playStumpRattle,
} from '@/components/match/cricket-audio';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

type StadiumKey = 'wankhede' | 'chinnaswamy' | 'eden';
type ShotType = 'defend' | 'drive' | 'loft';
type Phase = 'idle' | 'bowling' | 'result' | 'gameover';

interface DeliverySpec {
  name: string;
  durationMs: number;
  bounceAt: number; // 0..1 progress
  bounceHeight: number;
  color: string;
}

const STADIUMS: Record<
  StadiumKey,
  { name: string; target: number; badge: string; accent: string }
> = {
  chinnaswamy: { name: 'Chinnaswamy', target: 14, badge: 'Easy · Chase 15', accent: '#22C55E' },
  wankhede: { name: 'Wankhede', target: 17, badge: 'Pro · Chase 18', accent: '#FDE047' },
  eden: { name: 'Eden Gardens', target: 20, badge: 'Legend · Chase 21', accent: '#EF4444' },
};

const DELIVERIES: DeliverySpec[] = [
  { name: 'Fast Yorker', durationMs: 1120, bounceAt: 0.78, bounceHeight: 16, color: '#EF4444' },
  { name: 'Good Length Seam', durationMs: 1320, bounceAt: 0.62, bounceHeight: 34, color: '#FDE047' },
  { name: 'Sharp Bouncer', durationMs: 1240, bounceAt: 0.45, bounceHeight: 54, color: '#F97316' },
  { name: 'Looping Off-Spin', durationMs: 1580, bounceAt: 0.68, bounceHeight: 42, color: '#60A5FA' },
  { name: 'Slower Cutter', durationMs: 1650, bounceAt: 0.58, bounceHeight: 28, color: '#22C55E' },
];

interface BallOutcome {
  token: string;
  runs: number;
  wicket: boolean;
  headline: string;
  detail: string;
  color: string;
  endX: number;
  endY: number;
}

const MAX_BALLS = 6;
const MAX_WICKETS = 2;
const BEST_KEY = 'krikbuzz-super-over-best';

export function SuperOverGame() {
  const soundEnabled = useUiStore((s) => s.soundEnabled);
  const toggleSound = useUiStore((s) => s.toggleSound);

  const [stadium, setStadium] = useState<StadiumKey>('wankhede');
  const [phase, setPhase] = useState<Phase>('idle');
  const [shotType, setShotType] = useState<ShotType>('loft');
  const [runs, setRuns] = useState(0);
  const [wickets, setWickets] = useState(0);
  const [ballsBowled, setBallsBowled] = useState(0);
  const [history, setHistory] = useState<BallOutcome[]>([]);
  const [currentDelivery, setCurrentDelivery] = useState<DeliverySpec>(DELIVERIES[1]!);
  const [progress, setProgress] = useState(0);
  const [lastOutcome, setLastOutcome] = useState<BallOutcome | null>(null);
  const [swingFlash, setSwingFlash] = useState(false);
  const [bestScore, setBestScore] = useState(0);

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const progressRef = useRef<number>(0);
  const resolvedRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem(BEST_KEY) ?? '0');
      if (Number.isFinite(saved) && saved > 0) setBestScore(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const targetScore = STADIUMS[stadium].target + 1;
  const runsNeeded = Math.max(0, targetScore - runs);
  const ballsLeft = MAX_BALLS - ballsBowled;
  const won = runs >= targetScore;

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const commitOutcome = useCallback(
    (outcome: BallOutcome) => {
      if (resolvedRef.current) return;
      resolvedRef.current = true;
      stopLoop();

      setLastOutcome(outcome);
      setHistory((prev) => [...prev, outcome]);

      const nextRuns = runs + outcome.runs;
      const nextWickets = wickets + (outcome.wicket ? 1 : 0);
      const nextBalls = ballsBowled + 1;

      setRuns(nextRuns);
      setWickets(nextWickets);
      setBallsBowled(nextBalls);

      if (soundEnabled) {
        if (outcome.wicket) playStumpRattle();
        else if (outcome.runs === 6) playBatCrack('six');
        else if (outcome.runs === 4) playBatCrack('four');
        else if (outcome.runs > 0) playBatCrack('soft');
        else playAppealTone();
      }

      if (nextRuns >= targetScore || nextWickets >= MAX_WICKETS || nextBalls >= MAX_BALLS) {
        setPhase('gameover');
        if (nextRuns > bestScore) {
          setBestScore(nextRuns);
          try {
            window.localStorage.setItem(BEST_KEY, String(nextRuns));
          } catch {
            // ignore
          }
        }
        if (soundEnabled && nextRuns >= targetScore) {
          setTimeout(() => playDholBeat(), 200);
        }
      } else {
        setPhase('result');
      }
    },
    [ballsBowled, bestScore, runs, soundEnabled, stopLoop, targetScore, wickets],
  );

  const startDelivery = useCallback(() => {
    if (phase === 'bowling' || phase === 'gameover') return;
    stopLoop();
    resolvedRef.current = false;
    setSwingFlash(false);

    const spec = DELIVERIES[Math.floor(Math.random() * DELIVERIES.length)]!;
    setCurrentDelivery(spec);
    setLastOutcome(null);
    setProgress(0);
    progressRef.current = 0;
    startTimeRef.current = performance.now();
    setPhase('bowling');

    const tick = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const p = Math.min(1.06, elapsed / spec.durationMs);
      progressRef.current = p;
      setProgress(p);

      if (p >= 1.05 && !resolvedRef.current) {
        commitOutcome({
          token: 'W',
          runs: 0,
          wicket: true,
          headline: 'CLEAN BOWLED!',
          detail: `${spec.name} crashed into off stump before you swung!`,
          color: '#EF4444',
          endX: 72,
          endY: 165,
        });
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [commitOutcome, phase, stopLoop]);

  const swing = useCallback(
    (chosenShot?: ShotType) => {
      if (phase !== 'bowling' || resolvedRef.current) return;
      const shot = chosenShot ?? shotType;
      setShotType(shot);
      setSwingFlash(true);

      const p = progressRef.current;
      // Sweet spot window: 0.74..0.92 (center ~0.83)
      const dist = Math.abs(p - 0.83);

      let outcome: BallOutcome;
      if (dist <= 0.065) {
        if (shot === 'loft') {
          outcome = {
            token: '6',
            runs: 6,
            wicket: false,
            headline: 'CHAKKA!! PERFECT TIMING!',
            detail: `Launched ${currentDelivery.name} 102m into the stands!`,
            color: '#FDE047',
            endX: 545,
            endY: 32,
          };
        } else if (shot === 'drive') {
          outcome = {
            token: '4',
            runs: 4,
            wicket: false,
            headline: 'CHAUKA!! CRISP COVER DRIVE!',
            detail: 'Middled straight past extra cover to the rope!',
            color: '#22C55E',
            endX: 565,
            endY: 112,
          };
        } else {
          outcome = {
            token: '2',
            runs: 2,
            wicket: false,
            headline: 'SOFT HANDS · TWO RUNS',
            detail: 'Steered cleanly into the gap and ran hard!',
            color: '#60A5FA',
            endX: 390,
            endY: 145,
          };
        }
      } else if (dist <= 0.145) {
        if (shot === 'loft') {
          const big = p < 0.83;
          outcome = big
            ? {
                token: '4',
                runs: 4,
                wicket: false,
                headline: 'ONE-BOUNCE FOUR!',
                detail: 'Just slightly early, still clears the infield!',
                color: '#22C55E',
                endX: 525,
                endY: 96,
              }
            : {
                token: 'W',
                runs: 0,
                wicket: true,
                headline: 'CAUGHT AT LONG-ON!',
                detail: 'Mistimed late loft straight to the fielder!',
                color: '#EF4444',
                endX: 430,
                endY: 56,
              };
        } else if (shot === 'drive') {
          outcome = {
            token: '1',
            runs: 1,
            wicket: false,
            headline: 'ROTATED STRIKE (+1)',
            detail: 'Collected a sharp single off the edge of the bat.',
            color: '#FFFFFF',
            endX: 340,
            endY: 165,
          };
        } else {
          outcome = {
            token: '1',
            runs: 1,
            wicket: false,
            headline: 'QUICK SINGLE (+1)',
            detail: 'Safe tuck to mid-on keeps the chase alive.',
            color: '#FFFFFF',
            endX: 300,
            endY: 175,
          };
        }
      } else if (dist <= 0.24) {
        outcome = {
          token: '0',
          runs: 0,
          wicket: false,
          headline: p < 0.83 ? 'TOO EARLY · DOT' : 'TOO LATE · DOT',
          detail: 'Watch the yellow sweet-spot marker closely!',
          color: '#A3A3A3',
          endX: 210,
          endY: 192,
        };
      } else {
        outcome = {
          token: 'W',
          runs: 0,
          wicket: true,
          headline: 'TIMBER! MISSED IT!',
          detail: 'Huge swing, clean bowled! Off stump goes flying.',
          color: '#EF4444',
          endX: 72,
          endY: 158,
        };
      }

      commitOutcome(outcome);
    },
    [commitOutcome, currentDelivery.name, phase, shotType],
  );

  const resetMatch = useCallback(
    (nextStadium?: StadiumKey) => {
      stopLoop();
      resolvedRef.current = false;
      if (nextStadium) setStadium(nextStadium);
      setPhase('idle');
      setRuns(0);
      setWickets(0);
      setBallsBowled(0);
      setHistory([]);
      setProgress(0);
      progressRef.current = 0;
      setLastOutcome(null);
      setSwingFlash(false);
    },
    [stopLoop],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (phase === 'bowling') swing();
        else if (phase === 'idle' || phase === 'result') startDelivery();
        else resetMatch();
      } else if (e.key === '1') {
        setShotType('defend');
        if (phase === 'bowling') swing('defend');
      } else if (e.key === '2') {
        setShotType('drive');
        if (phase === 'bowling') swing('drive');
      } else if (e.key === '3') {
        setShotType('loft');
        if (phase === 'bowling') swing('loft');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, resetMatch, startDelivery, swing]);

  useEffect(() => () => stopLoop(), [stopLoop]);

  // Compute live ball SVG coords (right-to-left delivery arc with pitch bounce)
  const clampedP = Math.min(1, progress);
  const ballX = phase === 'idle' ? 520 : 520 - clampedP * 428;
  const bounceP = currentDelivery.bounceAt;
  let ballY = 148;
  if (phase === 'bowling') {
    if (clampedP <= bounceP) {
      const t = clampedP / bounceP;
      ballY = 110 + t * t * 92;
    } else {
      const t = (clampedP - bounceP) / Math.max(0.01, 1 - bounceP);
      ballY = 202 - Math.sin(t * Math.PI * 0.65) * currentDelivery.bounceHeight;
    }
  } else if (phase === 'result' || phase === 'gameover') {
    ballY = lastOutcome?.endY ?? 150;
  }

  return (
    <div className="space-y-6">
      {/* Stadium Difficulty Selector & Top Scoreboard */}
      <div className="glass-panel-dark p-5 md:p-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(STADIUMS) as StadiumKey[]).map((key) => {
              const active = stadium === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => resetMatch(key)}
                  className={cn(
                    'rounded-full border px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider transition',
                    active
                      ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                      : 'border-white/15 bg-white/[0.06] text-white/75 hover:text-white',
                  )}
                >
                  {STADIUMS[key].name} · {STADIUMS[key].badge}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE047]/35 bg-[#FDE047]/10 px-3 py-1.5 text-[11px] font-black uppercase text-[#FDE047]">
              <Trophy className="h-3.5 w-3.5" />
              Best: <span className="tabular-nums">{bestScore}</span>
            </span>
            <button
              type="button"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-full border transition',
                soundEnabled
                  ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                  : 'border-white/20 bg-white/10 text-white/75 hover:text-white',
              )}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Live Super Over HUD */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-3xl border border-white/15 bg-white/[0.06] p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">Score</p>
            <p className="tabular-nums text-4xl font-black text-white">
              {runs}
              <span className="text-[#FDE047]">/{wickets}</span>
            </p>
          </div>
          <div className="rounded-3xl border border-white/15 bg-white/[0.06] p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">Target</p>
            <p className="tabular-nums text-4xl font-black text-[#FDE047]">{targetScore}</p>
          </div>
          <div className="rounded-3xl border border-white/15 bg-white/[0.06] p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">Need</p>
            <p className="tabular-nums text-4xl font-black text-[#22C55E]">
              {won ? 'WIN' : runsNeeded}
            </p>
          </div>
          <div className="rounded-3xl border border-white/15 bg-white/[0.06] p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">Balls Left</p>
            <p className="tabular-nums text-4xl font-black text-white">{ballsLeft}</p>
          </div>
        </div>

        {/* Main Animated Stadium Pitch */}
        <div className="relative mt-5 overflow-hidden rounded-[32px] border border-white/20 bg-gradient-to-b from-[#0C1C24] via-[#0E2417] to-[#0A0A0A] p-3">
          {/* Floodlight glows */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-10 top-0 h-32 w-48 rounded-full bg-[#FDE047]/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-10 top-0 h-32 w-48 rounded-full bg-[#F97316]/12 blur-3xl"
          />

          <svg
            viewBox="0 0 600 240"
            className="h-auto w-full select-none"
            role="img"
            aria-label="Interactive Super Over cricket pitch"
          >
            {/* Crowd stands silhouette */}
            <rect x="0" y="0" width="600" height="120" fill="rgba(10,10,10,0.35)" />
            <ellipse cx="300" cy="195" rx="340" ry="60" fill="#173822" />
            {/* 22-yard pitch strip */}
            <polygon points="75,208 525,208 505,190 95,190" fill="#C9A875" opacity="0.92" />
            <line x1="120" y1="186" x2="120" y2="212" stroke="#FFFFFF" strokeWidth="2.5" />
            <line x1="480" y1="186" x2="480" y2="212" stroke="#FFFFFF" strokeWidth="2.5" />

            {/* Batter stumps (left) */}
            {[74, 83, 92].map((sx, idx) => (
              <motion.rect
                key={sx}
                x={sx}
                y="148"
                width="4"
                height="52"
                rx="2"
                style={{ transformBox: 'fill-box', transformOrigin: 'bottom center' }}
                fill={lastOutcome?.wicket ? '#EF4444' : '#FDE047'}
                animate={
                  lastOutcome?.wicket && phase !== 'bowling'
                    ? { rotate: idx === 0 ? -48 : idx === 2 ? 42 : 18, y: -16, x: idx * 8 - 10 }
                    : { rotate: 0, y: 0, x: 0 }
                }
                transition={{ type: 'spring', stiffness: 260, damping: 14 }}
              />
            ))}
            {/* Bails */}
            <motion.rect
              x="73"
              y="144"
              width="24"
              height="4"
              rx="2"
              fill="#FFFFFF"
              animate={
                lastOutcome?.wicket && phase !== 'bowling'
                  ? { y: -32, x: -18, rotate: -70, opacity: 0.4 }
                  : { y: 0, x: 0, rotate: 0, opacity: 1 }
              }
            />

            {/* Bowler stumps (right) */}
            {[508, 517, 526].map((sx) => (
              <rect key={sx} x={sx} y="156" width="3.5" height="40" rx="1.5" fill="#FDE047" opacity="0.85" />
            ))}

            {/* Animated Willow Bat */}
            <motion.g
              style={{ originX: '132px', originY: '112px' }}
              animate={
                swingFlash
                  ? { rotate: [0, 34, -74, 0] }
                  : { rotate: shotType === 'loft' ? 14 : shotType === 'defend' ? -8 : 4 }
              }
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            >
              <rect x="128" y="96" width="7" height="38" rx="3.5" fill="#262626" stroke="#FDE047" strokeWidth="1.2" />
              <rect x="121" y="132" width="21" height="58" rx="6" fill="#E8C68E" stroke="#0A0A0A" strokeWidth="2" />
              <line x1="131.5" y1="140" x2="131.5" y2="180" stroke="#C69D5E" strokeWidth="2" />
            </motion.g>

            {/* Shot trajectory arc after hit */}
            <AnimatePresence>
              {lastOutcome && !lastOutcome.wicket && (phase === 'result' || phase === 'gameover') ? (
                <motion.path
                  key={`arc-${ballsBowled}`}
                  d={`M 135 162 Q 290 ${lastOutcome.runs >= 6 ? 10 : 95} ${lastOutcome.endX} ${lastOutcome.endY}`}
                  fill="none"
                  stroke={lastOutcome.color}
                  strokeWidth="4"
                  strokeDasharray="8 6"
                  initial={{ pathLength: 0, opacity: 1 }}
                  animate={{ pathLength: 1, opacity: 0.8 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45 }}
                />
              ) : null}
            </AnimatePresence>

            {/* Spinning Stitched Red Leather Ball */}
            <motion.g
              animate={{
                x:
                  phase === 'result' || phase === 'gameover'
                    ? lastOutcome?.endX ?? 120
                    : ballX,
                y: ballY,
                rotate: phase === 'bowling' ? clampedP * 1080 : 0,
              }}
              transition={{
                duration: phase === 'bowling' ? 0 : 0.38,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              <circle cx="0" cy="0" r="10" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.5" />
              <path
                d="M -7 -4 Q 0 0 7 4"
                stroke="#FDE047"
                strokeWidth="1.5"
                strokeDasharray="2.5 2"
                fill="none"
              />
            </motion.g>
          </svg>

          {/* Delivery tag + Outcome Overlay */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-3 pb-2">
            <span className="rounded-full bg-white/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white/90">
              {phase === 'bowling'
                ? `Incoming: ${currentDelivery.name}`
                : phase === 'gameover'
                  ? won
                    ? 'Super Over Won!'
                    : 'Super Over Finished'
                  : 'Ready at the crease'}
            </span>
            {lastOutcome ? (
              <span
                className="text-xs font-black uppercase tracking-wider sm:text-sm"
                style={{ color: lastOutcome.color }}
              >
                {lastOutcome.headline} — {lastOutcome.detail}
              </span>
            ) : null}
          </div>
        </div>

        {/* Live Sweet-Spot Timing Bar */}
        <div className="mt-4">
          <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
            <span>Release</span>
            <span className="text-[#FDE047]">Sweet Spot Timing Meter</span>
            <span>Stumps</span>
          </div>
          <div className="relative h-5 w-full overflow-hidden rounded-full border border-white/15 bg-white/[0.06]">
            {/* Good zone */}
            <div
              className="absolute inset-y-0 bg-[#22C55E]/30"
              style={{ left: '68.5%', width: '29%' }}
            />
            {/* Perfect sweet spot */}
            <div
              className="absolute inset-y-0 bg-[#FDE047]/65"
              style={{ left: '76.5%', width: '13%' }}
            />
            {/* Moving ball marker */}
            <div
              className="absolute inset-y-0 w-2 -translate-x-1/2 rounded-full bg-white shadow-[0_0_12px_#FFFFFF]"
              style={{ left: `${Math.min(100, clampedP * 100)}%` }}
            />
          </div>
        </div>

        {/* Shot Selector & Action Controls */}
        <div className="mt-5 grid gap-3 sm:grid-cols-[1.2fr_1fr]">
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { key: 'defend', label: 'Push (1)', icon: Shield, hint: '1–2 Runs' },
                { key: 'drive', label: 'Drive (2)', icon: Zap, hint: 'Safe 4' },
                { key: 'loft', label: 'Loft (3)', icon: Flame, hint: 'Risky 6' },
              ] as const
            ).map(({ key, label, icon: Icon, hint }) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setShotType(key);
                  if (phase === 'bowling') swing(key);
                }}
                className={cn(
                  'flex flex-col items-center rounded-2xl border px-3 py-3 transition',
                  shotType === key
                    ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                    : 'border-white/15 bg-white/[0.05] text-white/85 hover:bg-white/10',
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="mt-1 text-[11px] font-black uppercase">{label}</span>
                <span
                  className={cn(
                    'text-[9px] font-bold uppercase',
                    shotType === key ? 'text-[#0A0A0A]/70' : 'text-[#A3A3A3]',
                  )}
                >
                  {hint}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {phase === 'bowling' ? (
              <Button
                size="lg"
                onClick={() => swing()}
                className="h-full min-h-[64px] w-full text-base"
              >
                SWING! (Space)
              </Button>
            ) : phase === 'gameover' ? (
              <Button
                size="lg"
                onClick={() => resetMatch()}
                className="h-full min-h-[64px] w-full text-base"
              >
                <RotateCcw className="h-5 w-5" />
                Play Rematch
              </Button>
            ) : (
              <Button
                size="lg"
                onClick={startDelivery}
                className="h-full min-h-[64px] w-full text-base"
              >
                <Play className="h-5 w-5 fill-[#0A0A0A]" />
                {phase === 'idle' ? 'Face Ball 1 (Space)' : `Face Ball ${ballsBowled + 1}`}
              </Button>
            )}
          </div>
        </div>

        {/* Ball-by-Ball Strip */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
              Super Over
            </span>
            {Array.from({ length: MAX_BALLS }, (_, i) => {
              const item = history[i];
              return (
                <span
                  key={i}
                  className={cn(
                    'tabular-nums flex h-9 w-9 items-center justify-center rounded-full border text-xs font-black',
                    !item
                      ? 'border-dashed border-white/20 text-white/30'
                      : item.wicket
                        ? 'border-[#EF4444] bg-[#EF4444] text-white'
                        : item.runs === 6
                          ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                          : item.runs === 4
                            ? 'border-[#22C55E] bg-[#22C55E] text-[#0A0A0A]'
                            : 'border-white/20 bg-white/10 text-white',
                  )}
                >
                  {item ? item.token : i + 1}
                </span>
              );
            })}
          </div>
          <span className="text-[10px] font-semibold text-[#A3A3A3]">
            Practice arcade · does not affect the live PostgreSQL demo match
          </span>
        </div>
      </div>

      {/* Game Over Victory / Defeat Banner */}
      <AnimatePresence>
        {phase === 'gameover' ? (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0 }}
            className={cn(
              'rounded-[32px] border-2 p-7 text-center',
              won
                ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                : 'border-[#EF4444]/60 bg-[#EF4444]/15 text-white',
            )}
          >
            <p className="text-3xl font-black uppercase tracking-tight sm:text-4xl">
              {won ? 'VICTORY! DHOL BAJAO!' : 'BOWLED OUT · TRY AGAIN!'}
            </p>
            <p className={cn('mt-2 text-sm font-bold', won ? 'text-[#0A0A0A]/80' : 'text-white/80')}>
              Finished {runs}/{wickets} in {ballsBowled} ball{ballsBowled === 1 ? '' : 's'} at{' '}
              {STADIUMS[stadium].name} (Target {targetScore}).
            </p>
            <Button
              variant={won ? 'onyx' : 'cyber'}
              size="lg"
              onClick={() => resetMatch()}
              className="mt-5"
            >
              <RotateCcw className="h-4 w-4" />
              Chase Again
            </Button>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
