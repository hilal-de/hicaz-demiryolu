import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { SOURCES, translate } from './sources.mjs';
import { relevant, countries, topics, idOf, similar } from './classify.mjs';
import { collect, send } from './push.mjs';

const DAY = 864e5;
export const istanbul = (d = new Date()) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(d).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
};

// Ham kayıtları arşive ekler, yeni eklenenleri döndürür
export function merge(feed, raw, now = Date.now()) {
  const byId = new Map(feed.map((x) => [x.id, x]));
  const urls = new Set(feed.flatMap((x) => [x.url, ...(x.also || []).map((a) => a.url)]));
  const added = [];
  for (const r of raw) {
    if (!r.title || !/^https?:\/\//.test(r.url || '') || urls.has(r.url)) continue;
    if (!relevant(r.title, r.desc, r.exact)) continue;
    let t = Date.parse(r.date); if (!t) continue;
    if (t > now) t = now;
    const id = idOf(r.title);
    if (byId.has(id)) continue;
    urls.add(r.url);
    const twin = [...byId.values()].find((x) => x.lang === r.lang && Math.abs(Date.parse(x.date) - t) < 4 * DAY && similar(x.title, r.title) >= 0.55);
    if (twin) {
      twin.also ||= [];
      if (twin.also.length < 8 && twin.source !== r.source && !twin.also.some((a) => a.source === r.source)) twin.also.push({ source: r.source, url: r.url });
      continue;
    }
    const it = { id, title: r.title, desc: (r.desc || '').slice(0, 260), url: r.url, source: r.source || new URL(r.url).hostname, lang: r.lang, date: new Date(t).toISOString(),
      found: new Date(now).toISOString(), countries: countries(r.title, r.academic ? '' : r.desc, r.url, r.lang), topics: r.academic ? ['akademik'] : topics(r.title, r.desc) };
    byId.set(id, it); added.push(it);
  }
  feed.push(...added);
  feed.sort((a, b) => b.date.localeCompare(a.date));
  return added;
}

// Eski bir haber yeni bulunduysa arşive girer ama bildirim olarak gitmez
export const worthPush = (x, now = Date.now()) => now - Date.parse(x.date) < (x.topics[0] === 'akademik' ? 180 : 5) * DAY;

export function eveningMessage(state, log, ist) {
  if (ist.hour < 21 || state.evening === ist.day) return null;
  if (log.some((n) => n.day === ist.day && n.kind === 'haber')) return null;
  return state.okDay === ist.day
    ? { kind: 'yok', title: 'Bugün yeni gelişme yok', body: 'Hicaz Demiryolu ile ilgili bugün yeni bir haber çıkmadı.' }
    : { kind: 'hata', title: 'Bugün kaynaklar taranamadı', body: 'Haber kaynaklarına ulaşılamadı. Yarın yeniden denenecek.' };
}

// Makale arşivleri sık sorulunca reddediyor ve günde birkaç kez değişiyor, 6 saatte bir sormak yeter
export const due = (name, last, now = Date.now()) => !['OpenAlex', 'Crossref', 'DOAJ'].includes(name) || !last || now - Date.parse(last) > 6 * 36e5;

const NAMES = { haber: 'Haber', siyaset: 'Siyaset', turizm: 'Turizm', egitim: 'Eğitim', akademik: 'Akademik', bakanlik: 'Bakanlık', fon: 'Fon ve bütçe' };
const FLAG = { TR: 'Türkiye', SY: 'Suriye', JO: 'Ürdün', SA: 'Suudi Arabistan' };

async function main() {
  const D = 'app/data';
  mkdirSync('store', { recursive: true }); mkdirSync(D, { recursive: true });
  const load = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d);
  const save = (f, v) => writeFileSync(f, JSON.stringify(v, null, 1) + '\n');
  const feed = load(`${D}/feed.json`, []), log = load(`${D}/notifications.json`, []), subs = load('store/subs.json', []), state = load('store/state.json', {});
  const cfg = load('app/config.json', {});
  const keys = process.env.APP_KEYS ? { ...JSON.parse(process.env.APP_KEYS), vapidPublic: cfg.vapid } : null;
  const first = !feed.length, ist = istanbul();

  const raw = [], health = {}, seen = (state.seen ||= {});
  await Promise.all(Object.entries(SOURCES).map(async ([name, fn]) => {
    if (!due(name, seen[name])) { health[name] = { ok: true, wait: true }; return; }
    try { const r = await fn(first); raw.push(...r); health[name] = { ok: true, n: r.length }; seen[name] = new Date().toISOString(); }
    catch (e) { health[name] = { ok: false, error: String(e.message).slice(0, 120) }; }
  }));
  console.log(health);
  if (health['Google Haberler'].ok || health['Bing Haberler'].ok) state.okDay = ist.day;

  const added = merge(feed, raw);
  // Çeviri en çok 4 dakika sürer, kalanlar sonraki taramada tamamlanır
  const until = Date.now() + 240e3;
  const todo = feed.filter((x) => x.lang !== 'tr' && !x.tr);
  const work = async () => { for (let x; Date.now() < until && (x = todo.shift());) {
    const t = await translate(x.title, x.lang); if (t) x.tr = t;
    if (t && x.desc && x.topics[0] !== 'akademik') x.descTr = (await translate(x.desc, x.lang)) || undefined;
  } };
  await Promise.all([work(), work(), work(), work()]);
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
  const news = first ? [] : added.filter((x) => worthPush(x)).sort((a, b) => a.date.localeCompare(b.date));
  for (const x of news) log.unshift({ id: x.id, item: x.id, kind: 'haber', day: ist.day, t: now, title: x.tr || x.title, body: [x.countries.map((c) => FLAG[c]).join(', '), NAMES[x.topics[0]], x.source].filter(Boolean).join(' · ') });
  if (keys && subs.length) {
    const direct = news.length > 4 ? news.slice(-3) : news;
    if (news.length > 4) await send(subs, { title: `${news.length - 3} yeni gelişme daha`, body: 'Hepsi uygulamada kayıtlı, açıp bakabilirsin.', url: './?tab=bildirim', id: `ozet-${now}` }, keys);
    for (const x of direct) { const n = log.find((l) => l.id === x.id); await send(subs, { title: n.title, body: n.body, url: `./?h=${x.id}`, id: x.id }, keys); }
  }
  const ev = eveningMessage(state, log, ist);
  if (ev) {
    log.unshift({ id: `${ev.kind}-${ist.day}`, day: ist.day, t: now, ...ev });
    if (keys && subs.length) await send(subs, { title: ev.title, body: ev.body, url: './?tab=bildirim', id: `${ev.kind}-${ist.day}` }, keys);
  }
  if (ist.hour >= 21) state.evening = ist.day;

  save(`${D}/feed.json`, feed); save(`${D}/notifications.json`, log); save('store/subs.json', subs); save('store/state.json', state);
  save(`${D}/status.json`, { t: now, health, seen, subs: subs.map((s) => s.h) });
}

if (process.argv[1]?.endsWith('run.mjs')) await main();
