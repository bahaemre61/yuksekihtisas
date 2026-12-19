'use client';

import React, { useEffect, useState } from 'react';
import axios from 'axios';
import Link from 'next/link';
import {
  ArrowRightIcon,
  ArrowTopRightOnSquareIcon,
  ExclamationTriangleIcon,
  PlusIcon,
} from '@heroicons/react/24/outline';
import { StatusBadge as UiStatusBadge, requestStatusKey } from '@/src/components/ui';

enum RequestStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled'
}

interface IVehicleRequest {
  _id: string;
  purpose: string;
  status: RequestStatus;
  startTime: string;
  assignedDriver?: { name?: string } | null;
}

interface ITechnicalRequest {
  _id: string;
  title: string;
  status: RequestStatus;
  category?: 'technical' | 'it';
  createdAt: string;
}

interface IMaterialRequest {
  _id: string;
  materialName: string;
  materialType: string;
  quantity: number;
  unit: string;
  givenQuantity?: number;
  remainingQuantity?: number;
  status: 'pending_supervisor' | 'pending_mali_isler' | 'approved' | 'rejected';
  createdAt: string;
}

interface IAnnouncement {
  _id: string;
  title: string;
  priority: 'normal' | 'urgent';
  link?: string;
  href?: string;
  createdAt: string;
}

interface IMenu {
  date: string;
  items: string[];
  calories?: number;
}

const StatusBadge = ({ status }: { status: RequestStatus }) => (
  <UiStatusBadge size="sm" status={requestStatusKey(status)}>{requestStatusKey(status) ? undefined : status}</UiStatusBadge>
);

const MATERIAL_LABELS: Record<string, string> = {
  pending_supervisor: '1. Aşama',
  pending_mali_isler: '2. Aşama',
  approved: 'Onaylandı',
  rejected: 'Reddedildi',
};

const MaterialStatusBadge = ({ status }: { status: string }) => (
  <UiStatusBadge size="sm" status={requestStatusKey(status)}>{MATERIAL_LABELS[status] ?? status}</UiStatusBadge>
);

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** "Bugün 10:15" / "17 Aralık · 14:30" biçimi */
function formatWhen(value: string, withTime = true) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const time = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  if (sameDay(d, new Date())) return withTime ? `Bugün ${time}` : 'Bugün';
  const day = d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
  return withTime ? `${day} · ${time}` : day;
}

const meta = (...parts: (string | undefined | null | false)[]) => parts.filter(Boolean).join(' · ');

