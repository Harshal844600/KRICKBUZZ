'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { LogOut, Trophy, Target, Award, CheckCircle2 } from 'lucide-react';
import type { PredictionRecord } from '@krikbuzz/shared';
import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

const profileFormSchema = z.object({
  name: z.string().trim().min(2, 'At least 2 characters').max(60),
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;

export default function ProfilePage() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const setUser = useAuthStore((s) => s.setUser);
  const clearSession = useAuthStore((s) => s.clearSession);
  const pushToast = useToastStore((s) => s.push);

  const [stats, setStats] = useState<{
    totalPoints: number;
    totalPredictions: number;
    correctPredictions: number;
    accuracyPercent: number;
  } | null>(null);
  const [rank, setRank] = useState<number | null>(null);
  const [history, setHistory] = useState<PredictionRecord[]>([]);

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: { name: user?.name ?? '' },
  });

  useEffect(() => {
    if (user) form.reset({ name: user.name });
  }, [user, form]);

  useEffect(() => {
    if (!token) return;
    void Promise.all([api.getMyStats(token), api.getMyPredictions(token)])
      .then(([statsRes, predRes]) => {
        setStats(statsRes.stats);
        setRank(statsRes.demoRank);
        setHistory(predRes.predictions);
      })
      .catch(() => {});
  }, [token]);

  if (!user || !token) {
    return (
      <div className="mx-auto max-w-xl px-4 pb-28 pt-28 text-center md:pt-36">
        <div className="glass-panel-dark p-10">
          <h1 className="text-3xl font-black uppercase tracking-tight">Your Fan Profile</h1>
          <p className="mt-2 text-sm text-[#A3A3A3]">
            Sign in to track prediction accuracy, leaderboard rank, and match history.
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button asChild>
              <Link href="/auth/login">Log In</Link>
            </Button>
            <Button asChild variant="glass">
              <Link href="/auth/signup">Sign Up</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  async function onSave(values: ProfileFormValues) {
    if (!token) return;
    try {
      const { user: updated } = await api.updateProfile(token, { name: values.name });
      setUser(updated);
      pushToast({ title: 'Profile updated', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Update failed',
        description: err instanceof ApiError ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  }

  async function handleLogout() {
    await api.logout(token).catch(() => {});
    clearSession();
    pushToast({ title: 'Signed out', variant: 'default' });
    router.push('/');
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 pb-28 pt-28 md:px-6 md:pt-36">
      <div className="glass-panel-dark flex flex-col justify-between gap-6 p-6 sm:flex-row sm:items-center md:p-8">
        <div className="flex items-center gap-5">
          <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[#FDE047] text-3xl font-black text-[#0A0A0A]">
            {user.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black tracking-tight sm:text-3xl">{user.name}</h1>
              <Badge variant={user.role === 'admin' ? 'live' : 'cyber'}>{user.role}</Badge>
            </div>
            <p className="mt-1 text-sm text-[#A3A3A3]">{user.email}</p>
          </div>
        </div>
        <Button variant="glass" size="sm" onClick={handleLogout}>
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[
          { label: 'Total Points', value: stats?.totalPoints ?? 0, icon: Trophy },
          { label: 'Demo Rank', value: rank ? `#${rank}` : '—', icon: Award },
          { label: 'Accuracy', value: `${stats?.accuracyPercent ?? 0}%`, icon: Target },
          { label: 'Exact Calls', value: stats?.correctPredictions ?? 0, icon: CheckCircle2 },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="glass-panel-dark p-5">
            <Icon className="h-5 w-5 text-[#FDE047]" />
            <p className="tabular-nums mt-3 text-3xl font-black text-white">{value}</p>
            <p className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#A3A3A3]">
              {label}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr_1.4fr]">
        {/* Safe Edit Form */}
        <form onSubmit={form.handleSubmit(onSave)} className="glass-panel-dark space-y-4 p-6">
          <h2 className="text-xs font-black uppercase tracking-[0.16em] text-[#FDE047]">
            Edit Profile
          </h2>
          <div>
            <label htmlFor="profile-name" className="text-xs font-bold text-white/80">
              Display Name
            </label>
            <Input id="profile-name" className="mt-1.5" {...form.register('name')} />
            {form.formState.errors.name ? (
              <p className="mt-1 text-xs text-[#EF4444]">{form.formState.errors.name.message}</p>
            ) : null}
          </div>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            Save Changes
          </Button>
          <p className="text-[11px] text-[#A3A3A3]">
            Role escalation is strictly blocked server-side and via Supabase RLS triggers.
          </p>
        </form>

        {/* Prediction History */}
        <div className="glass-panel-dark p-6">
          <h2 className="text-xs font-black uppercase tracking-[0.16em] text-[#FDE047]">
            Prediction History
          </h2>
          <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
            {history.length === 0 ? (
              <p className="text-xs text-[#A3A3A3]">
                No predictions placed yet. Head to the Live Arena!
              </p>
            ) : (
              history.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs"
                >
                  <div>
                    <p className="tabular-nums font-bold text-white">
                      {p.matchId} · C{p.cycle} · Inn {p.inningsNumber} · Ov {p.overNumber}
                    </p>
                    <p className="text-[#A3A3A3]">
                      Predicted <strong className="text-white">{p.bucket}</strong>
                      {p.actualRuns !== null && p.actualRuns !== undefined
                        ? ` · Actual ${p.actualRuns} (${p.actualBucket})`
                        : ''}
                    </p>
                  </div>
                  <span className="tabular-nums rounded-full bg-[#FDE047]/15 px-2.5 py-1 text-[10px] font-black uppercase text-[#FDE047]">
                    {p.status === 'scored' ? `+${p.points} pts` : p.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
