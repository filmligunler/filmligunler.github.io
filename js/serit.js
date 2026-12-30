import { hold } from './acilis.js';

// Film sayısı kutlaması: üye 10, 25, 50 ve sonra her 50 filmde bir, puanını kaydedince ekranda bir film şeridi dolanır.
// Şeridin başı rastgele seçilen hedeflere kıvrılarak gider, gövdesi aynı yolu izler; o yüzden her seferinde başka bir yol çizer.
export const nextStop = n => n < 10 ? 10 : n < 25 ? 25 : (Math.floor(n / 50) + 1) * 50;
// before'dan after'a geçerken ulaşılan en büyük durak; yoksa 0.
export function stopBetween(before, after) {
  let hit = 0;
  for (let n = nextStop(before); n <= after; n = nextStop(n)) hit = n;
  return hit;
}

const CELL = 48, HALF = 35, PIC = 25, STEP = 4;            // bir karenin boyu, şeridin ve resmin yarı eni, izin aralığı (px)
const ENTER = 1700, SPEED = 680, LEAVE = 2100, TURN = 1 / 92;   // girerken, dolaşırken ve giderken hız (px/sn), en keskin dönüş
const COUNT_AT = .6, COUNT_FOR = 1, PARTY = 3, RATE = 100;   // sayacın başlaması ve sürmesi, konfetinin süresi (sn), saniyede kaç parça
const COLORS = ['#fde1e3', '#fff0c9', '#fff6ea', '#f9c6cf'];

