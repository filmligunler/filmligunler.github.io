// Bekleyen bildirimleri telefonlara yollar (Web Push: RFC 8291 şifreleme, RFC 8292 VAPID).
// Supabase > Edge Functions'ta "bildirim" adıyla yayınlanır, "Verify JWT" kapalı olmalı. Gizli ayar gerekmez.
// Veritabanı dakikada bir bakar, bekleyen varsa burayı gizli anahtarıyla çağırır; anahtarı bilmeyen bir şey yapamaz.

const SITE = 'https://filmligunler.github.io';
const text = new TextEncoder();
const join = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};
const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const EC = (name) => ({ name, namedCurve: 'P-256' });

async function hkdf(salt, secret, info, size) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, size * 8));
}

// İçeriği yalnızca o telefon açabilir; aradaki Apple/Google sunucusu okuyamaz.
async function encrypt(item) {
  const theirs = unb64(item.p256dh), salt = crypto.getRandomValues(new Uint8Array(16));
  const pair = await crypto.subtle.generateKey(EC('ECDH'), true, ['deriveBits']);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const peer = await crypto.subtle.importKey('raw', theirs, EC('ECDH'), false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, pair.privateKey, 256));
  const secret = await hkdf(unb64(item.auth), shared, join(text.encode('WebPush: info\0'), theirs, ours), 32);
  const key = await crypto.subtle.importKey('raw', await hkdf(salt, secret, text.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, secret, text.encode('Content-Encoding: nonce\0'), 12);
  const data = text.encode(JSON.stringify({ id: item.id, title: item.title, body: item.body, url: item.url }));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, join(data, new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, sealed);
}

async function pass(origin, vapid) {
  const key = await crypto.subtle.importKey('jwk', JSON.parse(vapid.priv), EC('ECDSA'), false, ['sign']);
  const part = (o) => b64(text.encode(JSON.stringify(o)));
  const body = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: SITE })}`;
  const sign = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text.encode(body));
  return `vapid t=${body}.${b64(new Uint8Array(sign))}, k=${vapid.pub}`;
}

// 'done': bitti, 'gone': o telefon bildirimi kapatmış, 'later': sonra yeniden denenecek
async function send(item, vapid) {
  try {
    const res = await fetch(item.endpoint, {
      method: 'POST', body: await encrypt(item), signal: AbortSignal.timeout(10000),
      headers: { authorization: await pass(new URL(item.endpoint).origin, vapid), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: String(item.ttl), urgency: 'high' },
    });
    if (res.ok) return 'done';
    console.error('push', res.status, (await res.text()).slice(0, 200));
    if (res.status === 404 || res.status === 410) return 'gone';
    return res.status === 429 || res.status >= 500 ? 'later' : 'done';
  } catch (e) { console.error('push', e?.message); return 'later'; }
}

Deno.serve(async (req) => {
  const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
  try {
    const { key } = await req.json();
    if (typeof key !== 'string' || !key) return reply({ error: 'Anahtar yok.' }, 403);
    const rpc = async (fn, args = {}) => {
      const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/fg_push_${fn}`, {
        method: 'POST', signal: AbortSignal.timeout(10000),
        headers: { apikey: req.headers.get('apikey') || '', 'content-type': 'application/json' },
        body: JSON.stringify({ p_key: key, ...args }),
      });
      if (!res.ok) throw new Error(`${fn}: ${res.status} ${(await res.text()).slice(0, 200)}`);
      return res.status === 204 ? null : res.json();
    };
    let { vapid, items } = await rpc('take');
    if (!vapid) {
      const pair = await crypto.subtle.generateKey(EC('ECDSA'), true, ['sign', 'verify']);
      vapid = await rpc('keys', {
        p_pub: b64(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey))),
        p_priv: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)),
      });
    }
    if (!items.length) return reply({ sent: 0 });
    const results = await Promise.all(items.map((i) => send(i, vapid)));
    const pick = (r, f) => items.filter((_, n) => results[n] === r).map((i) => i[f]);
    await rpc('done', { p_ids: pick('done', 'id'), p_gone: pick('gone', 'endpoint') });
    return reply({ sent: pick('done', 'id').length });
  } catch (e) {
    console.error(e?.message);
    return reply({ error: 'Bildirim gönderilemedi.' }, 500);
  }
});
