import { enterFilm, guard, leaveWelcome, playIntro, playStar } from './acilis.js';
import { playBirthday } from './dogum.js';
import { MOST, playReel, stopBetween } from './serit.js';
import { setStat, viewStats } from './istatistik.js';
import { CONFIG } from './config.js';
import { store } from './store.js';
import { esc, num, avg, day, clock, when, weekday, localInput, icon, poster, shrink, cleanName, warmPosters } from './ui.js';

const $ = s => document.querySelector(s);
const app = $('#app'), sheet = $('#sheet');
let S = null;               // ekrandaki veri
let installEvent = null;
let draft = null;           // kaydedilmemiş puan: { filmId, score, comment }
let bgPick = '';            // karşılama ekranında ya da pencerede seçilen renk, kaydedilene kadar
let revealAt = null;        // yorumlamanın başlayacağı ya da biteceği an; gelince ekran yenilenir

/* ---------- veri yardımcıları ---------- */
const now = () => Date.now() + (S?.skew || 0);   // sunucu saatine göre; telefonun saati yanlış olabilir
// startAt–endAt yorumlama aralığı. Boşsa henüz belli değil. Başlayınca puanlar herkese açılır (open).
// rateAt: yorumlama gününün gece yarısı; film arşive geçer, sıradaki öne gelir (over). openEnd: bitiş saati yazılmadı.
const over = f => !!f.rateAt && new Date(f.rateAt) <= now();
const open = f => !!f.rateAt && new Date(f.startAt || f.rateAt) <= now();
const UNKNOWN = 'Belli değil';
const timed = f => !!f.rateAt && !f.day;   // saati belli mi, yoksa yalnızca günü mü yazıldı
const endOf = f => f.openEnd || f.day ? null : f.endAt || f.rateAt;
const ended = f => !!endOf(f) && new Date(endOf(f)) <= now();   // yorumlama bitti, gece yarısı bekleniyor olabilir
const dayOf = f => f.startAt || (f.day ? `${f.day}T12:00` : f.rateAt || '');
const talkDay = f => dayOf(f) ? weekday(dayOf(f)) : UNKNOWN;
const hours = f => !timed(f) ? UNKNOWN : f.openEnd ? clock(f.startAt) : f.startAt ? `${clock(f.startAt)} – ${clock(endOf(f))}` : `${clock(f.rateAt)} bitiş`;
const slot = f => !dayOf(f) ? UNKNOWN : timed(f) ? `${talkDay(f)}, ${hours(f)}` : `${talkDay(f)}, saati belli değil`;
const name = id => S.members.find(m => m.id === id)?.name || 'Eski üye';
const active = () => S.members.filter(m => m.active);
const ratingsOf = f => S.ratings.filter(r => r.filmId === f.id);
const mine = f => S.ratings.find(r => r.filmId === f.id && r.memberId === S.me.id);
const mean = f => { const r = ratingsOf(f); return r.length ? r.reduce((t, x) => t + x.score, 0) / r.length : null; };
// Haftanın filmi anketi: 'yes', 'no', 'seen' ya da işaretlemedi (undefined).
const planOf = (f, id = S.me.id) => (S.plans || []).find(p => p.filmId === f.id && p.memberId === id)?.choice;
const missing = f => active().filter(m => !(S.rated[f.id] || []).includes(m.id) && !['no', 'seen'].includes(planOf(f, m.id)));
const coming = () => S.films.find(f => !over(f) && !open(f));   // yorumlaması başlamamış ilk film: pazartesi duyurulan
const meta = f => [f.director, f.year, f.minutes && `${f.minutes} dk`].filter(Boolean).map(esc).join(', ');
const imdb = f => f.imdbRating && (CONFIG.imdbBeforeResults || open(f)) ? `IMDb ${avg(f.imdbRating)}` : '';
const plot = f => f.overview ? `<details><summary>Konusu</summary><p>${esc(f.overview)}</p></details>` : '';
const past = () => S.films.filter(over).reverse();
const current = () => S.films.find(f => f.id === S.current && !over(f));   // sırayı sunucu belirler
const queue = () => S.films.filter(f => !over(f) && f.id !== S.current);
const appUrl = () => location.origin + location.pathname;
const standalone = matchMedia('(display-mode: standalone)').matches || !!navigator.standalone;
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/* ---------- davet kodu: linkin içinden gelir, kimse elle yazmaz ---------- */
const INVITE = store.isDemo ? 'filmligunler-demo-davet' : 'filmligunler-davet';
const invite = () => localStorage.getItem(INVITE) || (store.isDemo ? 'FILM24' : '');
let askCode = false;        // kod yoksa ya da eskimişse kutu görünür
function readInvite() {
  const q = new URLSearchParams(location.search), code = q.get('davet');
  if (code) localStorage.setItem(INVITE, code);
  askCode = !invite();
  // iPhone'da ana ekrana eklenen uygulama ayrı bir depoda açılır. Kod adreste kalırsa ikon da kodla açılır;
  // manifest dururken ikon hep sade adresi açtığı için kaldırılır.
  if (ios && !standalone) {
    $('link[rel=manifest]')?.remove();
    if (!code && invite()) { q.set('davet', invite()); history.replaceState(null, '', '?' + q + location.hash); }
  }
}

/* ---------- parçalar ---------- */
const btn = (act, label, cls = '', data = '') => `<button type="button" class="${cls}" data-act="${act}" ${data}>${label}</button>`;
const empty = (title, text) => `<div class="empty"><h3>${title}</h3><p>${text}</p></div>`;
const head = (title, extra = '') => `<div class="awn" aria-hidden="true"></div><header>${extra}<h1>${title}</h1></header>`;
const RELEASE = '1.1.5';   // profilde görünen sürüm; üyeye çıkan her yayında elle artar
const VERSION = new URL(import.meta.url).searchParams.get('v');   // index.html içindeki app.js?v=...
const back = `<a class="back" href="#arsiv">${icon('geri')}Arşiv</a>`;
const mascot = '<img class="mascot" src="icons/misir.png" alt="">';
const ticket = (up, dn, cls = '') => `<div class="tk ${cls}"><div class="up">${up}</div><div class="cut"></div><div class="dn">${dn}</div></div>`;
const pct = v => v / CONFIG.scoreMax * 100;
const ring = v => `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="86"/><circle class="v" cx="100" cy="100" r="86" pathLength="100" stroke-dasharray="${v == null ? 0 : pct(v)} 100" transform="rotate(-90 100 100)"/></svg>`;
const PREVIEW = 45;         // puan listesinde yorumun görünen karakter sayısı
const short = text => { const t = [...text.replace(/\s+/g, ' ').trim()]; return t.length > PREVIEW ? t.slice(0, PREVIEW + 1).join('').replace(/\s+\S*$/, '').slice(0, PREVIEW) + '…' : t.join(''); };
// Puan listesindeki üye. Yorumu varsa kartına basınca tamamı alttan açılır.
function voter(f, r) {
  const inside = `${avatar(S.members.find(m => m.id === r.memberId))}<span class="t"><strong>${esc(name(r.memberId))}</strong>${r.comment ? `<small>${esc(short(r.comment))}</small>` : ''}</span><span class="n">${num(r.score)}</span>`;
  return r.comment ? `<li><button type="button" data-act="comment" data-id="${esc(f.id)}/${esc(r.memberId)}">${inside}${icon('ileri')}</button></li>` : `<li class="still">${inside}<i class="gap"></i></li>`;
}
function commentSheet(f, id) {
  const r = f && ratingsOf(f).find(r => r.memberId === id);
  if (r) openSheet(esc(name(id)), `<div class="total">${avatar(S.members.find(m => m.id === id))}<p><small>${esc(f.title)}</small><span>${num(r.score)}</span></p></div><p class="comment">${esc(r.comment)}</p>`);
}

function facts(f) {
  const rate = imdb(f);
  return `<div><h2>${esc(f.title)}</h2>${[f.director && esc(f.director), [f.year, f.minutes && `${f.minutes} dk`].filter(Boolean).join(', '), f.genre && esc(f.genre),
    rate && (/^tt\d+$/.test(f.imdbId) ? `<a href="https://www.imdb.com/title/${f.imdbId}/" target="_blank" rel="noopener">${rate}</a>` : rate)].filter(Boolean).map(x => `<p>${x}</p>`).join('')}</div>`;
}

function countdown(f) {
  const m = Math.ceil(Math.max(0, new Date(open(f) ? endOf(f) || f.rateAt : f.startAt || f.rateAt) - now()) / 6e4), d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24;
  return d ? `${d} gün${h ? ` ${h} saat` : ''}` : h ? `${h} saat${m % 60 ? ` ${m % 60} dk` : ''}` : `${m} dakika`;
}

const filmTicket = f => ticket(`<div class="arch">${poster(f, 'hero')}</div>${facts(f)}`,
  `<p><small>Yorumlama günü</small>${talkDay(f)}</p><p><small>${f.openEnd ? 'Saati' : 'Saat aralığı'}</small>${hours(f)}</p>`);
const soon = f => timed(f) && !over(f) && !ended(f) ? `<p class="hint soon">${open(f) && f.openEnd ? 'Yorumlama başladı.' : `${open(f) ? 'Yorumlama başladı, bitmesine' : 'Yorumlamanın başlamasına'} <b id="count">${countdown(f)}</b> kaldı.`}</p>` : '';

function results(f) {
  const rs = ratingsOf(f).sort((a, b) => b.score - a.score), m = mean(f);
  return ticket(`<div class="arch">${poster(f, 'hero')}</div>${facts(f)}`,
    `<p><small>Tarih</small>${day(dayOf(f))}</p><p><small>Puan veren</small>${rs.length} kişi</p>`) + soon(f) +
    (m == null ? '' : `<div class="dial mean">${ring(m)}<div><b>${avg(m)}</b><small>grubun puanı</small></div></div>`) +
    (rs.length ? `<ul class="rows votes">${rs.map(r => voter(f, r)).join('')}</ul>` : empty(over(f) ? 'Bu filme puan verilmedi' : 'Henüz puan verilmedi', f.canRate === false ? '' : 'İlk puanı sen verebilirsin.'));
}

// Puanlama bitişini yalnızca başkanlar görür.
const closing = f => f.closeAt ? `<p class="hint">Puanlama ${new Date(f.closeAt) > now() ? 'bitişi' : 'kapandı'}: ${when(f.closeAt)}. Bunu yalnızca başkanlar görür.</p>` : '';