// Şeridin kareleri: üyenin izlediği filmlerin afişleri, aralarında sayı, yıldız ve mısır.
function stills(count, posters) {
  const make = (i, draw) => {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = 100; c.height = 100; g.fillStyle = COLORS[i % COLORS.length]; g.fillRect(0, 0, 100, 100); draw(g);
    return c;
  };
  const picture = (src, fit) => g => {
    const img = new Image();
    img.onload = () => { const k = (fit ? Math.min : Math.max)((fit || 100) / img.width, (fit || 100) / img.height), w = img.width * k, h = img.height * k; g.drawImage(img, 50 - w / 2, 50 - h / 2, w, h); };
    img.src = src;
  };
  const number = g => { g.fillStyle = '#cf3a48'; g.font = `500 ${count > 99 ? 40 : 52}px Quicksand, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(count, 50, 53); };
  const star = g => {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 15 : 33, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(50 + Math.cos(a) * r, 52 + Math.sin(a) * r); }
    g.closePath(); g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = g.fillStyle = '#cf3a48'; g.stroke(); g.fill();
  };
  const extras = [number, picture('icons/misir.png', 74), star], out = [];
  for (let i = 0; i < 12; i++) out.push(make(i, posters.length && i % 4 ? picture(posters[(i - 1 - Math.floor(i / 4)) % posters.length]) : extras[(posters.length ? i / 4 : i) % 3]));
  return out;
}

// Ekranın sağından ve solundan içeri fışkırıp süzülerek inen konfeti.
const PAPER = ['#cf3a48', '#f08f9b', '#f7c948', '#fbe3a2', '#b72f3d', '#f9c6cf'];
function paper(i, w, h) {
  const left = i % 2, a = -(.35 + Math.random() * .75), v = (.55 + Math.random() * .75) * (560 + w * .9);
  return { x: left ? -10 : w + 10, y: h * (.5 + Math.random() * .16), vx: Math.cos(a) * v * (left ? 1 : -1), vy: Math.sin(a) * v * 1.6, a: Math.random() * 6, spin: (Math.random() - .5) * 11, flip: Math.random() * 6, flap: 5 + Math.random() * 7, size: 7 + Math.random() * 6, round: i % 5 === 0, color: PAPER[Math.floor(Math.random() * PAPER.length)] };
}
function toss(g, bits, dt) {
  for (const b of bits) {
    const drag = Math.exp(-dt * 1.5);
    b.vx *= drag; b.vy = Math.min(b.vy * drag + 850 * dt, 240 + b.size * 8);   // kâğıt gibi: hızla çıkar, yavaş iner
    b.x += b.vx * dt + Math.sin(b.flip) * 24 * dt; b.y += b.vy * dt; b.a += b.spin * dt; b.flip += b.flap * dt;
    g.save(); g.translate(b.x, b.y); g.rotate(b.a); g.scale(1, Math.cos(b.flip)); g.fillStyle = b.color; g.beginPath();
    if (b.round) g.arc(0, 0, b.size / 2, 0, 7); else g.rect(-b.size / 2, -b.size * .32, b.size, b.size * .64);
    g.fill(); g.restore();
  }
}

export function playReel({ count, posters = [] }) {
  const el = document.createElement('div'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.className = 'reel'; el.tabIndex = 0;
  el.setAttribute('role', 'button'); el.setAttribute('aria-label', `Tebrikler! Filmligünler ile birlikte izlediğin ${count}. filme ulaştın. Devam etmek için dokun`);
  el.innerHTML = `<div class="veil"></div><canvas></canvas><canvas></canvas><div class="card"><div class="lead"><b>${calm ? count : 1}</b></div><h2>Tebrikler!</h2><p>Filmligünler ile birlikte izlediğin ${count}. filme ulaştın.</p><small>Devam etmek için dokun</small></div>`;
  document.body.append(el); el.focus({ preventScroll: true });
  const [canvas, front] = el.querySelectorAll('canvas'), g = canvas.getContext('2d'), fg = front.getContext('2d'), label = el.querySelector('b'), pics = stills(count, posters);
  const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = front.width = w * dpr; canvas.height = front.height = h * dpr;
  const cells = Math.max(24, Math.min(46, Math.round((w + h) * 1.25 / CELL))), keep = Math.ceil(cells * CELL / STEP) + 3;

  // İz: baştan kuyruğa doğru noktalar. Şerit ekranın dışından girer.
  const side = Math.random() < .5 ? -1 : 1, head = { x: side < 0 ? -HALF : w + HALF, y: h * (.12 + Math.random() * .2), a: side < 0 ? 0 : Math.PI, k: 0 };
  const trail = Array.from({ length: keep }, (_, i) => ({ x: head.x + side * i * STEP, y: head.y, a: head.a, k: 0 }));
  let goal, since = 0, leaving = false;
  const aim = () => {
    // Ekranın içinde, ortadaki yazıdan ve şimdiki yerden uzakça bir nokta.
    for (let i = 0; i < 20; i++) {
      goal = { x: 30 + Math.random() * (w - 60), y: 50 + Math.random() * (h - 100) };
      if (Math.hypot((goal.x - w / 2) / Math.min(w * .42, 190), (goal.y - h / 2) / 190) > 1 && Math.hypot(goal.x - head.x, goal.y - head.y) > Math.min(w, h) * .55) break;
    }
    since = 0;
  };
  aim();
  const step = () => {
    let want = 0;
    if (!leaving) {
      since += STEP;
      if (Math.hypot(goal.x - head.x, goal.y - head.y) < 80 || since > (w + h) * .9) aim();
      let turn = Math.atan2(goal.y - head.y, goal.x - head.x) - head.a;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      want = Math.max(-TURN, Math.min(TURN, turn / 60));
    }
    head.k += (want - head.k) * .09; head.a += head.k * STEP;   // dönüş yumuşak başlar ve biter
    head.x += Math.cos(head.a) * STEP; head.y += Math.sin(head.a) * STEP;
    trail.unshift({ ...head }); trail.pop();
  };
  let ahead = 0;   // başın son noktayı geçtiği pay; hareket 4 px'lik sıçramalarla görünmesin
  const at = s => {
    const p = Math.max(0, s - ahead + STEP) / STEP, i = Math.min(trail.length - 2, Math.floor(p)), f = p - i, A = trail[i], B = trail[i + 1];
    return { x: A.x + (B.x - A.x) * f, y: A.y + (B.y - A.y) * f, a: A.a + (B.a - A.a) * f, k: A.k };
  };
  const side2 = (p, o) => [p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o];
  // Şeridin from-to arasını, enine lo-hi kadarını kaplayan kavisli dörtgen.
  const patch = (from, to, lo, hi, n = 4) => {
    const pts = Array.from({ length: n + 1 }, (_, i) => at(from + (to - from) * i / n));
    pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...side2(p, hi)));
    for (const p of pts.reverse()) g.lineTo(...side2(p, lo));
    g.closePath();
  };
  const cell = i => {
    const s = i * CELL;
    g.beginPath(); patch(s - .6, s + CELL + .6, -HALF, HALF); g.fillStyle = '#cf3a48'; g.fill();
    g.beginPath();
    for (let j = 0; j < 4; j++) for (const o of [-1, 1]) patch(s + j * 12 + 3, s + j * 12 + 9, o * 30 - 2.6, o * 30 + 2.6, 1);
    g.fillStyle = '#fff6ea'; g.fill();
    const m = at(s + CELL / 2), size = (CELL - 4) * (1 + PIC * Math.abs(m.k)) + 8;
    g.save(); g.beginPath(); patch(s + 2.5, s + CELL - 2.5, -PIC, PIC); g.clip();
    g.translate(m.x, m.y); g.rotate(m.a); g.drawImage(pics[i % pics.length], -size / 2, -size / 2, size, size); g.restore();
  };
  const draw = () => {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    for (let i = cells - 1; i >= 0; i--) {
      const m = at((i + .5) * CELL), r = HALF + CELL;
      if (m.x < -r || m.y < -r || m.x > w + r || m.y > h + r) continue;
      // Üstünden geçtiği yere gölgesi düşer; önceki kare yeniden çizilir ki gölge şeridin kendisine binmesin.
      g.save(); g.translate(0, 4); g.beginPath(); patch(i * CELL, (i + 1) * CELL, -HALF - 1.5, HALF + 1.5); g.fillStyle = '#6427333d'; g.fill(); g.restore();
      if (i < cells - 1) cell(i + 1);
      cell(i);
    }
  };

  return new Promise(done => {
    let ready = false, last = 0, time = 0, speed = ENTER, bits = [], shot = 0, frame, over = false;
    const finish = () => { if (over) return; over = true; cancelAnimationFrame(frame); release(); el.remove(); done(); };
    const release = hold(el, () => {
      if (!ready || leaving) return;
      leaving = true; el.classList.add('bye'); setTimeout(finish, calm ? 50 : 1250);
    });
    setTimeout(() => { ready = true; el.classList.add('ready'); }, calm ? 300 : 2100);
    if (calm) { for (let i = 0; i < 700; i++) step(); setTimeout(draw, 250); return; }   // hareket azaltılmışsa şerit durur
    const tick = t => {
      const dt = Math.min(40, last ? t - last : 16) / 1000; last = t; time += dt;
      speed += ((leaving ? LEAVE : SPEED) - speed) * Math.min(1, dt * (leaving ? 5 : 2.2));
      ahead += speed * dt;
      while (ahead >= STEP) { step(); ahead -= STEP; }
      draw();
      const p = Math.min(1, Math.max(0, (time - COUNT_AT) / COUNT_FOR));   // sayaç, eski filmlerin başındaki gibi sayar
      label.textContent = Math.max(1, Math.round(count * (1 - (1 - p) ** 3)));
      if (!leaving) for (const due = Math.min(time, PARTY) * RATE; shot < due; shot++) bits.push(paper(shot, w, h));
      bits = bits.filter(b => b.y < h + 20 || b.vy < 0);
      fg.setTransform(dpr, 0, 0, dpr, 0, 0); fg.clearRect(0, 0, w, h); toss(fg, bits, dt);
      if (!over) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });
}
