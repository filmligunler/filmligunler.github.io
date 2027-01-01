// Ortak veri: Supabase'deki fg_* fonksiyonlarını çağırır (bkz. supabase/kurulum.sql).
import { CONFIG } from './config.js';
import { artUrl } from './ui.js';

const SESSION = 'filmligunler-oturum';
const FILES = 'filmligunafis-1';
const token = () => localStorage.getItem(SESSION);
const files = new Map();     // "filmId/sürüm" ya da "uye/üyeId/sürüm" -> görsel

async function rpc(fn, args = {}) {
  let res;
  try {
    res = await fetch(`${CONFIG.supabaseUrl}/rest/v1/rpc/fg_${fn}`, {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout?.(20000),
      headers: { apikey: CONFIG.supabaseKey, 'content-type': 'application/json' },
      body: JSON.stringify(args),
    });
  } catch { throw Object.assign(Error('Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.'), { passing: true }); }
  const data = await res.json().catch(() => null);
  if (res.ok) { if (data?.error) throw Object.assign(Error(data.error), { badCode: data.badCode }); return data; }
  if (data?.code === 'P0001') throw Error(data.message);          // bizim yazdığımız, okunur hata
  if (data?.code === 'PGRST202') throw Error('Veritabanı henüz kurulmamış.');
  console.error(fn, res.status, data);
  // Kod, ekran görüntüsünden nedeni anlamak için: örn. 23514 films_director_check
  // passing: sunucu o an yavaş ya da meşgul (57014: süre doldu); az sonra yeniden denemek çoğu zaman yeter.
  throw Object.assign(Error(`Bir sorun oldu, biraz sonra tekrar dene. (Kod: ${[data?.code || res.status, data?.message?.match(/constraint "(\w+)"/)?.[1]].filter(Boolean).join(' ')})`), { passing: data?.code === '57014' || res.status >= 500 || res.status === 429 });
}
const call = (fn, args) => rpc(fn, { p_token: token(), ...args });
const enter = r => localStorage.setItem(SESSION, r.token);

// Afiş ve çizimler bir kez indirilir; sürümü değişene kadar cihazda saklanan kopya kullanılır.
// get verilmezse yalnızca cihazdaki kopyaya bakar.
async function fileOf(key, get) {
  if (files.has(key)) return files.get(key);
  try {
    const url = `${location.origin}/afis/${key}`, cache = await globalThis.caches?.open(FILES), hit = await cache?.match(url);
    if (!hit && !get) return '';
    const img = hit ? await hit.text() : await get();
    if (!hit && img) await cache?.put(url, new Response(img));
    files.set(key, img || '');
    return img || '';
  } catch { return ''; }     // gelmezse çizim afiş ya da baş harf görünür
}
const posterOf = (f, wait = true) => f.posterRev ? fileOf(`${f.id}/${f.posterRev}`, wait && (() => call('poster', { p_film: f.id }))) : '';
const artOf = m => m.artRev ? fileOf(`uye/${m.id}/${m.artRev}`, () => call('art', { p_member: m.id })) : '';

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

// Çok yönetmenli filmlerde liste veritabanı sınırını (120) aşabilir: sığan adlar kalır.
function fitNames(text) {
  const s = (text || '').trim();
  if ([...s].length <= 120) return s;
  const cut = [...s].slice(0, 120).join(''), end = cut.lastIndexOf(',');
  return (end > 0 ? cut.slice(0, end) : cut).trim();
}
function filmArgs(d) {
  const same = d.id && d.poster && [...files].some(([k, v]) => k.startsWith(d.id + '/') && v === d.poster);
  return { p_id: d.id || null, p_title: d.title, p_director: fitNames(d.director), p_year: d.year || null, p_minutes: d.minutes || null, p_note: d.note, p_poster: same || d.poster == null ? null : d.poster, p_rate_at: d.rateAt || null,
    p_genre: d.genre, p_overview: d.overview, p_imdb_id: d.imdbId, p_imdb_rating: d.imdbRating || null };
}