function SectionCard({ title, href, children }: { title: string; href?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-bold text-base-content">{title}</h2>
        {href && (
          <Link
            href={href}
            className="inline-flex items-center gap-1 rounded-md text-xs font-semibold text-primary hover:underline"
          >
            Tümü <ArrowRightIcon className="size-3.5" aria-hidden />
            <span className="sr-only">{title}</span>
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

function RequestRow({ title, sub, badge, extra }: { title: React.ReactNode; sub: string; badge: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-base-300 bg-base-200/60 px-4 py-3 transition-colors hover:bg-base-200">
      <div className="min-w-0">
        <p className="truncate text-[13.5px] font-semibold text-base-content">{title}</p>
        {sub && <p className="mt-0.5 truncate text-xs font-medium text-base-content/60">{sub}</p>}
        {extra}
      </div>
      <div className="shrink-0">{badge}</div>
    </li>
  );
}

function EmptyRow({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-base-300 bg-base-200/50 py-6 text-center text-sm text-base-content/60">
      {children}
    </p>
  );
}

export default function DashboardHome() {
  const [recentRequests, setRecentRequests] = useState<IVehicleRequest[]>([]);
  const [recentTechnicalRequests, setRecentTechnicalRequests] = useState<ITechnicalRequest[]>([]);
  const [recentMaterialRequests, setRecentMaterialRequests] = useState<IMaterialRequest[]>([]);

  const [announcements, setAnnouncements] = useState<IAnnouncement[]>([]);
  const [todayMenu, setTodayMenu] = useState<IMenu | null>(null);
  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState('');

  useEffect(() => {
    const fetchDashboardData = async () => {
      setLoading(true);
      try {
        const userRes = await axios.get('/api/me');
        setUserName(userRes.data.name);

        const reqReq = await axios.get('/api/requests/my');
        const activeRequests = reqReq.data.filter((req: IVehicleRequest) => req.status !== RequestStatus.CANCELLED);
        setRecentRequests(activeRequests.slice(0, 5));

        // Teknik Talepler
        const techRes = await axios.get('/api/technicalrequests/my');
        if (techRes.data.success) {
          const activeTechRequests = techRes.data.data.filter((req: ITechnicalRequest) => req.status !== RequestStatus.CANCELLED);
          setRecentTechnicalRequests(activeTechRequests.slice(0, 5));
        }

        // Malzeme Talepleri (Yeni Eklendi)
        try {
          const matRes = await axios.get('/api/material-requests', { params: { limit: 5 } });
          setRecentMaterialRequests(matRes.data.slice(0, 5));
        } catch (matErr) {
          console.error('Malzeme talepleri çekilemedi:', matErr);
        }

        // Duyurular
        const annRes = await axios.get('/api/announcements');
        setAnnouncements(annRes.data.slice(0, 3));

        // Yemek Menüsü
        const today = new Date();
        const menuRes = await axios.get('/api/menu', {
          params: { month: today.getMonth(), year: today.getFullYear() }
        });

        const foundMenu = menuRes.data.find((m: IMenu) => {
          const mDate = new Date(m.date);
          return mDate.getDate() === today.getDate() && mDate.getMonth() === today.getMonth();
        });

        setTodayMenu(foundMenu || null);
      } catch (err) {
        console.error('Dashboard verileri yüklenmedi', err);
      } finally {
        setLoading(false);
      }
    };
    fetchDashboardData();
  }, []);

  if (loading) {
    return (
      <div className="flex h-[60vh] items-center justify-center" role="status" aria-label="Yükleniyor">
        <span className="loading loading-spinner loading-lg text-primary" />
      </div>
    );
  }

  const todayLabel = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' });

  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      {/* Başlık */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold leading-tight text-base-content">Merhaba{userName ? `, ${userName}` : ''}</h1>
          <p className="mt-1 text-sm text-base-content/60">{todayLabel} · Güncel durum ve talepleriniz burada.</p>
        </div>
        <Link
          href="/dashboard/talep-olustur"
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-content shadow-sm transition-colors hover:bg-primary/90"
        >
          <PlusIcon className="size-4" aria-hidden /> Yeni Talep Oluştur
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* SOL SÜTUN */}
        <div className="space-y-6 lg:col-span-2">
          <SectionCard title="Son Araç Taleplerim" href="/dashboard/taleplerim">
            {recentRequests.length === 0 ? (
              <EmptyRow>Aktif araç talebiniz bulunmuyor.</EmptyRow>
            ) : (
              <ul className="space-y-2.5">
                {recentRequests.map((req) => (
                  <RequestRow
                    key={req._id}
                    title={req.purpose}
                    sub={meta(formatWhen(req.startTime), req.assignedDriver?.name ?? (req.status === RequestStatus.PENDING && 'Bekleniyor'))}
                    badge={<StatusBadge status={req.status} />}
                  />
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Son Teknik Taleplerim" href="/dashboard/tekniktaleplerim">
            {recentTechnicalRequests.length === 0 ? (
              <EmptyRow>Aktif teknik destek talebiniz bulunmuyor.</EmptyRow>
            ) : (
              <ul className="space-y-2.5">
                {recentTechnicalRequests.map((req) => (
                  <RequestRow
                    key={req._id}
                    title={req.title}
                    sub={meta(req.category === 'it' ? 'Bilgi İşlem' : req.category ? 'Teknik Yapı' : null, formatWhen(req.createdAt))}
                    badge={<StatusBadge status={req.status} />}
                  />
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Son Malzeme Taleplerim" href="/dashboard/malzemetalepleri">
            {recentMaterialRequests.length === 0 ? (
              <EmptyRow>Aktif malzeme talebiniz bulunmuyor.</EmptyRow>
            ) : (
              <ul className="space-y-2.5">
                {recentMaterialRequests.map((req) => {
                  const fromStock = Boolean(req.givenQuantity && req.givenQuantity > 0) || req.status === 'approved';
                  const sub = fromStock
                    ? meta(`Depodan: ${req.givenQuantity || 0}`, (req.remainingQuantity || 0) > 0 ? `Satın Alma: ${req.remainingQuantity}` : 'Tamamı depodan')
                    : meta(req.materialType, formatWhen(req.createdAt, false));
                  return (
                    <RequestRow
                      key={req._id}
                      title={`${req.materialName} (${req.quantity} ${req.unit})`}
                      sub={sub}
                      badge={<MaterialStatusBadge status={req.status} />}
                    />
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </div>

        {/* SAĞ SÜTUN */}
        <div className="space-y-6">
          <SectionCard title={`Günün Menüsü${todayMenu?.calories ? ` · ~${todayMenu.calories} kcal` : ''}`} href="/dashboard/yemek">
            {todayMenu ? (
              <ul className="space-y-2 rounded-xl border border-status-success-border bg-status-success-bg px-4 py-3.5">
                {todayMenu.items.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-[13px] font-medium text-base-content">
                    <span aria-hidden className="text-base-content/70">•</span> {item}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyRow>Bugün için menü girişi yapılmamış.</EmptyRow>
            )}
          </SectionCard>

          <SectionCard title="Duyurular" href="/dashboard/duyurular">
            {announcements.length === 0 ? (
              <EmptyRow>Yeni duyuru yok.</EmptyRow>
            ) : (
              <ul className="space-y-2.5">
                {announcements.map((ann) => {
                  const targetUrl = ann.link || ann.href;
                  const formattedUrl = targetUrl
                    ? (/^https?:\/\//i.test(targetUrl.trim()) ? targetUrl.trim() : `https://${targetUrl.trim()}`)
                    : '';
                  const urgent = ann.priority === 'urgent';
                  const titleEl = targetUrl ? (
                    <a
                      href={formattedUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex items-start gap-1 hover:underline"
                      title="Bağlantıyı aç"
                    >
                      <span>{ann.title}</span>
                      <ArrowTopRightOnSquareIcon className="mt-0.5 size-3.5 shrink-0 opacity-70 group-hover:opacity-100" aria-hidden />
                    </a>
                  ) : (
                    ann.title
                  );
                  return (
                    <li
                      key={ann._id}
                      className={
                        urgent
                          ? 'rounded-xl border border-status-danger-border bg-status-danger-bg px-4 py-3 text-status-danger-fg'
                          : 'rounded-xl border border-base-300 bg-base-200/60 px-4 py-3'
                      }
                    >
                      {urgent && (
                        <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold">
                          <ExclamationTriangleIcon className="size-3.5" aria-hidden /> Acil Duyuru
                        </p>
                      )}
                      <div className="text-[13.5px] font-semibold text-base-content">{titleEl}</div>
                      <p className="mt-0.5 text-xs text-base-content/60">
                        {new Date(ann.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' })}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