// Anket kartı haftanın filminde ve pazartesi duyurulan filmde durur. "İzleyeceğim" ve "İzledim" puan ve yorumu açar. Puan verenin işareti kilitlenir; değiştirmek için önce puanını geri alır.
const CHOICES = [['yes', 'İzleyeceğim'], ['no', 'İzlemeyeceğim'], ['seen', 'İzledim']];
// İşaretleme sırasıyla gelir; sunucu öyle sıralar.
const votersOf = (f, choice) => (S.plans || []).filter(p => p.filmId === f.id && p.choice === choice).map(p => active().find(m => m.id === p.memberId)).filter(Boolean);
// Koltuklar en çok beşerli sıralara bölünür, uzun sıralar ortada, sonra arkada: 13 kişi 4, 5, 4; 14 kişi 4, 5, 5.
// Böylece 14. koltuk en sona eklenir, oturanların sıra ve koltuk numarası değişmez.
function seatRows(n) {
  const rows = Math.ceil(n / 5), base = Math.floor(n / rows), extra = n % rows, from = Math.ceil((rows - extra) / 2);
  return Array.from({ length: rows }, (_, i) => base + (i >= from && i < from + extra ? 1 : 0));
}
// Koltuk no → üye. Herkes seçtiği yerde; koltuğu olmayan ya da yeri kapılmış olan ilk boşa oturur.
function hallOf(f) {
  const at = [], rest = [];
  // Kendi yerimi sunucu az önce söyledi, başkalarınınki eskimiş olabilir: önce ben otururum.
  for (const m of votersOf(f, 'yes').sort((a, b) => (b.id === S.me.id) - (a.id === S.me.id))) { const s = S.plans.find(p => p.filmId === f.id && p.memberId === m.id).seat; if (s == null || at[s]) rest.push(m); else at[s] = m; }
  for (const m of rest) { let s = 0; while (at[s]) s++; at[s] = m; }
  const rows = seatRows(Math.max(active().length, at.length));
  const place = s => { let r = 0; while (s >= rows[r]) s -= rows[r++]; return [r + 1, s + 1]; };
  return { at, rows, place, seatOf: id => at.findIndex(m => m?.id === id) };
}
function planCard(f) {
  if (over(f) || ![S.current, coming()?.id].includes(f.id)) return '';
  const p = planOf(f), id = esc(f.id), h = hallOf(f), me = self(), fixed = !!mine(f), lock = fixed ? ' disabled' : '';
  const pick = (k, extra = '') => `<button type="button" data-act="plan" data-id="${id}/${k}" aria-pressed="${p === k}"${lock}><span>${CHOICES.find(c => c[0] === k)[1]}</span>${extra}</button>`;
  const seat = s => {
    const m = h.at[s], [row, no] = h.place(s);
    return m ? `<i class="seat${m.id === me.id ? ' me' : ''}" aria-hidden="true">${avatar(m)}</i>` : `<button type="button" class="seat" data-act="plan" data-id="${id}/yes/${s}" aria-label="${row}. sıra ${no}. koltuk, boş"${lock}></button>`;
  };
  let n = 0;
  const seats = h.rows.map(len => `<div>${Array.from({ length: len }, () => seat(n++)).join('')}</div>`).join('');
  const side = k => { const ms = votersOf(f, k); return `<div class="side${p === k ? ' on' : ''}">${pick(k)}${ms.length ? `<div class="faces">${ms.map(m => avatar(m)).join('')}</div>` : ''}</div>`; };
  const [row, no] = p === 'yes' ? h.place(h.seatOf(me.id)) : [];
  const pass = p === 'yes' ? `<div class="pass">${ticket(`${avatar(me)}<div><small>1 kişilik bilet</small><h3>${esc(f.title)}</h3><p>${dayOf(f) ? talkDay(f) : 'Günü belli değil'}</p><b class="stamp">İzleyeceğim</b></div>`,
    `<p><small>${row}. sıra</small>${no}. koltuk</p><i class="bars" aria-hidden="true"></i>`)}${fixed ? '' : btn('plan', 'Bileti iade et', 'quiet', `data-id="${id}/yes"`)}</div>` : pick('yes', '<small>Biletini al</small>');
  return `<section class="poll${fixed ? ' fixed' : ''}" data-act="plans" data-id="${id}"><h2>Yerini al</h2>
    <div class="hall"><div class="screen">Perde</div><div class="seats">${seats}</div></div>${pass}
    <div class="sides">${side('no')}${side('seen')}</div>
    ${fixed ? `<p class="hint">Puan verdiğin için işaretin kilitli.${open(f) || f.canRate === false ? '' : ' Değiştirmek için önce puanını geri al.'}</p>` : ''}
    ${btn('plans', 'Kimler işaretledi?', 'quiet', `data-id="${id}"`)}</section>`;
}
function planSheet(id) {
  const f = S.films.find(f => f.id === id), h = hallOf(f), abc = ms => ms.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const going = h.at.filter(Boolean), group = (t, ms, list) => ms.length ? `<h3>${t} (${ms.length})</h3>${list}` : '';
  const plain = (t, ms) => group(t, ms, `<ul class="rows">${ms.map(m => `<li class="still">${avatar(m)}<span class="t">${esc(m.name)}</span></li>`).join('')}</ul>`);
  // Yalnızca izleyeceklerin bileti vardır, ötekiler düz liste.
  const body = group('İzleyeceğim', going, `<ul class="stubs">${going.map(m => { const [r, n] = h.place(h.seatOf(m.id)); return `<li>${avatar(m)}<span>${esc(m.name)}</span><b><small>${r}. sıra</small>${n}. koltuk</b></li>`; }).join('')}</ul>`)
    + plain('İzlemeyeceğim', abc(votersOf(f, 'no'))) + plain('İzledim', abc(votersOf(f, 'seen')));
  openSheet('Kimler işaretledi?', `<p class="sub">${esc(f.title)}</p>${body || '<p>Henüz kimse işaretlemedi.</p>'}`);
}
// İşaret ve puan ekranda hemen değişir, sunucuya arkadan sırayla yazılır. Arka arkaya dokunulursa yalnızca son hâli gider.
// planWants: film → [seçim, koltuk] ya da "rate:film" → { run, ok, fail }
const planWants = new Map();
let planJob = null, planSeq = 0;   // planSeq: işaretlenirken yola çıkmış eski veri ekrana basılmasın
async function sendPlans() {
  try {
    while (planWants.size) { const [[film, want]] = planWants; planWants.delete(film);
      if (want.run) { try { await want.run(); } catch (e) { want.fail(); throw e; } want.ok(); continue; }
      const [choice, seat] = want;
      const got = await store.setPlan(film, choice, seat), mine = S.plans.find(p => p.filmId === film && p.memberId === S.me.id);
      if (!planWants.has(film) && mine && mine.seat !== got) { mine.seat = got; shown = digest(S); render(); }   // o koltuk bu arada dolmuş, sunucu yandakini verdi
    }
    planJob = null;
  } catch (e) {            // yazılamadı: gerçek duruma dön ve söyle
    for (const w of planWants.values()) w.fail?.();
    planWants.clear(); planJob = null;
    await refresh().catch(() => {});
    toast(e.message);
  }
}
// Puanı yazar (next: { score, comment }) ya da geri alır (null). Sunucu kabul ederse true, etmezse eski hâline döner ve false.
function writeRating(film, next) {
  const isMine = r => r.filmId === film && r.memberId === S.me.id, was = S.ratings.find(isMine);
  const put = r => {
    S.ratings = S.ratings.filter(x => !isMine(x)); if (r) S.ratings.push(r);
    S.rated[film] = (S.rated[film] || []).filter(id => id !== S.me.id); if (r) S.rated[film].push(S.me.id);
    shown = digest(S); render();
  };
  S.me.filmTop = Math.max(S.me.filmTop || 0, seenCount());
  put(next && { filmId: film, memberId: S.me.id, ...next });
  planSeq++;
  return new Promise(res => {
    planWants.set(`rate:${film}`, { run: () => next ? store.saveRating(film, next.score, next.comment) : store.deleteRating(film), ok: () => res(true),
      fail: () => { draft = next ? { filmId: film, ...next } : null; put(was); res(false); } });
    planJob ||= sendPlans();
  });
}
function votePlan(key) {
  const [film, k, n] = key.split('/'), f = S.films.find(f => f.id === film), before = planOf(f), choice = !n && before === k ? null : k, seat = n ? +n : null;
  S.plans = (S.plans || []).filter(p => p.filmId !== film || p.memberId !== S.me.id);
  if (choice) S.plans.push({ filmId: film, memberId: S.me.id, choice, seat });
  const keys = document.activeElement?.matches('.poll button:focus-visible');   // klavyeyle gezen yerini kaybetmesin
  shown = digest(S); render();
  if (keys) document.querySelector(`[data-act=plan][data-id="${CSS.escape(`${film}/${k}`)}"]`)?.focus({ preventScroll: true });
  if (choice === 'yes') { $('.seat.me')?.classList.add('sit'); if (before !== 'yes') $('.pass')?.classList.add('fresh'); }
  planWants.set(film, [choice, seat]); planSeq++;
  planJob ||= sendPlans();
}

function ratingForm(f) {
  const old = mine(f), late = open(f);
  if (late ? old : f.id !== S.current) return '';
  // Puanlama kapandıysa ya da film işaretli değilse form görünmez; verilmiş puan sahibine görünmeye devam eder.
  if (f.canRate === false || !old && !over(f) && !['yes', 'seen'].includes(planOf(f))) return old ? `<section><h2>Puanın</h2><ul class="rows votes">${voter(f, old)}</ul></section>` : '';
  if (old) return `<section class="rated">${ticket(`<div class="dial">${ring(old.score)}<div><b>${num(old.score)}</b><small>puanın</small></div></div><div><h3>${esc(f.title)}</h3><b class="stamp">Damgalandı</b></div>`,
    `<div><p class="clip">${old.comment ? esc(old.comment) : 'Yorum yazmadın.'}</p>${old.comment.length > 200 ? btn('comment', 'Tamamını oku', 'quiet', `data-id="${esc(f.id)}/${esc(S.me.id)}"`) : ''}</div>`)}${btn('unrate', 'Puanı geri al', 'quiet', `data-id="${esc(f.id)}"`)}
    <p class="hint">Yorumlama başlayana kadar puanını ve yorumunu yalnızca sen görürsün. Değiştirmek için geri alıp yeniden damgala.</p></section>`;
  const d = draft?.filmId === f.id ? draft : { score: null, comment: '' };
  const mid = (CONFIG.scoreMin + CONFIG.scoreMax) / 2;
  const start = CONFIG.scoreMin + Math.round((mid - CONFIG.scoreMin) / CONFIG.scoreStep) * CONFIG.scoreStep;
  return `<form class="rate" data-form="rating" data-film="${f.id}">
    <div class="rt">${btn('nudge', '−', 'round', `data-id="-1" aria-label="Puanı ${num(CONFIG.scoreStep)} azalt"`)}
      <div class="dial pick" id="dial"><input id="score" name="score" type="range" min="${CONFIG.scoreMin}" max="${CONFIG.scoreMax}" step="${CONFIG.scoreStep}" value="${d.score ?? start}" data-set="${d.score == null ? '' : 1}" aria-label="Puan">${ring(d.score)}<div><output id="score-out" for="score">${d.score == null ? '–' : num(d.score)}</output><small>puanın</small></div></div>
    ${btn('nudge', '+', 'round', `data-id="1" aria-label="Puanı ${num(CONFIG.scoreStep)} artır"`)}</div>
    <p class="hint" id="how">${d.score == null ? 'Halkayı parmağınla çevir, düğmelerle ince ayar yap.' : ''}</p>
    <textarea id="comment" name="comment" rows="5" maxlength="5000" aria-label="Yorumun, isteğe bağlı" placeholder="Birkaç kelime yaz…">${esc(d.comment)}</textarea>
    <button class="main">Bileti damgala</button>
    <p class="hint">${late ? 'Puanlar açıldı. Kaydettikten sonra puanını değiştiremezsin.' : 'Yorumlama başlayana kadar puanını ve yorumunu yalnızca sen görürsün.'}</p>
  </form>`;
}

// Arşivde ekran dışındaki biletler çizilmez (content-visibility); boyları hatırlanır ki geri dönünce liste kaymasın.
const heights = new Map();
const keepHeights = () => document.querySelectorAll('#list .co').forEach(e => heights.set(e.hash, e.offsetHeight));
const filmRow = (f, lazy = false) => {
  const m = mean(f);
  const h = heights.get(`#film/${f.id}`);
  return `<a class="co" href="#film/${f.id}"${h ? ` style="--h:${h}px"` : ''}><span class="in">${poster(f, 'mini', lazy === true)}<span class="t"><strong>${esc(f.title)}</strong>${f.director ? `<span>${esc(f.director)}</span>` : ''}<span>${day(dayOf(f))}</span></span><b>${m == null ? '–' : avg(m)}</b></span></a>`;
};

/* ---------- ekranlar ---------- */
function viewHome() {
  const cur = current(), last = past()[0];
  // Sıradaki film belliyse o öne geçer; değilse son filmin sonuçları kalır.
  const f = cur || (last && !last.old ? last : null), other = cur && last;
  const fresh = other && !other.old && now() - new Date(other.rateAt) < CONFIG.resultsHours * 36e5;
  const news = [...S.news].sort((a, b) => b.at.localeCompare(a.at))[0];
  if (!f) return `${head('Gişe henüz kapalı')}<main>${ticket(mascot + `<div><h2>${S.me.isMod ? 'Haftanın filmini ekle' : 'Sıradaki film bekleniyor'}</h2></div>`,
    `<p>${S.me.isMod ? 'Yorumlama günü belli değilse boş bırakıp sonra ekleyebilirsin.' : 'Başkan filmi duyurunca bileti burada göreceksin.'}</p>`)}${S.me.isMod ? btn('film-form', 'Film ekle', 'main') : ''}${last ? `<section><h2>Son izlenen</h2>${filmRow(last)}</section>` : ''}${installCard() || pushCard()}</main>`;
  return `${head(open(f) ? 'Ne düşündük?' : 'Haftanın bileti')}<main>
    ${open(f) ? results(f) : filmTicket(f) + soon(f)}
    ${cur ? '' : S.me.isMod ? btn('film-form', 'Sıradaki filmi ekle', 'main') : '<p class="hint">Sıradaki film henüz belli değil.</p>'}
    ${fresh ? `<section><h2>Sonuçlar açıldı</h2>${filmRow(other)}</section>` : ''}
    ${f.note ? `<p class="note">${esc(f.note)}</p>` : ''}${plot(f)}
    ${planCard(f)}${ratingForm(f)}
    ${news ? `<section class="news"><h2>Son duyuru</h2><p class="asis">${esc(news.text)}</p><small>${day(news.at)}</small></section>` : ''}
    ${other && !fresh ? `<section><h2>Geçen film</h2>${filmRow(other)}</section>` : ''}
    ${queue().length ? `<section><h2>Sıradaki filmler</h2><ul class="rows">${queue().map(f => `<li><a href="#film/${esc(f.id)}"><span class="thumb">${poster(f, 'mini')}</span><span class="t"><strong>${esc(f.title)}</strong>${f.director ? `<small>${esc(f.director)}</small>` : ''}<small>Yorumlama: ${slot(f).replace(/^Belli/, 'belli')}</small></span>${icon('ileri')}</a></li>`).join('')}</ul></section>` : ''}
    ${installCard() || pushCard()}</main>`;
}

