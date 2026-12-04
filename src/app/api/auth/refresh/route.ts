import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/src/lib/db';
import { rotateRefreshToken } from '@/src/lib/mobileAuth';
import { createRateLimiter, getClientIp } from '@/src/lib/rateLimit';

// Çok sayıda geçersiz token denemesini yavaşlat (IP başına 30 / 10 dk)
const limiter = createRateLimiter(30, 10 * 60 * 1000);

/**
 * Mobil: erişim token'ını yeniler. Gövde: { "refreshToken": "..." }.
 * Yanıttaki yeni refreshToken eskisinin yerine saklanmalıdır (her yenilemede değişir).
 */
export async function POST(request: NextRequest) {
  let refreshToken: unknown;
  try {
    ({ refreshToken } = await request.json());
  } catch {
    return NextResponse.json({ success: false, code: 'BAD_REQUEST', msg: 'Geçersiz istek.' }, { status: 400 });
  }
  if (typeof refreshToken !== 'string' || refreshToken.length < 20 || refreshToken.length > 200) {
    return NextResponse.json({ success: false, code: 'INVALID_REFRESH_TOKEN', msg: 'Geçersiz oturum bilgisi.' }, { status: 401 });
  }

  const ipKey = `refresh-ip:${getClientIp(request)}`;
  const wait = limiter.blockedFor(ipKey);
  if (wait > 0) {
    return NextResponse.json(
      { success: false, code: 'TOO_MANY_ATTEMPTS', msg: 'Çok fazla deneme yapıldı.' },
      { status: 429, headers: { 'Retry-After': String(wait) } }
    );
  }

  try {
    await connectToDatabase();
    const result = await rotateRefreshToken(refreshToken, request.headers.get('user-agent') || undefined);

    if (!result.ok) {
      limiter.hit(ipKey);
      return NextResponse.json({ success: false, code: result.code, msg: result.msg }, { status: result.status });
    }

    const { ok: _ok, ...pair } = result;
    void _ok;
    return NextResponse.json({ success: true, ...pair });
  } catch (err) {
    console.error('refresh hatası:', err instanceof Error ? err.message : 'bilinmeyen');
    return NextResponse.json({ success: false, code: 'SERVER_ERROR', msg: 'Sunucu hatası.' }, { status: 500 });
  }
}
