import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-xs font-extrabold uppercase tracking-[0.12em] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FDE047] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0A0A0A] disabled:pointer-events-none disabled:opacity-50 active:scale-95 hover:scale-[1.03]',
  {
    variants: {
      variant: {
        cyber: 'bg-[#FDE047] text-[#0A0A0A] shadow-cyber hover:bg-[#FEF08A]',
        onyx: 'bg-[#0A0A0A] text-[#FDE047] border border-[#0A0A0A] hover:bg-[#171717]',
        glass:
          'border border-white/20 bg-white/10 text-white backdrop-blur-xl hover:bg-white/20',
        outline:
          'border border-[#FDE047]/60 text-[#FDE047] bg-transparent hover:bg-[#FDE047]/10',
        ghost: 'text-white/80 hover:text-white hover:bg-white/10',
        danger: 'bg-[#EF4444] text-white hover:bg-red-500',
      },
      size: {
        sm: 'h-9 px-4 text-[11px]',
        md: 'h-11 px-6 text-xs',
        lg: 'h-14 px-8 text-sm',
        icon: 'h-10 w-10 p-0',
      },
    },
    defaultVariants: {
      variant: 'cyber',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  },
);
Button.displayName = 'Button';
