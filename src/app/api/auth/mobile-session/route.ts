import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/src/lib/db';
import User from '@/src/lib/models/User';
import { createRateLimiter, getClientIp } from '@/src/lib/rateLimit';
import { issueTokenPair } from '@/src/lib/mobileAuth';

// Başarısız denemeler: IP başına 30 (10 dakikada)
const limiter = createRateLimiter(30, 10 * 60 * 1000);

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const fail = (status: number, code: string, msg: string, headers?: Record<string, string>) =>
  NextResponse.json({ success: false, code, msg }, { status, headers });

/**
 * Oturum köprüsü (YİÜ Mobil → Portal): YİÜ Mobil'e girmiş kullanıcı Portal şifresi girmeden Portal oturumu alır.
 * Gövde: { "yiuAccessToken": "..." }. Token YİÜ Mobil backend'inde (`GET /api/Auth/Me`) doğrulanır; dönen e-posta ile
 * portaldaki kullanıcı eşleştirilir, rol portal veritabanından gelir. Portalda kaydı olmayan kullanıcıya token VERİLMEZ.
 * Backend adresi yalnız sunucu ayarından (YIU_MOBIL_API_URL) okunur; istekten adres alınmaz.
 */
export async function POST(request: NextRequest) {
  const base = (process.env.YIU_MOBIL_API_URL || '').trim().replace(/\/+$/, '');
  if (!base) return fail(404, 'NOT_CONFIGURED', 'Oturum köprüsü yapılandırılmamış.');

  let yiuAccessToken: unknown;
  try {
    ({ yiuAccessToken } = await request.json());
  } catch {
    return fail(400, 'BAD_REQUEST', 'Geçersiz istek.');
  }
  if (typeof yiuAccessToken !== 'string' || yiuAccessToken.length < 20 || yiuAccessToken.length > 4096) {
    return fail(401, 'INVALID_TOKEN', 'Geçersiz oturum bilgisi.');
  }

  const ipKey = `bridge-ip:${getClientIp(request)}`;
  const wait = limiter.blockedFor(ipKey);
  if (wait > 0) {
    return fail(429, 'TOO_MANY_ATTEMPTS', 'Çok fazla deneme yapıldı.', { 'Retry-After': String(wait) });
  }

  let email: string | null = null;
  try {
    const res = await fetch(`${base}/api/Auth/Me`, {
      headers: { Authorization: `Bearer ${yiuAccessToken}`, 'X-Requested-With': 'mobile', Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
    if (res.status === 401 || res.status === 403) {
      limiter.hit(ipKey);
      return fail(401, 'INVALID_TOKEN', 'YİÜ Mobil oturumu geçersiz veya süresi dolmuş.');
    }
    if (!res.ok) return fail(503, 'MOBILE_UNAVAILABLE', 'YİÜ Mobil servisine şu an ulaşılamıyor.');
    const body = await res.json();
    const raw = body?.data?.email;
    email = typeof raw === 'string' && raw.trim() ? raw.trim() : null;
  } catch {
    return fail(503, 'MOBILE_UNAVAILABLE', 'YİÜ Mobil servisine şu an ulaşılamıyor.');
  }

  const notProvisioned = () =>
    fail(
      403,
      'ACCOUNT_NOT_PROVISIONED',
      'Hesabınız portalda tanımlı değil veya eksik bilgi var. Lütfen Bilgi İşlem ile iletişime geçiniz.'
    );

  try {
    if (!email) return notProvisioned();
    await connectToDatabase();

    const user = await User.findOne({ email: new RegExp(`^${escapeRegExp(email)}$`, 'i') });
    if (!user) return notProvisioned();
    if (user.isActive === false) {
      return fail(403, 'ACCOUNT_DISABLED', 'Hesabınız devre dışı. Lütfen Bilgi İşlem ile iletişime geçiniz.');
    }

    const pair = await issueTokenPair(
      { id: user.id, name: user.name, email: user.email, role: user.role },
      { authMethod: 'ldap', userAgent: request.headers.get('user-agent') || undefined }
    );
    return NextResponse.json({ success: true, msg: 'Giriş başarılı', ...pair });
  } catch (err) {
    console.error('mobile-session hatası:', err instanceof Error ? err.message : 'bilinmeyen');
    return fail(500, 'SERVER_ERROR', 'Sunucu hatası.');
  }
}
