import fs from 'fs';
import { AndFilter, Client, EqualityFilter, InvalidCredentialsError } from 'ldapts';

/**
 * Active Directory (LDAP) doğrulaması.
 *
 * Ortam değişkenleri (.env):
 *   LDAP_URL                      örn. ldaps://dc01.yiu.local:636   (zorunlu)
 *   LDAP_DOMAIN                   örn. yiu.local                    (zorunlu; bind kullanıcısı = <kullanıcı>@<domain>)
 *   LDAP_BASE_DN                  örn. DC=yiu,DC=local              (yoksa LDAP_DOMAIN'den türetilir)
 *   LDAP_CA_FILE                  iç CA sertifikası (PEM) dosya yolu (LDAPS için, isteğe bağlı)
 *   LDAP_STARTTLS                 "true" ise ldap:// (389) bağlantısı StartTLS ile şifrelenir (önerilir)
 *   LDAP_TLS_REJECT_UNAUTHORIZED  "false" yapılırsa sertifika doğrulanmaz (önerilmez)
 *   LDAP_TIMEOUT_MS               bağlantı/işlem zaman aşımı (varsayılan 8000)
 *
 * Servis hesabı gerekmez: kullanıcı kendi şifresiyle bağlanır, sonra kendi kaydındaki mail okunur.
 */

export class LdapUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'LdapUnavailableError';
  }
}

export interface LdapProfile {
  username: string;
  mail: string | null;
  displayName: string | null;
}

// Yalnızca güvenli karakterler: LDAP/DN enjeksiyonunu baştan engeller
const USERNAME_RE = /^[A-Za-z0-9._-]{1,64}$/;

/**
 * "ad.soyad", "ad.soyad@yiu.local" biçimlerini "ad.soyad" haline getirir.
 * Geçersizse null döner.
 */
export function normalizeUsername(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let u = input.trim();
  const domain = (process.env.LDAP_DOMAIN || '').toLowerCase();

  const at = u.indexOf('@');
  if (at !== -1) {
    const suffix = u.slice(at + 1).toLowerCase();
    if (!domain || suffix !== domain) return null;
    u = u.slice(0, at);
  }
  return USERNAME_RE.test(u) ? u : null;
}

const firstString = (v: unknown): string | null => {
  const x = Array.isArray(v) ? v[0] : v;
  if (typeof x === 'string') return x.trim() || null;
  if (Buffer.isBuffer(x)) return x.toString('utf8').trim() || null;
  return null;
};

/**
 * Kullanıcı adı + şifreyi AD'de doğrular.
 *  - Şifre yanlış / hesap kilitli-pasif ise null döner.
 *  - Sunucuya ulaşılamaz / yapılandırma eksikse LdapUnavailableError fırlatır.
 */
export async function ldapAuthenticate(username: string, password: string): Promise<LdapProfile | null> {
  const url = process.env.LDAP_URL;
  const domain = process.env.LDAP_DOMAIN;
  if (!url || !domain) throw new LdapUnavailableError('LDAP yapılandırılmamış');

  // Boş şifre AD'de "anonim bind" sayılıp başarılı görünebilir; kesinlikle reddet
  if (!password) return null;

  const baseDn =
    process.env.LDAP_BASE_DN ||
    domain
      .split('.')
      .map((p) => `DC=${p}`)
      .join(',');

  const timeout = Number(process.env.LDAP_TIMEOUT_MS) || 8000;

  const tlsOptions: { rejectUnauthorized: boolean; ca?: Buffer } = {
    rejectUnauthorized: process.env.LDAP_TLS_REJECT_UNAUTHORIZED !== 'false',
  };
  if (process.env.LDAP_CA_FILE) {
    try {
      tlsOptions.ca = fs.readFileSync(process.env.LDAP_CA_FILE);
    } catch {
      throw new LdapUnavailableError('LDAP CA dosyası okunamadı');
    }
  }

  const client = new Client({
    url,
    timeout,
    connectTimeout: timeout,
    tlsOptions: url.toLowerCase().startsWith('ldaps') ? tlsOptions : undefined,
  });

  try {
    if (process.env.LDAP_STARTTLS === 'true' && !url.toLowerCase().startsWith('ldaps')) {
      // Şifre gönderilmeden önce bağlantıyı şifrele; başarısızsa bind'e GEÇME (şifre açık gitmesin)
      await client.startTLS(tlsOptions);
    }

    try {
      await client.bind(`${username}@${domain}`, password);
    } catch (err) {
      if (err instanceof InvalidCredentialsError) return null;
      throw err;
    }

    const { searchEntries } = await client.search(baseDn, {
      scope: 'sub',
      filter: new AndFilter({
        filters: [
          new EqualityFilter({ attribute: 'objectClass', value: 'user' }),
          new EqualityFilter({ attribute: 'sAMAccountName', value: username }),
        ],
      }),
      attributes: ['mail', 'displayName'],
      sizeLimit: 2,
    });

    const entry = searchEntries[0];
    return {
      username,
      mail: entry ? firstString(entry.mail) : null,
      displayName: entry ? firstString(entry.displayName) : null,
    };
  } catch (err) {
    if (err instanceof LdapUnavailableError) throw err;
    console.error('LDAP hatası:', err instanceof Error ? err.message : 'bilinmeyen');
    throw new LdapUnavailableError('LDAP sunucusuna ulaşılamadı');
  } finally {
    try {
      await client.unbind();
    } catch {
      /* bağlantı zaten kapalı */
    }
  }
}
