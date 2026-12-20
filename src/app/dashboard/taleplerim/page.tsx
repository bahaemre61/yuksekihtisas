'use client';

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import axios from 'axios';
import { PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { StatusBadge as UiStatusBadge, requestStatusKey } from '@/src/components/ui';
import { Field, inputClass, selectClass } from '@/src/components/forms/FormUI';

enum RequestStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled'
}

// ✅ SIRALAMA ÖNCELİĞİ (Senin istediğin sıra)
const statusPriority: Record<string, number> = {
  [RequestStatus.PENDING]: 1,
  [RequestStatus.ASSIGNED]: 2,
  [RequestStatus.COMPLETED]: 3,
  [RequestStatus.CANCELLED]: 4,
};

interface IVehicleRequest {
  _id: string;
  purpose: string;
  fromLocation: string;
  toLocation: string;
  status: RequestStatus;
  startTime: string;
  endTime: string;
  createdAt: string;
  willCarryItems: boolean;
  priority?: string;
  assignedDriver?: { name: string; };
  cancelReason?: string;
  cancelledAt?: string;
}

const StatusBadge = ({ status }: { status: RequestStatus }) => (
  <UiStatusBadge size="sm" status={requestStatusKey(status)}>{requestStatusKey(status) ? undefined : status}</UiStatusBadge>
);

const formatTRDate = (dateString: string) => {
  return new Date(dateString).toLocaleString('tr-TR', { day: '2-digit', month: 'long', hour: '2-digit', minute: '2-digit' });
};

const timeTR = (d: Date) => d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

/** "17 Aralık 2026 · 14:30 – 16:30" (aynı gün) / iki ayrı tarih */
const formatRange = (startStr: string, endStr: string) => {
  const start = new Date(startStr);
  const end = new Date(endStr);
  if (Number.isNaN(start.getTime())) return '';
  const day = (d: Date) => d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  if (Number.isNaN(end.getTime()) || end.getTime() - start.getTime() <= 60 * 1000) return `${day(start)} · ${timeTR(start)}`;
  if (start.toDateString() === end.toDateString()) return `${day(start)} · ${timeTR(start)} – ${timeTR(end)}`;
  return `${day(start)} ${timeTR(start)} – ${day(end)} ${timeTR(end)}`;
};

type FilterKey = 'all' | RequestStatus;
const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'Tümü' },
  { key: RequestStatus.PENDING, label: 'Beklemede' },
  { key: RequestStatus.ASSIGNED, label: 'Atandı' },
  { key: RequestStatus.COMPLETED, label: 'Tamamlandı' },
  { key: RequestStatus.CANCELLED, label: 'İptal Edildi' },
];

