// Basit, bellek içi hız sınırı (tek sunucu/süreç için). Başarısız denemeleri sayar.
type Entry = { count: number; resetAt: number };

const store: Map<string, Entry> = ((globalThis as unknown as { __rateLimitStore?: Map<string, Entry> }).__rateLimitStore ??=
  new Map<string, Entry>());

function sweep(now: number) {
  if (store.size < 5000) return;
  for (const [k, v] of store) if (v.resetAt <= now) store.delete(k);
}

export function createRateLimiter(limit: number, windowMs: number) {
  return {
    /** Limit aşıldıysa kalan bekleme süresini (sn) döner, değilse 0. */
    blockedFor(key: string): number {
      const now = Date.now();
      const e = store.get(key);
      if (!e || e.resetAt <= now) return 0;
      return e.count >= limit ? Math.ceil((e.resetAt - now) / 1000) : 0;
    },
    /** Bir (başarısız) deneme kaydeder. */
    hit(key: string) {
      const now = Date.now();
      sweep(now);
      const e = store.get(key);
      if (!e || e.resetAt <= now) store.set(key, { count: 1, resetAt: now + windowMs });
      else e.count += 1;
    },
    reset(key: string) {
      store.delete(key);
    },
  };
}

// Cloudflare arkasında gerçek istemci IP'si
export function getClientIp(request: Request): string {
  const cf = request.headers.get('cf-connecting-ip');
  if (cf) return cf.trim();
  const xff = request.headers.get('x-forwarded-for');
  if (xff) return xff.split(',')[0].trim();
  return 'unknown';
}
