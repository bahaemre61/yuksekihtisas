'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import uniLogo from '../login/yuksekihtisasuni-logo.png';
import ForgotPasswordForm from '@/src/components/auth/ForgotPasswordForm';
import LoginHero from '@/src/components/auth/LoginHero';

// Eski /forgot-password bağlantıları için; login sayfası artık aynı formu URL değiştirmeden gösteriyor.
export default function ForgotPasswordPage() {
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center gap-16 bg-base-200 px-4 py-12">
      <div className="w-full max-w-[400px] rounded-2xl border border-base-300 bg-base-100 p-8 shadow-xl shadow-primary/5 sm:p-10">
        <div className="mb-7 flex items-center gap-3">
          <Image src={uniLogo} alt="" width={40} height={40} className="size-10" priority />
          <span className="text-[17px] font-semibold text-base-content">Yüksek İhtisas Üniversitesi</span>
        </div>
        <ForgotPasswordForm onBack={() => router.push('/login')} />
      </div>
      <div className="hidden w-[520px] shrink-0 rounded-[28px] bg-[#eef2f9] p-10 lg:block">
        <LoginHero />
      </div>
    </div>
  );
}
