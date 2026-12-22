import * as React from 'react';
import { cn } from '@/lib/utils';

export function Input({
  className,
  type = 'text',
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        'flex h-12 w-full rounded-2xl border border-white/20 bg-white/[0.06] px-4 text-base text-white placeholder:text-[#A3A3A3] transition focus-visible:border-[#FDE047] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047]/30 disabled:opacity-50 sm:text-sm',
        className,
      )}
      {...props}
    />
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('animate-pulse rounded-2xl bg-white/[0.08]', className)}
      aria-hidden="true"
    />
  );
}
