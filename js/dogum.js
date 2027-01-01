import { burst, corn, hold } from './acilis.js';
import { icon } from './ui.js';

// Doğum günü: ışıklar kararır, flamalar iner, patlamış mısırlı pasta gelir, mumlar tek tek yanar. Üye dilek tutup dokununca mumlar
// söner, ışıklar açılır; ortadaki mumun alevi yıldıza dönüp görselin çevresini dolanır ve kenarına konar. İkinci dokunuşta yıldız
// alt bardaki yuvasına gider. Sahne 360 x 700 ölçüsünde çizilir, ekrana göre büyür (--k). Görünüşü css/app.css içinde (.bday).
const W = 360, H = 700, MID = 262, EDGE = 72, ORBIT = 112, SIZE = 62;
const CANDLES = [[118, 30], [149, 26], [180, 22], [211, 26], [242, 30]], WICK = 62;   // x, tepe; WICK: mumların pastaya oturduğu yer
const LIT = 2900, LAND = 1700;   // mumların hepsinin yandığı an, yıldızın uçuşu (ms)

const flags = (() => {
  const tone = ['#cf3a48', '#fffbf5', '#e98a97', '#fde1e3'], n = 11, y = x => 10 + 30 * (1 - ((x - 200) / 200) ** 2), out = [];
  for (let i = 0; i < n; i++) {
    const a = 6 + i * 35.6, b = a + 31, m = (a + b) / 2;
    out.push(`<path d="M${a} ${y(a).toFixed(1)}L${b} ${y(b).toFixed(1)}L${m} ${(y(m) + 36).toFixed(1)}Z" fill="${tone[i % 4]}"/>`);
  }
  return `<svg class="flags" viewBox="0 0 400 84" aria-hidden="true">${out.join('')}<path d="M0 10Q200 70 400 10" fill="none" stroke="#e3a9b2" stroke-width="3"/></svg>`;
})();
const cornAt = (x, y, k) => corn.replace('<svg ', `<svg x="${x}" y="${y}" width="${k}" height="${k}" `);
const cake = (() => {
  const stripes = Array.from({ length: 11 }, (_, i) => i % 2 ? '' : `<path d="M${50 + i * 23.64} 128h23.640v94h-23.640z" fill="#cf3a48"/>`).join('');
  const frames = Array.from({ length: 6 }, (_, i) => `<rect x="${97 + i * 28.5}" y="91" width="23" height="17" rx="2" fill="${i % 2 ? '#fde1e3' : '#fff6ea'}"/>`).join('');
  const holes = [84.5, 110.5].map(y => Array.from({ length: 19 }, (_, i) => `<rect x="${96 + i * 9}" y="${y}" width="4.600" height="3.600" rx="1" fill="#fff6ea"/>`).join('')).join('');
  const drip = (x, y, w, n, deep) => {   // üstten akan krema: dalgalı alt kenar
    const s = w / n; let d = `M${x} ${y + 12}V${y + 6}Q${x} ${y - 6} ${x + 12} ${y - 6}H${x + w - 12}Q${x + w} ${y - 6} ${x + w} ${y + 6}V${y + 12}`;
    for (let i = n - 1; i >= 0; i--) { const h = deep[i % deep.length]; d += `C${x + (i + 1) * s} ${y + 12 + h} ${x + i * s} ${y + 12 + h} ${x + i * s} ${y + 12}`; }
    return d + 'Z';
  };
  const candle = ([x, top], i) => `<g><rect x="${x - 4.500}" y="${top}" width="9" height="${WICK - top}" rx="3" fill="#fde1e3"/><path d="M${x - 4.500} ${top + 10}l9 -5v6l-9 5zM${x - 4.500} ${top + 23}l9 -5v6l-9 5z" fill="${i % 2 ? '#e98a97' : '#cf3a48'}"/><path d="M${x} ${top + 1}v-6" stroke="#642733" stroke-width="1.800" stroke-linecap="round"/>
    <g class="fire${i === 2 ? ' heart' : ''}" style="--i:${i}"><circle class="halo" cx="${x}" cy="${top - 11}" r="40" fill="url(#bd-halo)"/><g class="flame"><path d="M${x} ${top - 25}C${x + 9} ${top - 14} ${x + 7} ${top - 2} ${x} ${top - 2}C${x - 7} ${top - 2} ${x - 9} ${top - 14} ${x} ${top - 25}Z" fill="#f59a3c"/><path d="M${x} ${top - 16}C${x + 4.500} ${top - 10} ${x + 3.800} ${top - 3.500} ${x} ${top - 3.500}C${x - 3.800} ${top - 3.500} ${x - 4.500} ${top - 10} ${x} ${top - 16}Z" fill="#ffe7a3"/></g></g>
    ${i === 2 ? '' : `<path class="smoke" style="--i:${i}" d="M${x} ${top - 8}q-6 -8 0 -15t0 -15" fill="none" stroke="#a98088" stroke-width="2.600" stroke-linecap="round"/>`}</g>`;
  return `<svg class="cake" viewBox="0 0 360 240" aria-hidden="true"><defs><radialGradient id="bd-halo"><stop offset="0" stop-color="#ffd98a" stop-opacity=".6"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
      <clipPath id="bd-low"><path d="M50 128H310V204Q310 220 294 220H66Q50 220 50 204Z"/></clipPath><clipPath id="bd-top"><path d="M95 62H265V132H95Z"/></clipPath></defs>
    <ellipse cx="180" cy="223" rx="158" ry="13" fill="#e3a9b2"/><ellipse cx="180" cy="219.500" rx="158" ry="12.500" fill="#fffbf5"/>
    <g clip-path="url(#bd-low)"><path d="M50 128H310V222H50Z" fill="#fff6ea"/>${stripes}<path d="M50 204H310V222H50Z" fill="#64273322"/></g>
    <g clip-path="url(#bd-top)"><path d="M95 60H265V134H95Z" fill="#f3a9b3"/><path d="M95 81H265V117.500H95Z" fill="#642733"/>${frames}${holes}</g>
    <path d="${drip(46, 128, 268, 9, [20, 30, 16, 26])}" fill="#fffbf5" stroke="#f3cfd0" stroke-width="1.600"/><path d="${drip(91, 62, 178, 7, [12, 18, 10])}" fill="#fffbf5" stroke="#f3cfd0" stroke-width="1.600"/>
    ${[[52, 103, 27], [70, 110, 24], [266, 110, 24], [283, 102, 27], [86, 114, 20], [254, 114, 20], [40, 113, 21], [300, 113, 21]].map(a => cornAt(...a)).join('')}
    ${CANDLES.map(candle).join('')}</svg>`;
})();
const hat = '<svg class="hat" viewBox="0 0 64 74" aria-hidden="true"><defs><clipPath id="bd-hat"><path d="M32 10L57 64Q32 74 7 64Z"/></clipPath></defs><g clip-path="url(#bd-hat)"><path d="M0 0h64v74H0z" fill="#cf3a48"/><path d="M-2 40L66 14V26L-2 52ZM-2 66L66 40V52L-2 78Z" fill="#fffbf5"/></g><path d="M7 64Q32 74 57 64" fill="none" stroke="#fde1e3" stroke-width="7" stroke-linecap="round"/><circle cx="32" cy="10" r="9" fill="#fde1e3"/></svg>';
const balloon = (c, x, k, t, d) => `<svg class="ball" viewBox="0 0 50 120" style="left:${x}%;width:${k}px;--t:${t}s;--d:${d}s" aria-hidden="true"><path d="M25 62q-7 14 0 28t0 28" fill="none" stroke="#e3a9b2" stroke-width="1.600"/><path d="M25 2C40 2 48 13 48 27C48 43 34 58 25 60C16 58 2 43 2 27C2 13 10 2 25 2Z" fill="${c}"/><path d="M20 65L25 59L30 65Z" fill="${c}"/><path d="M12 24q1 -9 8 -13" fill="none" stroke="#fffbf5" stroke-opacity=".7" stroke-width="3.400" stroke-linecap="round"/></svg>`;
const balloons = [['#cf3a48', 3, 46, 7.5, 0], ['#f3a9b3', 84, 52, 8.5, .5], ['#e98a97', 9, 36, 9.5, 2.1], ['#cf3a48', 87, 34, 9, 3], ['#f3a9b3', -2, 40, 8, 4.3], ['#e98a97', 90, 42, 7.8, 5]].map(a => balloon(...a)).join('');

