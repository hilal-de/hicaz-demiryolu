// Haberlerin konuyla ilgisini, ülkesini, konusunu ve tekrarlarını belirler.
import { createHash } from 'node:crypto';

export const norm = (s = '') => s
  .toLocaleLowerCase('tr')
  .normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '').normalize('NFC')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ـ/g, '').replace(/[׳’‘`´]/g, "'").replace(/[\u05b0-\u05c7]/g, '')
  .replace(/ı/g, 'i').replace(/\s+/g, ' ').trim();

const DIRECT = [
  /hicaz\s*(ve bagdat\s*)?(demir\s?yol|tren|hatt)/,
  /(hejaz|hijaz|hedjaz|hidjaz)\s*(historic\s*)?(rail|train|line)/,
  /(سكة|سكك|خط|قطار|محطة)\s*(ال)?(حديد|حديدي|سكة)?\s*(قطار\s*)?(ال)?حجاز/,
  /(الخط|القطار|السكة|السكك|سكة|سكك|خطوط)\s*(ال)?(حديدية?\s*)?(ال)?حجازي/,
  /(hejaz|hijaz|hedjaz)\s*(jordan|ottoman)\s*rail/, /(jezreel|yizreel) valley (rail|train|line)/, /haifa\s*.{1,3}\s*der'?a+\s*(rail|line)/,
  /(sikk\S*|khatt\S*) .{0,30}hijaz/,
  /(kadem|kadam|qadam) (gar|istasyon|station)/, /محطة القدم/, /متحف .{0,30}القدم/,
  /hed(schas|jaz|jas|schaz)\s?-?\s?bahn/, /chemins? de fer (hamidie )?(du |de )?(hedjaz|hejaz|hijaz)/,
  /(רכבת|רכבות|מסילת|מסילה|קו|תחנת|תחנות)\s*(ה?רכבת\s*)?ה?חי?ג'?אז/, /(רכבת|מסילת|מסילה|תחנות רכבת) ה?עמק/,
];
const RAIL = /(demir\s?yol|\btren|\brayl|\brail|\btrains?\b|bahn(en|hof|linie|strecke)?\b|chemin|ferroviaire|سكة|سكك|قطار|حديدي|רכבת|רכבות|מסיל)/;
const PLACE = /(hicaz|hejaz|hijaz|hedjaz|حجاز|suriye|syria|سوري|urdun|jordan|الاردن|suudi|saudi|السعودي|turkiye|turkey|تركي|medine|medina|madinah|المدينه|المدينة|hedschas|filistin|palestin|فلسطين|حيفا|haifa|hayfa|syrien|jordanien|turkei|syrie|jordanie|turquie|arabie|ירדן|סוריה|טורקיה|סעודי|חיג'?אז|העמק|חיפה|בית שאן|צמח|כפר יהושע)/;

// exact: sorgu tam ifade araması mıydı (haber metninde geçiyor demektir)
// trust: kaynak künyede veya özette tam ifade aradı, yeniden süzmeye gerek yok
export function relevant(title, desc, exact, trust) {
  if (trust) return true;
  const t = norm(`${title} ${desc || ''}`);
  if (DIRECT.some((r) => r.test(t))) return true;
  return Boolean(exact) && RAIL.test(t) && PLACE.test(t);
}

const COUNTRY = {
  TR: /(turkiye|turkey|turkish|\bturk\b|ankara|istanbul|haydarpasa|uraloglu|tcdd|erdogan|turkei|turquie|turkisch|تركي|انقره|انقرة|اسطنبول|טורקי)/,
  SY: /(suriye|syria|\bsam\b|sam'|damascus|halep|aleppo|dera\b|dera'a|daraa|syrien|syrie|damas\b|damaskus|סורי|דמשק|سوري|دمشق|حلب|درعا)/,
  JO: /(urdun|jordan|amman|mafraq|mefrak|zarqa|aqaba|akabe|\bmaan\b|ma'an|ירדן|الاردن|اردني|عمان|المفرق|الزرقاء|العقبة|معان)/,
  SA: /(suudi|saudi|riyad|medine|medina|madinah|tebuk|tabuk|al-?ula|hegra|hedjaz station|arabie saoudite|סעודי|السعودي|الرياض|المدينة المنورة|تبوك|العلا)/,
  IL: /(israil|israel|haifa|hayfa|jezreel|yizreel|beit she'?an|tel aviv|tzemach|kfar yehoshua|اسرائيل|حيفا|ישראל|חיפה|בית שאן|העמק|צמח|אלרואי|כפר יהושע)/,
  PS: /(filistin|palestin|palastin|nablus|west bank|bati seria|gazze|\bgaza\b|tulkarm|فلسطين|نابلس|القدس|طولكرم|غزة|פלסטינ|שכם)/,
  LB: /(lubnan|lebanon|liban\b|beyrut|beirut|beyrouth|rayak|لبنان|بيروت|رياق|לבנון)/,
  DE: /(almanya|\balman|german|deutsch|המאה הגרמנ|المان|גרמנ)/,
  GB: /(ingiltere|ingiliz|british|britain|england|بريطاني|انجليز|בריט)/,
  FR: /(fransa\b|fransiz|\bfrench\b|\bfrance\b|francais|فرنس|צרפת)/,
};
export function countries(title, desc, url = '', lang = '') {
  const t = norm(`${title} ${desc || ''}`);
  let out = Object.keys(COUNTRY).filter((c) => COUNTRY[c].test(t));
  if (out.length) return out;
  const host = (() => { try { return new URL(url).hostname; } catch { return ''; } })();
  const tld = { tr: 'TR', sy: 'SY', jo: 'JO', sa: 'SA', il: 'IL', ps: 'PS', lb: 'LB' }[host.split('.').pop()];
  if (tld) return [tld];
  return lang === 'tr' ? ['TR'] : lang === 'he' ? ['IL'] : [];
}

const TOPIC = [
  ['bakanlik', /(bakanlig|bakani|\bbakan\b|ministry|minister|وزارة|وزير|משרד ה|\bשר ה|tcdd|genel mudurlug)/],
  ['fon', /(\bfon\b|fonu|butce|finans|yatirim|milyon|milyar|kredi|hibe|fund|budget|financ|invest|million|billion|loan|grant|تمويل|ميزاني|استثمار|مليون|مليار|منحة|قرض|ihale|tender|مناقصة|תקציב|מיליון|מיליארד|מכרז)/],
  ['turizm', /(turizm|turist|gezi|muze|festival|\botel|seferleri|touris|museum|visitor|tourism|سياح|متحف|رحلات|תייר|מוזיאון|סיור)/],
  ['egitim', /(mufredat|ders kitab|egitim|okul|universite|ogrenci|curricul|textbook|school|universit|student|منهاج|مناهج|كتاب مدرسي|جامعة|طلاب|مدرس|ספרי לימוד|תלמיד|חינוך)/],
  ['siyaset', /(anlasma|mutabakat|protokol|cumhurbaskan|disisleri|zirve|gorusme|isbirlig|agreement|memorandum|\bmou\b|president|summit|treaty|cooperation|\bdeal\b|\bpact\b|اتفاق|مذكرة|رئيس|قمة|تعاون|مباحثات|הסכם|מזכר|נשיא)/],
  ['miras', /(restor|renov|onarim|miras|\btarihi (gar|istasyon)|heritage|unesco|icomos|arkeoloj|archaeolog|archeolog|conserv|denkmal|kulturerbe|patrimoine|rehabilit|ترميم|تراث|اثار|يونسكو|שימור|מורשת|שיקום|שחזור|עתיקות)/],
  ['hafiza', /(hafiza|kimlik|anlati|temsil|abdulhami|osmanli miras|islam birlig|arap isyan|memory|identity|narrative|representation|abdul ?hami|pan-islam|arab revolt|lawrence|الذاكرة|هوية|عبد الحميد|الثورة العربية|لورنس|זיכרון|זהות|לורנס)/],
];
const OFFICIAL = /(^|\.)(gov|gob|gouv)\.[a-z]{2}$|(^|\.)gov\.il$|(^|\.)(sana\.sy|petra\.gov\.jo|spa\.gov\.sa|wafa\.ps|jhr\.gov\.jo|rail\.co\.il|sar\.com\.sa|tcdd\.gov\.tr|unesco\.org|worldbank\.org|europa\.eu|unescwa\.org|icomos\.org|iccrom\.org|isdb\.org)$/;
export const official = (site = '', source = '') => OFFICIAL.test(site) || /^(سانا|وكالة الانباء الاردنية|وكالة الأنباء السعودية|واس|وفا|Petra|SANA|Saudi Press Agency|WAFA)/i.test(source);

// Proje aşaması ve hangi hat olduğu yalnızca başlıktan tahmin edilir, uygulamada da öyle yazılır
const STAGE = [
  ['insaat', /(insaat(i|ina)? (basla|suru)|calismalar(i)? basla|temel(i)? at|onarim(i)? (basla|tamam)|construction (begin|began|start|under)|work (begins|began|starts)|reopen|yeniden acil|hizmete (gir|acil)|بدء (العمل|تنفيذ)|انطلاق اعمال|اعادة افتتاح|החלו העבודות|נחנך)/],
  ['finans', /((butce|finansman|kredi|hibe|fon).{0,30}(onay|ayril|saglan|imza)|(fund|loan|grant|financ).{0,30}(approv|secur|sign|award)|تمويل|منحة)/],
  ['anlasma', /(imzala|imza at|mutabakat|protokol|memorandum|\bmou\b|agreement|\bsign|abkommen|accord|مذكرة تفاهم|اتفاق|توقيع|توقع|הסכם|מזכר)/],
  ['plan', /(plan|proje|fizibilite|calisiliyor|hedef|gorus|teklif|feasib|propos|study|aims|talks|discuss|projet|دراسة|مشروع|خطة|يبحث|مباحثات|תוכנית|תכנית|פרויקט)/],
];
export const stage = (title) => { const t = norm(title); return STAGE.find(([, r]) => r.test(t))?.[0]; };
export function hat(title) {
  const t = norm(title);
  if (/(koridor|corridor|korridor|corridor|modern hi|modern he|yeni hicaz|hizli tren|high-speed|new (rail|line)|ممر|الربط السكك|جديد|מסדרון|korfez|gulf|الخليج)/.test(t)) return 'yeni';
  if (/(tarihi|muze|restor|onarim|istasyon|historic|museum|heritage|ottoman|osmanli|abdulhami|1900|1908|patrimoine|ترميم|متحف|تراث|تاريخ|عثماني|היסטורי|שימור|מורשת|מוזיאון)/.test(t)) return 'tarihi';
}
export function topics(title, desc) {
  const t = norm(`${title} ${desc || ''}`);
  const out = TOPIC.filter(([, r]) => r.test(t)).map(([k]) => k);
  return out.length ? out : ['haber'];
}

export const idOf = (s) => createHash('sha256').update(norm(s)).digest('hex').slice(0, 12);

const tokens = (s) => new Set(norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
export function similar(a, b) {
  const A = tokens(a), B = tokens(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n);
}
