'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import AracTalepForm from '@/src/components/forms/AracTalepForm';
import TeknikTalepForm from '@/src/components/forms/TeknikTalepForm';
import MalzemeTalepForm, { IUser } from '@/src/components/forms/MalzemeTalepForm';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  ClockIcon,
  NoSymbolIcon,
  ShoppingBagIcon,
  TruckIcon,
  WrenchIcon,
} from '@heroicons/react/24/outline';
import { StatusBadge } from '@/src/components/ui';

export default function TalepOlusturPage() {
  const [activeTab, setActiveTab] = useState<'selection' | 'vehicle' | 'technical' | 'material'>('selection');
  const [currentUser, setCurrentUser] = useState<IUser | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const router = useRouter();

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const res = await axios.get('/api/me');
        setCurrentUser(res.data);
      } catch (err) {
        console.error('Kullanıcı bilgisi alınamadı', err);
      } finally {
        setLoading(false);
      }
    };
    fetchUser();
  }, []);

  const isAkademi = currentUser?.role === 'akademik';
  const canCreateMaterial = currentUser?.canCreateMaterialRequest === true;

  type Tab = 'vehicle' | 'technical' | 'material';
  const options: {
    key: Tab;
    title: string;
    desc: string;
    deniedDesc: string;
    tag: string;
    tagStatus: 'info' | 'warning' | 'success';
    cta: string;
    icon: React.ReactNode;
    iconTone: string;
    enabled: boolean;
  }[] = [
    {
      key: 'vehicle',
      title: 'Araç Talebi',
      desc: 'Saha görevleri, evrak teslimi ve resmi kurum ziyaretleri için sürücülü araç tahsis talebi oluşturun.',
      deniedDesc: 'Akademik yetkisi ile araç talebi oluşturamazsınız.',
      tag: 'Saha & Ulaşım',
      tagStatus: 'info',
      cta: 'Araç Talep Formunu Aç',
      icon: <TruckIcon />,
      iconTone: 'bg-status-info-bg text-status-info-fg',
      enabled: !isAkademi,
    },
    {
      key: 'technical',
      title: 'Teknik Destek',
      desc: 'Bilgisayar, yazıcı, ağ bağlantısı veya bina/elektrik/mekanik arızaları için servis kaydı açın.',
      deniedDesc: '',
      tag: 'BT & Yapı İşleri',
      tagStatus: 'warning',
      cta: 'Teknik Servis Kaydı Aç',
      icon: <WrenchIcon />,
      iconTone: 'bg-status-warning-bg text-status-warning-fg',
      enabled: true,
    },
    {
      key: 'material',
      title: 'Malzeme Talebi',
      desc: 'İhtiyaç duyduğunuz sarf, kırtasiye veya donanım malzemesi için miktar ve birim belirterek talep oluşturun.',
      deniedDesc: 'Malzeme talebi oluşturma yetkiniz bulunmuyor. Yetki için yöneticiye başvurun.',
      tag: 'YENİ · 2 Aşamalı',
      tagStatus: 'success',
      cta: 'Malzeme Talebi Oluştur',
      icon: <ShoppingBagIcon />,
      iconTone: 'bg-primary/10 text-primary',
      enabled: canCreateMaterial,
    },
  ];

  // Klavye kısayolları: 1 / 2 / 3 (bir alana yazı yazılırken devre dışı)
  useEffect(() => {
    if (activeTab !== 'selection' || loading) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName))) return;
      const idx = ['1', '2', '3'].indexOf(e.key);
      if (idx === -1) return;
      const opt = options[idx];
      if (opt?.enabled) setActiveTab(opt.key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const SelectionScreen = () => (
    <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
      {options.map((opt, i) => (
        <div
          key={opt.key}
          className={`group flex flex-col rounded-2xl border bg-base-100 p-5 shadow-sm transition-all ${
            opt.enabled
              ? 'border-base-300 hover:border-primary hover:shadow-md focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20'
              : 'border-base-300 opacity-60'
          }`}
        >
          <div className="mb-4 flex items-start justify-between gap-3">
            <span className={`grid size-11 place-items-center rounded-xl [&>svg]:size-[22px] ${opt.enabled ? opt.iconTone : 'bg-base-200 text-base-content/40'}`} aria-hidden>
              {opt.icon}
            </span>
            {opt.enabled ? (
              <StatusBadge size="sm" tone={opt.tagStatus} icon={opt.tagStatus === 'warning' ? ClockIcon : CheckCircleIcon}>{opt.tag}</StatusBadge>
            ) : (
              <StatusBadge size="sm" tone="danger" icon={NoSymbolIcon}>Erişim Yok</StatusBadge>
            )}
          </div>
          <h2 className="text-lg font-bold text-base-content">{opt.title}</h2>
          <p className="mt-1.5 flex-1 text-[13.5px] leading-relaxed text-base-content/70">
            {opt.enabled ? opt.desc : opt.deniedDesc}
          </p>
          <button
            type="button"
            disabled={!opt.enabled}
            onClick={() => setActiveTab(opt.key)}
            aria-keyshortcuts={String(i + 1)}
            className={`mt-5 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg text-[13px] font-semibold transition-colors disabled:cursor-not-allowed ${
              opt.enabled
                ? 'bg-primary/10 text-primary hover:bg-primary hover:text-primary-content group-hover:bg-primary group-hover:text-primary-content'
                : 'bg-base-200 text-base-content/50'
            }`}
          >
            {opt.cta} <ArrowRightIcon className="size-4" aria-hidden />
          </button>
          <p className="mt-2.5 font-mono text-[11px] text-base-content/50">
            Kısayol: <kbd className="rounded border border-base-300 bg-base-200 px-1">{i + 1}</kbd>
          </p>
        </div>
      ))}
    </div>
  );

  const step = activeTab === 'selection' ? 1 : 2;
  const activeTitle = options.find((o) => o.key === activeTab)?.title;

  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          {activeTab !== 'selection' && (
            <button
              type="button"
              onClick={() => setActiveTab('selection')}
              className="mb-2 inline-flex items-center gap-1.5 rounded-md text-xs font-semibold text-base-content/60 transition-colors hover:text-primary"
            >
              <ArrowLeftIcon className="size-3.5" aria-hidden /> Tür seçimine dön
            </button>
          )}
          <h1 className="text-[26px] font-bold leading-tight text-base-content">
            {activeTab === 'selection' ? 'Yeni Talep Oluşturma Portalı' : activeTitle}
          </h1>
          <p className="mt-1 text-sm text-base-content/60">
            {activeTab === 'selection'
              ? 'Oluşturmak istediğiniz talep kategorisini seçin; form rehberiyle adım adım ilerleyin.'
              : 'Zorunlu alanlar yıldız (*) ile işaretlenmiştir.'}
          </p>
        </div>

        <ol aria-label="Adımlar" className="flex items-center gap-2 rounded-full border border-base-300 bg-base-100 py-1.5 pl-1.5 pr-4 text-xs font-semibold">
          <li
            aria-current={step === 1 ? 'step' : undefined}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
              step === 1 ? 'border border-status-info-border bg-status-info-bg text-status-info-fg' : 'text-status-success-fg'
            }`}
          >
            <CheckCircleIcon className="size-3.5" aria-hidden /> 1. Tür Seçimi
          </li>
          <li aria-hidden className="text-base-content/50">→</li>
          <li
            aria-current={step === 2 ? 'step' : undefined}
            className={step === 2 ? 'rounded-full border border-status-info-border bg-status-info-bg px-2.5 py-1 text-status-info-fg' : 'text-base-content/70'}
          >
            2. Talep Formu & Onay
          </li>
        </ol>
      </div>

      {loading ? (
        <div className="flex justify-center py-20" role="status" aria-label="Yükleniyor">
          <span className="loading loading-spinner loading-lg text-primary" />
        </div>
      ) : (
        <>
          {activeTab === 'selection' && <SelectionScreen />}
          {activeTab === 'vehicle' && <AracTalepForm onCancel={() => setActiveTab('selection')} />}
          {activeTab === 'technical' && <TeknikTalepForm onCancel={() => setActiveTab('selection')} />}
          {activeTab === 'material' && canCreateMaterial && (
            <div>
              <MalzemeTalepForm
                isModal={false}
                onCancel={() => setActiveTab('selection')}
                currentUser={currentUser}
                onSuccess={() => {
                  router.push('/dashboard/malzemetalepleri');
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
