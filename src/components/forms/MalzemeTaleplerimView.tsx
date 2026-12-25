'use client';

/**
 * Malzeme Taleplerim: talep oluşturan kullanıcının görünümü (Figma · v2 S03).
 * Onay yetkisi olan roller (amir, mali işler, admin) MalzemeTalepPool'u görmeye devam eder.
 * API (/api/material-requests) bu kullanıcılara yalnızca kendi taleplerini döndürür.
 */

import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Dialog } from '@headlessui/react';
import {
  ArrowDownTrayIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  PlusIcon,
  PrinterIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { StatusBadge, type StatusKey } from '@/src/components/ui';
import { printElement } from '@/src/lib/printElement';
import MalzemeDuzenleDialog from './MalzemeDuzenleDialog';
import type { IUser } from './MalzemeTalepForm';
import type { IMaterialRequestData, IBatchGroup } from './MalzemeTalepPool';

type Status = IMaterialRequestData['status'];

const ITEM_BADGE: Record<Status, { status: StatusKey; label: string }> = {
  pending_supervisor: { status: 'beklemede', label: '1. Aşama Bekliyor' },
  pending_mali_isler: { status: 'asama2', label: '2. Aşama' },
  partially_delivered: { status: 'islemde', label: 'Kısmi Teslim' },
  approved: { status: 'tamamlandi', label: 'Teslim Edildi' },
  rejected: { status: 'iptal', label: 'Reddedildi' },
};

const BATCH_BADGE: Record<Status, { status: StatusKey; label: string }> = {
  pending_supervisor: { status: 'beklemede', label: '1. Aşama Bekliyor' },
  pending_mali_isler: { status: 'asama2', label: '2. Aşama · Satın Alma Birimi' },
  partially_delivered: { status: 'islemde', label: 'Kısmi Teslim · 2. Aşama' },
  approved: { status: 'tamamlandi', label: 'Onaylandı' },
  rejected: { status: 'iptal', label: 'Reddedildi' },
};

type FilterKey = 'all' | Status;
const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'Tümü' },
  { key: 'pending_supervisor', label: '1. Aşama Amir' },
  { key: 'pending_mali_isler', label: '2. Aşama Satın Alma Birimi' },
  { key: 'partially_delivered', label: 'Kısmi Teslim' },
  { key: 'approved', label: 'Onaylandı' },
  { key: 'rejected', label: 'Reddedildi' },
];

const shortDate = (v?: string) =>
  v ? new Date(v).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) : '';
const longDate = (v?: string) =>
  v ? new Date(v).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

/** Pool ile aynı kural: grubun genel durumu */
function batchStatus(items: IMaterialRequestData[]): Status {
  const active = items.map((i) => i.status).filter((s) => s !== 'rejected');
  if (active.length === 0) return 'rejected';
  if (active.includes('pending_supervisor')) return 'pending_supervisor';
  if (active.includes('pending_mali_isler')) return 'pending_mali_isler';
  if (active.includes('partially_delivered')) return 'partially_delivered';
  return 'approved';
}

function Stage({ tone, children }: { tone: 'success' | 'info' | 'warning' | 'danger' | 'muted'; children: React.ReactNode }) {
  if (tone === 'muted') {
    return (
      <span className="inline-flex h-[22px] items-center rounded-full border border-base-300 bg-base-100 px-2 text-ds-badge font-semibold text-base-content/60">
        {children}
      </span>
    );
  }
  const status: StatusKey = tone === 'success' ? 'tamamlandi' : tone === 'info' ? 'asama2' : tone === 'warning' ? 'beklemede' : 'iptal';
  return (
    <StatusBadge size="sm" status={status}>
      {children}
    </StatusBadge>
  );
}

