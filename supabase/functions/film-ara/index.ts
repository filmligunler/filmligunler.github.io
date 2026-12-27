// Film arama: TMDB (bilgi ve afiş) + OMDb (IMDb puanı).
// Supabase > Edge Functions'ta "film-ara" adıyla yayınlanır, "Verify JWT" kapalı olmalı.
// Gizli ayarlar (Secrets): TMDB_KEY ve OMDB_KEY. Yalnızca grubun moderatörü kullanabilir.

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, 'content-type': 'application/json' } });
const env = (name) => (Deno.env.get(name) || '').trim();
const get = (url, init = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(10000) });

async function tmdb(path, params = {}) {
  const key = env('TMDB_KEY');
  if (!key) throw new Error('TMDB_KEY ayarlanmamış.');
  const long = key.startsWith('eyJ'); // TMDB iki tür anahtar verir, ikisi de olur
  const q = new URLSearchParams({ language: 'tr-TR', ...params, ...(long ? {} : { api_key: key }) });
  const res = await get(`https://api.themoviedb.org/3${path}?${q}`, long ? { headers: { authorization: `Bearer ${key}` } } : {});
  if (res.status === 401) throw new Error('TMDB anahtarı geçersiz.');
  if (!res.ok) throw new Error('TMDB şu an yanıt vermiyor.');
  return res.json();
}

async function imdbRating(id) {
  const key = env('OMDB_KEY');
  if (!id || !key) return null;
  try {
    const d = await (await get(`https://www.omdbapi.com/?${new URLSearchParams({ i: id, apikey: key })}`)).json();
    if (d.Error) console.error('OMDb:', d.Error);
    return Number(d.imdbRating) || null;
  } catch { return null; } // puan gelmezse film yine eklenebilsin
}

async function posterData(path) {
  if (!path) return '';
  try {
    const res = await get(`https://image.tmdb.org/t/p/w500${path}`);
    if (!res.ok) return '';
    const bytes = new Uint8Array(await res.arrayBuffer());
    let s = '';
    for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return `data:image/jpeg;base64,${btoa(s)}`;
  } catch { return ''; }
}

async function isModerator(req, token) {
  if (typeof token !== 'string' || !token) return false;
  const res = await get(`${env('SUPABASE_URL')}/rest/v1/rpc/fg_load`, {
    method: 'POST',
    headers: { apikey: req.headers.get('apikey') || '', 'content-type': 'application/json' },
    body: JSON.stringify({ p_token: token }),
  });
  return res.ok && (await res.json())?.me?.isMod === true;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const { token, q, id } = await req.json();
    if (!(await isModerator(req, token))) return reply({ error: 'Bunu yalnızca moderatör yapabilir.' }, 403);

    if (Number.isInteger(id)) {
      const m = await tmdb(`/movie/${id}`, { append_to_response: 'credits,external_ids' });
      const imdbId = m.external_ids?.imdb_id || '';
      const [rating, poster] = await Promise.all([imdbRating(imdbId), posterData(m.poster_path)]);
      return reply({
        title: m.title, year: Number(m.release_date?.slice(0, 4)) || null, minutes: m.runtime || null,
        director: (m.credits?.crew || []).filter((c) => c.job === 'Director').map((c) => c.name).join(', '),
        genre: (m.genres || []).map((g) => g.name).join(', '),
        overview: m.overview || '', imdbId, imdbRating: rating, poster,
      });
    }
    const query = String(q || '').trim().slice(0, 100);
    if (query.length < 2) return reply([]);
    const d = await tmdb('/search/movie', { query, include_adult: 'false' });
    return reply((d.results || []).slice(0, 8).map((m) => ({
      id: m.id, title: m.title, original: m.original_title === m.title ? '' : m.original_title,
      year: Number(m.release_date?.slice(0, 4)) || null, thumb: m.poster_path || '',
    })));
  } catch (e) {
    console.error(e);
    const known = /TMDB/.test(e?.message || '');
    return reply({ error: known ? e.message : 'Film bilgisi alınamadı, biraz sonra tekrar dene.' }, 502);
  }
});
