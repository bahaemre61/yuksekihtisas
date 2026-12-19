'use client';

import { useState } from 'react';
import axios from 'axios';
import { ArrowLeftIcon } from '@heroicons/react/20/solid';
import { Button, TextField } from '@/src/components/ui';

/**
 * Şifre sıfırlama bağlantısı isteme formu.
 * Login sayfasında URL değişmeden gösterilir (onBack ile girişe dönülür);
 * eski /forgot-password bağlantıları için de aynı bileşen kullanılır.
 */
export default function ForgotPasswordForm({
  onBack,
  initialEmail = '',
}: {
  onBack?: () => void;
  initialEmail?: string;
}) {
  const [email, setEmail] = useState(initialEmail.includes('@') ? initialEmail : '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    setError('');
    try {
      const res = await axios.post('/api/auth/forget-password', { email: email.trim() });
      setMessage(res.data.msg || 'Sıfırlama bağlantısı e-posta adresinize gönderildi.');
    } catch (err) {
      setError((axios.isAxiosError(err) && err.response?.data?.msg) || 'Bir hata oluştu.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-ds-display text-base-content">Şifremi Unuttum</h1>
        <p className="mt-2 text-sm text-base-content/70">
          Kurumsal e-posta adresinizi girin, size şifre sıfırlama bağlantısı gönderelim.
        </p>
      </div>

      {message && (
        <div role="status" className="rounded-lg border border-status-success-border bg-status-success-bg p-4 text-sm font-medium text-status-success-fg">
          {message}
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-status-danger-border bg-status-danger-bg p-4 text-sm font-medium text-status-danger-fg">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        <TextField
          label="E-posta Adresi"
          type="email"
          autoComplete="email"
          autoFocus
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="ad.soyad@kurum.edu.tr"
        />
        <Button type="submit" size="lg" fullWidth loading={loading}>
          {loading ? 'Gönderiliyor...' : 'Sıfırlama Bağlantısı Gönder'}
        </Button>
      </form>

      {onBack && (
        <div className="flex justify-center">
          <Button variant="ghost" size="sm" leftIcon={<ArrowLeftIcon />} onClick={onBack}>
            Giriş ekranına dön
          </Button>
        </div>
      )}
    </div>
  );
}
