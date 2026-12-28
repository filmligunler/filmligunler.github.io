// Grubun ayarları. Puan ölçeğini buradan değiştirebilirsin.
export const CONFIG = {
  groupName: 'Filmligünler',
  // Bu iki değer gizli değildir; verileri veritabanındaki kurallar korur.
  supabaseUrl: 'https://vcldwqyupokgnmnjrxoi.supabase.co',
  supabaseKey: 'sb_publishable_N4dD_S5GZLlV7K7knk8A3Q_tFY7WyF2',

  // Puan ölçeği değişirse supabase/kurulum.sql içindeki sınırlar da değişmeli.
  scoreMin: 1,
  scoreMax: 10,
  scoreStep: 0.1,        // 7,3 gibi puanlar; 0.5 yaparsan yalnızca buçuklu, 1 yaparsan tam puan
  imdbBeforeResults: true, // false yaparsan IMDb puanı sonuçlar açılana kadar gizlenir
  resultsHours: 24,      // biten filmin sonuçları ana sayfada kaç saat üst sırada dursun
};
