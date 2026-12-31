import { icon } from './ui.js';

// İlk giriş: film gişesinin ışıkları yanar, kepenk kalkar, gişedeki başkan üyeyi karşılar, adına kesilen bilet gişenin
// arkasından yükselir. Dokununca koçan kopar, tabeladaki logoya hızla yaklaşılır; arkasından üyenin çizimi ve sıradaki ekran parça parça gelir.
// Gişenin zamanlaması css/app.css içinde (.intro), sayfanın gelişi burada.
const corn = '<svg viewBox="0 0 40 40"><g fill="#fff0c2" stroke="#d9963c" stroke-width="1.6"><circle cx="13" cy="16" r="8.5"/><circle cx="26" cy="13" r="8.5"/><circle cx="28" cy="25" r="8"/><circle cx="16" cy="27" r="8"/></g><circle cx="20.5" cy="20" r="7.5" fill="#fff0c2"/><path d="M15 20q4-4 8 0" fill="none" stroke="#d9963c" stroke-width="1.6" stroke-linecap="round"/></svg>';
const COUNT = 22, ARRIVE = 2150, END = 3950, DIM = 700;   // dokunuştan sonra, ms

const still = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;
const spring = 'cubic-bezier(.3,1.6,.5,1)', up = { opacity: 0, translate: '0 28px' }, pop = { opacity: 0, scale: '.3' };
// Öğe verilen hâlden kendi yerine gelir; bitince geride stil kalmaz, dokunmayı engellemez.
const put = (el, from, delay = 0, duration = 460, easing = 'cubic-bezier(.2,.8,.3,1)') => el?.animate([from, { opacity: 1, translate: '0 0', scale: '1' }], { duration, delay, easing, fill: 'backwards' });
const drop = (app, wait = 0) => { put(app.querySelector('.awn'), { opacity: 1, translate: '0 -115%' }, wait, 620); };

// Film ekranının açılışı: tente iner, haftanın bileti bütün hâlinde gelir, koltuklar sırayla belirir, alt bar yükselir.
// late: tente bu kadar sonra iner (ms), geri kalanı beklemez.
export function enterFilm({ awning = true, wait = 0, bar = wait + 460, late = 0 } = {}) {
  if (still()) return;
  const app = document.querySelector('#app'), first = app.querySelector('main')?.firstElementChild;
  if (awning) drop(app, late);
  const at = wait + (awning ? 200 : 0);
  put(app.querySelector('header'), { opacity: 0, translate: '0 -16px' }, at);
  let t = at + 120;
  for (const el of [...(app.querySelector('main')?.children || [])].slice(0, 9)) {
    if (el === first && el.matches('.tk')) {
      put(el, { opacity: 0, translate: '0 60px', scale: '.94' }, t, 620, 'cubic-bezier(.2,1.15,.35,1)');   // bilet bütün hâlinde gelir
      t += 200;
    } else { put(el, up, t); t += 80; }
    el.querySelectorAll('.seat').forEach((seat, i) => put(seat, pop, t + 60 + i * 32, 340, spring));
  }
  put(document.querySelector('nav'), { opacity: 1, translate: '0 140%' }, bar, 560);
  put(document.querySelector('.manage'), pop, at + 760, 380);
}

// Renk ekranından film ekranına: yazılar ve renkler çekilir, seçilen renkteki çizim küçülüp alt bardaki Profil'e yerleşir.
export function leaveWelcome() {
  const app = document.querySelector('#app'), face = app.querySelector('#big-av .av');
  if (still() || !face) return { gone: Promise.resolve(), undo() {}, land() {} };
  const out = [...app.querySelectorAll('header,.welcome h2,.welcome form p,.swatches,.welcome .main,.welcome>button')].reverse()
    .map((el, i) => el.animate([{}, { opacity: 0, translate: '0 22px' }], { duration: 240, delay: i * 45, easing: 'ease-in', fill: 'forwards' }));
  const box = face.getBoundingClientRect(), copy = face.cloneNode(true);
  copy.classList.add('flyer'); copy.style.cssText += `;left:${box.left}px;top:${box.top}px`;
  return {
    gone: Promise.all(out.map(a => a.finished.catch(() => {}))),
    undo() { out.forEach(a => a.cancel()); },
    // Film ekranı çizildikten hemen sonra çağrılır.
    land() {
      const tab = document.querySelector('nav a:last-child .av'), to = tab?.getBoundingClientRect();
      if (!to) return;
      document.body.append(copy);
      const x = to.left + to.width / 2 - box.left - box.width / 2, y = to.top + to.height / 2 - box.top - box.height / 2;
      const end = `translate(${x}px,${y}px) scale(${to.width / box.width})`;
      tab.style.opacity = 0;   // çizim inene kadar yeri boş durur
      copy.animate([{ transform: 'none' }, { transform: 'scale(1.07)', offset: .2, easing: 'cubic-bezier(.5,0,.3,1)' }, { transform: end }], { duration: 950, fill: 'forwards' })
        .finished.catch(() => {}).then(() => { tab.style.opacity = ''; copy.remove(); tab.animate([{ scale: '1' }, { scale: '1.25' }, { scale: '1' }], { duration: 340, easing: 'ease-out' }); });
      enterFilm({ awning: false, wait: 260, bar: 0 });
    },
  };
}

