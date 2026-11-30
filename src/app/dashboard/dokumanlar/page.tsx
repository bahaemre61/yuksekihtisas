'use client';

import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  FolderPlusIcon,
  CloudArrowUpIcon,
  ShieldCheckIcon,
  UserPlusIcon,
  UserGroupIcon,
  ArrowPathIcon,
  DocumentTextIcon
} from '@heroicons/react/24/outline';

import { IUser } from '@/src/components/dokumanlar/UserMultiSelect';
import SessionCard, { IEvidenceSession } from '@/src/components/dokumanlar/SessionCard';
import NewSessionModal from '@/src/components/dokumanlar/NewSessionModal';
import AssignUsersModal from '@/src/components/dokumanlar/AssignUsersModal';
import DocumentRequestModal from '@/src/components/dokumanlar/DocumentRequestModal';
import EvidenceUploadSection, { ICompletedFormInfo } from '@/src/components/dokumanlar/EvidenceUploadSection';
import EvidenceTable, { IEvidence } from '@/src/components/dokumanlar/EvidenceTable';
import ReviewPanel from '@/src/components/dokumanlar/ReviewPanel';
import UserRoleManagement from '@/src/components/dokumanlar/UserRoleManagement';

type TabKey = 'sessions' | 'evidence' | 'review' | 'admin';

