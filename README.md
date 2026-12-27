# Filmligünler

Haftalık film grubunun ortak uygulaması. Ana ekrana eklenebilen web uygulaması (PWA); derleme adımı yok.

Veriler Supabase'de ortak durur.

- Veritabanını kurmak: `supabase/kurulum.sql` dosyasının tamamını Supabase SQL Editor'da çalıştır. Sonda çıkan kurulum koduyla uygulamaya ilk katılan kişi moderatör olur; kod bir kez geçerlidir.
- Bilgisayarda açmak: `node tools/serve.mjs`, sonra http://localhost:5173
- Örnek verili deneme: http://localhost:5173/?ornek (yalnızca o cihazda; üyelerin PIN'i `1234`)
- Ayarlar: `js/config.js`. Puan ölçeği değişirse `kurulum.sql` içindeki sınırlar da değişmeli.
- Veri katmanı: `js/store-supabase.js` (gerçek), `js/store-demo.js` (örnek)

## Kurallar
- Puan ve yorumlar sonuç zamanına kadar gizlidir (moderatörden de). Yalnızca kimin puan verdiği görünür.
- Sonuçlar açılınca verilmiş puan değişmez; vermemiş olan sonradan bir kez ekleyebilir.
- Sıradaki filmleri açıklanana kadar yalnızca moderatör görür.
- Gruptan çıkan üyenin eski puanları arşivde kalır.

## Güvenlik
- Tablolar dışarıya kapalıdır; uygulama yalnızca `fg_*` fonksiyonlarını çağırır, kurallar sunucuda uygulanır.
- PIN'ler özetlenmiş saklanır. 5 yanlış denemeden sonra giriş 15 dakika kilitlenir, süre her yanlışta ikiye katlanır. Moderatör PIN sıfırlayınca kilit kalkar.
- Depoya gizli anahtar (`sb_secret_...`, `service_role`) ya da veritabanı şifresi konmaz.
