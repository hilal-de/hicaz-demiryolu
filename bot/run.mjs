import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { SOURCES, translate } from './sources.mjs';
import { relevant, countries, topics, idOf, similar, official } from './classify.mjs';
import { code, related } from './code.mjs';
import { readPages } from './read.mjs';
import { collect, send } from './push.mjs';

const DAY = 864e5;
export const istanbul = (d = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
};

// Ülke, konu, proje aşaması ve hat etiketleri. Kurallar değişince eski kayıtlar da bununla yeniden etiketlenir.
export function tag(x) {
  const text = x.lib ? x.abs : x.desc, main = x.lib ? (x.topics[0] === 'arsiv' ? 'arsiv' : 'akademik') : null;
  x.countries = countries(x.title, x.lib ? '' : x.desc, x.lib ? '' : x.site ? `https://${x.site}` : x.url, x.lib ? '' : x.lang);
  const t = topics(x.title, text).filter((k) => !main || ['egitim', 'miras', 'hafiza'].includes(k));
  x.topics = main ? [main, ...t] : t;
  if (!main && official(x.site, x.source)) x.topics.push('resmi');
}

// Tarihi bilinmeyenler en sona
const when = (x) => (x.prec === 'yok' ? '' : x.date);
// Ham kayıtları arşive ekler, yeni eklenenleri döndürür
export function merge(feed, raw, now = Date.now()) {
  const byId = new Map(feed.map((x) => [x.id, x]));
  const urls = new Map(feed.flatMap((x) => [[x.url, x], [x.g, x], ...(x.also || []).map((a) => [a.url, x])])), dois = new Map(feed.filter((x) => x.doi).map((x) => [x.doi, x]));
  const added = [];
  // Aynı yayın başka dizinde daha dolu gelirse eksik alanlar tamamlanır
  const fill = (x, r) => { for (const k of ['abs', 'doi', 'type', 'bib', 'isbn', 'issn', 'pdf']) if (!x[k] && r[k]) x[k] = r[k]; };
  for (const r of raw) {
    if (!r.title || r.title.length > 400 || !/^https?:\/\//.test(r.url || '')) continue;
    const known = urls.get(r.url) || (r.doi && dois.get(r.doi));
    if (known) { fill(known, r); continue; }
    if (!relevant(r.title, `${r.archive || r.academic ? '' : r.desc || ''} ${r.match || ''}`, r.exact, r.trust)) continue;
    const lib = r.academic || r.archive;
    let t = Date.parse(r.date); if (!t) { if (!r.archive) continue; t = now; }
    if (t > now) t = now;
    const id = idOf(r.title), same = byId.get(id);
    if (same) { fill(same, r); continue; }
    urls.set(r.url, null);
    const twin = [...byId.values()].find((x) => Boolean(x.lib) === Boolean(lib) && x.lang === r.lang && (lib ? Math.abs(Date.parse(x.date) - t) < 400 * DAY && similar(x.title, r.title) >= 0.8 : Math.abs(Date.parse(x.date) - t) < 4 * DAY && similar(x.title, r.title) >= 0.55));
    if (twin) {
      fill(twin, r);
      twin.also ||= [];
      if (twin.also.length < 8 && twin.source !== r.source && !twin.also.some((a) => a.source === r.source)) twin.also.push({ source: r.source, url: r.url });
      continue;
    }
    const it = { id, title: r.title, desc: (r.desc || '').slice(0, 260), url: r.url, source: r.source || new URL(r.url).hostname, lang: r.lang, date: new Date(t).toISOString(), found: new Date(now).toISOString(),
      site: r.site, lib: lib ? true : undefined, prec: r.prec, type: r.type, doi: r.doi, abs: r.abs || undefined, bib: r.bib, isbn: r.isbn, issn: r.issn, pdf: r.pdf };
    it.topics = r.academic ? ['akademik'] : r.archive ? ['arsiv'] : [];
    tag(it);
    byId.set(id, it); if (r.doi) dois.set(r.doi, it); added.push(it);
  }
  feed.push(...added);
  feed.sort((a, b) => when(b).localeCompare(when(a)));
  return added;
}

// Eski bir haber yeni bulunduysa arşive girer ama bildirim olarak gitmez
export const worthPush = (x, now = Date.now(), days = 30) => x.topics[0] !== 'arsiv' && now - Date.parse(x.date) < (x.topics[0] === 'akademik' ? 180 : days) * DAY;

// Akşam bildirimi: o gün yeni kayıt varsa rapor hazır denir, yoksa bildirim gitmez. Kaynaklara hiç ulaşılamadıysa ayrıca söylenir.
export function eveningMessage(state, feed, ist) {
  if (ist.hour < 21 || state.evening === ist.day) return null;
  const n = feed.filter((x) => istanbul(new Date(x.found)).day === ist.day);
  if (n.length) return { kind: 'rapor', title: `Günlük rapor hazır, ${n.length} yeni kayıt`, body: n.slice(0, 3).map((x) => x.tr || x.title).join(' · ').slice(0, 220) };
  return state.okDay === ist.day ? null : { kind: 'hata', title: 'Bugün kaynaklar taranamadı', body: 'Haber kaynaklarına ulaşılamadı. Yarın yeniden denenecek.' };
}

// Makale dizinleri 6 saatte bir, kütüphane ve arşivler günde bir sorulur
const EVERY = { OpenAlex: 6, Crossref: 6, DOAJ: 6, 'TR Dizin': 6, OpenAIRE: 12, HAL: 24, DataCite: 12, 'Open Library': 24, 'Alman Millî Kütüphanesi': 24, Europeana: 24, 'Library of Congress': 24, 'Internet Archive': 24, 'SANA ve Shimur': 2, 'Kurum sayfaları': 2 };
export const due = (name, last, now = Date.now()) => !last || now - Date.parse(last) > (EVERY[name] || 0) * 36e5;
// Artınca bir sonraki tarama geçmiş yılları da tarar ve bütün kayıtları yeniden etiketler
const BACKFILL = 2;

const NAMES = { haber: 'Haber', siyaset: 'Siyaset', turizm: 'Turizm', egitim: 'Eğitim', akademik: 'Akademik', bakanlik: 'Bakanlık', fon: 'Fon ve bütçe', miras: 'Miras ve restorasyon', hafiza: 'Tarih anlatısı', arsiv: 'Arşiv', resmi: 'Resmî' };
const FLAG = { TR: 'Türkiye', SY: 'Suriye', JO: 'Ürdün', SA: 'Suudi Arabistan', IL: 'İsrail', PS: 'Filistin', LB: 'Lübnan', DE: 'Almanya', GB: 'İngiltere', FR: 'Fransa' };

async function main() {
  const D = 'app/data';
  mkdirSync('store', { recursive: true }); mkdirSync(D, { recursive: true });
  const load = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d);
  const save = (f, v) => writeFileSync(f, JSON.stringify(v, null, 1) + '\n');
  const feed = load(`${D}/feed.json`, []), log = load(`${D}/notifications.json`, []), subs = load('store/subs.json', []), state = load('store/state.json', {});
  const cfg = load('app/config.json', {});
  const keys = process.env.APP_KEYS ? { ...JSON.parse(process.env.APP_KEYS), vapidPublic: cfg.vapid } : null;
  const first = (state.backfill || 0) < BACKFILL, ist = istanbul();

  let partial = false;
  const raw = [], health = {}, seen = (state.seen ||= {});
  await Promise.all(Object.entries(SOURCES).map(async ([name, fn]) => {
    if (!first && !due(name, seen[name])) { health[name] = { ok: true, wait: true }; return; }
    try { const r = await fn(first, state); raw.push(...r); if (r.partial) partial = true; health[name] = { ok: true, n: r.length }; seen[name] = new Date().toISOString(); }
    catch (e) { health[name] = { ok: false, error: String(e.message).slice(0, 120) }; }
  }));
  console.log(health);
  if (health['Google Haberler'].ok || health['Bing Haberler'].ok) state.okDay = ist.day;

  if (first) {
    for (const x of feed) if (x.topics[0] === 'akademik') x.lib = true;
    // Süzgeç düzelince eskiden yanlış girenler çıkar
    const keep = feed.filter((x) => x.lib || relevant(x.title, x.desc, true));
    if (keep.length < feed.length) console.log(`${feed.length - keep.length} ilgisiz kayıt çıkarıldı:`, feed.filter((x) => !keep.includes(x)).map((x) => x.title).join(' | '));
    feed.splice(0, feed.length, ...keep);
    feed.forEach(tag);
  }
  const added = merge(feed, raw);
  if (first && !partial && health['Google Haberler'].ok) state.backfill = BACKFILL;
  // Kayıt numarası bir kez verilir ve değişmez
  state.no ||= 0;
  for (const x of [...feed].filter((x) => !x.no).sort((a, b) => (a.found < b.found ? -1 : a.found > b.found ? 1 : a.date.localeCompare(b.date)))) x.no = ++state.no;
  // Haberlerin özgün sayfası: önce yeniler, kalan zamanda eskiler. Bildirimden önce okunur ki yeni tarihle gelen eski haber yeni sanılmasın.
  const pages = feed.filter((x) => !x.lib && !x.v).sort((a, b) => added.includes(b) - added.includes(a) || b.date.localeCompare(a.date)).slice(0, 90);
  try { console.log(`${pages.length} sayfa denendi, ${await readPages(pages, 150e3)} tanesi okundu`); } catch (e) { console.log('Sayfalar okunamadı:', e.message); }
  // Çeviri en çok 4 (geniş taramada 10) dakika sürer, kalanlar sonraki taramada tamamlanır
  const until = Date.now() + (first ? 600e3 : 240e3);
  const todo = feed.filter((x) => x.lang !== 'tr' && (!x.tr || (x.abs && !x.absTr) || (x.sum && !x.sumTr) || (x.q && !x.qTr)));
  const work = async () => { for (let x; Date.now() < until && (x = todo.shift());) {
    const had = x.tr, t = had || await translate(x.title, x.lang); if (t) x.tr = t;
    if (x.abs && !x.absTr) x.absTr = (await translate(x.abs, x.lang)) || undefined;
    if (x.sum && !x.sumTr) x.sumTr = (await translate(x.sum, x.lang)) || undefined;
    if (x.q && !x.qTr) { const l = await Promise.all(x.q.map((q) => translate(q, x.lang))); if (l.every(Boolean)) x.qTr = l; }
    if (!had && t && x.desc && !x.lib) x.descTr = (await translate(x.desc, x.lang)) || undefined;
  } };
  await Promise.all([work(), work(), work(), work()]);
  for (const x of feed) { code(x); if (x.rel === undefined && (added.includes(x) || state.rel !== 1)) x.rel = related(x, feed); }
  state.rel = 1;
  feed.sort((a, b) => when(b).localeCompare(when(a)));
  console.log(`${raw.length} kayıt okundu, ${added.length} yeni, arşivde ${feed.length}`);

  if (keys) {
    try {
      const inbox = existsSync('store/inbox.txt') ? readFileSync('store/inbox.txt', 'utf8').split(/\s+/).filter(Boolean) : [];
      const fresh = await collect(cfg, subs, keys.seal, inbox);
      if (inbox.length) writeFileSync('store/inbox.txt', '');
      if (fresh.length) console.log(`${fresh.length} yeni telefon, onay giden:`, await send(subs, { title: 'Bildirimler çalışıyor', body: 'Yeni gelişme oldukça buradan haber alacaksın.', url: './' }, keys, fresh));
    } catch (e) { console.log('Abonelikler okunamadı:', e.message); }
  } else console.log('APP_KEYS tanımlı değil, bildirim gönderilmeyecek.');

  const now = new Date().toISOString();
  const news = !feed.length ? [] : added.filter((x) => worthPush(x, Date.now(), first ? 5 : 30)).sort((a, b) => a.date.localeCompare(b.date));
  for (const x of news) log.unshift({ id: x.id, item: x.id, kind: 'haber', day: ist.day, t: now, title: x.tr || x.title, body: [x.countries.map((c) => FLAG[c]).join(', '), NAMES[x.topics[0]], x.source, Date.now() - Date.parse(x.date) > 3 * DAY && new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', day: 'numeric', month: 'long' }).format(new Date(x.date))].filter(Boolean).join(' · ') });
  // Eskiden yayımlanmış ama ilk kez bulunan kaynaklar tek bildirimde toplanır
  const old = added.filter((x) => !news.includes(x));
  if (old.length) {
    const n = { id: `eski-${now}`, kind: 'eski', day: ist.day, t: now, item: old.length === 1 ? old[0].id : undefined, title: old.length === 1 ? `Eski kaynak bulundu: ${old[0].tr || old[0].title}` : `${old.length} eski kaynak ilk kez bulundu`, body: old.length === 1 ? `${old[0].source}${old[0].prec === 'yok' ? '' : `, ${old[0].date.slice(0, 4)}`}` : old.slice(0, 3).map((x) => x.tr || x.title).join(' · ').slice(0, 220) };
    log.unshift(n);
    if (keys && subs.length) await send(subs, { title: n.title, body: n.body, url: n.item ? `./?h=${n.item}` : './?tab=eski', id: n.id }, keys);
  }
  if (keys && subs.length) {
    const direct = news.length > 4 ? news.slice(-3) : news;
    if (news.length > 4) await send(subs, { title: `${news.length - 3} yeni gelişme daha`, body: 'Hepsi uygulamada kayıtlı, açıp bakabilirsin.', url: './?tab=bildirim', id: `ozet-${now}` }, keys);
    for (const x of direct) { const n = log.find((l) => l.id === x.id); await send(subs, { title: n.title, body: n.body, url: `./?h=${x.id}`, id: x.id }, keys); }
  }
  const ev = eveningMessage(state, feed, ist);
  if (ev) {
    log.unshift({ id: `${ev.kind}-${ist.day}`, day: ist.day, t: now, ...ev });
    if (keys && subs.length) await send(subs, { title: ev.title, body: ev.body, url: ev.kind === 'rapor' ? './?tab=rapor' : './?tab=bildirim', id: `${ev.kind}-${ist.day}` }, keys);
  }
  if (ist.hour >= 21) state.evening = ist.day;

  save(`${D}/feed.json`, feed); save(`${D}/notifications.json`, log); save('store/subs.json', subs); save('store/state.json', state);
  save(`${D}/status.json`, { t: now, health, seen, subs: subs.map((s) => s.h), queries: state.last });
}

if (process.argv[1]?.endsWith('run.mjs')) await main();
