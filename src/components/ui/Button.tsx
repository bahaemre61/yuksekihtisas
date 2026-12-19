'use client';

import React, { forwardRef } from 'react';
import { cn } from './cn';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'danger' | 'danger-soft' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** sm: 32px · md: 38px (v2 varsayılan) · lg: 44px (dokunma hedefi) */
  size?: ButtonSize;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  loading?: boolean;
  fullWidth?: boolean;
}

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-content hover:bg-primary/90 shadow-sm', // açık temada kurumsal lacivert
  secondary: 'bg-primary/10 text-primary hover:bg-primary/15',
  outline: 'bg-surface-card text-ink border border-border-default hover:bg-surface-page hover:border-ink-subtle',
  danger: 'bg-brand-bordo text-white hover:bg-brand-bordo-hover shadow-sm',
  'danger-soft': 'bg-status-danger-bg text-status-danger-fg hover:bg-status-danger-border',
  ghost: 'bg-transparent text-primary hover:bg-primary/10',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-md',
  md: 'h-[38px] px-4 text-sm gap-2 rounded-lg',
  lg: 'h-11 px-5 text-sm gap-2 rounded-lg',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    leftIcon,
    rightIcon,
    loading = false,
    fullWidth = false,
    disabled,
    className,
    children,
    type = 'button',
    ...rest
  },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex items-center justify-center font-semibold whitespace-nowrap select-none',
        'transition-colors duration-150 cursor-pointer',
        'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-surface-card',
        'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
        VARIANTS[variant],
        SIZES[size],
        fullWidth && 'w-full',
        className
      )}
      {...rest}
    >
      {loading ? (
        <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden />
      ) : (
        leftIcon && <span className="inline-flex shrink-0 [&>svg]:size-4" aria-hidden>{leftIcon}</span>
      )}
      {children}
      {rightIcon && !loading && <span className="inline-flex shrink-0 [&>svg]:size-4" aria-hidden>{rightIcon}</span>}
    </button>
  );
});

export default Button;
