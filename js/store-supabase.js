// Ortak veri: Supabase'deki fg_* fonksiyonlarını çağırır (bkz. supabase/kurulum.sql).
import { CONFIG } from './config.js';

const SESSION = 'filmligunler-oturum';
const POSTERS = 'filmligunafis-1';
const token = () => localStorage.getItem(SESSION);
const posters = new Map();   // "filmId/sürüm" -> görsel

async function rpc(fn, args = {}) {
  let res;
  try {
    res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/fg_${fn}`, {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout?.(20000),
      headers: { apikey: CONFIG.supabaseKey, 'content-type': 'application/json' },
      body: JSON.stringify(args),
    });
  } catch { throw Error('Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.'); }
  const data = await res.json().catch(() => null);
  if (res.ok) { if (data?.error) throw Error(data.error); return data; }
  if (data?.code === 'P0001') throw Error(data.message);          // bizim yazdığımız, okunur hata
  if (data?.code === 'PGRST202') throw Error('Veritabanı henüz kurulmamış.');
  console.error(fn, res.status, data);
  throw Error('Bir sorun oldu, biraz sonra tekrar dene.');
}
const call = (fn, args) => rpc(fn, { p_token: token(), ...args });
const enter = r => localStorage.setItem(SESSION, r.token);

async function posterOf(f) {
  if (!f.posterRev) return '';
  const key = `${f.id}/${f.posterRev}`, url = `${location.origin}/afis/${key}`;
  if (posters.has(key)) return posters.get(key);
  try {
    const cache = await globalThis.caches?.open(POSTERS), hit = await cache?.match(url);
    const img = hit ? await hit.text() : await call('poster', { p_film: f.id });
    if (!hit && img) await cache?.put(url, new Response(img));
    posters.set(key, img || '');
    return img || '';
  } catch { return ''; }     // afiş gelmezse çizim afiş görünür
}

async function filmInfo(body) {
  let res;
  try {
    res = await fetch(`${CONFIG.supabaseUrl}/functions/v1/film-ara`, {
      method: 'POST', signal: AbortSignal.timeout?.(25000),
      headers: { apikey: CONFIG.supabaseKey, 'content-type': 'application/json' },
      body: JSON.stringify({ token: token(), ...body }),
    });
  } catch { throw Error('Film arama servisine ulaşılamadı.'); }
  const data = await res.json().catch(() => null);
  if (res.ok) return data;
  if (res.status === 404) throw Error('Film arama henüz kurulmamış.');
  if (res.status === 401) throw Error('Film arama ayarı eksik: Verify JWT kapatılmalı.');
  throw Error(data?.error || 'Film bilgisi alınamadı.');
}

export const store = {
  isDemo: false,
  searchFilms: q => filmInfo({ q }),
  filmDetails: id => filmInfo({ id }),
  async login(name, pin) { enter(await rpc('login', { p_name: name, p_pin: pin })); },
  async join(code, name, pin) { enter(await rpc('join', { p_code: code, p_name: name, p_pin: pin })); },
  async logout() {
    try { await call('logout'); } catch { /* bağlantı yoksa da bu cihazdan çık */ }
    localStorage.removeItem(SESSION); posters.clear();
    await globalThis.caches?.delete(POSTERS);
  },
  async load() {
    if (!token()) return null;
    const s = await call('load');
    if (!s) { localStorage.removeItem(SESSION); return null; }
    s.skew = new Date(s.now) - Date.now();
    await Promise.all(s.films.map(async f => { f.poster = await posterOf(f); }));
    return s;
  },
  saveRating: (id, score, comment) => call('save_rating', { p_film: id, p_score: score, p_comment: comment }),
  async saveFilm(d) {
    const when = new Date(d.rateAt);
    if (isNaN(when)) throw Error('Puanlama zamanını seç.');
    const same = d.id && d.poster && [...posters].some(([k, v]) => k.startsWith(d.id + '/') && v === d.poster);
    await call('save_film', { p_id: d.id || null, p_title: d.title, p_director: d.director, p_year: d.year || null, p_minutes: d.minutes || null, p_note: d.note, p_poster: same || d.poster == null ? null : d.poster, p_rate_at: when.toISOString(),
      p_genre: d.genre, p_overview: d.overview, p_imdb_id: d.imdbId, p_imdb_rating: d.imdbRating || null });
  },
  deleteFilm: id => call('delete_film', { p_id: id }),
  addStar: (id, reason) => call('add_star', { p_member: id, p_reason: reason }),
  deleteStar: id => call('delete_star', { p_id: id }),
  addNews: text => call('add_news', { p_text: text }),
  deleteNews: id => call('delete_news', { p_id: id }),
  removeMember: id => call('remove_member', { p_member: id }),
  resetPin: (id, pin) => call('reset_pin', { p_member: id, p_pin: pin }),
  changePin: (old, pin) => call('change_pin', { p_old: old, p_pin: pin }),
  makeMod: id => call('make_mod', { p_member: id }),
  renewCode: () => call('renew_code'),
};