export default function KanitlarPage() {
  const [currentUser, setCurrentUser] = useState<IUser | null>(null);
  const [allUsers, setAllUsers] = useState<IUser[]>([]);
  const [sessions, setSessions] = useState<IEvidenceSession[]>([]);
  const [selectedSession, setSelectedSession] = useState<IEvidenceSession | null>(null);
  const [evidences, setEvidences] = useState<IEvidence[]>([]);

  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<TabKey>('sessions');

  // Adım 1 (talep formu) tamamlanınca sonraki adımlar açılır
  const [completedForm, setCompletedForm] = useState<ICompletedFormInfo | null>(null);

  // Modals
  const [isNewSessionModalOpen, setIsNewSessionModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignSession, setAssignSession] = useState<IEvidenceSession | null>(null);
  const [isDocRequestModalOpen, setIsDocRequestModalOpen] = useState(false);

  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      const [meRes, usersRes, sessionsRes] = await Promise.all([
        axios.get('/api/me'),
        axios.get('/api/evidence/users'),
        axios.get('/api/evidence/sessions')
      ]);

      setCurrentUser(meRes.data);
      setAllUsers(usersRes.data);
      setSessions(sessionsRes.data);

      if (sessionsRes.data.length > 0) {
        setSelectedSession(sessionsRes.data[0]);
        fetchEvidences(sessionsRes.data[0]._id);
      }
    } catch (err) {
      console.error('Initial data fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchSessions = async () => {
    try {
      const res = await axios.get('/api/evidence/sessions');
      setSessions(res.data);
    } catch (err) {
      console.error('Fetch sessions error:', err);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await axios.get('/api/evidence/users');
      setAllUsers(res.data);
    } catch (err) {
      console.error('Fetch users error:', err);
    }
  };

  const fetchEvidences = async (sessionId: string) => {
    try {
      const res = await axios.get(`/api/evidence?sessionId=${sessionId}`);
      setEvidences(res.data);
    } catch (err) {
      console.error('Fetch evidences error:', err);
    }
  };

  const handleOpenAssignModal = (session: IEvidenceSession) => {
    setAssignSession(session);
    setIsAssignModalOpen(true);
  };

  const isAdmin = currentUser?.role === 'admin';

  const handleDeleteSession = async (session: IEvidenceSession) => {
    if (!window.confirm(`"${session.title}" oturumu silinecek. Oturuma yüklenen tüm belgeler ve talep formları da kalıcı olarak silinir. Bu işlem geri alınamaz. Devam edilsin mi?`)) return;
    try {
      await axios.delete(`/api/evidence/sessions/${session._id}`);
      const remaining = sessions.filter((x) => x._id !== session._id);
      setSessions(remaining);
      if (selectedSession?._id === session._id) {
        setSelectedSession(remaining[0] || null);
        setEvidences([]);
        setCompletedForm(null);
        if (remaining[0]) fetchEvidences(remaining[0]._id);
      }
    } catch (err: unknown) {
      const msg = axios.isAxiosError(err) ? err.response?.data?.msg : undefined;
      alert(msg || 'Oturum silinemedi');
    }
  };

  const isSorumluOrAdmin =
    currentUser?.role === 'admin' ||
    currentUser?.role === 'kanit_sorumlu' ||
    currentUser?.role === 'supervisor' ||
    currentUser?.role === 'amir';

  const isRaportor =
    currentUser?.role === 'raportor' ||
    (selectedSession && selectedSession.reporters?.some((r) => r._id === currentUser?._id));

  const canReview = isSorumluOrAdmin || isRaportor;

  const tabs: { key: TabKey; label: string; icon: React.ElementType; count?: number }[] = [
    { key: 'sessions', label: 'Veri Oturumları', icon: UserGroupIcon, count: sessions.length },
    { key: 'evidence', label: 'Doküman Yükle', icon: CloudArrowUpIcon },
    ...(canReview ? [{ key: 'review' as const, label: 'Raportör İnceleme', icon: ShieldCheckIcon }] : []),
    ...(isSorumluOrAdmin ? [{ key: 'admin' as const, label: 'Yetki Yönetimi', icon: UserPlusIcon }] : []),
  ];

  return (
    <div className="p-4 md:p-8 space-y-6 max-w-6xl mx-auto">
      {/* Başlık */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <nav className="mb-2 text-xs text-base-content/50" aria-label="Konum">
            Dökümanlar <span className="mx-1">/</span>
            <span className="text-base-content/70">{tabs.find((t) => t.key === activeTab)?.label}</span>
          </nav>
          <h1 className="text-2xl font-semibold tracking-tight text-base-content">Döküman Talep ve Yükleme</h1>
          <p className="mt-1 text-sm text-base-content/60">
            Veri oturumlarını yönetin, doküman talep formunu doldurun ve dosyalarınızı raportöre gönderin.
          </p>
        </div>

        {isSorumluOrAdmin && (
          <button
            onClick={() => setIsNewSessionModalOpen(true)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-content shadow-md shadow-primary/25 transition hover:brightness-95"
          >
            <FolderPlusIcon className="h-5 w-5" />
            Yeni Oturum
          </button>
        )}
      </div>

      {/* Sekmeler */}
      <div className="border-b border-base-200">
        <div className="-mb-px flex gap-1 overflow-x-auto">
          {tabs.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                onClick={() => setActiveTab(t.key)}
                className={`flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium transition ${
                  active
                    ? 'border-primary text-primary'
                    : 'border-transparent text-base-content/60 hover:border-base-300 hover:text-base-content'
                }`}
              >
                <t.icon className="h-5 w-5" />
                {t.label}
                {t.count !== undefined && (
                  <span className={`rounded-full px-2 py-0.5 text-xs ${active ? 'bg-primary/10 text-primary' : 'bg-base-200 text-base-content/60'}`}>
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Yükleniyor */}
      {loading && (
        <div className="flex flex-col items-center justify-center gap-3 py-20">
          <span className="loading loading-spinner loading-md text-primary" />
          <p className="text-sm text-base-content/60">Oturumlar yükleniyor...</p>
        </div>
      )}

      {/* SEKME 1: OTURUMLAR */}
      {!loading && activeTab === 'sessions' && (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {sessions.length === 0 ? (
            <div className="col-span-full flex flex-col items-center gap-3 rounded-2xl border border-dashed border-base-300 bg-base-100 px-6 py-16 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <DocumentTextIcon className="h-6 w-6" />
              </span>
              <p className="font-medium text-base-content">Henüz açık bir veri oturumu yok</p>
              <p className="max-w-sm text-sm text-base-content/60">
                {isSorumluOrAdmin
                  ? 'İlk oturumu oluşturarak doküman toplamaya başlayabilirsiniz.'
                  : 'Size atanmış bir oturum olduğunda burada görünecek.'}
              </p>
              {isSorumluOrAdmin && (
                <button
                  onClick={() => setIsNewSessionModalOpen(true)}
                  className="mt-1 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-content shadow-md shadow-primary/25 transition hover:brightness-95"
                >
                  <FolderPlusIcon className="h-5 w-5" />
                  İlk Oturumu Oluştur
                </button>
              )}
            </div>
          ) : (
            sessions.map((session) => (
              <SessionCard
                key={session._id}
                session={session}
                isSelected={selectedSession?._id === session._id}
                currentUser={currentUser}
                isSorumluOrAdmin={isSorumluOrAdmin || false}
                onSelectSession={(s) => {
                  setSelectedSession(s);
                  fetchEvidences(s._id);
                  setActiveTab('evidence');
                }}
                onOpenAssignModal={handleOpenAssignModal}
                isAdmin={isAdmin}
                onDelete={handleDeleteSession}
              />
            ))
          )}
        </div>
      )}

      {/* SEKME 2: ADIM ADIM YÜKLEME */}
      {!loading && activeTab === 'evidence' && (
        <div className="space-y-6">
          {sessions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-base-300 bg-base-100 px-6 py-14 text-center text-sm text-base-content/60">
              Doküman yüklemek için önce bir veri oturumu gerekir.
            </div>
          ) : (
            <>
              {/* Oturum seçici */}
              <div className="flex flex-col gap-3 rounded-2xl border border-base-200 bg-base-100 p-4 shadow-sm sm:flex-row sm:items-center">
                <label htmlFor="session-picker" className="shrink-0 text-sm font-medium text-base-content">
                  Oturum
                </label>
                <select
                  id="session-picker"
                  className="w-full flex-1 rounded-xl border border-base-300 bg-base-100 px-3.5 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                  value={selectedSession?._id || ''}
                  onChange={(e) => {
                    const s = sessions.find((item) => item._id === e.target.value);
                    if (s) {
                      setSelectedSession(s);
                      fetchEvidences(s._id);
                    }
                  }}
                >
                  {sessions.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.title} (Oluşturan: {s.createdBy?.name})
                    </option>
                  ))}
                </select>
                <button
                  onClick={() => selectedSession && fetchEvidences(selectedSession._id)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-base-300 px-3.5 py-2.5 text-sm text-base-content/70 transition hover:bg-base-200"
                  title="Listeyi yenile"
                >
                  <ArrowPathIcon className="h-4 w-4" />
                  Yenile
                </button>
              </div>

              {selectedSession && (
                <div className="space-y-6">
                  <EvidenceUploadSection
                    sessionId={selectedSession._id}
                    sessionTitle={selectedSession.title}
                    sessionOwner={selectedSession.createdBy?.name}
                    onUploadSuccess={() => fetchEvidences(selectedSession._id)}
                    onOpenDocumentRequestModal={() => setIsDocRequestModalOpen(true)}
                    completedForm={completedForm}
                    onResetFormStep={() => setCompletedForm(null)}
                  />

                  <EvidenceTable
                    evidences={evidences}
                    canReview={canReview || false}
                    currentUser={currentUser}
                    selectedSession={selectedSession}
                    onRefresh={() => fetchEvidences(selectedSession._id)}
                  />
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SEKME 3: RAPORTÖR İNCELEME */}
      {!loading && activeTab === 'review' && canReview && (
        <ReviewPanel
          sessions={sessions}
          selectedSession={selectedSession}
          evidences={evidences}
          onSelectSession={(s) => {
            setSelectedSession(s);
            fetchEvidences(s._id);
          }}
          onRefresh={() => selectedSession && fetchEvidences(selectedSession._id)}
        />
      )}

      {/* SEKME 4: YETKİ YÖNETİMİ */}
      {!loading && activeTab === 'admin' && isSorumluOrAdmin && (
        <UserRoleManagement allUsers={allUsers} onRefresh={fetchUsers} />
      )}

      {/* MODALLAR */}
      <NewSessionModal
        isOpen={isNewSessionModalOpen}
        onClose={() => setIsNewSessionModalOpen(false)}
        allUsers={allUsers}
        onSuccess={fetchSessions}
      />

      <AssignUsersModal
        isOpen={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        session={assignSession}
        allUsers={allUsers}
        onSuccess={fetchSessions}
      />

      {selectedSession && (
        <DocumentRequestModal
          isOpen={isDocRequestModalOpen}
          onClose={() => setIsDocRequestModalOpen(false)}
          sessionId={selectedSession._id}
          currentUser={currentUser}
          onSuccess={(formData) => {
            setCompletedForm(formData);
            fetchEvidences(selectedSession._id);
          }}
        />
      )}
    </div>
  );
}
