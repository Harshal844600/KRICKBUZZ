'use client';

import { Radio, RefreshCw, WifiOff, Loader2 } from 'lucide-react';
import type { ConnectionState } from '@/stores/live-match-store';
import { cn } from '@/lib/utils';

export function ConnectionBadge({ state, lastSeq }: { state: ConnectionState; lastSeq?: number }) {
  const config: Record<
    ConnectionState,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    live: {
      label: 'Live Stream',
      classes: 'bg-[#22C55E]/20 text-[#86EFAC] border-[#22C55E]/40',
      icon: <span className="h-2 w-2 rounded-full bg-[#22C55E] animate-pulse-live" />,
    },
    replaying: {
      label: 'Syncing Replay',
      classes: 'bg-[#60A5FA]/20 text-[#BFDBFE] border-[#60A5FA]/40',
      icon: <RefreshCw className="h-3 w-3 animate-spin" />,
    },
    connecting: {
      label: 'Connecting',
      classes: 'bg-[#F59E0B]/20 text-[#FDE047] border-[#F59E0B]/40',
      icon: <Loader2 className="h-3 w-3 animate-spin" />,
    },
    reconnecting: {
      label: 'Reconnecting',
      classes: 'bg-[#F59E0B]/20 text-[#FDE047] border-[#F59E0B]/40',
      icon: <RefreshCw className="h-3 w-3 animate-spin" />,
    },
    offline: {
      label: 'Offline Snapshot',
      classes: 'bg-[#EF4444]/20 text-[#FCA5A5] border-[#EF4444]/40',
      icon: <WifiOff className="h-3 w-3" />,
    },
    idle: {
      label: 'Standby',
      classes: 'bg-white/10 text-white/70 border-white/20',
      icon: <Radio className="h-3 w-3" />,
    },
  };

  const c = config[state];
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em]',
        c.classes,
      )}
    >
      {c.icon}
      <span>{c.label}</span>
      {typeof lastSeq === 'number' && lastSeq > 0 ? (
        <span className="tabular-nums opacity-70">#{lastSeq}</span>
      ) : null}
    </span>
  );
}