function StageTracker({ batch }: { batch: IBatchGroup }) {
  const first = batch.items[0];
  const supAt = batch.items.find((i) => i.supervisorReviewedAt)?.supervisorReviewedAt;
  const maliAt = batch.items.find((i) => i.maliIslerReviewedAt)?.maliIslerReviewedAt;
  const s = batch.status;

  let stage1: React.ReactNode;
  let stage2: React.ReactNode;

  if (s === 'pending_supervisor') {
    stage1 = <Stage tone="warning">1. Aşama: Amir Onayı Bekleniyor</Stage>;
    stage2 = <Stage tone="muted">2. Aşama: Satın Alma Birimi</Stage>;
  } else if (s === 'rejected') {
    const atMali = batch.items.some((i) => i.maliIslerReviewedAt);
    stage1 = atMali ? (
      <Stage tone="success">1. Aşama: Amir Onayladı{supAt ? ` (${shortDate(supAt)})` : ''}</Stage>
    ) : (
      <Stage tone="danger">1. Aşama: Amir Reddetti{supAt ? ` (${shortDate(supAt)})` : ''}</Stage>
    );
    stage2 = atMali ? (
      <Stage tone="danger">2. Aşama: Satın Alma Birimi Reddetti{maliAt ? ` (${shortDate(maliAt)})` : ''}</Stage>
    ) : (
      <Stage tone="muted">2. Aşama: Satın Alma Birimi</Stage>
    );
  } else if (s === 'approved') {
    stage1 = <Stage tone="success">1. Aşama: Amir Onayladı{supAt ? ` (${shortDate(supAt)})` : ''}</Stage>;
    stage2 = <Stage tone="success">2. Aşama: Satın Alma Birimi Tamamladı{maliAt ? ` (${shortDate(maliAt)})` : ''}</Stage>;
  } else {
    stage1 = <Stage tone="success">1. Aşama: Amir Onayladı{supAt ? ` (${shortDate(supAt)})` : ''}</Stage>;
    stage2 = <Stage tone="info">2. Aşama: Satın Alma Birimi İşlemde</Stage>;
  }

  const note = batch.items.find((i) => i.status === 'rejected' && (i.maliIslerNote || i.supervisorNote));
  return (
    <div className="rounded-xl border border-base-300 bg-base-200/50 px-3.5 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {stage1}
        <ArrowRightIcon className="size-3.5 text-base-content/50" aria-hidden />
        {stage2}
      </div>
      {note && (
        <p className="mt-2 text-xs font-semibold text-status-danger-fg">
          Red gerekçesi: {note.maliIslerNote || note.supervisorNote}
        </p>
      )}
      {first?.description && <p className="mt-2 text-xs text-base-content/65">Gerekçe: {first.description}</p>}
    </div>
  );
}

function ItemRow({ item, onEdit }: { item: IMaterialRequestData; onEdit?: () => void }) {
  const given = item.givenQuantity || 0;
  const remaining = item.remainingQuantity ?? Math.max(0, item.quantity - given);
  const badge = ITEM_BADGE[item.status];
  const parts = [item.materialType];
  if (given > 0) {
    parts.push(`Depodan Verilen: ${given} ${item.unit}`);
    parts.push(remaining > 0 ? `Satın Alma Kalan: ${remaining} ${item.unit}` : 'Tamamı Depodan Karşılandı');
  }
  const note = item.status === 'rejected' ? item.maliIslerNote || item.supervisorNote : undefined;

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-base-300 bg-base-200/50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-[14px] font-semibold text-base-content">
          {item.materialName} <span className="font-normal text-base-content/70">— Talep: {item.quantity} {item.unit}</span>
        </p>
        <p className="mt-0.5 text-xs font-semibold text-primary">{parts.join(' · ')}</p>
        {note && <p className="mt-0.5 text-xs font-semibold text-status-danger-fg">Red gerekçesi: {note}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <StatusBadge size="sm" status={badge.status}>
          {badge.label}
        </StatusBadge>
        {onEdit && (
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex h-8 items-center rounded-lg border border-base-300 bg-base-100 px-3 text-[12.5px] font-semibold text-base-content transition-colors hover:bg-base-200"
          >
            Düzenle
          </button>
        )}
      </div>
    </li>
  );
}

const PRINT_STATUS: Record<Status, string> = {
  pending_supervisor: '1. Aşama Bekliyor',
  pending_mali_isler: 'Satın Alma Bekliyor',
  partially_delivered: 'Kısmen Verildi',
  approved: 'Tamamlandı (Onaylandı)',
  rejected: 'Reddedildi',
};

