// Haberin özgün sayfasını açar: gerçek adres, yayın tarihi, kısa tanıtım ve demiryolunun geçtiği cümleler alınır.
// Girişi engelleyen siteler zorlanmaz, kayıt "açılamadı" olarak kalır.
import { direct, rail } from './classify.mjs';

const SPLIT = /(?<=[.!?؟。])\s+|\n+/;
// Demiryolunun adının geçtiği en çok iki cümle, her biri en çok 320 harf
export function quotes(paras) {
  const out = [];
  for (const p of paras) for (const s of p.split(SPLIT)) {
    const t = s.replace(/\s+/g, ' ').trim();
    if (t.length < 40 || t.length > 320 || !direct(t) || out.some((o) => o.includes(t) || t.includes(o))) continue;
    out.push(t);
    if (out.length === 2) return out;
  }
  return out;
}
// Google bazen eski haberi yeni tarihle verir. Sayfadaki tarih daha eskiyse o geçerlidir.
export function fixDate(x, page, now = Date.now()) {
  const t = Date.parse(page || '');
  if (!t || t > now || t < Date.parse('1990-01-01') || Date.parse(x.date) - t < 2 * 864e5) return false;
  x.date = new Date(t).toISOString();
  return true;
}

// Yazar alanına yazılmış kurum, ajans ve servis adları yazar sayılmaz
const ORG = /(a\.ş|haber|ajans|gazete|daily|news|editor|editör|enstitü|merkez|servis|agency|media|\bwith\b|\bdesk\b|^(aa|iha|i̇ha|dha|trt|afp|reuters|admin|sana|spa)$|وكالة|هيئة|جريدة|صحيفة|تلفزيون|محرر|قناة|^مكة|מערכת)/i;
export function author(s, source = '') {
  const t = String(s || '').replace(/\s*\n\s*/g, ', ').replace(/\s+/g, ' ').trim();
  return !t || t.length > 80 || !t.includes(' ') || /^https?:|@/.test(t) || ORG.test(t) || t.toLowerCase() === source.toLowerCase() ? '' : t;
}
// Sayfanın tanıtım cümlesi demiryolundan söz etmiyorsa sitenin genel tanıtımı olabilir, metindeki ilgili paragraf seçilir
export function summary(desc, paras) {
  const c = (s) => String(s || '').replace(/\s+/g, ' ').replace(/\s*(Read More|Devamını oku)\s*$/i, '').trim(), d = c(desc);
  const t = d.length > 40 && rail(d) ? d : c(paras.find((p) => p.length > 40 && rail(p)) || (d.length > 40 ? d : ''));
  return t.length > 450 ? `${t.slice(0, 450).replace(/\s\S*$/, '')}…` : t;
}

const grab = () => {
  const m = (...n) => { for (const k of n) { const v = document.querySelector(`meta[property="${k}"],meta[name="${k}"],meta[itemprop="${k}"]`)?.content?.trim(); if (v) return v; } };
  let date = m('article:published_time', 'datePublished', 'publishdate', 'DC.date.issued'), author = m('author', 'article:author');
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      for (const o of [JSON.parse(s.textContent)].flat().flatMap((o) => [o, ...(o['@graph'] || [])])) if (/Article|Posting/.test(String(o['@type']))) { date ||= o.datePublished; author ||= [o.author].flat().map((a) => a?.name).filter(Boolean).join(', '); }
    } catch { /* bozuk veri */ }
  }
  const long = (l) => l.map((t) => t.trim()).filter((t) => t.length > 40).slice(0, 200);
  let paras = long([...document.querySelectorAll('p')].map((p) => p.innerText || ''));
  if (paras.join('').length < 400) paras = long((document.querySelector('article,main,[itemprop="articleBody"]') || document.body).innerText.split('\n'));
  return { date, author, sum: m('og:description', 'description', 'twitter:description'), paras, text: document.body?.innerText?.length || 0, title: document.title };
};

export async function readPages(list, ms) {
  if (!list.length) return 0;
  const { chromium } = await import('playwright-core');
  const b = await chromium.launch({ channel: 'chrome' });
  const until = Date.now() + ms, todo = [...list]; let ok = 0;
  const work = async () => {
    const c = await b.newContext({ locale: 'tr-TR' });
    await c.route('**/*', (r) => (['image', 'media', 'font'].includes(r.request().resourceType()) ? r.abort() : r.continue()));
    for (let x; Date.now() < until && (x = todo.shift());) {
      const p = await c.newPage(); let done = false;
      try {
        const res = await p.goto(x.url, { waitUntil: 'domcontentloaded', timeout: 20000 });
        const google = x.url.includes('//news.google.');
        if (google) await p.waitForURL((u) => !/(^|\.)google\.[a-z.]+$/.test(u.hostname), { timeout: 12000, waitUntil: 'domcontentloaded' });
        await p.waitForTimeout(1200);
        const url = p.url();
        if (google && /^https?:/.test(url)) { x.g = x.url; x.url = url.replace(/[?&](utm_[^&]+|fbclid=[^&]+)/g, ''); x.site ||= new URL(url).hostname.replace(/^www\./, ''); }
        const d = await p.evaluate(grab);
        if ((!google && res && res.status() >= 400) || /just a moment|attention required|access denied|security check|verifying|forbidden/i.test(d.title) || d.text < 300 || /رقم المرجع أدناه|support id|reference number below/i.test(d.paras.join(' '))) throw new Error('kapalı');
        if (fixDate(x, d.date)) x.tarihDuz = true;
        const q = quotes(d.paras);
        if (q.length) x.q = q;
        const sum = summary(d.sum, d.paras), au = author(d.author, x.source);
        if (sum) x.sum = sum;
        if (au) x.au = au;
        x.v = q.length || direct(`${sum} ${d.paras.join(' ')}`) ? 'okundu' : 'gecmiyor'; ok++; done = true;
      } catch { /* aşağıda işaretlenir */ }
      if (!done) { x.tries = (x.tries || 0) + 1; if (x.tries >= 2) x.v = 'kapali'; }
      await p.close().catch(() => {});
    }
    await c.close().catch(() => {});
  };
  await Promise.all(Array.from({ length: 5 }, work));
  await b.close();
  return ok;
}
