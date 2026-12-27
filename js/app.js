import { CONFIG } from './config.js';
import { store } from './store.js';
import { esc, num, avg, day, when, localInput, icon, poster, shrink } from './ui.js';

const $ = s => document.querySelector(s);
const app = $('#app'), sheet = $('#sheet');
let S = null;               // ekrandaki veri
let period = 'all';         // yıldız tablosu dönemi
let authMode = 'login';
let installEvent = null;
let draft = null;           // kaydedilmemiş puan: { filmId, score, comment }
let revealAt = null;        // sonuçların açılacağı an; gelince ekran yenilenir

/* ---------- veri yardımcıları ---------- */
const now = () => Date.now() + (S?.skew || 0);   // sunucu saatine göre; telefonun saati yanlış olabilir
const open = f => new Date(f.rateAt) <= now();
const name = id => S.members.find(m => m.id === id)?.name || 'Eski üye';
const active = () => S.members.filter(m => m.active);
const ratingsOf = f => S.ratings.filter(r => r.filmId === f.id);
const mine = f => S.ratings.find(r => r.filmId === f.id && r.memberId === S.me.id);
const mean = f => { const r = ratingsOf(f); return r.length ? r.reduce((t, x) => t + x.score, 0) / r.length : null; };
const missing = f => active().filter(m => !(S.rated[f.id] || []).includes(m.id));
const meta = f => [f.director, f.year, f.minutes && `${f.minutes} dk`].filter(Boolean).map(esc).join(', ');
const imdb = f => f.imdbRating && (CONFIG.imdbBeforeResults || open(f)) ? `IMDb ${avg(f.imdbRating)}` : '';
const extra = f => [f.genre && esc(f.genre), imdb(f) && (/^tt\d+$/.test(f.imdbId) ? `<a href="https://www.imdb.com/title/${f.imdbId}/" target="_blank" rel="noopener">${imdb(f)}</a>` : imdb(f))].filter(Boolean).map(x => `<p>${x}</p>`).join('');
const plot = f => f.overview ? `<details><summary>Konusu</summary><p>${esc(f.overview)}</p></details>` : '';
const past = () => S.films.filter(open).reverse();
const current = () => S.films.find(f => !open(f));
const appUrl = () => location.origin + location.pathname;

/* ---------- parçalar ---------- */
const btn = (act, label, cls = '', data = '') => `<button type="button" class="${cls}" data-act="${act}" ${data}>${label}</button>`;
const empty = (title, text) => `<div class="empty"><h3>${title}</h3><p>${text}</p></div>`;

function countdown(f) {
  const ms = Math.max(0, new Date(f.rateAt) - now()), m = Math.ceil(ms / 6e4);
  const parts = [[Math.floor(m / 1440), 'gün'], [Math.floor(m / 60) % 24, 'saat'], [m % 60, 'dakika']];
  return parts.map(([n, l]) => `<span><b>${n}</b> ${l}</span>`).join('');
}

function ratingForm(f) {
  const old = mine(f), late = open(f);
  if (old && late) return '';
  const d = draft?.filmId === f.id ? draft : { score: old?.score ?? null, comment: old?.comment ?? '' };
  const mid = (CONFIG.scoreMin + CONFIG.scoreMax) / 2;
  const start = CONFIG.scoreMin + Math.round((mid - CONFIG.scoreMin) / CONFIG.scoreStep) * CONFIG.scoreStep;
  return `<form class="rate" data-form="rating" data-film="${f.id}">
    <div class="rate-top"><h2>${old ? 'Puanın kayıtlı' : 'Puanın'}</h2><output id="score-out" for="score">${d.score == null ? '–' : num(d.score)}</output></div>
    <div class="slide">${btn('nudge', '−', '', `data-id="-1" aria-label="Puanı ${num(CONFIG.scoreStep)} azalt"`)}<input id="score" name="score" type="range" min="${CONFIG.scoreMin}" max="${CONFIG.scoreMax}" step="${CONFIG.scoreStep}" value="${d.score ?? start}" data-set="${d.score == null ? '' : 1}" aria-label="Puan">${btn('nudge', '+', '', `data-id="1" aria-label="Puanı ${num(CONFIG.scoreStep)} artır"`)}</div>
    <div class="ends"><span>${CONFIG.scoreMin}</span><span>${CONFIG.scoreMax}</span></div>
    <label for="comment">Yorumun <small>(isteğe bağlı)</small></label>
    <textarea id="comment" name="comment" rows="3" maxlength="1000">${esc(d.comment)}</textarea>
    <button class="main">${old ? 'Değişikliği kaydet' : 'Puanı kaydet'}</button>
    <p class="hint">${late ? 'Sonuçlar açık. Kaydettikten sonra puanını değiştiremezsin.' : 'Sonuçlar açılana kadar puanını ve yorumunu yalnızca sen görürsün.'}</p>
  </form>`;
}