// Perdeden sonra gelen ekran.
function arrive(app, welcome) {
  if (!welcome) return enterFilm({ bar: 0 });   // alt bar önce gelir, çizim oraya iner
  drop(app);
  put(app.querySelector('header'), { opacity: 0, translate: '0 -16px' }, 260);
  let t = 180;
  for (const q of ['h2', 'form p']) { put(app.querySelector(`.welcome ${q}`), up, t); t += 110; }
  for (const b of app.querySelectorAll('.swatches button')) { put(b, pop, t, 380, spring); t += 45; }
  for (const b of app.querySelectorAll('.welcome .main,.welcome>button')) { put(b, up, t); t += 110; }
}

// Gişe 360x720 birimlik bir çizimdir, ekrana sığacak kadar büyür. Tabelanın ekrandaki yeri, yaklaşma oraya olsun diye ölçülür.
// Bilet yükselirken gişe BACK_OFF kadar küçülür (css: in-wide), ayağı yerinde kalır; tabelanın yeri o hâline göre ölçülür.
const BOOTH = { w: 360, h: 720, sign: 539, foot: 660 }, BACK_OFF = .9;
function fit(el) {
  const w = el.clientWidth, h = el.clientHeight, k = Math.min(w / BOOTH.w, h / BOOTH.h, 1.25), y = h / 2 + (BOOTH.foot - BOOTH.h / 2 - (BOOTH.foot - BOOTH.sign) * BACK_OFF) * k;
  el.style.setProperty('--k', k.toFixed(4)); el.style.setProperty('--cy', `${y}px`);
  el.style.setProperty('--z', (Math.hypot(w / 2, Math.max(y, h - y)) / (44 * k * BACK_OFF)).toFixed(2));   // logonun pembesi ekranı doldurana kadar
}
// Tabelanın çevresindeki ve tentenin üstündeki ampuller: iki küme sırayla yanıp söner.
const bulbs = odd => Array.from({ length: 11 }, (_, i) => { const a = (i * 2 + odd) / 22 * 2 * Math.PI; return `<circle cx="${(180 + Math.sin(a) * 69).toFixed(1)}" cy="${(539 - Math.cos(a) * 69).toFixed(1)}" r="3.8"/>`; }).join('')
  + Array.from({ length: 7 }, (_, i) => `<circle cx="${42 + (i * 2 + odd) * 21.2}" cy="157" r="4"/>`).join('');
const svg = (cls, body) => `<svg class="${cls}" viewBox="0 0 360 720" aria-hidden="true">${body}</svg>`;
const stripes = Array.from({ length: 9 }, (_, i) => `<path d="M${(22 + i * 316 / 9).toFixed(2)} 168h35.11v48a17.55 16 0 0 1-35.11 0z" fill="${i % 2 ? '#fff6ea' : '#cf3a48'}"/>`).join('');
const roll = (x, y) => `<g transform="translate(${x} ${y})"><circle r="17" fill="#fde1e3" stroke="#cf3a48" stroke-width="2.5"/><circle r="5.5" fill="#a63c48"/><circle r="11" fill="none" stroke="#e3a9b2" stroke-width="1.5"/></g>`;
const BACK = svg('hut', `<path d="M36 200h288v450H36z" fill="#b72f3d"/><path d="M36 200h20v450H36zM304 200h20v450h-20z" fill="#fff0dc"/><path d="M43 200v450M49 200v450M311 200v450M317 200v450" stroke="#e8c9a8" stroke-width="2"/>
  <path d="M64 206h232v226H64z" fill="#ffdfae"/><path d="M64 206h232v90H64z" fill="#ffeccb"/>
  <path d="M206 372h90v7h-90z" fill="#c98f5a"/>${roll(236, 354)}${roll(274, 354)}`);
