'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera,
  Flame,
  Pause,
  Play,
  Sparkles,
  Sun,
  CloudRain,
  Moon,
  Volume2,
  VolumeX,
  Zap,
  RotateCcw,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type EnvMode = 'cyber' | 'dusk' | 'monsoon' | 'final';
type CamMode = 'broadcast' | 'aerial' | 'pitch';
type ShotOutcome = '6' | '4' | '2' | 'W';

interface ShotArc {
  id: number;
  targetX: number; // % in SVG viewBox (0..1000)
  targetY: number; // % in SVG viewBox (0..560)
  outcome: ShotOutcome;
  label: string;
  distanceM: number;
  speedKmh: number;
  color: string;
}

interface BurstParticle {
  id: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
  color: string;
  size: number;
}

const ENV_THEMES: Record<
  EnvMode,
  {
    name: string;
    short: string;
    icon: React.ComponentType<{ className?: string }>;
    skyBg: string;
    accent: string;
    accentSoft: string;
    ropeColor: string;
    turfOuter: string;
    turfInner: string;
    floodlight: string;
    crowdGlow: string;
    ribbonText: string;
    baseDb: number;
  }
> = {
  cyber: {
    name: 'Cyber Night',
    short: 'Cyber',
    icon: Zap,
    skyBg: 'radial-gradient(ellipse at 50% 0%, #2a2407 0%, #0d0d10 48%, #050507 100%)',
    accent: '#FDE047',
    accentSoft: 'rgba(253, 224, 71, 0.22)',
    ropeColor: '#FDE047',
    turfOuter: '#0d2b1d',
    turfInner: '#155033',
    floodlight: '#FEF08A',
    crowdGlow: 'rgba(253, 224, 71, 0.45)',
    ribbonText: 'KRIKBUZZ LIVE · HAR BALL · HAR SIX · HAR FAN · CYBER ARENA 2026 · ',
    baseDb: 96,
  },
  dusk: {
    name: 'Wankhede Dusk',
    short: 'Dusk',
    icon: Sun,
    skyBg: 'radial-gradient(ellipse at 50% 10%, #5c2112 0%, #251026 46%, #07060a 100%)',
    accent: '#FB923C',
    accentSoft: 'rgba(251, 146, 60, 0.22)',
    ropeColor: '#FDBA74',
    turfOuter: '#14261a',
    turfInner: '#1f492d',
    floodlight: '#FFE4C4',
    crowdGlow: 'rgba(251, 146, 60, 0.48)',
    ribbonText: 'MUMBAI NIGHTS · WANKHEDE VIBES · LIVE STADIUM ATMOSPHERE · ',
    baseDb: 102,
  },
  monsoon: {
    name: 'Monsoon Mist',
    short: 'Monsoon',
    icon: CloudRain,
    skyBg: 'radial-gradient(ellipse at 50% 0%, #0c3547 0%, #091522 50%, #04070d 100%)',
    accent: '#38BDF8',
    accentSoft: 'rgba(56, 189, 248, 0.22)',
    ropeColor: '#7DD3FC',
    turfOuter: '#082623',
    turfInner: '#0e4a42',
    floodlight: '#BAE6FD',
    crowdGlow: 'rgba(56, 189, 248, 0.45)',
    ribbonText: 'ELECTRIC RAIN · FLOODLIGHTS ON · BALL SPEED 145+ KM/H · ',
    baseDb: 94,
  },
  final: {
    name: 'Final Over Hype',
    short: 'Final Over',
    icon: Moon,
    skyBg: 'radial-gradient(ellipse at 50% 0%, #4b0d1b 0%, #1c0b16 48%, #060508 100%)',
    accent: '#EF4444',
    accentSoft: 'rgba(239, 68, 68, 0.24)',
    ropeColor: '#FDE047',
    turfOuter: '#0f291c',
    turfInner: '#194b31',
    floodlight: '#FECACA',
    crowdGlow: 'rgba(239, 68, 68, 0.55)',
    ribbonText: '6 NEEDED OFF 1 · HEARTBEAT 180 BPM · STADIUM ERUPTS · ',
    baseDb: 118,
  },
};