function results(f) {
  const rs = ratingsOf(f).sort((a, b) => b.score - a.score), m = mean(f);
  if (!rs.length) return empty('Bu filme puan verilmedi', 'İlk puanı sen verebilirsin.');
  return `<section class="results"><div class="score"><b>${avg(m)}</b><span>${rs.length} kişinin ortalaması${f.imdbRating ? `<br>IMDb puanı ${avg(f.imdbRating)}` : ''}</span></div>
    <ul class="votes">${rs.map(r => `<li><div class="vote"><strong>${esc(name(r.memberId))}</strong><i><u style="width:${r.score / CONFIG.scoreMax * 100}%"></u></i><b>${num(r.score)}</b></div>${r.comment ? `<p>${esc(r.comment)}</p>` : ''}</li>`).join('')}</ul></section>`;
}

const filmRow = f => {
  const m = mean(f);
  return `<a class="row" href="#film/${f.id}">${poster(f, 'mini')}<span><strong>${esc(f.title)}</strong><small>${meta(f)}</small><small>${day(f.rateAt)}</small></span><b class="big">${m == null ? '–' : avg(m)}</b></a>`;
};

/* ---------- ekranlar ---------- */
function viewHome() {
  const cur = current(), last = past()[0];
  const fresh = last && now() - new Date(last.rateAt) < CONFIG.resultsHours * 36e5;
  const f = fresh ? last : cur, other = fresh ? cur : last;
  const news = [...S.news].sort((a, b) => b.at.localeCompare(a.at))[0];
  if (!f) return `<header class="curtain short"><h1>Perde henüz kapalı</h1></header><main>${S.me.isMod
    ? `<div class="empty"><h3>Haftanın filmini ekle</h3><p>Film eklenince geri sayım başlar ve herkes puanını girebilir.</p>${btn('film-form', 'Film ekle', 'main')}</div>`
    : empty('Sıradaki film bekleniyor', 'Moderatör filmi duyurunca burada göreceksin.')}${last ? `<h2>Son izlenen</h2>${filmRow(last)}` : ''}</main>`;
  const total = active().length, done = total - missing(f).length;
  return `<header class="curtain">${poster(f, 'hero')}<div class="title"><p>${open(f) ? 'Sonuçlar açıldı' : 'Bu haftanın filmi'}</p><h1>${esc(f.title)}</h1><p>${meta(f)}</p>${extra(f)}</div></header>
  <main>${open(f) ? '' : `<section class="ticket"><div class="count" id="count">${countdown(f)}</div><p>${when(f.rateAt)}</p></section>`}
    ${f.note ? `<p class="note">${esc(f.note)}</p>` : ''}${plot(f)}
    ${open(f) ? results(f) + ratingForm(f) : ratingForm(f) + `<section><h2>${done === total ? 'Herkes puan verdi' : `${total} kişiden ${done} kişi puan verdi`}</h2><ul class="people">${active().map(m => `<li class="${(S.rated[f.id] || []).includes(m.id) ? 'on' : ''}">${esc(m.name)}</li>`).join('')}</ul></section>`}
    ${news ? `<section class="news"><h2>Son duyuru</h2><p>${esc(news.text)}</p><small>${day(news.at)}</small></section>` : ''}
    ${other ? `<section><h2>${fresh ? 'Sıradaki film' : 'Geçen film'}</h2>${filmRow(other)}</section>` : ''}
    ${installCard()}</main>`;
}

