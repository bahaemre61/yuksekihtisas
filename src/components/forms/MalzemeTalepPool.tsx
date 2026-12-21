'use client';

import React, { useState, useEffect, Fragment } from 'react';
import axios from 'axios';
import { Dialog, Transition } from '@headlessui/react';
import {
  ShoppingBagIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  ShieldCheckIcon,
  BanknotesIcon,
  XMarkIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  PrinterIcon,
  ArrowDownTrayIcon,
  EyeIcon,
  ClipboardDocumentCheckIcon,
  UserCircleIcon,
  DocumentTextIcon,
  ClipboardDocumentListIcon,
  PaperClipIcon,
  ArrowUturnLeftIcon,
  CheckIcon
} from '@heroicons/react/24/outline';
import { IUser } from './MalzemeTalepForm';
import Alert from '@/src/components/ui/Alert';
import { StatusBadge as UiStatusBadge } from '@/src/components/ui';

export interface IMaterialRequestData {
  _id: string;
  batchId?: string;
  requester: IUser;
  materialType: string;
  materialName: string;
  quantity: number;
  unit: string;
  givenQuantity?: number;
  remainingQuantity?: number;
  description?: string;
  specification?: string;
  specificationFileUrl?: string;
  specificationFileName?: string;
  location?: string;
  status: 'pending_supervisor' | 'pending_mali_isler' | 'partially_delivered' | 'approved' | 'rejected';
  supervisorReviewer?: IUser;
  supervisorNote?: string;
  supervisorReviewedAt?: string;
  maliIslerReviewer?: IUser;
  maliIslerNote?: string;
  maliIslerReviewedAt?: string;
  createdAt: string;
}

export interface IBatchGroup {
  batchId: string;
  requester: IUser;
  location?: string;
  createdAt: string;
  items: IMaterialRequestData[];
  status: 'pending_supervisor' | 'pending_mali_isler' | 'partially_delivered' | 'approved' | 'rejected';
}

export interface IActionLog {
  _id: string;
  batchId?: string;
  userName: string;
  userEmail: string;
  userRole: string;
  action: 'INSPECT' | 'DOWNLOAD' | 'REVIEW_APPROVE' | 'REVIEW_REJECT' | 'RELEASE_INSPECT';
  actionDetails?: string;
  createdAt: string;
}

type RequestStatus = IMaterialRequestData['status'];

function RequestStatusBadge({ status, remaining }: { status: RequestStatus; remaining?: number }) {
  switch (status) {
    case 'pending_supervisor':
      return <UiStatusBadge tone="warning" icon={null}>1. Aşama Bekliyor</UiStatusBadge>;
    case 'pending_mali_isler':
      return <UiStatusBadge tone="info" icon={null}>Satın Alma Bekliyor</UiStatusBadge>;
    case 'partially_delivered':
      return (
        <UiStatusBadge tone="neutral" icon={null}>
          Kısmi Verildi{remaining !== undefined ? ` (${remaining} Satın Alınacak)` : ''}
        </UiStatusBadge>
      );
    case 'approved':
      return <UiStatusBadge tone="success" icon={null}>Tamamlandı</UiStatusBadge>;
    case 'rejected':
      return <UiStatusBadge tone="danger" icon={null}>Reddedildi</UiStatusBadge>;
    default:
      return null;
  }
}

const REQUEST_STEPS = ['Talep Oluşturuldu', '1. Aşama Onayı', 'Satın Alma / Mali İşler', 'Teslim'];