let sort = 'new';   // arşiv sıralaması; filme girip dönünce ve ekran yenilenince korunur
const sorted = () => sort === 'top' ? past().sort((a, b) => (mean(b) ?? -1) - (mean(a) ?? -1)) : past();
let query = '';     // arşiv araması; filme girip dönünce korunur, alttaki Arşiv sekmesine basınca temizlenir
// Büyük küçük harf ve Türkçe harf farkı aranmaz: "sarki" yazınca "Şarkı" bulunur.
const plain = s => String(s ?? '').toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
let found = '';     // başlığın altındaki film sayısı, aramada bulunan sayı
function archiveRows() {
  const words = plain(query).split(' ').filter(Boolean);
  const list = !words.length ? sorted() : sorted().filter(f => { const t = plain(`${f.title} ${f.director}`); return words.every(w => t.includes(w)); });
  found = `${list.length} film${words.length ? ' bulundu' : ''}`;
  return list.map((f, i) => filmRow(f, i > 5)).join('') || '<p class="hint">Bu aramaya uyan film yok.</p>';
}
function viewArchive() {
  const rows = archiveRows();
  return `${head('Biletlerimiz')}<main>${past().length
    ? `<section><p class="sub mid" id="found-n">${found}</p><input id="find" type="search" value="${esc(query)}" placeholder="Film ya da yönetmen ara" aria-label="Arşivde ara" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"><select id="sort" aria-label="Sırala"><option value="new">En yeni</option><option value="top"${sort === 'top' ? ' selected' : ''}>En yüksek puan</option></select><div id="list" aria-live="polite">${rows}</div></section>`
    : ticket(mascot + '<div><h2>Koleksiyon boş</h2></div>', '<p>Sonuçları açılan filmlerin biletleri burada birikir.</p>')}</main>`;
}

function viewFilm(id) {
  const f = S.films.find(f => f.id === id);
  if (!f) return `${head('Film bulunamadı', back)}<main></main>`;
  const link = over(f) ? back : `<a class="back" href="#film">${icon('geri')}Film</a>`;
  return `${head(open(f) ? 'Ne düşündük?' : f.id === S.current ? 'Haftanın bileti' : 'Sıradaki film', link)}<main>
  ${open(f) ? results(f) : filmTicket(f) + soon(f)}${f.note ? `<p class="note">${esc(f.note)}</p>` : ''}${plot(f)}${planCard(f)}${ratingForm(f)}
  ${S.me.isMod ? `${closing(f)}<div class="acts">${open(f) ? btn('share-results', 'Sonuçları paylaş', '', `data-id="${f.id}"`) : ''}${btn('film-form', 'Filmi düzenle', '', `data-id="${f.id}"`)}</div>` : ''}</main>`;
}

const starList = id => S.stars.filter(s => s.memberId === id).sort((a, b) => b.at.localeCompare(a.at));
function viewStars() {
  const table = active().map(m => ({ m, n: starsOf(m.id) })).filter(x => x.n).sort((a, b) => b.n - a.n || a.m.name.localeCompare(b.m.name, 'tr'));
  return `${head('Yıldızlar')}<main>
    ${S.me.isMod ? `<div class="acts">${btn('star-form', 'Yıldız ver', 'main')}${table.length ? btn('unstar-form', 'Yıldız sil') : ''}</div>` : ''}
    ${table.length ? `<ul class="rows stars">${table.map(({ m, n }) => `<li><button type="button" data-act="stars" data-id="${esc(m.id)}">${avatar(m)}<span class="t"><strong>${esc(m.name)}</strong></span><span class="n" role="img" aria-label="${n} yıldız">${n}${icon('yildiz')}</span></button></li>`).join('')}</ul>`
      : empty('Henüz yıldız yok', S.me.isMod ? 'Öne çıkan bir üyeye yıldız verdiğinde burada görünür.' : 'Başkan, öne çıkan üyelere yıldız verdiğinde burada görünür.')}</main>`;
}
// Uygulama açılırken geçmiş yıldızlar bu gün teker teker girildi; ayrıntıda tek satırda toplanır, kayıtlar değişmez.
const BULK_DAY = '2026-12-29';
function starRows(id) {
  const list = starList(id).map(s => ({ ...s, reasons: s.reason ? [s.reason] : [] }));
  const bulk = list.filter(s => s.delta !== -1 && new Date(s.at).toLocaleDateString('sv', { timeZone: 'Europe/Istanbul' }) === BULK_DAY);
  if (bulk.length < 2) return list;
  const one = { ...bulk[0], delta: starSum(bulk), reasons: [...new Set(bulk.flatMap(s => s.reasons).reverse())] };
  return list.filter(s => s === bulk[0] || !bulk.includes(s)).map(s => s === bulk[0] ? one : s);
}
// Verilen ve silinen bütün yıldızlar sayısıyla listelenir; sebebi yazılmışsa altında durur.
function starSheet(id) {
  const list = starRows(id);
  openSheet(esc(name(id)), `<div class="total">${avatar(S.members.find(m => m.id === id))}<p><small>Toplam</small><span>${starsOf(id)} yıldız ${icon('yildiz')}</span></p></div>
    ${list.length ? `<ul class="log">${list.map(s => `<li><div><div class="hd"><strong${s.delta === -1 ? ' class="less"' : ''}>${s.delta === -1 ? '−' : '+'}${Math.abs(s.delta || 1)} yıldız</strong><small>${day(s.at)}</small></div>${s.reasons.map(r => `<p>${esc(r)}</p>`).join('')}</div></li>`).join('')}</ul>` : ''}`);
}

const avatar = (m, bg = m?.bg) => `<i class="av" aria-hidden="true"${bg ? ` style="background:${esc(bg)}"` : ''}>${m?.img ? `<img src="${esc(m.img)}" alt="">` : esc([...(m?.name || '?')][0].toLocaleUpperCase('tr'))}</i>`;
const COLORS = [['#f9c6cf', 'Pembe'], ['#fcd2b6', 'Şeftali'], ['#fbe3a2', 'Sarı'], ['#d5e6b5', 'Fıstık'], ['#bfe3d0', 'Nane'], ['#c3e0f0', 'Gök mavisi'], ['#d6cdf0', 'Lavanta'], ['#ecc9e6', 'Lila'], ['#e6d3bd', 'Kum'], ['#e58a8f', 'Mercan']];
const self = () => S.members.find(m => m.id === S.me.id);
const colorPicker = () => `<div class="big-av" id="big-av">${avatar(self(), bgPick)}</div>
  <div class="swatches" role="group" aria-label="Arka plan rengi">${COLORS.map(([c, n]) => `<button type="button" data-act="bg" data-id="${c}" style="background:${c}" aria-label="${n}" aria-pressed="${c === bgPick}"></button>`).join('')}</div>`;
// İlk giriş: hazır profil gösterilir, renk seçilince uygulama açılır.
function viewWelcome() {
  bgPick ||= COLORS[0][0];
  return `${head('Hoş geldin!')}<main class="welcome"><form data-form="bg">
    ${colorPicker()}<h2>${esc(S.me.name)}</h2><p>Bu profil senin. Arka plan rengini seç, sonra istediğin zaman değiştirebilirsin.</p>
    <button class="main">Devam et</button></form>${asNew ? btn('replay-end', 'Gösterimden çık', 'quiet') : btn('logout', 'Bu ben değilim', 'quiet')}</main>`;
}
const starSum = list => list.reduce((t, s) => t + (s.delta || 1), 0);   // silinen yıldız -1 yazılır
const starsOf = id => starSum(S.stars.filter(s => s.memberId === id));
// Üyenin yalnızca sonuçları açılmış filmlere verdiği puanlar; gizli puanlar burada görünmez.
// Üyenin puanladığı film sayısı. Puanı henüz gizli olan haftanın filmi de sayılır.
const ratedCount = id => S.films.filter(f => (S.rated[f.id] || []).includes(id)).length;
const votesOf = id => past().map(f => ({ f, r: ratingsOf(f).find(r => r.memberId === id) })).filter(x => x.r);
const stats = list => `<dl class="stats">${list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

function viewGroup() {
  const [last, ...older] = [...S.news].sort((a, b) => b.at.localeCompare(a.at));
  const people = active().sort((a, b) => (b.id === S.me.id) - (a.id === S.me.id) || a.name.localeCompare(b.name, 'tr'));
  // Başkan nasıl yazdıysa öyle görünür; yalnızca başına "1.", "1)" ya da çizgi koyduğu satırlar madde olur.
  const rules = (S.rules || '').trim(), rule = line => {
    const [, mark, text] = line.match(/^\s*(\d{1,2}[.)](?!\d)|\d{1,2}-(?=\s)|[-–•*](?=\s))\s*(\S.*)$/) || [];
    return mark ? `<p class="item"><b>${esc(mark)}</b><span>${esc(text)}</span></p>` : `<p class="asis">${esc(line) || '<br>'}</p>`;
  };
  const seen = past(), means = seen.map(mean).filter(m => m != null);
  const del = n => S.me.isMod ? btn('del-news', 'Sil', 'quiet', `data-id="${n.id}"`) : '';
  return `${head('Grup')}<main>
    ${ticket(`<img class="logo" src="icons/logo.png" width="120" height="120" alt=""><div><h2>${esc(CONFIG.groupName)}</h2><p>${people.length} üye</p><p>Başkan: ${esc(people.filter(m => m.isMod).map(m => m.name).join(', '))}</p></div>`,
      stats([['İzlenen', `${seen.length} film`], ['Ortalama', means.length ? avg(means.reduce((t, x) => t + x, 0) / means.length) : '–'], ['Verilen', `${starSum(S.stars)} yıldız`]]))}
    <section><div class="sec"><h2>Duyurular</h2>${S.me.isMod ? btn('news-form', 'Duyuru yaz', 'quiet') : ''}</div>
      ${last ? `<div class="news"><p class="asis">${esc(last.text)}</p><div class="sec"><small>${day(last.at)}</small>${del(last)}</div></div>` : '<p>Henüz duyuru yok.</p>'}
      ${older.length ? `<details class="plain"><summary>Önceki duyurular (${older.length})</summary><ul class="log">${older.map(n => `<li><div><p class="asis">${esc(n.text)}</p><small>${day(n.at)}</small></div>${del(n)}</li>`).join('')}</ul></details>` : ''}</section>
    <section><div class="sec"><h2>Grup kuralları</h2>${S.me.isMod ? btn('rules-form', rules ? 'Düzenle' : 'Kural ekle', 'quiet') : ''}</div>
      ${rules ? `<div class="rules">${rules.split('\n').map(rule).join('')}</div>` : '<p>Henüz kural eklenmedi.</p>'}</section>
    <section><h2>Üyeler</h2>
      <ul class="rows">${people.map(m => `<li><a href="#profil/${esc(m.id)}">${avatar(m)}<span class="t"><strong>${esc(m.name)}</strong>${m.id === S.me.id || m.isMod ? `<small>${[m.id === S.me.id && 'sen', m.isMod && 'başkan'].filter(Boolean).join(', ').replace(/^./, c => c.toLocaleUpperCase('tr'))}</small>` : ''}</span>${icon('ileri')}</a></li>`).join('')}</ul></section>
    ${installCard()}
    <section class="credit"><a href="https://www.themoviedb.org/" target="_blank" rel="noopener"><img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" width="92" loading="lazy"></a><p>Film bilgileri ve afişler TMDB'den, IMDb puanları OMDb'den alınır. This product uses the TMDB API but is not endorsed or certified by TMDB.</p></section>
    ${store.isDemo ? `<section class="demo"><h2>Deneme sürümü</h2><p>Buradaki kişiler, puanlar ve yorumlar örnektir. Yaptığın değişiklikler yalnızca bu cihazda kalır.</p>${btn('reset-demo', 'Örnek verileri sıfırla')}</section>` : ''}</main>`;
}

const RECENT = 5;           // profilde görünen son film sayısı, kalanı "Tümünü gör" sayfasında
const votedFilm = ({ f, r }, note = '', edit = '') => `<li${edit ? ' class="ed"' : ''}><a href="#film/${esc(f.id)}"><span class="thumb">${poster(f, 'mini')}</span><span class="t"><strong>${esc(f.title)}</strong><small>${note || day(dayOf(f))}</small>${r.comment ? `<span class="say">${esc(r.comment)}</span>` : ''}</span><span class="n">${num(r.score)}</span></a>${edit}</li>`;
// Başkan, üyelerin geçmiş filmlerdeki puan ve yorumlarını düzenler ya da onlar adına ekler.
const editVote = (id, x) => S.me.isMod ? votedFilm(x, '', `<button type="button" data-act="rate-for" data-id="${esc(id)}/${esc(x.f.id)}" aria-label="${esc(x.f.title)}, puanı düzenle">${icon('kalem')}</button>`) : votedFilm(x);
const unrated = id => past().filter(f => !ratingsOf(f).some(r => r.memberId === id));
const addVote = id => S.me.isMod && unrated(id).length ? btn('rate-for', 'Puan ekle', 'quiet', `data-id="${esc(id)}"`) : '';
function rateSheet(key) {
  const [id, film] = key.split('/'), f = S.films.find(f => f.id === film), r = f && ratingsOf(f).find(r => r.memberId === id);
  openSheet(f ? 'Puanı düzenle' : 'Puan ekle', `<div class="total">${avatar(S.members.find(m => m.id === id))}<p><small>${f ? esc(name(id)) : 'Üye'}</small><span>${esc(f ? f.title : name(id))}</span></p></div>
    <form data-form="rateFor" data-id="${esc(id)}">
    ${f ? `<input type="hidden" name="film" value="${esc(f.id)}">` : `<label for="f-film">Film</label><select id="f-film" name="film" required><option value="">Film seç</option>${unrated(id).map(f => `<option value="${esc(f.id)}">${esc(f.title)}</option>`).join('')}</select>`}
    ${field('score', 'Puanı', 'required inputmode="decimal" autocomplete="off" maxlength="4" placeholder="7,5 gibi"', r ? num(r.score) : '')}
    <label for="f-comment">Yorumu <small>(isteğe bağlı)</small></label><textarea id="f-comment" name="comment" rows="5" maxlength="5000">${esc(r?.comment)}</textarea>
    <button class="main">Kaydet</button></form>`);
}
function viewSeen(id = S.me.id) {
  const m = S.members.find(m => m.id === id), own = id === S.me.id, v = votesOf(id), soon = own ? S.films.filter(f => !over(f) && mine(f)).map(f => ({ f, r: mine(f) })) : [];
  return `${head(own ? 'İzlediklerin' : 'İzledikleri', `<a class="back" href="#profil${own ? '' : `/${esc(id)}`}">${icon('geri')}Profil</a>`)}<main>
    ${m ? `<p class="sub mid">${own ? '' : `${esc(m.name)}, `}${v.length + soon.length} film</p>${S.me.isMod && unrated(id).length ? `<div class="acts add">${btn('rate-for', 'Puan ekle', '', `data-id="${esc(id)}"`)}</div>` : ''}<ul class="rows">${soon.map(x => votedFilm(x, open(x.f) ? 'Yorumlaması sürüyor' : 'Yorumlama başlayana kadar yalnızca sen görürsün')).join('')}${v.map(x => editVote(id, x)).join('')}</ul>` : ''}</main>`;
}
function viewProfile(id = S.me.id) {
  const m = S.members.find(m => m.id === id), own = id === S.me.id, link = `<a class="back" href="#grup">${icon('geri')}Grup</a>`;
  if (!m) return `${head('Üye bulunamadı', link)}<main></main>`;
  const v = votesOf(id), cur = current(), secret = own && cur && mine(cur);
  const best = v.reduce((a, x) => !a || x.r.score > a.r.score ? x : a, null), n = starsOf(id);
  const all = S.ratings.filter(r => r.memberId === id);   // başkasının gizli puanı buraya hiç gelmez, kendininki gelir
  return `${head(own ? 'Profilin' : 'Profil', own ? '' : link)}<main>
    ${ticket(`${avatar(m)}<div><h2 class="xl">${esc(m.name)}</h2><p>${m.isMod ? 'Başkan' : m.active ? 'Üye' : 'Pasif üye'}</p>${best ? `<p>En yüksek puanı: ${esc(best.f.title)}</p>` : ''}</div>`,
      stats([['Film', ratedCount(id)], ['Ortalaması', all.length ? avg(all.reduce((t, r) => t + r.score, 0) / all.length) : '–'], ['Yıldız', n]]), 'who-is')}
    ${secret ? `<section><h2>Bu hafta</h2><ul class="rows">${votedFilm({ f: cur, r: secret }, open(cur) ? 'Yorumlaması sürüyor' : 'Yorumlama başlayana kadar yalnızca sen görürsün')}</ul></section>` : ''}
    <section><div class="sec"><h2>${own ? 'İzlediklerin' : 'İzledikleri'}</h2>${addVote(id)}</div>${v.length ? `<ul class="rows">${v.slice(0, RECENT).map(x => editVote(id, x)).join('')}</ul>${v.length > RECENT ? btn('seen', 'Tümünü gör', 'all', `data-id="${esc(id)}"`) : ''}` : `<p class="sub">${own ? 'Puan verdiğin filmler, sonuçları açılınca burada birikir.' : 'Sonuçları açılan bir filme henüz puan vermedi.'}</p>`}</section>
    ${own ? `<section><h2>Hesabın</h2><ul class="rows">${[['name-form', 'Adını değiştir'], ['bg-form', 'Arka plan rengini değiştir']].map(([k, t]) => `<li><button type="button" data-act="${k}"><span class="t">${t}</span>${icon('ileri')}</button></li>`).join('')}${pushRow()}<li><button type="button" data-act="logout"><span class="t">Çıkış yap</span>${icon('ileri')}</button></li></ul><p class="hint">Sürüm ${RELEASE}</p></section>` : S.me.isMod && !(m.isMod && m.active) ? btn('member', 'Üyeyi yönet', '', `data-id="${esc(id)}"`) : ''}</main>`;
}

