import { icon } from './ui.js';

// İlk giriş: ışıklar kararır, sahne ışığı kırmızı perdeyi ve adına kesilen bileti aydınlatır; dokununca koçan kopar, perde açılırken ışıklar söner,
// arkasından üyenin çizimi ve sıradaki ekran parça parça gelir.
// Perdenin zamanlaması css/app.css içinde (.intro), sayfanın gelişi burada.
const corn = '<svg viewBox="0 0 40 40"><g fill="#fff0c2" stroke="#d9963c" stroke-width="1.6"><circle cx="13" cy="16" r="8.5"/><circle cx="26" cy="13" r="8.5"/><circle cx="28" cy="25" r="8"/><circle cx="16" cy="27" r="8"/></g><circle cx="20.5" cy="20" r="7.5" fill="#fff0c2"/><path d="M15 20q4-4 8 0" fill="none" stroke="#d9963c" stroke-width="1.6" stroke-linecap="round"/></svg>';
const COUNT = 22, ARRIVE = 1700, END = 3500, DIM = 700;   // dokunuştan sonra, ms

const still = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;
const spring = 'cubic-bezier(.3,1.6,.5,1)', up = { opacity: 0, translate: '0 28px' }, pop = { opacity: 0, scale: '.3' };
// Öğe verilen hâlden kendi yerine gelir; bitince geride stil kalmaz, dokunmayı engellemez.
const put = (el, from, delay = 0, duration = 460, easing = 'cubic-bezier(.2,.8,.3,1)') => el?.animate([from, { opacity: 1, translate: '0 0', scale: '1' }], { duration, delay, easing, fill: 'backwards' });
const drop = app => { put(app.querySelector('.awn'), { opacity: 1, translate: '0 -115%' }, 0, 620); };

// Film ekranının açılışı: tente iner, haftanın bileti bütün hâlinde gelir, koltuklar sırayla belirir, alt bar yükselir.
export function enterFilm({ awning = true, wait = 0, bar = wait + 460 } = {}) {
  if (still()) return;
  const app = document.querySelector('#app'), first = app.querySelector('main')?.firstElementChild;
  if (awning) drop(app);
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

// Işığın üç durağı ölçülür: logonun biraz altı, logo, bilet. --d daireyi, --a demetleri oraya döndürür, --l demetin boyunu dairenin ortasında bitirir.
function aim(el) {
  const q = s => el.querySelector(s), top = q('.entry').getBoundingClientRect().top, badge = q('.badge'), pass = q('.ticket');
  const logo = top + badge.offsetTop + badge.offsetHeight / 2, stub = top + pass.offsetTop + pass.offsetHeight / 2;
  const w = el.clientWidth, h = el.clientHeight, set = (k, v) => el.style.setProperty(k, v);
  const stops = [logo + 120, logo, stub], reach = stops.map(y => Math.hypot(w / 2 - 25, y + 30));
  stops.forEach((y, i) => { set(`--d${i}`, `${y - h / 2}px`); set(`--a${i}`, `${(Math.atan2(w / 2 - 25, y + 30) * 180 / Math.PI).toFixed(2)}deg`); set(`--l${i}`, (reach[i] / reach[2]).toFixed(4)); });
  set('--w', `${w + 80}px`); set('--reach', `${reach[2]}px`);
}

// Örtü açıkken dokunuş ve tuşlar alttaki sayfaya geçmez; dokununca open çalışır.
function hold(el, open) {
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

// name ve face hazır HTML'dir.
export function playIntro({ name, face }) {
  const page = document.documentElement, app = document.querySelector('#app'), el = document.createElement('div');
  el.className = 'intro'; el.tabIndex = 0;
  el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Hoş geldin. Devam etmek için dokun');
  el.innerHTML = `<div class="stage"><div class="pops">${burst(() => corn)}</div><div class="face">${face}</div></div>
    <div class="drape l"><div class="dim"></div></div><div class="drape r"><div class="dim"></div></div><div class="valance"></div>
    <div class="beam a"></div><div class="beam b"></div><div class="black"></div>
    <div class="entry"><div class="badge"><img src="icons/logo.png" alt=""></div>
      <div class="ticket"><div class="part"><small>1 kişilik üyelik</small><b>Hoş geldin</b><span>${name}</span></div><div class="stub"><i></i></div></div>
      <p class="hint">Devam etmek için dokun</p></div>`;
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
      el.classList.add('open'); el.classList.toggle('fly', !spot);
      setTimeout(() => { page.classList.replace('opening', 'landing'); arrive(app, !!spot); }, ARRIVE);
      setTimeout(() => { page.classList.remove('opening', 'landing'); release(); el.remove(); done(); }, END);
    };
    const release = hold(el, open);
    const wait = new Promise(r => setTimeout(r, DIM));   // önce karanlık perde
    document.body.append(el); el.focus({ preventScroll: true });
    // Görseller hazır olunca başlar; bağlantı yavaşsa en çok 1,5 saniye bekler. Bilet inince dokunuş beklenir.
    Promise.race([Promise.all([...el.querySelectorAll('img')].map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 1500))]).then(() => wait).then(() => {
      aim(el); el.classList.add('go');
      setTimeout(() => { ready = true; el.classList.add('ready'); }, 3100);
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
