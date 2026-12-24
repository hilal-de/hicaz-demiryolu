// Haber ve makale kaynakları. Her fonksiyon ham kayıt listesi döndürür.
const UA = 'HicazDemiryolu/1.0';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, type = 'text', tries = 2) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(25000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r[type]();
    } catch (e) { last = e; if (i + 1 < tries) await sleep(3000); }
  }
  throw last;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = (s = '') => s
  .replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, '')
  .replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10)))
  .replace(/&(amp|lt|gt|quot|apos|nbsp);/g, (_, e) => ENT[e]);
export const strip = (s = '') => decode(decode(s)).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

export function parseRss(xml) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].map(([it]) => {
    const f = (n) => it.match(new RegExp(`<${n}(?:\\s[^>]*)?>([\\s\\S]*?)</${n}>`))?.[1] || '';
    return { title: strip(f('title')), url: decode(f('link')).trim(), desc: strip(f('description')), date: f('pubDate'), source: strip(f('source') || f('News:Source')) };
  });
}

const LOC = { tr: 'hl=tr&gl=TR&ceid=TR:tr', ar: 'hl=ar&gl=SA&ceid=SA:ar', en: 'hl=en-US&gl=US&ceid=US:en' };
const Q = [
  ['tr', '"Hicaz Demiryolu"', true], ['tr', '"Hicaz Demir Yolu"', true], ['tr', '"Hicaz Demiryolu" (müfredat OR "ders kitabı" OR turizm OR bütçe OR müze)', true],
  ['tr', '(Suriye OR Ürdün OR "Suudi Arabistan") demiryolu Türkiye hattı Hicaz', false],
  ['tr', 'Hicaz demiryolu (site:uab.gov.tr OR site:tcdd.gov.tr OR site:meb.gov.tr OR site:ktb.gov.tr)', false],
  ['ar', '"سكة حديد الحجاز"', true], ['ar', '"الخط الحديدي الحجازي"', true], ['ar', '"خط حديد الحجاز" OR "قطار الحجاز" OR "سكة الحجاز"', true],
  ['ar', '"الخط الحجازي" (وزارة OR سياحة OR تمويل OR متحف)', true],
  ['ar', 'الحجازي سكة حديد (site:petra.gov.jo OR site:sana.sy OR site:spa.gov.sa OR site:mot.gov.jo)', false],
  ['en', '"Hejaz Railway"', true], ['en', '"Hijaz Railway" OR "Hedjaz Railway"', true], ['en', '"Hejaz Railway" (tourism OR museum OR funding OR ministry OR curriculum)', true],
];

