'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Zap, ArrowRight } from 'lucide-react';
import { signupSchema } from '@krikbuzz/shared';
import type { z } from 'zod';
import { api, ApiError } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useToastStore } from '@/stores/toast-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type SignupForm = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const pushToast = useToastStore((s) => s.push);

  const form = useForm<SignupForm>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  async function onSubmit(values: SignupForm) {
    try {
      const res = await api.signup(values);
      setSession(res);
      pushToast({ title: `Welcome to Krikbuzz Live, ${res.user.name}!`, variant: 'success' });
      router.push('/live');
    } catch (err) {
      form.setError('root', {
        message: err instanceof ApiError ? err.message : 'Unable to create account right now.',
      });
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-5xl items-center px-4 pb-24 pt-24 md:px-6">
      <div className="grid w-full overflow-hidden rounded-[40px] border border-white/20 bg-[#171717] shadow-glass md:grid-cols-2">
        <div className="hidden flex-col justify-between bg-[#FDE047] p-10 text-[#0A0A0A] md:flex">
          <div className="flex items-center gap-2 font-black tracking-tight">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0A0A0A] text-[#FDE047]">
              <Zap className="h-5 w-5 fill-[#FDE047]" />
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

        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 p-8 md:p-10">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#FDE047]">
              Join the Crowd
            </p>
            <h1 className="mt-1 text-3xl font-black uppercase tracking-tight">Sign Up</h1>
          </div>

          <div>
            <label htmlFor="signup-name" className="text-xs font-bold text-white/80">
              Display Name
            </label>
            <Input
              id="signup-name"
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
            <Input
              id="signup-password"
              type="password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              className="mt-1.5"
              {...form.register('password')}
            />
            {form.formState.errors.password ? (
              <p className="mt-1 text-xs text-[#EF4444]">
                {form.formState.errors.password.message}
              </p>
            ) : null}
          </div>

          {form.formState.errors.root ? (
            <p role="alert" className="rounded-2xl bg-[#EF4444]/15 px-4 py-2.5 text-xs font-semibold text-[#FCA5A5]">
              {form.formState.errors.root.message}
            </p>
          ) : null}

          <Button type="submit" size="lg" className="w-full" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? 'Creating account…' : 'Create Fan Account'}
            <ArrowRight className="h-4 w-4" />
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
