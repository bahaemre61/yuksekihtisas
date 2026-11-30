'use client';

import React, { useState, Fragment } from 'react';
import axios from 'axios';
import { Dialog, Transition } from '@headlessui/react';
import {
  DocumentTextIcon,
  DocumentPlusIcon,
  DocumentDuplicateIcon,
  TrashIcon,
  XMarkIcon,
  CheckCircleIcon,
} from '@heroicons/react/24/outline';

export interface IUser {
  _id: string;
  name: string;
  email: string;
  role: string;
}

type RequestType = 'NEW_DOCUMENT' | 'REVISION' | 'REVOCATION';

const TYPE_OPTIONS: {
  value: RequestType;
  title: string;
  desc: string;
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  accent: string; // seçili durum sınıfları
  iconBg: string;
  sectionTitle: string;
  label: string;
}[] = [
  {
    value: 'NEW_DOCUMENT',
    title: 'Yeni doküman',
    desc: 'Henüz var olmayan bir doküman hazırlanacak.',
    icon: DocumentPlusIcon,
    accent: 'border-primary bg-primary/5 ring-1 ring-primary/30',
    iconBg: 'bg-primary/10 text-primary',
    sectionTitle: 'Hazırlanacak doküman',
    label: 'Yeni Doküman',
  },
  {
    value: 'REVISION',
    title: 'Revizyon',
    desc: 'Mevcut bir dokümanda değişiklik yapılacak.',
    icon: DocumentDuplicateIcon,
    accent: 'border-warning bg-warning/5 ring-1 ring-warning/30',
    iconBg: 'bg-warning/10 text-warning',
    sectionTitle: 'Revize edilecek doküman',
    label: 'Revizyon',
  },
  {
    value: 'REVOCATION',
    title: 'Yürürlükten kaldırma',
    desc: 'Mevcut doküman kullanımdan kaldırılacak.',
    icon: TrashIcon,
    accent: 'border-error bg-error/5 ring-1 ring-error/30',
    iconBg: 'bg-error/10 text-error',
    sectionTitle: 'Kaldırılacak doküman',
    label: 'Yürürlükten Kaldırma',
  },
];

const inputCls =
  'w-full rounded-lg border border-base-300 bg-base-100 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-base-content/40 focus:border-primary focus:ring-2 focus:ring-primary/20';

const MAX_TEXT = 500;

