'use client';

import React, { useState, useEffect, Fragment } from 'react';
import axios from 'axios';
import { Dialog, Transition } from '@headlessui/react';
import {
  ShieldCheckIcon,
  CheckCircleIcon,
  XCircleIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  ArrowDownTrayIcon,
  DocumentTextIcon,
  DocumentIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { IEvidenceSession } from './SessionCard';
import { IEvidence } from './EvidenceTable';

export interface IDocumentRequestData {
  _id: string;
  sessionId: string;
  evidenceId?: IEvidence;
  requester: { name: string; email: string; role: string };
  requestDate: string;
  requestType: 'NEW_DOCUMENT' | 'REVISION' | 'REVOCATION';
  documentName: string;
  documentNo?: string;
  reason?: string;
  feedback?: string;
  status: 'pending' | 'approved' | 'rejected' | 'revision_requested';
  createdAt: string;
}

type ReviewDecision = 'approved' | 'rejected' | 'revision_requested';

type IconType = React.ComponentType<React.SVGProps<SVGSVGElement>>;

const STATUS_MAP: Record<IEvidence['status'], { label: string; cls: string; icon: IconType }> = {
  approved: { label: 'Onaylandı', cls: 'bg-success/10 text-success', icon: CheckCircleIcon },
  rejected: { label: 'Reddedildi', cls: 'bg-error/10 text-error', icon: XCircleIcon },
  revision_requested: { label: 'Revizyon', cls: 'bg-warning/10 text-warning', icon: ExclamationTriangleIcon },
  pending: { label: 'Beklemede', cls: 'bg-info/10 text-info', icon: ClockIcon },
};

const TYPE_MAP: Record<IDocumentRequestData['requestType'], { label: string; cls: string }> = {
  NEW_DOCUMENT: { label: 'Yeni doküman', cls: 'bg-primary/10 text-primary' },
  REVISION: { label: 'Revizyon', cls: 'bg-warning/10 text-warning' },
  REVOCATION: { label: 'Yürürlükten kaldırma', cls: 'bg-error/10 text-error' },
};

const DECISIONS: {
  value: ReviewDecision;
  title: string;
  desc: string;
  icon: IconType;
  accent: string;
  iconBg: string;
  submit: string;
}[] = [
  {
    value: 'approved',
    title: 'Onayla',
    desc: 'Belge uygun, süreç tamamlanır.',
    icon: CheckCircleIcon,
    accent: 'border-success bg-success/5 ring-1 ring-success/30',
    iconBg: 'bg-success/10 text-success',
    submit: 'Onayla ve kaydet',
  },
  {
    value: 'revision_requested',
    title: 'Revizyon iste',
    desc: 'Yükleyen belgeyi düzeltip yeniden gönderir.',
    icon: ExclamationTriangleIcon,
    accent: 'border-warning bg-warning/5 ring-1 ring-warning/30',
    iconBg: 'bg-warning/10 text-warning',
    submit: 'Revizyon iste ve kaydet',
  },
  {
    value: 'rejected',
    title: 'Reddet',
    desc: 'Belge kabul edilmez.',
    icon: XCircleIcon,
    accent: 'border-error bg-error/5 ring-1 ring-error/30',
    iconBg: 'bg-error/10 text-error',
    submit: 'Reddet ve kaydet',
  },
];

const inputCls =
  'w-full rounded-lg border border-base-300 bg-base-100 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-base-content/40 focus:border-primary focus:ring-2 focus:ring-primary/20';

const EmptyState = ({ icon: Icon, text }: { icon: IconType; text: string }) => (
  <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
      <Icon className="h-6 w-6" />
    </span>
    <p className="text-sm text-base-content/60">{text}</p>
  </div>
);

const Th = ({ children, right }: { children: React.ReactNode; right?: boolean }) => (
  <th className={`px-4 py-3 font-medium first:pl-6 last:pr-6 ${right ? 'text-right' : ''}`}>{children}</th>
);

export default function ReviewPanel({
  sessions,
  selectedSession,
  evidences,
  onSelectSession,
  onRefresh,
}: {
  sessions: IEvidenceSession[];
  selectedSession: IEvidenceSession | null;
  evidences: IEvidence[];
  onSelectSession: (s: IEvidenceSession) => void;
  onRefresh: () => void;
}) {
  const [docRequests, setDocRequests] = useState<IDocumentRequestData[]>([]);
  const [activeSubTab, setActiveSubTab] = useState<'requests' | 'evidences'>('requests');

  // Review Modal
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [reviewEvidence, setReviewEvidence] = useState<IEvidence | null>(null);
  const [reviewStatus, setReviewStatus] = useState<ReviewDecision>('approved');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);

  useEffect(() => {
    if (selectedSession) {
      fetchRequests(selectedSession._id);
    }
  }, [selectedSession]);

  const fetchRequests = async (sessionId: string) => {
    try {
      const res = await axios.get(`/api/evidence/requests?sessionId=${sessionId}`);
      setDocRequests(res.data);
    } catch (err) {
      console.error('Fetch doc requests error:', err);
    }
  };

  const handleOpenReviewModal = (evidence: IEvidence, status: ReviewDecision) => {
    setReviewEvidence(evidence);
    setReviewStatus(status);
    setReviewNote('');
    setIsReviewModalOpen(true);
  };

  const handleSaveReview = async () => {
    if (!reviewEvidence) return;
    setReviewSubmitting(true);
    try {
      await axios.put(`/api/evidence/${reviewEvidence._id}/status`, {
        status: reviewStatus,
        reporterNote: reviewNote,
      });
      alert('Kanıt durumu güncellendi!');
      setIsReviewModalOpen(false);
      onRefresh();
      if (selectedSession) fetchRequests(selectedSession._id);
    } catch (err: unknown) {
      const msg = axios.isAxiosError(err) ? err.response?.data?.msg : undefined;
      alert(msg || 'Durum güncelleme hatası');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const subTabs = [
    { key: 'requests' as const, label: 'Talep formları', count: docRequests.length, icon: DocumentTextIcon },
    { key: 'evidences' as const, label: 'Kanıt belgeleri', count: evidences.length, icon: ShieldCheckIcon },
  ];

  const currentDecision = DECISIONS.find((d) => d.value === reviewStatus)!;

  return (
    <div className="rounded-2xl border border-base-200 bg-base-100 shadow-sm">
      {/* Başlık */}
      <div className="flex flex-col gap-4 border-b border-base-200 px-6 py-5 md:flex-row md:items-center md:justify-between">
        <div>
          <h3 className="text-base font-semibold text-base-content">İnceleme paneli</h3>
          <p className="mt-0.5 text-sm text-base-content/60">
            Gelen talep formlarını ve yüklenen belgeleri inceleyin, onaylayın veya revizyon isteyin.
          </p>
        </div>

        {sessions.length > 0 && (
          <select
            className="rounded-lg border border-base-300 bg-base-100 px-3.5 py-2 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
            value={selectedSession?._id || ''}
            onChange={(e) => {
              const s = sessions.find((item) => item._id === e.target.value);
              if (s) onSelectSession(s);
            }}
          >
            {sessions.map((s) => (
              <option key={s._id} value={s._id}>
                Oturum: {s.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Alt sekmeler */}
      <div className="flex gap-6 border-b border-base-200 px-6">
        {subTabs.map((t) => {
          const active = activeSubTab === t.key;
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              onClick={() => setActiveSubTab(t.key)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 py-3 text-sm font-medium transition ${
                active
                  ? 'border-primary text-primary'
                  : 'border-transparent text-base-content/60 hover:text-base-content'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  active ? 'bg-primary/10 text-primary' : 'bg-base-200 text-base-content/60'
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ALT SEKME 1: TALEP FORMLARI */}
      {activeSubTab === 'requests' &&
        (docRequests.length === 0 ? (
          <EmptyState icon={DocumentTextIcon} text="Bu oturuma ait henüz dijital talep formu bulunmuyor." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-base-200 text-left text-xs uppercase tracking-wide text-base-content/50">
                  <Th>Talep eden</Th>
                  <Th>Tür</Th>
                  <Th>Doküman</Th>
                  <Th>Gerekçe / görüş</Th>
                  <Th>Ek belge</Th>
                  <Th>Tarih</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-base-200">
                {docRequests.map((req) => {
                  const tp = TYPE_MAP[req.requestType];
                  return (
                    <tr key={req._id} className="align-top transition hover:bg-base-200/40">
                      <td className="px-4 py-4 pl-6">
                        <div className="font-medium text-base-content">{req.requester?.name || 'Kullanıcı'}</div>
                        <div className="text-xs text-base-content/50">{req.requester?.email}</div>
                      </td>

                      <td className="px-4 py-4">
                        <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${tp.cls}`}>
                          {tp.label}
                        </span>
                      </td>

                      <td className="px-4 py-4">
                        <div className="font-medium text-base-content">{req.documentName}</div>
                        {req.documentNo && <div className="text-xs text-primary">No: {req.documentNo}</div>}
                      </td>

                      <td className="max-w-xs px-4 py-4">
                        <p className="line-clamp-2 text-base-content/80" title={req.reason}>
                          {req.reason || <span className="text-base-content/40">Gerekçe belirtilmedi</span>}
                        </p>
                        {req.feedback && (
                          <p className="mt-1 line-clamp-2 text-xs text-base-content/50" title={req.feedback}>
                            Görüş: {req.feedback}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-4">
                        {req.evidenceId ? (
                          <a
                            href={req.evidenceId.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex max-w-[12rem] items-center gap-1.5 rounded-lg border border-base-300 px-3 py-1.5 text-xs font-medium text-base-content transition hover:bg-base-200"
                          >
                            <ArrowDownTrayIcon className="h-4 w-4 shrink-0" />
                            <span className="truncate">{req.evidenceId.fileName}</span>
                          </a>
                        ) : (
                          <span className="text-base-content/40">—</span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 pr-6 text-base-content/60">
                        {new Date(req.requestDate).toLocaleDateString('tr-TR')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}

      {/* ALT SEKME 2: KANIT İNCELEME */}
      {activeSubTab === 'evidences' &&
        (evidences.length === 0 ? (
          <EmptyState icon={CheckCircleIcon} text="İncelenecek kanıt bulunmamaktadır." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-base-200 text-left text-xs uppercase tracking-wide text-base-content/50">
                  <Th>Belge</Th>
                  <Th>Yükleyen</Th>
                  <Th>Açıklama</Th>
                  <Th>Durum</Th>
                  <Th>Raportör notu</Th>
                  <Th right>İnceleme</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-base-200">
                {evidences.map((item) => {
                  const st = STATUS_MAP[item.status];
                  const StatusIcon = st.icon;
                  return (
                    <tr key={item._id} className="align-top transition hover:bg-base-200/40">
                      <td className="px-3 py-4 pl-5">
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <DocumentIcon className="h-5 w-5" />
                          </span>
                          <div className="min-w-0">
                            <div className="truncate font-medium text-base-content">{item.title}</div>
                            <a
                              href={item.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex max-w-[11rem] items-center gap-1 text-xs text-primary hover:underline"
                            >
                              <ArrowDownTrayIcon className="h-3.5 w-3.5 shrink-0" />
                              <span className="truncate">{item.fileName}</span>
                            </a>
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-4">
                        <div className="font-medium text-base-content">{item.uploadedBy?.name || 'Kullanıcı'}</div>
                        <div className="text-xs text-base-content/50">{item.uploadedBy?.email}</div>
                      </td>

                      <td className="max-w-[10rem] px-3 py-4">
                        <p className="line-clamp-2 text-base-content/80" title={item.description}>
                          {item.description || <span className="text-base-content/40">—</span>}
                        </p>
                      </td>

                      <td className="px-3 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${st.cls}`}
                        >
                          <StatusIcon className="h-3.5 w-3.5" />
                          {st.label}
                        </span>
                      </td>

                      <td className="max-w-[10rem] px-3 py-4">
                        {item.reporterNote ? (
                          <p className="line-clamp-2 rounded-lg bg-base-200/70 px-3 py-2 text-xs text-base-content/70" title={item.reporterNote}>
                            {item.reporterNote}
                          </p>
                        ) : (
                          <span className="text-base-content/30">—</span>
                        )}
                      </td>

                      <td className="px-3 py-4 pr-5">
                        <div className="flex flex-col items-end gap-1.5">
                          <button
                            onClick={() => handleOpenReviewModal(item, 'approved')}
                            className="inline-flex w-28 items-center justify-center gap-1.5 rounded-lg bg-success/10 px-3 py-1.5 text-xs font-semibold text-success transition hover:bg-success hover:text-success-content"
                            title="Onayla"
                          >
                            <CheckCircleIcon className="h-4 w-4" />
                            Onayla
                          </button>
                          <button
                            onClick={() => handleOpenReviewModal(item, 'revision_requested')}
                            className="inline-flex w-28 items-center justify-center gap-1.5 rounded-lg bg-warning/10 px-3 py-1.5 text-xs font-semibold text-warning transition hover:bg-warning hover:text-warning-content"
                            title="Revizyon iste"
                          >
                            <ExclamationTriangleIcon className="h-4 w-4" />
                            Revizyon
                          </button>
                          <button
                            onClick={() => handleOpenReviewModal(item, 'rejected')}
                            className="inline-flex w-28 items-center justify-center gap-1.5 rounded-lg bg-error/10 px-3 py-1.5 text-xs font-semibold text-error transition hover:bg-error hover:text-error-content"
                            title="Reddet"
                          >
                            <XCircleIcon className="h-4 w-4" />
                            Reddet
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}

      {/* DEĞERLENDİRME PENCERESİ */}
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
                      <Dialog.Title className="text-lg font-semibold text-base-content">Belgeyi değerlendir</Dialog.Title>
                      {reviewEvidence && (
                        <p className="mt-0.5 text-sm text-base-content/60">
                          {reviewEvidence.title} · {reviewEvidence.uploadedBy?.name}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsReviewModalOpen(false)}
                      className="rounded-lg p-1.5 text-base-content/50 transition hover:bg-base-200 hover:text-base-content"
                      aria-label="Kapat"
                    >
                      <XMarkIcon className="h-5 w-5" />
                    </button>
                  </div>

                  {reviewEvidence && (
                    <>
                      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
                        <fieldset>
                          <legend className="mb-3 text-sm font-semibold text-base-content">Kararınız</legend>
                          <div className="space-y-2.5" role="radiogroup">
                            {DECISIONS.map((d) => {
                              const selected = reviewStatus === d.value;
                              const Icon = d.icon;
                              return (
                                <button
                                  key={d.value}
                                  type="button"
                                  role="radio"
                                  aria-checked={selected}
                                  onClick={() => setReviewStatus(d.value)}
                                  className={`flex w-full items-center gap-3.5 rounded-xl border p-3.5 text-left transition ${
                                    selected ? d.accent : 'border-base-200 hover:border-base-300 hover:bg-base-200/40'
                                  }`}
                                >
                                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${d.iconBg}`}>
                                    <Icon className="h-5 w-5" />
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block text-sm font-semibold text-base-content">{d.title}</span>
                                    <span className="block text-xs text-base-content/60">{d.desc}</span>
                                  </span>
                                  <span
                                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                                      selected ? 'border-transparent bg-base-content text-base-100' : 'border-base-300'
                                    }`}
                                  >
                                    {selected && <CheckCircleIcon className="h-5 w-5" />}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </fieldset>

                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-base-content/80">
                            Değerlendirme notu <span className="font-normal text-base-content/50">(isteğe bağlı)</span>
                          </label>
                          <textarea
                            className={`${inputCls} resize-none`}
                            rows={3}
                            placeholder="Değerlendirme notunuzu yazınız"
                            value={reviewNote}
                            onChange={(e) => setReviewNote(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="flex justify-end gap-3 border-t border-base-200 px-6 py-4">
                        <button
                          type="button"
                          onClick={() => setIsReviewModalOpen(false)}
                          className="rounded-lg border border-base-300 px-5 py-2 text-sm font-medium text-base-content transition hover:bg-base-200"
                        >
                          Vazgeç
                        </button>
                        <button
                          onClick={handleSaveReview}
                          disabled={reviewSubmitting}
                          className="inline-flex min-w-40 items-center justify-center gap-2 rounded-lg bg-primary px-6 py-2 text-sm font-semibold text-primary-content shadow-md shadow-primary/25 transition hover:brightness-95 disabled:opacity-60"
                        >
                          {reviewSubmitting ? (
                            <span className="loading loading-spinner loading-xs" />
                          ) : (
                            currentDecision.submit
                          )}
                        </button>
                      </div>
                    </>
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
