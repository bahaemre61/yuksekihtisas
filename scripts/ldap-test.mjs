#!/usr/bin/env node
/**
 * Active Directory (LDAP) bağlantı testi — portala dokunmadan çalışır.
 *
 * Kullanım (proje kökünde):
 *   npm run ldap:test                  (kullanıcı adını ve şifreyi sorar; şifre ekrana yazılmaz)
 *   npm run ldap:test -- ad.soyad      (kullanıcı adını parametre olarak ver)
 *
 * .env içindeki değişkenleri okur:
 *   LDAP_URL, LDAP_DOMAIN, LDAP_BASE_DN (ops.), LDAP_CA_FILE (ops.), LDAP_STARTTLS (ops.),
 *   LDAP_TLS_REJECT_UNAUTHORIZED (ops.), LDAP_TIMEOUT_MS (ops.), MONGO_URI (ops.; portal eşleşmesi için)
 *
 * Şifre hiçbir yere yazılmaz/loglanmaz. Veritabanında yalnızca OKUMA yapılır.
 */
import fs from 'node:fs';
import path from 'node:path';
import { AndFilter, Client, EqualityFilter, InvalidCredentialsError } from 'ldapts';

// ── .env yükle (Next.js dışında çalıştığımız için basit ayrıştırıcı) ──
function loadEnv(file) {
  try {
    const txt = fs.readFileSync(file, 'utf8');
    for (const line of txt.split(/\r?\n/)) {
      const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (!m || line.trim().startsWith('#')) continue;
      let v = m[2];
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      if (process.env[m[1]] === undefined) process.env[m[1]] = v;
    }
  } catch {
    /* .env yoksa ortam değişkenleri kullanılır */
  }
}
loadEnv(path.join(process.cwd(), '.env'));
loadEnv(path.join(process.cwd(), '.env.local'));

const ok = (s) => console.log(`  ✔ ${s}`);
const bad = (s) => console.log(`  ✘ ${s}`);
const info = (s) => console.log(`    ${s}`);

// ── Girdi alma (şifre gizli) ──
function ask(question) {
  return new Promise((resolve) => {
    process.stdout.write(question);
    process.stdin.setEncoding('utf8');
    process.stdin.resume();
    process.stdin.once('data', (d) => {
      process.stdin.pause();
      resolve(String(d).replace(/\r?\n$/, ''));
    });
  });
}

function askHidden(question) {
  return new Promise((resolve) => {
    if (!process.stdin.isTTY) {
      ask(question).then(resolve);
      return;
    }
    process.stdout.write(question);
    let buf = '';
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.setEncoding('utf8');
    const onData = (ch) => {
      for (const c of ch) {
        if (c === '\u0003') {
          process.stdout.write('\n');
          process.exit(130);
        } else if (c === '\r' || c === '\n') {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off('data', onData);
          process.stdout.write('\n');
          resolve(buf);
          return;
        } else if (c === '\u007f' || c === '\b') {
          buf = buf.slice(0, -1);
        } else {
          buf += c;
        }
      }
    };
    process.stdin.on('data', onData);
  });
}

// AD bind hatası alt kodları (hata metnindeki "data 52e" gibi)
const AD_SUBCODES = {
  '525': 'Kullanıcı bulunamadı',
  '52e': 'Şifre hatalı',
  '530': 'Bu saatte giriş izni yok',
  '531': 'Bu iş istasyonunda giriş izni yok',
  '532': 'Şifrenin süresi dolmuş',
  '533': 'Hesap devre dışı',
  '568': 'Çok fazla oturum',
  '701': 'Hesabın süresi dolmuş',
  '773': 'Kullanıcı şifreyi değiştirmeli',
  '775': 'Hesap kilitli',
};

const firstString = (v) => {
  const x = Array.isArray(v) ? v[0] : v;
  if (typeof x === 'string') return x.trim() || null;
  if (Buffer.isBuffer(x)) return x.toString('utf8').trim() || null;
  return null;
};

