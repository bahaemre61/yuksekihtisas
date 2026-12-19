'use client';

import { useState, use} from 'react';
import axios from 'axios';
import { useRouter } from 'next/navigation';
import uniLogo from '../yuksekihtisasuni-logo.png'
import Image from 'next/image';


export default function ResetPasswordPage({params}: {params: Promise<{token: string}>}) {
    const {token} = use(params);

    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    
    const router = useRouter();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if(newPassword !== confirmPassword){
            setError('Şifreler eşleşmiyor.');
            return;
        }
        setLoading(true);
        setError('');
        try{
            const res = await axios.post('/api/auth/reset-password', {
                token,
                newPassword
            });
            setMessage(res.data.msg);
            setTimeout(() => router.push('/login'), 3000);
        }catch (err:any){
            setError(err.response?.data?.msg || 'İşlem Başarısız.');
        }finally
        {
            setLoading(false);
        }
    };

    return (
    <div className="flex min-h-screen items-center justify-center bg-base-200 px-4">
      <div className="w-full max-w-md bg-base-100 border border-base-300 p-8 rounded-xl shadow-md">
        <div>
          <Image
            src={uniLogo} 
            alt="Logo"
            width={180} 
            height={180} 
            className="mx-auto" 
          />
        </div>
        <h2 className="text-2xl font-bold text-center mb-6 text-base-content">Yeni Şifre Belirle</h2>

        {message && <div className="bg-status-success-bg text-status-success-fg border border-status-success-border p-3 rounded mb-4">{message}</div>}
        {error && <div className="bg-status-danger-bg text-status-danger-fg border border-status-danger-border p-3 rounded mb-4">{error}</div>}

        {!message && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-base-content/80">Yeni Şifre</label>
              <input 
                type="password" required 
                value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full p-2 bg-base-100 text-base-content border border-base-300 rounded-lg focus:outline-none focus:border-focus focus:ring-[3px] focus:ring-focus/25"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-base-content/80">Şifre Tekrar</label>
              <input 
                type="password" required 
                value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full p-2 bg-base-100 text-base-content border border-base-300 rounded-lg focus:outline-none focus:border-focus focus:ring-[3px] focus:ring-focus/25"
              />
            </div>
            <button 
              type="submit" disabled={loading}
              className="w-full bg-primary text-primary-content font-semibold py-2.5 rounded-lg hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {loading ? 'Güncelleniyor...' : 'Şifreyi Güncelle'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
