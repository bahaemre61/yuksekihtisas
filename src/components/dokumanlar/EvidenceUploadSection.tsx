'use client';

import React, { useState } from 'react';
import axios from 'axios';
import {
  DocumentTextIcon,
  CloudArrowUpIcon,
  ArrowDownTrayIcon,
  CheckIcon,
  CheckCircleIcon,
  ArrowPathIcon,
  XMarkIcon,
  DocumentIcon,
  LockClosedIcon,
} from '@heroicons/react/24/outline';

export interface ICompletedFormInfo {
  requestId?: string;
  documentName: string;
  requestType: 'NEW_DOCUMENT' | 'REVISION' | 'REVOCATION';
  documentNo?: string;
}

const REQUEST_TYPE_LABELS: Record<ICompletedFormInfo['requestType'], string> = {
  NEW_DOCUMENT: 'Yeni Doküman',
  REVISION: 'Revizyon',
  REVOCATION: 'Yürürlükten Kaldırma',
};

const FALLBACK_TEMPLATES = [
  { id: '0', title: 'İş Akış Şablonu', filename: '1_İş_Akış_Şablonu.docx', downloadUrl: '/api/evidence/templates/0' },
  { id: '1', title: 'Organizasyon Şeması 1', filename: '2_Organizasyon_Şeması_Şablonu_1.docx', downloadUrl: '/api/evidence/templates/1' },
  { id: '2', title: 'Organizasyon Şeması 2', filename: '3_Organizasyon_Şeması_Şablonu_2.docx', downloadUrl: '/api/evidence/templates/2' },
  { id: '3', title: 'Boş Doküman Şablonu', filename: '4_Boş_Doküman_Şablonu.docx', downloadUrl: '/api/evidence/templates/3' },
];

type StepKey = 1 | 2;

const inputCls =
  'w-full rounded-lg border border-base-300 bg-base-100 px-3.5 py-2.5 text-sm outline-none transition placeholder:text-base-content/40 focus:border-primary focus:ring-2 focus:ring-primary/20';