export default function MyRequestsPage() {
  const [requests, setRequests] = useState<IVehicleRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterKey>('all');

  const [editingRequest, setEditingRequest] = useState<IVehicleRequest | null>(null);
  const [editFormData, setEditFormData] = useState({
    purpose: '',
    fromLocation: '',
    customFromLocation: '',
    toLocation: '',
    customToLocation: '',
    startTime: '',
    endTime: '',
    willCarryItems: false
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [locations, setLocations] = useState<string[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(true);

  useEffect(() => {
    const fetchRequests = async () => {
      setLoading(true);
      try {
        const res = await axios.get('/api/requests/my');
        setRequests(res.data);
      } catch (err) { console.error(err); }
      setLoading(false);
    };

    const fetchLocations = async () => {
      try {
        const locRes = await axios.get('/api/locations');
        if (locRes.data && Array.isArray(locRes.data.data)) {
          setLocations(locRes.data.data);
        }
      } catch (err) {
        console.error('Lokasyonlar yüklenemedi', err);
      } finally {
        setLocationsLoading(false);
      }
    };

    fetchRequests();
    fetchLocations();
  }, []);

  // ✅ SIRALAMA VE FİLTRELEME (useMemo ile performanslı)
  // "Tümü": kullanıcının kendi iptal ettikleri gizlenir; yönetim tarafından nedenle iptal edilenler
  // gizlenmez (kullanıcı sonucu görebilmeli). Tüm iptaller "İptal Edildi" sekmesindedir.
  const inAll = (r: IVehicleRequest) => r.status !== RequestStatus.CANCELLED || !!r.cancelReason;
  const counts = useMemo(() => {
    const c: Record<FilterKey, number> = { all: 0, pending: 0, assigned: 0, completed: 0, cancelled: 0 };
    for (const r of requests) {
      if (inAll(r)) c.all++;
      if (r.status in c) c[r.status]++;
    }
    return c;
  }, [requests]);

  const filteredAndSortedRequests = useMemo(() => {
    const result = filter === 'all' ? requests.filter(inAll) : requests.filter(r => r.status === filter);

    return [...result].sort((a, b) => {
      if (statusPriority[a.status] !== statusPriority[b.status]) {
        return statusPriority[a.status] - statusPriority[b.status];
      }
      return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
    });
  }, [requests, filter]);

  const handleCancel = async (id: string) => {
    if (!confirm("Bu talebi iptal etmek istediğinize emin misiniz?")) return;
    try {
      await axios.put(`/api/requests/${id}/cancel`);
      setRequests(prev => prev.map(req => req._id === id ? { ...req, status: RequestStatus.CANCELLED } : req));
    } catch (err) { alert("Hata oluştu."); }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setEditFormData(prev => ({ ...prev, [name]: value }));
  };

  const openEditModal = (req: IVehicleRequest) => {
    setEditingRequest(req);
    // Backend'deki UTC tarihi input'a uygun (YYYY-MM-DDThh:mm) formata çeviriyoruz
    const localStart = new Date(new Date(req.startTime).getTime() - new Date(req.startTime).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    const localEnd = new Date(new Date(req.endTime).getTime() - new Date(req.endTime).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

    const isFromKnown = locations.includes(req.fromLocation);
    const isToKnown = locations.includes(req.toLocation);

    setEditFormData({
      purpose: req.purpose,
      fromLocation: isFromKnown ? req.fromLocation : 'other',
      customFromLocation: isFromKnown ? '' : req.fromLocation,
      toLocation: isToKnown ? req.toLocation : 'other',
      customToLocation: isToKnown ? '' : req.toLocation,
      startTime: localStart,
      endTime: localEnd,
      willCarryItems: req.willCarryItems
    });
  };

  const closeEditModal = () => {
    setEditingRequest(null);
    setEditError(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRequest) return;
    setEditError(null);

    // ─── Mesai Dönemi Kontrolü (ACİL hariç) ───────────────────────────────
    const isAcil = editingRequest.priority === 'high';
    if (!isAcil) {
      const start = new Date(editFormData.startTime);
      const now = new Date();
      const isSameDay = start.toDateString() === now.toDateString();

      if (isSameDay) {
        const nowMins = now.getHours() * 60 + now.getMinutes();
        const startMins = start.getHours() * 60 + start.getMinutes();

        const MORNING_START = 8 * 60 + 30;   // 08:30
        const MORNING_END = 12 * 60;         // 12:00
        const AFTER_START = 13 * 60;         // 13:00
        const AFTER_END = 17 * 60 + 30;   // 17:30

        const nowInMorning = nowMins >= MORNING_START && nowMins < MORNING_END;
        const nowInAfternoon = nowMins >= AFTER_START && nowMins < AFTER_END;
        const startInMorning = startMins >= MORNING_START && startMins < MORNING_END;
        const startInAfternoon = startMins >= AFTER_START && startMins < AFTER_END;

        if (nowInMorning && startInMorning) {
          setEditError(`Sabah mesaisi (08:30–12:00) başladıktan sonra öğleden önce için talep düzenlleyemezsiniz. Şu anki saat: ${now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}.`);
          return;
        }
        if (nowInAfternoon && startInAfternoon) {
          setEditError(`Öğleden sonra mesaisi (13:00–17:30) başladıktan sonra öğleden sonra için talep düzenlleyemezsiniz. Şu anki saat: ${now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}.`);
          return;
        }
        if (start <= now) {
          setEditError(`Geçmiş bir saat (${start.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}) için talep düzenleyemezsiniz.`);
          return;
        }
        if (start.getHours() === 12) {
          setEditError(`Öğle arası (12:00 - 13:00) için talep düzenleyemezsiniz.`);
          return;
        }
      } else if (start < now) {
        setEditError('Geçmiş bir tarih için talep düzenleyemezsiniz.');
        return;
      }
    }




    // ─────────────────────────────────────────────────────────────────────────

    setIsSubmitting(true);
    const payload = {
      ...editFormData,
      fromLocation: editFormData.fromLocation === 'other' ? editFormData.customFromLocation : editFormData.fromLocation,
      toLocation: editFormData.toLocation === 'other' ? editFormData.customToLocation : editFormData.toLocation
    };

    try {
      const res = await axios.put(`/api/requests/${editingRequest._id}`, payload);
      setRequests(prev => prev.map(r => r._id === editingRequest._id ? { ...r, ...res.data } : r));
      closeEditModal();
    } catch (err: any) {
      setEditError('Güncelleme başarısız: ' + (err.response?.data?.msg || err.message));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) return (
    <div className="flex h-64 items-center justify-center" role="status" aria-label="Yükleniyor">
      <span className="loading loading-spinner loading-lg text-primary" />
    </div>
  );

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold leading-tight text-base-content">Araç Taleplerim</h1>
          <p className="mt-1 text-sm text-base-content/60">
            Oluşturduğunuz tüm araç tahsis taleplerini durumuna göre filtreleyin, düzenleyin veya iptal edin.
          </p>
        </div>
        <Link
          href="/dashboard/talep-olustur"
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-content shadow-sm transition-colors hover:bg-primary/90"
        >
          <PlusIcon className="size-4" aria-hidden /> Yeni Araç Talebi
        </Link>
      </div>

      {/* Filtre çubuğu */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-base-300 bg-base-100 p-3 shadow-sm">
        <div role="tablist" aria-label="Durum filtresi" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.key)}
                className={`inline-flex h-9 items-center rounded-lg px-3.5 text-[13px] font-semibold transition-colors ${
                  active ? 'bg-primary text-primary-content shadow-sm' : 'bg-base-200 text-base-content/80 hover:bg-base-300/70'
                }`}
              >
                {f.label} ({counts[f.key]})
              </button>
            );
          })}
        </div>
        <p className="px-1 text-xs text-base-content/60">Sıralama: Öncelik &amp; Yaklaşan Tarih</p>
      </div>

      {/* Liste */}
      <section className="rounded-2xl border border-base-300 bg-base-100 p-4 shadow-sm sm:p-5">
        {filteredAndSortedRequests.length === 0 ? (
          <p className="rounded-xl border border-dashed border-base-300 bg-base-200/50 py-10 text-center text-sm text-base-content/60">
            Bu filtrede gösterilecek talebiniz bulunmuyor.
          </p>
        ) : (
          <ul className="space-y-3">
            {filteredAndSortedRequests.map((req) => {
              const cancelled = req.status === RequestStatus.CANCELLED;
              const adminCancelled = cancelled && !!req.cancelReason;
              const driver = req.assignedDriver?.name;
              return (
                <li
                  key={req._id}
                  className={`flex flex-col gap-3 rounded-xl border px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    adminCancelled
                      ? 'border-status-danger-border bg-status-danger-bg'
                      : cancelled
                        ? 'border-base-300 bg-base-200/60 opacity-70'
                        : 'border-base-300 bg-base-200/50 hover:bg-base-200'
                  }`}
                >
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-bold text-base-content">{req.purpose}</h2>
                    <p className="mt-1 text-[13px] text-base-content/70">
                      {req.fromLocation} → {req.toLocation}
                      <span className="mx-1.5 text-base-content/40">·</span>
                      {formatRange(req.startTime, req.endTime)}
                      {req.willCarryItems && (
                        <>
                          <span className="mx-1.5 text-base-content/40">·</span>Eşya Taşınacak
                        </>
                      )}
                    </p>
                    {adminCancelled ? (
                      <p className="mt-1 whitespace-pre-line text-xs font-semibold text-status-danger-fg">
                        Yönetim İptal Nedeni: {req.cancelReason}
                        {req.cancelledAt && <span className="font-normal opacity-80"> · {formatTRDate(req.cancelledAt)}</span>}
                      </p>
                    ) : cancelled ? (
                      <p className="mt-1 text-xs font-semibold text-base-content/60">Talep tarafınızca iptal edildi</p>
                    ) : (
                      <p className="mt-1 text-xs font-semibold text-primary">
                        {driver
                          ? `Sürücü: ${driver}${req.status === RequestStatus.COMPLETED ? ' · Tamamlandı' : ''}`
                          : 'Sürücü ataması bekleniyor'}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2 sm:justify-end">
                    <StatusBadge status={req.status} />
                    {req.status === RequestStatus.PENDING && (
                      <>
                        <button
                          type="button"
                          onClick={() => openEditModal(req)}
                          className="inline-flex h-9 items-center rounded-lg border border-base-300 bg-base-100 px-3.5 text-[13px] font-semibold text-base-content transition-colors hover:bg-base-200"
                        >
                          Düzenle
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancel(req._id)}
                          className="inline-flex h-9 items-center rounded-lg bg-secondary px-3.5 text-[13px] font-semibold text-secondary-content transition-colors hover:bg-secondary/90"
                        >
                          İptal
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Düzenleme Modalı */}
      {editingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="edit-title">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-xl">
            <div className="flex items-center justify-between border-b border-base-300 px-5 py-4">
              <h3 id="edit-title" className="text-[16px] font-bold text-base-content">Talebi Düzenle</h3>
              <button type="button" onClick={closeEditModal} aria-label="Kapat" className="rounded-lg p-1 text-base-content/50 transition-colors hover:bg-base-200 hover:text-base-content">
                <XMarkIcon className="size-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 p-5 text-left">
              {editError && (
                <div className="rounded-lg border border-status-danger-border bg-status-danger-bg px-3.5 py-2.5" role="alert">
                  <p className="text-[13px] font-medium text-status-danger-fg">{editError}</p>
                </div>
              )}
              <Field label="Kullanım Amacı" htmlFor="edit-purpose" required>
                <input
                  id="edit-purpose"
                  type="text"
                  required
                  value={editFormData.purpose}
                  onChange={e => setEditFormData({ ...editFormData, purpose: e.target.value })}
                  className={inputClass}
                />
              </Field>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Gidiş Lokasyonu" htmlFor="edit-from" required>
                  <select id="edit-from" name="fromLocation" required value={editFormData.fromLocation} onChange={handleInputChange} className={selectClass}>
                    <option value="">{locationsLoading ? 'Yükleniyor...' : 'Seçiniz'}</option>
                    {locations.map((loc, idx) => <option key={idx} value={loc}>{loc}</option>)}
                    <option value="other">+ DİĞER (Elle Gir)</option>
                  </select>
                  {editFormData.fromLocation === 'other' && (
                    <input type="text" name="customFromLocation" aria-label="Gidiş lokasyonu" required placeholder="Lütfen belirtin..." value={editFormData.customFromLocation} onChange={handleInputChange} className={`${inputClass} mt-2`} />
                  )}
                </Field>
                <Field label="Varış Lokasyonu" htmlFor="edit-to" required>
                  <select id="edit-to" name="toLocation" required value={editFormData.toLocation} onChange={handleInputChange} className={selectClass}>
                    <option value="">{locationsLoading ? 'Yükleniyor...' : 'Seçiniz'}</option>
                    {locations.map((loc, idx) => <option key={idx} value={loc}>{loc}</option>)}
                    <option value="other">+ DİĞER (Elle Gir)</option>
                  </select>
                  {editFormData.toLocation === 'other' && (
                    <input type="text" name="customToLocation" aria-label="Varış lokasyonu" required placeholder="Lütfen belirtin..." value={editFormData.customToLocation} onChange={handleInputChange} className={`${inputClass} mt-2`} />
                  )}
                </Field>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Gidiş Tarih & Saati" htmlFor="edit-start" required>
                  <input id="edit-start" type="datetime-local" required value={editFormData.startTime} onChange={e => setEditFormData({ ...editFormData, startTime: e.target.value })} className={inputClass} />
                </Field>
                <Field label="Dönüş Tarih & Saati" htmlFor="edit-end" required>
                  <input id="edit-end" type="datetime-local" required value={editFormData.endTime} onChange={e => setEditFormData({ ...editFormData, endTime: e.target.value })} className={inputClass} />
                </Field>
              </div>
              <label htmlFor="willCarryItems" className="flex w-fit cursor-pointer items-center gap-2.5 text-[13px] font-medium text-base-content">
                <input
                  type="checkbox"
                  id="willCarryItems"
                  checked={editFormData.willCarryItems}
                  onChange={e => setEditFormData({ ...editFormData, willCarryItems: e.target.checked })}
                  className="checkbox checkbox-primary checkbox-sm rounded-[5px]"
                />
                Eşya Taşınacak
              </label>

              <div className="flex justify-end gap-2.5 border-t border-base-300 pt-4">
                <button
                  type="button"
                  onClick={closeEditModal}
                  disabled={isSubmitting}
                  className="inline-flex h-10 items-center rounded-lg border border-base-300 bg-base-100 px-4 text-[13px] font-semibold text-base-content transition-colors hover:bg-base-200"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-[13px] font-semibold text-primary-content shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-60"
                >
                  {isSubmitting && <span className="loading loading-spinner loading-xs" aria-hidden />}
                  {isSubmitting ? 'Kaydediliyor...' : 'Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}