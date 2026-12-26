import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto as wc } from 'node:crypto';
import { relevant, countries, topics } from './classify.mjs';
import { parseRss } from './sources.mjs';
import { merge, worthPush, eveningMessage, istanbul, due } from './run.mjs';
import { unseal, validSub, collect } from './push.mjs';
import { quotes, fixDate, author, summary } from './read.mjs';
import { code } from './code.mjs';
import { seal } from '../app/seal.js';

const NOW = Date.parse('2026-12-24T12:00:00Z');
const item = (o) => ({ title: 'Hicaz Demiryolu yeniden canlanıyor', url: 'https://a.tr/1', source: 'A', lang: 'tr', exact: true, date: '2026-12-24T10:00:00Z', ...o });

test('ilgili ve ilgisiz başlıkları ayırır', () => {
  for (const t of ['HİCAZ DEMİRYOLU için imzalar atıldı', 'Hicaz Demir Yolu Müzesi açıldı', 'Hejaz Railway revival gains pace', 'Historic Hijaz railway station reopens', 'إحياء سكة حديد الحجاز بين الأردن وسوريا', 'الخط الحديدي الحجازي الأردني ينظم رحلات سياحية', 'قطار الحجاز يعود'])
    assert.ok(relevant(t, '', false), t);
  for (const t of ['Hicaz mutfağından tarifler', 'Hicaz makamında konser', 'طقس الحجاز اليوم', 'London train strike']) assert.ok(!relevant(t, '', false), t);
  assert.ok(relevant('Türkiye-Suriye demiryolu hattı için protokol', '', true));
  assert.ok(!relevant('Osmanlı tarihinde bugün', '', true));
});
test('ülke ve konu etiketleri', () => {
  assert.deepEqual(countries('وزارة النقل الأردنية وسوريا', ''), ['SY', 'JO']);
  assert.deepEqual(countries('Hicaz Demiryolu', '', 'https://x.com.tr/a', 'tr'), ['TR']);
  assert.ok(topics('Ulaştırma Bakanı: 30 milyon dolar bütçe ayrıldı').includes('bakanlik'));
  assert.ok(topics('Ulaştırma Bakanı: 30 milyon dolar bütçe ayrıldı').includes('fon'));
  assert.deepEqual(topics('Hicaz Demiryolu'), ['haber']);
  assert.ok(topics('رحلات سياحية').includes('turizm'));
});
test('RSS okur', () => {
  const [r] = parseRss('<rss><item><title>A &amp; B &#39;x&#39; - AA</title><link>https://n/1?a=1&amp;b=2</link><pubDate>Thu, 24 Dec 2026 10:00:00 GMT</pubDate><description>&lt;a href="x"&gt;m&lt;/a&gt;</description><source url="x">AA</source></item></rss>');
  assert.deepEqual([r.title, r.url, r.desc, r.source], ["A & B 'x' - AA", 'https://n/1?a=1&b=2', 'm', 'AA']);
});
test('tekrarları birleştirir, arşivi silmez', () => {
  const feed = [];
  assert.equal(merge(feed, [item(), item({ url: 'https://b.tr/2', source: 'B', title: 'Hicaz Demiryolu yeniden canlanıyor!' })], NOW).length, 1);
  assert.equal(merge(feed, [item({ url: 'https://c.tr/3', source: 'C', title: 'Tarihi Hicaz Demiryolu yeniden canlanıyor' })], NOW).length, 0);
  assert.equal(feed[0].also.length, 2);
  assert.equal(merge(feed, [item(), item({ url: 'https://c.tr/3', source: 'C', title: 'Tarihi Hicaz Demiryolu yeniden canlanıyor' })], NOW).length, 0);
  assert.equal(feed[0].also.length, 2);
  assert.equal(merge(feed, [item({ url: 'javascript:alert(1)', title: 'Hicaz Demiryolu kötü link' })], NOW).length, 0);
  assert.equal(merge(feed, [item({ url: 'https://d.tr/9', title: 'Hicaz Demiryolu müzesinde sergi', date: '2025-01-01' })], NOW).length, 1);
  assert.equal(feed.length, 2);
  assert.ok(!worthPush(feed[1], NOW)); assert.ok(worthPush(feed[0], NOW));
});
test('akşam mesajı', () => {
  const ist = { day: '2026-12-24', hour: 21 };
  assert.equal(eveningMessage({ okDay: ist.day }, [], { ...ist, hour: 20 }), null);
  assert.equal(eveningMessage({ okDay: ist.day }, [], ist), null);
  assert.equal(eveningMessage({ okDay: 'dün' }, [], ist).kind, 'hata');
  const bul = [{ title: 'A', found: '2026-12-24T09:00:00Z' }, { title: 'B', found: '2026-12-23T09:00:00Z' }];
  assert.equal(eveningMessage({ okDay: ist.day }, bul, ist).title, 'Günlük rapor hazır, 1 yeni kayıt');
  assert.equal(eveningMessage({ okDay: ist.day, evening: ist.day }, bul, ist), null);
  assert.equal(eveningMessage({ okDay: ist.day, evening: ist.day }, [], ist), null);
  assert.deepEqual(istanbul(new Date('2026-12-24T18:07:00Z')), ist);
});
test('abonelik telefonda şifrelenir, yalnızca özel anahtarla açılır', async () => {
  const gen = () => wc.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
  const kp = await gen(), other = await gen();
  const pub = Buffer.from(await wc.subtle.exportKey('raw', kp.publicKey)).toString('base64url');
  const sub = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'x', auth: 'y' } };
  const s = await seal(sub, pub);
  assert.ok(s.length < 4000 && !s.includes('apple'));
  assert.deepEqual(await unseal(s, await wc.subtle.exportKey('jwk', kp.privateKey)), sub);
  await assert.rejects(unseal(s, await wc.subtle.exportKey('jwk', other.privateKey)));
  assert.ok(validSub(sub)); assert.ok(!validSub({ ...sub, endpoint: 'https://evil.example/x' }));
});
test('makale kaynakları 6 saatte bir, haberler her seferinde sorulur', () => {
  const ago = (h) => new Date(NOW - h * 36e5).toISOString();
  assert.ok(due('Google Haberler', ago(0.1), NOW)); assert.ok(due('OpenAlex', undefined, NOW));
  assert.ok(!due('OpenAlex', ago(2), NOW)); assert.ok(due('OpenAlex', ago(7), NOW));
});
test('elden gelen kayıt kodu eklenir, tekrarı ve bozuk kod eklenmez', async () => {
  const kp = await wc.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
  const pub = Buffer.from(await wc.subtle.exportKey('raw', kp.publicKey)).toString('base64url'), jwk = await wc.subtle.exportKey('jwk', kp.privateKey);
  const code = await seal({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'a', auth: 'b' } }, pub), subs = [];
  assert.equal((await collect({ topic: 'x', relays: [] }, subs, jwk, [code, code, 'bozuk'])).length, 1);
  assert.equal(subs.length, 1);
});
test('yeni diller ve ülkeler', () => {
  for (const x of ["הרכבת החיג׳אזית חוזרת", 'רכבת העמק בכפר יהושע', 'Die Hedschasbahn in Jordanien', 'Le chemin de fer du Hedjaz', 'Jezreel Valley Railway', 'السكة الحديدية الحجازية']) assert.ok(relevant(x, '', false), x);
  assert.ok(!relevant('Chinese Film Nights Begin in Jeddah to Strengthen Saudi-China Cultural Exchange', '', true));
  assert.deepEqual(countries('רכבת העמק: חיבור לירדן', ''), ['JO', 'IL']);
  assert.deepEqual(countries('Nablus ve Beyrut hattı', ''), ['PS', 'LB']);
});
test('tarihsiz arşiv kaydı en sona gider, aynı DOI bir kez girer', () => {
  const feed = [], a = { url: 'https://archive.org/a', source: 'IA', lang: 'en', archive: true, trust: true };
  merge(feed, [{ ...a, title: 'Hejaz Railway album', date: '', prec: 'yok' }, { ...a, url: 'https://x/1', title: 'Die Hedschasbahn', lang: 'de', date: '1906-01-01', prec: 'y' },
    { ...item({}), title: 'A study of rails', academic: true, trust: true, doi: '10.1/a', url: 'https://doi.org/10.1/a', date: '2020-01-01' }, { ...item({}), title: 'Rails, a study', academic: true, trust: true, doi: '10.1/a', url: 'https://b/2', date: '2020-01-01', abs: 'Özet' }], NOW);
  assert.equal(feed.length, 3); assert.equal(feed[2].prec, 'yok'); assert.equal(feed[0].abs, 'Özet'); assert.ok(!worthPush(feed[1], NOW));
});
test('sayfadan alıntı ve eski tarih', () => {
  assert.deepEqual(quotes(['Bugün hava güzel ve bu cümle demiryolundan hiç söz etmiyor. Hicaz Demiryolu 1908 yılında Medine istasyonuna kadar ulaştı.']), ['Hicaz Demiryolu 1908 yılında Medine istasyonuna kadar ulaştı.']);
  const x = { date: '2026-12-23T00:00:00Z' };
  assert.ok(fixDate(x, '2020-03-17T10:00:00Z', NOW)); assert.equal(x.date.slice(0, 10), '2020-03-17');
  assert.ok(!fixDate({ date: '2026-12-23T00:00:00Z' }, '2026-12-22T12:00:00Z', NOW)); assert.ok(!fixDate({ date: '2026-12-23T00:00:00Z' }, 'bozuk', NOW));
});
test('kod, aşama ve derece', () => {
  const x = (title, o) => { const r = { title, lang: 'tr', countries: ['TR'], topics: ['haber'], date: '2026-12-01T00:00:00Z', ...o }; code(r); return r; };
  assert.equal(x('Hicaz Demiryolu için mutabakat zaptı imzalandı').stage14, 4);
  assert.notEqual(x('Hicaz Demiryolu inşaatı 2027 yılında başlayacak').stage14, 11);
  assert.equal(x('Hicaz Demiryolu hattında inşaat başladı').stage14, 11);
  assert.equal(x('Hicaz Demiryolu yeniden hizmete açılacak').stage14 === 14, false);
  assert.deepEqual(x('II. Abdülhamid ve hacıların Hicaz Demiryolu').kod.slice(0, 2), ['A1', 'B1']);
  assert.equal(x('Hicaz Demiryolu ders kitaplarında').yildiz, 5);
  assert.equal(x('Die Hedschasbahn', { lib: true, type: 'Kitap', date: '1906-01-01', prec: 'y', topics: ['arsiv'] }).yildiz, 5);
});

test('yazar ve özet temizliği', () => {
  assert.equal(author('Halis Akyıldız, Muhammed Kılıç'), 'Halis Akyıldız, Muhammed Kılıç');
  for (const s of ['Yeni Şafak Gazetecilik A.Ş.', 'Daily Sabah with AA', 'Haber Merkezi', 'الهيئة الوطنية للإعلام', 'مكة\nالرياض', 'İHA']) assert.equal(author(s), '');
  assert.match(summary('Resmî haber ajansı, ülkenin tek güvenilir haber kaynağıdır ve her yerdedir.', ['Bakan, Hicaz Demiryolu yönetim kurulu toplantısına başkanlık etti ve konuştu.']), /^Bakan/);
});