function viewArchive() {
  const list = past();
  return `<header class="bar"><h1>Arşiv</h1></header><main>${list.length
    ? `<section><label for="sort">Sırala</label><select id="sort"><option value="new">En yeni</option><option value="top">En yüksek puan</option></select><div id="list">${list.map(filmRow).join('')}</div></section>`
    : empty('Arşiv boş', 'Sonuçları açılan filmler burada birikir.')}</main>`;
}

function viewFilm(id) {
  const f = S.films.find(f => f.id === id);
  if (!f) return `<header class="bar"><a class="back" href="#arsiv">${icon('geri')}Arşiv</a><h1>Film bulunamadı</h1></header><main></main>`;
  return `<header class="curtain"><a class="back" href="#arsiv">${icon('geri')}Arşiv</a>${poster(f, 'hero')}<div class="title"><h1>${esc(f.title)}</h1><p>${meta(f)}</p>${extra(f)}<p>${day(f.rateAt)}</p></div></header>
  <main>${f.note ? `<p class="note">${esc(f.note)}</p>` : ''}${plot(f)}${open(f) ? results(f) : `<p class="note">Sonuçlar ${when(f.rateAt)} açılacak.</p>`}${ratingForm(f)}
  ${S.me.isMod ? `<div class="acts">${open(f) ? btn('share-results', 'Sonuçları paylaş', '', `data-id="${f.id}"`) : ''}${btn('film-form', 'Filmi düzenle', '', `data-id="${f.id}"`)}</div>` : ''}</main>`;
}

function viewStars() {
  const now = new Date();
  const inPeriod = s => period === 'all' || (d => d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear())(new Date(s.at));
  const stars = S.stars.filter(inPeriod).sort((a, b) => b.at.localeCompare(a.at));
  const table = active().map(m => ({ m, n: stars.filter(s => s.memberId === m.id).length })).filter(x => x.n).sort((a, b) => b.n - a.n || a.m.name.localeCompare(b.m.name, 'tr'));
  return `<header class="bar gold"><h1>Yıldızlar</h1>${S.me.isMod ? btn('star-form', 'Yıldız ver', 'main') : ''}</header><main>
    <div class="seg" role="group" aria-label="Dönem">${[['all', 'Tüm zamanlar'], ['month', 'Bu ay']].map(([k, l]) => `<button type="button" data-act="period" data-id="${k}" aria-pressed="${period === k}">${l}</button>`).join('')}</div>
    ${table.length ? `<ol class="board">${table.map(x => `<li><b>${table.findIndex(y => y.n === x.n) + 1}</b><strong>${esc(x.m.name)}</strong><span class="stars" role="img" aria-label="${x.n} yıldız">${x.n > 5 ? `${icon('yildiz')}<b>${x.n}</b>` : icon('yildiz').repeat(x.n)}</span></li>`).join('')}</ol>
    <section><h2>Neden verildi?</h2><ul class="log">${stars.map(s => `<li><div><strong>${esc(name(s.memberId))}</strong><p>${esc(s.reason)}</p><small>${day(s.at)}</small></div>${S.me.isMod ? btn('del-star', 'Geri al', 'quiet', `data-id="${s.id}"`) : ''}</li>`).join('')}</ul></section>`
    : empty('Bu dönemde yıldız yok', 'Moderatör, öne çıkan üyelere yıldız verdiğinde burada görünür.')}</main>`;
}