// Arşiv kalabalık olabilir: ekran açılırken yalnızca son filmlerin afişi beklenir, kalanı arkada iner.
let filling = false;
async function fillPosters(films) {
  if (filling || !films.length) return;
  filling = true;
  const queue = films.reverse();
  await Promise.all([1, 2, 3].map(async () => { for (let f; (f = queue.shift());) { f.poster = await posterOf(f); if (f.poster) store.onPoster?.(f); } }));
  filling = false;
}

export const store = {
  isDemo: false,
  searchFilms: q => filmInfo({ q }),
  filmDetails: id => filmInfo({ id }),
  async login(code, name) { enter(await rpc('login', { p_code: code, p_name: name })); },
  async logout() {
    try { await call('logout'); } catch { /* bağlantı yoksa da bu cihazdan çık */ }
    localStorage.removeItem(SESSION); files.clear();
    await globalThis.caches?.delete(FILES);
  },
  async load() {
    if (!token()) return null;
    const s = await call('load');
    if (!s) { localStorage.removeItem(SESSION); return null; }
    s.skew = new Date(s.now) - Date.now();
    await Promise.all([...s.films.map(async (f, i) => { f.poster = await posterOf(f, i >= s.films.length - 5); }), ...s.members.map(async m => { m.img = artUrl(await artOf(m)); })]);
    fillPosters(s.films.filter(f => f.posterRev && !f.poster));
    return s;
  },
  saveRating: (id, score, comment) => call('save_rating', { p_film: id, p_score: score, p_comment: comment }),
  deleteRating: id => call('delete_rating', { p_film: id }),
  setPlan: (film, choice, seat) => call('set_plan', { p_film: film, p_choice: choice, p_seat: seat ?? null }),
  setRating: (member, film, score, comment) => call('set_rating', { p_member: member, p_film: film, p_score: score, p_comment: comment }),
  setPastOpen: on => call('set_past_open', { p_open: on }),
  saveFilm: d => call('save_film', { ...filmArgs(d), p_start_at: d.startAt || null, p_day: d.day || null, p_close_at: d.closeAt || null }),
  saveOldFilm: d => call('save_old_film', { ...filmArgs(d), p_ratings: d.ratings }),
  deleteFilm: id => call('delete_film', { p_id: id }),
  addStar: (id, reason, count) => call('add_star', { p_member: id, p_reason: reason, p_count: count }),
  starSeen: at => call('star_seen', { p_at: at }),
  removeStar: (id, reason) => call('remove_star', { p_member: id, p_reason: reason }),
  setBorn: (id, born) => call('set_born', { p_member: id, p_born: born || null }),
  sendParty: (id, on) => call('send_party', { p_member: id, p_on: on }),
  birthday: () => call('birthday'),   // günü gelmişse yıldızı verir, zamanını döndürür
  addNews: (text, push) => call('add_news', { p_text: text, p_push: push }),
  deleteNews: id => call('delete_news', { p_id: id }),
  setRules: text => call('set_rules', { p_text: text }),
  sendPush: (members, title, text) => call('send_push', { p_members: members, p_title: title, p_text: text })   /* members null: herkes */,
  removeMember: id => call('remove_member', { p_member: id }),
  setBg: bg => call('set_bg', { p_bg: bg }),
  rename: name => call('rename', { p_name: name }),
  restoreMember: id => call('restore_member', { p_member: id }),
  addMember: name => call('add_member', { p_name: name }),
  makeMod: id => call('make_mod', { p_member: id }),
  pushKey: () => rpc('push_key'),
  pushOn: sub => call('push_on', { p_endpoint: sub.endpoint, p_p256dh: sub.keys.p256dh, p_auth: sub.keys.auth, p_test: false }),
  pushOff: () => call('push_off'),
  renewCode: () => call('renew_code'),
};
