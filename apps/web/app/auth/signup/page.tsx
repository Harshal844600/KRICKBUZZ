'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Zap, ArrowRight, Eye, EyeOff, Loader2, ShieldCheck } from 'lucide-react';
import { signupSchema } from '@krikbuzz/shared';
import type { z } from 'zod';
import { api, ApiError } from '@/lib/api';
import { supabaseClient } from '@/lib/supabase';
import { isBackendConfigured } from '@/lib/utils';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type SignupForm = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const pushToast = useToastStore((s) => s.push);
  const [showPassword, setShowPassword] = useState(false);
  const [confirmEmailSent, setConfirmEmailSent] = useState<string | null>(null);

  const form = useForm<SignupForm>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  async function signUpWithSupabaseFallback(values: SignupForm): Promise<boolean> {
    if (!supabaseClient) return false;
    const email = values.email.trim().toLowerCase();
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password: values.password,
      options: { data: { name: values.name.trim() } },
    });
    if (error || !data.user) {
      form.setError('root', {
        message: error?.message || 'Unable to create account with Supabase Auth.',
      });
      return true;
    }
    if (!data.session) {
      setConfirmEmailSent(email);
      pushToast({
        title: 'Confirm your email!',
        description: `Verification link sent to ${email}.`,
        variant: 'success',
      });
      return true;
    }
    setSession({
      token: data.session.access_token,
      refreshToken: data.session.refresh_token,
      user: {
        id: data.user.id,
        email: data.user.email ?? values.email,
        name: values.name.trim(),
        role: 'fan',
        avatarUrl: null,
      },
      authProvider: 'supabase',
    });
    pushToast({ title: `Welcome to Krikbuzz Live, ${values.name.trim()}!`, variant: 'success' });
    router.push('/live');
    return true;
  }

  async function onSubmit(values: SignupForm) {
    try {
      if (!isBackendConfigured() && supabaseClient) {
        await signUpWithSupabaseFallback(values);
        return;
      }

      const res = await api.signup(values);
      setSession({ ...res, authProvider: 'api' });
      pushToast({ title: `Welcome to Krikbuzz Live, ${res.user.name}!`, variant: 'success' });
      router.push('/live');
    } catch (err) {
      if (err instanceof ApiError && err.status === 0 && supabaseClient) {
        const handled = await signUpWithSupabaseFallback(values);
        if (handled) return;
      }
      form.setError('root', {
        message:
          err instanceof ApiError
            ? err.message
            : 'Unable to create account right now. Please check your connection.',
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
                Call every over live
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
              CALL EVERY OVER.
            </h2>
            <p className="mt-3 text-sm font-semibold text-[#0A0A0A]/80">
              Lock in predictions before the first delivery, chat live, and climb the ranks.
            </p>
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#0A0A0A]/65">
            Supabase Auth · RLS Secured
          </p>
        </div>

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 p-6 sm:p-8 md:p-10" noValidate>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
              Join the Crowd
            </p>
            <h1 className="mt-1 text-2xl font-black uppercase tracking-tight sm:text-3xl">
              Sign Up
            </h1>
          </div>

          <div>
            <label htmlFor="signup-name" className="text-xs font-bold text-white/80">
              Display Name
            </label>
            <Input
              id="signup-name"
              autoComplete="name"
              enterKeyHint="next"
              placeholder="Cricket Fan"
              className="mt-1.5"
              {...form.register('name')}
            />
            {form.formState.errors.name ? (
              <p className="mt-1 text-xs text-[#EF4444]">{form.formState.errors.name.message}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="signup-email" className="text-xs font-bold text-white/80">
              Email
            </label>
            <Input
              id="signup-email"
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
            <label htmlFor="signup-password" className="text-xs font-bold text-white/80">
              Password
            </label>
            <div className="relative mt-1.5">
              <Input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                enterKeyHint="go"
                autoComplete="new-password"
                placeholder="At least 8 characters"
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

          {confirmEmailSent ? (
            <div
              role="status"
              className="space-y-2 rounded-2xl border border-[#22C55E]/40 bg-[#22C55E]/15 px-4 py-3 text-xs font-semibold leading-relaxed text-[#86EFAC]"
            >
              <p className="font-black uppercase text-[#FDE047]">Account Created — Verify Email</p>
              <p>
                We sent a confirmation link to <strong>{confirmEmailSent}</strong>. Open that link first, then log in.
              </p>
              <Link
                href="/auth/login"
                className="inline-block rounded-full bg-[#FDE047] px-3.5 py-1.5 text-[10px] font-black uppercase tracking-wider text-[#0A0A0A]"
              >
                Go to Log In
              </Link>
            </div>
          ) : null}

          {form.formState.errors.root ? (
            <p
              role="alert"
              className="rounded-2xl border border-[#EF4444]/35 bg-[#EF4444]/15 px-4 py-3 text-xs font-semibold leading-relaxed text-[#FCA5A5]"
            >
              {form.formState.errors.root.message}
            </p>
          ) : null}

          <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Creating account…
              </>
            ) : (
              <>
                Create Fan Account
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </>
            )}
          </Button>

          <p className="text-center text-xs text-[#A3A3A3]">
            Already have an account?{' '}
            <Link href="/auth/login" className="font-bold text-[#FDE047] hover:underline">
              Log in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