const row = (act, title, sub = '', id = '', lead = '') => `<li><button type="button" data-act="${act}" data-id="${esc(id)}">${lead}<span class="t"><strong>${title}</strong>${sub ? `<small>${sub}</small>` : ''}</span>${icon('ileri')}</button></li>`;

// Geçici: başkanlar yeni animasyonları temsili olarak izler; renk, yıldız ve kayıtlar değişmez.
const previews = () => `<section><h2>Animasyonları izle</h2><p class="sub">Yalnızca gösterim içindir. Yıldız sayın ve arka plan rengin değişmez.</p><ul class="rows">${row('replay', 'İlk açılış', 'Yeni üyenin ilk girişte göreceği', 'new')}${row('replay', 'Yıldız kazanma', 'Yıldız kazanan üyenin göreceği', 'show')}${row('replay', 'Doğum günü', 'Doğum günü olan üyenin göreceği', 'dogum')}${[10, 25, 50].map(n => row('replay', `${n}. film`, `${n}. filmine puan veren üyenin göreceği`, `film${n}`)).join('')}</ul></section>`;

// Doğum günleri: tarihler yıl-ay-gün metnidir, saat dilimi karışmasın diye öğlene kurulur.
const byName = (a, b) => a.name.localeCompare(b.name, 'tr');
const bornText = born => new Date(`${born}T12:00`).toLocaleDateString('tr', { day: 'numeric', month: 'long', year: 'numeric' });
const PARTY = { sent: 'Kutlama hazır, bugün uygulamaya girince görecek', today: 'Bugün doğum günü, uygulamaya girince kutlanacak', done: 'Bugün kutlandı, yıldızını aldı' };
function birthdays() {
  const all = active(), set = all.filter(m => m.born).length;
  return `<section><h2>Doğum günleri</h2><p class="sub">Kutlanan üye o gün uygulamaya girince doğum günü animasyonuyla karşılanır ve bir yıldız kazanır.</p><ul class="rows">
    ${all.filter(m => m.party).sort(byName).map(m => m.party === 'sent' ? row('party-undo', esc(m.name), PARTY.sent, m.id, avatar(m)) : `<li class="still">${avatar(m)}<span class="t"><strong>${esc(m.name)}</strong><small>${PARTY[m.party]}</small></span></li>`).join('')}
    ${row('party-form', 'Doğum günü kutla', 'Seçtiğin üyeye bugün için gönder')}${row('born-list', 'Doğum tarihleri', set ? `${all.length} üyeden ${set} kişinin tarihi girildi` : 'Tarihi girilen üye her yıl o gün kendiliğinden kutlanır')}</ul></section>`;
}
const bornList = () => openSheet('Doğum tarihleri', `<p>Tarihi girilen üye her yıl o gün kendiliğinden kutlanır. Tarihleri yalnızca başkan görür.</p><ul class="rows">${active().sort(byName).map(m => row('born-form', esc(m.name), m.born ? bornText(m.born) : 'Girilmedi', m.id, avatar(m))).join('')}</ul>`);

function viewManage() {
  if (!S.me.isMod) return viewHome();
  const cur = current(), next = queue(), last = past()[0];
  const wait = cur ? missing(cur) : [];
  const people = active().sort((a, b) => b.isMod - a.isMod || a.name.localeCompare(b.name, 'tr'));
  const watch = [...new Set([cur, open(cur || {}) && coming()])].filter(Boolean);
  const passive = S.members.filter(m => !m.active).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  return `${head('Yönet')}<main>
    <div class="acts big3">${btn('film-form', 'Film ekle', 'main')}${btn('star-form', 'Yıldız ver')}${active().some(m => starsOf(m.id)) ? btn('unstar-form', 'Yıldız sil') : ''}${btn('news-form', 'Duyuru yaz')}${btn('push-form', 'Bildirim gönder')}</div>
    <ul class="rows"><li><a href="#istatistik"><span class="t"><strong>İstatistikler</strong><small>Filmler, puanlar ve üyeler, istediğin döneme göre</small></span>${icon('ileri')}</a></li></ul>
    ${previews()}
    <section><div class="sec"><h2>Bu hafta</h2>${cur ? btn('film-form', 'Filmi düzenle', 'quiet', `data-id="${cur.id}"`) : ''}</div>
      ${cur ? `${ticket(`<div class="arch small">${poster(cur, 'mini')}</div><div><h2>${esc(cur.title)}</h2><p>${talkDay(cur) === UNKNOWN ? 'Yorumlama günü belli değil' : talkDay(cur)}</p>${dayOf(cur) ? `<p>${timed(cur) ? hours(cur) : 'Saati belli değil'}</p>` : ''}</div>`,
        stats([ended(cur) ? ['Yorumlama', 'Bitti'] : open(cur) && cur.openEnd ? ['Yorumlama', 'Sürüyor'] : [open(cur) ? 'Bitmesine' : 'Başlamasına', timed(cur) ? `<span id="count">${countdown(cur)}</span>` : UNKNOWN], ['Puan veren', `${cur ? (S.rated[cur.id] || []).filter(id => active().some(m => m.id === id)).length : 0} kişi`], ['Beklenen', `${wait.length} kişi`]]))}${cur.closeAt ? `<p class="wait"><small>Puanlama ${new Date(cur.closeAt) > now() ? 'bitişi' : 'kapandı'} (yalnızca başkanlar görür)</small>${when(cur.closeAt)}</p>` : ''}`
      : '<p>Yayında film yok. Film eklediğinde burada görünür.</p>'}
      ${watch.length ? `<ul class="rows">${watch.map(f => { const n = CHOICES.map(([k]) => votersOf(f, k).length); return row('plans', 'Kimler izleyecek?', `${watch.length > 1 ? `${esc(f.title)}: ` : ''}${n[0]} izleyecek, ${n[1]} izlemeyecek, ${n[2]} izledi`, f.id); }).join('')}</ul>` : ''}</section>
    <section><h2>Sıradaki filmler</h2>${next.length ? `<p class="sub">Haftanın filminin yorumlama günü bitince, saat 00:00’da ilk sıradaki öne geçer.</p><ul class="rows">${next.map(f => row('film-form', esc(f.title), dayOf(f) ? slot(f) : 'Yorumlama günü belli değil', f.id, `<span class="thumb">${poster(f, 'mini')}</span>`)).join('')}</ul>` : '<p class="sub">Sırada başka film yok. Önümüzdeki haftaların filmlerini şimdiden ekleyebilirsin.</p>'}</section>
    ${birthdays()}
    <section><h2>Geçmiş filmlere puan</h2><ul class="rows"><li><button type="button" role="switch" aria-checked="${!!S.pastOpen}" data-act="past-open"><span class="t"><strong>Puan ve yorum ${S.pastOpen ? 'açık' : 'kapalı'}</strong><small>${S.pastOpen ? 'Puan vermemiş üyeler geçmiş filmlere puan ve yorum ekleyebilir.' : 'Üyeler geçmiş filmlere puan ve yorum ekleyemez.'}</small></span><i class="sw"></i></button></li></ul><p class="sub under">Haftanın filmi ve puanlama bitişi henüz gelmemiş filmler bundan etkilenmez.</p></section>
    <section><div class="sec"><h2>Eski filmler</h2>${btn('old-form', 'Eski film ekle', 'quiet')}</div><p class="sub">Uygulamadan önce izlediğiniz filmleri ve üyelerin verdiği puanları buradan gir. ${S.films.some(f => f.old) ? `Şimdiye kadar ${S.films.filter(f => f.old).length} film eklendi; düzeltmek için arşivden filmi aç.` : ''}</p></section>
    <section><h2>WhatsApp'ta paylaş</h2><p class="sub">Metin hazır açılır, sen grubu seçip gönderirsin.</p><ul class="rows">
      ${cur ? row('share-film', 'Haftanın filmi', esc(cur.title)) + (wait.length ? row('share-remind', 'Puan hatırlatması', `${wait.length} kişi bekleniyor`) : '') : ''}${last ? row('share-results', 'Son sonuçlar', esc(last.title), last.id) : ''}${row('share-invite', 'Gruba davet', 'Davet linkini gruba gönder')}</ul></section>
    <section><div class="sec"><h2>Üyeler</h2>${btn('add-form', 'Üye ekle', 'quiet')}</div><div class="invite"><p><small>Davet kodu</small><strong class="code">${esc(S.inviteCode)}</strong></p>${btn('renew-code', 'Yenile', 'quiet')}</div>
      <ul class="rows">${people.map(m => m.isMod ? `<li class="still">${avatar(m)}<span class="t"><strong>${esc(m.name)}</strong><small>Başkan</small></span></li>` : row('member', esc(m.name), '', m.id, avatar(m))).join('')}</ul></section>
    ${passive.length ? `<section><h2>Pasif üyeler</h2><p class="sub">Grupta görünmez, giriş yapamazlar. Puanları ve yorumları filmlerde durur.</p><ul class="rows off">${passive.map(m => row('member', esc(m.name), '', m.id, avatar(m))).join('')}</ul></section>` : ''}</main>`;
}

/* ---------- bildirimler ---------- */
// Açık mı kapalı mı bu cihazda, üyeye göre saklanır. Çıkış yapılınca sunucudaki abonelik oturumla birlikte silinir.
const PUSH = 'filmligunler-bildirim', PUSH_LATER = 'filmligunler-bildirim-sonra';
const canPush = !store.isDemo && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushOn = () => canPush && Notification.permission === 'granted' && localStorage.getItem(PUSH) === S.me.id;
async function linkPush() {
  const key = await store.pushKey();
  if (!key) throw Error('Bildirimler henüz hazır değil, biraz sonra tekrar dene.');
  const { pushManager } = await navigator.serviceWorker.ready;
  let sub = await pushManager.getSubscription();
  const same = sub?.options?.applicationServerKey && btoa(String.fromCharCode(...new Uint8Array(sub.options.applicationServerKey))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') === key;
  if (sub && !same) { await sub.unsubscribe(); sub = null; }
  try { sub ||= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }); }
  catch (e) { console.error(e); throw Error('Bu tarayıcıda bildirim açılamadı.'); }
  await store.pushOn(sub.toJSON());
}
async function togglePush() {
  if (pushOn()) { await store.pushOff(); localStorage.removeItem(PUSH); render(); return toast('Bildirimler kapandı.'); }
  // İzin sorusu dokunuşun hemen ardından gelmeli, yoksa iPhone göstermez.
  if (await Notification.requestPermission() !== 'granted') { render(); throw Error(`Bildirim izni kapalı. ${ios ? 'iPhone Ayarlar > Bildirimler > Filmligünler' : 'Telefon ayarlarında uygulamanın bildirimleri'} bölümünden izin ver.`); }
  await linkPush();
  localStorage.setItem(PUSH, S.me.id); render(); toast('Bildirimler açıldı.');
}
// Abonelik adresi değişmiş ya da yeniden giriş yapılmış olabilir; her açılışta sessizce tazelenir.
const renewPush = () => { if (S && pushOn()) linkPush().catch(() => {}); };
const pushRow = () => canPush ? `<li><button type="button" role="switch" aria-checked="${pushOn()}" data-act="push"><span class="t">Bildirimler<small>${pushOn() ? 'Haftanın filmi, duyurular ve yıldızların gelir.' : 'Kapalı'}</small></span><i class="sw"></i></button></li>`
  : ios && !standalone && !store.isDemo ? '<li class="still"><span class="t">Bildirimler<small>Önce uygulamayı ana ekrana ekle, oradan açınca bildirimleri açabilirsin.</small></span></li>' : '';
const pushCard = () => canPush && Notification.permission === 'default' && !localStorage.getItem(PUSH_LATER)
  ? `<section class="install"><h2>Bildirimleri aç</h2><p>Haftanın filmi, duyurular ve yıldızların telefonuna gelsin.</p><div class="acts">${btn('push', 'Aç', 'main')}${btn('push-later', 'Şimdi değil')}</div></section>` : '';
if (canPush) navigator.serviceWorker.addEventListener('message', e => { if (e.data?.go && S && !sheet.open) location.hash = e.data.go; quiet(); });

function installCard() {
  if (standalone) return '';
  if (installEvent) return `<section class="install"><h2>Ana ekrana ekle</h2><p>Uygulama gibi tam ekran açılsın.</p>${btn('install', 'Ekle', 'main')}</section>`;
  if (ios) return `<section class="install"><h2>Ana ekrana ekle</h2><p>Safari'de Paylaş düğmesine dokun, sonra “Ana Ekrana Ekle”yi seç.</p></section>`;
  if (/Android/.test(navigator.userAgent)) return `<section class="install"><h2>Ana ekrana ekle</h2><p>Chrome menüsünü aç, “Ana ekrana ekle”yi seç.</p></section>`;
  return '';
}

function viewAuth() {
  return `<div class="auth"><div class="awn" aria-hidden="true"></div><h1><img src="icons/logo.png" width="230" height="230" alt="${CONFIG.groupName}"></h1><main>
    <form data-form="login">
      ${field('name', 'Adın ve soyadın', 'required maxlength="40" class="low" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="name"')}
      ${askCode ? `${field('code', 'Davet kodu', 'required autocomplete="off" autocapitalize="characters"')}<p class="hint">Gruptaki davet linkine dokunarak açarsan kod gerekmez.</p>` : ''}
      <button class="main">Giriş yap</button>
    </form>
    ${store.isDemo ? `<section class="demo"><h2>Deneme sürümü</h2><p>Örnek üyelerden biriyle hemen girebilirsin.</p><div class="acts">${store.demoNames().map((n, i) => btn('demo', i ? 'Üye olarak dene' : 'Başkan olarak dene', '', `data-id="${esc(n)}"`)).join('')}</div></section>` : ''}</main></div>`;
}

