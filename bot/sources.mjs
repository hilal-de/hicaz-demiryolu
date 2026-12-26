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
    return { title: strip(f('title')), url: decode(f('link')).trim(), desc: strip(f('description')), date: f('pubDate'), source: strip(f('source') || f('News:Source')), site: (() => { try { return new URL(it.match(/<source url="([^"]+)"/)?.[1]).hostname.replace(/^www\./, ''); } catch { return undefined; } })() };
  });
}

const LOC = { tr: 'hl=tr&gl=TR&ceid=TR:tr', ar: 'hl=ar&gl=SA&ceid=SA:ar', en: 'hl=en-US&gl=US&ceid=US:en', he: 'hl=he&gl=IL&ceid=IL:he', de: 'hl=de&gl=DE&ceid=DE:de', fr: 'hl=fr&gl=FR&ceid=FR:fr' };
const T = {
  tr: '("Hicaz Demiryolu" OR "Hicaz Demir Yolu")', ar: '("سكة حديد الحجاز" OR "الخط الحديدي الحجازي" OR "السكة الحديدية الحجازية")', en: '("Hejaz Railway" OR "Hijaz Railway" OR "Hedjaz Railway")',
  he: '("רכבת העמק" OR "הרכבת החיג\'אזית" OR "רכבת חיג\'אז")', de: '(Hedschasbahn OR Hedjazbahn)', fr: '("chemin de fer du Hedjaz" OR "chemin de fer du Hejaz")',
};
// Her taramada sorulanlar
const CORE = [
  ['tr', '"Hicaz Demiryolu"'], ['tr', '"Hicaz Demir Yolu"'], ['ar', '"سكة حديد الحجاز"'], ['ar', '"الخط الحديدي الحجازي"'], ['ar', '"السكة الحديدية الحجازية" OR "قطار الحجاز" OR "سكة الحجاز"'],
  ['en', '"Hejaz Railway"'], ['en', '"Hijaz Railway" OR "Hedjaz Railway"'], ['he', '"רכבת העמק"'], ['he', '"הרכבת החיג\'אזית" OR "רכבת חיג\'אז" OR "רכבת החיג\'אז" OR "מסילת הרכבת החיג\'אזית"'], ['de', T.de], ['fr', T.fr],
];
// Kurumlar ve gazeteler
const SITES = [
  ['tr', 'uab.gov.tr tcdd.gov.tr meb.gov.tr ktb.gov.tr devletarsivleri.gov.tr iletisim.gov.tr'], ['tr', 'aa.com.tr trthaber.com tika.gov.tr ttk.gov.tr islamansiklopedisi.org.tr dergipark.org.tr'], ['ar', 'trtarabi.com aa.com.tr turkpress.co'],
  ['ar', 'sana.sy mot.gov.sy moc.gov.sy moed.gov.sy dgam.gov.sy damascusuniversity.edu.sy'], ['ar', 'enabbaladi.net syria.tv alwatan.sy thawra.sy'], ['en', 'sana.sy enabbaladi.net petra.gov.jo jordantimes.com jordannews.jo'],
  ['ar', 'petra.gov.jo jhr.gov.jo mot.gov.jo moe.gov.jo mota.gov.jo nccd.gov.jo'], ['ar', 'almamlakatv.com royanews.tv alrai.com alghad.com addustour.com'], ['ar', 'ju.edu.jo yu.edu.jo hu.edu.jo'],
  ['ar', 'spa.gov.sa mot.gov.sa sar.com.sa moe.gov.sa moc.gov.sa rcu.gov.sa'], ['ar', 'kapl.org.sa darah.org.sa kfnl.gov.sa alriyadh.com okaz.com.sa'], ['ar', 'al-madina.com sabq.org aleqt.com aawsat.com'], ['en', 'spa.gov.sa arabnews.com saudigazette.com.sa aawsat.com'],
  ['he', 'gov.il rail.co.il iaa.org.il nli.org.il shimur.org knesset.gov.il'], ['he', 'haaretz.co.il ynet.co.il maariv.co.il israelhayom.co.il kan.org.il walla.co.il'], ['he', 'globes.co.il calcalist.co.il themarker.com davar1.co.il haipo.co.il'], ['en', 'jpost.com timesofisrael.com ynetnews.com haaretz.com globes.co.il'],
  ['ar', 'wafa.ps palestine-studies.org birzeit.edu najah.edu'], ['ar', 'alquds.com al-ayyam.ps maannews.net amad.com.ps'], ['en', 'wafa.ps palestine-studies.org palmuseum.org'],
  ['en', 'unesco.org icomos.org iccrom.org worldbank.org europa.eu unescwa.org'], ['en', 'isdb.org railwaygazette.com railjournal.com railfreight.com meed.com'], ['en', 'reuters.com apnews.com afp.com bbc.com ft.com telegraph.co.uk'], ['en', 'aljazeera.com alarabiya.net dw.com france24.com'],
  ['ar', 'aljazeera.net alarabiya.net dw.com france24.com bbc.com'], ['de', 'dw.com spiegel.de faz.net welt.de zeit.de'], ['fr', 'france24.com lemonde.fr lefigaro.fr lorientlejour.com'],
];
const THEME = {
  tr: ['ihya OR "yeniden inşa" OR modern', 'restorasyon OR onarım OR istasyon', 'müze OR sergi OR turizm', '"ders kitabı" OR müfredat OR okul', '"kültürel miras" OR UNESCO', 'arşiv OR belge OR fotoğraf OR harita', 'ihale OR bütçe OR finansman OR fizibilite', 'anlaşma OR mutabakat OR bakan', 'Abdülhamid OR hafıza OR kimlik OR "İslam birliği"', '"Arap İsyanı" OR Lawrence OR hac', 'Filistin OR İsrail OR Hayfa OR Lübnan', 'tez OR makale OR sempozyum OR konferans OR kitap'],
  ar: ['إحياء OR "إعادة تأهيل" OR مشروع', 'ترميم OR محطة OR محطات', 'متحف OR معرض OR سياحة', 'المناهج OR "كتب التاريخ" OR مدارس', 'التراث OR يونسكو OR آثار', 'أرشيف OR وثائق OR صور OR خرائط', 'تمويل OR مناقصة OR دراسة', 'اتفاق OR مذكرة OR وزير', '"عبد الحميد" OR الذاكرة OR الهوية', '"الثورة العربية" OR لورنس OR الحج', 'فلسطين OR حيفا OR نابلس', 'لبنان OR بيروت OR رياق', 'إسرائيل OR بيسان', 'كتاب OR دراسة OR مؤتمر OR ندوة'],
  en: ['revival OR reconstruction OR modern OR corridor', 'restoration OR station', 'museum OR exhibition OR tourism', 'textbook OR curriculum OR school', 'heritage OR UNESCO OR archaeology', 'archive OR photographs OR map', 'funding OR tender OR feasibility OR investment', 'agreement OR memorandum OR minister', 'memory OR identity OR narrative OR Abdulhamid', '"Arab Revolt" OR Lawrence OR pilgrimage', 'Israel OR Haifa OR Palestine', 'Lebanon OR Beirut OR Germany OR Britain', 'book OR study OR conference OR thesis'],
  he: ['שימור OR מורשת OR שיקום', 'מוזיאון OR תערוכה OR סיור', 'ירדן OR דרעא', 'צמח OR "בית שאן" OR "כפר יהושע" OR אלרואי OR "כפר ברוך"', 'ארכיון OR היסטוריה OR ספר', 'חיפה', 'טורקיה OR סוריה OR סעודיה'],
  de: ['Wiederaufbau OR Restaurierung OR Kulturerbe', 'Archiv OR Fotografien OR Museum'], fr: ['réhabilitation OR patrimoine', 'archives OR histoire'],
};
const MORE = [
  ...SITES.map(([l, s]) => [l, `${T[l]} (${s.split(' ').map((x) => `site:${x}`).join(' OR ')})`]),
  ...Object.entries(THEME).flatMap(([l, a]) => a.map((x) => [l, `${T[l]} (${x})`])),
  ['en', '"Jezreel Valley Railway" OR "Haifa-Deraa" OR "Haifa-Dera\'a railway"'], ['en', '"valley railway" Israel Jordan'], ['en', 'Israel Jordan railway link Haifa Irbid'], ['he', '"מסילת העמק"'], ['he', '"מוזיאון רכבת ישראל" OR "מוזיאון הרכבת" חיפה'], ['he', '"מסילת רכבת" ירדן'],
  ['ar', '"المؤسسة العامة للخط الحديدي الحجازي"'], ['ar', '"مؤسسة الخط الحديدي الحجازي الأردني"'], ['tr', '(Suriye OR Ürdün OR "Suudi Arabistan") demiryolu Türkiye hattı Hicaz'], ['ar', 'الربط السككي سوريا الأردن السعودية تركيا الحجاز'],
];
export const PER_RUN = 25;

async function google(list, when, out) {
  let ok = 0, err;
  for (const [lang, q] of list) {
    try {
      const xml = await get(`https://news.google.com/rss/search?q=${encodeURIComponent(q + when)}&${LOC[lang]}`);
      if (!/<rss/.test(xml)) throw new Error('RSS gelmedi');
      ok++;
      for (const r of parseRss(xml)) {
        // Google başlığın sonuna " - Kaynak" ekler
        if (r.source && r.title.endsWith(` - ${r.source}`)) r.title = r.title.slice(0, -(r.source.length + 3));
        out.push({ ...r, desc: '', lang, exact: true });
      }
    } catch (e) { err = e; }
    await sleep(400);
  }
  if (!ok) throw err;
  return ok / list.length;
}

const ymd = (y, m, d) => (y ? `${y}-${String(m || 1).padStart(2, '0')}-${String(d || 1).padStart(2, '0')}` : '');
// Tarih alanı yalnızca yıl, "1908?" veya aralık olabilir. Bulunamazsa boş döner ve kayıt tarihsiz görünür.
export const loose = (s) => { const m = String(s ?? '').match(/(1[5-9]\d\d|20\d\d)(?:-(\d\d))?(?:-(\d\d))?/); return m ? { date: ymd(m[1], m[2], m[3]), prec: m[3] && !/-01-01/.test(m[0]) ? undefined : 'y' } : { date: '', prec: 'yok' }; };
const PH = ['"hejaz railway"', '"hijaz railway"', '"hedjaz railway"', '"hicaz demiryolu"', 'hedschasbahn', 'hedjazbahn', '"chemin de fer du hedjaz"', '"سكة حديد الحجاز"', '"الخط الحديدي الحجازي"', '"jezreel valley railway"'];
const LN = { tur: 'tr', eng: 'en', ara: 'ar', ger: 'de', deu: 'de', fre: 'fr', fra: 'fr', heb: 'he', ota: 'tr', de: 'de', fr: 'fr', en: 'en', tr: 'tr', ar: 'ar', he: 'he' };
// Dil alanı güvenilmezse yazıya bakılır
const langOf = (code, title) => (/[\u0590-\u05ff]/.test(title) ? 'he' : /[\u0600-\u06ff]/.test(title) ? 'ar' : LN[code] || (/[ğışİ]|demiryolu/.test(title) ? 'tr' : /bahn|\b(der|die|und)\b/i.test(title) ? 'de' : 'en'));
const cut = (s = '') => { s = strip(s || ''); return s.length > 600 ? `${s.slice(0, 597).trimEnd()}...` : s; };
const doiOf = (s) => String(s || '').match(/10\.\d{4,}\/\S+/)?.[0]?.toLowerCase();
const TYPE = { article: 'Makale', 'journal-article': 'Makale', review: 'Makale', preprint: 'Ön baskı', dissertation: 'Tez', 'doctoral thesis': 'Tez', 'master thesis': 'Tez', thesis: 'Tez', these: 'Tez', book: 'Kitap', monograph: 'Kitap', ouv: 'Kitap', 'book-chapter': 'Kitap bölümü', 'part of book or chapter of book': 'Kitap bölümü', couv: 'Kitap bölümü', 'proceedings-article': 'Bildiri', 'conference object': 'Bildiri', comm: 'Bildiri', art: 'Makale', paper: 'Makale' };
// Zürih ETH fotoğraf arşivi makale dizinlerinde de görünüyor
const BILD = /ETH-Bibliothek|Bildarchiv/;
const photo = (yes) => (yes ? { archive: true } : { academic: true });
const bib = (v, n, p) => (v || n || p ? { v: v || undefined, n: n || undefined, p: p || undefined } : undefined);
const typeOf = (t) => TYPE[String(t || '').toLowerCase()] || 'Akademik yayın';

// first: arşiv ilk kez kurulurken geçmiş yıllar da taranır
export const SOURCES = {
  async 'Google Haberler'(first, st) {
    const out = [];
    if (first) {
      let share = await google(MORE, '', out);
      const years = [];
      for (let y = 2004; y <= new Date().getFullYear(); y++) for (const l of Object.keys(T)) years.push([l, `${T[l]} after:${y}-01-01 before:${y + 1}-01-01`]);
      share = (share + await google(years, '', out)) / 2;
      await google(CORE, ' when:1y', out);
      if (share < 0.8) out.partial = true;
      return out;
    }
    await google(CORE, ' when:7d', out);
    const at = (st.rot || 0) % MORE.length;
    const part = [...MORE, ...MORE].slice(at, at + PER_RUN);
    try { await google(part, ' when:30d', out); st.rot = (at + PER_RUN) % MORE.length; st.last = [...CORE, ...part].map(([, q]) => q); } catch { /* sonraki taramada aynı yerden sürer */ }
    return out;
  },
  async 'Bing Haberler'() {
    const out = []; let ok = 0, err;
    for (const [lang, q, m] of [['tr', '"Hicaz Demiryolu"', 'tr-TR'], ['ar', '"سكة حديد الحجاز"', 'ar-SA'], ['ar', '"الخط الحديدي الحجازي"', 'ar-SA'], ['en', '"Hejaz Railway"', 'en-US'], ['he', '"רכבת העמק"', 'he-IL'], ['de', 'Hedschasbahn', 'de-DE'], ['fr', '"chemin de fer du Hedjaz"', 'fr-FR']]) {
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
  // Suriye resmî ajansı ve İsrail miras konseyi kendi arama sonuçlarını RSS olarak veriyor
  async 'SANA ve Shimur'() {
    const out = []; let ok = 0, err;
    for (const [u, lang, source] of [[`https://sana.sy/?s=${encodeURIComponent('الخط الحديدي الحجازي')}&feed=rss2`, 'ar', 'SANA'], [`https://sana.sy/?s=${encodeURIComponent('سكة حديد الحجاز')}&feed=rss2`, 'ar', 'SANA'], ['https://sana.sy/en/?s=hejaz+railway&feed=rss2', 'en', 'SANA'], [`https://www.shimur.org/?s=${encodeURIComponent('רכבת העמק')}&feed=rss2`, 'he', 'המועצה לשימור אתרי מורשת בישראל']]) {
      try { for (const r of parseRss(await get(u))) out.push({ ...r, source, site: new URL(u).hostname.replace(/^www\./, ''), lang, exact: false }); ok++; } catch (e) { err = e; }
    }
    if (!ok) throw err;
    return out;
  },
  // Ürdün Hicaz Demiryolu Kurumu ve Türkiye Ulaştırma Bakanlığı duyuru sayfaları
  async 'Kurum sayfaları'() {
    const out = []; let ok = 0, err;
    try {
      const b = await get('https://jhr.gov.jo/ar/news'); ok++;
      for (const row of b.split('"views-row"').slice(1)) {
        const [, href, title] = row.match(/views-field-title[\s\S]*?<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/) || [];
        if (href && !/تهنئة|التهنئة|تهنئ|يهن/.test(title)) out.push({ title: strip(title), url: new URL(href, 'https://jhr.gov.jo').href, desc: strip(row.match(/views-field-body[\s\S]*?field-content">([\s\S]*?)<\/div>/)?.[1]).slice(0, 260), date: row.match(/datetime="([^"]+)"/)?.[1], source: 'مؤسسة الخط الحديدي الحجازي الأردني', site: 'jhr.gov.jo', lang: 'ar', trust: true });
      }
    } catch (e) { err = e; }
    try {
      const b = await get('https://www.uab.gov.tr/haberler/'); ok++;
      const links = new Map([...b.matchAll(/<a[^>]+href="(\/haberler\/[^"\/]+\/)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1], strip(m[2])]).filter((x) => /hicaz/i.test(x.join(' ')) && x[1].length > 15));
      for (const [href, title] of links) {
        const page = strip(await get(`https://www.uab.gov.tr${href}`)), d = page.match(/(\d{2})[./](\d{2})[./](20\d\d)/);
        out.push({ title: title.slice(0, 200), url: `https://www.uab.gov.tr${href}`, desc: '', ...(d ? { date: ymd(d[3], d[2], d[1]) } : { date: new Date().toISOString(), prec: 'yok' }), source: 'Ulaştırma ve Altyapı Bakanlığı', site: 'uab.gov.tr', lang: 'tr', trust: true });
      }
    } catch (e) { err = e; }
    if (!ok) throw err;
    return out;
  },
  async OpenAlex() {
    const out = [];
    for (let page = 1; page <= 3; page++) {
      const j = await get(`https://api.openalex.org/works?filter=title_and_abstract.search:${encodeURIComponent(PH.join(' OR '))}&sort=publication_date:desc&per-page=200&page=${page}`, 'json');
      for (const w of j.results || []) {
        const inv = [];
        for (const [k, at] of Object.entries(w.abstract_inverted_index || {})) for (const i of at) inv[i] = k;
        const title = strip(w.title || '');
        out.push({ title, url: w.doi || w.primary_location?.landing_page_url || w.id, lang: langOf(w.language, title), trust: true, academic: true, ...loose(w.publication_date), doi: doiOf(w.doi), type: typeOf(w.type), abs: cut(inv.join(' ')), bib: bib(w.biblio?.volume, w.biblio?.issue, w.biblio?.first_page && [w.biblio.first_page, w.biblio.last_page].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join('-')), issn: w.primary_location?.source?.issn_l || undefined, pdf: w.best_oa_location?.pdf_url || undefined,
          source: w.primary_location?.source?.display_name || 'Akademik yayın', desc: (w.authorships || []).slice(0, 4).map((a) => a.author?.display_name).filter(Boolean).join(', ') });
      }
      if ((j.results || []).length < 200) break;
    }
    return out;
  },
  async Crossref(first) {
    const out = [];
    for (const q of ['hejaz railway', 'hijaz railway', 'hedjaz railway', 'hicaz demiryolu', 'hedschasbahn', 'chemin de fer du hedjaz', 'سكة حديد الحجاز', 'jezreel valley railway']) {
      const j = await get(`https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(q)}${first ? '' : `&filter=from-index-date:${new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10)}`}&rows=60`, 'json');
      for (const w of j.message?.items || []) {
        const p = (w.published || w.issued)?.['date-parts']?.[0] || [], title = strip(w.title?.[0] || '');
        out.push({ title, url: w.URL, lang: langOf(w.language, title), exact: false, academic: true, date: ymd(...p), prec: p[2] ? undefined : 'y', doi: doiOf(w.DOI), type: typeOf(w.type), abs: cut(w.abstract), bib: bib(w.volume, w.issue, w.page), isbn: w.ISBN?.[0], issn: w.ISSN?.[0],
          source: w['container-title']?.[0] || w.publisher || 'Akademik yayın', desc: (w.author || []).slice(0, 4).map((a) => `${a.given || ''} ${a.family || ''}`.trim()).join(', ') });
      }
    }
    return out;
  },
  async DOAJ() {
    const out = [];
    for (const q of ['"hejaz railway"', '"hijaz railway"', '"hedjaz railway"', '"hicaz demiryolu"', 'hedschasbahn', '"سكة حديد الحجاز"']) {
      const j = await get(`https://doaj.org/api/search/articles/${encodeURIComponent(q)}?pageSize=100&sort=created_date%3Adesc`, 'json');
      for (const r of j.results || []) {
        const b = r.bibjson || {}, title = strip(b.title || '');
        out.push({ title, url: b.link?.[0]?.url || `https://doaj.org/article/${r.id}`, lang: langOf('', title), exact: true, academic: true, type: 'Makale', date: ymd(b.year, b.month), prec: 'y', abs: cut(b.abstract),
          doi: doiOf(b.identifier?.find((i) => /doi/i.test(i.type))?.id), source: b.journal?.title || 'Akademik yayın', desc: (b.author || []).slice(0, 4).map((a) => a.name).join(', ') });
      }
    }
    return out;
  },
  async 'TR Dizin'() {
    const j = await get(`https://search.trdizin.gov.tr/api/defaultSearch/publication/?q=${encodeURIComponent('"hicaz demiryolu" OR "hejaz railway"')}&order=publicationYear-DESC&limit=100`, 'json');
    return (j.hits?.hits || []).map(({ _source: x }) => {
      const a = x.abstracts?.find((i) => i.language === 'TUR') || x.abstracts?.[0] || {}, title = strip(a.title || x.orderTitle || '');
      return { title, url: x.doi ? `https://doi.org/${doiOf(x.doi)}` : `https://search.trdizin.gov.tr/tr/yayin/detay/${x.id}`, lang: a.language === 'TUR' ? 'tr' : 'en', trust: true, academic: true, type: x.docType === 'THESIS' ? 'Tez' : typeOf(x.docType), ...loose(x.issue?.publishDate || x.publicationYear), doi: doiOf(x.doi), abs: cut(a.abstract), source: x.journal?.name || 'TR Dizin', desc: (x.authors || []).slice(0, 4).map((k) => k.name || k.inPublicationName).join(', ') };
    });
  },
  // Üniversitelerin açık arşivlerini, tezleri ve bölümleri toplayan Avrupa dizini
  async OpenAIRE() {
    const out = [];
    for (const q of PH) {
      const j = await get(`https://api.openaire.eu/graph/v3/research-products?search=${encodeURIComponent(q)}&pageSize=100`, 'json');
      for (const w of j.results || []) {
        const title = strip(w.mainTitle || ''), i = w.instances || [], doi = doiOf(w.pids?.find((p) => p.scheme === 'doi')?.value || i.flatMap((x) => x.pids || []).find((p) => p.scheme === 'doi')?.value);
        const abs = cut([].concat(w.descriptions || [])[0]);
        out.push({ title, url: doi ? `https://doi.org/${doi}` : i.flatMap((x) => x.urls || [])[0], lang: langOf(w.language?.code, title), exact: false, ...photo(BILD.test(w.publisher)), ...loose(w.publicationDate), doi, type: BILD.test(w.publisher) ? 'Fotoğraf veya görsel' : typeOf(i[0]?.type), abs, match: abs,
          source: w.container?.name || w.publisher || 'Üniversite arşivi', desc: (w.authors || []).slice(0, 4).map((a) => a.fullName).join(', ') });
      }
    }
    return out;
  },
  async HAL() {
    const j = await get(`https://api.archives-ouvertes.fr/search/?q=${encodeURIComponent(PH.join(' OR '))}&wt=json&fl=title_s,uri_s,producedDate_s,authFullName_s,abstract_s,docType_s,language_s,doiId_s,journalTitle_s&rows=100`, 'json');
    return j.response.docs.map((d) => ({ title: strip(d.title_s?.[0] || ''), url: d.uri_s, lang: langOf(d.language_s?.[0], d.title_s?.[0] || ''), trust: true, academic: true, ...loose(d.producedDate_s), doi: doiOf(d.doiId_s), type: typeOf(d.docType_s), abs: cut(d.abstract_s?.[0]), source: d.journalTitle_s || 'HAL', desc: (d.authFullName_s || []).slice(0, 4).join(', ') }));
  },
  async DataCite() {
    const j = await get(`https://api.datacite.org/dois?query=${encodeURIComponent(`titles.title:(${PH.join(' OR ')}) OR descriptions.description:(${PH.slice(0, 5).join(' OR ')})`)}&page[size]=100`, 'json');
    return j.data.map(({ attributes: d }) => { const title = strip(d.titles?.[0]?.title || ''); return { title, url: `https://doi.org/${d.doi}`, lang: langOf(d.language, title), exact: false, ...photo(d.types?.resourceTypeGeneral === 'Image'), ...loose(d.dates?.find((x) => x.dateType === 'Issued')?.date || d.publicationYear), doi: doiOf(d.doi), type: d.types?.resourceTypeGeneral === 'Image' ? 'Fotoğraf veya görsel' : typeOf(d.types?.resourceType || d.types?.resourceTypeGeneral), abs: cut(d.descriptions?.[0]?.description), match: d.descriptions?.[0]?.description,
      source: typeof d.publisher === 'string' ? d.publisher : d.publisher?.name || 'DataCite', desc: (d.creators || []).slice(0, 4).map((c) => c.name).join(', ') }; });
  },
  async 'Open Library'() {
    const j = await get(`https://openlibrary.org/search.json?q=${encodeURIComponent('"hejaz railway" OR "hijaz railway" OR "hedjaz railway" OR hedschasbahn OR hedjazbahn OR "hicaz demiryolu" OR "sikkat hadid al-hijaz"')}&limit=100&fields=key,title,first_publish_year,author_name,language,publisher`, 'json');
    return j.docs.map((d) => ({ title: d.title, url: `https://openlibrary.org${d.key}`, lang: langOf(d.language?.[0], d.title), trust: true, archive: true, ...loose(d.first_publish_year), type: 'Kitap', source: d.publisher?.[0] || 'Open Library', site: 'openlibrary.org', desc: (d.author_name || []).slice(0, 4).join(', ') }));
  },
  async 'Alman Millî Kütüphanesi'() {
    const xml = await get(`https://services.dnb.de/sru/dnb?version=1.1&operation=searchRetrieve&maximumRecords=100&recordSchema=oai_dc&query=${encodeURIComponent('WOE=Hedschasbahn or WOE=Hedjazbahn or WOE="Hejaz railway" or WOE="Hedschas-Bahn"')}`);
    return [...xml.matchAll(/<recordData>([\s\S]*?)<\/recordData>/g)].map(([, x]) => {
      const f = (n) => [...x.matchAll(new RegExp(`<dc:${n}[^>]*>([\\s\\S]*?)</dc:${n}>`, 'g'))].map((m) => strip(m[1]));
      const idn = x.match(/dnb:IDN">(\d+[\dX]?)</)?.[1], title = (f('title')[0] || '').split(' / ')[0];
      return { title, url: `https://d-nb.info/${idn}`, lang: langOf(f('language')[0], title), exact: false, match: f('title').join(' ') + f('subject').join(' '), archive: true, ...loose(f('date')[0]), type: 'Kitap', source: f('publisher')[0] || 'Deutsche Nationalbibliothek', site: 'd-nb.info', desc: f('creator').map((c) => c.replace(/\s*\[.*?\]/g, '')).slice(0, 4).join(', ') };
    }).filter((x) => !/undefined/.test(x.url));
  },
  async Europeana() {
    const j = await get(`https://api.europeana.eu/record/v2/search.json?wskey=api2demo&query=${encodeURIComponent('"hedjaz railway" OR "hejaz railway" OR hedschasbahn OR hedjazbahn OR "chemin de fer du hedjaz"')}&rows=100`, 'json');
    return j.items.map((i) => ({ title: strip((i.title?.[0] || '').replace(/_x000D_/g, ' ').replace(/\s*\[(Nachricht|Rezension)\]/, '')), url: (i.guid || '').split('?')[0], lang: langOf(i.language?.[0], i.title?.[0] || ''), exact: false, match: [i.title, i.dcDescription].flat().join(' '), archive: true, ...loose(i.year?.[0]), type: { IMAGE: 'Fotoğraf veya görsel', VIDEO: 'Video', SOUND: 'Ses' }[i.type] || 'Arşiv belgesi', source: i.dataProvider?.[0] || 'Europeana', site: 'europeana.eu', desc: (i.dcCreator || []).filter((c) => !/^http/.test(c)).slice(0, 2).join(', ') }));
  },
  async 'Library of Congress'() {
    const out = []; let ok = 0, err;
    for (const [path, type] of [['photos', 'Fotoğraf veya görsel'], ['maps', 'Harita'], ['books', 'Kitap']]) for (const q of ['hejaz railway', 'hedjaz railway']) {
      try {
        const j = await get(`https://www.loc.gov/${path}/?q=${encodeURIComponent(q)}&fo=json&c=60&at=results`, 'json', 3); ok++;
        for (const r of j.results || []) out.push({ title: strip(r.title || ''), url: String(r.id || '').replace(/^http:/, 'https:'), lang: langOf(LN[r.language?.[0]?.slice(0, 3)], r.title || ''), exact: false, match: [r.title, r.description].flat().join(' '), archive: true, ...loose(r.date), type, source: 'Library of Congress', site: 'loc.gov', desc: (r.contributor || []).slice(0, 3).join(', ') });
      } catch (e) { err = e; }
      await sleep(3000);
    }
    if (!ok) throw err;
    return out;
  },
  async 'Internet Archive'() {
    const j = await get(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(`(title:(${PH.join(' OR ')}) OR description:(${PH.join(' OR ')}) OR subject:(${PH.join(' OR ')})) AND NOT collection:tvnews AND NOT collection:tvarchive`)}&fl[]=identifier&fl[]=title&fl[]=date&fl[]=creator&fl[]=mediatype&fl[]=language&fl[]=subject&rows=200&output=json`, 'json');
    // Yalnızca başlığında veya konu başlığında geçenler alınır, uzun açıklamalarda laf arasında geçenler değil
    return j.response.docs.map((d) => ({ title: strip([].concat(d.title)[0] || ''), url: `https://archive.org/details/${d.identifier}`, lang: langOf(String(d.language || '').slice(0, 3).toLowerCase(), String(d.title)), exact: false, match: [].concat(d.subject || []).join(' '), archive: true, ...loose(d.date), type: { texts: 'Kitap veya belge', image: 'Fotoğraf veya görsel', movies: 'Video', audio: 'Ses' }[d.mediatype] || 'Arşiv belgesi', source: 'Internet Archive', site: 'archive.org', desc: [].concat(d.creator || []).slice(0, 3).join(', ') }));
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
    const j = await get(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 450))}&langpair=${LN[lang] || 'en'}%7Ctr`, 'json', 1);
    return decode(j.matches?.find((m) => /^MT/.test(m['created-by']))?.translation || '') || null;
  } catch { return null; }
}
