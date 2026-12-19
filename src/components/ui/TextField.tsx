'use client';

import React, { forwardRef, useId } from 'react';
import { cn } from './cn';

export interface TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  /** Alan altındaki açıklayıcı metin */
  helperText?: string;
  /** Hata mesajı — verildiğinde alan hata durumuna geçer ve helperText yerine gösterilir */
  error?: string;
  leftIcon?: React.ReactNode;
  /** Alanın sağına yerleşen etkileşimli öğe (ör. şifre göster/gizle butonu) */
  rightSlot?: React.ReactNode;
  /** sm: 38px · md: 44px (dokunma hedefi) */
  inputSize?: 'sm' | 'md';
  containerClassName?: string;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(function TextField(
  { label, helperText, error, leftIcon, rightSlot, inputSize = 'md', id, className, containerClassName, required, ...rest },
  ref
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const descId = `${inputId}-desc`;
  const message = error ?? helperText;
  const hasError = Boolean(error);

  return (
    <div className={cn('flex flex-col gap-1.5', containerClassName)}>
      {label && (
        <label htmlFor={inputId} className="text-ds-label text-ink">
          {label}
          {required && <span className="ml-0.5 text-brand-bordo" aria-hidden>*</span>}
        </label>
      )}
      <div className="relative">
        {leftIcon && (
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-subtle [&>svg]:size-4" aria-hidden>
            {leftIcon}
          </span>
        )}
        <input
          ref={ref}
          id={inputId}
          required={required}
          aria-invalid={hasError || undefined}
          aria-describedby={message ? descId : undefined}
          className={cn(
            'peer w-full rounded-lg border bg-surface-card text-ds-body text-ink placeholder:text-ink-subtle/80',
            'transition-[border-color,box-shadow] duration-150 outline-none',
            inputSize === 'sm' ? 'h-[38px] px-3' : 'h-11 px-3.5',
            Boolean(leftIcon) && 'pl-9',
            Boolean(rightSlot) && 'pr-11',
            hasError
              ? 'border-brand-bordo focus:ring-[3px] focus:ring-status-danger-border'
              : 'border-border-default hover:border-ink-subtle focus:border-focus focus:ring-[3px] focus:ring-focus/25',
            'disabled:cursor-not-allowed disabled:bg-surface-page disabled:text-ink-subtle',
            className
          )}
          {...rest}
        />
        {rightSlot && <span className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center">{rightSlot}</span>}
      </div>
      {message && (
        <p
          id={descId}
          className={cn('text-xs font-medium', hasError ? 'text-brand-bordo' : 'text-ink-muted')}
          role={hasError ? 'alert' : undefined}
        >
          {message}
        </p>
      )}
    </div>
  );
});

export default TextField;