/** Tek bir talebin resmi çıktısı (yazdır / PDF olarak kaydet). Yalnızca açık belge basılır (globals.css @media print). */
function BatchPrintDialog({ batch, onClose }: { batch: IBatchGroup; onClose: () => void }) {
  const supervisor = batch.items.find((i) => i.supervisorReviewer)?.supervisorReviewer;
  const maliIsler = batch.items.find((i) => i.maliIslerReviewer)?.maliIslerReviewer;
  const desc = batch.items.find((i) => i.description)?.description;
  const spec = batch.items.find((i) => i.specification)?.specification;
  const specFile = batch.items.find((i) => i.specificationFileUrl?.trim());
  const pending = 'Onay Bekliyor / İşlem Yapılmadı';

  return (
    <Dialog open onClose={onClose} className="relative z-50">
      <div className="fixed inset-0 bg-base-content/50 backdrop-blur-sm print:hidden" aria-hidden />
      <div className="fixed inset-0 z-10 flex items-start justify-center overflow-y-auto p-4 print:static print:block print:overflow-visible print:p-0">
        <Dialog.Panel className="w-full max-w-4xl space-y-5 rounded-2xl border border-gray-200 bg-white p-6 text-gray-900 shadow-2xl print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
          <div className="flex items-center justify-between border-b pb-3 print:hidden">
            <Dialog.Title className="flex items-center gap-2 text-base font-bold">
              <PrinterIcon className="size-5 text-primary" aria-hidden /> Talep Çıktısı
            </Dialog.Title>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => printElement(document.querySelector<HTMLElement>('.printable-document'), 'Malzeme Talep Formu')}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-sm font-semibold text-primary-content hover:bg-primary/90"
              >
                <PrinterIcon className="size-4" aria-hidden /> Yazdır / PDF Olarak Kaydet
              </button>
              <button type="button" onClick={onClose} aria-label="Kapat" className="inline-flex size-9 items-center justify-center rounded-lg hover:bg-gray-100">
                <XMarkIcon className="size-5 text-gray-500" aria-hidden />
              </button>
            </div>
          </div>

          <div className="printable-document space-y-5 font-sans">
            <div className="space-y-1 border-b-2 border-gray-800 pb-3 text-center">
              <h2 className="text-lg font-black uppercase tracking-wide text-blue-950">Yüksek İhtisas Üniversitesi</h2>
              <h3 className="text-sm font-bold uppercase text-gray-700">Malzeme Talep İcmal ve Onay Formu</h3>
              <div className="flex justify-between px-2 pt-2 text-[11px] text-gray-500">
                <span>Form Tarihi: {new Date().toLocaleDateString('tr-TR')}</span>
                <span>Talep Kodu: {batch.batchId.startsWith('SINGLE-') ? 'Tekli Talep' : batch.batchId}</span>
              </div>
            </div>

            <table className="w-full border-collapse border border-gray-300 text-left text-xs">
              <thead>
                <tr className="bg-gray-100">
                  <th className="w-8 border border-gray-300 p-2 text-center font-bold">#</th>
                  <th className="border border-gray-300 p-2 font-bold">Cinsi</th>
                  <th className="border border-gray-300 p-2 font-bold">Malzeme Adı / Tanımı</th>
                  <th className="border border-gray-300 p-2 text-center font-bold">Talep Edilen</th>
                  <th className="border border-gray-300 p-2 text-center font-bold">Depodan Verilen</th>
                  <th className="border border-gray-300 p-2 text-center font-bold">Kalan (Satın Alınacak)</th>
                  <th className="border border-gray-300 p-2 text-center font-bold">Durum</th>
                </tr>
              </thead>
              <tbody>
                {batch.items.map((item, idx) => {
                  const given = item.givenQuantity || 0;
                  const remaining = item.remainingQuantity ?? Math.max(0, item.quantity - given);
                  return (
                    <tr key={item._id}>
                      <td className="border border-gray-300 p-2 text-center font-bold">{idx + 1}</td>
                      <td className="border border-gray-300 p-2">{item.materialType}</td>
                      <td className="border border-gray-300 p-2 font-bold">{item.materialName}</td>
                      <td className="border border-gray-300 p-2 text-center font-bold">{item.quantity} {item.unit}</td>
                      <td className="border border-gray-300 p-2 text-center">{given} {item.unit}</td>
                      <td className="border border-gray-300 p-2 text-center">{remaining} {item.unit}</td>
                      <td className="border border-gray-300 p-2 text-center font-semibold">{PRINT_STATUS[item.status]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {(desc || spec || specFile) && (
              <div className="grid grid-cols-2 gap-3 text-xs">
                {desc && (
                  <div className="space-y-1 rounded-lg border border-gray-300 bg-gray-50 p-3">
                    <div className="font-extrabold">Talep Gerekçesi / Açıklama</div>
                    <div className="whitespace-pre-line leading-relaxed text-gray-700">{desc}</div>
                  </div>
                )}
                {(spec || specFile) && (
                  <div className="space-y-1 rounded-lg border border-gray-300 bg-gray-50 p-3">
                    <div className="font-extrabold">Teknik Şartname / Özel Detaylar</div>
                    {spec && <div className="whitespace-pre-line leading-relaxed text-gray-700">{spec}</div>}
                    {specFile && <div className="font-semibold text-blue-700">Ekli dosya: {specFile.specificationFileName || 'Şartname Dosyası'}</div>}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 pt-4 text-center text-xs">
              <div className="space-y-1 rounded-xl border border-gray-300 bg-gray-50 p-3">
                <div className="text-[11px] font-black uppercase tracking-wider">Talep Eden</div>
                <div className="text-sm font-extrabold text-blue-900">{batch.requester?.name || 'Kullanıcı'}</div>
              </div>
              <div className="space-y-1 rounded-xl border border-gray-300 bg-gray-50 p-3">
                <div className="text-[11px] font-black uppercase tracking-wider">Genel Sekreterlik / Birim Amiri</div>
                <div className="text-sm font-extrabold text-blue-900">{supervisor?.name || pending}</div>
              </div>
              <div className="space-y-1 rounded-xl border border-gray-300 bg-gray-50 p-3">
                <div className="text-[11px] font-black uppercase tracking-wider">Satın Alma Birimi</div>
                <div className="text-sm font-extrabold text-blue-900">{maliIsler?.name || pending}</div>
              </div>
            </div>
          </div>
        </Dialog.Panel>
      </div>
    </Dialog>
  );
}

function BatchCard({
  batch,
  open,
  onToggle,
  onPrint,
  onEdit,
  showRequester,
}: {
  batch: IBatchGroup;
  open: boolean;
  onToggle: () => void;
  onPrint: () => void;
  /** Yalnızca kendi taleplerinde verilir */
  onEdit?: (item: IMaterialRequestData) => void;
  showRequester: boolean;
}) {
  const badge = BATCH_BADGE[batch.status];
  const title = batch.batchId.startsWith('SINGLE-') ? 'Tekli Talep' : `Grup #${batch.batchId}`;
  const specFile = batch.items.find((i) => i.specificationFileUrl?.trim());
  const hasSpec = Boolean(specFile || batch.items.some((i) => i.specification?.trim()));
  const first = batch.items[0];
  const summary = [
    first ? `${first.materialName} (${first.quantity} ${first.unit})` : '',
    batch.items.length > 1 ? `+${batch.items.length - 1} kalem` : '',
    hasSpec ? 'Şartname Eklendi' : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const panelId = `batch-${batch.batchId}`;

  return (
    <section className="rounded-2xl border border-base-300 bg-base-100 shadow-sm">
      <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-base-content">
            {title}
            {showRequester && batch.requester?.name && (
              <span className="ml-2 rounded-full bg-base-200 px-2 py-0.5 text-[12px] font-semibold text-base-content/80">
                {batch.requester.name}
              </span>
            )}
            {open ? (
              <span className="ml-2 text-[13px] font-normal text-base-content/60">
                {batch.location} · {longDate(batch.createdAt)}
              </span>
            ) : (
              <span className="ml-1 text-[13px] font-normal text-base-content/70">· {summary}</span>
            )}
          </h2>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <StatusBadge size="sm" status={badge.status}>
            {badge.label}
          </StatusBadge>
          <button
            type="button"
            onClick={onPrint}
            title="Bu talebin çıktısını al / PDF olarak kaydet"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-base-300 bg-base-100 px-3 text-[12.5px] font-semibold text-base-content transition-colors hover:bg-base-200"
          >
            <PrinterIcon className="size-3.5" aria-hidden />
            Çıktı Al
          </button>
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            aria-controls={panelId}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-base-300 bg-base-100 px-3 text-[12.5px] font-semibold text-base-content transition-colors hover:bg-base-200"
          >
            {open ? 'Gizle' : 'Detay'}
            <ChevronDownIcon className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
          </button>
        </div>
      </div>

      {open && (
        <div id={panelId} className="space-y-3 px-5 pb-5">
          <StageTracker batch={batch} />
          <ul className="space-y-2.5">
            {batch.items.map((item) => (
              <ItemRow
                key={item._id}
                item={item}
                onEdit={onEdit && item.status === 'pending_supervisor' ? () => onEdit(item) : undefined}
              />
            ))}
          </ul>
          {specFile?.specificationFileUrl && (
            <a
              href={specFile.specificationFileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              <ArrowDownTrayIcon className="size-3.5" aria-hidden />
              {specFile.specificationFileName || 'Teknik Şartname Dosyası'} (İndir)
            </a>
          )}
        </div>
      )}
    </section>
  );
}

export default function MalzemeTaleplerimView({
  currentUser,
  onOpenNewFormModal,
}: {
  currentUser: IUser | null;
  onOpenNewFormModal?: () => void;
}) {
  const [requests, setRequests] = useState<IMaterialRequestData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [openIds, setOpenIds] = useState<Set<string> | null>(null);
  const [printBatch, setPrintBatch] = useState<IBatchGroup | null>(null);
  const [editItem, setEditItem] = useState<IMaterialRequestData | null>(null);

  const load = async () => {
    try {
      const res = await axios.get('/api/material-requests');
      setRequests(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Malzeme talepleri yüklenemedi:', err);
      setError('Malzeme talepleri yüklenirken bir hata oluştu.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const batches: IBatchGroup[] = useMemo(() => {
    const map: Record<string, IBatchGroup> = {};
    for (const req of requests) {
      const id = req.batchId || `SINGLE-${req._id}`;
      if (!map[id]) {
        map[id] = {
          batchId: id,
          requester: req.requester,
          location: req.location || 'Balgat Yerleşkesi',
          createdAt: req.createdAt,
          items: [],
          status: req.status,
        };
      }
      map[id].items.push(req);
    }
    return Object.values(map)
      .map((b) => ({ ...b, status: batchStatus(b.items) }))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [requests]);

  const counts = useMemo(() => {
    const c: Record<FilterKey, number> = {
      all: batches.length,
      pending_supervisor: 0,
      pending_mali_isler: 0,
      partially_delivered: 0,
      approved: 0,
      rejected: 0,
    };
    for (const b of batches) c[b.status]++;
    return c;
  }, [batches]);

  const visible = filter === 'all' ? batches : batches.filter((b) => b.status === filter);
  // Varsayılan: listedeki ilk grup açık
  const isOpen = (id: string) => (openIds ? openIds.has(id) : visible[0]?.batchId === id);
  const toggle = (id: string) =>
    setOpenIds((prev) => {
      const next = new Set(prev ?? (visible[0] ? [visible[0].batchId] : []));
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold leading-tight text-base-content">Malzeme Taleplerim</h1>
          <p className="mt-1 text-sm text-base-content/60">
            Oluşturduğunuz (ve size bağlı personelin) malzeme gruplarını, depodan karşılanan miktarları ve 2 aşamalı onay sürecini izleyin; şartname dosyasını indirip çıktı alabilirsiniz.
          </p>
        </div>
        {onOpenNewFormModal && currentUser?.canCreateMaterialRequest && (
          <button
            type="button"
            onClick={onOpenNewFormModal}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-content shadow-sm transition-colors hover:bg-primary/90"
          >
            <PlusIcon className="size-4" aria-hidden /> Yeni Malzeme Talebi
          </button>
        )}
      </div>

      <div role="tablist" aria-label="Durum filtresi" className="flex flex-wrap gap-2 rounded-2xl border border-base-300 bg-base-100 p-3 shadow-sm">
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setFilter(f.key);
                setOpenIds(null);
              }}
              className={`inline-flex h-9 items-center rounded-lg px-3.5 text-[13px] font-semibold transition-colors ${
                active ? 'bg-primary text-primary-content shadow-sm' : 'bg-base-200 text-base-content/80 hover:bg-base-300/70'
              }`}
            >
              {f.label} ({counts[f.key]})
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center" role="status" aria-label="Yükleniyor">
          <span className="loading loading-spinner loading-lg text-primary" />
        </div>
      ) : error ? (
        <div className="rounded-xl border border-status-danger-border bg-status-danger-bg p-4 text-sm font-medium text-status-danger-fg" role="alert">
          {error}
        </div>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-base-300 bg-base-100 py-12 text-center text-sm text-base-content/60">
          {filter === 'all' ? 'Henüz oluşturduğunuz bir malzeme talebi bulunmuyor.' : 'Bu filtrede gösterilecek malzeme talebiniz bulunmuyor.'}
        </p>
      ) : (
        <div className="space-y-4">
          {visible.map((b) => {
            const own = Boolean(currentUser?._id && b.requester?._id && String(b.requester._id) === String(currentUser._id));
            return (
            <BatchCard
              key={b.batchId}
              batch={b}
              open={isOpen(b.batchId)}
              onToggle={() => toggle(b.batchId)}
              onPrint={() => setPrintBatch(b)}
              onEdit={own ? setEditItem : undefined}
              showRequester={!own}
            />
            );
          })}
        </div>
      )}

      {printBatch && <BatchPrintDialog batch={printBatch} onClose={() => setPrintBatch(null)} />}
      {editItem && (
        <MalzemeDuzenleDialog
          item={editItem}
          onClose={() => setEditItem(null)}
          onSaved={() => {
            setEditItem(null);
            load();
          }}
        />
      )}
    </div>
  );
}
