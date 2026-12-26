'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { MessageSquare, Radio, ShieldCheck, ArrowRight, Users } from 'lucide-react';
import { useMatchSocket } from '@/hooks/useMatchSocket';
import { useLiveMatchStore } from '@/stores/live-match-store';
import { isBackendConfigured } from '@/lib/utils';
import { FanChat } from '@/components/chat/fan-chat';
import { ConnectionBadge } from '@/components/match/connection-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

const ROOMS = [
  { id: 'demo', label: 'Main Arena (Demo)' },
] as const;

export default function LiveChatPage() {
  const [matchId, setMatchId] = useState<string>('demo');
  const [cloudMode, setCloudMode] = useState(false);

  useEffect(() => {
    setCloudMode(!isBackendConfigured());
  }, []);

  useMatchSocket(matchId);
  const bucket = useLiveMatchStore((s) => s.matches[matchId]);
  const activeInn =
    bucket?.scoreboard?.innings.find(
      (i) => i.inningsNumber === bucket.scoreboard?.currentInningsNumber,
    ) ?? bucket?.scoreboard?.innings[0];

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 pb-28 pt-28 sm:space-y-6 md:px-6 md:pt-36">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            <MessageSquare className="h-3.5 w-3.5" />
            Real-Time Fan Stand
          </p>
          <h1 className="mt-2 text-3xl font-black uppercase tracking-tight sm:text-5xl">
            LIVE CHAT ARENA.
          </h1>
          <p className="mt-1 text-sm text-[#A3A3A3]">
            Talk every ball live with Groq AI safety moderation and 5 msgs / 10s anti-spam protection.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cloudMode ? (
            <Badge variant="success">
              <Radio className="h-3 w-3 animate-pulse" />
              Supabase Realtime
            </Badge>
          ) : bucket ? (
            <ConnectionBadge state={bucket.connectionState} lastSeq={bucket.scoreboard?.lastSeq} />
          ) : null}
          <Button asChild size="sm" variant="outline">
            <Link href="/live">
              Full Match Centre <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Live Score Ribbon synced over WebSocket */}
      {bucket?.scoreboard && activeInn ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[28px] border border-[#FDE047]/40 bg-gradient-to-r from-[#FDE047]/15 via-[#171717] to-[#0A0A0A] px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="cyber">
              <Radio className="h-3 w-3 animate-pulse" />
              {bucket.scoreboard.status.toUpperCase()}
            </Badge>
            <span className="text-sm font-black uppercase text-white">
              {bucket.scoreboard.matchName}
            </span>
            <span className="tabular-nums text-lg font-black text-[#FDE047]">
              {activeInn.battingTeamShort} {activeInn.runs}/{activeInn.wickets} ({activeInn.overs} ov)
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold uppercase text-[#86EFAC]">
            <ShieldCheck className="h-4 w-4" />
            <span>AI Moderated</span>
            <Users className="ml-2 h-4 w-4 text-[#FDE047]" />
            <span className="tabular-nums text-white">{bucket.chat.length} msgs</span>
          </div>
        </div>
      ) : null}

      {/* Room Switcher */}
      <div className="flex flex-wrap gap-2">
        {ROOMS.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setMatchId(r.id)}
            className={`rounded-full px-4 py-2 text-[11px] font-extrabold uppercase tracking-wider transition ${
              matchId === r.id
                ? 'bg-[#FDE047] text-[#0A0A0A]'
                : 'border border-white/15 bg-white/[0.06] text-white/75 hover:text-white'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {/* Main Live Chat Arena */}
      <FanChat matchId={matchId} messages={bucket?.chat ?? []} />
    </div>
  );
}
