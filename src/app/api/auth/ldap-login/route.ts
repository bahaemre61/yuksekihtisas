import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/src/lib/db';
import User from '@/src/lib/models/User';
import { ldapAuthenticate, LdapUnavailableError, normalizeUsername } from '@/src/lib/ldap';
import { createRateLimiter, getClientIp } from '@/src/lib/rateLimit';
import { issueTokenPair, signAccessToken, ACCESS_TTL_SECONDS } from '@/src/lib/mobileAuth';
import { serialize } from 'cookie';

// Başarısız denemeler: IP başına 30, IP+kullanıcı adı başına 8 (10 dakikada)
const ipLimiter = createRateLimiter(30, 10 * 60 * 1000);
const userLimiter = createRateLimiter(8, 10 * 60 * 1000);

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const fail = (status: number, code: string, msg: string, headers?: Record<string, string>) =>
  NextResponse.json({ success: false, code, msg }, { status, headers });

/**
 * Mobil uygulama için kurum (Active Directory) hesabıyla giriş.
 * LDAP doğrulaması başarılıysa AD'deki mail ile portaldaki kullanıcı eşleştirilir; rol portal
 * veritabanından gelir. Portalda kaydı olmayan kullanıcıya token VERİLMEZ.
 */
export async function POST(request: NextRequest) {
  let body: { username?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail(400, 'BAD_REQUEST', 'Geçersiz istek.');
  }

  const username = normalizeUsername(body.username);
  const password = typeof body.password === 'string' ? body.password : '';
  if (!username || !password || password.length > 256) {
    return fail(400, 'BAD_REQUEST', 'Kullanıcı adı ve şifre gerekli.');
  }

  const ip = getClientIp(request);
  const ipKey = `ldap-ip:${ip}`;
  const userKey = `ldap-user:${ip}:${username.toLowerCase()}`;
  const wait = Math.max(ipLimiter.blockedFor(ipKey), userLimiter.blockedFor(userKey));
  if (wait > 0) {
    return fail(429, 'TOO_MANY_ATTEMPTS', 'Çok fazla deneme yapıldı. Lütfen biraz bekleyip tekrar deneyin.', {
      'Retry-After': String(wait),
    });
  }

  let profile;
  try {
    profile = await ldapAuthenticate(username, password);
  } catch (err) {
    if (err instanceof LdapUnavailableError) {
      return fail(503, 'LDAP_UNAVAILABLE', 'Kurum kimlik doğrulama servisine şu an ulaşılamıyor. Lütfen daha sonra tekrar deneyin.');
    }
    console.error('ldap-login hatası:', err instanceof Error ? err.message : 'bilinmeyen');
    return fail(500, 'SERVER_ERROR', 'Sunucu hatası.');
  }

  if (!profile) {
    ipLimiter.hit(ipKey);
    userLimiter.hit(userKey);
    return fail(401, 'INVALID_CREDENTIALS', 'Kullanıcı adı veya şifre hatalı.');
  }

  const notProvisioned = () =>
    fail(
      403,
      'ACCOUNT_NOT_PROVISIONED',
      'Hesabınız portalda tanımlı değil veya eksik bilgi var. Lütfen Bilgi İşlem ile iletişime geçiniz.'
    );

  try {
    await connectToDatabase();

    if (!profile.mail) {
      console.warn(`ldap-login: AD kaydında mail yok (kullanıcı: ${username})`);
      return notProvisioned();
    }

    // E-posta küçük/büyük harf duyarsız eşleşir
    const user = await User.findOne({ email: new RegExp(`^${escapeRegExp(profile.mail)}$`, 'i') });
    if (!user) {
      console.warn(`ldap-login: portalda eşleşen kullanıcı yok (kullanıcı: ${username})`);
      return notProvisioned();
    }

    if (user.isActive === false) {
      return fail(403, 'ACCOUNT_DISABLED', 'Hesabınız devre dışı. Lütfen Bilgi İşlem ile iletişime geçiniz.');
    }

    userLimiter.reset(userKey);

    // Web (X-Client-Type: web): portal şifresi hiç sorulmaz; AD doğrulaması + mail eşleşmesi yeterlidir.
    // Oturum, e-posta/şifre girişiyle aynı httpOnly "token" cookie'sidir.
    if (request.headers.get('x-client-type') === 'web') {
      const res = NextResponse.json({ success: true, msg: 'Giriş başarılı' });
      res.headers.set(
        'Set-Cookie',
        serialize('token', signAccessToken({ id: user.id, name: user.name, role: user.role }), {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          maxAge: ACCESS_TTL_SECONDS,
          path: '/',
        })
      );
      return res;
    }

    const pair = await issueTokenPair(
      { id: user.id, name: user.name, email: user.email, role: user.role },
      { authMethod: 'ldap', userAgent: request.headers.get('user-agent') || undefined }
    );

    return NextResponse.json({ success: true, msg: 'Giriş başarılı', ...pair });
  } catch (err) {
    console.error('ldap-login hatası:', err instanceof Error ? err.message : 'bilinmeyen');
    return fail(500, 'SERVER_ERROR', 'Sunucu hatası.');
  }
}
