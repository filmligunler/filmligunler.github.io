# Filmligünler

Haftalık film grubunun ortak uygulaması. Ana ekrana eklenebilen web uygulaması (PWA); derleme adımı yok.

Veriler Supabase'de ortak durur.

- Veritabanını kurmak: `supabase/kurulum.sql` dosyasının tamamını Supabase SQL Editor'da çalıştır, ardından üyeleri yükleyen `ozel/uyeler.sql`. `ozel/` klasörü isimler ve çizimler içerdiği için depoya girmez.
- Bilgisayarda açmak: `node tools/serve.mjs`, sonra http://localhost:5173
- Örnek verili deneme: http://localhost:5173/?ornek (yalnızca o cihazda)
- Ayarlar: `js/config.js`. Puan ölçeği değişirse `kurulum.sql` içindeki sınırlar da değişmeli.
- Veri katmanı: `js/store-supabase.js` (gerçek), `js/store-demo.js` (örnek)

## Kurallar
- Her filmin yorumlama günü ve saat aralığı vardır; isteğe bağlıdır, boşsa "Belli değil" yazar.
- Haftanın filmine her an puan ve yorum girilir; aralık başlayana kadar gizlidir (başkandan da). Yalnızca kimin puan verdiği görünür.
- Aralık başlayınca puanlar herkese açılır; verilmiş puan değişmez, vermemiş olan bir kez ekleyebilir. Aralık bitince sıradaki film haftanın filmi olur.
- Bitiş saati yazılmazsa film, başlangıçtan bir gün sonra arşive geçer. Başkan isterse puanlamanın sessizce kapanacağı bir zaman da koyar.
- Haftanın filminde anket kartı vardır: İzleyeceğim, İzlemeyeceğim, İzledim. Puan ve yorum yalnızca "İzleyeceğim" işaretliyken açılır. "İzledim" semboliktir, profile film eklemez. İşaretleri herkes görür, kaldırılabilir. "İzleyeceğim" diyen ilk boş koltuğa oturur ya da istediği boş koltuğa dokunur.
- Sıradaki filmleri herkes görür. Sıra tarihe göredir; tarihi olmayanlar eklenme sırasını korur.
- Uygulamadan önce izlenmiş filmleri ve puanlarını başkan girer. Geçmiş filmlerde üyelerin puan ve yorumlarını düzeltebilir, onlar adına ekleyebilir; süren filme dokunamaz.
- Pasif yapılan üye grupta görünmez ve giriş yapamaz; puanları ve yorumları filmlerde kalır.

## Bildirimler
- `supabase/functions/bildirim/index.ts`, Edge Functions'ta "bildirim" adıyla yayınlanır; Verify JWT kapalı olmalı, gizli ayar gerekmez.
- Veritabanı dakikada bir bakar (`fg.push_tick`, Türkiye saati):
  - Pazartesi 10.00: haftanın filmi, herkese. Sonradan eklenen film hemen duyurulur; gelecek haftanın filmi kendi pazartesisini bekler.
  - Pazar 10.00: "izlemek için son gün", yalnızca "İzleyeceğim" deyip henüz puan vermemiş olanlara.
  - Duyuru herkese; yıldız kazanınca ve kaybedince yalnızca o üyeye.

## Güvenlik
- Tablolar dışarıya kapalıdır; uygulama yalnızca `fg_*` fonksiyonlarını çağırır, kurallar sunucuda uygulanır.
- Giriş, davet linki (içindeki kod) ve isim soyisimle yapılır; PIN yoktur. Linki bilen biri herhangi bir üyenin adıyla girebilir; grubun bilinçli tercihidir.
- Depoya gizli anahtar (`sb_secret_...`, `service_role`) ya da veritabanı şifresi konmaz.