// face ve name hazır HTML'dir.
export function playBirthday({ face, name }) {
  const star = icon('yildiz'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, el = document.createElement('div');
  const sx = Math.cos(Math.PI / 4) * EDGE, sy = Math.sin(Math.PI / 4) * EDGE, [cx, top] = CANDLES[2], fire = { x: cx - W / 2, y: 342 + top - 14 - MID };
  const k = Math.min(innerWidth / W, innerHeight / H, 1.2);
  el.className = 'fame bday'; el.tabIndex = 0; el.style.setProperty('--k', k);
  el.setAttribute('role', 'button'); el.setAttribute('aria-label', 'İyi ki doğdun! Mumları üflemek için dokun');
  const bits = i => i % 3 === 1 ? star : corn;
  el.innerHTML = `<div class="veil"></div><div class="night"></div><div class="balls">${balloons}</div>${flags}
    <div class="scene"><div class="top"><h2>İyi ki doğdun!</h2><p>${name}</p></div><div class="pops">${burst(bits, 26)}</div>${cake}
      <div class="who"><div class="pic">${face}${hat}</div><div class="won" style="width:${SIZE}px;height:${SIZE}px;left:${sx - SIZE / 2}px;top:${sy - SIZE / 2}px"><div>${star}${star}${star}</div></div></div>
      <div class="wish"><p>Bir dilek tut</p><small>Mumları üflemek için dokun</small></div>
      <div class="gift"><h3>Bir yıldız kazandın!</h3><p>Doğum günü hediyen</p><small>Devam etmek için dokun</small></div></div>`;
  document.body.append(el); el.focus({ preventScroll: true });
  const tab = document.querySelector('nav a[href="#yildiz"] .i'), won = el.querySelector('.won'), who = el.querySelector('.who'), pops = el.querySelector('.pops');
  const at = (x, y, r, z) => ({ transform: `translate(${(x - sx).toFixed(1)}px,${(y - sy).toFixed(1)}px) rotate(${r.toFixed(1)}deg) scale(${z.toFixed(3)})` });

  return new Promise(done => {
    let stage = 0;   // 0 pasta geliyor, 1 dokunuş bekler, 2 mumlar söndü, 3 ikinci dokunuşu bekler, 4 kapanıyor
    const land = () => {
      won.classList.add('on'); pops.classList.add('on'); el.classList.add('hit');
      el.setAttribute('aria-label', 'Doğum günü hediyen: bir yıldız kazandın! Devam etmek için dokun');
      if (!calm) who.animate([{ transform: 'none' }, { transform: 'scale(1.16)', offset: .3 }, { transform: 'scale(.95)', offset: .62 }, { transform: 'none' }], { duration: 480, easing: 'ease-out' });
      setTimeout(() => { stage = 3; el.classList.add('ready'); }, calm ? 200 : 1100);
    };
    const blow = () => {
      stage = 2; el.classList.add('blown');
      if (calm) return land();
      // Alev yerinden kalkar, yıldız olur; daralan bir turla görselin kenarına iner. Yol tek parçadır, havada duraklamaz.
      const far = Math.hypot(fire.x, fire.y), from = Math.atan2(fire.y, fire.x), turn = 2 * Math.PI + Math.PI / 4 - from;
      const path = Array.from({ length: 81 }, (_, j) => {
        const u = j / 80, p = .25 * u + .75 * u * u * (3 - 2 * u), dip = Math.max(0, (p - .8) / .2) ** 2, a = from + turn * p;
        const d = ORBIT - (ORBIT - EDGE) * dip + (far - ORBIT) * (1 - p) ** 8;
        return at(Math.cos(a) * d, Math.sin(a) * d, 360 * p, .28 + .92 * Math.min(1, p / .25) - .2 * dip);
      });
      setTimeout(() => { won.classList.add('aloft'); won.animate(path, { duration: LAND }).finished.catch(() => {}).then(land); }, 620);
    };
    const release = hold(el, async () => {
      if (stage === 1) return blow();
      if (stage !== 3) return;
      stage = 4; el.classList.add('bye');
      const b = tab?.getBoundingClientRect(), c = who.getBoundingClientRect();
      const x = b?.width ? (b.left + b.width / 2 - c.left) / k : 0, y = b?.width ? (b.top + b.height / 2 - c.top) / k : H, z = b?.width ? b.width / k / SIZE : .3;
      if (tab) tab.style.visibility = 'hidden';
      if (!calm) await won.animate([{ transform: 'none' }, { transform: 'translateY(-16px) scale(1.12)', offset: .2, easing: 'cubic-bezier(.5,0,.3,1)' }, at(x, y, 360, z)], { duration: 950, fill: 'forwards' }).finished.catch(() => {});
      if (tab) tab.style.visibility = '';
      release(); el.remove(); done();
      if (!calm) tab?.animate([{ scale: '1' }, { scale: '1.45' }, { scale: '1' }], { duration: 380, easing: 'ease-out' });
    });
    setTimeout(() => { stage = 1; el.classList.add('dark'); }, calm ? 300 : LIT);
  });
}
