// Küçük yardımcılar: metin güvenliği, tarih, puan biçimi, ikonlar, çizim afişler.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Biçimleyiciler bir kez kurulur; her yazıda yeniden kurmak kalabalık arşivi yavaşlatıyordu.
const digits = o => { const f = new Intl.NumberFormat('tr-TR', o); return n => f.format(n); };
const dates = o => { const f = new Intl.DateTimeFormat('tr-TR', o); return iso => f.format(new Date(iso)); };
export const num = digits({ maximumFractionDigits: 1 });
export const avg = digits({ minimumFractionDigits: 1, maximumFractionDigits: 1 });
const shortDay = dates({ day: 'numeric', month: 'long' }), longDay = dates({ day: 'numeric', month: 'long', year: 'numeric' });
// Bu yıldan önceki tarihlerde yıl da yazılır.
export const day = iso => (new Date(iso).getFullYear() === new Date().getFullYear() ? shortDay : longDay)(iso);
export const clock = dates({ hour: '2-digit', minute: '2-digit' });
export const weekday = dates({ weekday: 'long', day: 'numeric', month: 'long' });
export const when = dates({ weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
export const localInput = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);

const paths = {
  film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 5v14M16 5v14M3 12h5M16 12h5"/>',
  arsiv: '<path d="M4 8h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM3 4h18v4H3zM10 12h4"/>',
  yildiz: '<path d="m12 3 2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.200l-5.6 3.1 1.2-6.300L3 9.600l6.3-.8z"/>',
  grup: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M16 4.800a3.5 3.5 0 0 1 0 6.400M18 14.500c2.2.8 3.5 2.7 3.5 5.5"/>',
  profil: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.3-4 3.4-6 7.5-6s7.2 2 7.5 6"/>',
  yonet: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.5"/><circle cx="8" cy="17" r="2.5"/>',
  kalem: '<path d="m5 19 1-4L16.500 4.500a2.100 2.100 0 0 1 3 3L9 18zM14.500 6.500l3 3"/>',
  geri: '<path d="m15 5-7 7 7 7"/>',
  ileri: '<path d="m9 5 7 7-7 7"/>',
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${paths[n]}</svg>`;

// Afiş yüklenmemiş filmler için: isimden türeyen, hep aynı çıkan çizim.
const tones = [['#f6b23c', '#d8452e', '#5b1430'], ['#8fd0d6', '#24738a', '#0d2c45'], ['#f3c9b4', '#c65b4c', '#3e1c3a'], ['#dfe3b0', '#7d9a58', '#20402f'], ['#c7b9ec', '#6b52a8', '#231a4b'], ['#ffd65c', '#e67f2f', '#2b2340']];
const scenes = [
  ([a, b, c]) => `<circle cx="138" cy="92" r="42" fill="#fff" opacity=".85"/><path d="M0 170q50-60 105-18t95-24v172H0z" fill="${b}"/><path d="M0 222q60-46 112-12t88-10v100H0z" fill="${c}"/>`,
  ([a, b, c]) => `<path d="M0 130h200v170H0z" fill="${b}"/><path d="M92 130h16l70 170H22z" fill="${c}"/><path d="M99 146h2l2 24h-6zM97 186h6l3 34h-12zM93 238h14l5 62H88z" fill="${a}"/><circle cx="52" cy="82" r="26" fill="#fff" opacity=".85"/>`,
  ([a, b, c]) => `<path d="M0 0h200v300H0z" fill="${b}"/><path d="M48 44h104v140H48z" fill="${a}"/><path d="M100 44v140M48 112h104" stroke="${c}" stroke-width="7"/><circle cx="126" cy="80" r="15" fill="#fff"/><path d="M0 214h200v86H0z" fill="${c}"/><path d="M70 214c0-34 8-46 24-46s24 12 24 46z" fill="${c}"/><circle cx="94" cy="154" r="17" fill="${c}"/>`,
  ([a, b, c]) => `<circle cx="100" cy="128" r="58" fill="${b}"/><path d="M0 150q25-18 50 0t50 0 50 0 50 0v150H0z" fill="${b}" opacity=".75"/><path d="M0 188q25-18 50 0t50 0 50 0 50 0v112H0z" fill="${c}"/><path d="M78 176h52l-10 18H88zM102 120v52h-26z" fill="#fff"/>`,
];
// Afiş yazı (data:) olarak saklanır; sayfaya gömmek yerine kısa bir dosya adresi verilir, tarayıcı onu bir kez açar.
const shots = new Map();
const IMAGE = /^data:(image\/(?:jpeg|png|webp));base64,[\w+/=]+$/;
function posterUrl(data) {
  if (!shots.has(data)) {
    let url = '';
    try {
      const type = IMAGE.exec(data)?.[1], raw = type ? atob(data.slice(data.indexOf(',') + 1)) : '', bytes = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      if (raw) url = URL.createObjectURL(new Blob([bytes], { type }));
    } catch { /* bozuk afiş: çizim görünür */ }
    shots.set(data, url);
  }
  return shots.get(data);
}
// Afişleri ekran çizildikten sonra arkada hazırlar; arşiv açılırken bekletmez.
export async function warmPosters(films) {
  for (const { poster: data } of films) if (data && !shots.has(data) && IMAGE.test(data)) try {
    const blob = await (await fetch(data)).blob();
    if (!shots.has(data)) shots.set(data, URL.createObjectURL(blob));
  } catch { /* gerekince posterUrl açar */ }
}
function drawn(f) {
  let h = 7;
  for (const c of f.title) h = (h * 31 + c.codePointAt(0)) >>> 0;
  const t = tones[h % tones.length];
  return [t[0], scenes[(h >>> 5) % scenes.length](t)];
}
// Tuvale çizilecek görselin adresi: afiş, yoksa aynı filmin çizimi.
export function posterSrc(f) {
  const url = f.poster && posterUrl(f.poster);
  if (url) return url;
  const [bg, scene] = drawn(f);
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300" viewBox="0 0 200 300"><path d="M0 0h200v300H0z" fill="${bg}"/>${scene}</svg>`)}`;
}
export function poster(f, cls = '', lazy = false) {
  const url = f.poster && posterUrl(f.poster);
  if (url) return `<div class="poster ${cls}" data-poster="${esc(f.id)}"><img src="${url}" alt="${esc(f.title)} afişi"${lazy ? ' loading="lazy" decoding="async"' : ''}></div>`;
  const [bg, scene] = drawn(f);
  return `<div class="poster ${cls}" data-poster="${esc(f.id)}" aria-hidden="true" style="background:${bg}"><svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice">${scene}</svg><b lang="tr">${esc(f.title)}</b></div>`;
}

// Telefondan seçilen afişi küçültür; böylece kayıtlar hafif kalır.
export async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await img.decode();
    const k = Math.min(1, 480 / img.width, 720 / img.height), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.8);
  } catch { throw Error('Bu görsel açılamadı, başka bir dosya dene.'); }
  finally { URL.revokeObjectURL(url); }
}

// İsimler hep küçük harf: İ -> i, I -> ı.
export const cleanName = s => String(s ?? '').normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleLowerCase('tr');
// Üye çizimi <img> içinde açılır; böylece SVG içinde kod çalışamaz. Aynı çizim için tek adres üretilir.
const arts = new Map();
export function artUrl(svg) {
  if (!svg) return '';
  if (!arts.has(svg)) arts.set(svg, URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })));
  return arts.get(svg);
}
