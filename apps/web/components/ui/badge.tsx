import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em]',
  {
    variants: {
      variant: {
        cyber: 'bg-[#FDE047] text-[#0A0A0A]',
        live: 'bg-[#EF4444]/20 text-[#FCA5A5] border border-[#EF4444]/40',
        success: 'bg-[#22C55E]/20 text-[#86EFAC] border border-[#22C55E]/40',
        warning: 'bg-[#F59E0B]/20 text-[#FDE047] border border-[#F59E0B]/40',
        info: 'bg-[#60A5FA]/20 text-[#BFDBFE] border border-[#60A5FA]/40',
        glass: 'bg-white/10 text-white border border-white/20',
      },
    },
    defaultVariants: {
      variant: 'glass',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
