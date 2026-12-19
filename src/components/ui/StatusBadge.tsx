import React from 'react';
import {
  ClockIcon,
  UserCircleIcon,
  CheckCircleIcon,
  XCircleIcon,
  CreditCardIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
} from '@heroicons/react/24/outline';
import { cn } from './cn';

/**
 * Durumlar yalnızca renge bağlı değildir: renk + ikon + Türkçe etiket üçlüsüyle kodlanır
 * (renk körlüğü dostu, WCAG 1.4.1).
 */
export type BadgeTone = 'warning' | 'info' | 'success' | 'danger' | 'neutral';

export type StatusKey =
  | 'beklemede'
  | 'atandi'
  | 'islemde'
  | 'tamamlandi'
  | 'iptal'
  | 'acil'
  | 'asama1'
  | 'asama2';

type IconType = React.ComponentType<React.SVGProps<SVGSVGElement>>;

export const STATUS_PRESETS: Record<StatusKey, { label: string; tone: BadgeTone; icon: IconType }> = {
  beklemede: { label: 'Beklemede', tone: 'warning', icon: ClockIcon },
  atandi: { label: 'Atandı', tone: 'info', icon: UserCircleIcon },
  islemde: { label: 'İşlemde', tone: 'neutral', icon: ArrowPathIcon },
  tamamlandi: { label: 'Tamamlandı', tone: 'success', icon: CheckCircleIcon },
  iptal: { label: 'İptal Edildi', tone: 'danger', icon: XCircleIcon },
  acil: { label: 'Acil', tone: 'danger', icon: ExclamationTriangleIcon },
  asama1: { label: '1. Aşama Onayı', tone: 'warning', icon: ClockIcon },
  asama2: { label: '2. Aşama (Satın Alma)', tone: 'info', icon: CreditCardIcon },
};

/** API'deki talep durumlarını (pending/assigned/...) rozet anahtarına çevirir. */
const REQUEST_STATUS_MAP: Record<string, StatusKey> = {
  pending: 'beklemede',
  assigned: 'atandi',
  in_progress: 'islemde',
  completed: 'tamamlandi',
  approved: 'tamamlandi',
  cancelled: 'iptal',
  rejected: 'iptal',
  pending_supervisor: 'asama1',
  pending_mali_isler: 'asama2',
  partially_delivered: 'islemde',
};

export function requestStatusKey(status: string | null | undefined): StatusKey | undefined {
  return status ? REQUEST_STATUS_MAP[status] : undefined;
}

const TONES: Record<BadgeTone, string> = {
  warning: 'bg-status-warning-bg text-status-warning-fg border-status-warning-border',
  info: 'bg-status-info-bg text-status-info-fg border-status-info-border',
  success: 'bg-status-success-bg text-status-success-fg border-status-success-border',
  danger: 'bg-status-danger-bg text-status-danger-fg border-status-danger-border',
  neutral: 'bg-status-neutral-bg text-status-neutral-fg border-status-neutral-border',
};

export interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  /** Hazır durum (etiket, renk ve ikon otomatik gelir) */
  status?: StatusKey;
  /** Özel ton; verilirse `status` preset'inin tonunu ezer */
  tone?: BadgeTone;
  icon?: IconType | null;
  /** sm: 22px (v2 kompakt) · md: 26px */
  size?: 'sm' | 'md';
  children?: React.ReactNode;
}

export function StatusBadge({ status, tone, icon, size = 'md', className, children, ...rest }: StatusBadgeProps) {
  const preset = status ? STATUS_PRESETS[status] : undefined;
  const finalTone = tone ?? preset?.tone ?? 'neutral';
  const Icon = icon === null ? null : icon ?? preset?.icon;
  const label = children ?? preset?.label;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap',
        size === 'sm' ? 'h-[22px] px-2 text-ds-badge' : 'h-[26px] px-2.5 text-xs',
        TONES[finalTone],
        className
      )}
      {...rest}
    >
      {Icon && <Icon className={cn(size === 'sm' ? 'size-3' : 'size-3.5', 'stroke-2')} aria-hidden />}
      {label}
    </span>
  );
}

export default StatusBadge;