function viewGroup() {
  const news = [...S.news].sort((a, b) => b.at.localeCompare(a.at));
  return `<header class="bar"><h1>Grup</h1></header><main>
    <section><h2>Duyurular</h2>${news.length ? `<ul class="log">${news.map(n => `<li><div><p>${esc(n.text)}</p><small>${day(n.at)}</small></div>${S.me.isMod ? btn('del-news', 'Sil', 'quiet', `data-id="${n.id}"`) : ''}</li>`).join('')}</ul>` : '<p>Henüz duyuru yok.</p>'}</section>
    <section><h2>${active().length} üye</h2><ul class="people">${active().map(m => `<li>${esc(m.name)}${m.isMod ? ' (moderatör)' : ''}</li>`).join('')}</ul></section>
    <section><h2>Hesabın</h2><p>${esc(S.me.name)} olarak giriş yaptın.</p><div class="acts">${btn('pin-form', 'PIN değiştir')}${btn('logout', 'Çıkış yap')}</div></section>
    ${installCard()}
    <section class="credit"><a href="https://www.themoviedb.org/" target="_blank" rel="noopener"><img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg" alt="TMDB" width="92" loading="lazy"></a><p>Film bilgileri ve afişler TMDB'den, IMDb puanları OMDb'den alınır. This product uses the TMDB API but is not endorsed or certified by TMDB.</p></section>
    ${store.isDemo ? `<section class="demo"><h2>Deneme sürümü</h2><p>Buradaki kişiler, puanlar ve yorumlar örnektir. Yaptığın değişiklikler yalnızca bu cihazda kalır.</p>${btn('reset-demo', 'Örnek verileri sıfırla')}</section>` : ''}</main>`;
}

function viewManage() {
  if (!S.me.isMod) return viewHome();
  const next = S.films.filter(f => !open(f)), cur = next[0], last = past()[0];
  return `<header class="bar"><h1>Yönet</h1></header><main>
    <div class="acts big3">${btn('film-form', 'Film ekle', 'main')}${btn('star-form', 'Yıldız ver')}${btn('news-form', 'Duyuru yaz')}</div>
    <section><h2>WhatsApp'ta paylaş</h2><p>Metin hazır açılır, sen grubu seçip gönderirsin.</p><div class="acts">
      ${cur ? btn('share-film', 'Haftanın filmi') + btn('share-remind', 'Puan hatırlatması') : ''}${last ? btn('share-results', 'Son sonuçlar', '', `data-id="${last.id}"`) : ''}${btn('share-invite', 'Davet')}</div></section>
    <section><h2>Film sırası</h2>${next.length ? `<ul class="log">${next.map((f, i) => `<li><div><strong>${esc(f.title)}</strong><p>${when(f.rateAt)}</p><small>${i ? 'Üyeler henüz görmüyor' : 'Şu an yayında'}</small></div>${btn('film-form', 'Düzenle', 'quiet', `data-id="${f.id}"`)}</li>`).join('')}</ul>` : '<p>Sırada film yok.</p>'}</section>
    <section><h2>Üyeler</h2><p>Davet kodu: <strong class="code">${esc(S.inviteCode)}</strong></p><div class="acts">${btn('renew-code', 'Kodu yenile')}</div>
    <ul class="log">${active().map(m => `<li><div><strong>${esc(m.name)}</strong></div>${m.isMod ? '<small>Moderatör</small>' : btn('member', 'Düzenle', 'quiet', `data-id="${m.id}"`)}</li>`).join('')}</ul></section></main>`;
}

function installCard() {
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) return '';
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (installEvent) return `<section class="install"><h2>Ana ekrana ekle</h2><p>Uygulama gibi tam ekran açılsın.</p>${btn('install', 'Ekle', 'main')}</section>`;
  if (ios) return `<section class="install"><h2>Ana ekrana ekle</h2><p>Safari'de Paylaş düğmesine dokun, sonra “Ana Ekrana Ekle”yi seç.</p></section>`;
  if (/Android/.test(navigator.userAgent)) return `<section class="install"><h2>Ana ekrana ekle</h2><p>Chrome menüsünü aç, “Ana ekrana ekle”yi seç.</p></section>`;
  return '';
}

