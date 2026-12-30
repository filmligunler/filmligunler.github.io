// İlk giriş: kırmızı perde ve adına kesilen bilet; dokununca koçan kopar, perde açılır, üyenin çizimi gelir, sayfa parça parça yerini alır.
// Perdenin zamanlaması css/app.css içinde (.intro), sayfanın gelişi burada.
const corn = '<svg viewBox="0 0 40 40"><g fill="#fff0c2" stroke="#d9963c" stroke-width="1.6"><circle cx="13" cy="16" r="8.5"/><circle cx="26" cy="13" r="8.5"/><circle cx="28" cy="25" r="8"/><circle cx="16" cy="27" r="8"/></g><circle cx="20.5" cy="20" r="7.5" fill="#fff0c2"/><path d="M15 20q4-4 8 0" fill="none" stroke="#d9963c" stroke-width="1.6" stroke-linecap="round"/></svg>';
const COUNT = 22, ARRIVE = 1700, END = 3500;   // dokunuştan sonra, ms

// Tente yukarıdan iner, ötekiler sırayla yerine gelir. Çizim yerleşene kadar alttaki eşi gizli kalır.
function arrive(root, welcome) {
  const put = (el, from, delay, duration = 460, easing = 'cubic-bezier(.2,.8,.3,1)') => el?.animate([from, { opacity: 1, translate: '0 0', scale: '1' }], { duration, delay, easing, fill: 'backwards' });
  const up = { opacity: 0, translate: '0 28px' }, pop = { opacity: 0, scale: '.3' };
  put(root.querySelector('.awn'), { opacity: 1, translate: '0 -115%' }, 0, 620);
  put(root.querySelector('header'), { opacity: 0, translate: '0 -16px' }, 260);
  let t = welcome ? 180 : 420;
  if (welcome) {
    for (const s of ['h2', 'form p']) { put(root.querySelector(`.welcome ${s}`), up, t); t += 110; }
    for (const b of root.querySelectorAll('.swatches button')) { put(b, pop, t, 380, 'cubic-bezier(.3,1.6,.5,1)'); t += 45; }
    for (const b of root.querySelectorAll('.welcome .main,.welcome>button')) { put(b, up, t); t += 110; }
  } else {
    for (const el of [...(root.querySelector('main')?.children || [])].slice(0, 8)) { put(el, up, t); t += 90; }
    put(document.querySelector('nav'), { opacity: 1, translate: '0 140%' }, 420, 560);
    put(document.querySelector('.manage'), pop, 800, 380);
  }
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
    <div class="drape l"></div><div class="drape r"></div><div class="valance"></div>
    <div class="entry"><div class="badge"><img src="icons/logo.png" alt=""></div>
      <div class="ticket"><div class="part"><small>1 kişilik üyelik</small><b>Hoş geldin</b><span>${name}</span></div><div class="stub"><i></i></div></div>
      <p class="hint">Devam etmek için dokun</p></div>`;
  page.classList.add('opening');
  return new Promise(done => {
    let ready = false, going = false;
    const open = () => {
      if (!ready || going) return;
      going = true;
      const spot = app.querySelector('.welcome #big-av .av'), tab = document.querySelector('nav a:last-child');
      if (spot) scrollTo(0, 0);
      const box = (spot || tab)?.getBoundingClientRect();
      if (box) { el.style.setProperty(spot ? '--x' : '--tx', `${box.left + box.width / 2}px`); el.style.setProperty(spot ? '--y' : '--ty', `${box.top + box.height / 2}px`); }
      el.classList.add('open'); el.classList.toggle('fly', !spot);
      setTimeout(() => { page.classList.replace('opening', 'landing'); arrive(app, !!spot); }, ARRIVE);
      setTimeout(() => { page.classList.remove('opening', 'landing'); removeEventListener('keydown', key, true); el.remove(); done(); }, END);
    };
    const key = e => { e.stopPropagation(); e.preventDefault(); if (['Enter', ' '].includes(e.key)) open(); };
    for (const t of ['touchstart', 'touchmove', 'touchend']) el.addEventListener(t, e => e.stopPropagation(), { passive: true });   // alttaki sayfa çekilip yenilenmesin
    el.addEventListener('click', e => { e.stopPropagation(); open(); });
    addEventListener('keydown', key, true);
    document.body.append(el); el.focus({ preventScroll: true });
    // Görseller hazır olunca başlar; bağlantı yavaşsa en çok 1,5 saniye bekler. Bilet inince dokunuş beklenir.
    Promise.race([Promise.all([...el.querySelectorAll('img')].map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 1500))]).then(() => {
      el.classList.add('go');
      setTimeout(() => { ready = true; el.classList.add('ready'); }, 1650);
    });
  });
}
