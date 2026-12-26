import * as db from './store.js';
import { xlsx, csv } from './xlsx.js';
import { seal, dec } from './seal.js';

const $ = (s) => document.querySelector(s);
const view = $('#view'), sheet = $('#sheet');
const COUNTRY = { TR: 'Türkiye', SY: 'Suriye', JO: 'Ürdün', SA: 'Suudi Arabistan' };
// Haber akışında istasyon ve kitap bölümlerinden daha çok ülke var
const LAND = { ...COUNTRY, IL: 'İsrail', PS: 'Filistin', LB: 'Lübnan', DE: 'Almanya', GB: 'İngiltere', FR: 'Fransa' };
const TOPIC = { haber: 'Haber', resmi: 'Resmî', akademik: 'Akademik', arsiv: 'Arşiv', egitim: 'Ders kitabı ve eğitim', miras: 'Miras ve restorasyon', hafiza: 'Tarih anlatısı', siyaset: 'Siyaset', bakanlik: 'Bakanlık', fon: 'Fon ve bütçe', turizm: 'Turizm' };
const STAGE = { plan: 'Plan veya görüşme', anlasma: 'İmzalanan anlaşma', finans: 'Finansman', insaat: 'Başlayan veya biten iş' };
const HAT = { tarihi: 'Tarihî hat', yeni: 'Yeni koridor' };
// Yayımlandıktan en az 6 ay sonra bulunanlar
const isOld = (x) => x.prec === 'yok' || Date.parse(x.found) - Date.parse(x.date) > 180 * 864e5;
const no = (x) => (x.no ? `HD-${String(x.no).padStart(4, '0')}` : '');
const dated = (x) => (x.prec === 'yok' ? 'Belirtilmemiş' : x.prec === 'y' ? x.date.slice(0, 4) : fmt(x.date, x.lib ? { dateStyle: 'long' } : { dateStyle: 'long', timeStyle: 'short' }));
const kind = (x) => x.type || (x.topics.includes('resmi') ? 'Resmî açıklama veya devlet ajansı' : x.lib ? 'Akademik yayın' : 'Basın haberi');
const trust = (x) => (x.topics.includes('resmi') ? 'Resmî kaynak' : x.topics[0] === 'arsiv' ? 'Kütüphane veya arşiv kaydı' : x.type === 'Ön baskı' ? 'Hakem denetiminden geçmemiş' : x.lib ? 'Akademik dizin kaydı' : 'Basın, başka kaynakla doğrulanmalı');
const cite = (x) => [x.lib ? x.desc || 'Yazar belirtilmemiş' : x.source, `(${x.prec === 'yok' ? 't.y.' : x.lib ? x.date.slice(0, 4) : fmt(x.date, { dateStyle: 'long' })}).`, `${x.title}.`, x.lib ? `${x.source}.` : '', x.doi ? `https://doi.org/${x.doi}` : x.url].filter(Boolean).join(' ');
const MENTION = { evet: 'Adı geçiyor', dolayli: 'Dolaylı', hayir: 'Geçmiyor', '': 'İşaretlenmedi' };
const TAGS = ['Osmanlı vurgusu', 'Dini boyut', 'Ekonomik amaç', 'İhmal/yoksayma'];
const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// ---------- küçük yardımcılar ----------
function h(tag, props, ...kids) {
  const svg = ['svg', 'path', 'circle', 'g', 'text'].includes(tag);
  const el = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((x) => x != null && x !== false));
  return el;
}
const ICON = {
  rapor: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7M9 8h2',
  akis: 'M5 3v18M5 7h0M5 17h0M10 7h10M10 12h7M10 17h10', istasyon: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  kitap: 'M12 6.500C10 5 7 4.500 3.500 4.500v13.500c3.500 0 6.500.5 8.500 2 2-1.500 5-2 8.500-2V4.500C17 4.500 14 5 12 6.500zM12 6.500V20', not: 'M4 20l1-4L16.500 4.500l3 3L8 19zM14 7l3 3',
  ayar: 'M4 7h9M19 7h1M4 17h1M11 17h9M16 4.500v5M8 14.500v5', kapat: 'M6 6l12 12M18 6L6 18', arti: 'M12 5v14M5 12h14', dis: 'M8 5h11v11M19 5L6 18', paylas: 'M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1', zil: 'M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4',
};
const icon = (n) => h('svg', { viewBox: '0 0 24 24', class: 'i', 'aria-hidden': 'true' }, h('path', { d: ICON[n] }));
const safe = (u) => (/^https?:\/\//i.test(u || '') ? u : null);
const link = (u, cls, ...kids) => h('a', { href: safe(u), target: '_blank', rel: 'noopener noreferrer', class: cls }, kids);
const btn = (label, on, cls = 'btn', ic) => h('button', { type: 'button', class: cls, onclick: on }, ic && icon(ic), label);
const fmt = (d, o) => new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', ...o }).format(new Date(d));
const dayKey = (d) => fmt(d, { year: 'numeric', month: '2-digit', day: '2-digit' });
const dayName = (d) => {
  if (dayKey(d) === dayKey(Date.now())) return 'Bugün';
  if (dayKey(d) === dayKey(Date.now() - 864e5)) return 'Dün';
  return fmt(d, { day: 'numeric', month: 'long', weekday: 'long', year: new Date(d).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
};
const lower = (s) => String(s || '').toLocaleLowerCase('tr');
let toastT;
function toast(t) { $('#toast').textContent = t; $('#toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('#toast').classList.remove('on'), 3200); }
const chips = (opts, cur, on, label) => h('div', { class: 'chips', role: 'group', 'aria-label': label }, Object.entries(opts).map(([k, v]) => h('button', { type: 'button', class: 'chip', 'data-c': k || null, 'aria-pressed': String(k === cur), onclick: () => on(k) }, v)));
const load = async (f) => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r.json(); };

function openSheet(title, ...body) {
  sheet.replaceChildren(h('div', { class: 'sheet-in' }, h('header', {}, h('h2', {}, title), h('button', { type: 'button', class: 'round', 'aria-label': 'Kapat', onclick: () => sheet.close() }, icon('kapat'))), h('div', { class: 'sheet-body' }, body)));
  if (!sheet.open) sheet.showModal();
  sheet.querySelector('.sheet-body').scrollTop = 0;
}
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
function ask(q, yes, on) { openSheet(q, h('div', { class: 'row' }, btn(yes, () => { sheet.close(); on(); }, 'btn danger'), btn('Vazgeç', () => sheet.close(), 'btn quiet'))); }

async function share(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (ios && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = h('a', { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ---------- durum ----------
const S = { tab: 'akis', feed: [], log: [], status: null, cfg: null, facts: null, stations: [], map: null, books: [], notes: [], f: { c: '', t: '', n: 40, seg: 'haber', sc: '', bc: '', bm: '*', q: '' } };

async function loadFeed() {
  const [a, b, c] = await Promise.allSettled([load('data/feed.json'), load('data/notifications.json'), load('data/status.json')]);
  if (a.value) S.feed = a.value; if (b.value) S.log = b.value; if (c.value) S.status = c.value;
}

// ---------- kitap listesi: linkteki anahtarla açılır ----------
async function open(file, key) {
  const raw = new Uint8Array(await (await fetch(file)).arrayBuffer());
  const k = await crypto.subtle.importKey('raw', dec(key), 'AES-GCM', false, ['decrypt']);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, k, raw.subarray(12)));
}
async function unlock(key) {
  const list = JSON.parse(await open('books.enc', key));
  await db.set('k', key);
  if (!(await db.get('seeded'))) {
    const have = new Set((await db.all('books')).map((b) => b.id));
    await db.putAll('books', list.filter((b) => !have.has(b.id)));
    await db.set('seeded', true);
  }
  S.books = await db.all('books');
}
const keyIn = (s) => { try { return new URL(s, location.href).searchParams.get('k'); } catch { return null; } };
async function tryUnlock() {
  if (await db.get('seeded')) return;
  const k = keyIn(location.href);
  if (k) try { await unlock(k); } catch { /* kitap sekmesi linki yeniden sorar */ }
}

// ---------- 3D lokomotif ----------
const FRAMES = 30;
function loco() {
  const cv = h('canvas', { width: 760, height: 456, class: 'loco', role: 'img', 'aria-label': 'Buharlı lokomotifin 3D modeli, parmağınla çevirebilirsin' }), g = cv.getContext('2d');
  const im = []; let f = 0, last = -1, drag = null, vel = 0, raf;
  const src = (i) => `img/loco/${String(i).padStart(2, '0')}.webp`;
  const draw = () => { const i = ((Math.round(f) % FRAMES) + FRAMES) % FRAMES; if (i !== last && im[i]?.complete && im[i].naturalWidth) { g.clearRect(0, 0, 760, 456); g.drawImage(im[i], 0, 0); last = i; } };
  const get = (i) => { im[i] = new Image(); im[i].onload = draw; im[i].src = src(i); };
  get(0); setTimeout(() => { for (let i = 1; i < FRAMES; i++) get(i); }, 400);
  const spin = () => { if (!cv.isConnected) return; f += vel; vel *= 0.94; draw(); if (Math.abs(vel) > 0.02) raf = requestAnimationFrame(spin); };
  cv.addEventListener('pointerdown', (e) => { drag = e.clientX; cv.setPointerCapture(e.pointerId); cancelAnimationFrame(raf); vel = 0; });
  cv.addEventListener('pointermove', (e) => { if (drag == null) return; vel = (e.clientX - drag) / 14; drag = e.clientX; f += vel; draw(); });
  const up = () => { if (drag == null) return; drag = null; raf = requestAnimationFrame(spin); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  return cv;
}

// ---------- bildirimler ----------
const sha = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
async function pushState() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'yok';
  if (Notification.permission === 'denied') return 'red';
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  if (!sub || Notification.permission !== 'granted') return 'kapali';
  return S.status?.subs?.includes(await sha(sub.endpoint)) ? 'acik' : 'bekliyor';
}
async function sendSub(sub) {
  const body = await seal(sub.toJSON(), S.cfg.seal), errs = [];
  // Bir aracıya ulaşılamazsa sıradaki denenir
  for (const u of S.cfg.relays) {
    try {
      const r = await fetch(`${u}/${S.cfg.topic}`, { method: 'POST', body, signal: AbortSignal.timeout(10000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      S.subErr = null; await db.set('subSent', Date.now()); return;
    } catch (e) { errs.push(`${new URL(u).host}: ${e.message || e.name}`); }
  }
  S.subErr = errs.join(', ');
  throw new Error(S.subErr);
}
// Aracılara hiç ulaşılamazsa kayıt kodu elden gönderilir. Kod şifrelidir, yalnızca tarama iş akışı açabilir.
async function shareCode() {
  const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  const text = await seal(sub.toJSON(), S.cfg.seal);
  if (navigator.share) try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(text); toast('Kod kopyalandı'); } catch { openSheet('Kayıt kodu', h('textarea', { readonly: true, rows: 10, value: text })); }
}
async function enablePush() {
  try {
    if ((await Notification.requestPermission()) !== 'granted') { toast('Bildirim izni verilmedi'); return render(); }
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: dec(S.cfg.vapid) }));
    await sendSub(sub);
    toast('Tamam. İlk bildirim yaklaşık bir saat içinde gelir.');
  } catch { toast('Kayıt gönderilemedi'); }
  render(true);
}
// Sunucu aboneliği henüz görmediyse (veya telefon yenilediyse) yeniden bırak
async function resend() {
  if ((await pushState()) !== 'bekliyor') return;
  if (Date.now() - ((await db.get('subSent')) || 0) < 3 * 36e5) return;
  try { await sendSub(await (await navigator.serviceWorker.ready).pushManager.getSubscription()); } finally { if (S.tab === 'akis' && !sheet.open) render(true); }
}
function pushCard(st) {
  if (st === 'kapali') return h('section', { class: 'card call' }, h('p', {}, h('b', {}, 'Bildirimleri aç'), h('br'), 'Yeni gelişme olunca telefonuna düşsün.'), btn('Aç', enablePush, 'btn', 'zil'));
  if (st === 'bekliyor' && S.subErr) return h('section', { class: 'card call col' },
    h('p', {}, h('b', {}, 'Bildirim kaydı gönderilemedi'), h('br'), 'Yeniden dene. Yine olmazsa kayıt kodunu uygulamayı kurana gönder.', h('br'), h('small', {}, S.subErr)),
    h('div', { class: 'row' }, btn('Yeniden dene', enablePush), btn('Kodu gönder', shareCode, 'btn quiet')));
  if (st === 'red') return h('section', { class: 'card call' }, h('p', {}, h('b', {}, 'Bildirimler kapalı'), h('br'), 'Telefonda Ayarlar, Bildirimler, Hicaz yolundan izin ver.'));
  return null;
}

// ---------- akış ----------
let factI;
function factCard() {
  if (!S.facts) return null;
  factI ??= Math.floor(Math.random() * S.facts.facts.length);
  const box = h('section', { class: 'card fact', 'aria-label': 'Bilgi kartı' });
  const draw = () => { const [t, s] = S.facts.facts[factI], [n, u] = S.facts.src[s]; box.replaceChildren(h('h2', {}, 'Biliyor muydun?'), h('p', {}, t), h('footer', {}, link(u, 'src', `Kaynak: ${n}`), btn('Başka bilgi', () => { factI = (factI + 1 + Math.floor(Math.random() * (S.facts.facts.length - 1))) % S.facts.facts.length; draw(); }, 'txt'))); };
  draw(); return box;
}
const place = (x) => (x.countries.length ? x.countries.map((c) => LAND[c]).join(', ') : 'Genel');
function itemRow(x) {
  return h('li', { 'data-c': x.countries[0] || '' }, h('button', { type: 'button', class: 'item', onclick: () => itemSheet(x) }, h('span', { class: 'meta' }, h('b', {}, place(x)), ` ${TOPIC[x.topics[0]]}`), h('span', { class: 'ttl' }, x.tr || x.title), h('span', { class: 'meta' }, x.source, x.also?.length ? ` ve ${x.also.length} kaynak daha` : '')));
}
function itemSheet(x) {
  openSheet(x.tr || x.title,
    x.tr && x.tr !== x.title && h('p', { class: 'orig', dir: 'auto', lang: x.lang }, x.title),
    h('div', { class: 'row' }, link(x.url, 'btn', icon('dis'), x.lib ? 'Kaynağı aç' : 'Haberi aç')),
    (x.absTr || x.abs || (!x.lib && x.desc)) && h('p', { dir: 'auto' }, x.absTr || x.abs || x.descTr || x.desc),
    h('dl', {}, [['Yazar', x.lib && x.desc], ['Kaynak', x.source], ['Tür', kind(x)], ['Yayın tarihi', dated(x)], ['Bulunma', fmt(x.found, { dateStyle: 'long' })], ['Ülke', place(x)], ['Konu', x.topics.map((t) => TOPIC[t]).join(', ')],
      ['Hat', HAT[x.hat]], ['Proje aşaması', STAGE[x.stage]], ['Güvenilirlik', trust(x)], ['DOI', x.doi && link(`https://doi.org/${x.doi}`, 'src', x.doi)], ['Kayıt no', no(x)]].filter(([, v]) => v).flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])),
    (x.stage || x.hat) && h('p', { class: 'hint' }, 'Hat ve proje aşaması yalnızca başlığa bakılarak yazılır, haberden doğrula.'),
    h('div', { class: 'row' }, btn('Not ekle', () => noteSheet({ ref: { t: 'haber', id: x.id, title: x.tr || x.title, url: x.url } }), 'btn quiet', 'not'),
      btn('Künyeyi kopyala', async () => { try { await navigator.clipboard.writeText(cite(x)); toast('Künye kopyalandı'); } catch { toast('Kopyalanamadı'); } }, 'btn quiet'),
      btn('Paylaş', async () => { try { if (navigator.share) await navigator.share({ title: x.tr || x.title, url: x.url }); else { await navigator.clipboard.writeText(x.url); toast('Link kopyalandı'); } } catch { /* vazgeçildi */ } }, 'btn quiet', 'paylas')),
    x.also?.length && h('section', {}, h('h3', {}, 'Aynı haber başka kaynaklarda'), h('ul', { class: 'plain' }, x.also.map((a) => h('li', {}, link(a.url, 'src', a.source))))),
    x.lang !== 'tr' && h('p', { class: 'hint' }, x.tr ? 'Türkçe metin otomatik çeviridir, hatalı olabilir.' : 'Çeviri henüz hazır değil.'));
}
function days(list, key, row) {
  const out = []; let cur, ul;
  for (const x of list) { const d = !x.lib || !x.prec ? dayKey(x[key]) : x.prec === 'y' ? x.date.slice(0, 4) : 'Tarihi belirtilmemiş'; if (d !== cur) { cur = d; ul = h('ol', { class: 'line' }); out.push(h('h2', { class: 'day' }, x.lib && x.prec ? d : dayName(x[key])), ul); } ul.append(row(x)); }
  return out;
}
// Bildirime dokununca doğrudan haberin sitesi açılır, künye için ayrıca düğme var
function logRow(n) {
  const x = S.feed.find((i) => i.id === n.item);
  const body = [h('span', { class: 'meta' }, fmt(n.t, { timeStyle: 'short' })), h('span', { class: 'ttl' }, n.title), h('span', { class: 'meta' }, n.body)];
  if (x) return h('li', { class: 'log', 'data-c': x.countries[0] || '' }, link(x.url, 'item', body), btn('Ayrıntı', () => itemSheet(x), 'txt'));
  const old = n.kind === 'eski', rep = n.kind === 'rapor';
  return h('li', { 'data-c': '' }, h('button', { type: 'button', class: 'item', disabled: !old && !rep, onclick: () => { if (rep) { S.tab = 'rapor'; S.f.r = dayKey(n.t) === dayKey(Date.now()) ? '0' : dayKey(n.t) === dayKey(Date.now() - 864e5) ? '1' : '7'; return render(); } Object.assign(S.f, { seg: 'haber', t: 'eski', c: '', fq: '', n: 40 }); render(true); } }, body));
}
// ---------- günlük rapor ----------
// Her kayıt yalnızca bir başlıkta görünür, ilk uyan başlık alınır
const PARTS = [
  ['Arşiv belgeleri', (x) => x.topics[0] === 'arsiv'],
  ['İlk kez tespit edilen eski kaynaklar', isOld],
  ['Ders kitapları ve müfredat', (x) => x.topics.includes('egitim')],
  ['İsrail ve Filistin gelişmeleri', (x) => !x.lib && x.countries.some((c) => c === 'IL' || c === 'PS')],
  ['Yeni akademik yayınlar', (x) => x.lib],
  ['Resmî açıklamalar', (x) => x.topics.includes('resmi')],
  ['Kültürel miras ve restorasyon', (x) => x.topics.includes('miras')],
  ['Yeni gelişmeler', () => true],
];
const ORDER = ['Yeni gelişmeler', 'Resmî açıklamalar', 'Yeni akademik yayınlar', 'Ders kitapları ve müfredat', 'Kültürel miras ve restorasyon', 'İsrail ve Filistin gelişmeleri', 'İlk kez tespit edilen eski kaynaklar', 'Arşiv belgeleri'];
const CLOSED = 'Scopus, Web of Science, JSTOR, ProQuest, YÖK Tez, İSAM, RAMBI, Dar Almandumah, Al Manhal, e-Marefa, İsrail Millî Kütüphanesi, Gallica, Katar Dijital Kütüphanesi';
const SPAN = { 0: 'Bugün', 1: 'Dün', 7: 'Son 7 gün', 30: 'Son 30 gün' };
function viewRapor() {
  const r = S.f.r ?? '0', day = dayKey(Date.now() - (r === '1' ? 864e5 : 0)), ranged = Number(r) > 1;
  const list = S.feed.filter((x) => (ranged ? x.prec !== 'yok' && Date.now() - Date.parse(x.date) < r * 864e5 : dayKey(x.found) === day));
  const by = {};
  for (const x of list) (by[PARTS.find(([, t]) => t(x))[0]] ||= []).push(x);
  const row = (x) => h('li', { 'data-c': x.countries[0] || '' }, h('button', { type: 'button', class: 'item', onclick: () => itemSheet(x) }, h('span', { class: 'meta' }, h('b', {}, place(x)), STAGE[x.stage] ? ` ${STAGE[x.stage]}` : ''), h('span', { class: 'ttl' }, x.tr || x.title), x.tr && x.tr !== x.title && h('span', { class: 'meta', dir: 'auto', lang: x.lang }, x.title), h('span', { class: 'meta' }, h('bdi', {}, x.source), `, ${x.prec ? dated(x) : fmt(x.date, { day: 'numeric', month: 'long', year: 'numeric' })}`)));
  const part = (n) => {
    const all = by[n], ol = h('ol', { class: 'line' }, all.slice(0, 8).map(row)), sec = h('section', {}, h('h2', { class: 'day' }, `${n} (${all.length})`), ol);
    if (all.length > 8) { let at = 8; const more = btn(`${all.length - 8} kayıt daha`, () => { ol.append(...all.slice(at, at += 50).map(row)); if (at >= all.length) more.remove(); else more.textContent = `${all.length - at} kayıt daha`; }, 'btn quiet wide'); sec.append(more); }
    return sec;
  };
  const land = Object.entries(LAND).map(([c, n]) => [n, list.filter((x) => x.countries.includes(c)).length]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  const down = Object.entries(S.status?.health || {}).filter(([, v]) => !v.ok).map(([k]) => k);
  return h('div', { class: 'wrap top' }, h('h1', {}, 'Günlük rapor'), h('p', { class: 'lead' }, fmt(Date.now(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })), chips(SPAN, r, (k) => { S.f.r = k; render(true); }, 'Dönem'),
    h('div', { class: 'bar' }, h('p', { class: 'hint' }, ranged ? `Bu dönemde yayımlanan ${list.length} kayıt` : `${dayName(Date.now() - (r === '1' ? 864e5 : 0))} bulunan ${list.length} kayıt`), list.length > 0 && btn('Excel olarak al', () => exportFeed(list), 'txt')),
    land.length > 0 && h('p', { class: 'lead' }, land.map(([n, c]) => `${n} ${c}`).join(', ')),
    list.length ? ORDER.filter((n) => by[n]).map(part) : h('p', { class: 'empty' }, r === '0' ? 'Bugün henüz yeni bulgu yok.' : 'Bu dönemde bulgu yok.'),
    h('section', {}, h('h2', { class: 'day' }, 'Kaynakların durumu'), h('p', {}, !S.status ? 'Tarama bilgisi henüz yüklenmedi.' : down.length ? `Son taramada yanıt vermeyen: ${down.join(', ')}.` : 'Son taramada sorulan bütün kaynaklar yanıt verdi.'),
      h('p', { class: 'hint' }, `Taranamayanlar: ${CLOSED}.`)));
}
async function viewAkis() {
  const f = S.f, st = standalone || !ios ? await pushState() : 'yok';
  const list = S.feed.filter((x) => (!f.c || x.countries.includes(f.c)) && (!f.t || (f.t === 'eski' ? isOld(x) : x.topics.includes(f.t))));
  const head = h('header', { class: 'hero' }, h('div', { class: 'bar' }, h('h1', {}, 'Hicaz Demiryolu'), h('button', { type: 'button', class: 'round', 'aria-label': 'Ayarlar', onclick: settings }, icon('ayar'))), loco(), h('p', { class: 'scan' }, S.status ? `Son tarama ${dayName(S.status.t).toLocaleLowerCase('tr')} ${fmt(S.status.t, { timeStyle: 'short' })}` : 'Haberler internet bağlantısıyla yüklenir'));
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Görünüm' }, [['haber', 'Gelişmeler'], ['bildirim', 'Bildirimler']].map(([k, v]) => h('button', { type: 'button', 'aria-pressed': String(f.seg === k), onclick: () => { f.seg = k; render(true); } }, v)));
  const find = h('input', { type: 'search', placeholder: 'Başlık, yazar veya özette ara', 'aria-label': 'Kayıtlarda ara', value: f.fq || '' });
  const results = h('div', {}), low = (s) => (s || '').toLocaleLowerCase('tr');
  const draw = () => {
    const q = low(f.fq).trim(), l = q ? list.filter((x) => low([x.tr, x.title, x.desc, x.absTr, x.abs, x.source, no(x)].join(' ')).includes(q)) : list;
    results.replaceChildren(...[S.feed.length > 0 && h('div', { class: 'bar' }, h('p', { class: 'hint' }, `${l.length} kayıt`), l.length > 0 && btn('Excel olarak al', () => exportFeed(l), 'txt')),
      l.length ? days(l.slice(0, f.n), 'date', itemRow) : h('p', { class: 'empty' }, S.feed.length ? 'Bu seçimde kayıt yok.' : 'Henüz haber yok. İlk tarama bitince burada görünür.'),
      l.length > f.n && btn('Daha eskileri göster', () => { f.n += 60; draw(); }, 'btn quiet wide')].flat().filter(Boolean));
  };
  find.addEventListener('input', () => { f.fq = find.value; f.n = 40; draw(); });
  draw();
  const body = f.seg === 'bildirim'
    ? (S.log.length ? days(S.log.slice(0, f.n), 't', logRow) : h('p', { class: 'empty' }, 'Henüz bildirim yok. Gelen her bildirim burada saklanır.'))
    : [chips({ '': 'Tümü', ...LAND }, f.c, (k) => { f.c = k; f.n = 40; render(true); }, 'Ülke'), chips({ '': 'Tüm konular', ...TOPIC, eski: 'Sonradan bulunan eski kaynaklar' }, f.t, (k) => { f.t = k; f.n = 40; render(true); }, 'Konu'), find,
      results];
  return [head, h('div', { class: 'wrap' }, pushCard(st), factCard(), seg, body, f.seg === 'bildirim' && S.log.length > f.n && btn('Daha eskileri göster', () => { f.n += 60; render(true); }, 'btn quiet wide'))];
}

// Akıştaki kayıtların tam künyeli listesi. Olay tarihi, önem ve karşılaştırma sütunları elle doldurulmak üzere boştur.
function exportFeed(list) {
  const rows = [['Kayıt no', 'Özgün başlık', 'Türkçe başlık', 'Ülke', 'Yayın tarihi', 'Olay tarihi', 'Yazar veya kurum', 'Kaynak', 'Kaynak türü', 'Bağlantı', 'DOI', 'Türkçe özet', 'Konu', 'Hat (otomatik)', 'Proje aşaması (otomatik)', 'Güvenilirlik', 'Künye', 'Bulunma tarihi', 'Araştırma açısından önemi', 'Ülkeler arası karşılaştırmaya katkısı', 'Sayfa ve alıntı'],
    ...list.map((x) => [no(x), x.title, x.tr || (x.lang === 'tr' ? x.title : ''), place(x), x.prec === 'yok' ? '' : x.prec === 'y' ? x.date.slice(0, 4) : dayKey(x.date), '', x.lib ? x.desc : x.source, x.source, kind(x), x.url, x.doi || '', x.absTr || (x.lang === 'tr' ? x.abs : '') || (x.lib ? '' : x.descTr || (x.lang === 'tr' ? x.desc : '')) || '', x.topics.map((t) => TOPIC[t]).join('; '), HAT[x.hat] || '', STAGE[x.stage] || '', trust(x), cite(x), dayKey(x.found), '', '', ''])];
  share(xlsx(rows, [10, 50, 50, 20, 13, 13, 28, 26, 22, 40, 26, 70, 26, 14, 20, 24, 60, 13, 34, 34, 34]), `hicaz-arsiv-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
// Uygulamanın kendisinin tarayamadığı siteler için hazır Google aramaları
const HAND = [
  ["Türkiye", "Bakanlık", "site:uab.gov.tr \"Hicaz\""],
  ["Türkiye", "Akademik yayınlar", "site:dergipark.org.tr \"Hicaz Demiryolu\""],
  ["Türkiye", "Tezler", "site:tez.yok.gov.tr \"Hicaz Demiryolu\""],
  ["Suriye", "Resmî haberler", "site:sana.sy \"الخط الحديدي الحجازي\""],
  ["Ürdün", "Resmî haberler", "site:petra.gov.jo \"الخط الحديدي الحجازي\""],
  ["Ürdün", "Ders kitapları", "site:nccd.gov.jo \"الحجازي\" filetype:pdf"],
  ["Suudi Arabistan", "Resmî haberler", "site:spa.gov.sa \"سكة حديد الحجاز\""],
  ["Suudi Arabistan", "Kültürel miras", "site:heritage.moc.gov.sa \"سكة حديد الحجاز\""],
  ["İsrail", "Genel haberler", "\"רכבת העמק\" OR \"רכבת החיג׳אז\""],
  ["İsrail", "Resmî açıklamalar", "site:gov.il \"רכבת העמק\""],
  ["İsrail", "Demiryolu kurumu", "site:rail.co.il \"רכבת העמק\""],
  ["İsrail", "Restorasyon", "\"רכבת העמק\" \"שימור\""],
  ["İsrail", "Ürdün bağlantısı", "\"רכבת העמק\" \"ירדן\""],
  ["İsrail", "Tarihî arşivler", "site:nli.org.il \"רכבת העמק\""],
  ["İsrail", "Ders kitapları", "site:edu.gov.il \"רכבת העמק\" filetype:pdf"],
  ["Filistin", "Resmî haberler", "site:wafa.ps \"سكة حديد الحجاز\""],
  ["Uluslararası", "UNESCO", "site:unesco.org \"Hejaz Railway\""],
  ["Uluslararası", "Dünya Bankası", "site:worldbank.org Syria railway rehabilitation"],
  ["Almanya", "Tarihî kaynaklar", "\"Hedschasbahn\" OR \"Hedjazbahn\""],
  ["Fransa", "Tarihî kaynaklar", "\"chemin de fer du Hedjaz\""],
];
function handSheet() {
  const g = (q, m) => `https://www.google.com/search?q=${encodeURIComponent(q)}${m ? '&tbs=qdr:m' : ''}`;
  openSheet('Hazır Google aramaları', h('p', {}, 'Uygulama bazı kurum sitelerine ve ders kitabı PDF dosyalarına giremez. Onlara buradan tek dokunuşla bakabilirsin.'),
    h('ul', { class: 'books' }, HAND.map(([c, n, q]) => h('li', { class: 'hand' }, h('b', {}, `${c}, ${n}`), h('span', { class: 'meta', dir: 'auto' }, q), h('div', { class: 'row' }, link(g(q, true), 'src', 'Son 30 gün'), link(g(q), 'src', 'Tüm tarihler'))))));
}

// ---------- istasyonlar ----------
function mapSvg(cur) {
  const m = S.map, svg = h('svg', { viewBox: (m.views[cur || 'all']).join(' '), class: 'map', role: 'img', 'aria-label': 'Hicaz Demiryolu haritası' });
  const w = m.views[cur || 'all'][2] / m.views.all[2];
  svg.style.setProperty('--w', w);
  for (const [c, d] of Object.entries(m.land)) svg.append(h('path', { d, class: COUNTRY[c] ? 'land own' : 'land', 'data-c': c }));
  svg.append(h('path', { d: m.link, class: 'track link' }), h('path', { d: m.main, class: 'track' }), h('path', { d: m.main, class: 'ties' }));
  for (const s of S.stations) { if (cur && s.c !== cur) continue; svg.append(h('circle', { cx: s.x, cy: s.y, r: 7 * w, class: 'stop', 'data-c': s.c })); }
  const boxes = [];
  for (const s of [...S.stations].sort((a, b) => (b.big || 0) - (a.big || 0))) {
    if (cur ? s.c !== cur : !s.big) continue;
    const y = s.y; if (boxes.some((b) => Math.abs(b - y) < 21 * w)) continue; boxes.push(y);
    svg.append(h('text', { x: s.x + 13 * w, y: y + 7 * w, 'font-size': 23 * w }, s.tr));
  }
  svg.addEventListener('click', (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const near = S.stations.filter((s) => !cur || s.c === cur).map((s) => [Math.hypot(s.x - p.x, s.y - p.y), s]).sort((a, b) => a[0] - b[0])[0];
    if (near && near[0] < 40 * w) stationSheet(near[1]);
  });
  return svg;
}
const plate = (s, tag = 'h3') => h(tag, { class: 'plate' }, h('span', {}, s.tr), h('span', { lang: 'ar', dir: 'rtl' }, s.ar));
const photo = (p, big) => h('img', { src: p.u ? (big ? p.u : p.us) : `img/st/${p.f}${big ? '' : '-s'}.webp`, alt: p.alt, loading: 'lazy', width: big ? p.w : p.sw, height: big ? p.h : p.sh });
function viewIstasyon() {
  const f = S.f, list = S.stations.filter((s) => !f.sc || s.c === f.sc);
  return h('div', { class: 'wrap top' }, h('h1', {}, 'İstasyonlar'), chips({ '': 'Tümü', ...COUNTRY }, f.sc, (k) => { f.sc = k; render(true); }, 'Ülke'),
    mapSvg(f.sc), h('p', { class: 'hint' }, f.sc === 'TR' || !f.sc ? 'Hicaz Demiryolu Şam\'da başlıyordu. Türkiye\'deki duraklar, İstanbul\'dan Şam\'a giden bağlantı hattının garlarıdır. Konumlar yaklaşıktır.' : 'Konumlar yaklaşıktır. Bir durağa dokununca fotoğrafları açılır.'),
    h('div', { class: 'grid' }, list.map((s) => h('button', { type: 'button', class: 'st', onclick: () => stationSheet(s) }, photo(s.photos[0]), plate(s, 'span'), h('span', { class: 'meta' }, `${COUNTRY[s.c]}, ${s.photos.length} fotoğraf`)))));
}
function stationSheet(s) {
  openSheet(s.tr, plate(s, 'div'), h('p', {}, s.info),
    h('div', { class: 'photos' }, s.photos.map((p) => h('figure', {}, photo(p, true), h('figcaption', {}, p.alt, h('br'), h('span', { class: 'meta' }, `${p.by}, ${p.lic}. `, link(p.src, 'src', 'Yüksek çözünürlük')))))),
    h('div', { class: 'row' }, link(`https://maps.apple.com/?ll=${s.lat},${s.lon}&q=${encodeURIComponent(s.tr)}&z=14`, 'btn quiet', icon('istasyon'), 'Haritada aç'), btn('Not ekle', () => noteSheet({ ref: { t: 'istasyon', id: s.id, title: s.tr } }), 'btn quiet', 'not')));
}

// ---------- ders kitapları ----------
const bookName = (b) => [`${b.grade}. sınıf`, b.course, b.term].filter(Boolean).join(', ');
const cmpBook = (a, b) => Object.keys(COUNTRY).indexOf(a.country) - Object.keys(COUNTRY).indexOf(b.country) || a.grade - b.grade || a.course.localeCompare(b.course, 'tr') || (a.term || '').localeCompare(b.term || '');
const allTags = () => [...new Set([...TAGS, ...S.books.flatMap((b) => b.tags)])];
function viewKitap() {
  const f = S.f;
  if (!S.books.length) {
    const inp = h('input', { id: 'lnk', type: 'url', placeholder: 'https://…' });
    return h('div', { class: 'wrap top' }, h('h1', {}, 'Ders kitapları'), h('section', { class: 'card' }, h('p', {}, 'Hazır listeyi açmak için sana gönderilen kurulum linkini buraya yapıştır.'), h('label', { for: 'lnk' }, 'Kurulum linki'), inp,
      h('div', { class: 'row' }, btn('Listeyi aç', async () => { try { await unlock(keyIn(inp.value.trim())); render(); } catch { toast('Bu link listeyi açmadı. Linkin tamamını yapıştırdığından emin ol.'); } }), btn('Boş başla', () => bookSheet(), 'btn quiet'))));
  }
  const list = S.books.filter((b) => (!f.bc || b.country === f.bc) && (f.bm === '*' || b.mention === f.bm) && (!f.q || lower(Object.values(b).flat().join(' ')).includes(lower(f.q)))).sort(cmpBook);
  const rows = h('div', {});
  const drawRows = (l) => rows.replaceChildren(h('p', { class: 'hint' }, `${l.length} kayıt`), h('ul', { class: 'books' }, l.map((b) => h('li', {}, h('button', { type: 'button', class: 'item', onclick: () => bookSheet(b) }, h('span', { class: 'ttl' }, bookName(b)), h('span', { class: 'meta' }, [COUNTRY[b.country], b.era, b.year].filter(Boolean).join(', ')), h('span', { class: 'marks' }, h('span', { class: 'mark', 'data-m': b.mention || 'yok' }, MENTION[b.mention]), b.pages && h('span', {}, `s. ${b.pages}`), b.tags.map((t) => h('span', { class: 'tag' }, t))))))));
  drawRows(list);
  const q = h('input', { type: 'search', placeholder: 'Ders, alıntı veya notlarda ara', 'aria-label': 'Ara', value: f.q });
  q.addEventListener('input', () => { f.q = q.value; drawRows(S.books.filter((b) => (!f.bc || b.country === f.bc) && (f.bm === '*' || b.mention === f.bm) && lower(Object.values(b).flat().join(' ')).includes(lower(f.q))).sort(cmpBook)); });
  const sum = h('table', { class: 'sum' }, h('thead', {}, h('tr', {}, ['Ülke', 'Kitap', 'Geçiyor', 'Dolaylı', 'Geçmiyor', 'Boş'].map((x) => h('th', { scope: 'col' }, x)))), h('tbody', {}, Object.entries(COUNTRY).map(([c, n]) => { const b = S.books.filter((x) => x.country === c), k = (m) => b.filter((x) => x.mention === m).length; return h('tr', {}, h('th', { scope: 'row' }, n), [b.length, k('evet'), k('dolayli'), k('hayir'), k('')].map((v) => h('td', {}, String(v)))); })));
  return h('div', { class: 'wrap top' }, h('div', { class: 'bar' }, h('h1', {}, 'Ders kitapları'), h('button', { type: 'button', class: 'round', 'aria-label': 'Kitap ekle', onclick: () => bookSheet() }, icon('arti'))), sum,
    h('div', { class: 'row' }, btn('Excel indir', () => exportBooks('xlsx'), 'btn', 'paylas'), btn('CSV indir', () => exportBooks('csv'), 'btn quiet')), q,
    chips({ '': 'Tüm ülkeler', ...COUNTRY }, f.bc, (k) => { f.bc = k; render(true); }, 'Ülke'), chips({ '*': 'Tümü', evet: 'Adı geçiyor', dolayli: 'Dolaylı', hayir: 'Geçmiyor', '': 'İşaretlenmedi' }, f.bm, (k) => { f.bm = k; render(true); }, 'Hicaz Demiryolu'), rows);
}
function bookSheet(b) {
  const isNew = !b; b = structuredClone(b || { id: 'y-' + db.uid(), country: S.f.bc || 'TR', grade: 1, course: '', year: '', term: '', era: '', status: 'İncelendi', mention: '', pages: '', quote: '', note: '', source: '', tags: [] });
  const F = {}, field = (k, label, el) => { F[k] = el; el.id = 'f-' + k; return h('div', { class: 'field' }, h('label', { for: el.id }, label), el); };
  const inp = (k, a = {}) => h('input', { type: 'text', value: b[k] ?? '', ...a }), area = (k, r) => h('textarea', { rows: r, value: b[k] || '' });
  const sel = (k, o) => { const s = h('select', {}, Object.entries(o).map(([v, t]) => h('option', { value: v }, t))); s.value = b[k]; return s; };
  const tagBox = h('div', { class: 'chips wrapit', role: 'group', 'aria-label': 'Etiketler' });
  const drawTags = () => tagBox.replaceChildren(...[...new Set([...allTags(), ...b.tags])].map((t) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(b.tags.includes(t)), onclick: () => { b.tags = b.tags.includes(t) ? b.tags.filter((x) => x !== t) : [...b.tags, t]; drawTags(); } }, t)));
  drawTags();
  const nt = h('input', { type: 'text', placeholder: 'Yeni etiket', 'aria-label': 'Yeni etiket' });
  const addTag = () => { const t = nt.value.trim().replace(/;/g, ','); if (t && !b.tags.includes(t)) b.tags.push(t); nt.value = ''; drawTags(); };
  const links = (b.source.match(/https?:\/\/[^\s)]+/g) || []).filter((u, i, a) => a.indexOf(u) === i);
  openSheet(isNew ? 'Yeni kitap' : bookName(b),
    links.length > 0 && h('div', { class: 'row' }, links.map((u, i) => link(u, 'btn quiet', icon('dis'), links.length > 1 ? `Kaynak ${i + 1}` : 'Kaynağı aç'))),
    h('div', { class: 'two' }, field('country', 'Ülke', sel('country', COUNTRY)), field('grade', 'Sınıf', sel('grade', Object.fromEntries(Array.from({ length: 12 }, (_, i) => [i + 1, `${i + 1}. sınıf`]))))),
    field('course', 'Ders / kitap türü', inp('course')),
    h('div', { class: 'two' }, field('year', 'Baskı yılı', inp('year')), field('term', 'Dönem / cilt', inp('term'))),
    h('div', { class: 'two' }, field('era', 'Yönetim dönemi (Suriye)', sel('era', { '': 'Yok', 'Esed dönemi': 'Esed dönemi', 'Şara dönemi': 'Şara dönemi' })), field('status', 'İnceleme durumu', sel('status', { İncelendi: 'İncelendi', İncelenmedi: 'İncelenmedi' }))),
    h('div', { class: 'two' }, field('mention', 'Hicaz Demiryolu', sel('mention', MENTION)), field('pages', 'Sayfa', inp('pages'))),
    field('quote', 'Metin alıntısı / ilgili ifade', area('quote', 7)), field('note', 'Kişisel değerlendirme', area('note', 5)),
    h('h3', {}, 'Etiketler'), tagBox, h('div', { class: 'row nowrap' }, nt, btn('Ekle', addTag, 'btn quiet')),
    field('source', 'Kaynak linki', inp('source')),
    h('div', { class: 'row end' }, btn('Kaydet', async () => {
      addTag(); for (const k in F) b[k] = F[k].value.trim(); b.grade = Number(b.grade);
      if (!b.course) { toast('Ders adını yaz'); F.course.focus(); return; }
      await db.put('books', b); await db.set('seeded', true); S.books = await db.all('books'); sheet.close(); render(true); toast('Kaydedildi');
    }), !isNew && btn('Sil', () => ask('Bu kayıt silinsin mi?', 'Kaydı sil', async () => { await db.del('books', b.id); S.books = await db.all('books'); render(true); }), 'btn quiet danger')));
}
export function bookRows(books) {
  const tags = [...new Set(books.flatMap((b) => b.tags))].sort((a, b) => a.localeCompare(b, 'tr')), seen = {};
  return [['Belge Grubu', 'Belge Adı', 'Ülke', 'Sınıf', 'Ders / Kitap Türü', 'Dönem / Cilt', 'Yönetim Dönemi', 'Baskı Yılı', 'İnceleme Durumu', 'Hicaz Demiryolu', 'Sayfa', 'Metin Alıntısı', 'Değerlendirme Notu', 'Etiketler', 'Kaynak', ...tags.map((t) => `Etiket: ${t}`)],
    ...[...books].sort(cmpBook).map((b) => {
      let name = [COUNTRY[b.country], `${b.grade}. sınıf`, b.course, b.term, b.era, b.year].filter(Boolean).join(' - ');
      seen[name] = (seen[name] || 0) + 1; if (seen[name] > 1) name += ` (${seen[name]})`;
      return [COUNTRY[b.country], name, COUNTRY[b.country], b.grade, b.course, b.term, b.era, b.year, b.status, MENTION[b.mention], b.pages, b.quote, b.note, b.tags.join('; '), b.source, ...tags.map((t) => (b.tags.includes(t) ? 'Evet' : 'Hayır'))];
    })];
}
function exportBooks(kind) {
  const rows = bookRows(S.books), name = `hicaz-ders-kitaplari-${new Date().toISOString().slice(0, 10)}.${kind}`;
  share(kind === 'xlsx' ? xlsx(rows, [16, 44, 16, 8, 26, 14, 16, 14, 16, 16, 14, 70, 50, 28, 30]) : csv(rows), name);
}

// ---------- notlar ----------
function viewNot() {
  const list = [...S.notes].sort((a, b) => b.t - a.t);
  return h('div', { class: 'wrap top' }, h('div', { class: 'bar' }, h('h1', {}, 'Notlar'), h('button', { type: 'button', class: 'round', 'aria-label': 'Yeni not', onclick: () => noteSheet() }, icon('arti'))),
    list.length ? h('ul', { class: 'books' }, list.map((n) => h('li', {}, h('button', { type: 'button', class: 'item', onclick: () => noteSheet(n) }, h('span', { class: 'ttl' }, n.title || n.text.slice(0, 60)), n.title && h('span', { class: 'clip' }, n.text), h('span', { class: 'meta' }, fmt(n.t, { dateStyle: 'medium' }), n.ref ? `, ${n.ref.title}` : ''))))) : h('div', { class: 'empty' }, h('p', {}, 'Henüz not yok. Notlar yalnızca bu telefonda saklanır.'), btn('Not yaz', () => noteSheet(), 'btn', 'not')));
}
function noteSheet(n = {}) {
  const t = h('input', { id: 'n-t', type: 'text', value: n.title || '' }), x = h('textarea', { id: 'n-x', rows: 10, value: n.text || '' });
  openSheet(n.id ? 'Not' : 'Yeni not', n.ref && h('p', { class: 'ref' }, 'Bağlı olduğu kayıt: ', n.ref.url ? link(n.ref.url, 'src', n.ref.title) : n.ref.title), h('div', { class: 'field' }, h('label', { for: 'n-t' }, 'Başlık'), t), h('div', { class: 'field' }, h('label', { for: 'n-x' }, 'Not'), x),
    h('div', { class: 'row end' }, btn('Kaydet', async () => {
      if (!t.value.trim() && !x.value.trim()) return toast('Not boş');
      await db.put('notes', { id: n.id || db.uid(), title: t.value.trim(), text: x.value.trim(), ref: n.ref || null, t: Date.now() }); S.notes = await db.all('notes'); sheet.close(); render(true); toast('Not kaydedildi');
    }), n.id && btn('Sil', () => ask('Bu not silinsin mi?', 'Notu sil', async () => { await db.del('notes', n.id); S.notes = await db.all('notes'); render(true); }), 'btn quiet danger')));
}

// ---------- ayarlar ----------
async function settings() {
  const st = await pushState();
  const file = h('input', { type: 'file', accept: '.json,application/json', hidden: true });
  file.addEventListener('change', async () => {
    try {
      const d = JSON.parse(await file.files[0].text()); if (d.app !== 'hicaz' || !Array.isArray(d.books) || !Array.isArray(d.notes)) throw 0;
      const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
      const books = d.books.filter((b) => b && b.id && COUNTRY[b.country]).map((b) => ({ ...Object.fromEntries(['id', 'country', 'course', 'year', 'term', 'era', 'status', 'mention', 'pages', 'quote', 'note', 'source'].map((k) => [k, str(b[k])])), grade: Number(b.grade) || 1, tags: (b.tags || []).map(str) }));
      const notes = d.notes.filter((n) => n && n.id).map((n) => ({ id: str(n.id), title: str(n.title), text: str(n.text), t: Number(n.t) || Date.now(), ref: n.ref ? { t: str(n.ref.t), id: str(n.ref.id), title: str(n.ref.title), url: str(n.ref.url) } : null }));
      await db.putAll('books', books); await db.putAll('notes', notes); await db.set('seeded', true);
      S.books = await db.all('books'); S.notes = await db.all('notes'); sheet.close(); render(); toast(`${books.length} kitap ve ${notes.length} not geri yüklendi`);
    } catch { toast('Bu dosya bir Hicaz yedeği değil'); }
  });
  const label = { acik: 'Açık. Bu telefon kayıtlı.', bekliyor: 'Kayıt bekleniyor. Bildirim bir saat içinde gelmezse kayıt kodunu uygulamayı kurana gönder.', kapali: 'Kapalı.', red: 'Telefon ayarlarından engellenmiş.', yok: 'Uygulama ana ekrana eklenince açılabilir.' }[st];
  openSheet('Ayarlar', h('h3', {}, 'Bildirimler'), h('p', {}, label), st === 'kapali' && btn('Bildirimleri aç', () => { sheet.close(); enablePush(); }, 'btn', 'zil'), st === 'bekliyor' && btn('Kayıt kodunu gönder', shareCode, 'btn quiet'),
    h('h3', {}, 'Yedek'), h('p', {}, 'Kitap kayıtların ve notların yalnızca bu telefonda durur. Uygulama silinirse onlar da silinir, ara sıra yedek al.'),
    h('div', { class: 'row' }, btn('Yedek al', async () => { await share(new Blob([JSON.stringify({ app: 'hicaz', v: 1, t: Date.now(), books: S.books, notes: S.notes })], { type: 'application/json' }), `hicaz-yedek-${new Date().toISOString().slice(0, 10)}.json`); }), btn('Geri yükle', () => file.click(), 'btn quiet')), file,
    h('h3', {}, 'Kaynaklar'), S.status ? h('ul', { class: 'plain' }, Object.keys(S.status.health).map((k) => { const t = S.status.seen?.[k]; return h('li', {}, `${k}: ${!t ? 'henüz yanıt vermedi' : Date.now() - Date.parse(t) < 864e5 ? `çalışıyor, son yanıt ${fmt(t, { timeStyle: 'short' })}` : `yanıt vermiyor, son yanıt ${fmt(t, { dateStyle: 'medium' })}`}`); })) : h('p', {}, 'Henüz tarama yapılmadı.'), btn('Hazır Google aramaları', handSheet, 'btn quiet'),
    h('p', { class: 'hint' }, 'Ana aramalar yaklaşık saatte bir yapılır. Kurum ve konu aramalarının tamamı 5 veya 6 taramada bir döner, makale dizinleri 6 ile 24 saatte bir sorulur. Yabancı başlıklar otomatik çevrilir. Fotoğrafların sahipleri ve lisansları her fotoğrafın altında yazar.'),
    h('p', { class: 'hint' }, 'Açılış fotoğrafı: Der\'a\'dan Şam\'a giden buharlı tren, 13 Eylül 2000. MaltaGC (Nigel Tout), CC BY-SA 4.0, kırpılıp kenarları uzatıldı. ', link('https://commons.wikimedia.org/wiki/File:328-A5_26_Deraa_20000913.jpg', 'src', 'Özgün fotoğraf')));
}

// ---------- çatı ----------
const VIEWS = { akis: ['Akış', viewAkis], rapor: ['Günlük rapor', viewRapor], istasyon: ['İstasyonlar', viewIstasyon], kitap: ['Kitaplar', viewKitap], not: ['Notlar', viewNot] };
let gen = 0;
async function render(keep) {
  const my = ++gen, y = scrollY;
  const nodes = await VIEWS[S.tab][1]();
  if (my !== gen) return;
  const rows = [...view.querySelectorAll('.chips')].map((c) => c.scrollLeft);
  view.replaceChildren(...[nodes].flat(3).filter(Boolean));
  if (keep) [...view.querySelectorAll('.chips')].forEach((c, i) => { c.scrollLeft = rows[i] || 0; });
  scrollTo(0, keep ? y : 0);
  $('#tabs').replaceChildren(...Object.entries(VIEWS).map(([k, [n]]) => h('button', { type: 'button', 'aria-current': k === S.tab ? 'page' : null, onclick: () => { S.tab = k; render(); } }, icon(k), n)));
}
function route(url) {
  const p = new URL(url, location.href).searchParams, x = p.get('h') && S.feed.find((i) => i.id === p.get('h'));
  if (p.get('tab') === 'rapor') { S.tab = 'rapor'; S.f.r = '0'; render(); return true; }
  if (x || p.get('tab')) { S.tab = 'akis'; if (p.get('tab') === 'bildirim') S.f.seg = 'bildirim'; if (p.get('tab') === 'eski') { S.f.seg = 'haber'; S.f.t = 'eski'; S.f.c = ''; } render().then(() => x && itemSheet(x)); return true; }
  return false;
}

// Açılış fotoğrafı yazı varsa 4,5, yoksa 1,8 saniye kalır, dokununca hemen kapanır
const shown = Date.now(), splash = $('#splash');
const splashText = (async () => {
  try {
    const k = keyIn(location.href) || (await db.get('k')); if (!k) return false;
    const p = splash.querySelector('p'); p.textContent = await open('yazi.enc', k); p.classList.add('on');
    await db.set('k', k); return true;
  } catch { return false; }
})();
const closeSplash = () => { splash.classList.add('off'); setTimeout(() => splash.remove(), 450); };
splash.addEventListener('click', closeSplash);

async function start() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', async (e) => { if (e.data?.open) { await loadFeed(); if (!route(e.data.open)) render(); } });
  }
  navigator.storage?.persist?.().catch(() => {});
  const [cfg, facts, st, map] = await Promise.all(['config.json', 'facts.json', 'stations.json', 'map.json'].map(load));
  Object.assign(S, { cfg, facts, stations: st, map });
  await Promise.all([loadFeed(), tryUnlock()]);
  [S.books, S.notes] = await Promise.all([db.all('books'), db.all('notes')]);
  if (!route(location.href)) await render();
  setTimeout(closeSplash, Math.max(0, ((await splashText) ? 4500 : 1800) - (Date.now() - shown)));
  resend().catch(() => {});
}
document.addEventListener('visibilitychange', async () => { if (document.visibilityState === 'visible' && S.cfg) { await loadFeed(); if (S.tab === 'akis' && !sheet.open && scrollY < 200) render(true); resend().catch(() => {}); } });
start().catch((e) => { console.error(e); closeSplash(); view.replaceChildren(h('div', { class: 'wrap top' }, h('h1', {}, 'Açılamadı'), h('p', {}, 'İnternet bağlantını kontrol edip yeniden aç.'), btn('Yeniden dene', () => location.reload()))); });
