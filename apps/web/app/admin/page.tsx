'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  ShieldCheck,
  Play,
  Square,
  RotateCw,
  StepForward,
  Activity,
  Database,
  Radio,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function AdminPage() {
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const pushToast = useToastStore((s) => s.push);
  const [busy, setBusy] = useState<string | null>(null);

  const isAdmin = user?.role === 'admin' && Boolean(token);

  const telemetryQuery = useQuery({
    queryKey: ['admin-telemetry'],
    queryFn: () => api.getAdminTelemetry(token!),
    enabled: isAdmin,
    refetchInterval: 4_000,
  });

  if (!user || user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-xl px-4 pb-28 pt-28 text-center md:pt-36">
        <div className="glass-panel-dark p-10">
          <ShieldCheck className="mx-auto h-10 w-10 text-[#EF4444]" />
          <h1 className="mt-4 text-3xl font-black uppercase tracking-tight">Admin Console</h1>
          <p className="mt-2 text-sm text-[#A3A3A3]">
            Protected route. Server-side RBAC restricts telemetry and simulator controls strictly to admin accounts.
          </p>
          <Button asChild className="mt-6">
            <Link href={user ? '/live' : '/auth/login'}>
              {user ? 'Return to Arena' : 'Sign In'}
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  async function runAction(action: 'start' | 'stop' | 'restart' | 'step') {
    if (!token) return;
    setBusy(action);
    try {
      await api.controlSimulator('demo', token, action);
      pushToast({
        title: `Simulator ${action} executed`,
        variant: 'success',
      });
      await telemetryQuery.refetch();
    } catch (err) {
      pushToast({
        title: `Simulator ${action} failed`,
        description: err instanceof ApiError ? err.message : 'Unexpected error',
        variant: 'error',
      });
    } finally {
      setBusy(null);
    }
  }

  const t = telemetryQuery.data;

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 pb-28 pt-24 md:px-6 md:pt-32">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
            <ShieldCheck className="h-4 w-4" />
            Protected Operations
          </p>
          <h1 className="mt-2 text-4xl font-black uppercase tracking-tight sm:text-5xl">
            ADMIN TELEMETRY.
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() => void runAction('start')}
            disabled={busy !== null}
          >
            <Play className="h-3.5 w-3.5" /> Start
          </Button>
          <Button
            size="sm"
            variant="danger"
            onClick={() => void runAction('stop')}
            disabled={busy !== null}
          >
            <Square className="h-3.5 w-3.5" /> Stop
          </Button>
          <Button
            size="sm"
            variant="glass"
            onClick={() => void runAction('restart')}
            disabled={busy !== null}
          >
            <RotateCw className="h-3.5 w-3.5" /> Restart
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void runAction('step')}
            disabled={busy !== null}
          >
            <StepForward className="h-3.5 w-3.5" /> Step 1 Ball
          </Button>
        </div>
      </div>

      {telemetryQuery.isLoading ? (
        <div className="glass-panel-dark p-10 text-center text-sm text-[#A3A3A3]">
          Loading telemetry…
        </div>
      ) : telemetryQuery.isError ? (
        <div className="glass-panel-dark p-10 text-center text-sm text-[#FCA5A5]">
          Failed to fetch admin telemetry.
        </div>
      ) : t ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="glass-panel-dark p-5">
              <div className="flex items-center justify-between">
                <Activity className="h-5 w-5 text-[#FDE047]" />
                <Badge variant={t.simulator.running ? 'success' : 'warning'}>
                  {t.simulator.running ? 'Running' : 'Stopped'}
                </Badge>
              </div>
              <p className="tabular-nums mt-3 text-3xl font-black">#{t.simulator.lastSeq}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Demo Seq · Cycle {t.simulator.cycle} · {t.simulator.leaseMode} lease
              </p>
            </div>

            <div className="glass-panel-dark p-5">
              <div className="flex items-center justify-between">
                <Radio className="h-5 w-5 text-[#FDE047]" />
                <Badge variant={t.realtime.redisConnected ? 'success' : 'warning'}>
                  {t.realtime.busMode}
                </Badge>
              </div>
              <p className="tabular-nums mt-3 text-3xl font-black">
                {t.realtime.connectedClients}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Active WebSocket Clients
              </p>
            </div>

            <div className="glass-panel-dark p-5">
              <div className="flex items-center justify-between">
                <Database className="h-5 w-5 text-[#FDE047]" />
                <Badge variant={t.database.healthy ? 'success' : 'live'}>
                  {t.database.mode}
                </Badge>
              </div>
              <p className="tabular-nums mt-3 text-3xl font-black">{t.database.totalFans}</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                Fans · {t.database.totalBalls} Balls · {t.database.totalPredictions} Preds
              </p>
            </div>

            <div className="glass-panel-dark p-5">
              <div className="flex items-center justify-between">
                <Sparkles className="h-5 w-5 text-[#FDE047]" />
                <Badge variant="info">{t.ai.configuredProvider}</Badge>
              </div>
              <p className="tabular-nums mt-3 text-3xl font-black">
                {t.ai.commentaryGenerated}
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                AI Commentary ({t.ai.commentaryPending} pending / {t.ai.commentaryUnavailable} fallback)
              </p>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <div className="glass-panel-dark p-6">
              <h2 className="text-xs font-black uppercase tracking-[0.16em] text-[#FDE047]">
                Moderation Activity
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-4">
                <div className="rounded-2xl bg-[#22C55E]/10 p-4">
                  <p className="tabular-nums text-3xl font-black text-[#86EFAC]">
                    {t.moderation.approvedChat}
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    Approved Messages
                  </p>
                </div>
                <div className="rounded-2xl bg-[#EF4444]/10 p-4">
                  <p className="tabular-nums text-3xl font-black text-[#FCA5A5]">
                    {t.moderation.rejectedChat}
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#A3A3A3]">
                    Blocked (HTTP 422)
                  </p>
                </div>
              </div>
            </div>

            <div className="glass-panel-dark p-6">
              <h2 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.16em] text-[#FDE047]">
                <AlertTriangle className="h-4 w-4" />
                Recent System Errors
              </h2>
              <div className="mt-4 max-h-48 space-y-2 overflow-y-auto text-xs">
                {t.recentErrors.length === 0 ? (
                  <p className="text-[#86EFAC]">Zero errors recorded since startup.</p>
                ) : (
                  t.recentErrors.map((e, i) => (
                    <div
                      key={i}
                      className="rounded-2xl border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2"
                    >
                      <span className="font-bold text-[#FCA5A5]">[{e.scope}]</span>{' '}
                      <span className="text-white/90">{e.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