const FRONT = svg('front', `<path d="M64 206h232v226H64z" fill="none" stroke="#fff6ea" stroke-width="8"/><path d="M64 206h232v226H64z" fill="none" stroke="#e8c9a8" stroke-width="1.5"/>
  <path d="M66 456h228v164H66z" fill="#cf3a48"/><path d="M78 470h204v138H78z" fill="none" stroke="#f0a7ae" stroke-width="2"/>
  <path d="M28 650h304v14H28z" fill="#5c1622"/><path d="M36 628h288v22H36z" fill="#8f1d2b"/>
  <path d="M44 448h272v9H44z" fill="#6b1522" opacity=".45"/><rect x="40" y="430" width="280" height="20" rx="7" fill="#fff6ea"/><path d="M46 446h268" stroke="#e8c9a8" stroke-width="3"/><circle cx="180" cy="542" r="77" fill="#6b1522" opacity=".5"/><circle cx="180" cy="539" r="76" fill="#8f1d2b"/><circle cx="180" cy="539" r="62" fill="#fff6ea"/>`);
const TOP = svg('top', `${stripes}<path d="M22 170h316v9H22z" fill="#64273340"/><rect x="22" y="144" width="316" height="26" rx="7" fill="#8f1d2b"/><path d="M27 146h306M27 168h306" stroke="#fff0dc" stroke-width="4" stroke-linecap="round"/>`);
const LIGHTS = svg('lights', `<g>${bulbs(0)}</g><g>${bulbs(1)}</g>`);

// Örtü açıkken dokunuş ve tuşlar alttaki sayfaya geçmez; dokununca open çalışır.
export function hold(el, open) {
  const key = e => { e.stopPropagation(); e.preventDefault(); if (['Enter', ' '].includes(e.key)) open(); };
  for (const t of ['touchstart', 'touchmove', 'touchend']) el.addEventListener(t, e => e.stopPropagation(), { passive: true });   // alttaki sayfa çekilip yenilenmesin
  el.addEventListener('click', e => { e.stopPropagation(); open(); });
  addEventListener('keydown', key, true);
  return () => removeEventListener('keydown', key, true);
}

// Animasyon başlayana kadar ekranı görünmez bir örtüyle kilitler; dönen işlev kilidi açar.
export function guard() {
  const el = document.createElement('div'); el.className = 'guard';
  const release = hold(el, () => {}); document.body.append(el);
  return () => { release(); el.remove(); };
}

// Ortadan yukarı fırlayıp iki yana dökülen parçalar; uçuşları css/app.css içinde (in-side, in-toss).
const burst = (piece, n = COUNT) => Array.from({ length: n }, (_, i) => {
  const side = (i + .5) / n * 2 - 1, high = 70 + i * 53 % 200;
  return `<i style="--dx:${Math.round(side * 215 + (side < 0 ? -25 : 25))}px;--up:${-high}px;--r:${(side < 0 ? -1 : 1) * (200 + i * 97 % 260)}deg;--d:${i * 37 % 110}ms"><b style="scale:${(.7 + i * 13 % 7 / 12).toFixed(2)}">${piece(i)}</b></i>`;
}).join('');

