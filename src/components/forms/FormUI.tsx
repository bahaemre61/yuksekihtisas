'use client';

/**
 * Talep formları için ortak görsel parçalar (Figma · 03 Yeni Talep Oluşturma, "Adım 2" örneği).
 * Yalnızca görünüm içerir; form mantığı her formun kendi dosyasındadır.
 */

import React from 'react';
import { cn } from '@/src/components/ui/cn';

/** input / select / textarea için ortak sınıf */
export const fieldClass =
  'block w-full rounded-lg border border-base-300 bg-base-100 px-3.5 text-sm text-base-content placeholder:text-base-content/40 transition-colors hover:border-base-content/30 disabled:cursor-not-allowed disabled:bg-base-200 disabled:text-base-content/50';

export const inputClass = cn(fieldClass, 'h-11');
export const selectClass = cn(fieldClass, 'h-11 pr-9');
export const textareaClass = cn(fieldClass, 'py-2.5 leading-relaxed');

export function FormCard({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm sm:p-6', className)}>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[17px] font-bold text-base-content">{title}</h2>
          {description && <p className="mt-0.5 text-[13px] text-base-content/60">{description}</p>}
        </div>
        <p className="text-[11.5px] font-semibold text-primary">* Zorunlu alanlar açıkça işaretlenmiştir</p>
      </div>
      {children}
    </section>
  );
}

export function Field({
  label,
  htmlFor,
  required,
  helper,
  helperTone = 'muted',
  className,
  children,
}: {
  label: React.ReactNode;
  htmlFor?: string;
  required?: boolean;
  helper?: React.ReactNode;
  helperTone?: 'muted' | 'info' | 'error';
  className?: string;
  children: React.ReactNode;
}) {
  const LabelTag = htmlFor ? 'label' : 'p';
  return (
    <div className={className}>
      <LabelTag {...(htmlFor ? { htmlFor } : {})} className="mb-1.5 block text-[13px] font-semibold text-base-content">
        {label}
        {required && (
          <span className="ml-0.5 text-secondary" aria-hidden>
            *
          </span>
        )}
      </LabelTag>
      {children}
      {helper && (
        <p
          className={cn(
            'mt-1.5 text-[11.5px]',
            helperTone === 'info' && 'font-medium text-primary',
            helperTone === 'error' && 'font-medium text-error',
            helperTone === 'muted' && 'text-base-content/60'
          )}
        >
          {helper}
        </p>
      )}
    </div>
  );
}

/** Seçilebilir kutucuk (radyo düğmesi gibi davranır) */
export function ChoiceTile({
  selected,
  onClick,
  tone = 'primary',
  icon,
  title,
  description,
  className,
  disabled,
}: {
  selected: boolean;
  onClick: () => void;
  tone?: 'primary' | 'danger';
  icon?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  const on =
    tone === 'danger'
      ? 'border-status-danger-border bg-status-danger-bg text-status-danger-fg ring-2 ring-status-danger-border'
      : 'border-primary bg-primary/5 text-primary ring-2 ring-primary/20';
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex items-center gap-2.5 rounded-xl border px-3.5 py-3 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50',
        selected ? on : 'border-base-300 bg-base-100 text-base-content hover:border-base-content/30 hover:bg-base-200/60',
        className
      )}
    >
      {icon && (
        <span
          className={cn(
            'grid size-8 shrink-0 place-items-center rounded-lg [&>svg]:size-[18px]',
            selected ? 'bg-base-100/70' : 'bg-base-200 text-base-content/70'
          )}
          aria-hidden
        >
          {icon}
        </span>
      )}
      <span className="min-w-0">
        <span className="block whitespace-nowrap text-[13px] font-semibold">{title}</span>
        {description && (
          <span className={cn('mt-0.5 block text-[11.5px] leading-snug', selected ? 'opacity-80' : 'text-base-content/60')}>
            {description}
          </span>
        )}
      </span>
    </button>
  );
}

export function ChoiceGroup({
  label,
  required,
  helper,
  className,
  children,
}: {
  label: string;
  required?: boolean;
  helper?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Field label={label} required={required} helper={helper}>
      <div role="radiogroup" aria-label={label} className={className}>
        {children}
      </div>
    </Field>
  );
}

export function FormActions({
  onCancel,
  submitLabel,
  loading,
  loadingLabel = 'Gönderiliyor…',
  disabled,
}: {
  onCancel?: () => void;
  submitLabel: string;
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-col-reverse gap-2.5 border-t border-base-300 pt-5 sm:flex-row sm:justify-end">
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex h-10 items-center justify-center rounded-lg border border-base-300 bg-base-100 px-4 text-[13px] font-semibold text-base-content transition-colors hover:bg-base-200"
        >
          Vazgeç
        </button>
      )}
      <button
        type="submit"
        disabled={loading || disabled}
        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-[13px] font-semibold text-primary-content shadow-sm transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading && <span className="loading loading-spinner loading-xs" aria-hidden />}
        {loading ? loadingLabel : submitLabel}
      </button>
    </div>
  );
}
