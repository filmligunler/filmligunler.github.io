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

// name ve face hazır HTML'dir.
export function playIntro({ name, face }) {
  const page = document.documentElement, app = document.querySelector('#app'), el = document.createElement('div');
  el.className = 'intro'; el.tabIndex = 0;
  el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'Hoş geldin. Devam etmek için dokun');
  const pops = Array.from({ length: COUNT }, (_, i) => {
    const side = (i + .5) / COUNT * 2 - 1, high = 70 + i * 53 % 200;
    return `<i style="--dx:${Math.round(side * 215 + (side < 0 ? -25 : 25))}px;--up:${-high}px;--r:${(side < 0 ? -1 : 1) * (200 + i * 97 % 260)}deg;--d:${i * 37 % 110}ms"><b style="scale:${(.7 + i * 13 % 7 / 12).toFixed(2)}">${corn}</b></i>`;
  }).join('');
  el.innerHTML = `<div class="stage"><div class="pops">${pops}</div><div class="face">${face}</div></div>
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
      setTimeout(() => { page.classList.remove('opening', 'landing'); removeEventListener('keydown', key, true); el.remove(); done(); }, END);
    };
    const key = e => { e.stopPropagation(); e.preventDefault(); if (['Enter', ' '].includes(e.key)) open(); };
    for (const t of ['touchstart', 'touchmove', 'touchend']) el.addEventListener(t, e => e.stopPropagation(), { passive: true });   // alttaki sayfa çekilip yenilenmesin
    el.addEventListener('click', e => { e.stopPropagation(); open(); });
    addEventListener('keydown', key, true);
    const wait = new Promise(r => setTimeout(r, DIM));   // önce karanlık perde
    document.body.append(el); el.focus({ preventScroll: true });
    // Görseller hazır olunca başlar; bağlantı yavaşsa en çok 1,5 saniye bekler. Bilet inince dokunuş beklenir.
    Promise.race([Promise.all([...el.querySelectorAll('img')].map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 1500))]).then(() => wait).then(() => {
      aim(el); el.classList.add('go');
      setTimeout(() => { ready = true; el.classList.add('ready'); }, 3100);
    });
  });
}
