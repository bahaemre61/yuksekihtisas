'use client';

import { useState, Suspense } from 'react'; // Suspense eklendi
import Image from 'next/image';
import Link from 'next/link';
import axios from 'axios';
import { useRouter, useSearchParams } from 'next/navigation';
import uniLogo from '../login/yuksekihtisasuni-logo.png';

// 1. ADIM: useSearchParams kullanan formu ayrı bir bileşene alıyoruz
function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const router = useRouter();
  const searchParams = useSearchParams();

  // URL'deki callbackUrl'i yakalıyoruz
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

      // Başarılı girişte callbackUrl varsa oraya, yoksa dashboard'a
      if (callbackUrl) {
        window.location.href = callbackUrl;
      } else {
        window.location.href = '/dashboard';
      }
    } catch (err: any) {
      if (axios.isAxiosError(err) && err.response) {
        setError(err.response.data.msg || 'Giriş Hatası');
      } else {
        setError('Bir hata oluştu.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md space-y-8">
      <div>
        <Image
          src={uniLogo}
          alt="Logo"
          width={220}
          height={220}
          className="mx-auto"
        />
      </div>

      {callbackUrl && (
        <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4 rounded">
          <p className="text-sm text-blue-700 font-bold uppercase italic">
            Devam etmek için lütfen giriş yapın.
          </p>
        </div>
      )}

      <h2 className="mt-6 text-center text-3xl font-bold text-gray-800">
        Giriş Yap
      </h2>

      {error && (
        <div className="rounded-md bg-red-100 p-4 border border-red-300">
          <p className="text-sm font-medium text-red-700">{error}</p>
        </div>
      )}

      <form className="mt-8 space-y-6" onSubmit={signIn}>
        <div className="rounded-md shadow-sm">
          <input
            id="email-address"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="relative block w-full appearance-none rounded-lg border border-gray-300 px-4 py-4 text-base text-gray-900 placeholder-gray-500 focus:z-10 focus:border-blue-500 focus:outline-none focus:ring-blue-500"
            placeholder="Kullanıcı adı (ad.soyad) veya e-posta"
          />
        </div>

        <div className="mt-4 rounded-md shadow-sm">
          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="relative block w-full appearance-none rounded-lg border border-gray-300 px-4 py-4 text-base text-gray-900 placeholder-gray-500 focus:z-10 focus:border-blue-500 focus:outline-none focus:ring-blue-500"
            placeholder="Şifre"
          />
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={loading}
            className="group relative flex w-full justify-center rounded-lg border border-transparent bg-blue-600 px-4 py-4 text-lg font-bold text-white shadow-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:bg-gray-400"
          >
            {loading ? (
              <svg className="h-5 w-5 animate-spin text-white" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
            ) : (
              'Giriş Yap'
            )}
          </button>
        </div>

        <div className="flex justify-end items-center mt-4 text-sm">
          <Link href="/forgot-password" className="font-medium text-blue-600 hover:text-blue-500">
            Şifremi unuttum?
          </Link>
        </div>
      </form>
    </div>
  );
}

// 2. ADIM: Ana sayfa bileşeni Suspense ile sarmalanmış formu döner
export default function LoginPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 px-4 py-12">
      <Suspense fallback={<div className="font-bold text-gray-500 animate-pulse uppercase italic">Yükleniyor...</div>}>
        <LoginForm />
      </Suspense>
    </div>
  );
}