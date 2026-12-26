# Hicaz Demiryolu

Türkiye, Suriye, Ürdün ve Suudi Arabistan'daki Hicaz Demiryolu gelişmelerini izleyen, ana ekrana eklenebilen web uygulaması.

- `app/`: uygulamanın kendisi. Ders kitabı kayıtları `books.enc` içinde şifrelidir, yalnızca kurulum linkiyle açılır. Kişisel notlar telefondan çıkmaz.
- `bot/`: kaynakları tarayan, çeviren ve bildirim gönderen betik. `npm test` ile denenir.
- `app/kod.js`: tematik kodların, proje aşamalarının ve hat türlerinin adları, Chicago 17 künyesi.
- `bot/read.mjs` haberin özgün sayfasını açar, `bot/code.mjs` kategori, kod, aşama ve önem derecesini verir.
- `.github/workflows/tara.yml`: yaklaşık saatte bir tarar, arşive kaydeder, siteyi yayınlar.
- `store/`: şifreli bildirim abonelikleri ve tarama durumu.

`APP_KEYS` adlı Actions secret'ı bildirim anahtarlarını taşır. Yoksa tarama çalışır ama bildirim gitmez.

Fotoğraflar Wikimedia Commons'tandır. Sahipleri ve lisansları uygulamada her fotoğrafın altında yazar. Yazı tipi Barlow Condensed (SIL OFL). Harita verisi Natural Earth.