export default function EvidenceUploadSection({
  sessionId,
  sessionTitle,
  sessionOwner,
  onUploadSuccess,
  onOpenDocumentRequestModal,
  completedForm,
  onResetFormStep,
}: {
  sessionId: string;
  sessionTitle?: string;
  sessionOwner?: string;
  onUploadSuccess: () => void;
  onOpenDocumentRequestModal: () => void;
  completedForm: ICompletedFormInfo | null;
  onResetFormStep: () => void;
}) {
  const [step, setStep] = useState<StepKey>(1);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [dynamicTemplates, setDynamicTemplates] = useState<{ id: string; title: string; filename: string; downloadUrl: string }[]>([]);

  const isStep1Done = !!completedForm;
  const templates = dynamicTemplates.length > 0 ? dynamicTemplates : FALLBACK_TEMPLATES;

  React.useEffect(() => {
    axios.get('/api/evidence/templates')
      .then((res) => {
        if (res.data?.templates) {
          setDynamicTemplates(res.data.templates);
        }
      })
      .catch(() => {});
  }, []);

  // Form tamamlanınca başlığı otomatik doldur ve yükleme adımına geç; sıfırlanınca başa dön
  React.useEffect(() => {
    if (completedForm) {
      setUploadTitle(`${completedForm.documentName} (${REQUEST_TYPE_LABELS[completedForm.requestType]})`);
      setStep(2);
    } else {
      setStep(1);
    }
  }, [completedForm]);

  const pickFile = (file: File | null | undefined) => {
    if (!file) return;
    if (!['.doc', '.docx'].some((ext) => file.name.toLowerCase().endsWith(ext))) {
      alert('Sadece Word (.doc, .docx) formatında dosyalar yüklenebilir.');
      return;
    }
    setUploadFile(file);
  };

  const handleUploadEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionId) {
      alert('Lütfen önce bir oturum seçiniz.');
      return;
    }
    if (!isStep1Done) {
      alert('Lütfen önce 1. Adımdaki Dijital Doküman Talep Formunu doldurunuz.');
      return;
    }
    if (!uploadTitle.trim() || !uploadFile) {
      alert('Lütfen belge başlığını ve doldurduğunuz Word dosyasını seçiniz.');
      return;
    }
    if (!['.doc', '.docx'].some((ext) => uploadFile.name.toLowerCase().endsWith(ext))) {
      alert('Sadece Word (.doc, .docx) formatında dosyalar yüklenebilir.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('sessionId', sessionId);
      formData.append('title', uploadTitle);
      formData.append('description', uploadDescription);
      formData.append('file', uploadFile);

      await axios.post('/api/evidence/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      alert('Kanıt belgesi başarıyla yüklendi ve Raportör incelemesine gönderildi!');
      setUploadTitle('');
      setUploadDescription('');
      setUploadFile(null);
      onResetFormStep(); // Adımı sıfırla
      onUploadSuccess();
    } catch (err: unknown) {
      const msg = axios.isAxiosError(err) ? err.response?.data?.msg : undefined;
      alert(msg || 'Kanıt yükleme hatası');
    } finally {
      setUploading(false);
    }
  };

  const steps: { key: StepKey; title: string; hint: string; done: boolean; locked: boolean }[] = [
    {
      key: 1,
      title: 'Talep formu',
      hint: isStep1Done ? 'Tamamlandı' : 'Doldurulması gerekli',
      done: isStep1Done,
      locked: false,
    },
    {
      key: 2,
      title: 'Dosya yükle',
      hint: isStep1Done ? 'Hazır' : 'Önce 1. adım',
      done: false,
      locked: !isStep1Done,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      {/* ───── SOL: ÖZET + ADIMLAR + ŞABLONLAR ───── */}
      <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="rounded-2xl border border-base-200 bg-base-100 p-5 shadow-sm">
          <div className="text-xs font-medium uppercase tracking-wide text-base-content/50">Oturum</div>
          <div className="mt-1 line-clamp-2 font-semibold text-base-content">{sessionTitle || 'Seçili oturum'}</div>
          {sessionOwner && <div className="mt-0.5 text-xs text-base-content/50">Sahibi: {sessionOwner}</div>}

          <ol className="relative mt-5 space-y-1">
            {steps.map((s, i) => {
              const active = step === s.key;
              return (
                <li key={s.key} className="relative">
                  {i < steps.length - 1 && (
                    <span className={`absolute left-[15px] top-9 h-[calc(100%-1.25rem)] w-px ${s.done ? 'bg-primary' : 'bg-base-300'}`} />
                  )}
                  <button
                    type="button"
                    disabled={s.locked}
                    onClick={() => setStep(s.key)}
                    className={`flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition ${
                      active ? 'bg-primary/5' : s.locked ? 'cursor-not-allowed' : 'hover:bg-base-200/60'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                        s.done
                          ? 'bg-primary text-primary-content'
                          : active
                          ? 'bg-base-100 text-primary ring-2 ring-primary'
                          : 'bg-base-200 text-base-content/50'
                      }`}
                    >
                      {s.done ? <CheckIcon className="h-4 w-4" strokeWidth={3} /> : s.locked ? <LockClosedIcon className="h-4 w-4" /> : s.key}
                    </span>
                    <span className="min-w-0">
                      <span className={`block text-sm font-medium ${s.locked ? 'text-base-content/50' : 'text-base-content'}`}>{s.title}</span>
                      <span className={`block text-xs ${s.done ? 'text-success' : 'text-base-content/50'}`}>{s.hint}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="rounded-2xl border border-base-200 bg-base-100 p-5 shadow-sm">
          <div className="mb-3 text-sm font-semibold text-base-content">Word şablonları</div>
          <ul className="space-y-1">
            {templates.map((tmpl) => (
              <li key={tmpl.id}>
                <a
                  href={tmpl.downloadUrl}
                  download={tmpl.filename}
                  className="group flex items-center gap-2.5 rounded-lg px-2 py-2 text-sm text-base-content/80 transition hover:bg-primary/5 hover:text-primary"
                >
                  <DocumentIcon className="h-4 w-4 shrink-0 text-base-content/40 group-hover:text-primary" />
                  <span className="min-w-0 flex-1 truncate">{tmpl.title}</span>
                  <ArrowDownTrayIcon className="h-4 w-4 shrink-0 text-base-content/30 group-hover:text-primary" />
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-2 px-2 text-xs text-base-content/50">İndirip doldurduktan sonra 2. adımda yükleyin.</p>
        </div>
      </aside>

      {/* ───── SAĞ: FORM ───── */}
      <section className="rounded-2xl border border-base-200 bg-base-100 p-6 shadow-sm md:p-8">
        {step === 1 && (
          <div className="space-y-6">
            <header>
              <h3 className="text-lg font-semibold text-base-content">Talep formu</h3>
              <p className="mt-1 text-sm text-base-content/60">
                Dosya yüklemeden önce hangi dokümanla ilgili olduğunuzu belirten dijital talep formunu doldurun.
              </p>
            </header>

            {isStep1Done ? (
              <div className="rounded-xl border border-success/30 bg-success/5 p-5">
                <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-success">
                  <CheckCircleIcon className="h-5 w-5" />
                  Talep formu kaydedildi
                </div>
                <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-base-content/50">Doküman adı</dt>
                    <dd className="mt-0.5 font-medium text-base-content">{completedForm.documentName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-base-content/50">Talep türü</dt>
                    <dd className="mt-0.5 font-medium text-base-content">{REQUEST_TYPE_LABELS[completedForm.requestType]}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-base-content/50">Doküman no</dt>
                    <dd className="mt-0.5 font-medium text-base-content">{completedForm.documentNo || '—'}</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-base-300 bg-base-200/30 px-6 py-12 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <DocumentTextIcon className="h-6 w-6" />
                </span>
                <p className="max-w-sm text-sm text-base-content/60">Henüz form doldurulmadı.</p>
              </div>
            )}

            <footer className="flex flex-wrap items-center gap-3 border-t border-base-200 pt-5">
              <button
                type="button"
                onClick={onOpenDocumentRequestModal}
                className={
                  isStep1Done
                    ? 'inline-flex items-center gap-2 rounded-lg border border-base-300 px-4 py-2 text-sm font-medium text-base-content transition hover:bg-base-200'
                    : 'inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-content shadow-md shadow-primary/25 transition hover:brightness-95'
                }
              >
                <DocumentTextIcon className="h-4 w-4" />
                {isStep1Done ? 'Formu gör / yeniden doldur' : 'Formu doldur'}
              </button>
              {isStep1Done && (
                <>
                  <button
                    type="button"
                    onClick={onResetFormStep}
                    className="inline-flex items-center gap-1.5 text-sm text-base-content/50 transition hover:text-error"
                  >
                    <ArrowPathIcon className="h-4 w-4" />
                    Baştan başlat
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="ml-auto inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-primary-content shadow-md shadow-primary/25 transition hover:brightness-95"
                  >
                    Devam
                  </button>
                </>
              )}
            </footer>
          </div>
        )}

        {step === 2 && (
          <form onSubmit={handleUploadEvidence} className="space-y-6">
            <header>
              <h3 className="text-lg font-semibold text-base-content">Doküman bilgileri</h3>
              <p className="mt-1 text-sm text-base-content/60">Doldurduğunuz Word dosyası raportör incelemesine gönderilir.</p>
            </header>

            {completedForm && (
              <div className="flex items-center gap-3 rounded-lg bg-base-200/60 px-4 py-3 text-sm">
                <CheckCircleIcon className="h-5 w-5 shrink-0 text-success" />
                <span className="min-w-0 truncate text-base-content/70">
                  <span className="font-medium text-base-content">{completedForm.documentName}</span>
                  {' · '}
                  {REQUEST_TYPE_LABELS[completedForm.requestType]}
                </span>
                <button type="button" onClick={() => setStep(1)} className="ml-auto shrink-0 text-xs font-medium text-primary hover:underline">
                  Değiştir
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-5">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-base-content">
                  Belge başlığı <span className="text-error">*</span>
                </label>
                <input
                  type="text"
                  className={inputCls}
                  placeholder="Örn: 2026 Kalite Raporu"
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-base-content">Açıklama</label>
                <textarea
                  className={`${inputCls} resize-y`}
                  rows={3}
                  placeholder="Belgeyle ilgili kısa bir not (isteğe bağlı)"
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-base-content">
                  Word dosyası <span className="text-error">*</span>
                </label>
                <div
                  onDragOver={(e) => { e.preventDefault(); setIsDraggingOver(true); }}
                  onDragLeave={(e) => { e.preventDefault(); setIsDraggingOver(false); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingOver(false);
                    pickFile(e.dataTransfer.files?.[0]);
                  }}
                  className={`relative rounded-xl border-2 border-dashed px-4 py-10 text-center transition ${
                    isDraggingOver
                      ? 'border-primary bg-primary/10'
                      : uploadFile
                      ? 'border-success/50 bg-success/5'
                      : 'border-base-300 bg-base-200/30 hover:border-primary/50 hover:bg-primary/5'
                  }`}
                >
                  {!uploadFile && (
                    <input
                      type="file"
                      accept=".doc,.docx"
                      className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
                      onChange={(e) => pickFile(e.target.files?.[0])}
                    />
                  )}

                  {uploadFile ? (
                    <div className="flex items-center justify-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-success/10 text-success">
                        <DocumentIcon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 text-left">
                        <div className="truncate text-sm font-medium text-base-content">{uploadFile.name}</div>
                        <div className="text-xs text-base-content/50">{(uploadFile.size / 1024).toFixed(0)} KB</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setUploadFile(null)}
                        className="rounded-lg p-1.5 text-base-content/50 transition hover:bg-error/10 hover:text-error"
                        aria-label="Dosyayı kaldır"
                      >
                        <XMarkIcon className="h-5 w-5" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-2">
                      <CloudArrowUpIcon className="h-9 w-9 text-primary" />
                      <p className="text-sm text-base-content">
                        <span className="font-semibold text-primary">Dosya seçin</span> veya buraya sürükleyin
                      </p>
                      <p className="text-xs text-base-content/50">Yalnızca .doc ve .docx</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <footer className="flex items-center justify-end gap-3 border-t border-base-200 pt-5">
              <button
                type="button"
                onClick={() => { setUploadFile(null); setUploadDescription(''); }}
                disabled={!uploadFile && !uploadDescription}
                className="rounded-lg border border-base-300 px-5 py-2 text-sm font-medium text-base-content transition hover:bg-base-200 disabled:opacity-40"
              >
                Temizle
              </button>
              <button
                type="submit"
                disabled={uploading || !uploadFile || !uploadTitle.trim()}
                className="inline-flex min-w-36 items-center justify-center gap-2 rounded-lg bg-primary px-6 py-2 text-sm font-semibold text-primary-content shadow-md shadow-primary/25 transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
              >
                {uploading ? <span className="loading loading-spinner loading-xs" /> : 'Raportöre gönder'}
              </button>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}