// name ve face hazır HTML'dir; seller gişedeki kişinin çiziminin adresi (yoksa mısır kutusu durur).
export function playIntro({ name, face, seller }) {
  const page = document.documentElement, app = document.querySelector('#app'), el = document.createElement('div');
  el.className = 'intro'; el.tabIndex = 0;
  el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Hoş geldin. Devam etmek için dokun');
  el.innerHTML = `<div class="street"><div class="booth"><div class="ticket"><div class="part"><small>1 kişilik üyelik</small><b>Hoş geldin</b><span>${name}</span></div><div class="stub"><i></i></div></div>
      ${BACK}<div class="win"><img class="${seller ? 'seller' : 'seller corn'}" src="${seller || 'icons/misir.png'}" alt=""><div class="glass"></div><div class="blind"></div></div>
      ${FRONT}${TOP}${LIGHTS}<img class="sign" src="icons/logo.png" alt=""><div class="bubble"><b>Hoş geldin!</b><span>Biletin hazır.</span></div>
      <p class="hint">Devam etmek için dokun</p></div></div>
    <div class="black"></div><div class="cover"></div><div class="stage"><div class="pops">${burst(() => corn)}</div><div class="face">${face}</div></div>`;
  page.classList.add('opening');
  return new Promise(done => {
    let ready = false, going = false;
    const open = () => {
      if (!ready || going) return;
      going = true;
      const spot = app.querySelector('.welcome #big-av .av'), tab = document.querySelector('nav a:last-child .av');
      if (spot) scrollTo(0, 0);
      const box = (spot || tab)?.getBoundingClientRect();
      if (box) { el.style.setProperty('--fit', box.width / 210); el.style.setProperty(spot ? '--x' : '--tx', `${box.left + box.width / 2}px`); el.style.setProperty(spot ? '--y' : '--ty', `${box.top + box.height / 2}px`); }
      el.querySelector('.bubble').innerHTML = '<b>İyi seyirler!</b>';
      el.classList.add('open'); el.classList.toggle('fly', !spot);
      // Büyüyen gişe, örtü ekranı kapladığı an sayfadan kaldırılır, örtü de ancak ondan sonra kalkar: yalnızca gizlemek
      // telefonda yetmiyor, büyük logo sayfanın arkasında bir süre daha görünüyordu.
      const street = el.querySelector('.street'), cover = el.querySelector('.cover');
      cover.addEventListener('animationend', e => { if (e.animationName === 'in-dark') street.remove(); });
      setTimeout(() => { street.remove(); cover.remove(); page.classList.replace('opening', 'landing'); arrive(app, !!spot); }, ARRIVE);
      setTimeout(() => { page.classList.remove('opening', 'landing'); release(); el.remove(); done(); }, END);
    };
    const release = hold(el, open);
    const wait = new Promise(r => setTimeout(r, DIM));   // önce karanlık sokak
    document.body.append(el); el.focus({ preventScroll: true });
    // Görseller hazır olunca başlar; bağlantı yavaşsa en çok 1,5 saniye bekler. Bilet yükselince dokunuş beklenir.
    Promise.race([Promise.all([...el.querySelectorAll('img')].map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 1500))]).then(() => wait).then(() => {
      fit(el); el.classList.add('go');
      setTimeout(() => { ready = true; el.classList.add('ready'); }, 3600);
    });
  });
}