function viewAuth() {
  const join = authMode === 'join';
  return `<div class="auth"><header class="curtain"><div class="title"><h1>${CONFIG.groupName}</h1><p>Haftanın filmi, gizli puanlar ve yıldızlar</p></div></header><main>
    <div class="seg" role="group" aria-label="Giriş türü"><button type="button" data-act="auth" data-id="login" aria-pressed="${!join}">Giriş yap</button><button type="button" data-act="auth" data-id="join" aria-pressed="${join}">Gruba katıl</button></div>
    <form data-form="${authMode}">
      ${join ? field('code', 'Davet kodu', 'required autocomplete="off" autocapitalize="characters"') : ''}
      ${field('name', 'İsmin', 'required maxlength="30" autocomplete="username"')}
      ${pinField('pin', join ? '4 rakamlı bir PIN belirle' : 'PIN')}
      <button class="main">${join ? 'Katıl' : 'Giriş yap'}</button>
    </form>
    ${store.isDemo ? `<section class="demo"><h2>Deneme sürümü</h2><p>Örnek üyelerden biriyle hemen girebilirsin.</p><div class="acts">${btn('demo', 'Moderatör olarak dene', '', 'data-id="Deniz"')}${btn('demo', 'Üye olarak dene', '', 'data-id="Mert"')}</div></section>` : ''}</main></div>`;
}

const field = (id, label, attrs = '', value = '') => `<label for="f-${id}">${label}</label><input id="f-${id}" name="${id}" value="${esc(value)}" ${attrs}>`;
const pinField = (id, label) => field(id, label, 'type="password" required inputmode="numeric" pattern="[0-9]{4}" maxlength="4" title="4 rakam" autocomplete="off"');

/* ---------- çizim ---------- */
const routes = { film: viewHome, arsiv: viewArchive, yildiz: viewStars, grup: viewGroup, yonet: viewManage };
let lastRoute = null;

let shown = '';             // son çizilen verinin özeti; değişmediyse ekran yeniden çizilmez
const digest = s => s && JSON.stringify({ ...s, now: 0, skew: 0 });
async function refresh() { S = await store.load(); shown = digest(S); render(); }
// Başkalarının değişikliklerini arka planda alır; yazı yazan ya da pencere açan kişiyi bölmez.
// force: sonuçlar açıldı; şimdi yenilenemezse birkaç saniye sonra tekrar denenir.
async function quiet(force) {
  const later = () => { if (force) revealAt = new Date(0); };
  if (!S) return;
  if (document.hidden || sheet.open || document.activeElement?.matches('input:not([type=range]),textarea,select')) return later();
  try {
    const next = await store.load();
    if (sheet.open) return later();
    if (!force && digest(next) === shown) return;
    S = next; shown = digest(next); render();
  } catch { later(); }
}
async function start() {
  try { await refresh(); }
  catch (e) { app.innerHTML = `<header class="curtain short"><h1>${CONFIG.groupName}</h1></header><main><div class="empty"><h3>Açılamadı</h3><p>${esc(e.message)}</p>${btn('retry', 'Tekrar dene', 'main')}</div></main>`; }
}

function render() {
  if (!S) { revealAt = null; app.innerHTML = viewAuth(); return; }
  const [route, id] = location.hash.slice(1).split('/');
  const key = routes[route] ? route : 'film';
  const tabs = [['film', 'Film'], ['arsiv', 'Arşiv'], ['yildiz', 'Yıldızlar'], ['grup', 'Grup']];
  if (S.me.isMod) tabs.push(['yonet', 'Yönet']);
  const tab = id ? 'arsiv' : key;
  app.innerHTML = (id && key === 'film' ? viewFilm(id) : routes[key]()) +
    `<nav aria-label="Bölümler">${tabs.map(([k, l]) => `<a href="#${k}" ${k === tab ? 'aria-current="page"' : ''}>${icon(k)}<span>${l}</span></a>`).join('')}</nav>`;
  const cur = current();
  revealAt = cur ? new Date(cur.rateAt) : null;
  if (location.hash !== lastRoute) { scrollTo(0, 0); lastRoute = location.hash; }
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
    box.innerHTML = `<div class="picked">${img ? `<img src="${img}" alt="Seçilen afiş">` : ''}<p>${esc(d.title)} bilgileri dolduruldu.${d.imdbRating ? '' : ' IMDb puanı bulunamadı.'} Kontrol edip kaydet.</p></div>`;
  } catch (e) { if (box.isConnected) box.innerHTML = `<p class="hint">${esc(e.message)}</p>`; }
}

