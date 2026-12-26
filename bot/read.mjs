// Haberin özgün sayfasını açar: gerçek adres, yayın tarihi, kısa tanıtım ve demiryolunun geçtiği cümleler alınır.
// Girişi engelleyen siteler zorlanmaz, kayıt "açılamadı" olarak kalır.
import { direct } from './classify.mjs';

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

const grab = () => {
  const m = (...n) => { for (const k of n) { const v = document.querySelector(`meta[property="${k}"],meta[name="${k}"],meta[itemprop="${k}"]`)?.content?.trim(); if (v) return v; } };
  let date = m('article:published_time', 'datePublished', 'publishdate', 'DC.date.issued'), author = m('author', 'article:author');
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      for (const o of [JSON.parse(s.textContent)].flat().flatMap((o) => [o, ...(o['@graph'] || [])])) if (/Article|Posting/.test(String(o['@type']))) { date ||= o.datePublished; author ||= [o.author].flat().map((a) => a?.name).filter(Boolean).join(', '); }
    } catch { /* bozuk veri */ }
  }
  const paras = [...document.querySelectorAll('p')].map((p) => p.innerText).filter((t) => t && t.length > 40).slice(0, 200);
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
        if ((!google && res && res.status() >= 400) || /just a moment|attention required|access denied|security check|verifying|forbidden/i.test(d.title) || d.text < 300) throw new Error('kapalı');
        if (fixDate(x, d.date)) x.tarihDuz = true;
        const q = quotes(d.paras);
        if (q.length) x.q = q;
        const sum = (d.sum || d.paras[0] || '').replace(/\s+/g, ' ').trim();
        if (sum.length > 40) x.sum = sum.slice(0, 450);
        if (d.author && d.author.length < 80 && !/^https?:|@/.test(d.author)) x.au = d.author;
        x.v = q.length ? 'okundu' : 'gecmiyor'; ok++; done = true;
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
