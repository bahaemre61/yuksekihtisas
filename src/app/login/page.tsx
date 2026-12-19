'use client';

import { useState, Suspense } from 'react';
import Image from 'next/image';
import axios from 'axios';
import { useSearchParams } from 'next/navigation';
import { UserIcon, LockClosedIcon, EyeIcon, EyeSlashIcon, ArrowRightIcon } from '@heroicons/react/20/solid';
import ForgotPasswordForm from '@/src/components/auth/ForgotPasswordForm';
import LoginHero, { HeroAnimation } from '@/src/components/auth/LoginHero';
import { Button, TextField } from '@/src/components/ui';
import uniLogo from '../login/yuksekihtisasuni-logo.png';

function Brand({ className = '' }: { className?: string }) {
  return (
    <div className={`flex flex-col items-center text-center ${className}`}>
      <Image src={uniLogo} alt="Yüksek İhtisas Üniversitesi logosu" width={128} height={128} className="size-32" priority unoptimized />
      <h5 className="mt-3 text-lg font-semibold text-base-content">Yüksek İhtisas Üniversitesi</h5>
    </div>
  );
}

/** "ahmet.yilmaz" / "AHMET YILMAZ" → "Ahmet" */
function firstName(raw: string) {
  const w = raw.split(/[\s.@_]+/).filter(Boolean)[0] ?? '';
  return w ? w.charAt(0).toLocaleUpperCase('tr-TR') + w.slice(1).toLocaleLowerCase('tr-TR') : '';
}

