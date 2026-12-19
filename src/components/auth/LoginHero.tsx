'use client';

import { useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { DotLottieReact } from '@lottiefiles/dotlottie-react';
import { TruckIcon, WrenchScrewdriverIcon, CubeIcon, CalendarDaysIcon } from '@heroicons/react/24/outline';

/**
 * Login sol paneli: LottieFiles animasyonu + etrafında süzülen modül kartları.
 *
 * Animasyon: "Employee content" — Md. Imam Hossain (LottieFiles)
 * https://lottiefiles.com/free-animation/employee-content-kltnU8Nsev
 * Lisans: Lottie Simple License (ticari kullanım serbest, atıf zorunlu değil)
 * https://lottiefiles.com/page/license
 */

const ANIMATION_SRC = '/animations/login.lottie';

/** Kullanıcı "hareketi azalt" tercih ediyorsa animasyon ilk karede durur. */
const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
function subscribeReduced(cb: () => void) {
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}
function usePrefersReducedMotion() {
  return useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED_QUERY).matches, () => false);
}

export function HeroAnimation({ className }: { className?: string }) {
  const reduced = usePrefersReducedMotion();
  return (
    <div className={className} role="img" aria-label="Dizüstü bilgisayarında belgeler ve raporlarla çalışan personel animasyonu">
      <DotLottieReact src={ANIMATION_SRC} loop autoplay={!reduced} className="h-full w-full" />
    </div>
  );
}

type CardProps = { icon: ReactNode; tone: string; title: string; sub: string; className: string; rot: number; delay: number };

function FloatCard({ icon, tone, title, sub, className, rot, delay }: CardProps) {
  return (
    <div
      className={`yiu-float absolute z-10 flex items-center gap-2.5 rounded-2xl border border-slate-200/70 bg-white px-3 py-2.5 shadow-lg shadow-primary/10 ${className}`}
      style={{ ['--r' as string]: `${rot}deg`, animationDelay: `${delay}s` } as CSSProperties}
    >
      <span className={`grid size-8 shrink-0 place-items-center rounded-xl ${tone} [&>svg]:size-[18px]`}>{icon}</span>
      <span className="leading-tight">
        <span className="block text-[12px] font-bold text-slate-900">{title}</span>
        <span className="block text-[10.5px] font-medium text-slate-500">{sub}</span>
      </span>
    </div>
  );
}

/** Animasyon + etrafında süzülen modül kartları. */
export default function LoginHero({ className = '' }: { className?: string }) {
  return (
    <div className={`relative mx-auto aspect-square w-full max-w-[480px] ${className}`}>
      <HeroAnimation className="absolute -inset-[14%]" />
      <FloatCard className="left-0 top-[4%]" rot={-8} delay={0} tone="bg-sky-100 text-sky-800" icon={<TruckIcon />} title="Araç Talepleri" sub="Tahsis & takip" />
      <FloatCard className="right-0 top-[10%]" rot={6} delay={-2} tone="bg-amber-100 text-amber-900" icon={<WrenchScrewdriverIcon />} title="Teknik Destek" sub="Arıza bildirimi" />
      <FloatCard className="-left-4 bottom-[14%]" rot={5} delay={-3.5} tone="bg-emerald-100 text-emerald-800" icon={<CubeIcon />} title="Malzeme Talebi" sub="2 aşamalı onay" />
      <FloatCard className="-right-4 bottom-[6%]" rot={-6} delay={-1.2} tone="bg-rose-100 text-rose-800" icon={<CalendarDaysIcon />} title="Toplantılar" sub="QR ile katılım" />
    </div>
  );
}
