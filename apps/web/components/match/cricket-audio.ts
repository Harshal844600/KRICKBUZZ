'use client';

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) sharedCtx = new Ctor();
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume();
  }
  return sharedCtx;
}

/** Crisp synthetic willow-on-leather knock using Web Audio API. */
export function playBatCrack(intensity: 'soft' | 'four' | 'six' = 'four'): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  const startFreq = intensity === 'six' ? 620 : intensity === 'four' ? 490 : 320;
  osc.frequency.setValueAtTime(startFreq, now);
  osc.frequency.exponentialRampToValueAtTime(110, now + 0.085);

  const vol = intensity === 'six' ? 0.28 : intensity === 'four' ? 0.2 : 0.12;
  gain.gain.setValueAtTime(vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.12);
}

/** Wooden rattle sound when stumps are disturbed / wicket falls. */
export function playStumpRattle(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  [0, 0.045, 0.09].forEach((offset, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(380 - i * 55, now + offset);
    osc.frequency.exponentialRampToValueAtTime(120, now + offset + 0.06);

    gain.gain.setValueAtTime(0.11, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.07);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.08);
  });
}

/** Short stadium appeal chime. */
export function playAppealTone(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(260, now);
  osc.frequency.exponentialRampToValueAtTime(520, now + 0.18);

  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.24);
}

/** Energetic Indian stadium dhol double-beat percussion hit. */
export function playDholBeat(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  [
    { t: 0, f: 145, v: 0.28 },
    { t: 0.13, f: 185, v: 0.22 },
    { t: 0.24, f: 125, v: 0.3 },
    { t: 0.42, f: 210, v: 0.24 },
  ].forEach(({ t, f, v }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f, now + t);
    osc.frequency.exponentialRampToValueAtTime(55, now + t + 0.11);
    gain.gain.setValueAtTime(v, now + t);
    gain.gain.exponentialRampToValueAtTime(0.001, now + t + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + t);
    osc.stop(now + t + 0.13);
  });
}