async function main() {
  console.log('\nActive Directory (LDAP) bağlantı testi\n');

  const url = process.env.LDAP_URL;
  const domain = process.env.LDAP_DOMAIN;
  if (!url || !domain) {
    bad('LDAP_URL ve LDAP_DOMAIN .env içinde tanımlı olmalı.');
    info('Örnek: LDAP_URL=ldaps://dc01.yiu.local:636   LDAP_DOMAIN=yiu.local');
    process.exit(1);
  }
  const baseDn = process.env.LDAP_BASE_DN || domain.split('.').map((p) => `DC=${p}`).join(',');
  const timeout = Number(process.env.LDAP_TIMEOUT_MS) || 8000;
  const isLdaps = url.toLowerCase().startsWith('ldaps');
  const startTls = !isLdaps && process.env.LDAP_STARTTLS === 'true';

  console.log('Yapılandırma');
  info(`LDAP_URL    : ${url}`);
  info(`LDAP_DOMAIN : ${domain}`);
  info(`LDAP_BASE_DN: ${baseDn}`);
  if (isLdaps || startTls) {
    if (startTls) info('Şifreleme  : StartTLS (389 üzerinde)');
    info(`Sertifika   : ${process.env.LDAP_TLS_REJECT_UNAUTHORIZED === 'false' ? 'DOĞRULANMIYOR (yalnızca test için!)' : 'doğrulanıyor'}`);
    if (process.env.LDAP_CA_FILE) info(`CA dosyası  : ${process.env.LDAP_CA_FILE}`);
  } else {
    info('UYARI: ldap:// şifreyi şifresiz taşır. AD genelde basit bind\'i reddeder; ldaps:// kullanın.');
  }

  const argUser = process.argv[2];
  let rawUser = argUser || (await ask('\nKullanıcı adı (ad.soyad): '));
  rawUser = rawUser.trim();
  let username = rawUser;
  const at = username.indexOf('@');
  if (at !== -1) username = username.slice(0, at);
  if (!/^[A-Za-z0-9._-]{1,64}$/.test(username)) {
    bad('Geçersiz kullanıcı adı (yalnızca harf, rakam, nokta, tire, alt çizgi).');
    process.exit(1);
  }
  const password = await askHidden('Şifre (yazarken görünmez): ');
  if (!password) {
    bad('Şifre boş olamaz.');
    process.exit(1);
  }

  const tlsOptions = { rejectUnauthorized: process.env.LDAP_TLS_REJECT_UNAUTHORIZED !== 'false' };
  if (process.env.LDAP_CA_FILE) {
    try {
      tlsOptions.ca = fs.readFileSync(process.env.LDAP_CA_FILE);
    } catch (e) {
      bad(`LDAP_CA_FILE okunamadı: ${e.message}`);
      process.exit(1);
    }
  }

  const client = new Client({ url, timeout, connectTimeout: timeout, tlsOptions: isLdaps ? tlsOptions : undefined });
  const upn = `${username}@${domain}`;
  let mail = null;

  console.log('\nAdımlar');
  try {
    // 1) (isteğe bağlı) StartTLS, sonra bind
    if (startTls) {
      await client.startTLS(tlsOptions);
      ok('StartTLS ile bağlantı şifrelendi');
    }
    try {
      await client.bind(upn, password);
      ok(`Bağlantı ve kimlik doğrulama başarılı (${upn})`);
    } catch (err) {
      if (err instanceof InvalidCredentialsError) {
        bad('Kimlik doğrulama BAŞARISIZ (kullanıcı adı/şifre hatalı ya da hesap kullanılamıyor).');
        const m = /data ([0-9a-f]{3})/i.exec(String(err.message));
        if (m) info(`AD ayrıntısı: ${m[1].toLowerCase()} — ${AD_SUBCODES[m[1].toLowerCase()] || 'bilinmeyen alt kod'}`);
        process.exit(2);
      }
      throw err;
    }

    // 2) Kullanıcı kaydını ara, mail oku
    const { searchEntries } = await client.search(baseDn, {
      scope: 'sub',
      filter: new AndFilter({
        filters: [
          new EqualityFilter({ attribute: 'objectClass', value: 'user' }),
          new EqualityFilter({ attribute: 'sAMAccountName', value: username }),
        ],
      }),
      attributes: ['mail', 'displayName', 'distinguishedName', 'userPrincipalName'],
      sizeLimit: 2,
    });

    if (searchEntries.length === 0) {
      bad(`Arama sonucu boş (base DN: ${baseDn}). LDAP_BASE_DN'i kontrol edin ya da kullanıcı farklı bir OU/domain'de olabilir.`);
      process.exit(3);
    }
    ok(`Kullanıcı kaydı bulundu (sAMAccountName=${username})`);
    const e = searchEntries[0];
    mail = firstString(e.mail);
    info(`Ad Soyad : ${firstString(e.displayName) || '(yok)'}`);
    info(`UPN      : ${firstString(e.userPrincipalName) || '(yok)'}`);
    info(`DN       : ${firstString(e.distinguishedName) || firstString(e.dn) || '(yok)'}`);
    if (mail) ok(`mail alanı: ${mail}`);
    else bad('AD kaydında mail alanı BOŞ — portal eşleştirmesi yapılamaz (kullanıcı "Bilgi İşlem ile iletişime geçin" ekranını görür).');
  } catch (err) {
    bad(`LDAP sunucusuna ulaşılamadı veya hata oluştu: ${err.message}`);
    if (/self[- ]signed|unable to verify|certificate|altnames|hostname/i.test(String(err.message))) {
      info('Sertifika sorunu: IP yerine DC adını kullanın, iç CA için LDAP_CA_FILE ayarlayın.');
      info('(Yalnızca test için: LDAP_TLS_REJECT_UNAUTHORIZED=false)');
    } else if (/ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EHOSTUNREACH/i.test(String(err.message))) {
      info('Adres/port/DNS ya da güvenlik duvarını kontrol edin (LDAPS: 636, LDAP: 389).');
    } else if (/stronger|signing|confidential/i.test(String(err.message))) {
      info('AD düz bağlantıyı reddediyor; ldaps:// (636) kullanın.');
    }
    process.exit(4);
  } finally {
    try {
      await client.unbind();
    } catch {
      /* kapalı */
    }
  }

  // 3) (İsteğe bağlı) Portalda eşleşen kullanıcı var mı? — yalnızca okuma
  if (mail && process.env.MONGO_URI) {
    console.log('\nPortal eşleşmesi (salt okunur)');
    try {
      const mongoose = (await import('mongoose')).default;
      await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 });
      const esc = mail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const u = await mongoose.connection
        .collection('users')
        .findOne({ email: { $regex: `^${esc}$`, $options: 'i' } }, { projection: { name: 1, role: 1, isActive: 1 } });
      if (!u) {
        bad(`Portalda "${mail}" e-postasıyla kayıtlı kullanıcı YOK → mobilde "Bilgi İşlem ile iletişime geçiniz" ekranı gösterilir.`);
      } else if (u.isActive === false) {
        bad(`Portal kullanıcısı bulundu ama PASİF (${u.name}).`);
      } else {
        ok(`Portal kullanıcısı bulundu: ${u.name} — rol: ${u.role}`);
      }
      await mongoose.disconnect();
    } catch (err) {
      bad(`Veritabanına bağlanılamadı: ${err.message}`);
    }
  } else if (mail) {
    info('\n(MONGO_URI tanımlı değil; portal eşleşmesi kontrol edilmedi.)');
  }

  console.log('\nSonuç: LDAP tarafı çalışıyor. Portalda /api/auth/ldap-login ucunu deneyebilirsiniz.\n');
}

main().catch((e) => {
  console.error(`Beklenmeyen hata: ${e.message}`);
  process.exit(1);
});