function filmForm(id) {
  picked = ''; searchNo++; clearTimeout(searchTimer);
  const f = S.films.find(f => f.id === id), last = S.films.at(-1);
  let d = f ? new Date(f.rateAt) : last ? new Date(last.rateAt) : new Date();
  if (!f) { if (!last) d.setHours(21, 0, 0, 0); do d.setDate(d.getDate() + 7); while (d <= new Date()); }
  const locked = f && open(f);
  openSheet(f ? 'Filmi düzenle' : 'Film ekle', `<form data-form="film" data-id="${f?.id || ''}">
    ${store.searchFilms ? `${field('search', 'Filmi ara', 'type="search" autocomplete="off" placeholder="Türkçe veya orijinal adı"')}<div id="found" aria-live="polite"></div>` : ''}
    ${field('title', 'Film adı', 'required maxlength="120"', f?.title)}
    ${field('director', 'Yönetmen', 'maxlength="120"', f?.director)}
    <div class="two"><div>${field('year', 'Yıl', 'type="number" min="1888" max="2100" inputmode="numeric"', f?.year)}</div><div>${field('minutes', 'Süre (dk)', 'type="number" min="1" max="1000" inputmode="numeric"', f?.minutes)}</div></div>
    <div class="two"><div>${field('genre', 'Tür', 'maxlength="120"', f?.genre)}</div><div>${field('imdbRating', 'IMDb puanı', 'type="number" min="1" max="10" step="0.1" inputmode="decimal"', f?.imdbRating)}</div></div>
    <input type="hidden" id="f-imdbId" name="imdbId" value="${esc(f?.imdbId)}">
    ${field('rateAt', 'Sonuçlar ne zaman açılsın?', `type="datetime-local" required ${locked ? 'disabled' : ''}`, localInput(d))}
    <label for="f-overview">Konusu <small>(isteğe bağlı)</small></label><textarea id="f-overview" name="overview" rows="3" maxlength="2000">${esc(f?.overview)}</textarea>
    <label for="f-note">Not <small>(isteğe bağlı)</small></label><textarea id="f-note" name="note" rows="2" maxlength="500">${esc(f?.note)}</textarea>
    <label for="f-poster">Afiş <small>(isteğe bağlı)</small></label><input id="f-poster" name="poster" type="file" accept="image/*">
    ${f?.poster ? '<label class="check"><input type="checkbox" name="noPoster"> Yüklü afişi kaldır</label>' : ''}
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
  film: f => `🎬 Bu haftanın filmi: *${f.title}*${f.year ? ` (${f.year})` : ''}${f.director ? `\nYönetmen: ${f.director}` : ''}${f.genre ? `\nTür: ${f.genre}` : ''}${imdb(f) ? `\n${imdb(f)}` : ''}${f.note ? `\n\n${f.note}` : ''}\n\nPuanlama: ${when(f.rateAt)}\n${appUrl()}`,
  remind: f => { const m = missing(f); return m.length ? `⏰ *${f.title}* için puan vermeyenler: ${m.map(x => x.name).join(', ')}\n\nSonuçlar ${when(f.rateAt)} açılıyor.\n${appUrl()}` : `✅ *${f.title}* için herkes puan verdi. Sonuçlar ${when(f.rateAt)} açılıyor.`; },
  results: f => { const m = mean(f); return `🍿 *${f.title}*${m == null ? '\nBu filme puan verilmedi.' : `\nGrubun puanı: *${avg(m)}*\n\n${ratingsOf(f).sort((a, b) => b.score - a.score).map(r => `${name(r.memberId)}: ${num(r.score)}`).join('\n')}`}\n\nYorumlar: ${appUrl()}`; },
  invite: () => `🎟️ ${CONFIG.groupName} uygulamasına katıl:\n${appUrl()}\nDavet kodu: *${S.inviteCode}*`,
};

/* ---------- olaylar ---------- */
const done = async msg => { closeSheet(); await refresh(); toast(msg); };

const acts = {
  close: closeSheet,
  retry: start,
  confirm: () => onConfirm?.(),
  auth: id => { authMode = id; render(); },
  demo: async id => { await store.login(id, '1234'); await refresh(); },
  logout: async () => { await store.logout(); draft = null; location.hash = ''; await refresh(); },
  nudge: dir => { const s = $('#score'); dir > 0 ? s.stepUp() : s.stepDown(); pickScore(); keepDraft(); },
  period: id => { period = id; render(); },
  install: async () => { const e = installEvent; installEvent = null; await e?.prompt(); render(); },
  'film-form': filmForm,
  'pick-film': pickFilm,
  'del-film': id => ask('Film silinsin mi?', 'Filme verilen bütün puanlar ve yorumlar da silinir. Bu işlem geri alınamaz.', 'Filmi sil', async () => { await store.deleteFilm(id); location.hash = 'yonet'; await done('Film silindi.'); }),
  'star-form': () => openSheet('Yıldız ver', `<form data-form="star"><label for="f-memberId">Kime?</label><select id="f-memberId" name="memberId" required><option value="">Üye seç</option>${active().map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select>${field('reason', 'Sebebi', 'required maxlength="140"')}<button class="main">Yıldızı ver</button></form>`),
  'del-star': id => ask('Yıldız geri alınsın mı?', 'Yıldız üyenin toplamından düşer.', 'Yıldızı geri al', async () => { await store.deleteStar(id); await done('Yıldız geri alındı.'); }),
  'news-form': () => openSheet('Duyuru yaz', `<form data-form="news"><label for="f-text">Duyuru</label><textarea id="f-text" name="text" rows="4" required maxlength="1000"></textarea><button class="main">Yayınla</button></form>`),
  'del-news': id => ask('Duyuru silinsin mi?', 'Duyuru herkesin ekranından kalkar.', 'Duyuruyu sil', async () => { await store.deleteNews(id); await done('Duyuru silindi.'); }),
  'pin-form': () => openSheet('PIN değiştir', `<form data-form="pin">${pinField('old', 'Şimdiki PIN')}${pinField('pin', 'Yeni PIN')}<button class="main">PIN'i değiştir</button></form>`),
  member: id => openSheet(esc(name(id)), `<form data-form="reset-pin" data-id="${esc(id)}">${pinField('pin', 'Yeni PIN (üye unuttuysa)')}<button class="main">PIN'i değiştir</button></form><div class="acts">${btn('make-mod', 'Moderatör yap', '', `data-id="${esc(id)}"`)}${btn('del-member', 'Gruptan çıkar', 'danger', `data-id="${esc(id)}"`)}</div>`),
  'make-mod': id => ask('Moderatörlük devredilsin mi?', `${esc(name(id))} moderatör olur, sen normal üye olursun.`, 'Devret', async () => { await store.makeMod(id); location.hash = 'film'; await done('Moderatörlük devredildi.'); }),
  'del-member': id => ask('Üye çıkarılsın mı?', `${esc(name(id))} artık giriş yapamaz. Eski puanları ve yorumları arşivde kalır.`, 'Gruptan çıkar', async () => { await store.removeMember(id); await done('Üye çıkarıldı.'); }),
  'renew-code': () => ask('Davet kodu yenilensin mi?', 'Eski kodla artık kimse katılamaz. Şimdiki üyeler etkilenmez.', 'Kodu yenile', async () => { await store.renewCode(); await done('Davet kodu yenilendi.'); }),
  'reset-demo': () => ask('Örnek veriler sıfırlansın mı?', 'Denerken yaptığın bütün değişiklikler silinir.', 'Sıfırla', async () => { await store.resetDemo(); draft = null; location.hash = ''; await done('Örnek veriler yenilendi.'); }),
  'share-film': () => share(texts.film(current())),
  'share-remind': () => share(texts.remind(current())),
  'share-results': id => share(texts.results(S.films.find(f => f.id === id))),
  'share-pending': () => { share(pending); closeSheet(); },
  'share-invite': () => share(texts.invite()),
};

const forms = {
  login: async d => { await store.login(d.name, d.pin); await refresh(); },
  join: async d => { await store.join(d.code, d.name, d.pin); await refresh(); toast('Gruba hoş geldin.'); },
  rating: async (d, el) => {
    if (!$('#score').dataset.set) throw Error('Önce puanını seç.');
    await store.saveRating(el.dataset.film, +d.score, d.comment); draft = null; await done('Puanın kaydedildi.');
  },
  film: async (d, el) => {
    const id = el.dataset.id, old = S.films.find(f => f.id === id);
    const file = el.elements.poster.files[0];
    const img = file ? await shrink(file) : picked ? picked : d.noPoster ? '' : old?.poster || null;
    await store.saveFilm({ id, title: d.title, director: d.director, year: +d.year, minutes: +d.minutes, note: d.note, genre: d.genre, overview: d.overview, imdbId: d.imdbId, imdbRating: +d.imdbRating, poster: img, rateAt: d.rateAt ?? old.rateAt });
    await done('Film kaydedildi.');
  },
  star: async d => { await store.addStar(d.memberId, d.reason); await refresh(); offerShare(`${esc(name(d.memberId))} bir yıldız kazandı`, `⭐ *${name(d.memberId)}* bir yıldız kazandı!\n${d.reason}`); },
  news: async d => { await store.addNews(d.text); await refresh(); offerShare('Duyuru yayınlandı', `📣 ${d.text}`); },
  pin: async d => { await store.changePin(d.old, d.pin); await done('PIN değişti.'); },
  'reset-pin': async (d, el) => { await store.resetPin(el.dataset.id, d.pin); await done('Üyenin PIN\'i değişti.'); },
};

document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  try { await acts[b.dataset.act](b.dataset.id); } catch (err) { toast(err.message); }
});
document.addEventListener('submit', async e => {
  const el = e.target, fn = forms[el.dataset.form];
  if (!fn) return;
  e.preventDefault();
  const b = el.querySelector('button.main'); b.disabled = true;
  try { await fn(Object.fromEntries(new FormData(el)), el); } catch (err) { toast(err.message); }
  finally { b.disabled = false; }
});
function pickScore() {
  const s = $('#score'); s.dataset.set = 1;
  $('#score-out').textContent = num(+s.value);
}
const keepDraft = () => {
  const el = document.querySelector('[data-form=rating]');
  draft = { filmId: el.dataset.film, score: $('#score').dataset.set ? +$('#score').value : null, comment: $('#comment').value };
};
document.addEventListener('input', e => {
  if (e.target.id === 'score') pickScore();
  if (e.target.id === 'f-search') searchSoon(e.target.value);
  if (e.target.closest('[data-form=rating]')) keepDraft();
});
// Çubuk ortadayken tam o noktaya dokunmak "input" üretmez; yine de puan sayılsın.
document.addEventListener('pointerup', e => { if (e.target.id === 'score') { pickScore(); keepDraft(); } });
document.addEventListener('change', e => {
  if (e.target.id !== 'sort') return;
  const list = past();
  if (e.target.value === 'top') list.sort((a, b) => (mean(b) ?? -1) - (mean(a) ?? -1));
  $('#list').innerHTML = list.map(filmRow).join('');
});
// Arama kutusunda Enter formu kaydetmesin.
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'f-search') e.preventDefault(); });
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
addEventListener('hashchange', render);
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvent = e; if (S && !sheet.open && !draft) render(); });

setInterval(() => {
  if (!revealAt) return;
  if (revealAt <= now()) { revealAt = null; quiet(true); return; }
  const c = $('#count'), f = current();
  if (c && f) c.innerHTML = countdown(f);
}, 5000);
// Uygulama arka plandan dönünce güncel veriyi al.
document.addEventListener('visibilitychange', () => { quiet(); });
setInterval(() => quiet(), 60000);

start();
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js');
