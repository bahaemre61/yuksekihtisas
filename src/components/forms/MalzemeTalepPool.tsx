'use client';

import React, { useState, useEffect, Fragment } from 'react';
import axios from 'axios';
import { Dialog, Transition } from '@headlessui/react';
import {
  ShoppingBagIcon,
  CheckCircleIcon,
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
  ArrowUturnLeftIcon
} from '@heroicons/react/24/outline';
import { IUser } from './MalzemeTalepForm';
import Alert from '@/src/components/ui/Alert';
import { printElement } from '@/src/lib/printElement';
import { StatusBadge as UiStatusBadge, type StatusKey } from '@/src/components/ui';
import { inputClass } from './FormUI';

type PoolStatus = IMaterialRequestData['status'];
const POOL_BADGE: Record<PoolStatus, { status: StatusKey; batch: string; item: string }> = {
  pending_supervisor: { status: 'beklemede', batch: '1. Aşama', item: '1. Aşama Bekliyor' },
  pending_mali_isler: { status: 'asama2', batch: '2. Aşama', item: 'Satın Alma Bekliyor' },
  partially_delivered: { status: 'islemde', batch: 'Kısmi Teslim', item: 'Kısmi Teslim' },
  approved: { status: 'tamamlandi', batch: 'Onaylandı', item: 'Tamamlandı' },
  rejected: { status: 'iptal', batch: 'Reddedildi', item: 'Reddedildi' },
};

function PoolStatusBadge({ status, item = false }: { status: PoolStatus; item?: boolean }) {
  const b = POOL_BADGE[status];
  return (
    <UiStatusBadge size="sm" status={b.status}>
      {item ? b.item : b.batch}
    </UiStatusBadge>
  );
}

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
  action: 'INSPECT' | 'DOWNLOAD' | 'REVIEW_APPROVE' | 'REVIEW_REJECT' | 'RELEASE_INSPECT' | 'CLAIM' | 'RELEASE_CLAIM';
  actionDetails?: string;
  createdAt: string;
}

interface IClaim {
  batchId: string;
  user: string;
  userName: string;
  status: 'claimed' | 'released';
  releasedByName?: string;
}

const isStage2 = (batch: IBatchGroup) =>
  batch.items.some((i) => i.status === 'pending_mali_isler' || i.status === 'partially_delivered');

