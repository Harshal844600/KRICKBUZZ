'use client';

import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Crosshair, Flame, Info, RotateCcw } from 'lucide-react';
import type { BallEvent } from '@krikbuzz/shared';
import { ballBadgeClasses, ballTokenLabel, cn } from '@/lib/utils';

interface FieldZone {
  id: string;
  label: string;
  angleDeg: number; // 0 = straight down the ground (top), clockwise
  labelX: number;
  labelY: number;
}

const FIELD_ZONES: FieldZone[] = [
  { id: 'straight', label: 'Long-Off', angleDeg: 342, labelX: 165, labelY: 42 },
  { id: 'long_on', label: 'Long-On', angleDeg: 18, labelX: 255, labelY: 42 },
  { id: 'mid_wicket', label: 'Mid-Wicket', angleDeg: 68, labelX: 342, labelY: 122 },
  { id: 'square_leg', label: 'Square Leg', angleDeg: 112, labelX: 348, labelY: 204 },
  { id: 'fine_leg', label: 'Fine Leg', angleDeg: 158, labelX: 280, labelY: 274 },
  { id: 'third_man', label: 'Third Man', angleDeg: 204, labelX: 138, labelY: 274 },
  { id: 'point', label: 'Point', angleDeg: 252, labelX: 68, labelY: 202 },
  { id: 'covers', label: 'Covers', angleDeg: 294, labelX: 78, labelY: 120 },
];