const field = (id, label, attrs = '', value = '') => `<label for="f-${id}">${label}</label><input id="f-${id}" name="${id}" value="${esc(value)}" ${attrs}>`;
const nameField = (value = '') => field('name', 'Ad soyad', 'required maxlength="25" class="low" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="off"', value);

/* ---------- çizim ---------- */
const routes = { film: viewHome, arsiv: viewArchive, yildiz: viewStars, grup: viewGroup, profil: viewProfile, izlenen: viewSeen, yonet: viewManage, istatistik: () => S.me.isMod ? viewStats({ S, isOpen: open, dayOf, head, avatar }) : viewHome() };
let lastRoute = null;
// Geri dönülen sayfa kalınan yerden açılır; alttaki bölümlere ya da bir bağlantıya dokununca en üstten.
const spots = new Map();
let toTop = '';
history.scrollRestoration = 'manual';
document.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (a) toTop = a.matches('.back') ? '' : a.hash; });

let shown = '';             // son çizilen verinin özeti; değişmediyse ekran yeniden çizilmez
const digest = s => s && JSON.stringify({ ...s, now: 0, skew: 0 }, (k, v) => k === 'poster' ? 0 : v);
async function refresh() {
  let next, seq;
  do { await planJob; seq = planSeq; next = await store.load(); } while (seq !== planSeq);
  S = next; shown = digest(S); render(); if (S) warmPosters(past()); }
// Başkalarının değişikliklerini arka planda alır; yazı yazan ya da pencere açan kişiyi bölmez.
// force: sonuçlar açıldı; şimdi yenilenemezse birkaç saniye sonra tekrar denenir.
async function quiet(force) {
  const later = () => { if (force) revealAt = 1; };
  if (!S) return;
  if (planJob || turning || document.hidden || sheet.open || document.activeElement?.matches('input:not([type=range]),textarea,select')) return later();
  try {
    const seq = planSeq, next = await store.load();
    if (planJob || seq !== planSeq || turning || sheet.open) return later();
    if (!force && digest(next) === shown) return;
    S = next; shown = digest(next); render(); warmPosters(past());
  } catch { later(); }
}
// Geçici sorunda üye görmeden birkaç kez daha dener. Bu sürede logonun altında ya da düğmede denediği yazar.
const AGAIN = 'Tekrar deneniyor…', PAUSES = [700, 1800, 3000], PATIENCE = 15000;
let starting = false;
async function start() {
  if (starting) return;
  starting = true;
  const b = app.querySelector('[data-act=retry]'), t0 = Date.now();
  if (b) { b.disabled = true; b.textContent = AGAIN; }
  try {
    for (const pause of [...PAUSES, 0]) try { await refresh(); break; } catch (e) {
      if (!e.passing || !pause || Date.now() - t0 > PATIENCE) throw e;
      const splash = app.querySelector('.splash');
      if (splash && !splash.querySelector('p')) splash.insertAdjacentHTML('beforeend', `<p role="status">${AGAIN}</p>`);
      await new Promise(r => setTimeout(r, pause));
    }
  } catch (e) { app.innerHTML = `${head(CONFIG.groupName)}<main><div class="empty"><h3>Açılamadı</h3><p>${esc(e.message)}</p>${btn('retry', 'Tekrar dene', 'main')}</div></main>`; }
  finally { starting = false; }
}

// Alt bar bir kez kurulur, sayfa değişince yalnızca seçili düğmesi değişir.
const tabs = [['film', 'Film'], ['arsiv', 'Arşiv'], ['grup', 'Grup'], ['yildiz', 'Yıldızlar'], ['profil', 'Profil']];
const nav = document.createElement('nav');
nav.setAttribute('aria-label', 'Bölümler');
nav.innerHTML = tabs.map(([k, l]) => `<a href="#${k}">${k === 'grup' ? `<img src="icons/logo.png" width="66" height="66" alt="${l}" decoding="sync">` : `${k === 'profil' ? '<i class="av"></i>' : icon(k)}<span>${l}</span>`}</a>`).join('');
// Yönet düğmesi: sayfanın üstünde yüzer, parmakla taşınır, bırakınca yakın kenara yapışır. Yeri bu cihazda saklanır.
// side: hangi kenarda, y: en alttan (0) en üste (1) kadar yüksekliği.
const manage = document.createElement('a'), SPOT = 'filmligunler-yonet-yeri';
manage.className = 'manage'; manage.href = '#yonet'; manage.draggable = false;
manage.innerHTML = `${icon('yonet')}<span>Yönet</span>`;
let grab = null, dragged = false, tapped;
function putManage({ side, y }) { manage.classList.toggle('left', side === 'left'); manage.style.setProperty('--y', Math.min(1, Math.max(0, +y || 0))); }
try { putManage(JSON.parse(localStorage.getItem(SPOT)) || {}); } catch { putManage({}); }
manage.addEventListener('pointerdown', e => {
  dragged = false; clearTimeout(tapped);
  if (!e.isPrimary || e.button) return;
  manage.getAnimations().forEach(x => x.finish());   // açılış sürerken tutulursa yeri şaşmasın
  manage.classList.remove('glide'); manage.style.transform = '';
  const box = manage.getBoundingClientRect(), y = +manage.style.getPropertyValue('--y');
  // İzin verilen en üst ve en alt yer, CSS'teki aynı hesaptan ölçülür.
  manage.style.setProperty('--y', 1); const top = manage.getBoundingClientRect().top;
  manage.style.setProperty('--y', 0); const bottom = manage.getBoundingClientRect().top;
  manage.style.setProperty('--y', y);
  grab = { x: e.clientX, y: e.clientY, box, top, bottom };
  manage.setPointerCapture(e.pointerId);
});
manage.addEventListener('pointermove', e => {
  if (!grab || !e.isPrimary) return;
  const dx = e.clientX - grab.x, dy = e.clientY - grab.y, { box } = grab;
  if (!dragged && Math.hypot(dx, dy) < 8) return;      // titreyen parmak dokunuş sayılır
  dragged = true; manage.classList.add('drag');
  const x = Math.min(innerWidth - box.width - 6, Math.max(6, box.left + dx)), y = Math.min(grab.bottom, Math.max(grab.top, box.top + dy));
  manage.style.transform = `translate(${x - box.left}px, ${y - box.top}px)`;
});
for (const end of ['pointerup', 'pointercancel']) manage.addEventListener(end, e => {
  if (!grab) return;
  const { top, bottom, x, y } = grab; grab = null;
  // Taşımadan hemen sonraki dokunuşu tarayıcı bazen yutar; tıklama gelmezse biz yaparız.
  if (!dragged) { if (e.type === 'pointerup') tapped = setTimeout(() => { ghost = { x, y, until: performance.now() + 2500 }; manage.click(); }, 250); return; }
  const from = manage.getBoundingClientRect();
  const spot = { side: from.left + from.width / 2 < innerWidth / 2 ? 'left' : 'right', y: bottom > top ? (bottom - from.top) / (bottom - top) : 0 };
  manage.classList.remove('drag'); manage.style.transform = '';
  putManage(spot); localStorage.setItem(SPOT, JSON.stringify(spot));
  const to = manage.getBoundingClientRect();           // bırakılan yerden kenara kayarak gider
  manage.style.transform = `translate(${from.left - to.left}px, ${from.top - to.top}px)`; void manage.offsetWidth;
  manage.classList.add('glide'); manage.style.transform = '';
});
// Tıklamayı biz yaptıktan sonra tarayıcınınki geç gelirse, düğme gittiği için alttaki sayfaya düşer: yok sayılır.
let ghost = null;
document.addEventListener('click', e => {
  if (!ghost || !e.isTrusted) return;
  if (performance.now() < ghost.until && Math.hypot(e.clientX - ghost.x, e.clientY - ghost.y) < 12) { e.preventDefault(); e.stopPropagation(); }
  ghost = null;
}, true);
manage.addEventListener('click', e => { clearTimeout(tapped); if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; } });
// Sayfayı çizer. Daha önce açılmış görseller yeniden yüklenmez, aynı öğe taşınır; böylece geçişte titremezler.
const pics = new Map();
// Aramada ve sıralamada yalnızca liste değişir.
const listAgain = () => { swap($('#list'), archiveRows()); $('#found-n').textContent = found; };
function swap(root, html) {
  const t = document.createElement('template'), used = new Set(), moves = [];
  t.innerHTML = html;
  for (const img of t.content.querySelectorAll('img')) {
    const src = img.getAttribute('src'), pool = pics.get(src) || pics.set(src, []).get(src);
    const old = pool.find(p => !used.has(p) && p.complete && p.naturalWidth);
    if (!old) { if (img.loading !== 'lazy') img.decoding = 'sync'; used.add(img); pool.push(img); continue; }
    for (const a of [...old.attributes]) if (!['src', 'decoding', 'loading'].includes(a.name) && !img.hasAttribute(a.name)) old.removeAttribute(a.name);
    for (const a of img.attributes) if (!['src', 'decoding', 'loading'].includes(a.name)) old.setAttribute(a.name, a.value);
    const gap = document.createElement('i');
    used.add(old); img.replaceWith(gap); moves.push([gap, old]);
  }
  for (const [src, pool] of pics) pics.set(src, pool.filter(p => used.has(p) || p.complete && p.naturalWidth));
  root.replaceChildren(t.content);
  for (const [gap, old] of moves) gap.replaceWith(old);   // şablona konan görsel baştan yüklenir, o yüzden en son yerleşir
}
function paint(html, tab) {
  swap(app, html);
  // Yönet düğmesi yalnızca başkanlarda; Yönet ve istatistik sayfalarında görünmez.
  if (!tab || !S.me.isMod || ['yonet', 'istatistik'].includes(tab)) manage.remove(); else if (!manage.isConnected) app.after(manage);
  if (!tab) return nav.remove();
  // Profil düğmesinde üyenin kendi çizimi durur; yalnızca değişince yenilenir.
  const face = avatar(self());
  if (nav.dataset.face !== face) { nav.dataset.face = face; nav.querySelector('.av').outerHTML = face; }
  for (const a of nav.children) a.hash === '#' + tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  const i = tabs.findIndex(([k]) => k === tab);
  if (i >= 0) nav.style.setProperty('--i', i);
  nav.className = i < 0 ? 'none' : i === 2 ? 'mid' : '';
  if (!nav.isConnected) app.after(nav);
}
// Gişe her üyeye bir kez açılır (yeni üyeye girişte, eskilere ilk açılışta). Telefonda hareket azaltılmışsa hiç oynamaz.
let asNew = false;          // gösterim: ilk giriş temsili oynarken renk ekranı çıkar, seçilen renk kaydedilmez
let opening = true;         // uygulama yeni açıldı ya da yeni giriş yapıldı
const onFilm = () => ['', '#film'].includes(location.hash) && !$('.welcome');
function intro() {
  if (!S) return;
  const justOpened = opening; opening = false;
  if (justOpened) starAt = performance.now() + (onFilm() ? 1300 : 500);   // yıldız, sayfa yerleşince kalkar
  const key = `filmligunler-perde3:${S?.me.id}`;
  if (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (localStorage.getItem(key)) { if (justOpened && !updated && onFilm()) enterFilm({ awning: false }); return; }   // tente açılışta yerinde durur
  localStorage.setItem(key, '1');
  // Gişede İlayda durur; çizimi veritabanından gelir, bulunamazsa çizimi olan başka bir başkan.
  const mods = S.members.filter(m => m.isMod && m.active && m.img), seller = mods.find(m => m.name.startsWith('ilayda ')) || mods[0];
  playIntro({ seller: esc(seller?.img || ''), name: esc(S.me.name), face: avatar(self(), !asNew && S.me.bg || bgPick || COLORS[0][0]) });
}
// Yeni kazanılan yıldızlar bir kez kutlanır; en son hangisinin görüldüğü sunucuda durur. Yıldız varken animasyon bitene kadar ekrana dokunulamaz.
// Doğum günü gelen üyeye yıldızı girdiği an verilir ve kendi animasyonuyla gösterilir; yarıda kapatırsa bir dahaki girişinde yeniden oynar.
let fameTimer, starAt = 0, unguard = null, celebrating = false;
const free = () => { unguard?.(); unguard = null; };
function fame() {
  if (celebrating) return;
  clearTimeout(fameTimer);
  if (!S?.me.starSeen) return free();
  const key = `filmligunler-yildiz:${S.me.id}`, local = localStorage.getItem(key) || '', seen = local > S.me.starSeen ? local : S.me.starSeen;
  const fresh = starList(S.me.id).filter(s => s.at > seen), total = starSum(fresh), cake = S.me.bday || (total > 0 && fresh.some(s => s.bday)), n = fresh.some(s => s.bday) ? total - 1 : total;
  if (n < 1 && !cake) return free();   // yeni yıldız yok ya da verilip silinmiş
  // Pencere açıkken, yazı yazarken ya da puan verirken araya girmez.
  if (document.hidden || sheet.open || turning || $('.fame,.reel,.welcome') || document.activeElement?.matches('input:not([type=range]),textarea,select')) { free(); fameTimer = setTimeout(fame, 600); return; }
  unguard ||= guard();
  if ($('.intro,.flyer') || performance.now() < starAt) { fameTimer = setTimeout(fame, 100); return; }
  celebrating = true;
  celebrate(key, fresh, n, cake).finally(() => { free(); celebrating = false; fame(); });
}
async function celebrate(key, fresh, n, cake) {
  const face = avatar(self()), id = S.me.id, here = () => S?.me.id === id;
  let last = fresh[0]?.at;
  if (S.me.bday) {
    const at = await store.birthday().catch(() => null);   // bağlantı yoksa ya da başka telefonda kutlandıysa bir dahaki yenilemede bakılır
    if (!here()) return;
    S.me.bday = false;
    if (!at) { shown = ''; cake = false; } else last = at;
  }
  if (cake) { const play = playBirthday({ face, name: esc(S.me.name) }); free(); await play; }
  if (n > 0) {
    const given = [];
    for (const s of fresh) if (s.delta !== -1 && !s.bday && starSum(given) < n) given.push(s);   // silinen varsa eskiler sayılmaz
    const play = playStar({ face, count: n, reasons: given.map(s => s.reason).filter(Boolean).map(esc) }); free(); await play;
  }
  if (!last || (!cake && n < 1)) return;
  localStorage.setItem(key, last);
  if (here()) { S.me.starSeen = last; shown = digest(S); }
  store.starSeen(last).catch(() => {});   // bağlantı yoksa bu telefondaki kayıt yeter
  if (cake) quiet();   // yeni yıldız sayfalarda görünsün
}
// Yalnızca deneme sürümünde: animasyonu istendiği kadar oynatan düğme.
if (store.isDemo) {
  document.body.insertAdjacentHTML('beforeend', btn('replay-form', 'Animasyonu oynat', 'replay'));
  document.body.classList.add('is-demo');
}
function replay(kind) {
  if (kind.startsWith('film')) { closeSheet(); reel(+kind.slice(4), '', true).then(() => toast('Gösterim bitti.')); return; }
  if (kind === 'show') { playStar({ face: avatar(self()), count: 1, reasons: ['Örnek sebep: Film gecesinin sunumu'] }).then(() => toast('Gösterim bitti, yıldız sayın değişmedi.')); return; }
  if (kind === 'dogum') { closeSheet(); playBirthday({ face: avatar(self()), name: esc(S.me.name) }).then(() => toast('Gösterim bitti, yıldız sayın değişmedi.')); return; }
  const many = { star: 1, star3: 3 }[kind];
  if (many) { closeSheet(); playStar({ face: avatar(self()), count: many, reasons: ['Parazit tartışmasını açan yorum', 'Dört haftadır ilk puan veren üye', 'Film gecesinin sunumu'].slice(0, many) }); return; }
  closeSheet(); asNew = kind === 'new'; bgPick = asNew ? S.me.bg : '';
  if (kind === 'open') opening = true; else localStorage.removeItem(`filmligunler-perde3:${S.me.id}`);
  if (location.hash && location.hash !== '#film') location.hash = '#film'; else render();   // hash değişince sayfa kendisi çizilir
}
function render() {
  if (!S) { revealAt = null; asNew = false; opening = true; document.body.classList.remove('in'); paint(viewAuth()); return; }
  queueMicrotask(intro); queueMicrotask(fame);
  if (S.me.isMod) localStorage.setItem(INVITE, S.inviteCode);   // kendi yenilediği kodla yeniden girebilsin
  document.body.classList.add('in');
  if (!S.me.bg || asNew) { revealAt = null; paint(viewWelcome()); return; }
  const [route, id] = location.hash.slice(1).split('/');
  const key = routes[route] ? route : 'film';
  const tab = !id ? key : key === 'film' ? (S.films.some(f => f.id === id && !over(f)) ? 'film' : 'arsiv') : id === S.me.id ? 'profil' : 'grup';
  const moved = location.hash !== lastRoute;
  keepHeights();
  if (moved && lastRoute !== null) spots.set(lastRoute, scrollY);
  if (moved && toTop === '#arsiv' && toTop === location.hash) query = '';
  paint((id && key === 'film' ? viewFilm(id) : routes[key](id)), tab);
  const next = S.films.flatMap(f => [f.startAt, f.endAt, f.rateAt, f.closeAt]).map(t => t && +new Date(t)).filter(t => t > now());
  revealAt = next.length ? Math.min(...next) : null;
  grow($('#comment'));   // geri alınmış uzun yorum formda bütünüyle görünsün
  if (moved) { scrollTo(0, toTop === location.hash ? 0 : spots.get(location.hash) || 0); lastRoute = location.hash; toTop = ''; }
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  // Açık bir pencere varken mesaj onun üstünde görünsün.
  (sheet.open ? sheet : document.body).append(t);
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3500);
}

