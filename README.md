# Filmligünler

Haftalık film grubunun ortak uygulaması. Ana ekrana eklenebilen web uygulaması (PWA); derleme adımı yok.

Veriler Supabase'de ortak durur.

- Veritabanını kurmak: `supabase/kurulum.sql` dosyasının tamamını Supabase SQL Editor'da çalıştır, ardından üyeleri yükleyen `ozel/uyeler.sql`. `ozel/` klasörü isimler ve çizimler içerdiği için depoya girmez.
- Bilgisayarda açmak: `node tools/serve.mjs`, sonra http://localhost:5173
- Örnek verili deneme: http://localhost:5173/?ornek (yalnızca o cihazda)
- Ayarlar: `js/config.js`. Puan ölçeği değişirse `kurulum.sql` içindeki sınırlar da değişmeli.
- Veri katmanı: `js/store-supabase.js` (gerçek), `js/store-demo.js` (örnek)

## Kurallar
- Puan ve yorumlar sonuç zamanına kadar gizlidir (moderatörden de). Yalnızca kimin puan verdiği görünür.
- Sonuçlar açılınca verilmiş puan değişmez; vermemiş olan sonradan bir kez ekleyebilir.
- Sıradaki filmleri açıklanana kadar yalnızca moderatör görür.
- Uygulamadan önce izlenmiş filmleri ve puanlarını moderatör girer ve düzeltir; uygulamada oylanan filmlerin puanlarına dokunamaz.
- Gruptan çıkan üyenin eski puanları arşivde kalır.

## Güvenlik
- Tablolar dışarıya kapalıdır; uygulama yalnızca `fg_*` fonksiyonlarını çağırır, kurallar sunucuda uygulanır.
- Giriş, davet linki (içindeki kod) ve isim soyisimle yapılır; PIN yoktur. Linki bilen biri herhangi bir üyenin adıyla girebilir; grubun bilinçli tercihidir.
- Depoya gizli anahtar (`sb_secret_...`, `service_role`) ya da veritabanı şifresi konmaz.
