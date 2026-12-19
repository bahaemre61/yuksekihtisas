'use client';

import React, { useState } from 'react';

export type AlertVariant = 'success' | 'error' | 'warning' | 'info';

// Figma tasarım sistemi: açık zemin + koyu metin + ince kenarlık (WCAG AA+)
const VARIANT_CLASSES: Record<AlertVariant, string> = {
  success: 'bg-status-success-bg text-status-success-fg border-status-success-border',
  error: 'bg-status-danger-bg text-status-danger-fg border-status-danger-border',
  warning: 'bg-status-warning-bg text-status-warning-fg border-status-warning-border',
  info: 'bg-status-info-bg text-status-info-fg border-status-info-border'
};

export default function Alert({
  variant,
  children,
  onClose
}: {
  variant: AlertVariant;
  children: React.ReactNode;
  onClose?: () => void;
}) {
  const [dismissed, setDismissed] = useState(false);
  if (dismissed) return null;

  return (
    <div
      className={`relative flex items-center justify-between gap-3 rounded-lg border py-3 pl-4 pr-10 text-sm font-semibold ${VARIANT_CLASSES[variant]}`}
      role="alert"
    >
      <span>{children}</span>
      <button
        type="button"
        aria-label="Kapat"
        onClick={() => {
          setDismissed(true);
          onClose?.();
        }}
        className="absolute right-3 top-1/2 -translate-y-1/2 opacity-70 hover:opacity-100 text-lg leading-none"
      >
        &times;
      </button>
    </div>
  );
}