/* ---------- pencereler ---------- */
function openSheet(title, body) {
  document.body.append($('#toast'));
  sheet.innerHTML = `<div class="sheet-head"><h2 id="sheet-title">${title}</h2>${btn('close', 'Kapat', 'quiet')}</div>${body}`;
  if (!sheet.open) sheet.showModal();
}
function closeSheet() { document.body.append($('#toast')); if (sheet.open) sheet.close(); }

let onConfirm = null;
function ask(title, text, label, fn) {
  onConfirm = fn;
  openSheet(title, `<p>${text}</p><div class="acts">${btn('confirm', label, 'main')}${btn('close', 'Vazgeç')}</div>`);
}

let picked = '';            // aramadan gelen afiş, kaydedilene kadar burada bekler
let searchTimer, searchNo = 0;
function searchSoon(q) {
  clearTimeout(searchTimer);
  const no = ++searchNo, box = $('#found');
  if (q.trim().length < 2) { box.innerHTML = ''; return; }
  searchTimer = setTimeout(async () => {
    box.innerHTML = '<p class="hint">Aranıyor…</p>';
    let html;
    try {
      const list = await store.searchFilms(q);
      html = list.length ? list.map(m => `<button type="button" data-act="pick-film" data-id="${+m.id}">${/^\/[\w.-]+$/.test(m.thumb) ? `<img src="https://image.tmdb.org/t/p/w92${m.thumb}" alt="" loading="lazy">` : '<i></i>'}<span><strong>${esc(m.title)}</strong><small>${[m.original, m.year].filter(Boolean).map(esc).join(', ')}</small></span></button>`).join('') : '<p class="hint">Film bulunamadı. Bilgileri aşağıya elle yazabilirsin.</p>';
    } catch (e) { html = `<p class="hint">${esc(e.message)} Bilgileri aşağıya elle yazabilirsin.</p>`; }
    if (no === searchNo && box.isConnected) box.innerHTML = html;
  }, 400);
}
async function pickFilm(id) {
  const box = $('#found'), no = ++searchNo;
  box.innerHTML = '<p class="hint">Film bilgileri alınıyor…</p>';
  try {
    const d = await store.filmDetails(+id);
    const img = d.poster ? await shrink(await (await fetch(d.poster)).blob()).catch(() => '') : '';
    if (no !== searchNo || !box.isConnected) return;
    for (const k of ['title', 'director', 'year', 'minutes', 'genre', 'imdbRating', 'imdbId', 'overview']) $('#f-' + k).value = d[k] ?? '';
    picked = img;
    $('#f-poster').value = '';
    $('#f-search').value = '';
    box.innerHTML = `<div class="picked">${img ? `<img src="${img}" alt="Seçilen afiş">` : ''}<p>${esc(d.title)} bilgileri dolduruldu.${inArchive(d.title) ? ' <strong>Bu film arşivde zaten var.</strong>' : ''}${d.imdbRating ? '' : ' IMDb puanı bulunamadı.'} Kontrol edip kaydet.</p></div>`;
  } catch (e) { if (box.isConnected) box.innerHTML = `<p class="hint">${esc(e.message)}</p>`; }
}

const inArchive = (title, id) => S.films.some(f => f.id !== id && cleanName(f.title) === cleanName(title));
let oldDate = '';           // arka arkaya eski film girerken son yazılan tarih
// Eski film: kısa form. Film aramadan dolar, başkan tarihi ve üyelerin puanlarını yazar.
function oldForm(id) {
  picked = ''; searchNo++; clearTimeout(searchTimer);
  const f = S.films.find(f => f.id === id), rs = f ? ratingsOf(f) : [];
  const people = S.members.filter(m => m.active || rs.some(r => r.memberId === m.id)).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  openSheet(f ? 'Eski filmi düzenle' : 'Eski film ekle', `<form data-form="oldFilm" data-id="${esc(f?.id)}">
    ${store.searchFilms ? `${field('search', 'Filmi ara', 'type="search" autocomplete="off" placeholder="Türkçe veya orijinal adı"')}<div id="found" aria-live="polite"></div>` : ''}
    ${field('title', 'Film adı', 'required maxlength="120"', f?.title)}
    ${field('date', 'Ne zaman izlediniz?', `type="date" required min="2000-01-01" max="${localInput(new Date()).slice(0, 10)}"`, f ? localInput(new Date(f.rateAt)).slice(0, 10) : oldDate)}
    <p class="hint left">Gününü hatırlamıyorsan yaklaşık bir tarih yaz.</p>
    <fieldset class="scores"><legend>Verilen puanlar</legend><p class="hint left">Puan vermeyenleri boş bırak. 7,5 gibi yazabilirsin.</p>${people.map(m => `<label>${avatar(m)}<span>${esc(m.name)}</span><input name="p:${esc(m.id)}" inputmode="decimal" autocomplete="off" maxlength="4" placeholder="–" aria-label="${esc(m.name)}, puanı" value="${num(rs.find(r => r.memberId === m.id)?.score ?? NaN).replace('NaN', '')}"></label>`).join('')}</fieldset>
    <details><summary>Diğer bilgiler</summary><div>${extraFields(f)}</div></details>
    <button class="main">Kaydet</button>${f ? btn('del-film', 'Filmi sil', 'danger', `data-id="${f.id}"`) : '<button class="more" value="more">Kaydet ve yenisini ekle</button>'}</form>`);
}
const extraFields = f => `${field('director', 'Yönetmen', 'maxlength="120"', f?.director)}
    <div class="two"><div>${field('year', 'Yıl', 'type="number" min="1888" max="2100" inputmode="numeric"', f?.year)}</div><div>${field('minutes', 'Süre (dk)', 'type="number" min="1" max="1000" inputmode="numeric"', f?.minutes)}</div></div>
    <div class="two"><div>${field('genre', 'Tür', 'maxlength="120"', f?.genre)}</div><div>${field('imdbRating', 'IMDb puanı', 'type="number" min="1" max="10" step="0.1" inputmode="decimal"', f?.imdbRating)}</div></div>
    <input type="hidden" id="f-imdbId" name="imdbId" value="${esc(f?.imdbId)}">
    <label for="f-overview">Konusu <small>(isteğe bağlı)</small></label><textarea id="f-overview" name="overview" rows="3" maxlength="2000">${esc(f?.overview)}</textarea>
    <label for="f-note">Not <small>(isteğe bağlı)</small></label><textarea id="f-note" name="note" rows="2" maxlength="500">${esc(f?.note)}</textarea>
    <label for="f-poster">Afiş <small>(isteğe bağlı)</small></label><input id="f-poster" name="poster" type="file" accept="image/*">
    ${f?.poster ? '<label class="check"><input type="checkbox" name="noPoster"> Yüklü afişi kaldır</label>' : ''}`;

function filmForm(id) {
  if (S.films.find(f => f.id === id)?.old) return oldForm(id);
  picked = ''; searchNo++; clearTimeout(searchTimer);
  const f = S.films.find(f => f.id === id), locked = f && over(f), off = locked ? 'disabled' : '';
  const date = f && dayOf(f) ? localInput(new Date(dayOf(f))).slice(0, 10) : '', today = localInput(new Date()).slice(0, 10), time = t => t ? localInput(new Date(t)).slice(11) : '', shut = f?.closeAt ? localInput(new Date(f.closeAt)) : '';
  openSheet(f ? 'Filmi düzenle' : 'Film ekle', `<form data-form="film" data-id="${f?.id || ''}">
    ${store.searchFilms ? `${field('search', 'Filmi ara', 'type="search" autocomplete="off" placeholder="Türkçe veya orijinal adı"')}<div id="found" aria-live="polite"></div>` : ''}
    ${field('title', 'Film adı', 'required maxlength="120"', f?.title)}
    ${field('day', 'Yorumlama günü <small>(isteğe bağlı)</small>', `type="date" ${locked ? '' : `min="${date && date < today ? date : today}"`} ${off}`, date)}
    <div class="two"><div>${field('start', 'Başlangıç saati', `type="time" ${off}`, time(f?.startAt))}</div><div>${field('end', 'Bitiş <small>(isteğe bağlı)</small>', `type="time" ${off}`, time(f && endOf(f)))}</div></div>
    <p class="hint left">${locked ? 'Yorumlaması bittiği için bu zamanlar değiştirilemez.' : 'Belli değilse boş bırak, sonra eklersin. Puanlar başlangıç saatinde herkese açılır. Yorumlama günü bitince, saat 00:00’da film arşive geçer ve sıradaki film gelir.'}</p>
    <fieldset class="shut"><legend>Puanlama bitişi <small>(isteğe bağlı)</small></legend><div class="two"><input name="closeDay" type="date" aria-label="Puanlama bitiş günü" value="${shut.slice(0, 10)}"><input name="closeTime" type="time" aria-label="Puanlama bitiş saati" value="${shut.slice(11)}"></div>
    <p class="hint left">Üyelere gösterilmez. Zamanı gelince bu filme puan ve yorum verilemez, verilmiş puanlar kalır.</p></fieldset>
    ${extraFields(f)}
    <button class="main">Kaydet</button>${f ? btn('del-film', 'Filmi sil', 'danger', `data-id="${f.id}"`) : ''}</form>`);
}

/* ---------- WhatsApp metinleri ---------- */
const share = text => { window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); };
// Paylaşım ayrı bir dokunuşla açılır: iPhone, kayıt beklendikten sonra açılan pencereyi engelleyebilir.
let pending = '';
function offerShare(title, text) {
  pending = text;
  openSheet(title, `<p>Gruba da haber vermek ister misin?</p><div class="acts">${btn('share-pending', "WhatsApp'ta paylaş", 'main')}${btn('close', 'Şimdi değil')}</div>`);
}
const texts = {
  film: f => `🎬 Bu haftanın filmi: *${f.title}*${f.year ? ` (${f.year})` : ''}${f.director ? `\nYönetmen: ${f.director}` : ''}${f.genre ? `\nTür: ${f.genre}` : ''}${imdb(f) ? `\n${imdb(f)}` : ''}${f.note ? `\n\n${f.note}` : ''}\n\nYorumlama: ${slot(f)}\n${appUrl()}`,
  remind: f => { const m = missing(f); return m.length ? `⏰ *${f.title}* için puan vermeyenler: ${m.map(x => x.name).join(', ')}\n\nYorumlama: ${slot(f)}\n${appUrl()}` : `✅ *${f.title}* için herkes puan verdi.\n\nYorumlama: ${slot(f)}`; },
  results: f => { const m = mean(f); return `🍿 *${f.title}*${m == null ? '\nBu filme puan verilmedi.' : `\nGrubun puanı: *${avg(m)}*\n\n${ratingsOf(f).sort((a, b) => b.score - a.score).map(r => `${name(r.memberId)}: ${num(r.score)}`).join('\n')}`}\n\nYorumlar: ${appUrl()}`; },
  invite: () => `🎟️ *${CONFIG.groupName}* uygulaması hazır!\nLinke dokun, adını ve soyadını yaz, profilin açılsın:\n${appUrl()}?davet=${encodeURIComponent(S.inviteCode)}`,
};

