'use client';

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  LineChart,
  Line,
} from 'recharts';
import type { InningsSummaryData, MatchScoreboard } from '@krikbuzz/shared';
import { Sparkles } from 'lucide-react';

export function AnalyticsCharts({
  scoreboard,
  summaries,
}: {
  scoreboard: MatchScoreboard;
  summaries: InningsSummaryData[];
}) {
  const inn =
    scoreboard.innings.find((i) => i.inningsNumber === scoreboard.currentInningsNumber) ??
    scoreboard.innings[0];

  const overData = (inn?.oversBreakdown ?? []).map((o) => ({
    over: `Ov ${o.overNumber}`,
    runs: o.runs,
    wickets: o.wickets,
    total: o.cumulativeRuns,
  }));

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass-panel-dark p-6">
          <h3 className="text-xs font-black uppercase tracking-[0.14em] text-[#FDE047]">
            Over-by-Over Runs
          </h3>
          <div className="mt-4 h-64 w-full">
            {overData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#A3A3A3]">
                Chart populates as overs progress.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={overData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="over" stroke="#A3A3A3" fontSize={11} />
                  <YAxis stroke="#A3A3A3" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#171717',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: '16px',
                      color: '#fff',
                    }}
                  />
                  <Bar dataKey="runs" fill="#FDE047" radius={[12, 12, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="glass-panel-dark p-6">
          <h3 className="text-xs font-black uppercase tracking-[0.14em] text-[#FDE047]">
            Cumulative Worm Progression
          </h3>
          <div className="mt-4 h-64 w-full">
            {overData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#A3A3A3]">
                Waiting for first over data.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={overData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                  <XAxis dataKey="over" stroke="#A3A3A3" fontSize={11} />
                  <YAxis stroke="#A3A3A3" fontSize={11} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#171717',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: '16px',
                      color: '#fff',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="total"
                    stroke="#22C55E"
                    strokeWidth={3}
                    dot={{ r: 5, fill: '#FDE047', stroke: '#0A0A0A', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Persisted AI Innings Summaries */}
      {summaries.length > 0 ? (
        <div className="space-y-4">
          <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-[#FDE047]">
            <Sparkles className="h-4 w-4" />
            Verified Innings Summaries
          </h3>
          {summaries.map((s) => (
            <article key={`${s.cycle}-${s.inningsNumber}`} className="glass-panel-dark p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-base font-black text-white">
                  Cycle #{s.cycle} · Innings {s.inningsNumber} — {s.battingTeamName}
                </p>
                <span className="tabular-nums rounded-full bg-[#FDE047]/15 px-3 py-1 text-xs font-bold text-[#FDE047]">
                  {s.scoreText}
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-white/85">{s.summary}</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-3">
                {s.highlights.map((h, i) => (
                  <li
                    key={i}
                    className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-xs text-white/80"
                  >
                    {h}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      ) : null}
    </div>
  );
}
