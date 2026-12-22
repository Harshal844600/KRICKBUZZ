'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useUiStore } from '@/stores/ui-store';

interface ClickBurst {
  id: number;
  x: number;
  y: number;
  dir: 1 | -1;
  angle: number;
}

/**
 * Global non-blocking micro-animation: clicking anywhere swings a mini willow cricket bat
 * and launches a stitched red leather ball off the sweet spot with Cyber Yellow sparks.
 * Strictly pointer-events-none and capped for guaranteed 60fps performance.
 */
export function BatBallClickFx() {
  const clickFxEnabled = useUiStore((s) => s.clickFxEnabled);
  const [bursts, setBursts] = useState<ClickBurst[]>([]);
  const idRef = useRef(0);

  useEffect(() => {
    if (!clickFxEnabled) {
      setBursts([]);
      return;
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      idRef.current += 1;
      const id = idRef.current;
      const dir: 1 | -1 = id % 2 === 0 ? 1 : -1;
      const angle = 22 + (id % 4) * 11;

      setBursts((prev) => [
        ...prev.slice(-5),
        { id, x: e.clientX, y: e.clientY, dir, angle },
      ]);

      window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== id));
      }, 620);
    };

    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [clickFxEnabled]);

  if (!clickFxEnabled) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[120] overflow-hidden"
    >
      <AnimatePresence>
        {bursts.map((b) => (
          <div
            key={b.id}
            style={{ left: b.x, top: b.y }}
            className="absolute -translate-x-1/2 -translate-y-1/2"
          >
            {/* Impact shockwave ring */}
            <motion.span
              initial={{ scale: 0.2, opacity: 0.9 }}
              animate={{ scale: 2.2, opacity: 0 }}
              transition={{ duration: 0.42, ease: 'easeOut' }}
              className="absolute -left-4 -top-4 h-8 w-8 rounded-full border-2 border-[#FDE047]"
            />

            {/* Mini Willow Cricket Bat swinging sharply at click point */}
            <motion.svg
              width="52"
              height="52"
              viewBox="0 0 52 52"
              className="absolute -left-[26px] -top-[26px] overflow-visible"
              style={{ transformOrigin: '26px 8px' }}
              initial={{ rotate: b.dir * -42, scale: 0.75, opacity: 1 }}
              animate={{ rotate: b.dir * 52, scale: 1.02, opacity: 0 }}
              transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Handle */}
              <rect
                x="23.5"
                y="4"
                width="5"
                height="16"
                rx="2.5"
                fill="#171717"
                stroke="#FDE047"
                strokeWidth="1.2"
              />
              {/* Blade */}
              <rect
                x="19.5"
                y="19"
                width="13"
                height="26"
                rx="4"
                fill="#E8C68E"
                stroke="#0A0A0A"
                strokeWidth="1.5"
              />
              <line x1="26" y1="22" x2="26" y2="41" stroke="#B68B4C" strokeWidth="1.2" />
            </motion.svg>

            {/* Launched Red Stitched Cricket Ball */}
            <motion.svg
              width="18"
              height="18"
              viewBox="0 0 18 18"
              className="absolute -left-[9px] -top-[9px] overflow-visible"
              initial={{ x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }}
              animate={{
                x: b.dir * (48 + (b.angle % 20)),
                y: -38 - (b.angle % 18),
                scale: 0.65,
                rotate: b.dir * 540,
                opacity: 0,
              }}
              transition={{ duration: 0.56, ease: [0.22, 1, 0.36, 1] }}
            >
              <circle cx="9" cy="9" r="7.5" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.1" />
              <path
                d="M 3 7 Q 9 9 15 11"
                stroke="#FDE047"
                strokeWidth="1.2"
                strokeDasharray="2 1.5"
                fill="none"
              />
            </motion.svg>

            {/* Sweet-spot yellow sparks */}
            {[0, 1, 2, 3].map((idx) => (
              <motion.span
                key={idx}
                initial={{ x: 0, y: 0, scale: 1, opacity: 1 }}
                animate={{
                  x: b.dir * (18 + idx * 10),
                  y: -14 - (idx % 2) * 18 + (idx === 3 ? 12 : 0),
                  scale: 0.2,
                  opacity: 0,
                }}
                transition={{ duration: 0.42, ease: 'easeOut' }}
                className="absolute -left-1 -top-1 h-2 w-2 rounded-full"
                style={{ backgroundColor: idx % 2 === 0 ? '#FDE047' : '#FFFFFF' }}
              />
            ))}
          </div>
        ))}
      </AnimatePresence>
    </div>
  );
}