const CAM_TRANSFORMS: Record<CamMode, { rotateX: number; scale: number; label: string }> = {
  broadcast: { rotateX: 34, scale: 1.0, label: 'Broadcast' },
  aerial: { rotateX: 8, scale: 0.94, label: 'Aerial 360°' },
  pitch: { rotateX: 52, scale: 1.12, label: 'Pitch Cam' },
};

const FIELD_ZONES = [
  { id: 'sightscreen', label: 'Long-On', x: 500, y: 120, outcome: '6' as ShotOutcome },
  { id: 'midwicket', label: 'Mid-Wicket', x: 225, y: 205, outcome: '6' as ShotOutcome },
  { id: 'cover', label: 'Extra Cover', x: 775, y: 205, outcome: '4' as ShotOutcome },
  { id: 'point', label: 'Deep Point', x: 830, y: 315, outcome: '4' as ShotOutcome },
  { id: 'squareleg', label: 'Square Leg', x: 170, y: 315, outcome: '4' as ShotOutcome },
  { id: 'fineleg', label: 'Fine Leg', x: 300, y: 430, outcome: '2' as ShotOutcome },
  { id: 'thirdman', label: 'Third Man', x: 700, y: 430, outcome: '2' as ShotOutcome },
];

const OUTCOME_META: Record<ShotOutcome, { color: string; title: string; runs: number }> = {
  '6': { color: '#FDE047', title: 'MONSTER SIX!', runs: 6 },
  '4': { color: '#22C55E', title: 'CRACKING FOUR!', runs: 4 },
  '2': { color: '#60A5FA', title: 'QUICK DOUBLE!', runs: 2 },
  W: { color: '#EF4444', title: 'TIMBER! WICKET!', runs: 0 },
};

const RAIN_DROPS = Array.from({ length: 28 }, (_, i) => ({
  id: i,
  left: ((i * 37) % 100),
  delay: (i * 0.13) % 1.4,
  dur: 0.7 + ((i * 19) % 5) * 0.12,
}));

const CROWD_DOTS = Array.from({ length: 120 }, (_, i) => {
  const ring = i % 3;
  const angle = (i / 120) * Math.PI * 2 * 3 + ring * 0.21;
  const rx = 385 + ring * 34;
  const ry = 198 + ring * 21;
  return {
    id: i,
    cx: 500 + Math.cos(angle) * rx,
    cy: 295 + Math.sin(angle) * ry,
    ring,
    phase: (i * 0.31) % 3,
  };
});

function playStadiumSfx(type: 'hit' | 'wicket' | 'roar', enabled: boolean) {
  if (!enabled || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (type === 'hit') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.16, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } else if (type === 'wicket') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(280, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(75, ctx.currentTime + 0.25);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.26);
      osc.start();
      osc.stop(ctx.currentTime + 0.28);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(140, ctx.currentTime);
      osc.frequency.linearRampToValueAtTime(240, ctx.currentTime + 0.28);
      osc.frequency.exponentialRampToValueAtTime(110, ctx.currentTime + 0.55);
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.58);
      osc.start();
      osc.stop(ctx.currentTime + 0.6);
    }
  } catch {
    // Ignore audio context restrictions
  }
}

