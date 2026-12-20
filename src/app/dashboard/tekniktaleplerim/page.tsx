'use client'; 

import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import axios from 'axios';
import { PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { StatusBadge as UiStatusBadge, requestStatusKey } from '@/src/components/ui';
import { Field, inputClass, selectClass, textareaClass } from '@/src/components/forms/FormUI';

enum RequestStatus {
  PENDING = 'pending',
  ASSIGNED = 'assigned',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled'
}

// Teknik Talep Veri Tipi
interface ITechnicalRequest {
  _id: string;
  title: string;
  description: string;
  location: string;
  category?: 'technical' | 'it';
  priority: 'LOW' | 'MEDIUM' | 'HIGH';
  status: RequestStatus;
  createdAt: string;
  technicalStaff?: { _id: string, name: string, title?: string }[];
}

const StatusBadge = ({ status }: { status: RequestStatus }) => (
  <UiStatusBadge size="sm" status={requestStatusKey(status)}>
    {status === RequestStatus.ASSIGNED ? 'İşleme Alındı' : requestStatusKey(status) ? undefined : status}
  </UiStatusBadge>
);

const PriorityBadge = ({ priority }: { priority: string }) => {
  if (priority === 'HIGH') return <UiStatusBadge status="acil" size="sm">ACİL</UiStatusBadge>;
  if (priority === 'MEDIUM') return <UiStatusBadge status="beklemede" size="sm">Orta Öncelik</UiStatusBadge>;
  return <UiStatusBadge status="tamamlandi" size="sm">Düşük</UiStatusBadge>;
};

/** "Bugün 10:15" / "16 Aralık" */
const formatWhen = (value: string) => {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  if (d.toDateString() === new Date().toDateString()) {
    return `Bugün ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`;
  }
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
};

type FilterKey = 'all' | RequestStatus;
const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'Tümü' },
  { key: RequestStatus.PENDING, label: 'Beklemede' },
  { key: RequestStatus.ASSIGNED, label: 'İşleme Alındı' },
  { key: RequestStatus.COMPLETED, label: 'Tamamlandı' },
  { key: RequestStatus.CANCELLED, label: 'İptal Edildi' },
];