export const SOURCES = {
  async 'Google Haberler'(first) {
    const out = []; let ok = 0, err;
    for (const [lang, q, exact] of Q) {
      try {
        const xml = await get(`https://news.google.com/rss/search?q=${encodeURIComponent(q + (first ? ' when:1y' : ' when:7d'))}&${LOC[lang]}`);
        if (!/<rss/.test(xml)) throw new Error('RSS gelmedi');
        ok++;
        for (const r of parseRss(xml)) {
          // Google başlığın sonuna " - Kaynak" ekler
          if (r.source && r.title.endsWith(` - ${r.source}`)) r.title = r.title.slice(0, -(r.source.length + 3));
          out.push({ ...r, desc: '', lang, exact });
        }
      } catch (e) { err = e; }
      await sleep(400);
    }
    if (!ok) throw err;
    return out;
  },
  async 'Bing Haberler'() {
    const out = []; let ok = 0, err;
    for (const [lang, q, m] of [['tr', '"Hicaz Demiryolu"', 'tr-TR'], ['ar', '"سكة حديد الحجاز"', 'ar-SA'], ['ar', '"الخط الحديدي الحجازي"', 'ar-SA'], ['en', '"Hejaz Railway"', 'en-US']]) {
      try {
        const xml = await get(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&setmkt=${m}&qft=sortbydate%3d%221%22`);
        if (!/<rss/.test(xml)) throw new Error('RSS gelmedi');
        ok++;
        for (const r of parseRss(xml)) {
          try { r.url = new URL(r.url).searchParams.get('url') || r.url; } catch { /* olduğu gibi kalsın */ }
          out.push({ ...r, lang, exact: false });
        }
      } catch (e) { err = e; }
    }
    if (!ok) throw err;
    return out;
  },
  async GDELT(first) {
    const q = '("hejaz railway" OR "hijaz railway" OR "hicaz demiryolu" OR "سكة حديد الحجاز" OR "الخط الحديدي الحجازي")';
    const j = await get(`https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=artlist&maxrecords=100&sort=datedesc&timespan=${first ? '3months' : '3d'}&format=json`, 'json');
    const L = { Turkish: 'tr', Arabic: 'ar', English: 'en' };
    return (j.articles || []).filter((a) => L[a.language]).map((a) => ({
      title: strip(a.title), url: a.url, desc: '', source: a.domain, lang: L[a.language], exact: true,
      date: a.seendate?.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/, '$1-$2-$3T$4:$5:$6Z'),
    }));
  },
  async OpenAlex() {
    const out = [];
    for (const q of ['"hejaz railway" OR "hijaz railway" OR "hedjaz railway"', '"hicaz demiryolu"', '"سكة حديد الحجاز"']) {
      const j = await get(`https://api.openalex.org/works?filter=title_and_abstract.search:${encodeURIComponent(q)}&sort=publication_date:desc&per-page=40`, 'json');
      for (const w of j.results || []) out.push({
        title: strip(w.title || ''), url: w.doi || w.primary_location?.landing_page_url || w.id, lang: w.language || 'en', exact: true, academic: true, date: w.publication_date,
        source: w.primary_location?.source?.display_name || 'Akademik yayın', desc: (w.authorships || []).slice(0, 3).map((a) => a.author?.display_name).filter(Boolean).join(', '),
      });
    }
    return out;
  },
  async Crossref() {
    const out = [];
    for (const q of ['hejaz railway', 'hicaz demiryolu']) {
      const j = await get(`https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(q)}&filter=from-pub-date:${new Date().getFullYear() - 1}&rows=40`, 'json');
      for (const w of j.message?.items || []) {
        const p = (w.published || w.issued)?.['date-parts']?.[0] || [];
        out.push({ title: strip(w.title?.[0] || ''), url: w.URL, lang: w.language || (q.startsWith('hicaz') ? 'tr' : 'en'), exact: false, academic: true,
          date: p[0] ? `${p[0]}-${String(p[1] || 1).padStart(2, '0')}-${String(p[2] || 1).padStart(2, '0')}` : '',
          source: w['container-title']?.[0] || w.publisher || 'Akademik yayın', desc: (w.author || []).slice(0, 3).map((a) => `${a.given || ''} ${a.family || ''}`.trim()).join(', ') });
      }
    }
    return out;
  },
  async DOAJ() {
    const out = [];
    for (const q of ['"hejaz railway"', '"hicaz demiryolu"']) {
      const j = await get(`https://doaj.org/api/search/articles/${encodeURIComponent(q)}?pageSize=40&sort=created_date%3Adesc`, 'json');
      for (const r of j.results || []) {
        const b = r.bibjson || {};
        out.push({ title: strip(b.title || ''), url: b.link?.[0]?.url || `https://doaj.org/article/${r.id}`, lang: q.includes('hicaz') ? 'tr' : 'en', exact: true, academic: true,
          date: b.year ? `${b.year}-${String(b.month || 1).padStart(2, '0')}-01` : '', source: b.journal?.title || 'Akademik yayın', desc: (b.author || []).slice(0, 3).map((a) => a.name).join(', ') });
      }
    }
    return out;
  },
};

// Türkçeye çeviri: önce Google, olmazsa MyMemory. İkisi de olmazsa null (özgün başlık gösterilir).
// MyMemory kullanıcıların eski çevirilerini de döndürür ve bunlar alakasız çıkabiliyor, bu yüzden yalnızca makine çevirisi alınır.
export async function translate(text, lang) {
  if (!text || lang === 'tr') return text;
  const from = lang === 'ar' ? 'ar' : 'auto';
  try {
    const j = await get(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${from}&tl=tr&dt=t&q=${encodeURIComponent(text.slice(0, 900))}`, 'json');
    const t = j[0].map((x) => x[0]).join('').trim();
    if (t) return t;
  } catch { /* sıradaki */ }
  try {
    const j = await get(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 450))}&langpair=${lang === 'ar' ? 'ar' : 'en'}%7Ctr`, 'json', 1);
    return decode(j.matches?.find((m) => /^MT/.test(m['created-by']))?.translation || '') || null;
  } catch { return null; }
}
