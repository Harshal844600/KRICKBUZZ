'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Volume2, VolumeX, Zap, Drum } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useUiStore } from '@/stores/ui-store';
import {
  playAppealTone,
  playBatCrack,
  playDholBeat,
  playStumpRattle,
} from './cricket-audio';

type ReactionKey = 'six' | 'four' | 'appeal' | 'wicket' | 'dhol';

interface Burst {
  id: number;
  label: string;
  color: string;
  offsetX: number;
}

const REACTIONS: Array<{
  key: ReactionKey;
  label: string;
  badge: string;
  color: string;
  bg: string;
}> = [
  { key: 'six', label: 'CHAKKA!', badge: '6', color: '#0A0A0A', bg: 'bg-[#FDE047] text-[#0A0A0A]' },
  { key: 'four', label: 'CHAUKA!', badge: '4', color: '#0A0A0A', bg: 'bg-[#22C55E] text-[#0A0A0A]' },
  { key: 'appeal', label: 'HOWZAT!', badge: '!', color: '#FFFFFF', bg: 'bg-[#60A5FA]/25 text-[#BFDBFE] border border-[#60A5FA]/40' },
  { key: 'wicket', label: 'TIMBER!', badge: 'W', color: '#FFFFFF', bg: 'bg-[#EF4444] text-white' },
  { key: 'dhol', label: 'DHOL!', badge: '🥁', color: '#FFFFFF', bg: 'bg-[#F97316] text-white' },
];

export function CrowdPulseBar({ className }: { className?: string }) {
  const [energy, setEnergy] = useState(42);
  const [counts, setCounts] = useState<Record<ReactionKey, number>>({
    six: 0,
    four: 0,
    appeal: 0,
    wicket: 0,
    dhol: 0,
  });
  const [bursts, setBursts] = useState<Burst[]>([]);
  const soundOn = useUiStore((s) => s.soundEnabled);
  const toggleSound = useUiStore((s) => s.toggleSound);

  function trigger(key: ReactionKey, label: string, color: string) {
    setCounts((prev) => ({ ...prev, [key]: prev[key] + 1 }));
    setEnergy((e) => Math.min(100, e + 12));
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(key === 'wicket' ? [18, 30, 18] : 12);
    }

    if (soundOn) {
      if (key === 'six') playBatCrack('six');
      else if (key === 'four') playBatCrack('four');
      else if (key === 'wicket') playStumpRattle();
      else if (key === 'dhol') playDholBeat();
      else playAppealTone();
    }

    const id = Date.now() + Math.floor(Math.random() * 1000);
    const offsetX = ((id % 7) - 3) * 14;
    setBursts((prev) => [...prev.slice(-8), { id, label, color, offsetX }]);
    setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 950);
    setTimeout(() => {
      setEnergy((e) => Math.max(20, e - 8));
    }, 1800);
  }

  return (
    <div
      className={cn(
        'relative flex flex-col gap-3 rounded-[28px] border border-white/15 bg-[#171717]/85 px-3.5 py-3 backdrop-blur-xl sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4 sm:px-5 sm:py-3.5',
        className,
      )}
    >
      {/* Floating burst animations */}
      <div className="pointer-events-none absolute inset-x-0 -top-6 flex justify-center overflow-visible">
        <AnimatePresence>
          {bursts.map((b) => (
            <motion.span
              key={b.id}
              initial={{ opacity: 1, y: 0, x: b.offsetX, scale: 0.7 }}
              animate={{ opacity: 0, y: -56, x: b.offsetX * 1.4, scale: 1.25 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
              style={{ color: b.color }}
              className="absolute text-sm font-black uppercase tracking-wider drop-shadow-lg"
            >
              {b.label}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>

      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0">
        <span className="mr-1 inline-flex shrink-0 items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-[#FDE047]">
          <Zap className="h-3.5 w-3.5" />
          Stadium Shor
        </span>
        {REACTIONS.map((r) => (
          <motion.button
            key={r.key}
            type="button"
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.9, rotate: r.key === 'six' ? -6 : 4 }}
            onClick={() =>
              trigger(
                r.key,
                r.key === 'dhol' ? 'DHAM DHAM!' : r.label,
                r.key === 'six'
                  ? '#FDE047'
                  : r.key === 'four'
                    ? '#22C55E'
                    : r.key === 'wicket'
                      ? '#EF4444'
                      : r.key === 'dhol'
                        ? '#F97316'
                        : '#60A5FA',
              )
            }
            aria-label={`Cheer ${r.label}`}
            className={cn(
              'inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wider transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]',
              r.bg,
            )}
          >
            {r.key === 'dhol' ? (
              <Drum className="h-3.5 w-3.5" />
            ) : (
              <span className="tabular-nums">{r.badge}</span>
            )}
            <span>{r.label}</span>
            {counts[r.key] > 0 ? (
              <span className="tabular-nums ml-0.5 rounded-full bg-black/20 px-1.5 text-[9px]">
                {counts[r.key]}
              </span>
            ) : null}
          </motion.button>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <div className="hidden items-center gap-2 sm:flex">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
            Roar
          </span>
          <div className="h-2.5 w-28 overflow-hidden rounded-full bg-white/10">
            <motion.div
              animate={{ width: `${energy}%` }}
              transition={{ type: 'spring', stiffness: 180, damping: 20 }}
              className="h-full rounded-full bg-gradient-to-r from-[#F97316] via-[#FDE047] to-[#22C55E]"
            />
          </div>
          <span className="tabular-nums w-8 text-right text-[10px] font-black text-white">
            {energy}%
          </span>
        </div>

        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={soundOn}
          aria-label={soundOn ? 'Mute cricket sound effects' : 'Enable cricket sound effects'}
          title={soundOn ? 'Cricket SFX On (synced with live celebrations)' : 'Enable Cricket SFX (bat crack, stumps & dhol)'}
          className={cn(
            'inline-flex h-8 w-8 items-center justify-center rounded-full border transition',
            soundOn
              ? 'border-[#FDE047] bg-[#FDE047] text-[#0A0A0A]'
              : 'border-white/20 bg-white/10 text-white/75 hover:text-white',
          )}
        >
          {soundOn ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
        </button>
      </div>
    </div>
  );
}