function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Şifremi unuttum formu aynı sayfada (URL değişmeden) gösterilir
  const [view, setView] = useState<'login' | 'forgot'>('login');
  // Başarılı girişte gösterilen karşılama ekranı (null = gösterme)
  const [welcomeName, setWelcomeName] = useState<string | null>(null);

  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get('callbackUrl');

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const id = email.trim();
      const ldapLogin = () =>
        axios.post('/api/auth/ldap-login', { username: id, password }, { headers: { 'X-Client-Type': 'web' } });

      if (!id.includes('@')) {
        // "ad.soyad" → kurum hesabı: AD'de doğrulanır, AD'deki mail ile portal kullanıcısı eşleşir
        await ldapLogin();
      } else {
        // "@" içeriyorsa önce e-posta + portal şifresi; olmazsa "ad.soyad@yiu.local" gibi kurum (AD) hesabı olarak dene
        try {
          await axios.post('/api/auth/login', { email: id, password });
        } catch (emailErr) {
          if (!axios.isAxiosError(emailErr) || emailErr.response?.status !== 400) throw emailErr;
          try {
            await ldapLogin();
          } catch (ldapErr) {
            // LDAP uygun değilse (alan adı tanımsız vb. → 400) e-posta hatasını göster
            if (axios.isAxiosError(ldapErr) && ldapErr.response && ldapErr.response.status !== 400) throw ldapErr;
            throw emailErr;
          }
        }
      }

      // Karşılama ekranı: adı /api/me'den al (olmazsa kullanıcı adından türet), kısa animasyondan sonra yönlendir
      let name = firstName(id);
      try {
        const me = await axios.get('/api/me');
        if (me.data?.name) name = firstName(me.data.name);
      } catch { /* isim alınamazsa kullanıcı adı yeterli */ }
      setWelcomeName(name);
      const target = callbackUrl || '/dashboard';
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      setTimeout(() => { window.location.href = target; }, reduce ? 300 : 1600);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response) {
        setError(err.response.data?.msg || 'Giriş Hatası');
      } else {
        setError('Bir hata oluştu.');
      }
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-base-200 p-4 sm:p-8">
      {/* Animasyon + form tek kart içinde */}
      <div className="grid w-full max-w-[1080px] overflow-hidden rounded-4xl border border-base-300 bg-base-100 shadow-2xl shadow-primary/10 lg:min-h-[640px] lg:grid-cols-[1.05fr_1fr]">
      {/* Sol: illüstrasyon paneli */}
      <aside className="relative m-3 hidden flex-col overflow-hidden rounded-3xl bg-[#eef2f9] px-8 py-8 lg:flex">
        <div className="flex flex-1 items-center justify-center py-6">
          <LoginHero />
        </div>
        <div className="text-center">
          <span className="inline-block rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold text-slate-600">
            Yüksek İhtisas Üniversitesi Hizmet Portalı
          </span>
          <h2 className="mt-3 text-[30px] font-bold leading-[1.2] text-slate-900">
            Tüm talepleriniz,<br />tek portalda.
          </h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-slate-600">
            Araç, teknik destek, malzeme ve toplantı süreçlerinizi tek yerden takip edin.
          </p>
        </div>
      </aside>

      {/* Sağ: form */}
      <main className="flex items-center justify-center px-6 py-10 sm:px-10">
        <div className="w-full max-w-[380px]">
          <Brand className="mb-4" />

          {view === 'forgot' ? (
            <ForgotPasswordForm initialEmail={email} onBack={() => setView('login')} />
          ) : (
            <div className="yiu-fade-up">
              <h1 className="sr-only">Giriş Yap</h1>
              <p className="text-center text-ds-body text-base-content/65">Kurum hesabınızla oturum açın.</p>

              {callbackUrl && (
                <div role="status" className="mt-5 rounded-lg border border-status-info-border bg-status-info-bg px-4 py-3 text-sm font-semibold text-status-info-fg">
                  Devam etmek için lütfen giriş yapın.
                </div>
              )}
              {error && (
                <div role="alert" className="mt-5 rounded-lg border border-status-danger-border bg-status-danger-bg px-4 py-3 text-sm font-medium text-status-danger-fg">
                  {error}
                </div>
              )}

              <form className="mt-7 space-y-4" onSubmit={signIn}>
                <TextField
                  id="email-address"
                  label="Kullanıcı Adı veya E-posta"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  leftIcon={<UserIcon />}
                  placeholder="ad.soyad"
                  className="h-12 bg-base-200/60"
                />
                <TextField
                  id="password"
                  label="Şifre"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  leftIcon={<LockClosedIcon />}
                  placeholder="Şifreniz"
                  className="h-12 bg-base-200/60"
                  rightSlot={
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'}
                      aria-pressed={showPassword}
                      className="grid size-9 place-items-center rounded-md text-base-content/55 hover:bg-base-200 hover:text-base-content"
                    >
                      {showPassword ? <EyeSlashIcon className="size-[18px]" /> : <EyeIcon className="size-[18px]" />}
                    </button>
                  }
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => { setError(''); setView('forgot'); }}
                    className="rounded text-[13px] font-semibold text-primary hover:underline"
                  >
                    Şifremi unuttum?
                  </button>
                </div>

                <Button type="submit" size="lg" fullWidth loading={loading} rightIcon={<ArrowRightIcon />} className="h-12 rounded-xl text-[15px]">
                  {loading ? 'Giriş yapılıyor...' : 'Giriş Yap'}
                </Button>
              </form>

              <p className="mt-8 text-center text-[13px] text-base-content/60">
                Hesabınız yok mu? Kurum hesabınız için <span className="font-semibold text-base-content/80">Bilgi İşlem</span> birimine başvurun.
              </p>
            </div>
          )}
        </div>
      </main>
      </div>

      {/* Başarılı giriş: sol panel tüm ekranı kaplar ve karşılama gösterilir */}
      {welcomeName !== null && (
        <div className="yiu-expand fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#eef2f9] px-6" role="status" aria-live="polite">
          <HeroAnimation className="size-[min(480px,85vw)] -my-10" />
          <p className="yiu-fade-up mt-8 text-sm font-semibold text-slate-500" style={{ animationDelay: '.35s' }}>
            Sizi yeniden görmek güzel!
          </p>
          {/* <h2 className="yiu-fade-up mt-2 text-center text-[34px] font-bold text-slate-900" style={{ animationDelay: '.45s' }}>
            Hoş geldiniz{welcomeName ? <>, <span className="text-[#1d3b7a]">{welcomeName}</span></> : ''}
          </h2> */}
          <p className="yiu-fade-up mt-2 text-sm text-slate-500" style={{ animationDelay: '.55s' }}>Portala yönlendiriliyorsunuz…</p>
        </div>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="grid min-h-screen place-items-center font-semibold text-base-content/60">Yükleniyor...</div>}>
      <LoginForm />
    </Suspense>
  );
}