export default function MyRequestsPage() {
  const [requests, setRequests] = useState<ITechnicalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingRequest, setEditingRequest] = useState<ITechnicalRequest | null>(null);
  const [editFormData, setEditFormData] = useState({
    title: '',
    description: '',
    location: '',
    customLocation: '',
    priority: 'MEDIUM'
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [locations, setLocations] = useState<string[]>([]);
  const [locationsLoading, setLocationsLoading] = useState(true);
  const [canSelectHighPriority, setCanSelectHighPriority] = useState(false);
  const [filter, setFilter] = useState<FilterKey>('all');

  // Verileri Çek
  useEffect(() => {
    const fetchRequests = async () => {
      setLoading(true);
      setError(null);
      try {
        // API endpointimiz
        const res = await axios.get('/api/technicalrequests/my'); 
        if(res.data.success) {
            setRequests(res.data.data);
        }
      } catch (err: any) {
        console.error("Talepler yüklenemedi", err);
        setError(err.response?.data?.msg || "Talepler yüklenirken bir hata oluştu.");
      }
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

    const checkUserRole = async () => {
      try {
        const res = await axios.get('/api/me'); 
        const data = res.data;
        if (['admin', 'amir', 'ADMIN', 'AMIR', 'TECHAMIR', 'techamir', 'SUPERVISOR', 'supervisor'].includes(data.role)) {
          setCanSelectHighPriority(true);
        }
      } catch (error) {
        console.error('Yetki kontrolü yapılamadı', error);
      }
    };
    
    fetchRequests();
    fetchLocations();
    checkUserRole();
  }, []); 

  // "Tümü" iptal edilenleri göstermez (eski "İptalleri Gizle" varsayılanı); iptaller kendi sekmesinde
  const counts = useMemo(() => {
    const c: Record<FilterKey, number> = { all: 0, pending: 0, assigned: 0, completed: 0, cancelled: 0 };
    for (const r of requests) {
      if (r.status !== RequestStatus.CANCELLED) c.all++;
      if (r.status in c) c[r.status]++;
    }
    return c;
  }, [requests]);

  const filteredRequests = useMemo(
    () => (filter === 'all' ? requests.filter(r => r.status !== RequestStatus.CANCELLED) : requests.filter(r => r.status === filter)),
    [requests, filter]
  );

  // İptal Fonksiyonu
  const handleCancel = async(requestId: string) =>{
    if(!confirm("Bu talebi iptal etmek istediğinize emin misiniz?")) return;

    try{
      await axios.put('/api/technicalrequests/cancel', { requestId });

      setRequests((prev) =>
        prev.map((req)=>
          req._id === requestId ? {...req, status: RequestStatus.CANCELLED}: req
      ));
    }catch(err : any){
      alert(err.response?.data?.msg || "İptal işlemi başarısız oldu.");
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setEditFormData(prev => ({ ...prev, [name]: value }));
  };

  const openEditModal = (req: ITechnicalRequest) => {
    setEditingRequest(req);
    const isKnown = locations.includes(req.location);
    setEditFormData({
      title: req.title,
      description: req.description,
      location: isKnown ? req.location : 'other',
      customLocation: isKnown ? '' : req.location,
      priority: req.priority
    });
  };

  const closeEditModal = () => {
    setEditingRequest(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRequest) return;
    
    setIsSubmitting(true);
    const payload = {
      ...editFormData,
      location: editFormData.location === 'other' ? editFormData.customLocation : editFormData.location
    };

    try {
      const res = await axios.put(`/api/technicalrequests/${editingRequest._id}`, payload);
      
      setRequests((prev) =>
        prev.map((req) =>
          req._id === editingRequest._id ? { ...req, ...res.data.data } : req
        )
      );
      closeEditModal();
    } catch (err: any) {
      alert("Güncelleme başarısız: " + (err.response?.data?.msg || err.message));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center" role="status" aria-label="Yükleniyor">
        <span className="loading loading-spinner loading-lg text-primary" />
      </div>
    );
  }

  if (error) {
     return (
       <div className="rounded-xl border border-status-danger-border bg-status-danger-bg p-4" role="alert">
         <p className="text-sm font-medium text-status-danger-fg">{error}</p>
       </div>
     );
  }

  return (
    <div className="mx-auto max-w-[1200px] space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold leading-tight text-base-content">Teknik Taleplerim</h1>
          <p className="mt-1 text-sm text-base-content/60">
            Bilgi İşlem (BT) ve Teknik Yapı arıza kayıtlarınızı öncelik ve sorumlu personel bilgisiyle takip edin.
          </p>
        </div>
        <Link
          href="/dashboard/talep-olustur"
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-content shadow-sm transition-colors hover:bg-primary/90"
        >
          <PlusIcon className="size-4" aria-hidden /> Yeni Teknik Talep
        </Link>
      </div>

      {/* Filtre çubuğu */}
      <div role="tablist" aria-label="Durum filtresi" className="flex flex-wrap gap-2 rounded-2xl border border-base-300 bg-base-100 p-3 shadow-sm">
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

      <section className="rounded-2xl border border-base-300 bg-base-100 p-4 shadow-sm sm:p-5">
        {filteredRequests.length === 0 ? (
          <p className="rounded-xl border border-dashed border-base-300 bg-base-200/50 py-10 text-center text-sm text-base-content/60">
            Bu filtrede gösterilecek teknik destek talebiniz bulunmuyor.
          </p>
        ) : (
          <ul className="space-y-3">
            {filteredRequests.map((req) => {
              const cancelled = req.status === RequestStatus.CANCELLED;
              const staff = (req.technicalStaff ?? [])
                .map((s) => (s.title ? `${s.name} (${s.title})` : s.name))
                .join(', ');
              return (
                <li
                  key={req._id}
                  className={`flex flex-col gap-3 rounded-xl border px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    cancelled ? 'border-base-300 bg-base-200/60 opacity-70' : 'border-base-300 bg-base-200/50 hover:bg-base-200'
                  }`}
                >
                  <div className="min-w-0">
                    <h2 className="text-[15px] font-bold text-base-content">{req.title}</h2>
                    <p className="mt-1 text-[13px] text-base-content/70">
                      {req.category === 'it' ? 'Bilgi İşlem (IT)' : 'Teknik Yapı'}
                      <span className="mx-1.5 text-base-content/40">·</span>
                      {req.location}
                      <span className="mx-1.5 text-base-content/40">·</span>
                      {formatWhen(req.createdAt)}
                    </p>
                    {req.description && (
                      <p className="mt-0.5 line-clamp-1 text-xs text-base-content/55">{req.description}</p>
                    )}
                    <p className={`mt-1 text-xs font-semibold ${cancelled ? 'text-base-content/60' : 'text-primary'}`}>
                      {cancelled
                        ? 'Talep iptal edildi'
                        : staff
                          ? `Atanan: ${staff}${req.status === RequestStatus.COMPLETED ? ' · Çözüldü' : ''}`
                          : 'Personel ataması bekleniyor'}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                    <PriorityBadge priority={req.priority} />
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
              <Field label="Konu Başlığı" htmlFor="edit-title-input" required>
                <input id="edit-title-input" type="text" name="title" required value={editFormData.title} onChange={handleInputChange} className={inputClass} />
              </Field>

              <Field label="Arıza Detayı" htmlFor="edit-description" required>
                <textarea id="edit-description" name="description" required rows={3} value={editFormData.description} onChange={handleInputChange} className={textareaClass} />
              </Field>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Yerleşke" htmlFor="edit-location" required>
                  <select id="edit-location" name="location" value={editFormData.location} onChange={handleInputChange} required className={selectClass}>
                    <option value="">{locationsLoading ? 'Yükleniyor...' : 'Seçiniz'}</option>
                    {locations.map((loc, index) => <option key={index} value={loc}>{loc}</option>)}
                    <option value="other">+ DİĞER (Elle Gir)</option>
                  </select>
                  {editFormData.location === 'other' && (
                    <input type="text" name="customLocation" aria-label="Konum" value={editFormData.customLocation} onChange={handleInputChange} placeholder="Lütfen konumu belirtin..." className={`${inputClass} mt-2`} required />
                  )}
                </Field>

                <Field label="Öncelik" htmlFor="edit-priority">
                  <select id="edit-priority" name="priority" value={editFormData.priority} onChange={handleInputChange} className={selectClass}>
                    <option value="LOW">Düşük</option>
                    <option value="MEDIUM">Orta</option>
                    {canSelectHighPriority && <option value="HIGH">Acil</option>}
                  </select>
                </Field>
              </div>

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