/* ---------- kazanılan yıldız ---------- */
// Alt bardaki Yıldızlar simgesi yerinden kalkar, profil görselinin çevresinde bir tur atıp kenarına konar; konunca görsel zıplar,
// arkasından yıldızlar saçılır. Birden fazlaysa art arda gelip yan yana dizilirler (en çok SHOW tane, sayısı başlıkta yazar).
// Dokununca yuvalarına dönerler. face ve reasons hazır HTML'dir.
const EDGE = 80, ORBIT = 114, SHOW = 5, GAP = 420;   // konduğu ve döndüğü uzaklık (px), gösterilen yıldız, aralarındaki süre (ms)
export function playStar({ face, count, reasons }) {
  const star = icon('yildiz'), title = count > 1 ? `${count} yıldız kazandın!` : 'Bir yıldız kazandın!', n = Math.min(count, SHOW), size = n > 1 ? 56 : 66;
  // Görselin kenarındaki yerler: tek yıldız sağ altta, çoksa altta yay gibi. İlk gelen en sola konar, sonrakiler üstünden geçmez.
  const spots = Array.from({ length: n }, (_, i) => (n > 1 ? 90 + ((n - 1) / 2 - i) * 42 : 45) * Math.PI / 180).map(a => ({ a, x: Math.cos(a) * EDGE, y: Math.sin(a) * EDGE }));
  const el = document.createElement('div'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const more = reasons.length > 4 ? reasons.length - 3 : 0, lines = more ? [...reasons.slice(0, 3), `ve ${more} sebep daha`] : reasons;
  el.className = `fame${lines.length > 2 ? ' many' : ''}`; el.tabIndex = 0;
  el.setAttribute('role', 'button'); el.setAttribute('aria-label', `${title} Devam etmek için dokun`);
  el.innerHTML = `<div class="veil"></div>${spots.map((_, i) => `<div class="pops">${burst(() => star, i === n - 1 ? COUNT : 10)}</div>`).join('')}
    <div class="who"><div class="pic">${face}</div>${spots.map(s => `<div class="won" style="width:${size}px;height:${size}px;left:${s.x - size / 2}px;top:${s.y - size / 2}px"><div>${star}${star}${star}</div></div>`).join('')}</div>
    <div class="say"><h2>${title}</h2>${lines.map(x => `<p>${x}</p>`).join('')}<small>Devam etmek için dokun</small></div>`;
  document.body.append(el); el.focus({ preventScroll: true });
  const tab = document.querySelector('nav a[href="#yildiz"] .i'), who = el.querySelector('.who'), won = [...el.querySelectorAll('.won')], pops = el.querySelectorAll('.pops'), c = who.getBoundingClientRect();
  // Alt bardaki simgenin görselin ortasına göre yeri.
  const nest = () => {
    const b = tab?.getBoundingClientRect();
    return b?.width ? { x: b.left + b.width / 2 - c.left, y: b.top + b.height / 2 - c.top, k: b.width / size } : { x: 0, y: innerHeight - c.top + 40, k: .35 };
  };
  return new Promise(done => {
    let ready = false, going = false;
    const land = i => {
      won[i].classList.add('on'); pops[i].classList.add('on');
      if (!calm) who.animate([{ transform: 'none' }, { transform: 'scale(1.2)', offset: .3 }, { transform: 'scale(.94)', offset: .62 }, { transform: 'none' }], { duration: i === n - 1 ? 480 : 380, easing: 'ease-out' });
      if (i < n - 1) return;
      el.classList.add('hit');
      setTimeout(() => { ready = true; el.classList.add('ready'); }, 900);
    };
    const release = hold(el, async () => {
      if (!ready || going) return;
      going = true; el.classList.add('bye');
      const { x, y, k } = nest();
      if (!calm) await Promise.all(won.map((w, i) => w.animate([{ transform: 'none' }, { transform: 'translateY(-16px) scale(1.12)', offset: .2, easing: 'cubic-bezier(.5,0,.3,1)' }, { transform: `translate(${x - spots[i].x}px,${y - spots[i].y}px) rotate(360deg) scale(${k})` }], { duration: 950, delay: i * 110, fill: 'forwards' }).finished.catch(() => {})));
      if (tab) tab.style.visibility = '';
      release(); el.remove(); done();
      if (!calm) tab?.animate([{ scale: '1' }, { scale: '1.45' }, { scale: '1' }], { duration: 380, easing: 'ease-out' });
    });
    if (calm) return won.forEach((_, i) => land(i));
    // Simge kıpırdanır, sonra daralan bir yayla yükselip görselin çevresini dolanır. Yol tek parçadır, havada duraklamaz.
    const { x, y, k } = nest(), far = Math.hypot(x, y), from = Math.atan2(y, x);
    if (tab) tab.style.visibility = 'hidden';
    won.forEach((w, i) => {
      const s = spots[i], turn = 2 * Math.PI + s.a - from;
      const path = Array.from({ length: 81 }, (_, j) => {
        const u = j / 80, p = .3 * u + .7 * u * u * (3 - 2 * u), dip = Math.max(0, (p - .8) / .2) ** 2;
        const a = from + turn * p, d = ORBIT - (ORBIT - EDGE) * dip + (far - ORBIT) * (1 - p) ** 8, z = k + (1.2 - k) * Math.min(1, p / .3) - .2 * dip;
        return { transform: `translate(${(Math.cos(a) * d - s.x).toFixed(1)}px,${(Math.sin(a) * d - s.y).toFixed(1)}px) rotate(${(360 * p).toFixed(1)}deg) scale(${z.toFixed(3)})` };
      });
      w.animate(path, { duration: 1800, delay: 480 + i * GAP, fill: 'backwards' }).finished.catch(() => {}).then(() => land(i));
    });
  });
}
