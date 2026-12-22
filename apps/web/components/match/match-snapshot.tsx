'use client';

import { useState } from 'react';
import { Download, Share2, Check } from 'lucide-react';
import type { MatchScoreboard } from '@krikbuzz/shared';
import { formatIST } from '@/lib/india-cricket';
import { useToastStore } from '@/stores/toast-store';

/**
 * Generates a crisp 1200x630 shareable PNG scorecard poster strictly on the client
 * via HTML5 Canvas using verified authoritative scoreboard data.
 */
export function ShareScorecardButton({ scoreboard }: { scoreboard: MatchScoreboard }) {
  const pushToast = useToastStore((s) => s.push);
  const [done, setDone] = useState(false);

  function downloadPoster() {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const activeInn =
      scoreboard.innings.find((i) => i.inningsNumber === scoreboard.currentInningsNumber) ??
      scoreboard.innings[0];
    const allBatters = scoreboard.innings.flatMap((i) => i.batters);
    const allBowlers = scoreboard.innings.flatMap((i) => i.bowlers);
    const topBat = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
    const topBowl = [...allBowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];

    // Deep Onyx stadium background
    ctx.fillStyle = '#0A0A0A';
    ctx.fillRect(0, 0, 1200, 630);

    // Subtle tricolor top accent bar
    const tri = ctx.createLinearGradient(0, 0, 1200, 0);
    tri.addColorStop(0, '#F97316');
    tri.addColorStop(0.5, '#FFFFFF');
    tri.addColorStop(1, '#22C55E');
    ctx.fillStyle = tri;
    ctx.fillRect(0, 0, 1200, 10);

    // Cyber Yellow accent banner block
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.roundRect(60, 56, 360, 48, 24);
    ctx.fill();
    ctx.fillStyle = '#0A0A0A';
    ctx.font = '900 22px Inter, Arial, sans-serif';
    ctx.fillText('KRIKBUZZ LIVE · MATCH CARD', 86, 88);

    // IST timestamp
    ctx.fillStyle = '#A3A3A3';
    ctx.font = '700 20px Inter, Arial, sans-serif';
    ctx.fillText(`${formatIST(scoreboard.updatedAt)} · CYCLE #${scoreboard.cycle}`, 800, 88);

    // Match title
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 40px Inter, Arial, sans-serif';
    ctx.fillText(scoreboard.matchName.toUpperCase(), 60, 175);

    // Dominant score
    ctx.fillStyle = '#FDE047';
    ctx.font = '900 132px Inter, Arial, sans-serif';
    const scoreStr = activeInn ? `${activeInn.runs}/${activeInn.wickets}` : '0/0';
    ctx.fillText(scoreStr, 60, 325);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 36px Inter, Arial, sans-serif';
    ctx.fillText(
      activeInn
        ? `${activeInn.battingTeamShort} · ${activeInn.overs}/${scoreboard.maxOvers} OV · CRR ${activeInn.runRate.toFixed(2)}`
        : 'MATCH STARTING',
      60,
      382,
    );

    if (activeInn?.targetRuns && activeInn.runsNeeded !== null && activeInn.runsNeeded > 0) {
      ctx.fillStyle = '#F97316';
      ctx.font = '800 28px Inter, Arial, sans-serif';
      ctx.fillText(
        `NEED ${activeInn.runsNeeded} OFF ${activeInn.ballsRemaining} BALLS (TARGET ${activeInn.targetRuns})`,
        60,
        428,
      );
    }

    // Bottom Leader Cards
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.roundRect(60, 466, 520, 110, 24);
    ctx.roundRect(620, 466, 520, 110, 24);
    ctx.fill();

    ctx.fillStyle = '#F97316';
    ctx.font = '800 18px Inter, Arial, sans-serif';
    ctx.fillText('ORANGE CAP LEADER', 90, 502);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 28px Inter, Arial, sans-serif';
    ctx.fillText(
      topBat ? `${topBat.name} — ${topBat.runs} (${topBat.balls})` : 'Waiting for runs',
      90,
      544,
    );

    ctx.fillStyle = '#C084FC';
    ctx.font = '800 18px Inter, Arial, sans-serif';
    ctx.fillText('PURPLE CAP LEADER', 650, 502);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 28px Inter, Arial, sans-serif';
    ctx.fillText(
      topBowl ? `${topBowl.name} — ${topBowl.wickets}/${topBowl.runs} (${topBowl.overs})` : 'Waiting for overs',
      650,
      544,
    );

    // Footer tagline
    ctx.fillStyle = '#A3A3A3';
    ctx.font = '700 18px Inter, Arial, sans-serif';
    ctx.fillText('HAR BALL. HAR SIX. HAR FAN. · krikbuzz.live', 60, 608);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `krikbuzz-${scoreboard.matchId}-seq-${scoreboard.lastSeq}.png`;
    a.click();

    setDone(true);
    pushToast({
      title: 'Matchday poster downloaded!',
      description: 'Ready to share on WhatsApp, Instagram, or X.',
      variant: 'success',
    });
    setTimeout(() => setDone(false), 2000);
  }

  return (
    <button
      type="button"
      onClick={downloadPoster}
      className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE047]/45 bg-[#FDE047]/15 px-3.5 py-2 text-[11px] font-extrabold uppercase tracking-wider text-[#FDE047] transition hover:bg-[#FDE047] hover:text-[#0A0A0A]"
      title="Download shareable PNG scorecard poster"
    >
      {done ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
      <span>{done ? 'Saved PNG' : 'Share Poster'}</span>
      <Download className="h-3 w-3 opacity-75" />
    </button>
  );
}