// Talebin hangi aşamada olduğunu gösteren adım çubuğu
function RequestStepper({ status, rejectedAtStage }: { status: RequestStatus; rejectedAtStage: number }) {
  let current = 0;
  if (status === 'pending_supervisor') current = 1;
  else if (status === 'pending_mali_isler' || status === 'partially_delivered') current = 2;
  else if (status === 'approved') current = REQUEST_STEPS.length;
  const rejected = status === 'rejected';

  return (
    <ol className="flex items-start w-full" aria-label="Talep aşamaları">
      {REQUEST_STEPS.map((label, i) => {
        const failed = rejected && i === rejectedAtStage;
        const done = rejected ? i < rejectedAtStage : i < current;
        const active = !rejected && i === current;
        const circle = failed
          ? 'bg-error text-error-content'
          : done
            ? 'bg-success text-success-content'
            : active
              ? 'bg-primary text-primary-content ring-4 ring-primary/20'
              : 'bg-base-200 text-base-content/40';
        const prevDone = rejected ? i - 1 < rejectedAtStage : i - 1 < current;
        return (
          <li key={label} className="relative flex flex-1 flex-col items-center text-center" aria-current={active ? 'step' : undefined}>
            {i > 0 && (
              <span
                aria-hidden="true"
                className={`absolute top-3.5 -left-1/2 h-0.5 w-full ${prevDone && (done || active || failed) ? 'bg-success' : 'bg-base-300'}`}
              />
            )}
            <span className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs font-black ${circle}`}>
              {failed ? <XMarkIcon className="h-4 w-4" /> : done ? <CheckIcon className="h-4 w-4" /> : i + 1}
            </span>
            <span className={`mt-1.5 px-1 text-[11px] font-semibold leading-tight ${failed ? 'text-error' : done || active ? 'text-base-content' : 'text-base-content/40'}`}>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function MalzemeTalepPool({
  currentUser,
  onOpenNewFormModal
}: {
  currentUser: IUser | null;
  onOpenNewFormModal?: () => void;
}) {
  const role = currentUser?.role;
  const isAdmin = role === 'admin';
  const isSupervisor = role === 'supervisor' || role === 'amir' || role === 'kanit_sorumlu' || role === 'raportor';
  const isMaliIsler = role === 'mali_isler';
  // Onay/inceleme yetkisi olanlar; diğer personel yalnızca kendi (ve bağlı personelinin) taleplerini görüntüler
  const isReviewer = isAdmin || isSupervisor || isMaliIsler;

  const [requests, setRequests] = useState<IMaterialRequestData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Tablo: sayfalama ve sıralama (TailAdmin "Data Table 3" davranışı)
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  type SortKey = 'batchId' | 'requester' | 'createdAt' | 'status';
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Paylaşılan bildirim/feedback state'i (native alert() yerine Alert bileşeni ile gösterilir)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Logs state
  const [logsMap, setLogsMap] = useState<Record<string, { logs: IActionLog[]; counts: { inspectCount: number; downloadCount: number; totalClicks: number } }>>({});

  // Batch Detail / Action Modal State
  const [isBatchDetailModalOpen, setIsBatchDetailModalOpen] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState<IBatchGroup | null>(null);

  // Satın Alma Depodan Verilen & Kalan Miktarları Yönetim State'i
  const [itemGivenQuantities, setItemGivenQuantities] = useState<Record<string, number>>({});
  const [modalGivenQuantity, setModalGivenQuantity] = useState<number>(0);

  const handleGivenQuantityChange = (itemId: string, rawVal: string, maxQty: number) => {
    if (rawVal === '') {
      setItemGivenQuantities((prev) => ({ ...prev, [itemId]: 0 }));
      return;
    }
    const parsed = Number(rawVal);
    if (isNaN(parsed)) return;
    const clamped = Math.max(0, Math.min(parsed, maxQty));
    setItemGivenQuantities((prev) => ({ ...prev, [itemId]: clamped }));
  };

  // Individual Review Modal State
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [reviewItem, setReviewItem] = useState<IMaterialRequestData | null>(null);
  const [reviewAction, setReviewAction] = useState<'approve' | 'reject'>('approve');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  // Print Modal State
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printBatch, setPrintBatch] = useState<IBatchGroup | null>(null);

  // Edit Item Modal State (Personelin kendi talebini düzenlemesi için)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<IMaterialRequestData | null>(null);
  const [editFormData, setEditFormData] = useState({
    materialName: '',
    materialType: 'Kırtasiye',
    quantity: 1,
    unit: 'Adet',
    description: '',
    specification: ''
  });
  const [isEditingSubmitting, setIsEditingSubmitting] = useState(false);
  const [isEditCustomUnit, setIsEditCustomUnit] = useState(false);

  const UNIT_OPTIONS = ['Adet', 'Paket', 'Kutu', 'Koli', 'Top', 'Metre', 'Litre', 'Kg'];

  const handleOpenEditModal = (item: IMaterialRequestData) => {
    setEditingItem(item);
    const currentUnit = item.unit || 'Adet';
    setEditFormData({
      materialName: item.materialName || '',
      materialType: item.materialType || 'Kırtasiye',
      quantity: item.quantity || 1,
      unit: currentUnit,
      description: item.description || '',
      specification: item.specification || ''
    });
    setIsEditCustomUnit(!UNIT_OPTIONS.includes(currentUnit));
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingItem) return;
    setIsEditingSubmitting(true);
    try {
      await axios.put(`/api/material-requests/${editingItem._id}`, editFormData);
      setFeedback({ type: 'success', text: 'Malzeme talebi başarıyla güncellendi!' });
      setIsEditModalOpen(false);
      fetchRequests();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.response?.data?.msg || 'Düzenleme güncelleme hatası' });
    } finally {
      setIsEditingSubmitting(false);
    }
  };

  // Log History Modal State
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [activeLogBatch, setActiveLogBatch] = useState<IBatchGroup | null>(null);
  const [activeLogs, setActiveLogs] = useState<IActionLog[]>([]);
  const [activeLogCounts, setActiveLogCounts] = useState({ inspectCount: 0, downloadCount: 0, totalClicks: 0 });
  const [loadingLogs, setLoadingLogs] = useState(false);

  useEffect(() => {
    fetchRequests();
  }, []);

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/material-requests');
      setRequests(res.data);
      // Loglar yalnızca inceleyen rollere açıktır (kişisel veri içerir)
      if (isReviewer) fetchAllLogs();
    } catch (err) {
      console.error('Fetch material requests error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAllLogs = async () => {
    try {
      const res = await axios.get('/api/material-requests/log');
      const allLogs: IActionLog[] = res.data.logs || [];

      // Group logs by batchId
      const map: Record<string, { logs: IActionLog[]; counts: { inspectCount: number; downloadCount: number; totalClicks: number } }> = {};

      allLogs.forEach((log) => {
        const bId = log.batchId || 'default';
        if (!map[bId]) {
          map[bId] = { logs: [], counts: { inspectCount: 0, downloadCount: 0, totalClicks: 0 } };
        }
        map[bId].logs.push(log);
        if (log.action === 'INSPECT') map[bId].counts.inspectCount++;
        if (log.action === 'DOWNLOAD') map[bId].counts.downloadCount++;
        map[bId].counts.totalClicks++;
      });

      // Her batch'in loglarını tarihe göre en yeni en başta olacak şekilde sırala
      Object.values(map).forEach((group) => {
        group.logs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      });

      setLogsMap(map);
    } catch (err) {
      console.error('Fetch logs error:', err);
    }
  };

  // Record Log API Call
  const recordActionLog = async (
    batchId: string,
    action: 'INSPECT' | 'DOWNLOAD' | 'RELEASE_INSPECT',
    actionDetails?: string
  ) => {
    // Normal personelin kendi talebine bakması "inceleme" sayılmaz (inceleyen göstergesini bozmasın)
    if (!isReviewer && action !== 'DOWNLOAD') return;
    try {
      let defaultMsg = 'Talep detayları incelendi';
      if (action === 'DOWNLOAD') defaultMsg = 'Talep belgesi indirildi/yazdırıldı';
      if (action === 'RELEASE_INSPECT') defaultMsg = 'Talebi incelemeyi bıraktı (İnceleme durumu kaldırıldı)';

      await axios.post('/api/material-requests/log', {
        batchId,
        action,
        actionDetails: actionDetails || defaultMsg
      });
      if (isReviewer) await fetchAllLogs();
    } catch (err) {
      console.error('Record log error:', err);
    }
  };

  // İncelemeyi Bırakma Handler
  const handleReleaseInspect = async (batch: IBatchGroup) => {
    try {
      await recordActionLog(
        batch.batchId,
        'RELEASE_INSPECT',
        `Talebi incelemeyi bıraktı (İnceleme serbest bırakıldı)`
      );
      await fetchAllLogs();
    } catch (err) {
      console.error('Release inspect error:', err);
    }
  };

  // 1 "İş" olarak gruplama (Batch grouping)
  const groupedBatches: IBatchGroup[] = React.useMemo(() => {
    const map: Record<string, IBatchGroup> = {};

    requests.forEach((req) => {
      const bId = req.batchId || `SINGLE-${req._id}`;
      if (!map[bId]) {
        map[bId] = {
          batchId: bId,
          requester: req.requester,
          location: req.location || 'Balgat Yerleşkesi',
          createdAt: req.createdAt,
          items: [],
          status: req.status
        };
      }
      map[bId].items.push(req);
    });

    // Düzeltilmiş Genel Onay Durumu Hesaplaması
    Object.values(map).forEach((group) => {
      const statuses = group.items.map(i => i.status);
      const activeStatuses = statuses.filter(s => s !== 'rejected');

      if (activeStatuses.length === 0) {
        group.status = 'rejected';
      } else if (activeStatuses.includes('pending_supervisor')) {
        group.status = 'pending_supervisor';
      } else if (activeStatuses.includes('pending_mali_isler')) {
        group.status = 'pending_mali_isler';
      } else if (activeStatuses.includes('partially_delivered')) {
        group.status = 'partially_delivered';
      } else if (activeStatuses.every(s => s === 'approved')) {
        group.status = 'approved';
      } else {
        group.status = 'approved';
      }
    });

    return Object.values(map);
  }, [requests]);

  // Filtered Batches
  const filteredBatches = groupedBatches.filter((batch) => {
    const term = searchTerm.toLowerCase().trim();

    if (statusFilter !== 'all' && batch.status !== statusFilter) {
      return false;
    }

    if (!term) return true;

    const requesterName = batch.requester?.name?.toLowerCase() || '';
    const requesterEmail = batch.requester?.email?.toLowerCase() || '';
    const batchIdStr = batch.batchId.toLowerCase();

    const itemsMatch = batch.items.some(
      (item) =>
        item.materialName.toLowerCase().includes(term) ||
        item.materialType.toLowerCase().includes(term) ||
        (item.description && item.description.toLowerCase().includes(term)) ||
        (item.specification && item.specification.toLowerCase().includes(term))
    );

    return (
      requesterName.includes(term) ||
      requesterEmail.includes(term) ||
      batchIdStr.includes(term) ||
      itemsMatch
    );
  });

  // Her işin en son inceleme durumunu (inceleniyor / bırakıldı / hiç) tek yerden hesapla
  const inspectionStatusMap = React.useMemo(() => {
    const map: Record<string, { status: 'inspecting' | 'released' | 'none'; inspectorName: string }> = {};
    groupedBatches.forEach((batch) => {
      const logData = logsMap[batch.batchId];
      const inspectLogs = logData ? logData.logs.filter((l) => l.action === 'INSPECT' || l.action === 'RELEASE_INSPECT') : [];
      inspectLogs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const latest = inspectLogs[0];
      map[batch.batchId] = {
        status: latest ? (latest.action === 'INSPECT' ? 'inspecting' : 'released') : 'none',
        inspectorName: latest?.userName || ''
      };
    });
    return map;
  }, [groupedBatches, logsMap]);

  // Yönetim Özeti: Durumlara göre iş sayıları (hızlı izleme / raporlama için)
  const dashboardStats = React.useMemo(() => {
    const counts = {
      total: groupedBatches.length,
      pending_supervisor: 0,
      pending_mali_isler: 0,
      partially_delivered: 0,
      approved: 0,
      rejected: 0,
      inspecting: 0
    };
    groupedBatches.forEach((b) => {
      counts[b.status]++;
      if (inspectionStatusMap[b.batchId]?.status === 'inspecting') counts.inspecting++;
    });
    return counts;
  }, [groupedBatches, inspectionStatusMap]);

  // Aktif arama/filtre varsa raporlar (Excel/Yazdır) sadece görüntülenen listeyi kapsar
  const hasActiveFilter = statusFilter !== 'all' || searchTerm.trim() !== '';
  const reportItems = React.useMemo(() => {
    return hasActiveFilter ? filteredBatches.flatMap((b) => b.items) : requests;
  }, [hasActiveFilter, filteredBatches, requests]);

  // Veriler güncellendiğinde açık olan seçili işi de senkronize et
  useEffect(() => {
    if (selectedBatch) {
      const updated = groupedBatches.find(b => b.batchId === selectedBatch.batchId);
      if (updated) {
        setSelectedBatch(updated);
      }
    }
  }, [groupedBatches]);

  // Open "İşlem Yap / İncele" Modal
  const handleOpenInspectModal = (batch: IBatchGroup) => {
    setSelectedBatch(batch);
    // Malzemelerin mevcut verilen miktarlarını yerel state'e yükle
    const initialMap: Record<string, number> = {};
    batch.items.forEach((item) => {
      initialMap[item._id] = item.givenQuantity ?? 0;
    });
    setItemGivenQuantities(initialMap);

    setIsBatchDetailModalOpen(true);
    recordActionLog(batch.batchId, 'INSPECT', `"${batch.items.length} Kalem Malzeme" İşlem Yap / İncele butonuna tıklandı`);
  };

  // Open Print/Download Modal for a specific batch or all
  const handleOpenPrintModal = (batch?: IBatchGroup) => {
    setPrintBatch(batch || null);
    setIsPrintModalOpen(true);

    const targetBatchId = batch ? batch.batchId : 'ALL';
    recordActionLog(
      targetBatchId,
      'DOWNLOAD',
      batch ? `"${batch.items.length} Kalem Malzeme" için Çıktı / İndir butonuna tıklandı` : 'Tüm Talepler için Çıktı / İndir butonuna tıklandı'
    );
  };

  // Open Log History Modal
  const handleOpenLogModal = async (batch: IBatchGroup) => {
    setActiveLogBatch(batch);
    setIsLogModalOpen(true);
    setLoadingLogs(true);
    try {
      const res = await axios.get(`/api/material-requests/log?batchId=${encodeURIComponent(batch.batchId)}`);
      setActiveLogs(res.data.logs || []);
      setActiveLogCounts(res.data.counts || { inspectCount: 0, downloadCount: 0, totalClicks: 0 });
    } catch (err) {
      console.error('Fetch batch log error:', err);
    } finally {
      setLoadingLogs(false);
    }
  };

  // Individual item review modal
  const handleOpenReviewModal = (item: IMaterialRequestData, action: 'approve' | 'reject') => {
    setReviewItem(item);
    setReviewAction(action);
    setReviewNote('');
    const currentGiven = itemGivenQuantities[item._id] !== undefined ? itemGivenQuantities[item._id] : (item.givenQuantity ?? 0);
    setModalGivenQuantity(currentGiven);
    setIsReviewModalOpen(true);
  };

  const handleSaveReview = async () => {
    if (!reviewItem) return;
    setReviewSubmitting(true);
    try {
      await axios.put(`/api/material-requests/${reviewItem._id}/status`, {
        action: reviewAction,
        note: reviewNote,
        givenQuantity: modalGivenQuantity
      });

      // Yerel state'i güncelle
      setItemGivenQuantities((prev) => ({ ...prev, [reviewItem._id]: modalGivenQuantity }));

      // Record review log
      if (selectedBatch) {
        const remainingQty = Math.max(0, reviewItem.quantity - modalGivenQuantity);
        const isSecondStage = reviewItem.status === 'pending_mali_isler' || reviewItem.status === 'partially_delivered' || reviewItem.status === 'approved';
        const detailMsg = reviewAction === 'approve'
          ? (isSecondStage
            ? (remainingQty === 0
              ? `${reviewItem.materialName} tamamlandı ve onaylandı (Tümü teslim edildi)`
              : `${reviewItem.materialName} için kısmi teslimat yapıldı (Depodan Verilen: ${modalGivenQuantity} ${reviewItem.unit}, Kalan Satın Alınacak: ${remainingQty} ${reviewItem.unit})`)
            : `${reviewItem.materialName} için 1. Aşama Onayı verildi`)
          : `${reviewItem.materialName} için Reddet kararı verildi`;

        await axios.post('/api/material-requests/log', {
          batchId: selectedBatch.batchId,
          requestId: reviewItem._id,
          action: reviewAction === 'approve' ? 'REVIEW_APPROVE' : 'REVIEW_REJECT',
          actionDetails: detailMsg
        });
      }

      setFeedback({ type: 'success', text: 'Talep durumu başarıyla güncellendi!' });
      setIsReviewModalOpen(false);
      fetchRequests();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.response?.data?.msg || 'Onay kaydetme hatası' });
    } finally {
      setReviewSubmitting(false);
    }
  };

  // Toplu Tümünü Onayla Handler
  const handleBulkApproveBatch = async (batch: IBatchGroup, action: 'approve' | 'reject') => {
    const actionLabel = action === 'approve' ? 'onaylamak' : 'reddetmek';
    const confirmMsg = `Bu işe ait (${batch.items.length} adet) malzemelerin TÜMÜNÜ ${actionLabel} istediğinize emin misiniz?`;

    if (!confirm(confirmMsg)) return;

    setLoading(true);
    try {
      const itemsData = batch.items.map((item) => ({
        id: item._id,
        givenQuantity: itemGivenQuantities[item._id] !== undefined ? itemGivenQuantities[item._id] : (item.givenQuantity ?? 0)
      }));

      const res = await axios.post('/api/material-requests/bulk-status', {
        batchId: batch.batchId,
        action,
        note: action === 'approve' ? 'Toplu İşlem Onayı verildi' : 'Toplu Reddedildi',
        itemsData
      });

      setFeedback({ type: 'success', text: res.data.msg });
      setIsBatchDetailModalOpen(false);
      fetchRequests();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.response?.data?.msg || 'Toplu işlem hatası oluştu' });
    } finally {
      setLoading(false);
    }
  };

  // Export CSV Function
  const handleExportCSV = () => {
    const listToExport = printBatch ? printBatch.items : reportItems;

    if (listToExport.length === 0) {
      setFeedback({ type: 'error', text: 'İndirilecek malzeme talebi bulunamadı.' });
      return;
    }

    const headers = [
      'İş / Talep Kodu',
      'Talep Eden',
      'E-Posta',
      'Malzemenin Cinsi',
      'Malzeme Adı',
      'Talep Edilen Miktar',
      'Birim',
      'Depodan Verilen Miktar',
      'Kalan (Satın Alınacak) Miktar',
      'Gerekçe / Açıklama',
      'Teknik Şartname Metni',
      'Şartname Dosya Bağlantısı',
      'Durum',
      'Tarih'
    ];

    const rows = listToExport.map((item) => {
      let statusText = '1. Aşama Bekliyor';
      if (item.status === 'pending_mali_isler') statusText = '2. Aşama (Satın Alma) Bekliyor';
      if (item.status === 'partially_delivered') statusText = 'Kısmi Verildi (Satın Alınıyor)';
      if (item.status === 'approved') statusText = 'Tamamlandı (Onaylandı)';
      if (item.status === 'rejected') statusText = 'Reddedildi';

      const createdDate = item.createdAt ? new Date(item.createdAt).toLocaleDateString('tr-TR') : '';
      const given = item.givenQuantity || 0;
      const remaining = item.remainingQuantity !== undefined ? item.remainingQuantity : Math.max(0, (item.quantity || 0) - given);

      return [
        `"${item.batchId || ''}"`,
        `"${(item.requester?.name || '').replace(/"/g, '""')}"`,
        `"${(item.requester?.email || '').replace(/"/g, '""')}"`,
        `"${(item.materialType || '').replace(/"/g, '""')}"`,
        `"${(item.materialName || '').replace(/"/g, '""')}"`,
        `"${item.quantity || 0}"`,
        `"${(item.unit || '').replace(/"/g, '""')}"`,
        `"${given}"`,
        `"${remaining}"`,
        `"${(item.description || '').replace(/"/g, '""')}"`,
        `"${(item.specification || '').replace(/"/g, '""')}"`,
        `"${(item.specificationFileUrl || '').replace(/"/g, '""')}"`,
        `"${statusText}"`,
        `"${createdDate}"`
      ].join(',');
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Malzeme_Talepleri_Listesi_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    recordActionLog(printBatch?.batchId || 'ALL', 'DOWNLOAD', 'CSV / Excel dosyası indirildi');
  };

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setCurrentPage(1);
  };

  const sortedBatches = (() => {
    if (!sortKey) return filteredBatches;
    const dir = sortDir === 'asc' ? 1 : -1;
    const val = (b: IBatchGroup): string => {
      if (sortKey === 'batchId') return b.batchId;
      if (sortKey === 'requester') return (b.requester?.name || '').toLocaleLowerCase('tr-TR');
      if (sortKey === 'status') return b.status;
      return b.createdAt;
    };
    return [...filteredBatches].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * dir;
    });
  })();
  const totalPages = Math.max(1, Math.ceil(sortedBatches.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const pagedBatches = sortedBatches.slice(pageStart, pageStart + pageSize);
  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1
  );

  return (
    <div className="w-full space-y-6">
      {/* Header Banner & Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-base-200 pb-4">
        <div>
          <h3 className="font-black text-lg sm:text-xl text-base-content flex items-center gap-2.5">
            <ShoppingBagIcon className="h-6 w-6 sm:h-7 sm:w-7 text-primary" />
            Malzeme Talepleri Havuzu & İş Takibi
          </h3>
          <p className="text-xs text-base-content/70 mt-1">
            Satın alma talepleri başvuru başına <strong>1 İş</strong> olarak gruplandırılmıştır. İnceleme durumları ve loglar anlık takip edilir.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto justify-end">
          <button
            onClick={fetchRequests}
            className="btn btn-ghost btn-xs sm:btn-sm btn-square rounded-xl"
            title="Listeyi Yenile"
            aria-label="Listeyi Yenile"
          >
            <ArrowPathIcon className="h-4 w-4" />
          </button>

          {/* Çıktı Al Butonu - Aktif filtre varsa sadece görüntülenen listeyi yazdırır */}
          <button
            onClick={() => handleOpenPrintModal(undefined)}
            className="btn btn-primary btn-xs sm:btn-sm gap-1.5 rounded-xl font-bold text-white"
            title={hasActiveFilter ? 'Görüntülenen (Filtrelenmiş) Talepleri Yazdır / Çıktı Al' : 'Tüm Talepleri Yazdır / Çıktı Al'}
          >
            <PrinterIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            <span>{hasActiveFilter ? `Filtrelenmiş Yazdır (${reportItems.length})` : 'Tümünü Yazdır'}</span>
          </button>

          {onOpenNewFormModal && (
            <button
              onClick={onOpenNewFormModal}
              className="btn btn-secondary btn-xs sm:btn-sm gap-1.5 rounded-xl font-bold"
            >
              <ShoppingBagIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              <span>Yeni Talep</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
          {feedback.text}
        </Alert>
      )}

      {/* YÖNETİM ÖZETİ - Duruma göre tek bakışta iş sayısı, tıklayarak filtrele */}
      <div className="space-y-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h4 className="text-xs font-extrabold text-base-content/70 uppercase tracking-wide flex items-center gap-1.5">
            <ClipboardDocumentCheckIcon className="h-4 w-4 text-primary" />
            Yönetim Özeti
          </h4>
          {dashboardStats.inspecting > 0 && (
            <span className="badge badge-sm bg-violet-500/10 text-violet-600 border border-violet-500/20 font-bold gap-1">
              <EyeIcon className="h-3 w-3" /> Şu An İncelenen: {dashboardStats.inspecting}
            </span>
          )}
        </div>

        <div
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5"
          role="group"
          aria-label="Duruma göre iş sayısı özeti - filtrelemek için bir karta tıklayın"
        >
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            aria-pressed={statusFilter === 'all'}
            title="Tümünü göster"
            className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 ${statusFilter === 'all' ? 'bg-primary/5 border-primary/40' : 'bg-base-100 border-base-200 hover:bg-base-200/50'}`}
          >
            <ShoppingBagIcon className="h-5 w-5 text-base-content/50 shrink-0" />
            <div>
              <div className="text-lg font-black text-base-content leading-none">{dashboardStats.total}</div>
              <div className="text-[10px] font-bold text-base-content/60 uppercase tracking-wide">Toplam İş</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'pending_supervisor' ? 'all' : 'pending_supervisor')}
            aria-pressed={statusFilter === 'pending_supervisor'}
            title="1. Aşamada onay bekleyen işleri göster"
            className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 ${statusFilter === 'pending_supervisor' ? 'bg-primary/5 border-primary/40' : 'bg-base-100 border-base-200 hover:bg-base-200/50'}`}
          >
            <ClockIcon className="h-5 w-5 text-base-content/50 shrink-0" />
            <div>
              <div className="text-lg font-black text-base-content leading-none">{dashboardStats.pending_supervisor}</div>
              <div className="text-[10px] font-bold text-base-content/60 uppercase tracking-wide">1. Aşama Bekleyen</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'pending_mali_isler' ? 'all' : 'pending_mali_isler')}
            aria-pressed={statusFilter === 'pending_mali_isler'}
            title="2. Aşamada (Satın Alma) bekleyen işleri göster"
            className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 ${statusFilter === 'pending_mali_isler' ? 'bg-primary/5 border-primary/40' : 'bg-base-100 border-base-200 hover:bg-base-200/50'}`}
          >
            <BanknotesIcon className="h-5 w-5 text-base-content/50 shrink-0" />
            <div>
              <div className="text-lg font-black text-base-content leading-none">{dashboardStats.pending_mali_isler}</div>
              <div className="text-[10px] font-bold text-base-content/60 uppercase tracking-wide">2. Aşama Bekleyen</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'partially_delivered' ? 'all' : 'partially_delivered')}
            aria-pressed={statusFilter === 'partially_delivered'}
            title="Kısmi teslim edilen (satın alma bekleyen) işleri göster"
            className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 ${statusFilter === 'partially_delivered' ? 'bg-primary/5 border-primary/40' : 'bg-base-100 border-base-200 hover:bg-base-200/50'}`}
          >
            <ClockIcon className="h-5 w-5 text-base-content/50 shrink-0" />
            <div>
              <div className="text-lg font-black text-base-content leading-none">{dashboardStats.partially_delivered}</div>
              <div className="text-[10px] font-bold text-base-content/60 uppercase tracking-wide">Kısmi Teslim</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'approved' ? 'all' : 'approved')}
            aria-pressed={statusFilter === 'approved'}
            title="Tamamlanan (onaylanan) işleri göster"
            className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 ${statusFilter === 'approved' ? 'bg-primary/5 border-primary/40' : 'bg-base-100 border-base-200 hover:bg-base-200/50'}`}
          >
            <CheckCircleIcon className="h-5 w-5 text-base-content/50 shrink-0" />
            <div>
              <div className="text-lg font-black text-base-content leading-none">{dashboardStats.approved}</div>
              <div className="text-[10px] font-bold text-base-content/60 uppercase tracking-wide">Tamamlanan</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'rejected' ? 'all' : 'rejected')}
            aria-pressed={statusFilter === 'rejected'}
            title="Reddedilen işleri göster"
            className={`flex items-center gap-2.5 p-3 rounded-2xl border text-left transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 ${statusFilter === 'rejected' ? 'bg-primary/5 border-primary/40' : 'bg-base-100 border-base-200 hover:bg-base-200/50'}`}
          >
            <XCircleIcon className="h-5 w-5 text-base-content/50 shrink-0" />
            <div>
              <div className="text-lg font-black text-base-content leading-none">{dashboardStats.rejected}</div>
              <div className="text-[10px] font-bold text-base-content/60 uppercase tracking-wide">Reddedilen</div>
            </div>
          </button>
        </div>
      </div>

      {/* TAILADMIN "DATA TABLE 3" TASARIMI: Toolbar + hücre kenarlıklı tablo + sayfalama */}
      <div className="rounded-2xl border border-base-200 bg-base-100">
        <div className="px-6 py-5">
          <h3 className="text-base font-medium text-base-content">Talep Listesi</h3>
        </div>
        <div className="border-t border-base-200 p-4 sm:p-6">
          <div className="overflow-hidden rounded-xl bg-base-100">
            {/* Toolbar */}
            <div className="flex flex-col gap-3 rounded-t-xl border border-b-0 border-base-200 px-4 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-3 text-sm text-base-content/60">
                <span>Göster</span>
                <select
                  className="h-9 rounded-lg border border-base-300 bg-transparent py-2 ps-3 pe-8 text-sm text-base-content focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  aria-label="Sayfa başına kayıt sayısı"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
                <span>kayıt</span>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <select
                  className="h-11 rounded-lg border border-base-300 bg-transparent px-3 text-sm text-base-content focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  aria-label="Duruma göre filtrele"
                >
                  <option value="all">Tüm Durumlar ({groupedBatches.length})</option>
                  <option value="pending_supervisor">1. Aşama Bekleyenler</option>
                  <option value="pending_mali_isler">2. Aşama (Satın Alma) Bekleyenler</option>
                  <option value="partially_delivered">Kısmi Teslim Edilenler</option>
                  <option value="approved">Tamamlananlar</option>
                  <option value="rejected">Reddedilenler</option>
                </select>

                <div className="relative">
                  <MagnifyingGlassIcon className="pointer-events-none absolute start-4 top-1/2 h-5 w-5 -translate-y-1/2 text-base-content/50" />
                  <input
                    type="text"
                    placeholder="Ara..."
                    className="h-11 w-full rounded-lg border border-base-300 bg-transparent py-2.5 ps-11 pe-4 text-sm text-base-content placeholder:text-base-content/40 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10 xl:w-[300px]"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setCurrentPage(1);
                    }}
                    aria-label="Talep ara"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-base-100 px-4 text-sm font-medium text-base-content/80 ring-1 ring-inset ring-base-300 transition hover:bg-base-200"
                  title={hasActiveFilter ? 'Görüntülenen (Filtrelenmiş) Listeyi Excel/CSV Olarak İndir' : 'Tüm Listeyi Excel/CSV Formatında İndir'}
                >
                  {hasActiveFilter ? `İndir (${reportItems.length})` : 'İndir'}
                  <ArrowDownTrayIcon className="h-4 w-4" />
                </button>
              </div>
            </div>

            {loading ? (
              <div className="flex flex-col items-center justify-center border border-base-200 p-12 space-y-2">
                <span className="loading loading-spinner loading-md text-primary"></span>
                <span className="text-xs font-semibold text-base-content/60">Talepler ve işler yükleniyor...</span>
              </div>
            ) : sortedBatches.length === 0 ? (
              <div className="border border-base-200 p-12 sm:p-16 text-center">
                <p className="text-sm font-medium text-base-content/60">
                  {searchTerm || statusFilter !== 'all'
                    ? 'Aramanıza veya filtrenize uygun malzeme talebi / iş bulunamadı.'
                    : 'Henüz oluşturulmuş bir malzeme talebi bulunmuyor.'}
                </p>
              </div>
            ) : (
              <>
                <div className="max-w-full overflow-x-auto">
                  <table className="min-w-full">
                    <thead>
                      <tr>
                        {([
                          { key: 'batchId', label: 'Talep / İş Kodu' },
                          { key: 'requester', label: 'Talep Eden' },
                          { key: null, label: 'Talep Edilen Malzemeler' },
                          { key: 'createdAt', label: 'Tarih' },
                          { key: 'status', label: 'Durum' },
                          ...(isReviewer ? [{ key: null, label: 'İnceleme' }] : []),
                          { key: null, label: 'İşlem' }
                        ] as { key: SortKey | null; label: string }[]).map((col) => (
                          <th key={col.label} className="border border-base-200 px-4 py-3 text-start">
                            {col.key ? (
                              <button
                                type="button"
                                onClick={() => handleSort(col.key as SortKey)}
                                className="flex w-full items-center justify-between gap-2 text-xs font-medium text-base-content/70"
                              >
                                <span>{col.label}</span>
                                <span className="flex flex-col text-[8px] leading-[8px]">
                                  <span className={sortKey === col.key && sortDir === 'asc' ? 'text-primary' : 'text-base-content/30'}>▲</span>
                                  <span className={sortKey === col.key && sortDir === 'desc' ? 'text-primary' : 'text-base-content/30'}>▼</span>
                                </span>
                              </button>
                            ) : (
                              <span className="text-xs font-medium text-base-content/70">{col.label}</span>
                            )}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {pagedBatches.map((batch) => {
                        const logData = logsMap[batch.batchId] || { logs: [], counts: { inspectCount: 0, downloadCount: 0, totalClicks: 0 } };
                        const formattedDate = batch.createdAt ? new Date(batch.createdAt).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';

                        const specFileItem = batch.items.find(i => Boolean(i.specificationFileUrl && i.specificationFileUrl.trim()));
                        const specTextItem = batch.items.find(i => Boolean(i.specification && i.specification.trim()));

                        const hasSpecFile = Boolean(specFileItem?.specificationFileUrl);
                        const specFileUrl = specFileItem?.specificationFileUrl?.trim();
                        const specFileName = specFileItem?.specificationFileName?.trim();

                        const hasSpecText = Boolean(specTextItem?.specification);

                        // İnceleme durumları kontrolü (En son inceleme/bırakma logu)
                        const inspectionInfo = inspectionStatusMap[batch.batchId] || { status: 'none' as const, inspectorName: '' };
                        const isCurrentlyInspected = inspectionInfo.status === 'inspecting';
                        const isReleased = inspectionInfo.status === 'released';
                        const lastInspectorName = inspectionInfo.inspectorName;

                        const cell = 'border border-base-200 px-4 py-4 align-top';

                        return (
                          <tr key={batch.batchId} className="transition-colors hover:bg-base-200/40">
                            {/* Talep / İş Kodu */}
                            <td className={`${cell} whitespace-nowrap`}>
                              <p className="text-sm font-medium text-base-content">
                                {batch.batchId.startsWith('SINGLE-') ? 'TEKLİ TALEP' : batch.batchId}
                              </p>
                              <div className="mt-1 flex flex-col items-start gap-1">
                                {hasSpecFile && specFileUrl && (
                                  <a
                                    href={specFileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                    title={specFileName || 'Teknik Şartname Dosyasını İndir / Oku (PDF/Word/RAR)'}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <PaperClipIcon className="h-3.5 w-3.5" />
                                    <span>Şartname Dosyası</span>
                                  </a>
                                )}
                                {hasSpecText && !hasSpecFile && (
                                  <button
                                    type="button"
                                    className="inline-flex items-center gap-1 text-xs font-medium text-base-content/60 hover:text-primary"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleOpenInspectModal(batch);
                                    }}
                                    title="Teknik Şartname Metni Var (Görmek için tıklayın)"
                                  >
                                    <ClipboardDocumentListIcon className="h-3.5 w-3.5" /> Metin Şartname Var
                                  </button>
                                )}
                              </div>
                            </td>

                            {/* Talep Eden (kullanıcı hücresi: ad + e-posta) */}
                            <td className={`${cell} whitespace-nowrap`}>
                              <p className="text-sm font-medium text-base-content">{batch.requester?.name || 'Kullanıcı'}</p>
                              <span className="text-sm font-normal text-base-content/60">{batch.requester?.email}</span>
                            </td>

                            {/* Malzemelerin Özeti */}
                            <td className={`${cell} min-w-[220px]`}>
                              <div className="space-y-2">
                                {batch.items.slice(0, 3).map((item) => {
                                  const hasGiven = item.givenQuantity !== undefined && item.givenQuantity > 0;
                                  const isApproved = item.status === 'approved';
                                  const givenVal = item.givenQuantity || 0;
                                  const remainingVal = item.remainingQuantity !== undefined ? item.remainingQuantity : Math.max(0, item.quantity - givenVal);

                                  return (
                                    <div key={item._id} className="text-sm text-base-content">
                                      <span className="font-medium">{item.materialName}</span>{' '}
                                      <span className="text-base-content/60">({item.quantity} {item.unit})</span>
                                      {(hasGiven || isApproved) && (
                                        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs font-medium">
                                          <span className="text-base-content/60">Depodan: {givenVal} {item.unit}</span>
                                          <span className={remainingVal > 0 ? 'text-amber-600' : 'text-emerald-600'}>
                                            {remainingVal > 0 ? `Kalan: ${remainingVal} ${item.unit}` : 'Tamamı Depodan'}
                                          </span>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                                {batch.items.length > 3 && (
                                  <div className="text-xs font-medium text-primary">
                                    +{batch.items.length - 3} malzeme daha
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Tarih */}
                            <td className={`${cell} whitespace-nowrap text-sm text-base-content`}>
                              {formattedDate}
                            </td>

                            {/* Durum */}
                            <td className={`${cell} whitespace-nowrap`}>
                              {batch.status === 'pending_supervisor' && (
                                <UiStatusBadge tone="warning" icon={null}>
                                  1. Aşama Bekliyor
                                </UiStatusBadge>
                              )}
                              {batch.status === 'pending_mali_isler' && (
                                <UiStatusBadge tone="info" icon={null}>
                                  2. Aşama (Satın Alma) Bekliyor
                                </UiStatusBadge>
                              )}
                              {batch.status === 'partially_delivered' && (
                                <UiStatusBadge tone="neutral" icon={null}>
                                  Kısmi Verildi (Satın Alınıyor)
                                </UiStatusBadge>
                              )}
                              {batch.status === 'approved' && (
                                <UiStatusBadge tone="success" icon={null}>
                                  Tamamlandı (Teslim Edildi)
                                </UiStatusBadge>
                              )}
                              {batch.status === 'rejected' && (
                                <UiStatusBadge tone="danger" icon={null}>
                                  Reddedildi
                                </UiStatusBadge>
                              )}
                            </td>

                            {/* İnceleme durumu ve log sayaçları (yalnızca inceleyen roller) */}
                            {isReviewer && (
                            <td className={`${cell} whitespace-nowrap`}>
                              <div className="space-y-1 text-xs">
                                {isCurrentlyInspected ? (
                                  <UiStatusBadge tone="neutral" icon={null}>
                                    İnceleyen: {lastInspectorName}
                                  </UiStatusBadge>
                                ) : isReleased ? (
                                  <UiStatusBadge tone="warning" icon={null}>
                                    Bırakıldı ({lastInspectorName})
                                  </UiStatusBadge>
                                ) : (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full font-medium bg-base-200 text-base-content/60">
                                    Henüz İncelenmedi
                                  </span>
                                )}
                                <p className="text-base-content/60">
                                  İnceleme: <span className="font-medium text-base-content">{logData.counts.inspectCount}</span>
                                  {' · '}
                                  İndirme: <span className="font-medium text-base-content">{logData.counts.downloadCount}</span>
                                </p>
                              </div>
                            </td>
                            )}

                            {/* İşlem (ikon butonları) */}
                            <td className={`${cell} whitespace-nowrap`}>
                              <div className="flex w-full items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() => handleOpenInspectModal(batch)}
                                  className="text-base-content/50 transition hover:text-primary"
                                  title={isReviewer ? 'Talebi ve Malzemeleri İncele / İşlem Yap' : 'Talebi Görüntüle'}
                                  aria-label={isReviewer ? 'İncele / İşlem Yap' : 'Talebi Görüntüle'}
                                >
                                  <EyeIcon className="h-5 w-5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenPrintModal(batch)}
                                  className="text-base-content/50 transition hover:text-primary"
                                  title="Bu Talebin Çıktısını Al / İndir"
                                  aria-label="Çıktı Al / İndir"
                                >
                                  <PrinterIcon className="h-5 w-5" />
                                </button>
                                {hasSpecFile && specFileUrl && (
                                  <a
                                    href={specFileUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => recordActionLog(batch.batchId, 'DOWNLOAD', 'Şartname dosyası indirildi')}
                                    className="text-base-content/50 transition hover:text-primary"
                                    title={`Şartname Dosyasını İndir${specFileName ? `: ${specFileName}` : ''}`}
                                    aria-label="Şartname Dosyasını İndir"
                                  >
                                    <PaperClipIcon className="h-5 w-5" />
                                  </a>
                                )}
                                {isReviewer && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenLogModal(batch)}
                                    className="text-base-content/50 transition hover:text-base-content"
                                    title="Log Detaylarını Gör"
                                    aria-label="Log Detaylarını Gör"
                                  >
                                    <ClipboardDocumentCheckIcon className="h-5 w-5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Alt bilgi + sayfalama */}
                <div className="rounded-b-xl border border-t-0 border-base-200 py-4 pe-4 ps-[18px]">
                  <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
                    <p className="border-b border-base-200 pb-3 text-center text-sm font-medium text-base-content/60 xl:border-b-0 xl:pb-0 xl:text-start">
                      {sortedBatches.length} kayıttan {pageStart + 1}-{Math.min(pageStart + pageSize, sortedBatches.length)} arası gösteriliyor
                    </p>
                    <div className="flex items-center justify-center">
                      <button
                        type="button"
                        disabled={safePage === 1}
                        onClick={() => setCurrentPage(safePage - 1)}
                        className="me-2.5 flex h-10 items-center justify-center rounded-lg border border-base-300 bg-base-100 px-3.5 py-2.5 text-sm text-base-content/80 hover:bg-base-200 disabled:opacity-50"
                      >
                        Önceki
                      </button>
                      <div className="flex items-center gap-2">
                        {pageNumbers.map((p, idx) => (
                          <React.Fragment key={p}>
                            {idx > 0 && p - pageNumbers[idx - 1] > 1 && <span className="text-base-content/40">…</span>}
                            <button
                              type="button"
                              onClick={() => setCurrentPage(p)}
                              className={`flex h-10 w-10 items-center justify-center rounded-lg text-sm font-medium ${
                                p === safePage
                                  ? 'bg-primary text-primary-content'
                                  : 'text-base-content/80 hover:bg-primary/10 hover:text-primary'
                              }`}
                            >
                              {p}
                            </button>
                          </React.Fragment>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={safePage === totalPages}
                        onClick={() => setCurrentPage(safePage + 1)}
                        className="ms-2.5 flex h-10 items-center justify-center rounded-lg border border-base-300 bg-base-100 px-3.5 py-2.5 text-sm text-base-content/80 hover:bg-base-200 disabled:opacity-50"
                      >
                        Sonraki
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* BATCH DETAIL / ACTIONS MODAL */}
      <Transition.Root show={isBatchDetailModalOpen} as={Fragment}>
        <Dialog as="div" className="relative z-50" onClose={() => setIsBatchDetailModalOpen(false)}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-base-content/40 backdrop-blur-md" />
          </Transition.Child>

          <div className="fixed inset-0 z-10 overflow-y-auto p-2 flex items-center justify-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="w-full max-w-5xl max-h-[94vh] bg-base-100 rounded-3xl shadow-2xl border border-base-200 flex flex-col overflow-hidden">
                {selectedBatch && (() => {
                  const b = selectedBatch;
                  const specItem = b.items.find((i) => Boolean(i.specificationFileUrl && i.specificationFileUrl.trim()));
                  const modalSpecUrl = specItem?.specificationFileUrl?.trim();
                  const modalSpecName = b.items.find((i) => i.specificationFileName)?.specificationFileName || 'Ekli Şartname Belgesi';
                  const sharedDesc = b.items.find((i) => i.description)?.description;
                  const sharedSpec = b.items.find((i) => i.specification)?.specification;

                  const doneCount = b.items.filter((i) => i.status === 'approved').length;
                  const rejectedCount = b.items.filter((i) => i.status === 'rejected').length;
                  const waitingCount = b.items.length - doneCount - rejectedCount;
                  const rejectedAtStage = b.items.some((i) => i.maliIslerReviewedAt) ? 2 : 1;
                  const notedItems = b.items.filter((i) => i.supervisorNote || i.maliIslerNote);

                  return (
                    <div className="flex flex-col h-full overflow-hidden">
                      {/* Üst başlık: kod, durum, adım göstergesi */}
                      <div className="px-6 pt-5 pb-5 border-b border-base-200 shrink-0 space-y-5">
                        <div className="flex items-start justify-between gap-4">
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="badge badge-primary font-black text-xs">
                                {b.batchId.startsWith('SINGLE-') ? 'TEKLİ TALEP' : b.batchId}
                              </span>
                              <RequestStatusBadge status={b.status} />
                              <span className="text-xs text-base-content/50 font-semibold">
                                {new Date(b.createdAt).toLocaleDateString('tr-TR', { day: '2-digit', month: 'long', year: 'numeric' })}
                              </span>
                            </div>
                            <h3 className="text-xl font-black text-base-content flex items-center gap-2">
                              <ShoppingBagIcon className="h-6 w-6 text-primary shrink-0" />
                              {isReviewer ? 'Talep İnceleme' : 'Talep Detayı'}
                            </h3>
                          </div>
                          <button
                            onClick={() => setIsBatchDetailModalOpen(false)}
                            className="btn btn-ghost btn-sm btn-square rounded-xl"
                            aria-label="Kapat"
                          >
                            <XMarkIcon className="h-5 w-5" />
                          </button>
                        </div>

                        <RequestStepper status={b.status} rejectedAtStage={rejectedAtStage} />
                      </div>

                      {/* Kaydırılabilir gövde */}
                      <div className="p-6 overflow-y-auto flex-1 space-y-6">
                        {feedback && (
                          <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
                            {feedback.text}
                          </Alert>
                        )}

                        {/* Bilgi kartları */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div className="p-4 rounded-2xl border border-base-200 bg-base-200/40 space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wide text-base-content/50">Talep Eden</div>
                            <div className="flex items-center gap-2 min-w-0">
                              <UserCircleIcon className="h-8 w-8 text-primary shrink-0" />
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-base-content truncate">{b.requester?.name || 'Kullanıcı'}</p>
                                <p className="text-xs text-base-content/60 truncate">{b.requester?.email}</p>
                              </div>
                            </div>
                            {b.location && <p className="text-xs text-base-content/60">Teslim yeri: <span className="font-semibold text-base-content/80">{b.location}</span></p>}
                          </div>

                          <div className="p-4 rounded-2xl border border-base-200 bg-base-200/40 space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wide text-base-content/50">Durum Özeti</div>
                            <p className="text-sm font-bold text-base-content">{b.items.length} kalem malzeme</p>
                            <div className="flex flex-wrap gap-1.5 text-xs font-semibold">
                              <span className="px-2 py-0.5 rounded-full bg-status-success-bg text-status-success-fg">{doneCount} tamamlandı</span>
                              <span className="px-2 py-0.5 rounded-full bg-status-warning-bg text-status-warning-fg">{waitingCount} bekliyor</span>
                              {rejectedCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-status-danger-bg text-status-danger-fg">{rejectedCount} reddedildi</span>
                              )}
                            </div>
                          </div>

                          <div className="p-4 rounded-2xl border border-base-200 bg-base-200/40 space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wide text-base-content/50">Dosya ve Çıktı</div>
                            {modalSpecUrl ? (
                              <a
                                href={modalSpecUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => recordActionLog(b.batchId, 'DOWNLOAD', 'Şartname dosyası indirildi')}
                                className="flex items-center gap-2 text-sm font-semibold text-primary hover:underline min-w-0"
                                title="Şartname dosyasını indir / aç"
                              >
                                <PaperClipIcon className="h-4 w-4 shrink-0" />
                                <span className="truncate">{modalSpecName}</span>
                              </a>
                            ) : (
                              <p className="text-xs text-base-content/50">Ekli şartname dosyası yok.</p>
                            )}
                            <div className="flex flex-wrap gap-2">
                              {modalSpecUrl && (
                                <a
                                  href={modalSpecUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={() => recordActionLog(b.batchId, 'DOWNLOAD', 'Şartname dosyası indirildi')}
                                  className="btn btn-outline btn-xs gap-1.5 rounded-lg font-bold"
                                >
                                  <ArrowDownTrayIcon className="h-3.5 w-3.5" />
                                  Dosyayı İndir
                                </a>
                              )}
                              <button
                                onClick={() => {
                                  setIsBatchDetailModalOpen(false);
                                  handleOpenPrintModal(b);
                                }}
                                className="btn btn-primary btn-xs gap-1.5 rounded-lg font-bold text-white"
                              >
                                <PrinterIcon className="h-3.5 w-3.5" />
                                Çıktı Al / PDF
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Toplu işlem çubuğu (yalnızca inceleyen roller) */}
                        {isReviewer && (
                          <div className="flex flex-wrap items-center justify-between gap-3 bg-base-200/70 p-3 rounded-2xl border border-base-200">
                            <div className="flex items-center gap-2 flex-wrap">
                              <button
                                onClick={() => {
                                  handleReleaseInspect(b);
                                  setIsBatchDetailModalOpen(false);
                                }}
                                className="btn btn-outline btn-warning btn-xs gap-1.5 rounded-lg font-bold"
                                title="İncelemeyi Bırak"
                              >
                                <ArrowUturnLeftIcon className="h-3.5 w-3.5" />
                                İncelemeyi Bırak
                              </button>
                              <button
                                onClick={() => handleOpenLogModal(b)}
                                className="btn btn-outline btn-secondary btn-xs gap-1.5 rounded-lg font-bold"
                              >
                                <ClipboardDocumentCheckIcon className="h-3.5 w-3.5" />
                                Loglar
                              </button>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                              {b.items.some((i) => (isAdmin || isSupervisor) && i.status === 'pending_supervisor') && (
                                <button
                                  onClick={() => handleBulkApproveBatch(b, 'approve')}
                                  className="btn btn-success btn-xs md:btn-sm gap-1.5 rounded-xl font-extrabold text-white"
                                  title="Bu işe ait TÜM malzemeleri 1. Aşamada tek tıkla toplu onaylar"
                                >
                                  <CheckCircleIcon className="h-4 w-4" />
                                  <span>1. Aşama Tümünü Onayla ({b.items.filter((i) => i.status === 'pending_supervisor').length})</span>
                                </button>
                              )}

                              {b.items.some((i) => (isAdmin || isMaliIsler) && (i.status === 'pending_mali_isler' || i.status === 'partially_delivered')) && (
                                <button
                                  onClick={() => handleBulkApproveBatch(b, 'approve')}
                                  className="btn btn-success btn-xs md:btn-sm gap-1.5 rounded-xl font-extrabold text-white"
                                  title="Bu işe ait malzemeleri 2. Aşamada (Mali İşler/Satın Alma) girilen miktarlara göre toplu işleme alır"
                                >
                                  <CheckCircleIcon className="h-4 w-4" />
                                  <span>2. Aşama Tümünü İşle ({b.items.filter((i) => i.status === 'pending_mali_isler' || i.status === 'partially_delivered').length})</span>
                                </button>
                              )}

                              {b.items.some((i) => i.status === 'pending_supervisor' || i.status === 'pending_mali_isler' || i.status === 'partially_delivered') && (
                                <button
                                  onClick={() => handleBulkApproveBatch(b, 'reject')}
                                  className="btn btn-error btn-outline btn-xs md:btn-sm gap-1.5 rounded-xl font-bold"
                                  title="Bu işe ait bekleyen tüm malzemeleri reddeder"
                                >
                                  <XCircleIcon className="h-4 w-4" />
                                  <span>Tümünü Reddet</span>
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Malzeme listesi */}
                        <div className="space-y-2">
                          <h4 className="text-xs font-extrabold uppercase tracking-wide text-base-content/60">
                            Talep Edilen Malzemeler ({b.items.length})
                          </h4>
                          <ul className="rounded-2xl border border-base-200 divide-y divide-base-200 overflow-hidden">
                            {b.items.map((item, idx) => {
                              const currentGiven = itemGivenQuantities[item._id] !== undefined ? itemGivenQuantities[item._id] : (item.givenQuantity || 0);
                              const currentRemaining = Math.max(0, item.quantity - currentGiven);

                              const canSupervisorApprove = (isAdmin || isSupervisor) && item.status === 'pending_supervisor';
                              const isSameUserAsSupervisor = item.supervisorReviewer?._id === currentUser?._id;
                              const canMaliIslerApprove =
                                (isAdmin || isMaliIsler) &&
                                (item.status === 'pending_mali_isler' || item.status === 'partially_delivered' || (item.status === 'approved' && currentRemaining > 0)) &&
                                (!isSameUserAsSupervisor || isAdmin);

                              const isOwner = currentUser?._id && item.requester?._id && String(item.requester._id) === String(currentUser._id);
                              const canEdit = (isOwner || isAdmin || isMaliIsler) && item.status !== 'approved';
                              const hasActions = canEdit || canSupervisorApprove || canMaliIslerApprove;
                              const pct = item.quantity > 0 ? Math.min(100, Math.round((currentGiven / item.quantity) * 100)) : 0;

                              return (
                                <li key={item._id} className="p-4 flex flex-col lg:flex-row lg:items-center gap-4 bg-base-100">
                                  <div className="flex items-start gap-3 flex-1 min-w-0">
                                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-base-200 text-xs font-black text-base-content/70">
                                      {idx + 1}
                                    </span>
                                    <div className="min-w-0 space-y-1">
                                      <p className="text-sm font-bold text-base-content break-words">{item.materialName}</p>
                                      <div className="flex flex-wrap items-center gap-2 text-xs">
                                        <span className="badge badge-ghost badge-sm font-semibold">{item.materialType}</span>
                                        <span className="font-bold text-base-content/80">Talep: {item.quantity} {item.unit}</span>
                                      </div>
                                    </div>
                                  </div>

                                  {/* Karşılanan miktar */}
                                  <div className="lg:w-60 space-y-1.5">
                                    {canMaliIslerApprove ? (
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[11px] font-semibold text-base-content/60">Depodan verilen:</span>
                                        <input
                                          type="number"
                                          min={0}
                                          max={item.quantity}
                                          value={currentGiven}
                                          onChange={(e) => handleGivenQuantityChange(item._id, e.target.value, item.quantity)}
                                          className="input input-bordered input-xs w-16 text-center font-black text-primary border-primary/50 rounded-lg bg-base-100"
                                          title={`Depodan verilecek adedi giriniz (En fazla ${item.quantity})`}
                                          aria-label={`${item.materialName} depodan verilen miktar`}
                                        />
                                        <span className="text-[11px] font-semibold text-base-content/60">{item.unit}</span>
                                      </div>
                                    ) : (
                                      <p className="text-xs font-semibold text-base-content/70">
                                        Depodan verilen: <span className="font-black text-base-content">{currentGiven} {item.unit}</span>
                                      </p>
                                    )}
                                    <progress
                                      className={`progress w-full h-1.5 ${currentRemaining === 0 ? 'progress-success' : 'progress-info'}`}
                                      value={pct}
                                      max={100}
                                      aria-label="Karşılanma oranı"
                                    />
                                    <p className={`text-[11px] font-bold ${currentRemaining === 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                                      {currentRemaining === 0 ? 'Tamamı depodan karşılandı' : `${currentRemaining} ${item.unit} satın alınacak`}
                                    </p>
                                  </div>

                                  <div className="lg:w-44 flex lg:justify-center">
                                    <RequestStatusBadge status={item.status} remaining={item.remainingQuantity !== undefined ? item.remainingQuantity : currentRemaining} />
                                  </div>

                                  {hasActions && (
                                    <div className="flex items-center gap-1.5 flex-wrap lg:w-52 lg:justify-end">
                                      {canEdit && (
                                        <button
                                          onClick={() => handleOpenEditModal(item)}
                                          className="btn btn-warning btn-xs font-bold rounded-lg"
                                          title="Talebini Düzenle"
                                        >
                                          Düzenle
                                        </button>
                                      )}
                                      {canSupervisorApprove && (
                                        <>
                                          <button
                                            onClick={() => handleOpenReviewModal(item, 'approve')}
                                            className="btn btn-primary btn-xs font-bold rounded-lg"
                                          >
                                            1. Aşama Onayla
                                          </button>
                                          <button
                                            onClick={() => handleOpenReviewModal(item, 'reject')}
                                            className="btn btn-error btn-xs text-white font-bold rounded-lg"
                                          >
                                            Reddet
                                          </button>
                                        </>
                                      )}
                                      {canMaliIslerApprove && (
                                        <>
                                          <button
                                            onClick={() => handleOpenReviewModal(item, 'approve')}
                                            className={`btn btn-xs text-white font-bold rounded-lg ${currentRemaining === 0 ? 'btn-success' : 'btn-info'}`}
                                            title={currentRemaining === 0 ? 'Tümü teslim edildi, tamamla ve onayla' : 'Kısmi teslimatı kaydet / güncelle'}
                                          >
                                            {currentRemaining === 0 ? 'Tamamla ve Onayla' : 'Teslim Et / Güncelle'}
                                          </button>
                                          <button
                                            onClick={() => handleOpenReviewModal(item, 'reject')}
                                            className="btn btn-error btn-xs text-white font-bold rounded-lg"
                                          >
                                            Reddet
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </div>

                        {/* İnceleme notları (talep sahibi neden reddedildiğini / ne not düşüldüğünü görebilsin) */}
                        {notedItems.length > 0 && (
                          <div className="space-y-2">
                            <h4 className="text-xs font-extrabold uppercase tracking-wide text-base-content/60">İnceleme Notları</h4>
                            <div className="space-y-2">
                              {notedItems.map((item) => (
                                <div key={item._id} className="p-3 rounded-2xl border border-base-200 bg-base-200/40 text-xs space-y-1">
                                  <p className="font-bold text-base-content">{item.materialName}</p>
                                  {item.supervisorNote && (
                                    <p className="text-base-content/80">
                                      <span className="font-semibold">1. Aşama{item.supervisorReviewer?.name ? ` (${item.supervisorReviewer.name})` : ''}:</span> {item.supervisorNote}
                                    </p>
                                  )}
                                  {item.maliIslerNote && (
                                    <p className="text-base-content/80">
                                      <span className="font-semibold">Satın Alma / Mali İşler{item.maliIslerReviewer?.name ? ` (${item.maliIslerReviewer.name})` : ''}:</span> {item.maliIslerNote}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Gerekçe & şartname metni */}
                        {(sharedDesc || sharedSpec) && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {sharedDesc && (
                              <div className="p-4 bg-base-200/50 rounded-2xl border border-base-200 space-y-1">
                                <div className="font-extrabold text-xs text-base-content flex items-center gap-1.5">
                                  <DocumentTextIcon className="h-4 w-4 text-primary" />
                                  Talep Gerekçesi / Açıklama
                                </div>
                                <p className="text-xs text-base-content/80 leading-relaxed whitespace-pre-line">{sharedDesc}</p>
                              </div>
                            )}
                            {sharedSpec && (
                              <div className="p-4 bg-base-200/50 rounded-2xl border border-base-200 space-y-1">
                                <div className="font-extrabold text-xs text-base-content flex items-center gap-1.5">
                                  <ClipboardDocumentListIcon className="h-4 w-4 text-secondary" />
                                  Teknik Şartname / Özel Detaylar
                                </div>
                                <p className="text-xs text-base-content/80 leading-relaxed whitespace-pre-line">{sharedSpec}</p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Alt çubuk */}
                      <div className="px-6 py-3 border-t border-base-200 bg-base-200/40 shrink-0 flex items-center justify-between gap-3">
                        <div className="text-xs font-semibold text-base-content/60">
                          Toplam {b.items.length} kalem malzeme
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setIsBatchDetailModalOpen(false);
                              handleOpenPrintModal(b);
                            }}
                            className="btn btn-outline btn-sm gap-1.5 rounded-xl font-bold"
                          >
                            <PrinterIcon className="h-4 w-4" />
                            Çıktı Al
                          </button>
                          <button
                            onClick={() => setIsBatchDetailModalOpen(false)}
                            className="btn btn-primary btn-sm rounded-xl font-bold text-white"
                          >
                            Kapat
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </Dialog>
      </Transition.Root>

      {/* LOG HISTORY MODAL */}
      <Transition.Root show={isLogModalOpen} as={Fragment}>
        <Dialog as="div" className="relative z-50" onClose={() => setIsLogModalOpen(false)}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-base-content/40 backdrop-blur-md" />
          </Transition.Child>

          <div className="fixed inset-0 z-10 overflow-y-auto p-4 flex items-center justify-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="w-full max-w-2xl bg-base-100 rounded-3xl p-6 md:p-8 shadow-2xl border border-base-200 space-y-6">
                <div className="flex items-center justify-between border-b border-base-200 pb-3">
                  <div>
                    <h3 className="text-lg font-black text-base-content flex items-center gap-2">
                      <ClipboardDocumentCheckIcon className="h-6 w-6 text-primary" />
                      Erişim ve Tıklama Logları
                    </h3>
                    <p className="text-xs text-base-content/60 mt-0.5">
                      İncele, İncelemeyi Bırak ve İndir butonlarına kimlerin kaç kez tıkladığı anlık kayıt altına alınır.
                    </p>
                  </div>
                  <button
                    onClick={() => setIsLogModalOpen(false)}
                    className="btn btn-ghost btn-xs btn-square rounded-xl"
                    aria-label="Kapat"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                </div>

                {/* Log Summary Statistics */}
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3.5 bg-primary/10 rounded-2xl border border-primary/20 text-center">
                    <div className="text-xs font-bold text-primary">Toplam İnceleme</div>
                    <div className="text-xl font-black text-primary">{activeLogCounts.inspectCount} kez</div>
                  </div>
                  <div className="p-3.5 bg-secondary/10 rounded-2xl border border-secondary/20 text-center">
                    <div className="text-xs font-bold text-secondary">Toplam İndirme</div>
                    <div className="text-xl font-black text-secondary">{activeLogCounts.downloadCount} kez</div>
                  </div>
                  <div className="p-3.5 bg-accent/10 rounded-2xl border border-accent/20 text-center">
                    <div className="text-xs font-bold text-accent">Toplam Tıklama</div>
                    <div className="text-xl font-black text-accent">{activeLogCounts.totalClicks} kez</div>
                  </div>
                </div>

                {/* Detailed Logs List */}
                <div className="space-y-2">
                  <h4 className="font-bold text-xs text-base-content/70">Zaman Damgalı İşlem Logları</h4>

                  {loadingLogs ? (
                    <div className="p-8 text-center">
                      <span className="loading loading-spinner loading-sm text-primary"></span>
                    </div>
                  ) : activeLogs.length === 0 ? (
                    <div className="p-8 text-center border border-dashed rounded-2xl text-xs text-base-content/50 font-bold">
                      Henüz kaydedilmiş bir tıklama / erişim logu bulunmuyor.
                    </div>
                  ) : (
                    <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                      {activeLogs.map((log) => {
                        const dateStr = log.createdAt ? new Date(log.createdAt).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';

                        let badgeClass = 'bg-primary/10 text-primary';
                        let actionLabel = 'İnceleme / İşlem Yap';
                        if (log.action === 'DOWNLOAD') {
                          badgeClass = 'bg-secondary/10 text-secondary';
                          actionLabel = 'İndirme / Çıktı';
                        } else if (log.action === 'RELEASE_INSPECT') {
                          badgeClass = 'bg-status-warning-bg text-status-warning-fg';
                          actionLabel = 'İnceleme Bırakıldı';
                        } else if (log.action === 'REVIEW_APPROVE') {
                          badgeClass = 'bg-status-success-bg text-status-success-fg';
                          actionLabel = 'Onay Verildi';
                        } else if (log.action === 'REVIEW_REJECT') {
                          badgeClass = 'bg-status-danger-bg text-status-danger-fg';
                          actionLabel = 'Reddet Kararı';
                        }

                        return (
                          <div
                            key={log._id}
                            className="p-3 rounded-2xl bg-base-200/40 border border-base-200 text-xs flex items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5">
                              <div className="font-bold text-base-content flex items-center gap-1.5">
                                <UserCircleIcon className="h-4 w-4 text-base-content/60" />
                                {log.userName} ({log.userEmail})
                              </div>
                              <div className="text-[11px] text-base-content/60">
                                {log.actionDetails || 'Aksiyon tamamlandı'}
                              </div>
                            </div>

                            <div className="text-right space-y-1">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badgeClass}`}>
                                {actionLabel}
                              </span>
                              <div className="text-[10px] text-base-content/50 font-mono">
                                {dateStr}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-2 border-t border-base-200">
                  <button
                    onClick={() => setIsLogModalOpen(false)}
                    className="btn btn-ghost btn-sm rounded-xl font-bold"
                  >
                    Kapat
                  </button>
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </Dialog>
      </Transition.Root>

      {/* INDIVIDUAL ITEM REVIEW ACTION MODAL */}
      <Transition.Root show={isReviewModalOpen} as={Fragment}>
        <Dialog as="div" className="relative z-50" onClose={() => setIsReviewModalOpen(false)}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-base-content/40 backdrop-blur-md" />
          </Transition.Child>

          <div className="fixed inset-0 z-10 overflow-y-auto p-4 flex items-center justify-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="w-full max-w-md bg-base-100 rounded-3xl p-6 shadow-2xl border border-base-200 space-y-4">
                <div className="flex items-center justify-between border-b border-base-200 pb-3">
                  <Dialog.Title className="text-lg font-black text-base-content flex items-center gap-2">
                    <ShoppingBagIcon className="h-5 w-5 text-primary" />
                    Malzeme Talebi Değerlendirme
                  </Dialog.Title>
                  <button
                    onClick={() => setIsReviewModalOpen(false)}
                    className="btn btn-ghost btn-xs btn-square rounded-xl"
                    aria-label="Kapat"
                  >
                    <XMarkIcon className="h-4 w-4" />
                  </button>
                </div>

                {feedback && (
                  <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
                    {feedback.text}
                  </Alert>
                )}

                {reviewItem && (() => {
                  const itemSpecUrl = reviewItem.specificationFileUrl?.trim() || requests.find(r => r.batchId === reviewItem.batchId && r.specificationFileUrl)?.specificationFileUrl?.trim();
                  const itemSpecName = reviewItem.specificationFileName?.trim() || requests.find(r => r.batchId === reviewItem.batchId && r.specificationFileName)?.specificationFileName?.trim();

                  return (
                    <div className="space-y-4">
                      <div className="p-3.5 bg-base-200/70 rounded-2xl text-xs space-y-2 border border-base-200">
                        <div className="font-bold text-base-content text-sm">
                          {reviewItem.materialName} ({reviewItem.quantity} {reviewItem.unit})
                        </div>
                        <div className="text-base-content/70 font-semibold">Cinsi: {reviewItem.materialType}</div>
                        <div className="text-base-content/70 font-semibold">Talep Eden: {reviewItem.requester?.name}</div>

                        {reviewItem.description && (
                          <div className="pt-2 border-t border-base-300/60">
                            <span className="font-extrabold text-base-content flex items-center gap-1">
                              <DocumentTextIcon className="h-3.5 w-3.5 text-primary" />
                              Talep Gerekçesi / Açıklama:
                            </span>
                            <p className="text-[11px] text-base-content/80 mt-0.5 leading-relaxed">{reviewItem.description}</p>
                          </div>
                        )}

                        {reviewItem.specification && (
                          <div className="pt-2 border-t border-base-300/60">
                            <span className="font-extrabold text-base-content flex items-center gap-1">
                              <ClipboardDocumentListIcon className="h-3.5 w-3.5 text-secondary" />
                              Teknik Şartname Metni:
                            </span>
                            <p className="text-[11px] text-base-content/80 mt-0.5 leading-relaxed">{reviewItem.specification}</p>
                          </div>
                        )}

                        {itemSpecUrl && (
                          <div className="pt-2 border-t border-base-300/60">
                            <a
                              href={itemSpecUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-accent btn-xs gap-1.5 font-bold rounded-xl text-white shadow-xs w-full py-2 flex items-center justify-center"
                            >
                              <PaperClipIcon className="h-4 w-4" />
                              {itemSpecName || 'Ekli Şartname Dosyasını İndir / Oku (PDF/Word/RAR)'}
                            </a>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="label text-xs font-bold">Karar</label>
                        <div className="font-bold text-sm">
                          {reviewAction === 'approve' ? (
                            reviewItem.status === 'pending_supervisor' ? (
                              <span className="text-primary">1. Aşama Onay Ver (Satın Almaya Aktar)</span>
                            ) : (reviewItem.quantity - modalGivenQuantity === 0) ? (
                              <span className="text-emerald-600">2. Aşama Tamamlandı (Tümü Teslim Edildi - Onayla)</span>
                            ) : (
                              <span className="text-indigo-600">Kısmi Teslimat Olarak Kaydet ({modalGivenQuantity} Verildi, {Math.max(0, reviewItem.quantity - modalGivenQuantity)} Satın Alınacak)</span>
                            )
                          ) : (
                            <span className="text-rose-600">Talebi Reddet</span>
                          )}
                        </div>
                      </div>

                      {reviewAction === 'approve' && (reviewItem.status === 'pending_mali_isler' || reviewItem.status === 'partially_delivered' || reviewItem.status === 'approved') && (
                        <div className="p-3.5 bg-sky-500/10 rounded-2xl border border-sky-500/20 space-y-2.5">
                          <div className="flex items-center justify-between text-xs font-black text-sky-800 dark:text-sky-300">
                            <span>Malzeme Temin Dağılımı</span>
                            <span className="badge badge-primary badge-sm font-bold">Talep: {reviewItem.quantity} {reviewItem.unit}</span>
                          </div>

                          <div className="grid grid-cols-2 gap-3 pt-1">
                            <div>
                              <label className="label text-[11px] font-bold py-0.5 text-base-content/70">
                                Depodan Verilen
                              </label>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={0}
                                  max={reviewItem.quantity}
                                  value={modalGivenQuantity}
                                  onChange={(e) => {
                                    if (e.target.value === '') {
                                      setModalGivenQuantity(0);
                                      return;
                                    }
                                    const parsed = Number(e.target.value);
                                    if (isNaN(parsed)) return;
                                    const clamped = Math.max(0, Math.min(parsed, reviewItem.quantity));
                                    setModalGivenQuantity(clamped);
                                  }}
                                  className="input input-bordered input-sm w-full font-black text-primary rounded-xl"
                                  placeholder="0"
                                />
                                <span className="text-xs font-bold text-base-content/60">{reviewItem.unit}</span>
                              </div>
                              <span className="text-[10px] text-base-content/50 mt-0.5 block">Depo stoğundan verilecek</span>
                            </div>

                            <div>
                              <label className="label text-[11px] font-bold py-0.5 text-base-content/70">
                                Kalan (Satın Alınacak)
                              </label>
                              <div className="h-8 flex items-center px-3 bg-base-100 border border-base-300 rounded-xl font-black text-xs text-amber-600">
                                {Math.max(0, reviewItem.quantity - modalGivenQuantity)} {reviewItem.unit}
                              </div>
                              <span className="text-[10px] text-base-content/50 mt-0.5 block">Satın alma birimi temin edecek</span>
                            </div>
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="label text-xs font-bold">Değerlendirme / Bütçe Notu (Opsiyonel)</label>
                        <textarea
                          className="textarea textarea-bordered textarea-sm w-full rounded-xl"
                          rows={3}
                          placeholder="Değerlendirme notunuzu yazınız..."
                          value={reviewNote}
                          onChange={(e) => setReviewNote(e.target.value)}
                        ></textarea>
                      </div>

                      <div className="flex justify-end gap-2 pt-2 border-t border-base-200">
                        <button
                          type="button"
                          onClick={() => setIsReviewModalOpen(false)}
                          className="btn btn-ghost btn-sm rounded-xl font-bold"
                        >
                          İptal
                        </button>
                        <button
                          onClick={handleSaveReview}
                          disabled={reviewSubmitting}
                          className={`btn btn-sm gap-1 rounded-xl font-bold text-white ${reviewAction === 'reject'
                              ? 'btn-error'
                              : reviewItem.status === 'pending_supervisor' || reviewItem.quantity - modalGivenQuantity === 0
                                ? 'btn-success'
                                : 'btn-info'
                            }`}
                        >
                          {reviewSubmitting ? (
                            <span className="loading loading-spinner loading-xs"></span>
                          ) : reviewAction === 'approve' && (reviewItem.status === 'pending_mali_isler' || reviewItem.status === 'partially_delivered' || reviewItem.status === 'approved') ? (
                            reviewItem.quantity - modalGivenQuantity === 0 ? 'Tamamla ve Onayla' : 'Kısmi Teslimatı Kaydet'
                          ) : (
                            'Onayla ve Kaydet'
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </Dialog>
      </Transition.Root>

      {/* EDIT MATERIAL ITEM MODAL */}
      <Transition.Root show={isEditModalOpen} as={Fragment}>
        <Dialog as="div" className="relative z-50" onClose={() => setIsEditModalOpen(false)}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-base-content/50 backdrop-blur-sm" />
          </Transition.Child>

          <div className="fixed inset-0 z-10 overflow-y-auto p-4 flex items-center justify-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="w-full max-w-lg bg-base-100 rounded-3xl p-6 md:p-8 shadow-2xl border border-base-200 space-y-6">
                <div className="flex items-center justify-between border-b border-base-200 pb-3">
                  <div>
                    <h3 className="text-lg font-black text-base-content flex items-center gap-2">
                      Malzeme Talebini Düzenle
                    </h3>
                    <p className="text-xs text-base-content/60 mt-0.5">
                      Talep bilgilerinizi düzenleyip güncelleyebilirsiniz.
                    </p>
                  </div>
                  <button
                    onClick={() => setIsEditModalOpen(false)}
                    className="btn btn-ghost btn-xs btn-square rounded-xl"
                    aria-label="Kapat"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                </div>

                {feedback && (
                  <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
                    {feedback.text}
                  </Alert>
                )}

                <div className="space-y-4 text-xs">
                  <div>
                    <label className="label font-bold text-base-content">Malzeme Adı *</label>
                    <input
                      type="text"
                      className="input input-bordered w-full rounded-xl text-xs font-bold"
                      value={editFormData.materialName}
                      onChange={(e) => setEditFormData({ ...editFormData, materialName: e.target.value })}
                      placeholder="Örn: A4 Fotokopi Kağıdı"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label font-bold text-base-content">Malzemenin Cinsi</label>
                      <select
                        className="select select-bordered w-full rounded-xl text-xs font-bold"
                        value={editFormData.materialType}
                        onChange={(e) => setEditFormData({ ...editFormData, materialType: e.target.value })}
                      >
                        <option value="Kırtasiye">Kırtasiye</option>
                        <option value="Temizlik">Temizlik</option>
                        <option value="Tıbbi Malzeme">Tıbbi Malzeme</option>
                        <option value="Teknik / Hırdavat">Teknik / Hırdavat</option>
                        <option value="Elektronik / BT">Elektronik / BT</option>
                        <option value="Demirbaş">Demirbaş</option>
                        <option value="Diğer">Diğer</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="label font-bold text-base-content">Miktar</label>
                        <input
                          type="number"
                          min="1"
                          className="input input-bordered w-full rounded-xl text-xs font-bold"
                          value={editFormData.quantity}
                          onChange={(e) => setEditFormData({ ...editFormData, quantity: Number(e.target.value) })}
                        />
                      </div>
                      <div>
                        <label className="label font-bold text-base-content">Birim Ölçeği</label>
                        <select
                          className="select select-bordered w-full rounded-xl text-xs font-bold"
                          value={isEditCustomUnit ? 'Diğer' : editFormData.unit}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'Diğer') {
                              setIsEditCustomUnit(true);
                              setEditFormData({ ...editFormData, unit: '' });
                            } else {
                              setIsEditCustomUnit(false);
                              setEditFormData({ ...editFormData, unit: val });
                            }
                          }}
                        >
                          {UNIT_OPTIONS.map((u) => (
                            <option key={u} value={u}>{u}</option>
                          ))}
                          <option value="Diğer">Diğer (Özel Belirt)</option>
                        </select>
                        {isEditCustomUnit && (
                          <input
                            type="text"
                            className="input input-bordered w-full rounded-xl text-xs font-bold mt-2"
                            placeholder="Birimi buraya yazınız..."
                            value={editFormData.unit}
                            onChange={(e) => setEditFormData({ ...editFormData, unit: e.target.value })}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="label font-bold text-base-content">Talep Gerekçesi / Açıklama</label>
                    <textarea
                      className="textarea textarea-bordered w-full rounded-xl text-xs"
                      rows={2}
                      value={editFormData.description}
                      onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                      placeholder="Neden talep edildiği..."
                    ></textarea>
                  </div>

                  <div>
                    <label className="label font-bold text-base-content">Teknik Şartname / Detaylar</label>
                    <textarea
                      className="textarea textarea-bordered w-full rounded-xl text-xs"
                      rows={2}
                      value={editFormData.specification}
                      onChange={(e) => setEditFormData({ ...editFormData, specification: e.target.value })}
                      placeholder="Ölçü, marka, model, standart vb..."
                    ></textarea>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-base-200">
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="btn btn-ghost btn-sm rounded-xl font-bold"
                  >
                    İptal
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    disabled={isEditingSubmitting || !editFormData.materialName.trim() || !editFormData.unit.trim()}
                    className="btn btn-primary btn-sm rounded-xl font-bold text-white gap-1"
                  >
                    {isEditingSubmitting ? <span className="loading loading-spinner loading-xs"></span> : 'Kaydet ve Güncelle'}
                  </button>
                </div>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </Dialog>
      </Transition.Root>

      {/* PRINT & OUTPUT REPORT MODAL */}
      <Transition.Root show={isPrintModalOpen} as={Fragment}>
        <Dialog as="div" className="relative z-50" onClose={() => setIsPrintModalOpen(false)}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-base-content/50 backdrop-blur-sm print:hidden" />
          </Transition.Child>

          <div className="fixed inset-0 z-10 overflow-y-auto p-4 flex items-center justify-center print:static print:block print:overflow-visible print:p-0">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="w-full max-w-4xl bg-white text-gray-900 rounded-3xl p-6 md:p-8 shadow-2xl border border-gray-200 space-y-6 print:max-w-none print:rounded-none print:shadow-none print:border-0 print:p-0">
                {/* Print Controls */}
                <div className="flex items-center justify-between border-b pb-4 print:hidden">
                  <div className="flex items-center gap-2">
                    <PrinterIcon className="h-6 w-6 text-blue-600" />
                    <h3 className="font-extrabold text-lg text-gray-900">
                      Malzeme Talep Resmi Çıktı / İndirme Belgesi
                    </h3>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleExportCSV}
                      className="btn btn-outline btn-sm gap-1.5 rounded-xl font-bold"
                    >
                      <ArrowDownTrayIcon className="h-4 w-4" />
                      CSV / Excel İndir
                    </button>
                    <button
                      onClick={() => window.print()}
                      className="btn btn-primary btn-sm gap-1.5 rounded-xl font-bold text-white"
                    >
                      <PrinterIcon className="h-4 w-4" />
                      Yazdır / PDF Olarak Kaydet
                    </button>
                    <button
                      onClick={() => setIsPrintModalOpen(false)}
                      className="btn btn-ghost btn-sm btn-square rounded-xl"
                      aria-label="Kapat"
                    >
                      <XMarkIcon className="h-5 w-5 text-gray-500" />
                    </button>
                  </div>
                </div>

                {/* Printable Document Area */}
                {(() => {
                  const printItems = printBatch ? printBatch.items : reportItems;
                  const distinctRequesters = new Set(printItems.map((i) => String(i.requester?._id || i.requester?.name || '')));
                  const requesterName = printBatch ? printBatch.requester?.name : (distinctRequesters.size > 1 ? 'Birden fazla personel' : (printItems[0]?.requester?.name || 'Sistem Kullanıcısı'));
                  const supervisorUser = printItems.find(i => i.supervisorReviewer)?.supervisorReviewer;
                  const maliIslerUser = printItems.find(i => i.maliIslerReviewer)?.maliIslerReviewer;

                  const supervisorName = supervisorUser ? supervisorUser.name : 'Onay Bekliyor / İşlem Yapılmadı';
                  const maliIslerName = maliIslerUser ? maliIslerUser.name : 'Onay Bekliyor / İşlem Yapılmadı';

                  const sharedDesc = printItems.find(i => i.description)?.description || '';
                  const sharedSpec = printItems.find(i => i.specification)?.specification || '';
                  const sharedSpecFileUrl = printItems.find(i => i.specificationFileUrl)?.specificationFileUrl || '';
                  const sharedSpecFileName = printItems.find(i => i.specificationFileName)?.specificationFileName || '';

                  return (
                    <div className="printable-document space-y-6 font-sans">
                      {/* Institutional Header */}
                      <div className="text-center border-b-2 border-gray-800 pb-4 space-y-1">
                        <h2 className="text-lg font-black tracking-wide uppercase text-blue-950">
                          YÜKSEK İHTİSAS ÜNİVERSİTESİ
                        </h2>
                        <h3 className="text-sm font-bold uppercase text-gray-700">
                          MALZEME TALEP İCMAL VE ONAY FORMU
                        </h3>
                        <div className="flex justify-between items-center text-[11px] text-gray-500 pt-2 px-2">
                          <span>Form Tarihi: {new Date().toLocaleDateString('tr-TR')}</span>
                          <span>
                            Talep Kodu: {printBatch ? printBatch.batchId : (hasActiveFilter ? `Filtrelenmiş Liste (${printItems.length} Kalem)` : 'Tüm Talepler')}
                          </span>
                        </div>
                      </div>

                      {/* Printable Requests Table */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left border-collapse border border-gray-300">
                          <thead>
                            <tr className="bg-gray-100 text-gray-900 border-b border-gray-300">
                              <th className="border border-gray-300 p-2 font-bold w-8 text-center">#</th>
                              <th className="border border-gray-300 p-2 font-bold">Malzemenin Cinsi</th>
                              <th className="border border-gray-300 p-2 font-bold">Malzeme Adı / Tanımı</th>
                              <th className="border border-gray-300 p-2 font-bold text-center">Talep Edilen</th>
                              <th className="border border-gray-300 p-2 font-bold text-center">Depodan Verilen</th>
                              <th className="border border-gray-300 p-2 font-bold text-center">Kalan (Satın Alınacak)</th>
                              <th className="border border-gray-300 p-2 font-bold text-center">Durum</th>
                            </tr>
                          </thead>
                          <tbody>
                            {printItems.map((item, idx) => {
                              const given = item.givenQuantity || 0;
                              const remaining = item.remainingQuantity !== undefined ? item.remainingQuantity : Math.max(0, item.quantity - given);

                              let statusLabel = '1. Aşama Bekliyor';
                              if (item.status === 'pending_mali_isler') statusLabel = 'Satın Alma Bekliyor';
                              if (item.status === 'partially_delivered') statusLabel = `Kısmen Verildi (${remaining} Satın Alınacak)`;
                              if (item.status === 'approved') statusLabel = 'Tamamlandı (Onaylandı)';
                              if (item.status === 'rejected') statusLabel = 'Reddedildi';

                              return (
                                <tr key={item._id} className="border-b border-gray-200">
                                  <td className="border border-gray-300 p-2 text-center font-bold">{idx + 1}</td>
                                  <td className="border border-gray-300 p-2 font-semibold">{item.materialType}</td>
                                  <td className="border border-gray-300 p-2 font-bold text-gray-900">{item.materialName}</td>
                                  <td className="border border-gray-300 p-2 text-center font-bold">
                                    {item.quantity} {item.unit}
                                  </td>
                                  <td className="border border-gray-300 p-2 text-center font-bold text-blue-900">
                                    {given} {item.unit}
                                  </td>
                                  <td className="border border-gray-300 p-2 text-center font-bold text-amber-900">
                                    {remaining} {item.unit}
                                  </td>
                                  <td className="border border-gray-300 p-2 text-center font-bold">
                                    {statusLabel}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* Shared Gerekçe, Şartname & Ekli Dosya Display in Print */}
                      {(sharedDesc || sharedSpec || sharedSpecFileUrl) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          {sharedDesc && (
                            <div className="p-3 bg-gray-50 border border-gray-300 rounded-xl space-y-1">
                              <div className="font-extrabold text-gray-900">Talep Gerekçesi / Açıklama:</div>
                              <div className="text-gray-700 leading-relaxed">{sharedDesc}</div>
                            </div>
                          )}
                          {(sharedSpec || sharedSpecFileUrl) && (
                            <div className="p-3 bg-gray-50 border border-gray-300 rounded-xl space-y-1">
                              <div className="font-extrabold text-gray-900">Teknik Şartname / Özel Detaylar:</div>
                              {sharedSpec && <div className="text-gray-700 leading-relaxed mb-1">{sharedSpec}</div>}
                              {sharedSpecFileUrl && (
                                <div className="font-bold text-blue-700 underline flex items-center gap-1 pt-1 border-t border-gray-200">
                                  📄 Ekli Şartname Dosyası: {sharedSpecFileName || 'Dosyayı İndir (PDF/Word/RAR)'}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Institutional Signatures / Approvers Section */}
                      <div className="grid grid-cols-3 gap-4 pt-6 text-center text-xs">
                        <div className="p-4 bg-gray-50 border border-gray-300 rounded-2xl space-y-1.5">
                          <div className="font-black text-gray-900 uppercase tracking-wider text-[11px]">TALEP EDEN</div>
                          <div className="text-sm font-extrabold text-blue-900">{requesterName}</div>
                        </div>

                        <div className="p-4 bg-gray-50 border border-gray-300 rounded-2xl space-y-1.5">
                          <div className="font-black text-gray-900 uppercase tracking-wider text-[11px]">GENEL SEKRETERLİK / BİRİM AMİRİ</div>
                          <div className="text-sm font-extrabold text-blue-900">{supervisorName}</div>
                        </div>

                        <div className="p-4 bg-gray-50 border border-gray-300 rounded-2xl space-y-1.5">
                          <div className="font-black text-gray-900 uppercase tracking-wider text-[11px]">SATIN ALMA / MALİ İŞLER DAİRESİ</div>
                          <div className="text-sm font-extrabold text-blue-900">{maliIslerName}</div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </Dialog>
      </Transition.Root>
    </div>
  );
}