/* ---------- olaylar ---------- */
// Kendi puan verdiği film sayısı (açıklanmamış haftanın filmi de sayılır) ve film şeridinde görünecek afişler, en yeniden eskiye.
const seenCount = () => S.ratings.filter(r => r.memberId === S.me.id).length;
// first: az önce puanlanan film şeridin başında dursun. sample: gösterimde eksik kalan kareler örnek filmlerle dolar.
const reel = (count, first, sample) => {
  const films = S.films.filter(mine).reverse().sort((a, b) => (b.id === first) - (a.id === first)), most = Math.min(count, MOST);
  while (sample && films.length < most) films.push({ title: `Örnek film ${films.length + 1}` });
  return playReel({ count, films: films.slice(0, most) });
};
const done = async msg => { closeSheet(); await refresh(); toast(msg); };

const acts = {
  close: closeSheet,
  retry: start,
  confirm: () => onConfirm?.(),
  demo: async id => { await store.login(invite(), id); await refresh(); },
  bg: c => {
    bgPick = c; $('#big-av .av').style.background = c;
    document.querySelectorAll('.swatches button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === c));
  },
  logout: async () => { await store.logout(); spots.clear(); sort = 'new'; query = ''; draft = null; bgPick = ''; location.hash = ''; await refresh(); },
  nudge: dir => { const s = $('#score'); dir > 0 ? s.stepUp() : s.stepDown(); pickScore(); keepDraft(); },
  unrate: async id => {
    const old = mine(S.films.find(f => f.id === id));
    if (old) draft = { filmId: id, score: old.score, comment: old.comment };   // puan ve yorum formda hazır durur
    const gone = writeRating(id, null);
    $('.rate')?.scrollIntoView({ block: 'center' });
    if (await gone) toast('Puanın geri alındı.');
  },
  'stat-mode': k => { setStat('mode', k); render(); },
  'stat-sort': k => { setStat('sort', k); render(); },
  'stat-tip': key => { const i = key.indexOf('|'); $('#' + key.slice(0, i)).textContent = key.slice(i + 1); },
  push: togglePush,
  'push-later': () => { localStorage.setItem(PUSH_LATER, '1'); render(); },
  install: async () => { const e = installEvent; installEvent = null; await e?.prompt(); render(); },
  'film-form': filmForm,
  'old-form': () => oldForm(),
  'pick-film': pickFilm,
  'del-film': id => ask('Film silinsin mi?', 'Filme verilen bütün puanlar ve yorumlar da silinir. Bu işlem geri alınamaz.', 'Filmi sil', async () => { await store.deleteFilm(id); location.hash = 'yonet'; await done('Film silindi.'); }),
  'star-form': () => openSheet('Yıldız ver', `<form data-form="star"><label for="f-memberId">Kime?</label><select id="f-memberId" name="memberId" required><option value="">Üye seç</option>${active().map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select><fieldset class="give"><legend>Kaç yıldız?</legend><div>${[1, 2, 3, 4, 5].map(k => `<label><input type="radio" name="count" value="${k}" aria-label="${k} yıldız"${k === 1 ? ' checked' : ''}>${icon('yildiz')}</label>`).join('')}<output>1 yıldız</output></div></fieldset>${field('reason', 'Sebebi (isteğe bağlı)', 'maxlength="140"')}<button class="main">Yıldızı ver</button></form>`),
  stars: starSheet,
  seen: id => { location.hash = `izlenen/${id}`; },
  'unstar-form': () => openSheet('Yıldız sil', `<form data-form="unstar"><label for="f-memberId">Kimden?</label><select id="f-memberId" name="memberId" required><option value="">Üye seç</option>${active().filter(m => starsOf(m.id)).map(m => `<option value="${esc(m.id)}">${esc(m.name)} (${starsOf(m.id)} yıldız)</option>`).join('')}</select>${field('reason', 'Sebebi (isteğe bağlı)', 'maxlength="140"')}<button class="main">Yıldızı sil</button></form>`),
  'party-form': () => openSheet('Doğum günü kutla', `<form data-form="party"><label for="f-memberId">Kimin doğum günü?</label><select id="f-memberId" name="memberId" required><option value="">Üye seç</option>${active().filter(m => !m.party).sort(byName).map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select><p class="hint left">Yalnızca bugün geçerlidir. Üye bugün uygulamaya girince animasyonu görür ve “Doğum günü” sebebiyle bir yıldız kazanır. Girmezse kutlama da yıldız da kalkar.</p><button class="main">Kutlamayı gönder</button></form>`),
  'party-undo': id => ask('Kutlama geri alınsın mı?', `${esc(name(id))} henüz görmedi. Geri alırsan animasyon oynamaz, yıldız da verilmez.`, 'Geri al', async () => { await store.sendParty(id, false); await done('Kutlama geri alındı.'); }),
  'born-list': bornList,
  'born-form': id => { const born = S.members.find(m => m.id === id)?.born; openSheet(esc(name(id)), `<form data-form="born" data-id="${esc(id)}">${field('born', 'Doğum tarihi', `type="date" required min="1900-01-01" max="${new Date().toLocaleDateString('sv')}"`, born || '')}<button class="main">Kaydet</button></form>${born ? `<div class="acts add">${btn('born-clear', 'Tarihi sil', 'quiet', `data-id="${esc(id)}"`)}</div>` : ''}`); },
  'born-clear': async id => { await store.setBorn(id, null); await refresh(); bornList(); toast('Doğum tarihi silindi.'); },
  plan: votePlan,
  plans: planSheet,
  'rate-for': rateSheet,
  'past-open': async () => { const on = !S.pastOpen; await store.setPastOpen(on); await done(on ? 'Geçmiş filmler puanlamaya açıldı.' : 'Geçmiş filmler puanlamaya kapandı.'); },
  comment: key => { const [film, id] = key.split('/'); commentSheet(S.films.find(f => f.id === film), id); },
  'news-form': () => openSheet('Duyuru yaz', `<form data-form="news"><label for="f-text">Duyuru</label><textarea id="f-text" name="text" rows="4" required maxlength="1000"></textarea><label class="check"><input type="checkbox" name="push"> Bildirim olarak da gönder</label><button class="main">Yayınla</button></form>`),
  'rules-form': () => openSheet('Grup kuralları', `<form data-form="rules"><label for="f-text">Yazdığın gibi görünür <small>(başına 1. ya da - koyduğun satırlar madde olur)</small></label><textarea id="f-text" name="text" rows="8" maxlength="3000">${esc(S.rules || '')}</textarea><button class="main">Kaydet</button></form>`),
  'push-form': () => openSheet('Bildirim gönder', `<form data-form="push"><label for="f-to">Kime?</label><select id="f-to" name="to"><option value="">Herkese</option><option value="some">Seçtiğim üyelere</option></select>
    <fieldset class="picks" hidden><legend>Üyeleri seç</legend>${active().sort((a, b) => a.name.localeCompare(b.name, 'tr')).map(m => `<label class="check"><input type="checkbox" name="who" value="${esc(m.id)}">${avatar(m)}<span>${esc(m.name)}</span></label>`).join('')}</fieldset>
    ${field('title', 'Başlık <small>(isteğe bağlı)</small>', 'maxlength="40" autocomplete="off"')}
    <label for="f-text">Mesaj</label><textarea id="f-text" name="text" rows="4" required maxlength="240"></textarea>
    <p class="hint left">Bildirimi açık olanlara bir dakika içinde gider, uygulamada görünmez. Uzun mesajın sonu, bildirim açılınca okunur; önemli kısmı başa yaz.</p><button class="main">Gönder</button></form>`),
  'del-news': id => ask('Duyuru silinsin mi?', 'Duyuru herkesin ekranından kalkar.', 'Duyuruyu sil', async () => { await store.deleteNews(id); await done('Duyuru silindi.'); }),
  'name-form': () => openSheet('Adını değiştir', `<form data-form="rename">${nameField(S.me.name)}<p class="hint">Harfler küçük yazılır. Yeni adın giriş bilgin de olur, bir dahaki girişte onu yazarsın.</p><button class="main">Kaydet</button></form>`),
  'bg-form': () => { bgPick = S.me.bg; openSheet('Arka plan rengi', `<form data-form="bg">${colorPicker()}<button class="main">Kaydet</button></form>`); },
  'add-form': () => openSheet('Üye ekle', `<form data-form="add">${nameField()}<p class="hint">Üye bu adla giriş yapar. Çizimi olmayan üyelerde ismin baş harfi görünür.</p><button class="main">Ekle</button></form>`),
  member: id => !S.members.find(m => m.id === id)?.active ? openSheet(esc(name(id)), `<p>Şu an pasif. Aktif yapınca grupta yeniden görünür ve eskisi gibi adıyla giriş yapar.</p><div class="acts">${btn('restore-member', 'Aktif yap', 'main', `data-id="${esc(id)}"`)}</div>`) : openSheet(esc(name(id)), `<p>Giriş yaparken yazdığı ad: ${esc(name(id))}</p><div class="acts">${btn('make-mod', 'Başkan yap', '', `data-id="${esc(id)}"`)}${btn('del-member', 'Pasif yap', '', `data-id="${esc(id)}"`)}</div>`),
  'make-mod': id => ask('Başkanlık devredilsin mi?', `${esc(name(id))} başkan olur, sen normal üye olursun.`, 'Devret', async () => { await store.makeMod(id); location.hash = 'film'; await done('Başkanlık devredildi.'); }),
  'del-member': id => ask('Üye pasif yapılsın mı?', `${esc(name(id))} grupta görünmez ve giriş yapamaz. Puanları ve yorumları filmlerde kalır. İstediğin zaman Yönet sayfasından yeniden aktif yaparsın.`, 'Pasif yap', async () => { await store.removeMember(id); await done(`${name(id)} pasif yapıldı.`); }),
  'restore-member': async id => { await store.restoreMember(id); await done(`${name(id)} yeniden aktif.`); },
  'renew-code': () => ask('Davet kodu yenilensin mi?', 'Eski davet linkiyle artık giriş yapılamaz. Şimdi girmiş olanlar etkilenmez; gruba yeni linki göndermen gerekir.', 'Kodu yenile', async () => { await store.renewCode(); await done('Davet kodu yenilendi.'); }),
  'replay-form': () => openSheet('Animasyonu oynat', `<p>Hangi üyenin göreceği hâli oynasın?</p><div class="acts">${btn('replay', 'İlk kez giren üye', 'main', 'data-id="new"')}${btn('replay', 'Profili hazır üye', '', 'data-id="old"')}${btn('replay', 'Sonraki açılışlar', '', 'data-id="open"')}${btn('replay', 'Yıldız kazanınca', '', 'data-id="star"')}${btn('replay', 'Üç yıldız birden', '', 'data-id="star3"')}${btn('replay', 'Doğum günü', '', 'data-id="dogum"')}${btn('replay', '10. film', '', 'data-id="film10"')}${btn('replay', '25. film', '', 'data-id="film25"')}${btn('replay', '50. film', '', 'data-id="film50"')}</div>`),
  replay,
  'replay-end': () => { asNew = false; bgPick = ''; render(); },
  'reset-demo': () => ask('Örnek veriler sıfırlansın mı?', 'Denerken yaptığın bütün değişiklikler silinir.', 'Sıfırla', async () => { await store.resetDemo(); draft = null; localStorage.removeItem(INVITE); location.hash = ''; await done('Örnek veriler yenilendi.'); }),
  'share-film': () => share(texts.film(current())),
  'share-remind': () => share(texts.remind(current())),
  'share-results': id => share(texts.results(S.films.find(f => f.id === id))),
  'share-pending': () => { share(pending); closeSheet(); },
  'share-invite': () => share(texts.invite()),
};

async function filmData(d, el) {
  const id = el.dataset.id, old = S.films.find(f => f.id === id), file = el.elements.poster.files[0];
  const poster = file ? await shrink(file) : picked ? picked : d.noPoster ? '' : old?.poster || null;
  return { old, data: { id, title: d.title, director: d.director, year: +d.year, minutes: +d.minutes, note: d.note, genre: d.genre, overview: d.overview, imdbId: d.imdbId, imdbRating: +d.imdbRating, poster } };
}

// Formdaki gün ve saatler: hepsi boş olabilir ya da yalnızca gün yazılabilir.
function talkTime({ day, start, end }) {
  if (end && !start) throw Error('Bitiş saatini yazdın, başlangıç saatini de yaz.');
  if (start && !day) throw Error('Saat yazdın, yorumlama gününü de seç.');
  if (!start) return { startAt: null, rateAt: null, day: day || null };
  if (!end) return { startAt: new Date(`${day}T${start}`).toISOString(), rateAt: null, day: null };   // bitişi belirsiz
  const a = new Date(`${day}T${start}`), b = new Date(`${day}T${end}`);
  if (b <= a) b.setDate(b.getDate() + 1);   // gece yarısını geçen aralık
  return { startAt: a.toISOString(), rateAt: b.toISOString(), day: null };
}

// Puanlama bitişi: yalnızca gün yazılırsa o günün sonu.
function closeTime({ closeDay, closeTime }) {
  if (closeTime && !closeDay) throw Error('Puanlama bitişinin gününü de seç.');
  return closeDay ? new Date(`${closeDay}T${closeTime || '23:59'}`).toISOString() : null;
}
// Elle yazılan puan: 7,5 ya da 7.5
function readScore(text) {
  const v = text.trim().replace(',', '.'), n = Math.round(+v * 10) / 10;
  return /^\d+(\.\d)?$/.test(v) && n >= CONFIG.scoreMin && n <= CONFIG.scoreMax ? n : null;
}

const forms = {
  login: async d => {
    const code = d.code?.trim() || invite();
    try { await store.login(code, d.name); }
    catch (e) { if (e.badCode && !askCode) { askCode = true; render(); $('#f-name').value = d.name; } throw e; }
    localStorage.setItem(INVITE, code); askCode = false; await refresh(); renewPush();
  },
  bg: async () => {
    if (asNew) {               // gösterim: sunucuya hiçbir şey yazılmaz
      const exit = leaveWelcome(); await exit.gone;
      starAt = performance.now() + 2500; asNew = false; bgPick = ''; render();
      if (onFilm()) exit.land();
      return toast('Gösterim bitti, rengin değişmedi.');
    }
    const first = !S.me.bg, exit = first && leaveWelcome();
    try { await Promise.all([store.setBg(bgPick), exit?.gone]); } catch (e) { exit?.undo?.(); throw e; }
    if (first) starAt = performance.now() + 2500;
    bgPick = ''; asNew = false; closeSheet(); await refresh();
    if (first && onFilm()) exit.land();
    toast(first ? 'Profilin hazır.' : 'Rengin değişti.');
  },
  rename: async d => { await store.rename(cleanName(d.name)); await done('Adın değişti.'); },
  add: async d => { await store.addMember(cleanName(d.name)); await done('Üye eklendi.'); },
  rating: async (d, el) => {
    if (!$('#score').dataset.set) throw Error('Önce puanını seç.');
    const film = el.dataset.film, before = Math.max(seenCount(), S.me.filmTop || 0);   // puanını geri alıp yeniden verince kutlama tekrarlanmaz
    draft = null; closeSheet();
    const saved = writeRating(film, { score: +d.score, comment: d.comment.trim() }), stop = stopBetween(before, seenCount()), card = $('.rated');
    if (card) { card.classList.add('fresh'); card.scrollIntoView({ block: 'center' }); }
    if (stop) await reel(stop, film);
    if (await saved) toast('Puanın kaydedildi.');
  },
  film: async (d, el) => {
    const { old, data } = await filmData(d, el);
    await store.saveFilm({ ...data, ...(old && over(old) ? { startAt: old.startAt, rateAt: old.rateAt, day: old.day } : talkTime(d)), closeAt: closeTime(d) });
    await done('Film kaydedildi.');
  },
  oldFilm: async (d, el, by) => {
    const ratings = {};
    for (const i of el.querySelectorAll('.scores input')) {
      const v = i.value.trim(), n = readScore(v);
      if (v && n == null) { i.focus(); throw Error(`${name(i.name.slice(2))}: puan ${CONFIG.scoreMin} ile ${CONFIG.scoreMax} arasında olmalı, en fazla bir ondalıkla (7,5 gibi).`); }
      if (v || S.ratings.some(r => r.filmId === el.dataset.id && 'p:' + r.memberId === i.name)) ratings[i.name.slice(2)] = v ? n : null;
    }
    if (inArchive(d.title, el.dataset.id) && el.dataset.twice !== d.title) { el.dataset.twice = d.title; throw Error('Bu film arşivde zaten var. Yine de eklemek için bir daha kaydet.'); }
    const { data } = await filmData(d, el), [y, m, g] = d.date.split('-').map(Number);
    await store.saveOldFilm({ ...data, ratings, rateAt: new Date(Math.min(new Date(y, m - 1, g, 12), now() - 6e4)).toISOString() });
    oldDate = d.date;
    if (by?.value !== 'more') return done('Film ve puanlar kaydedildi.');
    await refresh(); oldForm(); sheet.scrollTop = 0; toast(`${d.title} kaydedildi. Sıradakini ekleyebilirsin.`);
  },
  rateFor: async (d, el) => {
    const n = readScore(d.score);
    if (n == null) throw Error(`Puan ${CONFIG.scoreMin} ile ${CONFIG.scoreMax} arasında olmalı, en fazla bir ondalıkla (7,5 gibi).`);
    await store.setRating(el.dataset.id, d.film, n, d.comment); await done(`${name(el.dataset.id)}: puan kaydedildi.`);
  },
  star: async d => {
    const n = +d.count, won = `${n > 1 ? n : 'bir'} yıldız kazandı`;
    await store.addStar(d.memberId, d.reason, n); await refresh();
    offerShare(`${esc(name(d.memberId))} ${won}`, `⭐ *${name(d.memberId)}* ${won}!${d.reason.trim() ? `\n${d.reason.trim()}` : ''}`);
  },
  party: async d => { await store.sendParty(d.memberId, true); await done(`${name(d.memberId)} için kutlama hazır.`); },
  born: async (d, el) => { await store.setBorn(el.dataset.id, d.born); await refresh(); bornList(); toast(`${name(el.dataset.id)}: doğum tarihi kaydedildi.`); },
  unstar: async d => { await store.removeStar(d.memberId, d.reason); await done(`${name(d.memberId)}: bir yıldız silindi.`); },
  rules: async d => { await store.setRules(d.text); await done('Grup kuralları kaydedildi.'); },
  push: async (d, el) => {
    const who = d.to ? [...el.querySelectorAll('[name=who]:checked')].map(i => i.value) : null;
    if (who && !who.length) throw Error('En az bir üye seç.');
    const n = await store.sendPush(who, d.title, d.text), off = who ? who.length - n : 0;
    if (!n) throw Error(who ? 'Seçtiklerinin bildirimleri kapalı, gönderilmedi.' : 'Bildirimi açık üye yok, gönderilmedi.');
    closeSheet(); toast(store.isDemo ? 'Deneme sürümünde bildirim gerçekten gitmez.' : `Bildirim ${n} kişiye gidiyor.${off ? ` ${off} kişinin bildirimleri kapalı.` : ''}`);
  },
  news: async d => { await store.addNews(d.text, !!d.push); await refresh(); offerShare('Duyuru yayınlandı', `📣 ${d.text}`); },
};

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  try { await acts[b.dataset.act](b.dataset.id); } catch (err) { toast(err.message); }
});
document.addEventListener('change', e => {
  if (e.target.dataset.stat) { setStat(e.target.dataset.stat, e.target.value); render(); }
  if (e.target.id === 'f-to') e.target.form.querySelector('.picks').hidden = !e.target.value;
  if (!e.target.matches('.give input')) return;
  const n = +e.target.value, f = e.target.form;
  f.querySelector('.give output').textContent = `${n} yıldız`; f.querySelector('.main').textContent = n > 1 ? `${n} yıldız ver` : 'Yıldızı ver';
});
document.addEventListener('submit', async e => {
  const el = e.target, fn = forms[el.dataset.form];
  if (!fn) return;
  e.preventDefault();
  const bs = el.querySelectorAll('button.main,button.more'); bs.forEach(b => { b.disabled = true; });
  try { await fn(Object.fromEntries(new FormData(el)), el, e.submitter); } catch (err) { toast(err.message); }
  finally { bs.forEach(b => { b.disabled = false; }); }
});
function pickScore() {
  const s = $('#score'); s.dataset.set = 1;
  $('#score-out').textContent = num(+s.value);
  $('#how').textContent = '';
  $('#dial .v').setAttribute('stroke-dasharray', `${pct(+s.value)} 100`);
}
const keepDraft = () => {
  const el = document.querySelector('[data-form=rating]');
  draft = { filmId: el.dataset.film, score: $('#score').dataset.set ? +$('#score').value : null, comment: $('#comment').value };
};
// Yorum alanı yazdıkça uzar; ekranın yarısını geçince kendi içinde kayar.
function grow(t) {
  if (!t) return;
  const y = scrollY; t.style.height = 'auto'; t.style.height = `${Math.min(t.scrollHeight + 3, innerHeight / 2)}px`; scrollTo(0, y);
}
document.addEventListener('input', e => {
  if (e.target.name === 'comment') grow(e.target);
  if (e.target.id === 'score') pickScore();
  if (e.target.id === 'f-search') searchSoon(e.target.value);
  if (e.target.id === 'find') { query = e.target.value; listAgain(); }
  if (e.target.closest('[data-form=rating]')) keepDraft();
});
// Puan halkası: parmak nereye giderse halka oraya kadar dolar.
let turning = false;
function turn(e, first) {
  const dial = $('#dial'), s = $('#score');
  if (!dial) return false;
  const r = dial.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2;
  if (first && Math.hypot(x, y) < r.width * 0.27) return false;       // ortadaki yazıya dokunmak puan sayılmaz
  const part = (Math.atan2(x, -y) / (2 * Math.PI) + 1) % 1;
  let v = part * CONFIG.scoreMax;
  if (!first && Math.abs(v - s.value) > CONFIG.scoreMax / 2) v = +s.value > CONFIG.scoreMax / 2 ? CONFIG.scoreMax : CONFIG.scoreMin; // tepeden geçince 10'dan 1'e atlamasın
  s.value = Math.min(CONFIG.scoreMax, Math.max(CONFIG.scoreMin, v));
  pickScore(); keepDraft();
  return true;
}
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#dial') || !turn(e, true)) return;
  turning = true; e.preventDefault(); document.activeElement?.blur();
});
document.addEventListener('pointermove', e => { if (turning) turn(e); });
for (const end of ['pointerup', 'pointercancel']) document.addEventListener(end, () => { turning = false; });
// Sitede açık olandan farklı bir sürüm var mı? (index.html içindeki app.js?v=...)
async function newVersion() {
  try {
    const html = await (await fetch(location.pathname, { cache: 'no-cache' })).text(), v = html.match(/js\/app\.js\?v=(\d+)/)?.[1];
    return !!v && v !== VERSION;
  } catch { return false; }
}
// Ekranı en üstten aşağı çekince veriler yenilenir; yeni sürüm yayınlandıysa sayfa onunla açılır. Yazılmakta olan puan ve yorum (draft) korunur.
const PULL = 70, ptr = document.createElement('div');
ptr.id = 'ptr'; ptr.setAttribute('aria-hidden', 'true'); ptr.innerHTML = '<img src="icons/misir.png" width="50" height="50" alt=""><span></span>';
document.body.append(ptr);
let pull = null, loading = false;
const ptrSay = t => { ptr.lastChild.textContent = t; };
const ptrMove = d => { ptr.style.transform = `translate(-50%, ${d}px)`; ptr.firstChild.style.transform = `rotate(${Math.min(0, d - PULL) * 3}deg)`; ptr.classList.toggle('ready', d >= PULL); ptrSay(d >= PULL ? 'Bırak, yenilensin' : 'Yenilemek için çek'); };
const ptrEnd = () => { pull = null; ptr.classList.remove('drag', 'ready', 'spin'); ptr.style.transform = ''; };
document.addEventListener('touchstart', e => {
  pull = S && !loading && !sheet.open && !turning && scrollY <= 0 && e.touches.length === 1 && !e.target.closest('#dial,.manage,textarea,input,select')
    ? { x: e.touches[0].clientX, y: e.touches[0].clientY, d: 0, on: false } : null;
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!pull) return;
  const dx = e.touches[0].clientX - pull.x, dy = e.touches[0].clientY - pull.y;
  if (e.touches.length > 1) return ptrEnd();
  if (!pull.on) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (dy < Math.abs(dx) || scrollY > 0) { pull = null; return; }   // yana ya da yukarı kaydırma
    pull.on = true; ptr.classList.add('drag');
  }
  if (e.cancelable) e.preventDefault();
  pull.d = Math.min(PULL + 30, Math.max(0, dy * 0.5)); ptrMove(pull.d);
}, { passive: false });
document.addEventListener('touchend', async () => {
  if (!pull?.on) { pull = null; return; }
  if (pull.d < PULL) return ptrEnd();
  pull = null; loading = true; ptr.classList.remove('drag'); ptrMove(PULL); ptrSay('Yenileniyor…'); ptr.classList.add('spin');
  try {
    const [fresh] = await Promise.all([newVersion(), refresh(), new Promise(r => setTimeout(r, 700))]);
    if (fresh) { sessionStorage.setItem('yeni-surum', JSON.stringify(draft)); location.reload(); return; }
    toast('Güncel, yenilendi.');
  }
  catch (err) { toast(err.message); }
  finally { loading = false; ptrEnd(); }
});
document.addEventListener('touchcancel', ptrEnd);
document.addEventListener('change', e => {
  if (e.target.id !== 'sort') return;
  sort = e.target.value;
  listAgain();
});
// Arama kutusunda Enter formu kaydetmesin; puan kutusunda sıradaki üyeye geçsin.
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'find') return e.target.blur();   // klavye kapansın, sonuçlar görünsün
  if (e.key !== 'Enter' || !e.target.matches?.('#f-search,.scores input')) return;
  e.preventDefault();
  if (e.target.id !== 'f-search') { const all = [...e.target.form.querySelectorAll('.scores input')]; (all[all.indexOf(e.target) + 1] || e.target).focus(); }
});
// Uzun film formu yanlışlıkla dışarı dokununca kapanıp yazılanları silmesin.
sheet.addEventListener('click', e => { if (e.target === sheet && !sheet.querySelector('#f-title,#f-comment')) closeSheet(); });
addEventListener('hashchange', render);
addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); installEvent = e;
  // Yeniden çizmek açılış animasyonunu keser; ekran yerleşince eklenir.
  setTimeout(() => { if (S && !sheet.open && !draft && !document.activeElement?.matches('input,textarea,select')) render(); }, 2500);
});

setInterval(() => {
  if (!revealAt) return;
  if (revealAt <= now()) { revealAt = null; quiet(true); return; }
  const c = $('#count'), f = current();
  if (c && f?.rateAt) c.innerHTML = countdown(f);
}, 5000);
// Uygulama arka plandan dönünce güncel veriyi al.
document.addEventListener('visibilitychange', () => { quiet(); });
setInterval(() => quiet(), 60000);

store.onPoster = async f => { await warmPosters([f]); document.querySelectorAll(`[data-poster="${CSS.escape(f.id)}"]`).forEach(el => { el.outerHTML = poster(f, el.className.replace('poster', '').trim(), !!el.closest('#list')); }); };
readInvite();
const updated = sessionStorage.getItem('yeni-surum');   // çekince yeni sürüme geçildi: yarım kalan puan geri gelsin
if (updated) { sessionStorage.removeItem('yeni-surum'); draft = JSON.parse(updated); }
start().then(() => { renewPush(); if (updated) toast('Uygulama güncellendi.'); });
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
