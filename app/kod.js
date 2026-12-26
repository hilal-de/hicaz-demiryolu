// Araştırma talimatındaki tematik kodlar, proje aşamaları ve hat türleri. Anahtarlar bot/code.mjs ile aynıdır.
export const GROUP = { A: 'Dinî anlatım', B: 'Siyasî anlatım', C: 'Askerî anlatım', D: 'Ekonomik anlatım', E: 'Kültürel miras anlatımı', F: 'Eğitim ve resmî tarih', G: 'Güncel ihya ve jeopolitik', H: 'İsrail ve Filistin bağlamı' };
export const KOD = {
  A1: 'Hac ulaşımı', A2: 'İslam birliği', A3: 'Panislamizm', A4: 'Hilafet', A5: 'Dinî dayanışma', A6: 'Müslümanların bağışları', A7: 'Kutsal mekânlara ulaşım',
  B1: 'II. Abdülhamid', B2: 'Osmanlı hâkimiyeti', B3: 'Merkezileşme', B4: 'Devlet otoritesi', B5: 'Osmanlı modernleşmesi', B6: 'Emperyalizm', B7: 'Sömürgecilik', B8: 'Arap milliyetçiliği', B9: 'Arap İsyanı', B10: 'Ulusal bağımsızlık', B11: 'Ulus devlet inşası',
  C1: 'Askerî ulaşım', C2: 'Lojistik', C3: 'Güvenlik', C4: 'Birinci Dünya Savaşı', C5: 'Osmanlı askerî politikaları',
  D1: 'Ticaret', D2: 'Ulaşım', D3: 'Tarım', D4: 'Şehirleşme', D5: 'Bölgesel kalkınma', D6: 'Turizm', D7: 'Uluslararası ticaret koridorları', D8: 'Yatırım ve finansman',
  E1: 'Osmanlı mirası', E2: 'Ulusal miras', E3: 'Ortak kültürel miras', E4: 'Endüstriyel miras', E5: 'Mimari miras', E6: 'Toplumsal hafıza', E7: 'Kolektif hafıza', E8: 'Nostalji', E9: 'Müzecilik', E10: 'Restorasyon', E11: 'UNESCO', E12: 'Tarihî mirasın korunması',
  F1: 'Ulusal kimlik', F2: 'Tarih eğitimi', F3: 'Ders kitaplarında temsil', F9: 'Tarihî haritalar ve görseller', F10: 'Millî tarih inşası',
  G1: 'Bölgesel entegrasyon', G2: 'Uluslararası iş birliği', G3: 'Ulaşım diplomasisi', G4: 'Modern Hicaz Demiryolu', G5: 'Tarihî hattın canlandırılması', G6: 'Yeni demiryolu koridorları', G7: 'İsrail–Ürdün bağlantısı', G8: 'Körfez–Akdeniz bağlantıları', G9: 'Ekonomik ve stratejik işlevler',
  H1: 'Yizreel Vadisi Demiryolu', H2: 'Hayfa–Dera hattı', H3: 'Osmanlı demiryolu mirası', H4: 'Britanya Mandası dönemi', H5: 'Tarihî istasyonlar', H6: 'Yahudi yerleşim tarihi', H7: 'Filistin şehirleri', H8: 'Demiryolu müzeleri', H11: 'Sınır ötesi ulaşım projeleri',
};
export const ASAMA = ['', 'Fikir veya öneri', 'Siyasî açıklama', 'Diplomatik görüşme', 'Mutabakat zaptı', 'Fizibilite çalışması', 'Teknik proje hazırlığı', 'Finansman görüşmesi', 'Finansman onayı', 'İhale', 'Sözleşme', 'İnşaat başlangıcı', 'İnşaatın devam etmesi', 'Deneme seferi', 'Hizmete açılması'];
export const HAT = { tarihi: 'Tarihî hat', restorasyon: 'Tarihî hattın restorasyonu', isletme: 'Tarihî hattın yeniden işletilmesi', koridor: 'Yeni uluslararası koridor' };

// Chicago 17, kaynakça biçimi. Eksik alan yazılmaz.
const invert = (s) => {
  const l = String(s || '').split(', ').filter(Boolean);
  if (!l.length) return '';
  if (l.every((n) => !n.includes(' ')) || !/^[\p{Script=Latin}\s.'’-]+$/u.test(l[0]) || !l[0].includes(' ')) return s;
  const w = l[0].split(' '), first = `${w.pop()}, ${w.join(' ')}`;
  return l.length === 1 ? first : l.length > 3 ? `${first} vd.` : `${[first, ...l.slice(1, -1)].join(', ')} ve ${l.at(-1)}`;
};
const dot = (s) => (s ? (/[.?!]$/.test(s) ? s : `${s}.`) : '');
export function chicago(x, longDate) {
  const year = x.prec === 'yok' ? 't.y.' : x.date.slice(0, 4), b = x.bib || {}, end = x.doi ? `https://doi.org/${x.doi}` : x.url, T = `“${/[.?!]$/.test(x.title) ? x.title : `${x.title}.`}”`;
  const who = x.lib ? dot(x.site === 'd-nb.info' ? x.desc : invert(x.desc)) : dot(x.au && x.au !== x.source ? invert(x.au) : '');
  const out = !x.lib ? [who, T, `${x.source}, ${longDate}.`]
    : x.type === 'Kitap' ? [who, dot(x.title), `${x.source}, ${year}.`]
      : x.type === 'Kitap bölümü' ? [who, T, `İçinde ${x.source}${b.p ? `, ${b.p}` : ''}. ${year}.`]
        : x.type === 'Tez' ? [who, T, `Tez, ${x.source}, ${year}.`]
          : x.type === 'Makale' ? [who, T, `${x.source}${b.v ? ` ${b.v}` : ''}${b.n ? `, no. ${b.n}` : ''} (${year})${b.p ? `: ${b.p}` : ''}.`]
            : [who, T, `${x.source}, ${year}.`];
  return [...out, end].filter(Boolean).join(' ');
}