/** Deterministic pseudo-random in [0, 1) keyed strictly by ball seq (hydration-safe). */
function seeded(seq: number, salt: number): number {
  const x = Math.sin(seq * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

interface DerivedShot {
  ball: BallEvent;
  zone: FieldZone;
  endX: number;
  endY: number;
  ctrlX: number;
  ctrlY: number;
  bounceX: number;
  bounceY: number;
  color: string;
}

const CX = 210;
const CY = 160;
const RX = 180;
const RY = 128;

function deriveShot(ball: BallEvent): DerivedShot {
  const zoneIdx = Math.floor(seeded(ball.seq, 1) * FIELD_ZONES.length);
  const zone = FIELD_ZONES[zoneIdx] ?? FIELD_ZONES[0]!;
  const jitterRad = ((seeded(ball.seq, 2) - 0.5) * 26 * Math.PI) / 180;
  const rad = ((zone.angleDeg - 90) * Math.PI) / 180 + jitterRad;

  let distFactor = 0.25;
  let color = 'rgba(255,255,255,0.45)';
  if (ball.wicket) {
    distFactor = 0.14;
    color = '#EF4444';
  } else if (ball.batterRuns === 6) {
    distFactor = 0.99;
    color = '#FDE047';
  } else if (ball.batterRuns === 4) {
    distFactor = 0.91;
    color = '#22C55E';
  } else if (ball.batterRuns === 3) {
    distFactor = 0.72;
    color = '#60A5FA';
  } else if (ball.batterRuns === 2) {
    distFactor = 0.58;
    color = '#60A5FA';
  } else if (ball.batterRuns === 1) {
    distFactor = 0.42;
    color = '#E5E5E5';
  } else if (ball.extraType === 'wide' || ball.extraType === 'noball') {
    distFactor = 0.3;
    color = '#F59E0B';
  } else {
    distFactor = 0.18;
    color = 'rgba(163,163,163,0.45)';
  }

  const endX = CX + Math.cos(rad) * RX * distFactor;
  const endY = CY + Math.sin(rad) * RY * distFactor;
  const midX = (CX + endX) / 2;
  const midY = (CY + endY) / 2;
  const arcLift = ball.batterRuns === 6 ? 28 : ball.batterRuns === 4 ? 14 : 6;
  const ctrlX = midX + (seeded(ball.seq, 3) - 0.5) * 20;
  const ctrlY = midY - arcLift;

  // Pitch bounce coordinate inside the 22-yard strip (x: 184..236, y: 120..202)
  const bounceX = 192 + seeded(ball.seq, 4) * 36;
  const bounceY =
    ball.extraType === 'wide'
      ? 162
      : ball.wicket
        ? 148 + seeded(ball.seq, 5) * 18
        : 132 + seeded(ball.seq, 5) * 44;

  return { ball, zone, endX, endY, ctrlX, ctrlY, bounceX, bounceY, color };
}

export function PitchTracker({ balls }: { balls: BallEvent[] }) {
  const [view, setView] = useState<'wagon' | 'pitch'>('wagon');
  const [activeZoneId, setActiveZoneId] = useState<string | null>(null);
  const [selectedSeq, setSelectedSeq] = useState<number | null>(null);

  const shots = useMemo(() => balls.slice(0, 24).map(deriveShot), [balls]);
  const latestShot = shots[0] ?? null;

  const filteredShots = useMemo(
    () => (activeZoneId ? shots.filter((s) => s.zone.id === activeZoneId) : shots),
    [shots, activeZoneId],
  );

  const activeShot =
    (selectedSeq !== null ? shots.find((s) => s.ball.seq === selectedSeq) : null) ??
    filteredShots[0] ??
    latestShot;

  const zoneCounts = useMemo(() => {
    const map = new Map<string, { runs: number; count: number; boundaries: number }>();
    for (const s of shots) {
      const prev = map.get(s.zone.id) ?? { runs: 0, count: 0, boundaries: 0 };
      prev.runs += s.ball.totalRuns;
      prev.count += 1;
      if (s.ball.batterRuns === 4 || s.ball.batterRuns === 6) prev.boundaries += 1;
      map.set(s.zone.id, prev);
    }
    return map;
  }, [shots]);

  return (
    <section
      aria-label="Interactive wagon wheel and pitch tracker"
      className="glass-panel-dark overflow-hidden p-5 md:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            <Crosshair className="h-3.5 w-3.5" />
            Interactive Field & Pitch
          </p>
          <h3 className="mt-0.5 text-lg font-black uppercase tracking-tight text-white">
            {view === 'wagon' ? 'Live Wagon Wheel' : '22-Yard Bounce Map'}
          </h3>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-full border border-white/15 bg-white/[0.06] p-1">
            {(['wagon', 'pitch'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setView(mode)}
                className={cn(
                  'rounded-full px-3.5 py-1.5 text-[10px] font-extrabold uppercase tracking-wider transition',
                  view === mode
                    ? 'bg-[#FDE047] text-[#0A0A0A]'
                    : 'text-white/70 hover:text-white',
                )}
              >
                {mode === 'wagon' ? 'Wagon Wheel' : 'Pitch Map'}
              </button>
            ))}
          </div>
          {activeZoneId ? (
            <button
              type="button"
              onClick={() => setActiveZoneId(null)}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 text-[10px] font-bold uppercase text-white/80 hover:text-white"
              title="Clear fielding zone filter"
            >
              <RotateCcw className="h-3 w-3" />
              All
            </button>
          ) : null}
        </div>
      </div>

      {/* Main SVG Arena */}
      <div className="mt-4 grid gap-5 lg:grid-cols-[1.35fr_1fr] lg:items-center">
        <div className="relative overflow-hidden rounded-[28px] border border-white/15 bg-gradient-to-b from-[#0E1E13] via-[#0B160F] to-[#0A0A0A] p-3">
          {view === 'wagon' ? (
            <svg
              viewBox="0 0 420 320"
              className="h-auto w-full select-none"
              role="img"
              aria-label="Interactive stadium wagon wheel showing delivery outcomes"
            >
              {/* Outfield grass rings */}
              <ellipse
                cx={CX}
                cy={CY}
                rx={RX}
                ry={RY}
                fill="#14291A"
                stroke="#FDE047"
                strokeWidth="2.5"
                strokeOpacity="0.65"
              />
              <ellipse
                cx={CX}
                cy={CY}
                rx={RX * 0.72}
                ry={RY * 0.72}
                fill="rgba(34,197,94,0.06)"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
              />
              {/* 30-yard inner circle */}
              <ellipse
                cx={CX}
                cy={CY}
                rx={RX * 0.44}
                ry={RY * 0.44}
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1.2"
                strokeDasharray="5 5"
              />

              {/* 22-yard pitch strip */}
              <rect
                x={CX - 10}
                y={CY - 28}
                width="20"
                height="56"
                rx="3"
                fill="#D4B483"
                fillOpacity="0.72"
                stroke="#FDE047"
                strokeWidth="0.8"
                strokeOpacity="0.5"
              />

              {/* Crease lines */}
              <line x1={CX - 14} y1={CY - 21} x2={CX + 14} y2={CY - 21} stroke="#FFFFFF" strokeWidth="1" opacity="0.8" />
              <line x1={CX - 14} y1={CY + 21} x2={CX + 14} y2={CY + 21} stroke="#FFFFFF" strokeWidth="1" opacity="0.8" />

              {/* Historical delivery trajectory rays */}
              {filteredShots.map((s) => {
                const isSelected = activeShot?.ball.seq === s.ball.seq;
                const d = `M ${CX} ${CY} Q ${s.ctrlX} ${s.ctrlY} ${s.endX} ${s.endY}`;
                return (
                  <g
                    key={s.ball.seq}
                    onClick={() => setSelectedSeq(s.ball.seq)}
                    className="cursor-pointer"
                  >
                    <motion.path
                      d={d}
                      fill="none"
                      stroke={s.color}
                      strokeWidth={isSelected ? 4 : s.ball.batterRuns >= 4 || s.ball.wicket ? 2.4 : 1.3}
                      strokeOpacity={isSelected ? 1 : 0.42}
                      strokeLinecap="round"
                      initial={{ pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                    />
                    <motion.circle
                      cx={s.endX}
                      cy={s.endY}
                      r={isSelected ? 6.5 : s.ball.batterRuns >= 4 || s.ball.wicket ? 4.5 : 3}
                      fill={s.color}
                      stroke="#0A0A0A"
                      strokeWidth={isSelected ? 2 : 1}
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ duration: 0.25, delay: 0.25 }}
                    />
                  </g>
                );
              })}

              {/* Wicket flash pulse on stumps when latest delivery is a wicket */}
              {latestShot?.ball.wicket ? (
                <motion.circle
                  cx={CX}
                  cy={CY - 22}
                  r="14"
                  fill="none"
                  stroke="#EF4444"
                  strokeWidth="3"
                  initial={{ scale: 0.5, opacity: 1 }}
                  animate={{ scale: 2.2, opacity: 0 }}
                  transition={{ duration: 1.1, repeat: 2 }}
                />
              ) : null}

              {/* Clickable fielding zone labels */}
              {FIELD_ZONES.map((z) => {
                const isActive = activeZoneId === z.id;
                const stats = zoneCounts.get(z.id);
                return (
                  <g
                    key={z.id}
                    onClick={() => setActiveZoneId((prev) => (prev === z.id ? null : z.id))}
                    className="cursor-pointer"
                    role="button"
                    tabIndex={0}
                    aria-label={`Filter zone ${z.label}: ${stats?.runs ?? 0} runs`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setActiveZoneId((prev) => (prev === z.id ? null : z.id));
                      }
                    }}
                  >
                    <rect
                      x={z.labelX - 38}
                      y={z.labelY - 12}
                      width="76"
                      height="22"
                      rx="11"
                      fill={isActive ? '#FDE047' : 'rgba(10,10,10,0.72)'}
                      stroke={isActive ? '#FDE047' : 'rgba(255,255,255,0.22)'}
                      strokeWidth="1"
                    />
                    <text
                      x={z.labelX}
                      y={z.labelY + 2}
                      textAnchor="middle"
                      fontSize="8.5"
                      fontWeight="800"
                      fill={isActive ? '#0A0A0A' : '#FFFFFF'}
                    >
                      {z.label.toUpperCase()}
                    </text>
                  </g>
                );
              })}
            </svg>
          ) : (
            /* 22-Yard Pitch Bounce Map with animated stumps */
            <svg
              viewBox="0 0 420 260"
              className="h-auto w-full select-none"
              role="img"
              aria-label="Cricket pitch bounce map"
            >
              <rect x="0" y="0" width="420" height="260" rx="18" fill="#101A13" />
              {/* Pitch surface */}
              <rect
                x="145"
                y="24"
                width="130"
                height="212"
                rx="10"
                fill="#C8A979"
                fillOpacity="0.88"
                stroke="#FDE047"
                strokeWidth="2"
              />
              {/* Length zone bands */}
              <rect x="145" y="48" width="130" height="44" fill="rgba(239,68,68,0.14)" />
              <text x="135" y="74" textAnchor="end" fontSize="9" fontWeight="700" fill="#FCA5A5">YORKER</text>
              <rect x="145" y="92" width="130" height="44" fill="rgba(253,224,71,0.14)" />
              <text x="135" y="118" textAnchor="end" fontSize="9" fontWeight="700" fill="#FDE047">FULL</text>
              <rect x="145" y="136" width="130" height="48" fill="rgba(34,197,94,0.14)" />
              <text x="135" y="164" textAnchor="end" fontSize="9" fontWeight="700" fill="#86EFAC">GOOD</text>
              <rect x="145" y="184" width="130" height="36" fill="rgba(96,165,250,0.14)" />
              <text x="135" y="206" textAnchor="end" fontSize="9" fontWeight="700" fill="#BFDBFE">SHORT</text>

              {/* Popping crease & stumps */}
              <line x1="125" y1="54" x2="295" y2="54" stroke="#FFFFFF" strokeWidth="2" />
              <line x1="125" y1="208" x2="295" y2="208" stroke="#FFFFFF" strokeWidth="2" />
              {[198, 210, 222].map((sx, idx) => (
                <motion.rect
                  key={sx}
                  x={sx - 2.5}
                  y="32"
                  width="5"
                  height="16"
                  rx="2"
                  style={{ transformBox: 'fill-box', transformOrigin: 'bottom center' }}
                  fill={latestShot?.ball.wicket ? '#EF4444' : '#FDE047'}
                  animate={
                    latestShot?.ball.wicket
                      ? { rotate: idx === 0 ? -38 : idx === 2 ? 42 : 12, y: -10 }
                      : { rotate: 0, y: 0 }
                  }
                  transition={{ type: 'spring', stiffness: 260, damping: 14 }}
                />
              ))}

              {/* Bounce markers scaled to pitch width */}
              {filteredShots.map((s) => {
                const px = 165 + ((s.bounceX - 192) / 36) * 90;
                const py = 58 + ((s.bounceY - 132) / 44) * 135;
                const isSelected = activeShot?.ball.seq === s.ball.seq;
                return (
                  <motion.circle
                    key={s.ball.seq}
                    cx={px}
                    cy={Math.max(52, Math.min(204, py))}
                    r={isSelected ? 9 : 6}
                    fill={s.color}
                    stroke="#0A0A0A"
                    strokeWidth={isSelected ? 2.5 : 1.5}
                    className="cursor-pointer"
                    onClick={() => setSelectedSeq(s.ball.seq)}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                  />
                );
              })}
            </svg>
          )}
        </div>

        {/* Right Side: Selected Delivery Inspector + Legend */}
        <div className="space-y-4">
          <AnimatePresence mode="wait">
            {activeShot ? (
              <motion.div
                key={activeShot.ball.seq}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className="rounded-[24px] border border-white/15 bg-white/[0.06] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={cn(
                        'tabular-nums flex h-10 w-10 items-center justify-center rounded-full border text-sm font-black',
                        ballBadgeClasses({
                          wicket: activeShot.ball.wicket,
                          batterRuns: activeShot.ball.batterRuns,
                          extraType: activeShot.ball.extraType,
                        }),
                      )}
                    >
                      {ballTokenLabel(activeShot.ball)}
                    </span>
                    <div>
                      <p className="tabular-nums text-xs font-black text-[#FDE047]">
                        Over {activeShot.ball.over}.{activeShot.ball.ball} · Seq #{activeShot.ball.seq}
                      </p>
                      <p className="text-xs font-bold text-white">
                        {activeShot.ball.bowlerName ?? 'Bowler'} → {activeShot.ball.batterName ?? 'Batter'}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] font-bold">
                  <span className="rounded-full bg-[#0A0A0A] px-2.5 py-1 text-white/80">
                    Zone: <span className="text-[#FDE047]">{activeShot.zone.label}</span>
                  </span>
                  <span className="tabular-nums rounded-full bg-[#0A0A0A] px-2.5 py-1 text-white/80">
                    Runs: <span className="text-white">{activeShot.ball.totalRuns}</span>
                  </span>
                  {activeShot.ball.wicket ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#EF4444] px-2.5 py-1 text-white">
                      <Flame className="h-3 w-3" /> WICKET
                    </span>
                  ) : null}
                </div>
              </motion.div>
            ) : (
              <div className="rounded-[24px] border border-dashed border-white/15 p-5 text-center text-xs text-[#A3A3A3]">
                Deliveries appear here in real time as they stream in.
              </div>
            )}
          </AnimatePresence>

          {/* Outcome Color Legend */}
          <div className="flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-wider text-white/80">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#FDE047]" /> Six
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]" /> Four
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" /> Wicket
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#60A5FA]" /> 2–3 Runs
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-2.5 py-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" /> Extra
            </span>
          </div>

          <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-[#A3A3A3]">
            <Info className="mt-0.5 h-3 w-3 shrink-0 text-[#FDE047]" />
            <span>
              Click any fielding zone to filter or click any ray/dot to inspect the ball.
              Delivery outcomes are authoritative from PostgreSQL; arc geometry is deterministically mapped for visualization.
            </span>
          </p>
        </div>
      </div>
    </section>
  );
}
