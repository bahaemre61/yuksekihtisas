import type { Metadata } from 'next';
import { PlusIcon, FunnelIcon, XMarkIcon, MagnifyingGlassIcon } from '@heroicons/react/20/solid';
import { Button, StatusBadge, TextField, STATUS_PRESETS, type StatusKey } from '@/src/components/ui';

export const metadata: Metadata = { title: 'UI Kit — Kurumsal Portal Tasarım Sistemi' };

const PALETTE = [
  { name: 'Kurumsal Lacivert', hex: '#1D3B7A', cls: 'bg-brand-navy', note: '10.5:1 (AAA)' },
  { name: 'Kurumsal Bordo', hex: '#9E1B32', cls: 'bg-brand-bordo', note: '7.6:1 (AAA)' },
  { name: 'Sayfa Zemini', hex: '#F8FAFC', cls: 'bg-surface-page', note: 'Yüzey altı' },
  { name: 'Kart Yüzeyi', hex: '#FFFFFF', cls: 'bg-surface-card', note: '17.4:1 metin' },
  { name: 'Başarı (Tamamlandı)', hex: '#065F46', cls: 'bg-status-success-fg', note: '7.4:1 on #D1FAE5' },
  { name: 'Uyarı (Beklemede)', hex: '#78350F', cls: 'bg-status-warning-fg', note: '8.3:1 on #FEF3C7' },
  { name: 'Bilgi (Atandı)', hex: '#075985', cls: 'bg-status-info-fg', note: '6.8:1 on #E0F2FE' },
  { name: 'Hata / Acil', hex: '#9F1239', cls: 'bg-status-danger-fg', note: '6.9:1 on #FFE4E6' },
];

const TYPE_SCALE = [
  { token: 'text-ds-display', spec: 'Display / Page Title (28px / 36px · Bold)', sample: 'Hoşgeldiniz, Güncel Durum ve Talepleriniz' },
  { token: 'text-ds-section', spec: 'Heading / Section (20px / 28px · SemiBold)', sample: 'Son Araç ve Teknik Destek Taleplerim' },
  { token: 'text-ds-card', spec: 'Heading / Card (17px / 24px · SemiBold)', sample: 'Günün Yemek Menüsü & Kurumsal Duyurular' },
  { token: 'text-ds-body', spec: 'Body / Default (14px / 22px · Regular)', sample: "Rektörlük binası toplantısı için saat 14:00'te araç tahsisi talep edilmektedir." },
  { token: 'text-ds-label', spec: 'Label / UI (13px / 18px · SemiBold)', sample: 'Kullanıcı Adı (ad.soyad) veya Kurumsal E-posta' },
  { token: 'text-ds-mono font-ds-mono font-medium', spec: 'Mono / Code (12px / 18px · Medium)', sample: 'REQ-2026-0418 · Ctrl + K' },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-ds-section text-ink">{title}</h2>
      <div className="rounded-xl border border-border-subtle bg-surface-card p-6 shadow-sm">{children}</div>
    </section>
  );
}

