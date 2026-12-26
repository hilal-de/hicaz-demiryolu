// Araştırma talimatındaki kategori, tematik kod, proje aşaması ve öncelik derecesi.
// Hepsi sözcük eşleşmesiyle verilir, yorum değildir. Yabancı metinde Türkçe çevirisine de bakılır.
import { norm, similar, direct } from './classify.mjs';

const text = (x) => norm([x.title, x.tr, x.abs, x.absTr, x.sum, x.sumTr, x.lib ? '' : x.desc, x.descTr, ...(x.q || []), ...(x.qTr || [])].filter(Boolean).join(' . '));
const head = (x) => norm([x.title, x.tr].filter(Boolean).join(' . '));

// Uygulamadaki adlar app/kod.js içindedir, anahtarlar aynı olmalı
const CODES = {
  A1: /\bhac(ci|i|c)?(\b|lar|ilar|cilar)|\bhajj?\b|pilgrim|\bumre/, A2: /islam birlig|muslumanlarin birlig|muslim unity|ittihad-i islam/, A3: /pan-?islam/, A4: /hilafet|halife|caliph/, A5: /dini dayanisma|muslumanlarin yardim|solidarity/, A6: /bagis|iane|donation|teberru/, A7: /kutsal (mekan|toprak|sehir)|haremeyn|holy (cit|place|land)/,
  B1: /abdulhami|abdul ?hami|abd ?ul-?hami/, B2: /osmanli (hakimiyet|yonetim|idare)|ottoman (rule|control|sovereign)/, B3: /merkezi(les|yet)|centrali[sz]/, B4: /devlet otorite|state authority|state power/, B5: /modernles|moderni[sz]ation/, B6: /emperyal|imperialis/, B7: /somurge|colonial/, B8: /arap milliyet|arab nationalis/, B9: /arap (isyan|ayaklan)|arab revolt|lawrence/, B10: /bagimsizlik|independence/, B11: /ulus devlet|nation-?(state|building)/,
  C1: /asker(i|ler)? (tasi|ulasim|sevk)|troop|military transport/, C2: /lojistik|logistic/, C3: /guvenlik|security/, C4: /(birinci|1\.) dunya savas|first world war|world war i\b|great war/, C5: /osmanli (asker|ordu)|ottoman (army|military)/,
  D1: /ticaret|\btrade|commerc/, D2: /ulasim|ulastirma|transport/, D3: /tarim|agricultur/, D4: /sehirles|kentles|urban/, D5: /kalkinma|development/, D6: /turizm|turist|touris/, D7: /koridor|corridor/, D8: /yatirim|finans|butce|kredi|hibe|invest|financ|funding/,
  E1: /osmanli (miras|yadigar|eser)|ottoman (heritage|legacy)/, E2: /(ulusal|milli) miras|national heritage/, E3: /ortak (kultur|miras)|shared heritage/, E4: /endustri(yel)? miras|industrial heritage/, E5: /mimari|architect/, E6: /toplumsal (hafiza|bellek)|social memory/, E7: /kolektif (hafiza|bellek)|collective memory/, E8: /nostalji|nostalgi/, E9: /muze|museum/, E10: /restor|onarim|renov/, E11: /unesco/, E12: /(miras|eser).{0,25}koru|koruma|conservation|preserv/,
  F1: /(ulusal|milli) kimlik|national identity/, F2: /tarih (egitim|ogretim|ders)|history (education|teaching)/, F3: /ders kita[bp]|textbook/, F9: /harita|\bmaps?\b|cartograph/, F10: /milli tarih|national (history|narrative)/,
  G1: /entegrasyon|integration/, G2: /is ?birlig|cooperation/, G3: /(ulasim|demiryolu) diplomasi|railway diplomacy/, G4: /modern hicaz|modern hejaz|yeni hicaz/, G5: /yeniden (canlan|diril|hayat|insa|faal)|ihya|reviv|rebuil|resurrect/, G6: /(demiryolu|ulasim|kalkinma|ticaret|yeni|kuzey-guney) (koridor|yolu proje)|rail(way)? corridor|demiryolu baglantisi/, G7: /(israil.{0,60}urdun|urdun.{0,60}israil|israel.{0,60}jordan|jordan.{0,60}israel)/, G8: /korfez.{0,60}(akdeniz|avrupa)|gulf.{0,60}(mediterranean|europe)/, G9: /strateji|jeopoliti|geopolit/,
  H1: /yizreel|jezreel|emek (demiryolu|tren)|vadi (demiryolu|tren)|רכבת העמק/, H2: /hayfa.{0,20}(dera|sam)|haifa.{0,20}(der|damasc)/, H4: /ingiliz manda|britanya manda|british mandate|\bmandate\b/, H6: /yahudi yerles|jewish settl|kibbu?tz/, H7: /nablus|tulkarm|cenin|jenin|filistin (sehir|koy|kasaba)/, H11: /sinir otesi|cross-border/,
};
const H_ONLY = (x) => x.countries.some((c) => c === 'IL' || c === 'PS');
export function codes(x) {
  const t = text(x), out = Object.keys(CODES).filter((k) => CODES[k].test(t));
  if (H_ONLY(x)) { if (/(tarihi|eski|ottoman|osmanli).{0,40}istasyon|historic.{0,20}station|תחנ/.test(t)) out.push('H5'); if (out.includes('E9')) out.push('H8'); if (/osmanli|ottoman|עות'?מאני/.test(t)) out.push('H3'); }
  return out;
}

export function category(x) {
  const t = head(x), all = text(x), ty = x.type || '';
  if (x.lib) {
    if (ty === 'Harita') return 'Tarihî harita';
    if (/^Fotoğraf/.test(ty)) return /karte|\bmap|harita|خريطة/.test(t) ? 'Tarihî harita' : 'Tarihî fotoğraf';
    if (ty === 'Tez') return /doktora|doctoral|phd/.test(all) ? 'Doktora tezi' : /yuksek lisans|master/.test(all) ? 'Yüksek lisans tezi' : 'Tez (düzeyi belirtilmemiş)';
    if (ty === 'Kitap bölümü') return 'Kitap bölümü';
    if (ty === 'Bildiri') return 'Bildiri ve konferans';
    if (ty === 'Kitap') return 'Akademik kitap';
    if (ty === 'Makale') return 'Akademik makale';
    if (x.topics[0] === 'arsiv') return ty === 'Video' || ty === 'Ses' ? 'Dijital koleksiyon' : 'Arşiv belgesi';
    return 'Diğer ilgili kaynaklar';
  }
  const R = [
    ['Ders kitabı', /ders kita[bp]|textbook|كتاب مدرسي|ספרי לימוד/], ['Öğretim programı', /mufredat|ogretim program|curricul|مناهج|منهاج/], ['UNESCO', /unesco|يونسكو/],
    ['Bildiri ve konferans', /sempozyum|konferans|symposium|conference|calistay|مؤتمر|ندوة/], ['Müze ve sergi', /muze|sergi|museum|exhibition|متحف|معرض|מוזיאון|תערוכה/],
    ['Restorasyon', /restor|onarim|renov|rehabilit|ترميم|תאהיל|שיקום|שחזור/], ['Fizibilite çalışması', /fizibilite|feasib|دراسة الجدوى/], ['İhale ve finansman', /ihale|finans|kredi|hibe|butce|tender|fund|financ|مناقصة|تمويل/],
    ['Uluslararası anlaşma', /imzala|mutabakat|protokol|anlasma|memorandum|agreement|مذكرة|اتفاق/], ['İnşaat ve altyapı', /insaat|temel at|ray dose|altyapi|construction|infrastructure|انشاء/],
    ['Diplomatik gelişme', /buyukelci|disisleri|cumhurbaskan|zirve|gorus(me|tu)|ambassador|foreign minister|president|summit|سفير|رئيس/], ['Kültürel miras', /miras|heritage|arkeoloj|تراث|اثار|מורשת|שימור/],
  ];
  return R.find(([, r]) => r.test(t))?.[0] || (x.topics.includes('resmi') ? 'Resmî açıklama' : 'Güncel gelişme');
}

// Başlıkta açıkça yazan en ileri aşama. "Başlayacak", "imzalanacak" gibi gelecek zamanlar gerçekleşmiş sayılmaz.
const PAST = '(?!\\w*(acak|ecek|masi|mesi|mak|mek))';
const STAGES = [
  [14, new RegExp(`(hizmete|sefere|ulasima|yeniden) ac(il|t)${PAST}|hizmete gir${PAST}|reopened|inaugurat`)], [13, /(deneme|test) (sefer|surus|ucus)|test run|trial run/], [12, /(insaat|calisma|yapim)\S* (suruyor|devam ediyor)|under construction/],
  [11, new RegExp(`(insaat|yapim|calisma)\\S* basla${PAST}|temeli? atil?di|construction (began|begins|started)`)], [10, /sozlesme(si|ler)? imzaland|contract (signed|awarded)/], [9, /ihale|tender/],
  [8, /(finansman|kredi|hibe|butce)\S* (onayland|saglandi|ayrildi)|(loan|funding|financing) (approved|secured)/], [7, /finansman|kredi|yatirim|financing|investment/], [6, /teknik proje|projelendir|etut|muhendislik|technical design/], [5, /fizibilite|feasib/],
  [4, new RegExp(`(mutabakat|protokol|anlasma|memorandum)\\S*.{0,30}imzala(n|d)${PAST}|memorandum|\\bmou\\b|mutabakat zapti`)], [3, /gorus(tu|uyor|me|uldu)|ele al(di|indi)|muzakere|buyukelci|talks|discuss|meets?\b/], [2, /bakan|cumhurbaskan|minister|president/], [1, /plan|proje|oneri|hedef|fikir|teklif|canlandir|proposal|revival|aims/],
];
export function stage14(x) {
  if (x.lib || !x.countries.length) return undefined;
  const t = norm(x.tr || x.title);
  if (!/demir ?yol|tren|\bhat|rail/.test(t) || /muze|sergi|umre|kitap|belgesel|temizl/.test(t)) return undefined;
  return STAGES.find(([, r]) => r.test(t))?.[0];
}
export function line(x) {
  const t = head(x);
  if (/koridor|corridor|modern hicaz|modern hejaz|yeni hicaz|hizli tren|high-speed|korfez|ممر|الربط السكك/.test(t)) return 'koridor';
  if (/restor|onarim|renov|ترميم|שימור|שיקום/.test(t)) return 'restorasyon';
  if (/yeniden (isle|acil|canlan|sefer|hayat|faal|diril)|ihya|reviv|reopen|resum|احياء/.test(t)) return 'isletme';
  if (/tarihi|osmanli|abdulhami|historic|ottoman|istasyon|تاريخ/.test(t)) return 'tarihi';
}

const FOUR = ['TR', 'SY', 'JO', 'SA'];
// Derece güvenilirliği değil, araştırma sorusuyla ilgiyi gösterir
export function stars(x) {
  const c = x.kod || [], four = x.countries.some((k) => FOUR.includes(k)), rep = c.filter((k) => /^[EF]/.test(k) || ['B1', 'B2', 'B9', 'A2', 'A3'].includes(k)), off = x.topics.includes('resmi');
  const early = x.prec !== 'yok' && x.date < '1930';
  if (['Ders kitabı', 'Öğretim programı'].includes(x.kat) || (x.lib && c.includes('F3'))) return [5, 'Ders kitabı veya öğretim programı'];
  if (x.lib && early) return [5, 'Demiryolunun kendi döneminden özgün belge'];
  if (off && four && rep.length) return [5, 'Dört temel ülkeden resmî kaynak, tarih anlatımı veya mirasla ilgili'];
  if (x.lib && x.topics[0] === 'akademik' && (rep.length || four)) return [4, 'Temsil, miras veya dört temel ülkeyle ilgili akademik yayın'];
  if (off) return [4, 'Güncel resmî açıklama'];
  if (['Tarihî harita', 'Arşiv belgesi'].includes(x.kat)) return [4, 'Arşiv kaynağı'];
  if (x.lib) return [3, 'Tarihsel arka plan için kaynak'];
  if (['Restorasyon', 'UNESCO', 'Kültürel miras'].includes(x.kat)) return [4, 'Kültürel miras gelişmesi'];
  if (rep.some((k) => !['E9'].includes(k))) return [3, 'Tarih anlatımı veya miras teması içeren haber'];
  if (x.stage14 >= 4) return [3, 'Projede somut aşama bildiren haber'];
  if (c.length || x.stage14 || direct(`${x.title} ${x.tr || ''}`)) return [2, 'Dolaylı ilişkili haber'];
  return [1, 'Tema kodu bulunamadı, arşiv için saklandı'];
}

// Çeviri ve sayfa okuma bittikten sonra çağrılır
export function code(x) {
  x.kod = codes(x); x.kat = category(x); x.stage14 = stage14(x); x.hat = line(x); delete x.stage;
  [x.yildiz, x.neden] = stars(x);
}
// Aynı gelişmenin önceki kayıtları
export function related(x, feed) {
  if (x.lib) return undefined;
  const t = Date.parse(x.date), a = x.tr || x.title;
  const l = feed.filter((y) => y !== x && !y.lib && y.no < x.no && Math.abs(Date.parse(y.date) - t) < 60 * 864e5).map((y) => [similar(a, y.tr || y.title), y.no]).filter(([s]) => s >= 0.4).sort((p, q) => q[0] - p[0]);
  return l.length ? l.slice(0, 2).map((k) => k[1]) : undefined;
}
