// Haberlerin konuyla ilgisini, ülkesini, konusunu ve tekrarlarını belirler.
import { createHash } from 'node:crypto';

export const norm = (s = '') => s
  .toLocaleLowerCase('tr')
  .normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670]/g, '').normalize('NFC')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ـ/g, '')
  .replace(/ı/g, 'i').replace(/\s+/g, ' ').trim();

const DIRECT = [
  /hicaz\s*(ve bagdat\s*)?(demir\s?yol|tren|hatt)/,
  /(hejaz|hijaz|hedjaz|hidjaz)\s*(historic\s*)?(rail|train|line)/,
  /(سكة|سكك|خط|قطار|محطة)\s*(ال)?(حديد|حديدي|سكة)?\s*(قطار\s*)?(ال)?حجاز/,
  /(الخط|القطار)\s*(الحديدي\s*)?الحجازي/,
];
const RAIL = /(demir\s?yol|tren|rayl|\brail|train|سكة|سكك|قطار|حديدي)/;
const PLACE = /(hicaz|hejaz|hijaz|hedjaz|حجاز|suriye|syria|سوري|urdun|jordan|الاردن|suudi|saudi|السعودي|turkiye|turkey|تركي|medine|medina|madinah|المدينه|المدينة)/;

// exact: sorgu tam ifade araması mıydı (haber metninde geçiyor demektir)
export function relevant(title, desc, exact) {
  const t = norm(`${title} ${desc || ''}`);
  if (DIRECT.some((r) => r.test(t))) return true;
  return Boolean(exact) && RAIL.test(t) && PLACE.test(t);
}

const COUNTRY = {
  TR: /(turkiye|turkey|turkish|\bturk\b|ankara|istanbul|haydarpasa|uraloglu|tcdd|erdogan|تركي|انقره|انقرة|اسطنبول)/,
  SY: /(suriye|syria|\bsam\b|sam'|damascus|halep|aleppo|dera\b|daraa|سوري|دمشق|حلب|درعا)/,
  JO: /(urdun|jordan|amman|mafraq|mefrak|zarqa|aqaba|akabe|الاردن|اردني|عمان|المفرق|الزرقاء|العقبة|معان)/,
  SA: /(suudi|saudi|riyad|medine|medina|madinah|tebuk|tabuk|al-?ula|hegra|السعودي|الرياض|المدينة المنورة|تبوك|العلا)/,
};
export function countries(title, desc, url = '', lang = '') {
  const t = norm(`${title} ${desc || ''}`);
  const out = Object.keys(COUNTRY).filter((c) => COUNTRY[c].test(t));
  if (out.length) return out;
  const host = (() => { try { return new URL(url).hostname; } catch { return ''; } })();
  const tld = { tr: 'TR', sy: 'SY', jo: 'JO', sa: 'SA' }[host.split('.').pop()];
  if (tld) return [tld];
  return lang === 'tr' ? ['TR'] : [];
}

const TOPIC = [
  ['bakanlik', /(bakanlig|bakani|\bbakan\b|ministry|minister|وزارة|وزير|tcdd|genel mudurlug)/],
  ['fon', /(\bfon\b|fonu|butce|finans|yatirim|milyon|milyar|kredi|hibe|fund|budget|financ|invest|million|billion|loan|grant|تمويل|ميزاني|استثمار|مليون|مليار|منحة|قرض)/],
  ['turizm', /(turizm|turist|gezi|muze|festival|\botel|seferleri|touris|museum|heritage|visitor|سياح|متحف|تراث|رحلات)/],
  ['egitim', /(mufredat|ders kitab|egitim|okul|universite|ogrenci|curricul|textbook|school|universit|student|منهاج|مناهج|كتاب مدرسي|جامعة|طلاب|مدرس)/],
  ['siyaset', /(anlasma|mutabakat|protokol|cumhurbaskan|disisleri|zirve|gorusme|isbirlig|agreement|memorandum|\bmou\b|president|summit|treaty|cooperation|\bdeal\b|\bpact\b|اتفاق|مذكرة|رئيس|قمة|تعاون|مباحثات)/],
];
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
