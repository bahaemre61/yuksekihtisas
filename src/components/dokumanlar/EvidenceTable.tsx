'use client';

import React, { useState, Fragment } from 'react';
import axios from 'axios';
import { Dialog, Transition } from '@headlessui/react';
import {
  DocumentTextIcon,
  DocumentIcon,
  CheckCircleIcon,
  XCircleIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  ArrowDownTrayIcon,
  PencilSquareIcon,
  XMarkIcon,
  CloudArrowUpIcon,
} from '@heroicons/react/24/outline';
import { IUser } from './UserMultiSelect';
import { IEvidenceSession } from './SessionCard';

export interface IEvidence {
  _id: string;
  sessionId: string;
  title: string;
  description?: string;
  fileUrl: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  uploadedBy: IUser;
  status: 'pending' | 'approved' | 'rejected' | 'revision_requested';
  reporterNote?: string;
  reviewedBy?: IUser;
  reviewedAt?: string;
  createdAt: string;
}

const STATUS_MAP: Record<
  IEvidence['status'],
  { label: string; cls: string; icon: React.ComponentType<React.SVGProps<SVGSVGElement>> }
> = {
  approved: { label: 'Onaylandı', cls: 'bg-success/10 text-success', icon: CheckCircleIcon },
  rejected: { label: 'Reddedildi', cls: 'bg-error/10 text-error', icon: XCircleIcon },
  revision_requested: { label: 'Revizyon isteniyor', cls: 'bg-warning/10 text-warning', icon: ExclamationTriangleIcon },
  pending: { label: 'Beklemede', cls: 'bg-info/10 text-info', icon: ClockIcon },
};

const inputCls =
  'w-full rounded-lg border border-base-300 bg-base-100 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-base-content/40 focus:border-primary focus:ring-2 focus:ring-primary/20';

