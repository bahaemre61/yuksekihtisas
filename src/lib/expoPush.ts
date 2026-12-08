import User from '@/src/lib/models/User';

/**
 * Mobil (Expo) push gönderimi.
 * Yük biçimi YiuMobil-BE ile aynıdır: data = { screen, id, kind? }.
 * screen: portalRequest | portalApproval | portalMeeting | portalTask
 * Kimlik değerleri yalnız harf, rakam, tire (en çok 64) olmalıdır; aksi halde mobil yok sayar.
 */

export type PushCategory = 'requests' | 'approvals' | 'meetings';

export interface MobilePush {
  title: string;
  body: string;
  data: { screen: 'portalRequest' | 'portalApproval' | 'portalMeeting' | 'portalTask'; id?: string; kind?: 'vehicle' | 'technical' | 'material' | 'driver' | 'tech' | 'it' };
}

// 1. aşama (Genel Sekreterlik) onaycıları
export const APPROVER_ROLES_STAGE1 = ['supervisor', 'amir', 'kanit_sorumlu', 'raportor'];

const EXPO_URL = 'https://exp.host/--/api/v2/push/send';
const TOKEN_RE = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$/;
const SAFE_ID_RE = /^[A-Za-z0-9-]{1,64}$/;

export const isValidExpoToken = (t: unknown): t is string => typeof t === 'string' && t.length <= 200 && TOKEN_RE.test(t);

interface UserPushDoc {
  _id: unknown;
  expoPushTokens?: { token: string }[];
  notificationPreferences?: Partial<Record<PushCategory, boolean>>;
}

/** Kullanıcılara (tercihine göre) mobil push gönderir. Hata fırlatmaz. */
export async function notifyUsersMobile(userIds: string[], category: PushCategory, push: MobilePush): Promise<void> {
  try {
    const ids = [...new Set(userIds.filter(Boolean))];
    if (ids.length === 0) return;
    const users = (await User.find({ _id: { $in: ids }, isActive: { $ne: false }, 'expoPushTokens.0': { $exists: true } })
      .select('expoPushTokens notificationPreferences')
      .lean()) as unknown as UserPushDoc[];
    await dispatch(users, category, push);
  } catch (err) {
    console.error('Mobil push hatası:', err instanceof Error ? err.message : 'bilinmeyen');
  }
}

/** Belirli rollerdeki kullanıcılara gönderir (excludeUserId: işlemi yapan kişi bildirim almaz). */
export async function notifyRolesMobile(roles: string[], category: PushCategory, push: MobilePush, excludeUserId?: string): Promise<void> {
  try {
    const query: Record<string, unknown> = { role: { $in: roles }, isActive: { $ne: false }, 'expoPushTokens.0': { $exists: true } };
    if (excludeUserId) query._id = { $ne: excludeUserId };
    const users = (await User.find(query).select('expoPushTokens notificationPreferences').lean()) as unknown as UserPushDoc[];
    await dispatch(users, category, push);
  } catch (err) {
    console.error('Mobil push (rol) hatası:', err instanceof Error ? err.message : 'bilinmeyen');
  }
}

async function dispatch(users: UserPushDoc[], category: PushCategory, push: MobilePush) {
  const data: Record<string, string> = { screen: push.data.screen };
  if (push.data.kind) data.kind = push.data.kind;
  if (push.data.id && SAFE_ID_RE.test(push.data.id)) data.id = push.data.id;

  const messages: { to: string; title: string; body: string; sound: 'default'; data: Record<string, string> }[] = [];
  for (const u of users) {
    if (u.notificationPreferences?.[category] === false) continue; // tercih kapalı
    for (const t of u.expoPushTokens || []) {
      if (isValidExpoToken(t.token)) messages.push({ to: t.token, title: push.title, body: push.body, sound: 'default', data });
    }
  }

  const dead: string[] = [];
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json' };
  if (process.env.EXPO_ACCESS_TOKEN) headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;

  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const res = await fetch(EXPO_URL, { method: 'POST', headers, body: JSON.stringify(chunk), signal: AbortSignal.timeout(10000) });
      if (!res.ok) {
        console.error('Expo push HTTP hatası:', res.status);
        continue;
      }
      const json = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
      (json.data || []).forEach((ticket, idx) => {
        if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') dead.push(chunk[idx].to);
      });
    } catch (err) {
      console.error('Expo push gönderilemedi:', err instanceof Error ? err.message : 'bilinmeyen');
    }
  }

  if (dead.length > 0) {
    await User.updateMany({ 'expoPushTokens.token': { $in: dead } }, { $pull: { expoPushTokens: { token: { $in: dead } } } });
  }
}
