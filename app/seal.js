// Bildirim aboneliğini yalnızca tarama iş akışının açabileceği şekilde şifreler.
const enc = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const dec = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export async function seal(obj, pub) {
  const alg = { name: 'ECDH', namedCurve: 'P-256' };
  const them = await crypto.subtle.importKey('raw', dec(pub), alg, false, []);
  const eph = await crypto.subtle.generateKey(alg, true, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'ECDH', public: them }, eph.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj))));
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const out = new Uint8Array(77 + ct.length); out.set(raw); out.set(iv, 65); out.set(ct, 77);
  return enc(out);
}