export default function DocumentRequestModal({
  isOpen,
  onClose,
  sessionId,
  currentUser,
  onSuccess,
}: {
  isOpen: boolean;
  onClose: () => void;
  sessionId: string;
  currentUser: IUser | null;
  onSuccess: (data: { documentName: string; requestType: RequestType; documentNo?: string }) => void;
}) {
  const [requestType, setRequestType] = useState<RequestType>('NEW_DOCUMENT');
  const [documentName, setDocumentName] = useState('');
  const [documentNo, setDocumentNo] = useState('');
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const needsNo = requestType !== 'NEW_DOCUMENT';
  const current = TYPE_OPTIONS.find((o) => o.value === requestType)!;

  const todayStr = new Date().toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!documentName.trim()) {
      setError('Lütfen doküman adını giriniz.');
      return;
    }
    if (needsNo && !documentNo.trim()) {
      setError('Revizyon ve yürürlükten kaldırma talepleri için doküman no zorunludur.');
      return;
    }

    setSubmitting(true);
    try {
      await axios.post('/api/evidence/requests', {
        sessionId,
        requestType,
        documentName: documentName.trim(),
        documentNo: documentNo ? documentNo.trim() : '',
        reason: reason ? reason.trim() : '',
        feedback: feedback ? feedback.trim() : '',
      });

      onSuccess({
        documentName: documentName.trim(),
        requestType,
        documentNo: documentNo ? documentNo.trim() : undefined,
      });
      onClose();
      setDocumentName('');
      setDocumentNo('');
      setReason('');
      setFeedback('');
      setRequestType('NEW_DOCUMENT');
    } catch (err: unknown) {
      const msg = axios.isAxiosError(err) ? err.response?.data?.msg : undefined;
      setError(msg || 'Talep oluşturulurken bir hata meydana geldi.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Transition.Root show={isOpen} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={onClose}>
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

        {/* Ekranın ortasında açılan pencere */}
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
              <Dialog.Panel className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-base-100 shadow-2xl">
                {/* Başlık */}
                <div className="flex items-start justify-between gap-4 border-b border-base-200 px-6 py-5">
                  <div>
                    <Dialog.Title className="text-lg font-semibold text-base-content">Doküman talep formu</Dialog.Title>
                    <p className="mt-0.5 text-sm text-base-content/60">
                      {currentUser?.name || 'Kullanıcı'} · {todayStr}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg p-1.5 text-base-content/50 transition hover:bg-base-200 hover:text-base-content"
                    aria-label="Kapat"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                </div>

                <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
                  <div className="flex-1 space-y-8 overflow-y-auto px-6 py-6">
                    {/* Talep türü */}
                    <fieldset>
                      <legend className="mb-3 text-sm font-semibold text-base-content">Ne yapmak istiyorsunuz?</legend>
                      <div className="space-y-2.5" role="radiogroup">
                        {TYPE_OPTIONS.map((opt) => {
                          const selected = requestType === opt.value;
                          const Icon = opt.icon;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              role="radio"
                              aria-checked={selected}
                              onClick={() => setRequestType(opt.value)}
                              className={`flex w-full items-center gap-3.5 rounded-xl border p-3.5 text-left transition ${
                                selected ? opt.accent : 'border-base-200 hover:border-base-300 hover:bg-base-200/40'
                              }`}
                            >
                              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${opt.iconBg}`}>
                                <Icon className="h-5 w-5" />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="block text-sm font-semibold text-base-content">{opt.title}</span>
                                <span className="block text-xs text-base-content/60">{opt.desc}</span>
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

                    {/* Doküman bilgileri */}
                    <section className="space-y-4">
                      <h4 className="text-sm font-semibold text-base-content">{current.sectionTitle}</h4>

                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-base-content/80">
                          Doküman adı <span className="text-error">*</span>
                        </label>
                        <input
                          type="text"
                          className={inputCls}
                          placeholder="Örn: Personel Eğitim Prosedürü"
                          value={documentName}
                          onChange={(e) => setDocumentName(e.target.value)}
                          autoFocus
                        />
                      </div>

                      {needsNo && (
                        <div>
                          <label className="mb-1.5 block text-sm font-medium text-base-content/80">
                            Doküman no <span className="text-error">*</span>
                          </label>
                          <input
                            type="text"
                            className={inputCls}
                            placeholder="Örn: PR-001 veya FR-042"
                            value={documentNo}
                            onChange={(e) => setDocumentNo(e.target.value)}
                          />
                        </div>
                      )}
                    </section>

                    {/* Gerekçe ve görüş */}
                    <section className="space-y-4">
                      <h4 className="text-sm font-semibold text-base-content">
                        Ek bilgiler <span className="font-normal text-base-content/50">(isteğe bağlı)</span>
                      </h4>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <label className="text-sm font-medium text-base-content/80">Talep gerekçesi</label>
                          <span className="text-xs text-base-content/40">{reason.length}/{MAX_TEXT}</span>
                        </div>
                        <textarea
                          className={`${inputCls} resize-none`}
                          rows={3}
                          maxLength={MAX_TEXT}
                          placeholder="Bu talebin nedenini kısaca açıklayın"
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                        />
                      </div>

                      <div>
                        <div className="mb-1.5 flex items-center justify-between">
                          <label className="text-sm font-medium text-base-content/80">İlgili kişi/kurul görüşü</label>
                          <span className="text-xs text-base-content/40">{feedback.length}/{MAX_TEXT}</span>
                        </div>
                        <textarea
                          className={`${inputCls} resize-none`}
                          rows={3}
                          maxLength={MAX_TEXT}
                          placeholder="Varsa görüş ve notlar"
                          value={feedback}
                          onChange={(e) => setFeedback(e.target.value)}
                        />
                      </div>
                    </section>

                    {error && (
                      <div className="rounded-lg border border-error/30 bg-error/5 px-4 py-3 text-sm text-error" role="alert">
                        {error}
                      </div>
                    )}
                  </div>

                  {/* Alt çubuk */}
                  <div className="flex items-center justify-between gap-3 border-t border-base-200 bg-base-100 px-6 py-4">
                    <span className="hidden items-center gap-1.5 text-xs text-base-content/50 sm:inline-flex">
                      <DocumentTextIcon className="h-4 w-4" />
                      {current.label}
                    </span>
                    <div className="ml-auto flex gap-3">
                      <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg border border-base-300 px-5 py-2 text-sm font-medium text-base-content transition hover:bg-base-200"
                      >
                        Vazgeç
                      </button>
                      <button
                        type="submit"
                        disabled={submitting}
                        className="inline-flex min-w-32 items-center justify-center gap-2 rounded-lg bg-primary px-6 py-2 text-sm font-semibold text-primary-content shadow-md shadow-primary/25 transition hover:brightness-95 disabled:opacity-60"
                      >
                        {submitting ? <span className="loading loading-spinner loading-xs" /> : 'Formu kaydet'}
                      </button>
                    </div>
                  </div>
                </form>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition.Root>
  );
}
