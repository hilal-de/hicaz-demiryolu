// Bildirim abonelikleri. Telefon aboneliğini açık anahtarla şifreleyip ntfy.sh üzerinden bırakır, yalnızca bu iş akışı açabilir.
import { webcrypto as wc, createHash } from 'node:crypto';
import webpush from 'web-push';

const b64 = (s) => Buffer.from(s, 'base64url');
export const hashOf = (endpoint) => createHash('sha256').update(endpoint).digest('hex').slice(0, 16);

export async function unseal(sealed, jwk) {
  const raw = b64(sealed);
  const alg = { name: 'ECDH', namedCurve: 'P-256' };
  const priv = await wc.subtle.importKey('jwk', jwk, alg, false, ['deriveKey']);
  const pub = await wc.subtle.importKey('raw', raw.subarray(0, 65), alg, false, []);
  const key = await wc.subtle.deriveKey({ name: 'ECDH', public: pub }, priv, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return JSON.parse(Buffer.from(await wc.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(65, 77) }, key, raw.subarray(77))).toString());
}

// Yalnızca gerçek tarayıcı bildirim sunucularına gönderim yapılır
const HOSTS = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
export const validSub = (s) => {
  try { const u = new URL(s.endpoint); return u.protocol === 'https:' && HOSTS.test(u.hostname) && Boolean(s.keys?.p256dh && s.keys?.auth); } catch { return false; }
};

// Aracılara bırakılan ve elden gelen (inbox) kodları okur, yeni telefonları ekler
export async function collect({ topic, relays }, subs, jwk, inbox = []) {
  const codes = [...inbox];
  await Promise.all(relays.map(async (u) => {
    try {
      const r = await fetch(`${u}/${topic}/json?poll=1&since=12h`, { signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const got = (await r.text()).split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((m) => m.event === 'message').map((m) => m.message.trim());
      console.log(`${u}: ${got.length} kayıt iletisi, CORS ${r.headers.get('access-control-allow-origin')}`);
      codes.push(...got);
    } catch (e) { console.log(`${u} okunamadı:`, e.message); }
  }));
  const fresh = [];
  for (const s of codes) {
    try {
      const sub = await unseal(s, jwk);
      if (!validSub(sub)) { console.log('Geçersiz abonelik'); continue; }
      const h = hashOf(sub.endpoint);
      if (subs.some((x) => x.h === h) || subs.length >= 50) continue;
      const rec = { h, s, t: new Date().toISOString() };
      subs.push(rec); fresh.push(rec);
    } catch { console.log('Açılamayan kayıt iletisi'); }
  }
  return fresh;
}

export async function send(subs, msg, keys, only) {
  webpush.setVapidDetails('mailto:bildirim@example.com', keys.vapidPublic, keys.vapidPrivate);
  let ok = 0; const dead = [];
  for (const rec of only || subs) {
    try {
      await webpush.sendNotification(await unseal(rec.s, keys.seal), JSON.stringify(msg), { TTL: 86400, urgency: 'high' });
      ok++;
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) dead.push(rec.h);
      else console.log('Gönderilemedi:', e.statusCode || e.message);
    }
  }
  for (const h of dead) subs.splice(subs.findIndex((s) => s.h === h), 1);
  return ok;
}