export default function MalzemeTalepPool({
  currentUser,
  onOpenNewFormModal
}: {
  currentUser: IUser | null;
  onOpenNewFormModal?: () => void;
}) {
  const [requests, setRequests] = useState<IMaterialRequestData[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Tablo: sayfalama ve sıralama (TailAdmin "Data Table 3" davranışı)
  const [pageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  type SortKey = 'batchId' | 'requester' | 'createdAt' | 'status';
  const [sortKey] = useState<SortKey | null>(null);
  const [sortDir] = useState<'asc' | 'desc'>('asc');

  // Paylaşılan bildirim/feedback state'i (native alert() yerine Alert bileşeni ile gösterilir)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Logs state
  const [logsMap, setLogsMap] = useState<Record<string, { logs: IActionLog[]; counts: { inspectCount: number; downloadCount: number; totalClicks: number } }>>({});

  // 2. aşama iş takibi: hangi iş kimin üzerinde
  const [claimsMap, setClaimsMap] = useState<Record<string, IClaim>>({});
  const [workFilter, setWorkFilter] = useState<string>('all'); // all | mine | free | released | user:<id>
  const [claimBusy, setClaimBusy] = useState<string | null>(null);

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
    // Başkalarının aldığı/bıraktığı işler sayfa yenilenmeden görünsün
    const timer = setInterval(fetchClaims, 30000);
    return () => clearInterval(timer);
  }, []);

  const fetchClaims = async () => {
    try {
      const res = await axios.get('/api/material-requests/claims');
      const map: Record<string, IClaim> = {};
      (res.data.claims as IClaim[]).forEach((c) => {
        map[c.batchId] = c;
      });
      setClaimsMap(map);
    } catch (err) {
      console.error('Fetch claims error:', err);
    }
  };

  const handleClaim = async (batch: IBatchGroup, action: 'claim' | 'release') => {
    setClaimBusy(batch.batchId);
    try {
      await axios.post('/api/material-requests/claims', { batchId: batch.batchId, action });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.response?.data?.msg || 'İşlem yapılamadı' });
    } finally {
      await Promise.all([fetchClaims(), fetchAllLogs()]);
      setClaimBusy(null);
    }
  };

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/material-requests');
      setRequests(res.data);
      fetchAllLogs();
      fetchClaims();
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
    try {
      let defaultMsg = 'Talep detayları incelendi';
      if (action === 'DOWNLOAD') defaultMsg = 'Talep belgesi indirildi/yazdırıldı';
      if (action === 'RELEASE_INSPECT') defaultMsg = 'Talebi incelemeyi bıraktı (İnceleme durumu kaldırıldı)';

      await axios.post('/api/material-requests/log', {
        batchId,
        action,
        actionDetails: actionDetails || defaultMsg
      });
      await fetchAllLogs();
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

  // İş takibi sayıları yalnızca 2. aşamadaki işler üzerinden hesaplanır
  const workStats = (() => {
    const people: Record<string, { name: string; count: number }> = {};
    let mine = 0;
    let free = 0;
    let released = 0;
    groupedBatches.filter(isStage2).forEach((b) => {
      const claim = claimsMap[b.batchId];
      if (claim?.status !== 'claimed') {
        free++;
        if (claim?.status === 'released') released++;
      } else if (claim.user === currentUser?._id) {
        mine++;
      } else {
        const person = (people[claim.user] ||= { name: claim.userName, count: 0 });
        person.count++;
      }
    });
    return { people: Object.entries(people), mine, free, released };
  })();

  const matchesWorkFilter = (batch: IBatchGroup) => {
    if (workFilter === 'all') return true;
    if (!isStage2(batch)) return false;
    const claim = claimsMap[batch.batchId];
    const holder = claim?.status === 'claimed' ? claim.user : null;
    if (workFilter === 'mine') return holder === currentUser?._id;
    if (workFilter === 'free') return !holder;
    if (workFilter === 'released') return claim?.status === 'released';
    return holder === workFilter.slice('user:'.length);
  };

  // Filtered Batches
  const filteredBatches = groupedBatches.filter((batch) => {
    const term = searchTerm.toLowerCase().trim();

    if (statusFilter !== 'all' && batch.status !== statusFilter) {
      return false;
    }

    if (!matchesWorkFilter(batch)) return false;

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
      if (!isStage2(b) && inspectionStatusMap[b.batchId]?.status === 'inspecting') counts.inspecting++;
    });
    return counts;
  }, [groupedBatches, inspectionStatusMap]);

  // Aktif arama/filtre varsa raporlar (Excel/Yazdır) sadece görüntülenen listeyi kapsar
  const hasActiveFilter = statusFilter !== 'all' || workFilter !== 'all' || searchTerm.trim() !== '';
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

  const role = currentUser?.role;
  const isAdmin = role === 'admin';
  const isSupervisor = role === 'supervisor' || role === 'amir' || role === 'kanit_sorumlu' || role === 'raportor';
  const isMaliIsler = role === 'mali_isler';
  const canClaim = isAdmin || isMaliIsler;

  // Listede ve inceleme penceresinde kullanılan "İşi Al / İşi Bırak" düğmesi
  const renderClaimButton = (batch: IBatchGroup, sizeClass: string) => {
    if (!canClaim || !isStage2(batch)) return null;
    const claim = claimsMap[batch.batchId];
    const held = claim?.status === 'claimed';
    if (held && claim.user !== currentUser?._id && !isAdmin) return null;
    return (
      <button
        type="button"
        disabled={claimBusy === batch.batchId}
        onClick={() => handleClaim(batch, held ? 'release' : 'claim')}
        className={`inline-flex items-center rounded-lg px-3 text-[12.5px] font-semibold transition-colors disabled:opacity-50 ${sizeClass} ${
          held
            ? 'border border-status-danger-border bg-status-danger-bg text-status-danger-fg hover:opacity-90'
            : 'bg-primary text-primary-content hover:bg-primary/90'
        }`}
      >
        {held ? 'İşi Bırak' : 'İşi Al'}
      </button>
    );
  };

  return (
    <div className="w-full space-y-5">
      {/* Başlık (Figma · v2 S04) */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold leading-tight text-base-content">Malzeme Talep Kontrol &amp; Onay Havuzu</h1>
          <p className="mt-1 text-sm text-base-content/60">
            Amir (1. Aşama) ve Satın Alma Birimi / Depo (2. Aşama) onayı, depodan miktar düşümü ve işlem logları.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={fetchRequests}
            className="inline-flex size-10 items-center justify-center rounded-lg border border-base-300 bg-base-100 text-base-content/70 transition-colors hover:bg-base-200"
            title="Listeyi Yenile"
            aria-label="Listeyi Yenile"
          >
            <ArrowPathIcon className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => handleOpenPrintModal(undefined)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-base-300 bg-base-100 px-4 text-sm font-semibold text-base-content transition-colors hover:bg-base-200"
            title={hasActiveFilter ? 'Görüntülenen (filtrelenmiş) talepler için rapor' : 'Tüm talepler için rapor'}
          >
            <PrinterIcon className="size-4" aria-hidden />
            {hasActiveFilter ? `Excel / PDF Rapor (${reportItems.length})` : 'Excel / PDF Rapor'}
          </button>
          {onOpenNewFormModal && (
            <button
              type="button"
              onClick={onOpenNewFormModal}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-content shadow-sm transition-colors hover:bg-primary/90"
            >
              <ShoppingBagIcon className="size-4" aria-hidden /> Yeni Talep
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
          {feedback.text}
        </Alert>
      )}

      {/* Durum sekmeleri + arama */}
      <div className="flex flex-col gap-3 rounded-2xl border border-base-300 bg-base-100 p-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Durum filtresi" className="flex flex-wrap gap-2">
          {([
            { key: 'all', label: 'Tümü', count: dashboardStats.total },
            { key: 'pending_supervisor', label: '1. Aşama Amir', count: dashboardStats.pending_supervisor },
            { key: 'pending_mali_isler', label: '2. Aşama Satın Alma Birimi', count: dashboardStats.pending_mali_isler },
            { key: 'partially_delivered', label: 'Kısmi Teslim', count: dashboardStats.partially_delivered },
            { key: 'approved', label: 'Onaylandı', count: dashboardStats.approved },
            { key: 'rejected', label: 'Reddedildi', count: dashboardStats.rejected }
          ] as const).map((f) => {
            const active = statusFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatusFilter(f.key);
                  setCurrentPage(1);
                }}
                className={`inline-flex h-9 items-center rounded-lg px-3.5 text-[13px] font-semibold transition-colors ${
                  active ? 'bg-primary text-primary-content shadow-sm' : 'bg-base-200 text-base-content/80 hover:bg-base-300/70'
                }`}
              >
                {f.label} ({f.count})
              </button>
            );
          })}
        </div>
        <div className="relative lg:w-[280px]">
          <MagnifyingGlassIcon className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-base-content/50" />
          <input
            type="text"
            placeholder="İş kodu, personel veya malzeme ara..."
            className="h-10 w-full rounded-lg border border-base-300 bg-base-100 py-2 ps-10 pe-3 text-sm text-base-content placeholder:text-base-content/40 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/10"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Talep ara"
          />
        </div>
      </div>

      {/* 2. aşama iş takibi: hangi iş kimde */}
      <div
        role="group"
        aria-label="İş takibi filtresi"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-base-300 bg-base-100 p-3 shadow-sm"
      >
        <span className="me-1 text-[13px] font-semibold text-base-content/70">2. Aşama iş takibi:</span>
        {[
          { key: 'all', label: 'Hepsi' },
          ...(canClaim ? [{ key: 'mine', label: `Benim İşlerim (${workStats.mine})` }] : []),
          ...workStats.people.map(([id, p]) => ({ key: `user:${id}`, label: `${p.name} (${p.count})` })),
          { key: 'free', label: `Boşta (${workStats.free})` },
          { key: 'released', label: `Bırakılan (${workStats.released})` },
        ].map((f) => {
          const active = workFilter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setWorkFilter(f.key);
                setCurrentPage(1);
              }}
              className={`inline-flex h-9 items-center rounded-lg border px-3.5 text-[13px] font-semibold transition-colors ${
                active
                  ? 'border-primary bg-primary text-primary-content shadow-sm'
                  : f.key === 'released' && workStats.released > 0
                    ? 'yiu-released text-status-danger-fg'
                    : 'border-transparent bg-base-200 text-base-content/80 hover:bg-base-300/70'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* Gruplar listesi (tam genişlik) */}
      <div>
        <section className="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-bold text-base-content">
              {statusFilter === 'all' ? 'Onay Bekleyen & İşlemdeki Gruplar' : 'Filtrelenmiş Gruplar'}
            </h2>
            {dashboardStats.inspecting > 0 && (
              <UiStatusBadge size="sm" tone="neutral" icon={EyeIcon}>
                Şu an incelenen: {dashboardStats.inspecting}
              </UiStatusBadge>
            )}
          </div>

          {loading ? (
            <div className="flex h-40 items-center justify-center" role="status" aria-label="Yükleniyor">
              <span className="loading loading-spinner loading-md text-primary" />
            </div>
          ) : sortedBatches.length === 0 ? (
            <p className="rounded-xl border border-dashed border-base-300 py-10 text-center text-sm text-base-content/60">
              {hasActiveFilter
                ? 'Aramanıza veya filtrenize uygun malzeme talebi bulunamadı.'
                : 'Henüz oluşturulmuş bir malzeme talebi bulunmuyor.'}
            </p>
          ) : (
            <>
              <ul className="space-y-2.5">
                {pagedBatches.map((batch) => {
                  const selected = isBatchDetailModalOpen && selectedBatch?.batchId === batch.batchId;
                  const inspection = inspectionStatusMap[batch.batchId];
                  const code = batch.batchId.startsWith('SINGLE-') ? 'Tekli Talep' : `#${batch.batchId}`;
                  const shortLoc = (batch.location || '').replace(/\s*Yerleşkesi$/i, '');
                  const hasSpec = batch.items.some((i) => i.specificationFileUrl?.trim() || i.specification?.trim());
                  const stage2 = isStage2(batch);
                  const claim = stage2 ? claimsMap[batch.batchId] : undefined;
                  const released = claim?.status === 'released';
                  return (
                    <li
                      key={batch.batchId}
                      className={`flex flex-col gap-2 rounded-xl border px-4 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                        selected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : released
                            ? 'yiu-released'
                            : 'border-base-300 bg-base-200/50 hover:bg-base-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-base-content">
                          {code} · {batch.requester?.name || 'Kullanıcı'}
                          {shortLoc ? ` · ${shortLoc}` : ''}
                        </p>
                        <p className="mt-0.5 text-xs text-base-content/60">
                          {batch.items.length} Kalem
                          {batch.createdAt ? ` · ${new Date(batch.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}` : ''}
                          {hasSpec ? ' · Şartname' : ''}
                          {claim?.status === 'claimed' && (
                            <span className="font-semibold text-primary">
                              {' '}· Görevli: {claim.user === currentUser?._id ? 'Siz' : claim.userName}
                            </span>
                          )}
                          {claim?.status === 'released' && (
                            <span className="font-semibold text-status-danger-fg">
                              {' '}· {claim.releasedByName || claim.userName} bıraktı
                            </span>
                          )}
                          {!stage2 && inspection?.status === 'inspecting' && (
                            <span className="font-semibold text-primary"> · İnceleyen: {inspection.inspectorName}</span>
                          )}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <PoolStatusBadge status={batch.status} />
                        {renderClaimButton(batch, 'h-8')}
                        <button
                          type="button"
                          onClick={() => handleOpenInspectModal(batch)}
                          aria-pressed={selected}
                          className={`inline-flex h-8 items-center rounded-lg px-3 text-[12.5px] font-semibold transition-colors ${
                            selected
                              ? 'bg-primary text-primary-content shadow-sm'
                              : 'border border-base-300 bg-base-100 text-base-content hover:bg-base-200'
                          }`}
                        >
                          İncele
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {totalPages > 1 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-base-content/60">
                  <span>
                    {sortedBatches.length} gruptan {pageStart + 1}–{Math.min(pageStart + pageSize, sortedBatches.length)} arası
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safePage === 1}
                      onClick={() => setCurrentPage(safePage - 1)}
                      className="h-8 rounded-lg border border-base-300 px-3 font-semibold text-base-content/80 hover:bg-base-200 disabled:opacity-50"
                    >
                      Önceki
                    </button>
                    {pageNumbers.map((p, idx) => (
                      <React.Fragment key={p}>
                        {idx > 0 && p - pageNumbers[idx - 1] > 1 && <span className="px-1">…</span>}
                        <button
                          type="button"
                          onClick={() => setCurrentPage(p)}
                          aria-current={p === safePage ? 'page' : undefined}
                          className={`size-8 rounded-lg font-semibold ${
                            p === safePage ? 'bg-primary text-primary-content' : 'text-base-content/80 hover:bg-base-200'
                          }`}
                        >
                          {p}
                        </button>
                      </React.Fragment>
                    ))}
                    <button
                      type="button"
                      disabled={safePage === totalPages}
                      onClick={() => setCurrentPage(safePage + 1)}
                      className="h-8 rounded-lg border border-base-300 px-3 font-semibold text-base-content/80 hover:bg-base-200 disabled:opacity-50"
                    >
                      Sonraki
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* İnceleme penceresi (popup) */}
      <Transition.Root show={isBatchDetailModalOpen && Boolean(selectedBatch)} as={Fragment}>
        <Dialog as="div" className="relative z-50" onClose={() => setIsBatchDetailModalOpen(false)}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-200"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-150"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-base-content/40 backdrop-blur-sm" />
          </Transition.Child>
          <div className="fixed inset-0 z-10 overflow-y-auto">
            <div className="flex min-h-full items-center justify-center p-3 sm:p-6">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-200"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-150"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="w-full max-w-5xl rounded-2xl border border-base-300 bg-base-100 p-5 shadow-2xl sm:p-6">
          {selectedBatch && (
            (() => {
              const batch = selectedBatch;
              const code = batch.batchId.startsWith('SINGLE-') ? 'Tekli Talep' : `#${batch.batchId}`;
              const specFile = batch.items.find((i) => i.specificationFileUrl?.trim());
              const specText = batch.items.find((i) => i.specification?.trim())?.specification;
              const reason = batch.items.find((i) => i.description)?.description;
              const recentLogs = (logsMap[batch.batchId]?.logs || []).slice(0, 4);
              const claim = claimsMap[batch.batchId];
              // 2. aşama yalnızca işi alan görevliye ve admine açık
              const canActStage2 =
                isAdmin || (isMaliIsler && claim?.status === 'claimed' && claim.user === currentUser?._id);
              const claimHint =
                isMaliIsler && isStage2(batch) && !canActStage2
                  ? claim?.status === 'claimed'
                    ? `Bu iş ${claim.userName} üzerinde; 2. Aşama onayını yalnızca görevli veya admin verebilir.`
                    : 'Onay verebilmek için önce "İşi Al" düğmesiyle işi üzerinize alın.'
                  : null;
              const canBulkStage1 = batch.items.some((i) => (isAdmin || isSupervisor) && i.status === 'pending_supervisor');
              const canBulkStage2 = batch.items.some(
                (i) => canActStage2 && (i.status === 'pending_mali_isler' || i.status === 'partially_delivered')
              );
              const canBulkReject = batch.items.some(
                (i) =>
                  i.status === 'pending_supervisor' ||
                  (canActStage2 && (i.status === 'pending_mali_isler' || i.status === 'partially_delivered'))
              );
              const bulkCount = batch.items.filter((i) =>
                canBulkStage1 ? i.status === 'pending_supervisor' : i.status === 'pending_mali_isler' || i.status === 'partially_delivered'
              ).length;
              const logTime = (v: string) =>
                new Date(v).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

              return (
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Dialog.Title as="h2" className="text-[17px] font-bold text-base-content">İnceleme: {code}</Dialog.Title>
                      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-base-content/60">
                        <UserCircleIcon className="size-4 shrink-0" aria-hidden />
                        <span className="truncate">
                          {batch.requester?.name || 'Kullanıcı'}
                          {batch.requester?.email ? ` (${batch.requester.email})` : ''} · {batch.location}
                        </span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <PoolStatusBadge status={batch.status} />
                      <button
                        type="button"
                        onClick={() => setIsBatchDetailModalOpen(false)}
                        className="inline-flex size-8 items-center justify-center rounded-lg text-base-content/60 hover:bg-base-200"
                        aria-label="İnceleme penceresini kapat"
                      >
                        <XMarkIcon className="size-4" />
                      </button>
                    </div>
                  </div>

                  {feedback && (
                    <Alert variant={feedback.type} onClose={() => setFeedback(null)}>
                      {feedback.text}
                    </Alert>
                  )}

                  {claimHint && (
                    <p className="rounded-xl border border-status-warning-border bg-status-warning-bg px-3.5 py-2.5 text-xs font-semibold text-status-warning-fg">
                      {claimHint}
                    </p>
                  )}

                  <ul className="grid gap-2.5 md:grid-cols-2">
                    {batch.items.map((item, idx) => {
                      const currentGiven = itemGivenQuantities[item._id] !== undefined ? itemGivenQuantities[item._id] : item.givenQuantity || 0;
                      const currentRemaining = Math.max(0, item.quantity - currentGiven);
                      const canSupervisorApprove = (isAdmin || isSupervisor) && item.status === 'pending_supervisor';
                      const isSameUserAsSupervisor = item.supervisorReviewer?._id === currentUser?._id;
                      const canMaliIslerApprove =
                        canActStage2 &&
                        (item.status === 'pending_mali_isler' || item.status === 'partially_delivered' || (item.status === 'approved' && currentRemaining > 0)) &&
                        (!isSameUserAsSupervisor || isAdmin);
                      const isOwner = currentUser?._id && item.requester?._id && String(item.requester._id) === String(currentUser._id);
                      const canEdit =
                        (isOwner && item.status === 'pending_supervisor') ||
                        ((isAdmin || isMaliIsler) && item.status !== 'approved');
                      const inputId = `given-${item._id}`;
                      const actionBtn = 'inline-flex h-8 items-center rounded-lg px-3 text-[12.5px] font-semibold transition-colors';

                      return (
                        <li key={item._id} className="space-y-2.5 rounded-xl border border-base-300 bg-base-200/50 p-3.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[13.5px] font-semibold text-base-content">
                                Kalem {idx + 1}: {item.materialName}{' '}
                                <span className="font-normal text-base-content/70">
                                  (Talep: {item.quantity} {item.unit})
                                </span>
                              </p>
                              <p className="text-xs text-base-content/60">{item.materialType}</p>
                            </div>
                            <PoolStatusBadge status={item.status} item />
                          </div>

                          {canMaliIslerApprove ? (
                            <div>
                              <label htmlFor={inputId} className="mb-1.5 block text-[13px] font-semibold text-base-content">
                                Depodan Verilen Miktar ({item.unit})
                              </label>
                              <input
                                id={inputId}
                                type="number"
                                min={0}
                                max={item.quantity}
                                value={currentGiven}
                                onChange={(e) => handleGivenQuantityChange(item._id, e.target.value, item.quantity)}
                                className={inputClass}
                              />
                              <p className={`mt-1.5 text-xs font-semibold ${currentRemaining > 0 ? 'text-primary' : 'text-status-success-fg'}`}>
                                {currentRemaining > 0
                                  ? `Kalan ${currentRemaining} ${item.unit} otomatik satın alma listesine aktarılır.`
                                  : 'Tamamı depodan karşılanır.'}
                              </p>
                            </div>
                          ) : (
                            (item.givenQuantity || 0) > 0 && (
                              <p className="text-xs font-semibold text-primary">
                                Depodan Verilen: {item.givenQuantity} {item.unit} ·{' '}
                                {currentRemaining > 0 ? `Satın Alma Kalan: ${currentRemaining} ${item.unit}` : 'Tamamı Depodan Karşılandı'}
                              </p>
                            )
                          )}

                          {(canEdit || canSupervisorApprove || canMaliIslerApprove) && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {canEdit && (
                                <button type="button" onClick={() => handleOpenEditModal(item)} className={`${actionBtn} border border-base-300 bg-base-100 text-base-content hover:bg-base-200`}>
                                  Düzenle
                                </button>
                              )}
                              {canSupervisorApprove && (
                                <button type="button" onClick={() => handleOpenReviewModal(item, 'approve')} className={`${actionBtn} bg-primary text-primary-content hover:bg-primary/90`}>
                                  1. Aşama Onayla
                                </button>
                              )}
                              {canMaliIslerApprove && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenReviewModal(item, 'approve')}
                                  className={`${actionBtn} bg-primary text-primary-content hover:bg-primary/90`}
                                  title={currentRemaining === 0 ? 'Tümü teslim edildi, tamamla ve onayla' : 'Kısmi teslimatı kaydet / güncelle'}
                                >
                                  {currentRemaining === 0 ? 'Tamamla ve Onayla' : 'Teslim Et / Güncelle'}
                                </button>
                              )}
                              {(canSupervisorApprove || canMaliIslerApprove) && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenReviewModal(item, 'reject')}
                                  className={`${actionBtn} border border-status-danger-border bg-status-danger-bg text-status-danger-fg hover:opacity-90`}
                                >
                                  Reddet
                                </button>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>

                  {(reason || specText) && (
                    <div className="space-y-1.5 rounded-xl border border-base-300 bg-base-200/50 p-3.5 text-xs">
                      {reason && (
                        <p className="text-base-content/80">
                          <span className="font-semibold text-base-content">Gerekçe: </span>
                          {reason}
                        </p>
                      )}
                      {specText && (
                        <p className="text-base-content/80">
                          <span className="font-semibold text-base-content">Teknik Şartname: </span>
                          {specText}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {specFile?.specificationFileUrl && (
                      <a
                        href={specFile.specificationFileUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-base-300 bg-base-100 px-3 text-[12.5px] font-semibold text-base-content hover:bg-base-200"
                        title={specFile.specificationFileName || 'Teknik şartname dosyası'}
                      >
                        <PaperClipIcon className="size-4" aria-hidden /> Şartname İndir
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsBatchDetailModalOpen(false);
                        handleOpenPrintModal(batch);
                      }}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-base-300 bg-base-100 px-3 text-[12.5px] font-semibold text-base-content hover:bg-base-200"
                    >
                      <PrinterIcon className="size-4" aria-hidden /> Formu Yazdır
                    </button>
                    {isStage2(batch) ? (
                      <>
                        {renderClaimButton(batch, 'h-9')}
                        {claimsMap[batch.batchId]?.status === 'claimed' && (
                          <span className="self-center text-xs font-semibold text-base-content/70">
                            Görevli: {claimsMap[batch.batchId].userName}
                          </span>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          handleReleaseInspect(batch);
                          setIsBatchDetailModalOpen(false);
                        }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-base-300 bg-base-100 px-3 text-[12.5px] font-semibold text-base-content hover:bg-base-200"
                      >
                        <ArrowUturnLeftIcon className="size-4" aria-hidden /> İncelemeyi Bırak
                      </button>
                    )}
                  </div>

                  <div className="rounded-xl border border-base-300 bg-base-200/50 p-3.5">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <p className="text-[13px] font-semibold text-base-content">Denetim İzi (Loglar)</p>
                      <button type="button" onClick={() => handleOpenLogModal(batch)} className="text-xs font-semibold text-primary hover:underline">
                        Tümünü Gör
                      </button>
                    </div>
                    {recentLogs.length === 0 ? (
                      <p className="text-xs text-base-content/60">Henüz kayıtlı işlem yok.</p>
                    ) : (
                      <ul className="space-y-1 text-xs text-base-content/75">
                        {recentLogs.map((log) => (
                          <li key={log._id}>
                            • {logTime(log.createdAt)} — <span className="font-semibold text-base-content">{log.userName}</span>
                            {log.actionDetails ? `: ${log.actionDetails}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {canBulkReject || canBulkStage1 || canBulkStage2 ? (
                    <div className="flex gap-2 border-t border-base-300 pt-4">
                      {canBulkReject && (
                        <button
                          type="button"
                          onClick={() => handleBulkApproveBatch(batch, 'reject')}
                          className="inline-flex h-11 items-center justify-center rounded-lg bg-secondary px-5 text-sm font-semibold text-secondary-content shadow-sm transition-colors hover:bg-secondary/90"
                          title="Bu gruptaki bekleyen tüm kalemleri reddeder"
                        >
                          Reddet
                        </button>
                      )}
                      {(canBulkStage1 || canBulkStage2) && (
                        <button
                          type="button"
                          onClick={() => handleBulkApproveBatch(batch, 'approve')}
                          className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-content shadow-sm transition-colors hover:bg-primary/90"
                          title={canBulkStage1 ? 'Bekleyen tüm kalemlere 1. Aşama onayı verir' : 'Girilen depo miktarlarıyla 2. Aşamayı toplu işler'}
                        >
                          <CheckCircleIcon className="size-4" aria-hidden />
                          {canBulkStage1 ? '1. Aşama Onayla' : 'Onayla & Kaydet'} ({bulkCount} kalem)
                        </button>
                      )}
                    </div>
                  ) : claimHint ? null : (
                    <p className="border-t border-base-300 pt-4 text-xs text-base-content/60">
                      Bu grupta yetkinize düşen bekleyen bir işlem bulunmuyor.
                    </p>
                  )}
                </div>
              );
            })()
          )}
              </Dialog.Panel>
            </Transition.Child>
            </div>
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
                        if (log.action === 'CLAIM') {
                          actionLabel = 'İş Alındı';
                        } else if (log.action === 'RELEASE_CLAIM') {
                          badgeClass = 'bg-status-warning-bg text-status-warning-fg';
                          actionLabel = 'İş Bırakıldı';
                        } else if (log.action === 'DOWNLOAD') {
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
            <div className="fixed inset-0 bg-base-content/50 backdrop-blur-sm print:hidden" />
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
            <div className="fixed inset-0 bg-base-content/50 backdrop-blur-sm" />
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
                      onClick={() => printElement(document.querySelector<HTMLElement>('.printable-document'), 'Malzeme Talep Formu')}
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
                          <div className="font-black text-gray-900 uppercase tracking-wider text-[11px]">SATIN ALMA BİRİMİ</div>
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