export function InteractiveStadiumArena() {
  const [env, setEnv] = useState<EnvMode>('cyber');
  const [cam, setCam] = useState<CamMode>('broadcast');
  const [soundOn, setSoundOn] = useState(false);
  const [autoPlay, setAutoPlay] = useState(true);
  const [isHovering, setIsHovering] = useState(false);
  const [autoTilt, setAutoTilt] = useState({ x: 0, y: 0 });
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [activeShot, setActiveShot] = useState<ShotArc | null>(null);
  const [bursts, setBursts] = useState<BurstParticle[]>([]);
  const [lightShowActive, setLightShowActive] = useState(false);
  const [crowdWaveTick, setCrowdWaveTick] = useState(0);
  const [stats, setStats] = useState({ runs: 0, shots: 0, noiseDb: 96 });
  const [bannerText, setBannerText] = useState('AUTO SHOW LIVE · TAP ANY STAND');
  const shotCounter = useRef(0);
  const autoSeqRef = useRef(0);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const theme = ENV_THEMES[env];

  useEffect(() => {
    setStats((s) => ({ ...s, noiseDb: theme.baseDb }));
  }, [theme.baseDb]);

  const spawnBurst = useCallback((x: number, y: number, color: string) => {
    const stamp = Date.now();
    const parts: BurstParticle[] = Array.from({ length: 14 }, (_, i) => {
      const ang = (i / 14) * Math.PI * 2;
      const dist = 34 + (i % 3) * 26;
      return {
        id: `${stamp}-${i}`,
        x,
        y,
        dx: Math.cos(ang) * dist,
        dy: Math.sin(ang) * dist,
        color: i % 2 === 0 ? color : '#FFFFFF',
        size: 3 + (i % 3) * 1.5,
      };
    });
    setBursts(parts);
    window.setTimeout(() => setBursts([]), 900);
  }, []);

  const triggerShot = useCallback(
    (opts: { x: number; y: number; outcome: ShotOutcome; label?: string }) => {
      const meta = OUTCOME_META[opts.outcome];
      shotCounter.current += 1;
      const distanceM =
        opts.outcome === '6'
          ? 92 + ((shotCounter.current * 13) % 27)
          : opts.outcome === '4'
            ? 66 + ((shotCounter.current * 7) % 14)
            : opts.outcome === '2'
              ? 38 + ((shotCounter.current * 5) % 16)
              : 0;
      const speedKmh =
        opts.outcome === 'W'
          ? 144 + ((shotCounter.current * 3) % 9)
          : 122 + ((shotCounter.current * 9) % 31);

      const newArc: ShotArc = {
        id: shotCounter.current,
        targetX: opts.x,
        targetY: opts.y,
        outcome: opts.outcome,
        label: opts.label ?? meta.title,
        distanceM,
        speedKmh,
        color: meta.color,
      };

      setActiveShot(newArc);
      setBannerText(
        opts.outcome === 'W'
          ? `${meta.title} · ${speedKmh} KM/H YORKER`
          : `${meta.title} · ${distanceM}M · ${speedKmh} KM/H`,
      );
      setCrowdWaveTick((t) => t + 1);
      spawnBurst(opts.outcome === 'W' ? 500 : opts.x, opts.outcome === 'W' ? 285 : opts.y, meta.color);
      setStats((s) => ({
        runs: s.runs + meta.runs,
        shots: s.shots + 1,
        noiseDb: Math.min(134, theme.baseDb + (opts.outcome === '6' ? 28 : opts.outcome === 'W' ? 32 : 16)),
      }));
      playStadiumSfx(opts.outcome === 'W' ? 'wicket' : 'hit', soundOn);
      window.setTimeout(() => {
        setStats((s) => ({ ...s, noiseDb: theme.baseDb }));
      }, 1800);
    },
    [soundOn, spawnBurst, theme.baseDb],
  );

  const triggerLightShow = useCallback(() => {
    setLightShowActive(true);
    setCrowdWaveTick((t) => t + 1);
    setBannerText('STADIUM LIGHT SHOW · 80,000 FANS ON THEIR FEET!');
    setStats((s) => ({ ...s, noiseDb: 132 }));
    spawnBurst(220, 140, theme.accent);
    window.setTimeout(() => spawnBurst(780, 140, '#FFFFFF'), 220);
    window.setTimeout(() => spawnBurst(500, 105, theme.ropeColor), 440);
    playStadiumSfx('roar', soundOn);
    window.setTimeout(() => {
      setLightShowActive(false);
      setStats((s) => ({ ...s, noiseDb: theme.baseDb }));
    }, 2400);
  }, [soundOn, spawnBurst, theme.accent, theme.baseDb, theme.ropeColor]);

  // Smooth autonomous cinematic drone camera sway (respects prefers-reduced-motion)
  useEffect(() => {
    if (!autoPlay || isHovering) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = (now - start) / 1000;
      setAutoTilt({
        x: Math.sin(t * 0.55) * 5.2,
        y: Math.cos(t * 0.42) * 2.8,
      });
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [autoPlay, isHovering]);

  // Autonomous live shot & light-show director (fires every 3.2s when Auto-Show is ON)
  useEffect(() => {
    if (!autoPlay) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const runStep = () => {
      const idx = autoSeqRef.current;
      autoSeqRef.current += 1;
      if (idx % 6 === 5) {
        triggerLightShow();
        return;
      }
      const zone = FIELD_ZONES[idx % FIELD_ZONES.length]!;
      const outcome: ShotOutcome = idx % 5 === 3 ? 'W' : zone.outcome;
      triggerShot({
        x: outcome === 'W' ? 500 : zone.x,
        y: outcome === 'W' ? 252 : zone.y,
        outcome,
        label:
          outcome === 'W'
            ? 'AUTO REPLAY · DEADLY YORKER!'
            : `AUTO · ${zone.label.toUpperCase()} ${OUTCOME_META[outcome].title}`,
      });
    };

    const initialTimer = window.setTimeout(runStep, 900);
    const interval = window.setInterval(runStep, 3200);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [autoPlay, triggerLightShow, triggerShot]);

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setTilt({ x: nx * 9, y: -ny * 6 });
  }

  function handleStadiumClick(e: React.MouseEvent<SVGSVGElement>) {
    const svgRect = e.currentTarget.getBoundingClientRect();
    const sx = ((e.clientX - svgRect.left) / svgRect.width) * 1000;
    const sy = ((e.clientY - svgRect.top) / svgRect.height) * 560;
    const dx = sx - 500;
    const dy = sy - 295;
    const normDist = Math.hypot(dx / 335, dy / 172);
    const outcome: ShotOutcome =
      normDist < 0.16 ? 'W' : normDist > 0.88 ? '6' : normDist > 0.62 ? '4' : '2';
    triggerShot({ x: sx, y: sy, outcome });
  }

  const camSpec = CAM_TRANSFORMS[cam];
  const quadraticCtrl = useMemo(() => {
    if (!activeShot) return { cx: 500, cy: 140 };
    const mx = (500 + activeShot.targetX) / 2;
    const lift = activeShot.outcome === '6' ? 210 : activeShot.outcome === '4' ? 120 : 80;
    const my = Math.min(295, activeShot.targetY) - lift;
    return { cx: mx, cy: Math.max(20, my) };
  }, [activeShot]);

  return (
    <section
      aria-label="Interactive Futuristic Cricket Stadium"
      className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 sm:py-12"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            <Sparkles className="h-3.5 w-3.5" />
            Interactive 3D Arena Experience
          </p>
          <h2 className="mt-1.5 text-3xl font-black uppercase tracking-tight text-white sm:text-4xl">
            STEP INSIDE THE STADIUM.
          </h2>
          <p className="mt-1 text-sm text-[#A3A3A3]">
            Tilt to pan the bowl, switch stadium weather &amp; lighting, or tap any stand to launch a glowing shot.
          </p>
        </div>

        {/* Auto-Show + Sound + Reset */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            aria-label={autoPlay ? 'Pause stadium auto animation' : 'Resume stadium auto animation'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[11px] font-black uppercase tracking-wider transition',
              autoPlay
                ? 'border-[#22C55E]/60 bg-[#22C55E]/15 text-[#86EFAC]'
                : 'border-white/20 bg-white/[0.06] text-white/80 hover:text-white',
            )}
          >
            {autoPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{autoPlay ? 'Auto On' : 'Auto Off'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            aria-label={soundOn ? 'Mute stadium sound effects' : 'Enable stadium sound effects'}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[11px] font-black uppercase tracking-wider transition',
              soundOn
                ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
                : 'border-white/20 bg-white/[0.06] text-white/80 hover:text-white',
            )}
          >
            {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span>{soundOn ? 'SFX On' : 'SFX Off'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setStats({ runs: 0, shots: 0, noiseDb: theme.baseDb });
              setActiveShot(null);
              setBannerText('TAP ANY STAND TO LAUNCH A SHOT');
            }}
            aria-label="Reset stadium stats"
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] text-white/75 transition hover:border-[#FDE047] hover:text-[#FDE047]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Atmosphere & Camera Switcher Strip */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="no-scrollbar flex max-w-full gap-2 overflow-x-auto pb-1">
          {(Object.keys(ENV_THEMES) as EnvMode[]).map((key) => {
            const item = ENV_THEMES[key];
            const Icon = item.icon;
            const active = env === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setEnv(key)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 py-2 text-[11px] font-black uppercase tracking-wider transition',
                  active
                    ? 'border-transparent text-[#0A0A0A] shadow-lg'
                    : 'border-white/15 bg-white/[0.05] text-white/80 hover:bg-white/10 hover:text-white',
                )}
                style={active ? { backgroundColor: item.accent } : undefined}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.05] p-1">
          <Camera className="ml-2 h-3.5 w-3.5 text-[#A3A3A3]" aria-hidden="true" />
          {(Object.keys(CAM_TRANSFORMS) as CamMode[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCam(c)}
              className={cn(
                'rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wider transition',
                cam === c ? 'bg-white text-[#0A0A0A]' : 'text-white/70 hover:text-white',
              )}
            >
              {CAM_TRANSFORMS[c].label}
            </button>
          ))}
        </div>
      </div>

      {/* ================================================================= */}
      {/* INTERACTIVE 3D FUTURISTIC STADIUM BOWL                            */}
      {/* ================================================================= */}
      <div
        ref={stageRef}
        onPointerEnter={() => setIsHovering(true)}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          setIsHovering(false);
          setTilt({ x: 0, y: 0 });
        }}
        className="relative w-full overflow-hidden rounded-[32px] border border-white/20 shadow-[0_36px_100px_-24px_rgba(0,0,0,0.85)]"
        style={{
          background: theme.skyBg,
          transition: 'background 0.6s ease',
        }}
      >
        {/* Top Holographic Jumbotron Bar */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/55 px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full animate-pulse"
              style={{ backgroundColor: theme.accent, boxShadow: `0 0 12px ${theme.accent}` }}
            />
            <span
              className="truncate text-[11px] font-black uppercase tracking-[0.16em] sm:text-xs"
              style={{ color: theme.accent }}
            >
              {bannerText}
            </span>
          </div>

          <div className="flex items-center gap-4 text-[10px] font-black uppercase tracking-wider sm:text-[11px]">
            <span className="tabular-nums text-white">
              Runs <span style={{ color: theme.accent }}>{stats.runs}</span>
            </span>
            <span className="tabular-nums text-white">
              Shots <span className="text-white/80">{stats.shots}</span>
            </span>
            <span className="tabular-nums hidden text-white sm:inline">
              Crowd <span className="text-[#86EFAC]">{stats.noiseDb} dB</span>
            </span>
          </div>
        </div>

        {/* Monsoon Rain Overlay */}
        {env === 'monsoon' ? (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 overflow-hidden opacity-45">
            {RAIN_DROPS.map((drop) => (
              <motion.span
                key={drop.id}
                className="absolute -top-10 h-14 w-[1.5px] rounded-full bg-gradient-to-b from-transparent via-[#7DD3FC] to-transparent"
                style={{ left: `${drop.left}%`, transform: 'rotate(14deg)' }}
                animate={{ y: ['0%', '620%'] }}
                transition={{
                  repeat: Infinity,
                  duration: drop.dur,
                  delay: drop.delay,
                  ease: 'linear',
                }}
              />
            ))}
          </div>
        ) : null}

        {/* Light Show Volumetric Sweep Overlay */}
        <AnimatePresence>
          {lightShowActive ? (
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0.15, 0.55, 0.2, 0.6, 0] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 2.3 }}
              className="pointer-events-none absolute inset-0 z-10"
              style={{
                background: `conic-gradient(from 180deg at 50% 10%, ${theme.accent}66, transparent 22%, #FFFFFF55 45%, transparent 68%, ${theme.ropeColor}66)`,
              }}
            />
          ) : null}
        </AnimatePresence>

        {/* 3D Perspective Stage */}
        <div
          className="relative px-2 pb-2 pt-3 sm:px-4 sm:pt-5"
          style={{ perspective: '1150px' }}
        >
          <motion.div
            animate={{
              rotateX: camSpec.rotateX * 0.45 + (isHovering ? tilt.y : autoTilt.y),
              rotateY: isHovering ? tilt.x : autoTilt.x,
              scale: camSpec.scale,
            }}
            transition={{ type: 'spring', stiffness: 120, damping: 18, mass: 0.6 }}
            style={{ transformStyle: 'preserve-3d' }}
            className="relative mx-auto w-full max-w-[1000px]"
          >
            <svg
              viewBox="0 0 1000 560"
              role="img"
              aria-label="Interactive 3D cricket stadium — click anywhere on the ground or stands to launch a shot"
              onClick={handleStadiumClick}
              className="block h-auto w-full cursor-crosshair select-none"
            >
              <defs>
                <radialGradient id="kb-turf" cx="50%" cy="52%" r="52%">
                  <stop offset="0%" stopColor={theme.turfInner} />
                  <stop offset="72%" stopColor={theme.turfOuter} />
                  <stop offset="100%" stopColor="#05130d" />
                </radialGradient>
                <radialGradient id="kb-beam-l" cx="0%" cy="0%" r="100%">
                  <stop offset="0%" stopColor={theme.floodlight} stopOpacity="0.48" />
                  <stop offset="100%" stopColor={theme.floodlight} stopOpacity="0" />
                </radialGradient>
                <radialGradient id="kb-beam-r" cx="100%" cy="0%" r="100%">
                  <stop offset="0%" stopColor={theme.floodlight} stopOpacity="0.48" />
                  <stop offset="100%" stopColor={theme.floodlight} stopOpacity="0" />
                </radialGradient>
                <linearGradient id="kb-pitch" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#d6b87c" />
                  <stop offset="50%" stopColor="#e8cd96" />
                  <stop offset="100%" stopColor="#c9a96c" />
                </linearGradient>
                <filter id="kb-glow" x="-40%" y="-40%" width="180%" height="180%">
                  <feGaussianBlur stdDeviation="5" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Corner Floodlight Sweeping Beams */}
              <polygon points="95,45 480,305 180,360" fill="url(#kb-beam-l)" opacity={lightShowActive ? 0.95 : 0.68}>
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  values="-8 95 45;10 95 45;-8 95 45"
                  dur="7s"
                  repeatCount="indefinite"
                />
              </polygon>
              <polygon points="905,45 520,305 820,360" fill="url(#kb-beam-r)" opacity={lightShowActive ? 0.95 : 0.68}>
                <animateTransform
                  attributeName="transform"
                  type="rotate"
                  values="8 905 45;-10 905 45;8 905 45"
                  dur="7s"
                  repeatCount="indefinite"
                />
              </polygon>

              {/* Outer Concrete Stadium Roof & Upper Bowl */}
              <ellipse cx="500" cy="295" rx="486" ry="248" fill="#09090d" stroke={theme.accent} strokeOpacity="0.35" strokeWidth="2.5" />
              <ellipse cx="500" cy="295" rx="454" ry="230" fill="#101118" stroke="rgba(255,255,255,0.12)" strokeWidth="1.5" />
              <ellipse cx="500" cy="295" rx="412" ry="208" fill="#151722" stroke={theme.crowdGlow} strokeWidth="2" />

              {/* Animated LED Crowd Tier Dots */}
              {CROWD_DOTS.map((dot) => (
                <circle
                  key={dot.id}
                  cx={dot.cx}
                  cy={dot.cy}
                  r={dot.ring === 2 ? 2.6 : 2}
                  fill={
                    dot.id % 5 === 0
                      ? theme.accent
                      : dot.id % 7 === 0
                        ? '#FFFFFF'
                        : '#60A5FA'
                  }
                  opacity={lightShowActive ? 0.95 : 0.48 + (dot.ring * 0.12)}
                >
                  <animate
                    attributeName="opacity"
                    values={lightShowActive ? '0.3;1;0.3' : '0.25;0.9;0.25'}
                    dur={`${1.6 + dot.phase}s`}
                    begin={`${dot.phase * 0.4}s`}
                    repeatCount="indefinite"
                  />
                </circle>
              ))}

              {/* Crowd Shockwave Ring on Shot / Light Show */}
              {crowdWaveTick > 0 ? (
                <ellipse
                  key={crowdWaveTick}
                  cx="500"
                  cy="295"
                  rx="340"
                  ry="172"
                  fill="none"
                  stroke={activeShot?.color ?? theme.accent}
                  strokeWidth="6"
                  filter="url(#kb-glow)"
                >
                  <animate attributeName="rx" from="320" to="475" dur="0.85s" fill="freeze" />
                  <animate attributeName="ry" from="160" to="242" dur="0.85s" fill="freeze" />
                  <animate attributeName="opacity" from="0.95" to="0" dur="0.85s" fill="freeze" />
                </ellipse>
              ) : null}

              {/* Glowing LED Perimeter Advertising Ring */}
              <ellipse
                cx="500"
                cy="295"
                rx="352"
                ry="180"
                fill="#07120e"
                stroke={theme.accent}
                strokeWidth="4"
                strokeDasharray="18 10"
                filter="url(#kb-glow)"
              >
                <animate
                  attributeName="stroke-dashoffset"
                  from="0"
                  to="-112"
                  dur="4s"
                  repeatCount="indefinite"
                />
              </ellipse>

              {/* Lush Turf Field */}
              <ellipse cx="500" cy="295" rx="334" ry="170" fill="url(#kb-turf)" />

              {/* Subtle Mowed Grass Stripes */}
              {[-220, -140, -60, 20, 100, 180].map((offset) => (
                <rect
                  key={offset}
                  x={500 + offset}
                  y="130"
                  width="38"
                  height="330"
                  fill="rgba(255,255,255,0.03)"
                  clipPath="url(#kb-field-clip)"
                />
              ))}
              <clipPath id="kb-field-clip">
                <ellipse cx="500" cy="295" rx="330" ry="166" />
              </clipPath>

              {/* Glowing Boundary Rope */}
              <ellipse
                cx="500"
                cy="295"
                rx="314"
                ry="158"
                fill="none"
                stroke={theme.ropeColor}
                strokeWidth="2.5"
                opacity="0.9"
                filter="url(#kb-glow)"
              />

              {/* 30-Yard Powerplay Inner Circle */}
              <ellipse
                cx="500"
                cy="295"
                rx="168"
                ry="88"
                fill="none"
                stroke="rgba(255,255,255,0.52)"
                strokeWidth="1.6"
                strokeDasharray="8 8"
              />

              {/* Breathing Holographic Pitch Halo */}
              <ellipse
                cx="500"
                cy="295"
                rx="64"
                ry="82"
                fill="none"
                stroke={theme.accent}
                strokeWidth="1.5"
                strokeOpacity="0.45"
                filter="url(#kb-glow)"
              >
                <animate attributeName="rx" values="56;78;56" dur="3.4s" repeatCount="indefinite" />
                <animate attributeName="ry" values="72;96;72" dur="3.4s" repeatCount="indefinite" />
                <animate attributeName="stroke-opacity" values="0.2;0.75;0.2" dur="3.4s" repeatCount="indefinite" />
              </ellipse>

              {/* Holographic 22-Yard Pitch Strip */}
              <rect
                x="476"
                y="236"
                width="48"
                height="118"
                rx="4"
                fill="url(#kb-pitch)"
                stroke={theme.accent}
                strokeWidth="1.5"
              />
              {/* Bowling & Popping Creases */}
              <line x1="470" y1="252" x2="530" y2="252" stroke="#FFFFFF" strokeWidth="1.6" />
              <line x1="470" y1="338" x2="530" y2="338" stroke="#FFFFFF" strokeWidth="1.6" />
              {/* Glowing Stumps */}
              <g filter="url(#kb-glow)">
                <line x1="494" y1="246" x2="506" y2="246" stroke={theme.accent} strokeWidth="3.5" strokeLinecap="round" />
                <line x1="494" y1="344" x2="506" y2="344" stroke={theme.accent} strokeWidth="3.5" strokeLinecap="round" />
              </g>

              {/* Clickable Stand Zone Beacons */}
              {FIELD_ZONES.map((z) => (
                <g
                  key={z.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerShot({ x: z.x, y: z.y, outcome: z.outcome, label: `${z.label} · ${OUTCOME_META[z.outcome].title}` });
                  }}
                  className="cursor-pointer"
                >
                  <circle
                    cx={z.x}
                    cy={z.y}
                    r="22"
                    fill={OUTCOME_META[z.outcome].color}
                    fillOpacity="0.1"
                    stroke={OUTCOME_META[z.outcome].color}
                    strokeOpacity="0.55"
                    strokeWidth="1.5"
                  />
                  <circle cx={z.x} cy={z.y} r="4.5" fill={OUTCOME_META[z.outcome].color} filter="url(#kb-glow)" />
                  <text
                    x={z.x}
                    y={z.y + 34}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="11"
                    fontWeight="800"
                    style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}
                  >
                    {z.label}
                  </text>
                </g>
              ))}

              {/* Towering Corner Floodlight Pylons */}
              {[
                { x: 92, y: 42 },
                { x: 908, y: 42 },
              ].map((tower, idx) => (
                <g key={idx}>
                  <rect x={tower.x - 18} y={tower.y - 14} width="36" height="24" rx="5" fill="#1b1d26" stroke={theme.accent} strokeWidth="1.5" />
                  {[-10, 0, 10].map((lx) => (
                    <circle
                      key={lx}
                      cx={tower.x + lx}
                      cy={tower.y - 2}
                      r="3.2"
                      fill={theme.floodlight}
                      filter="url(#kb-glow)"
                    />
                  ))}
                  <line x1={tower.x} y1={tower.y + 10} x2={tower.x} y2={tower.y + 52} stroke="#404556" strokeWidth="4" />
                </g>
              ))}

              {/* Active Neon Ball Trajectory Arc */}
              {activeShot ? (
                <g key={activeShot.id}>
                  <path
                    d={`M 500 326 Q ${quadraticCtrl.cx} ${quadraticCtrl.cy} ${activeShot.targetX} ${activeShot.targetY}`}
                    fill="none"
                    stroke={activeShot.color}
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    filter="url(#kb-glow)"
                    pathLength={100}
                    strokeDasharray="100"
                    strokeDashoffset="100"
                  >
                    <animate attributeName="stroke-dashoffset" from="100" to="0" dur="0.52s" fill="freeze" />
                  </path>
                  <circle cx={activeShot.targetX} cy={activeShot.targetY} r="10" fill={activeShot.color} filter="url(#kb-glow)">
                    <animate attributeName="r" from="4" to="16" dur="0.6s" fill="freeze" />
                    <animate attributeName="opacity" from="1" to="0" dur="0.9s" fill="freeze" />
                  </circle>
                </g>
              ) : null}

              {/* Fireworks / Spark Bursts */}
              {bursts.map((p) => (
                <circle key={p.id} cx={p.x} cy={p.y} r={p.size} fill={p.color} filter="url(#kb-glow)">
                  <animate attributeName="cx" from={p.x} to={p.x + p.dx} dur="0.8s" fill="freeze" />
                  <animate attributeName="cy" from={p.y} to={p.y + p.dy} dur="0.8s" fill="freeze" />
                  <animate attributeName="opacity" from="1" to="0" dur="0.8s" fill="freeze" />
                </circle>
              ))}
            </svg>
          </motion.div>
        </div>

        {/* Scrolling LED Ribbon Footer inside Stadium */}
        <div className="relative overflow-hidden border-y border-white/10 bg-black/75 py-1.5">
          <motion.div
            animate={{ x: ['0%', '-50%'] }}
            transition={{ repeat: Infinity, duration: 22, ease: 'linear' }}
            className="flex w-max gap-8 whitespace-nowrap text-[10px] font-black uppercase tracking-[0.22em]"
            style={{ color: theme.accent }}
          >
            <span>{theme.ribbonText.repeat(3)}</span>
            <span>{theme.ribbonText.repeat(3)}</span>
          </motion.div>
        </div>

        {/* Interactive Stadium Action Controls */}
        <div className="relative z-20 flex flex-wrap items-center justify-center gap-2.5 bg-black/60 px-4 py-4 backdrop-blur-md">
          <button
            type="button"
            onClick={() => triggerShot({ x: 490, y: 110, outcome: '6', label: 'LOFTED STRAIGHT SIX!' })}
            className="rounded-full bg-[#FDE047] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#0A0A0A] transition hover:scale-105 hover:bg-[#FEF08A] active:scale-95"
          >
            Launch Six (6)
          </button>
          <button
            type="button"
            onClick={() => triggerShot({ x: 780, y: 215, outcome: '4', label: 'COVER DRIVE FOUR!' })}
            className="rounded-full bg-[#22C55E] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#0A0A0A] transition hover:scale-105 active:scale-95"
          >
            Crack Four (4)
          </button>
          <button
            type="button"
            onClick={() => triggerShot({ x: 500, y: 252, outcome: 'W', label: 'DEADLY YORKER!' })}
            className="rounded-full bg-[#EF4444] px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white transition hover:scale-105 active:scale-95"
          >
            Bowl Yorker (W)
          </button>
          <button
            type="button"
            onClick={triggerLightShow}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white transition hover:scale-105 hover:border-[#FDE047] hover:text-[#FDE047] active:scale-95"
          >
            <Flame className="h-3.5 w-3.5 text-[#FDE047]" />
            Light Show &amp; Roar
          </button>
        </div>
      </div>
    </section>
  );
}
