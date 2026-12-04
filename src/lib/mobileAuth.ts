import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import RefreshToken from '@/src/lib/models/RefreshToken';
import User from '@/src/lib/models/User';

// Erişim token'ı (JWT): tüm API'lerde "Authorization: Bearer" ile kullanılır.
export const ACCESS_TTL_SECONDS = 6 * 60 * 60;
// Yenileme token'ı: her yenilemede süre yeniden başlar (kayan pencere). Uygulama bu süre içinde
// en az bir kez açılırsa kullanıcı hiç şifre girmeden oturumda kalır.
const REFRESH_TTL_DAYS = Number(process.env.REFRESH_TOKEN_DAYS) || 30;
export const REFRESH_TTL_SECONDS = REFRESH_TTL_DAYS * 24 * 60 * 60;
// Yenileme isteği ağ kesintisinde tekrarlanabilir; bu süre içindeki tekrar "çalınma" sayılmaz.
const REUSE_GRACE_MS = 30_000;

interface TokenUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface TokenPair {
  token: string;
  refreshToken: string;
  expiresIn: number;
  refreshExpiresIn: number;
  user: { _id: string; name: string; email: string; role: string };
}

const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex');

export function signAccessToken(user: { id: string; name: string; role: string }): string {
  return jwt.sign({ id: user.id, name: user.name, role: user.role }, process.env.JWT_SECRET!, {
    expiresIn: ACCESS_TTL_SECONDS,
  });
}

/** Yeni erişim + yenileme token çifti üretir ve yenileme token'ının özetini kaydeder. */
export async function issueTokenPair(
  user: TokenUser,
  opts: { familyId?: string; authMethod: 'password' | 'ldap'; userAgent?: string }
): Promise<TokenPair> {
  const refreshToken = crypto.randomBytes(32).toString('base64url');

  await RefreshToken.create({
    user: user.id,
    familyId: opts.familyId || crypto.randomUUID(),
    tokenHash: sha256(refreshToken),
    expiresAt: new Date(Date.now() + REFRESH_TTL_SECONDS * 1000),
    authMethod: opts.authMethod,
    userAgent: opts.userAgent?.slice(0, 200),
  });

  return {
    token: signAccessToken(user),
    refreshToken,
    expiresIn: ACCESS_TTL_SECONDS,
    refreshExpiresIn: REFRESH_TTL_SECONDS,
    user: { _id: user.id, name: user.name, email: user.email, role: user.role },
  };
}

export type RefreshFailure = {
  ok: false;
  status: number;
  code: 'INVALID_REFRESH_TOKEN' | 'REFRESH_TOKEN_REUSED' | 'ACCOUNT_DISABLED';
  msg: string;
};

/**
 * Yenileme token'ını döndürür: eskisini kullanılmış işaretler, yenisini üretir.
 * Kullanıcı pasifse ya da token kullanılmış bir token tekrar gelirse tüm zincir iptal edilir.
 */
export async function rotateRefreshToken(
  rawToken: string,
  userAgent?: string
): Promise<({ ok: true } & TokenPair) | RefreshFailure> {
  const invalid: RefreshFailure = {
    ok: false,
    status: 401,
    code: 'INVALID_REFRESH_TOKEN',
    msg: 'Oturum süresi doldu. Lütfen yeniden giriş yapın.',
  };

  const doc = await RefreshToken.findOne({ tokenHash: sha256(rawToken) });
  if (!doc || doc.revokedAt || doc.expiresAt.getTime() <= Date.now()) return invalid;

  const now = new Date();

  if (doc.usedAt) {
    // Daha önce kullanılmış token: kısa süre içinde ise ağ tekrarı say, değilse çalıntı varsay
    if (now.getTime() - doc.usedAt.getTime() > REUSE_GRACE_MS) {
      await RefreshToken.updateMany({ familyId: doc.familyId, revokedAt: null }, { revokedAt: now });
      return { ...invalid, code: 'REFRESH_TOKEN_REUSED' };
    }
  } else {
    // Eşzamanlı iki yenilemeden yalnızca biri token'ı "kullanılmış" yapar; diğeri tolerans süresine düşer
    await RefreshToken.findOneAndUpdate({ _id: doc._id, usedAt: null }, { usedAt: now });
  }

  const user = await User.findById(doc.user);
  if (!user || user.isActive === false) {
    await RefreshToken.updateMany({ familyId: doc.familyId, revokedAt: null }, { revokedAt: now });
    return {
      ok: false,
      status: 403,
      code: 'ACCOUNT_DISABLED',
      msg: 'Hesabınız devre dışı. Lütfen Bilgi İşlem ile iletişime geçiniz.',
    };
  }

  const pair = await issueTokenPair(
    { id: user.id, name: user.name, email: user.email, role: user.role },
    { familyId: doc.familyId, authMethod: doc.authMethod, userAgent }
  );
  return { ok: true, ...pair };
}

/** Çıkış: token'ın bağlı olduğu cihaz oturumunu (zinciri) iptal eder. */
export async function revokeRefreshFamily(rawToken: string): Promise<void> {
  const doc = await RefreshToken.findOne({ tokenHash: sha256(rawToken) }).select('familyId');
  if (!doc) return;
  await RefreshToken.updateMany({ familyId: doc.familyId, revokedAt: null }, { revokedAt: new Date() });
}