export default function EvidenceTable({
  evidences,
  canReview,
  currentUser,
  selectedSession,
  onRefresh,
}: {
  evidences: IEvidence[];
  canReview: boolean;
  currentUser: IUser | null;
  selectedSession: IEvidenceSession;
  onRefresh: () => void;
}) {
  const [isEditEvidenceModalOpen, setIsEditEvidenceModalOpen] = useState(false);
  const [editingEvidence, setEditingEvidence] = useState<IEvidence | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);

  const handleOpenEditModal = (evidence: IEvidence) => {
    setEditingEvidence(evidence);
    setEditTitle(evidence.title);
    setEditDescription(evidence.description || '');
    setEditFile(null);
    setIsEditEvidenceModalOpen(true);
  };

  const handleSaveEditEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEvidence) return;
    if (!editTitle.trim()) {
      alert('Başlık boş olamaz.');
      return;
    }

    if (editFile) {
      const allowedExtensions = ['.doc', '.docx'];
      const fileName = editFile.name.toLowerCase();
      const isAllowed = allowedExtensions.some((ext) => fileName.endsWith(ext));
      if (!isAllowed) {
        alert('Sadece Word (.doc, .docx) formatında dosyalar yüklenebilir.');
        return;
      }
    }

    setEditSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('title', editTitle);
      formData.append('description', editDescription);
      if (editFile) {
        formData.append('file', editFile);
      }

      await axios.put(`/api/evidence/${editingEvidence._id}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      alert('Kanıt belgesi başarıyla revize edildi ve yeniden incelemeye gönderildi!');
      setIsEditEvidenceModalOpen(false);
      onRefresh();
    } catch (err: unknown) {
      const msg = axios.isAxiosError(err) ? err.response?.data?.msg : undefined;
      alert(msg || 'Düzenleme kaydedilemedi');
    } finally {
      setEditSubmitting(false);
    }
  };

  const visibleEvidences = canReview
    ? evidences
    : evidences.filter((e) => {
        if (!currentUser) return true;
        if (currentUser._id && e.uploadedBy?._id) {
          return e.uploadedBy._id.toString() === currentUser._id.toString();
        }
        if (currentUser.name && e.uploadedBy?.name) {
          return e.uploadedBy.name === currentUser.name;
        }
        return true;
      });

  return (
    <div className="rounded-2xl border border-base-200 bg-base-100 shadow-sm lg:col-span-2">
      <div className="flex items-start justify-between gap-4 border-b border-base-200 px-6 py-5">
        <div>
          <h3 className="text-base font-semibold text-base-content">
            {canReview ? 'Yüklenen belgeler' : 'Yüklediğim belgeler'}
          </h3>
          <p className="mt-0.5 text-sm text-base-content/60">Oturum: {selectedSession.title}</p>
        </div>
        <span className="rounded-full bg-base-200 px-3 py-1 text-xs font-medium text-base-content/70">
          {visibleEvidences.length} kayıt
        </span>
      </div>

      {visibleEvidences.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <DocumentTextIcon className="h-6 w-6" />
          </span>
          <p className="text-sm text-base-content/60">
            {canReview ? 'Bu oturuma henüz bir belge yüklenmedi.' : 'Bu oturuma henüz bir belge yüklemediniz.'}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-base-200 text-left text-xs font-medium uppercase tracking-wide text-base-content/50">
                <th className="px-6 py-3 font-medium">Belge</th>
                {canReview && <th className="px-4 py-3 font-medium">Yükleyen</th>}
                <th className="px-4 py-3 font-medium">Tarih</th>
                <th className="px-4 py-3 font-medium">Durum</th>
                <th className="px-4 py-3 font-medium">Raportör notu</th>
                <th className="px-6 py-3 text-right font-medium">İşlem</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-base-200">
              {visibleEvidences.map((item) => {
                const st = STATUS_MAP[item.status];
                const StatusIcon = st.icon;
                return (
                  <tr key={item._id} className="transition hover:bg-base-200/40">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <DocumentIcon className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-base-content">{item.title}</div>
                          <div className="truncate text-xs text-base-content/50">
                            {item.fileName} · {Math.round(item.fileSize / 1024)} KB
                          </div>
                        </div>
                      </div>
                    </td>

                    {canReview && (
                      <td className="px-4 py-4 text-base-content/80">{item.uploadedBy?.name || 'Kullanıcı'}</td>
                    )}

                    <td className="whitespace-nowrap px-4 py-4 text-base-content/60">
                      {new Date(item.createdAt).toLocaleDateString('tr-TR')}
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${st.cls}`}
                      >
                        <StatusIcon className="h-3.5 w-3.5" />
                        {st.label}
                      </span>
                    </td>

                    <td className="max-w-xs px-4 py-4">
                      {item.reporterNote ? (
                        <p className="line-clamp-2 rounded-lg bg-base-200/70 px-3 py-2 text-xs text-base-content/70" title={item.reporterNote}>
                          {item.reporterNote}
                        </p>
                      ) : (
                        <span className="text-base-content/30">—</span>
                      )}
                    </td>

                    <td className="px-6 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <a
                          href={item.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-base-300 px-3 py-1.5 text-xs font-medium text-base-content transition hover:bg-base-200"
                        >
                          <ArrowDownTrayIcon className="h-4 w-4" />
                          İndir
                        </a>

                        {item.status === 'revision_requested' && (
                          <button
                            onClick={() => handleOpenEditModal(item)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-content shadow-md shadow-primary/25 transition hover:brightness-95"
                            title="Revize et ve düzenle"
                          >
                            <PencilSquareIcon className="h-4 w-4" />
                            Düzenle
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
      )}

      {/* DÜZENLEME PENCERESİ */}
      <Transition.Root show={isEditEvidenceModalOpen} as={Fragment}>
        <Dialog as="div" className="relative z-50" onClose={() => setIsEditEvidenceModalOpen(false)}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-base-content/40 backdrop-blur-sm" />
          </Transition.Child>

          <div className="fixed inset-0 overflow-y-auto">
            <div className="flex min-h-full items-center justify-center p-4">
              <Transition.Child
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0 scale-95"
                enterTo="opacity-100 scale-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100 scale-100"
                leaveTo="opacity-0 scale-95"
              >
                <Dialog.Panel className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-base-100 shadow-2xl">
                  <div className="flex items-start justify-between gap-4 border-b border-base-200 px-6 py-5">
                    <div>
                      <Dialog.Title className="text-lg font-semibold text-base-content">Belgeyi revize et</Dialog.Title>
                      <p className="mt-0.5 text-sm text-base-content/60">Düzenlemeden sonra yeniden incelemeye gönderilir.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsEditEvidenceModalOpen(false)}
                      className="rounded-lg p-1.5 text-base-content/50 transition hover:bg-base-200 hover:text-base-content"
                      aria-label="Kapat"
                    >
                      <XMarkIcon className="h-5 w-5" />
                    </button>
                  </div>

                  {editingEvidence && (
                    <form onSubmit={handleSaveEditEvidence} className="flex min-h-0 flex-1 flex-col">
                      <div className="flex-1 space-y-5 overflow-y-auto px-6 py-6">
                        {editingEvidence.reporterNote && (
                          <div className="rounded-xl border border-warning/30 bg-warning/5 p-4">
                            <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-warning">
                              <ExclamationTriangleIcon className="h-4 w-4" />
                              Raportörün revizyon notu
                            </div>
                            <p className="text-sm text-base-content/80">{editingEvidence.reporterNote}</p>
                          </div>
                        )}

                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-base-content/80">
                            Belge başlığı <span className="text-error">*</span>
                          </label>
                          <input
                            type="text"
                            className={inputCls}
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            required
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-base-content/80">Açıklama</label>
                          <textarea
                            className={`${inputCls} resize-none`}
                            rows={3}
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                          />
                        </div>

                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-base-content/80">
                            Yeni Word dosyası <span className="font-normal text-base-content/50">(isteğe bağlı)</span>
                          </label>
                          <div
                            className={`relative rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
                              editFile
                                ? 'border-success/50 bg-success/5'
                                : 'border-base-300 bg-base-200/30 hover:border-primary/50 hover:bg-primary/5'
                            }`}
                          >
                            {!editFile && (
                              <input
                                type="file"
                                accept=".doc,.docx"
                                className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                                onChange={(e) => setEditFile(e.target.files?.[0] || null)}
                              />
                            )}
                            {editFile ? (
                              <div className="flex items-center justify-center gap-3">
                                <DocumentIcon className="h-5 w-5 shrink-0 text-success" />
                                <div className="min-w-0 text-left">
                                  <div className="truncate text-sm font-medium text-base-content">{editFile.name}</div>
                                  <div className="text-xs text-base-content/50">{(editFile.size / 1024).toFixed(0)} KB</div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => setEditFile(null)}
                                  className="rounded-lg p-1.5 text-base-content/50 transition hover:bg-error/10 hover:text-error"
                                  aria-label="Dosyayı kaldır"
                                >
                                  <XMarkIcon className="h-5 w-5" />
                                </button>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center gap-1.5">
                                <CloudArrowUpIcon className="h-8 w-8 text-primary" />
                                <p className="text-sm text-base-content">
                                  <span className="font-semibold text-primary">Dosya seçin</span> (.doc, .docx)
                                </p>
                              </div>
                            )}
                          </div>
                          <p className="mt-1.5 text-xs text-base-content/50">
                            Mevcut dosya: {editingEvidence.fileName}. Yeni dosya seçmezseniz mevcut dosya korunur.
                          </p>
                        </div>
                      </div>

                      <div className="flex justify-end gap-3 border-t border-base-200 px-6 py-4">
                        <button
                          type="button"
                          onClick={() => setIsEditEvidenceModalOpen(false)}
                          className="rounded-lg border border-base-300 px-5 py-2 text-sm font-medium text-base-content transition hover:bg-base-200"
                        >
                          Vazgeç
                        </button>
                        <button
                          type="submit"
                          disabled={editSubmitting}
                          className="inline-flex min-w-40 items-center justify-center gap-2 rounded-lg bg-primary px-6 py-2 text-sm font-semibold text-primary-content shadow-md shadow-primary/25 transition hover:brightness-95 disabled:opacity-60"
                        >
                          {editSubmitting ? (
                            <span className="loading loading-spinner loading-xs" />
                          ) : (
                            'Yeniden incelemeye gönder'
                          )}
                        </button>
                      </div>
                    </form>
                  )}
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition.Root>
    </div>
  );
}