export default function UiKitPage() {
  const statuses = Object.keys(STATUS_PRESETS) as StatusKey[];

  return (
    <main className="min-h-screen bg-surface-page font-ds text-ink">
      <div className="mx-auto max-w-6xl space-y-10 px-6 py-10">
        <header className="rounded-2xl bg-brand-navy px-8 py-7 text-white">
          <h1 className="text-ds-display">Yüksek İhtisas Üniversitesi — Kurumsal Portal Tasarım Sistemi</h1>
          <p className="mt-1 text-ds-body text-white/85">
            Mevcut yapıyı bozmadan görsel hiyerarşi, kolay erişim ve WCAG 2.1 AA/AAA erişilebilirlik standartlarına göre tasarlanmıştır.
          </p>
        </header>

        <Section title="Kurumsal Renk Paleti & Semantik Tokenlar">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-8">
            {PALETTE.map((c) => (
              <div key={c.hex} className="rounded-lg border border-border-subtle p-2">
                <div className={`h-12 rounded-md border border-border-subtle ${c.cls}`} />
                <p className="mt-2 text-xs font-semibold">{c.name}</p>
                <p className="font-ds-mono text-[11px] text-ink-subtle">{c.hex}</p>
                <p className="text-[11px] font-semibold text-brand-navy">{c.note}</p>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Tipografi Skalası (Geist & Geist Mono)">
          <div className="divide-y divide-border-subtle">
            {TYPE_SCALE.map((t) => (
              <div key={t.token} className="grid gap-2 py-3 md:grid-cols-[320px_1fr] md:items-center">
                <span className="font-ds-mono text-xs text-ink-subtle">{t.spec}</span>
                <span className={t.token}>{t.sample}</span>
              </div>
            ))}
          </div>
        </Section>

        <Section title="Butonlar">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" leftIcon={<PlusIcon />}>Yeni Talep Oluştur</Button>
              <Button size="lg" variant="secondary">İkincil İşlem</Button>
              <Button size="lg" variant="outline" leftIcon={<FunnelIcon />}>Filtrele</Button>
              <Button size="lg" variant="danger" leftIcon={<XMarkIcon />}>Talebi İptal Et</Button>
              <Button size="lg" variant="danger-soft">Vazgeç</Button>
              <Button size="lg" variant="ghost">Detay</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-24 text-ds-label text-ink-subtle">md · 38px</span>
              <Button>İşlem</Button>
              <Button variant="secondary">İşlem</Button>
              <Button variant="outline">İşlem</Button>
              <Button variant="danger">İşlem</Button>
              <Button variant="danger-soft">İşlem</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-24 text-ds-label text-ink-subtle">sm · 32px</span>
              <Button size="sm">İşlem</Button>
              <Button size="sm" variant="secondary">İşlem</Button>
              <Button size="sm" variant="outline">İşlem</Button>
              <Button size="sm" variant="danger">İşlem</Button>
              <Button size="sm" variant="danger-soft">İşlem</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <span className="w-24 text-ds-label text-ink-subtle">Durumlar</span>
              <Button loading>Kaydediliyor</Button>
              <Button disabled>Pasif</Button>
              <Button className="ring-[3px] ring-focus ring-offset-2">Odak Durumu (Focus)</Button>
            </div>
          </div>
        </Section>

        <Section title="Durum Rozetleri (StatusBadge)">
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {statuses.map((s) => <StatusBadge key={s} status={s} />)}
            </div>
            <div className="flex flex-wrap gap-2">
              {statuses.map((s) => <StatusBadge key={s} status={s} size="sm" />)}
            </div>
          </div>
        </Section>

        <Section title="Form Alanları (TextField)">
          <div className="grid gap-6 md:grid-cols-3">
            <TextField
              label="Kullanıcı Adı veya E-posta"
              placeholder="ornek: ahmet.yilmaz"
              helperText="Kurum hesabınız (ad.soyad) veya e-posta adresiniz."
            />
            <TextField
              label="Kullanıcı Adı veya E-posta"
              placeholder="ornek: ahmet.yilmaz"
              helperText="Kurum hesabınız (ad.soyad) veya e-posta adresiniz."
              autoFocus
            />
            <TextField
              label="Kullanıcı Adı veya E-posta"
              placeholder="ornek: ahmet.yilmaz"
              error="Kurum hesabınız (ad.soyad) veya e-posta adresiniz."
            />
            <TextField label="Talep Ara" placeholder="REQ-2026-0418" leftIcon={<MagnifyingGlassIcon />} inputSize="sm" />
            <TextField label="Zorunlu Alan" placeholder="Açıklama giriniz" required />
            <TextField label="Pasif Alan" placeholder="Düzenlenemez" disabled />
          </div>
        </Section>
      </div>
    </main>
  );
}
