'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Zap, ArrowRight, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { loginSchema } from '@krikbuzz/shared';
import type { z } from 'zod';
import { api, ApiError } from '@/lib/api';
import { supabaseClient } from '@/lib/supabase';
import { isBackendConfigured } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type LoginForm = z.infer<typeof loginSchema>;

export default function LoginPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const pushToast = useToastStore((s) => s.push);
  const [showPassword, setShowPassword] = useState(false);
  const [unconfirmedEmail, setUnconfirmedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendDone, setResendDone] = useState(false);

  const form = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  async function handleResendConfirmation() {
    if (!supabaseClient || !unconfirmedEmail || resending) return;
    setResending(true);
    setResendDone(false);
    const { error } = await supabaseClient.auth.resend({
      type: 'signup',
      email: unconfirmedEmail,
    });
    setResending(false);
    if (error) {
      form.setError('root', { message: error.message });
    } else {
      setResendDone(true);
      pushToast({ title: 'Confirmation email resent!', variant: 'success' });
    }
  }

  async function signInWithSupabaseFallback(values: LoginForm): Promise<boolean> {
    if (!supabaseClient) return false;
    setUnconfirmedEmail(null);
    setResendDone(false);
    const email = values.email.trim().toLowerCase();
    const { data, error } = await supabaseClient.auth.signInWithPassword({
      email,
      password: values.password,
    });
    if (error || !data.session || !data.user) {
      const rawMsg = error?.message ?? '';
      if (/email not confirmed/i.test(rawMsg)) {
        setUnconfirmedEmail(email);
        form.setError('root', {
          message:
            'Your email is not confirmed yet. Click the verification link sent to your inbox, or resend it below.',
        });
        return true;
      }
      form.setError('root', {
        message: /invalid login credentials/i.test(rawMsg)
          ? 'Invalid email or password. If you signed up on localhost earlier, please create your account once here (or connect Supabase DATABASE_URL).'
          : rawMsg || 'Unable to sign in with Supabase Auth.',
      });
      return true;
    }
    const name =
      typeof data.user.user_metadata?.name === 'string' && data.user.user_metadata.name.trim()
        ? data.user.user_metadata.name.trim()
        : (data.user.email ?? 'Fan').split('@')[0]!;

    setSession({
      token: data.session.access_token,
      refreshToken: data.session.refresh_token,
      user: {
        id: data.user.id,
        email: data.user.email ?? values.email,
        name,
        role: 'fan',
        avatarUrl: null,
      },
      authProvider: 'supabase',
    });
    pushToast({ title: `Welcome back, ${name}!`, variant: 'success' });
    router.push('/live');
    return true;
  }

  async function onSubmit(values: LoginForm) {
    try {
      // If deployed on mobile/Vercel without a reachable API backend, authenticate directly with cloud Supabase Auth
      if (!isBackendConfigured() && supabaseClient) {
        await signInWithSupabaseFallback(values);
        return;
      }

      const res = await api.login(values);
      setSession({ ...res, authProvider: 'api' });
      pushToast({ title: `Welcome back, ${res.user.name}!`, variant: 'success' });
      router.push('/live');
    } catch (err) {
      if (err instanceof ApiError && err.status === 0 && supabaseClient) {
        const handled = await signInWithSupabaseFallback(values);
        if (handled) return;
      }
      form.setError('root', {
        message:
          err instanceof ApiError
            ? err.message
            : 'Unable to sign in right now. Please check your connection.',
      });
    }
  }

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-5xl items-center px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-28 md:min-h-[calc(100vh-4rem)] md:px-6 md:pb-24 md:pt-28">
      <div className="grid w-full overflow-hidden rounded-[32px] border border-white/20 bg-[#171717] shadow-glass sm:rounded-[40px] md:grid-cols-2">
        {/* Mobile Compact Brand Banner */}
        <div className="flex items-center justify-between bg-[#FDE047] px-6 py-5 text-[#0A0A0A] md:hidden">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0A0A0A] text-[#FDE047]">
              <Zap className="h-4 w-4 fill-[#FDE047]" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-black leading-tight tracking-tight">KRIKBUZZ LIVE</p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#0A0A0A]/70">
                Back in the arena
              </p>
            </div>
          </div>
          <ShieldCheck className="h-5 w-5 text-[#0A0A0A]/75" aria-hidden="true" />
        </div>

        {/* Desktop Brand Panel */}
        <div className="hidden flex-col justify-between bg-[#FDE047] p-10 text-[#0A0A0A] md:flex">
          <div className="flex items-center gap-2 font-black tracking-tight">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0A0A0A] text-[#FDE047]">
              <Zap className="h-5 w-5 fill-[#FDE047]" aria-hidden="true" />
            </span>
            KRIKBUZZ LIVE
          </div>
          <div>
            <h2 className="text-4xl font-black uppercase leading-[0.95] tracking-tight">
              BACK IN THE ARENA.
            </h2>
            <p className="mt-3 text-sm font-semibold text-[#0A0A0A]/80">
              Every ball, every prediction, every heated over — synced instantly.
            </p>
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#0A0A0A]/65">
            Every Ball. Every Moment. Every Fan.
          </p>
        </div>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5 p-6 sm:p-8 md:p-10" noValidate>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
              Fan Sign In
            </p>
            <h1 className="mt-1 text-2xl font-black uppercase tracking-tight sm:text-3xl">
              Log In
            </h1>
          </div>

          <div>
            <label htmlFor="login-email" className="text-xs font-bold text-white/80">
              Email
            </label>
            <Input
              id="login-email"
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              autoComplete="email"
              placeholder="fan@example.com"
              className="mt-1.5"
              {...form.register('email')}
            />
            {form.formState.errors.email ? (
              <p className="mt-1 text-xs text-[#EF4444]">{form.formState.errors.email.message}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="login-password" className="text-xs font-bold text-white/80">
              Password
            </label>
            <div className="relative mt-1.5">
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                enterKeyHint="go"
                autoComplete="current-password"
                placeholder="••••••••"
                className="pr-12"
                {...form.register('password')}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-white/60 hover:bg-white/10 hover:text-white"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {form.formState.errors.password ? (
              <p className="mt-1 text-xs text-[#EF4444]">
                {form.formState.errors.password.message}
              </p>
            ) : null}
          </div>

          {form.formState.errors.root ? (
            <div
              role="alert"
              className="space-y-2 rounded-2xl border border-[#EF4444]/35 bg-[#EF4444]/15 px-4 py-3 text-xs font-semibold leading-relaxed text-[#FCA5A5]"
            >
              <p>{form.formState.errors.root.message}</p>
              {unconfirmedEmail ? (
                <button
                  type="button"
                  onClick={() => void handleResendConfirmation()}
                  disabled={resending}
                  className="rounded-full bg-[#FDE047] px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#0A0A0A] hover:bg-[#FEF08A] disabled:opacity-60"
                >
                  {resending
                    ? 'Sending…'
                    : resendDone
                      ? 'Sent! Check inbox'
                      : 'Resend Confirmation Email'}
                </button>
              ) : null}
            </div>
          ) : null}

          <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Signing in…
              </>
            ) : (
              <>
                Enter Live Arena
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>

          <p className="text-center text-xs text-[#A3A3A3]">
            New to Krikbuzz Live?{' '}
            <Link href="/auth/signup" className="font-bold text-[#FDE047] hover:underline">
              Create an account
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
