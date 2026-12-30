import { hold } from './acilis.js';
import { posterSrc } from './ui.js';

// Film sayısı kutlaması: üye 10, 25, 50 ve sonra her 50 filmde bir, puanını kaydedince ekranda bir film şeridi dolanır.
// Şeridin başı rastgele seçilen hedeflere kıvrılarak gider, gövdesi aynı yolu izler; o yüzden her seferinde başka bir yol çizer.
export const nextStop = n => n < 10 ? 10 : n < 25 ? 25 : (Math.floor(n / 50) + 1) * 50;
// before'dan after'a geçerken ulaşılan en büyük durak; yoksa 0.
export function stopBetween(before, after) {
  let hit = 0;
  for (let n = nextStop(before); n <= after; n = nextStop(n)) hit = n;
  return hit;
}

// Şerit, izlenen film kadar kare taşır (en çok MOST); film azken kareler büyük, çokken küçük olur ki ekran dolup taşmasın.
export const MOST = 50;
const shape = n => {
  const wide = n <= 10 ? 52 : n <= 25 ? 40 : 31, pic = wide * .75, edge = Math.max(8, wide * .19);   // afişin eni, yarı boyu (2:3), delikli kenar (px)
  return { CELL: wide + 4, PIC: pic, HALF: pic + edge, HOLE: pic + edge / 2, hole: edge * .27, holes: wide < 40 ? 3 : 4, TURN: 1 / (n <= 10 ? 112 : 92) };
};
const STEP = 4, ENTER = 1700, SPEED = 380, LEAVE = 2100;      // iz aralığı (px); girerken, dolaşırken ve en az giderken hız (px/sn)
const COUNT_AT = .6, COUNT_FOR = 1, PARTY = 3, RATE = 100;   // sayacın başlaması ve sürmesi, konfetinin süresi (sn), saniyede kaç parça
const COLORS = ['#fde1e3', '#fff0c9', '#fff6ea', '#f9c6cf'];

// Şeridin kareleri: başta sayı, sonra üyenin filmleri (en yeniden eskiye), sonda yıldız. Afişler, giriş takılmasın diye üçer üçer hazırlanır.
function stills(count, films, scale) {
  const W = Math.round(52 * scale), H = Math.round(78 * scale);
  const make = (i, draw) => {
    const c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = W; c.height = H; g.fillStyle = COLORS[i % COLORS.length]; g.fillRect(0, 0, W, H); g.fillStyle = g.strokeStyle = '#cf3a48'; draw?.(g);
    return c;
  };
  const text = (g, size) => { g.font = `500 ${size}px Quicksand, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; };
  const number = g => { text(g, W * (count > 99 ? .44 : .6)); g.fillText(count, W / 2, H / 2); };
  const star = g => {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const r = W * (i % 2 ? .16 : .35), a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r); }
    g.closePath(); g.lineJoin = 'round'; g.lineWidth = W * .07; g.stroke(); g.fill();
  };
  const fill = async (c, f) => {
    const img = new Image(), g = c.getContext('2d'), real = !!f.poster;
    img.src = posterSrc(f);
    try { await img.decode(); } catch { return; }
    const k = Math.max(W / img.width, H / img.height), w = img.width * k, h = img.height * k;
    g.imageSmoothingQuality = 'high'; g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    if (real) return;
    // Afişi olmayan filmde çizimin üstüne adı yazılır.
    const size = W * .17, lines = [''];
    text(g, size);
    for (const word of f.title.split(' ')) { const next = `${lines.at(-1)} ${word}`.trim(); if (lines.at(-1) && g.measureText(next).width > W * .88) lines.push(word); else lines[lines.length - 1] = next; }
    lines.splice(3); g.fillStyle = '#fff6ea'; g.fillRect(0, H - size * 1.15 * lines.length - size * .5, W, H);
    g.fillStyle = '#642733'; lines.forEach((l, i) => g.fillText(l, W / 2, H - size * 1.15 * (lines.length - i - .5) - size * .15, W * .92));
    // Arşivin afişi hâlâ iniyorsa gelince yerine konur.
    for (let i = 0; f.posterRev && i < 12; i++) { await new Promise(r => setTimeout(r, 500)); if (f.poster) return fill(c, f); }
  };
  const frames = films.map((_, i) => make(i)), queue = films.map((f, i) => [frames[i], f]);
  for (let i = 0; i < 3; i++) (async () => { for (let job; (job = queue.shift());) { const work = fill(...job); await Promise.race([work, new Promise(r => setTimeout(r, 300))]); } })();
  return [make(0, number), ...frames, make(1, star)];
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

export function playReel({ count, films }) {
  const el = document.createElement('div'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.className = 'reel'; el.tabIndex = 0;
  el.setAttribute('role', 'button'); el.setAttribute('aria-label', `Tebrikler! Filmligünler ile birlikte izlediğin ${count}. filme ulaştın. Devam etmek için dokun`);
  el.innerHTML = `<div class="veil"></div><canvas></canvas><canvas></canvas><div class="box"><div class="lead"><b>${calm ? count : 1}</b></div><div class="card"><div class="rays"></div><h2>Tebrikler!</h2><p>Filmligünler ile birlikte izlediğin ${count}. filme ulaştın.</p><small>Devam etmek için dokun</small></div></div>`;
  document.body.append(el); el.focus({ preventScroll: true });
  const [canvas, front] = el.querySelectorAll('canvas'), g = canvas.getContext('2d'), fg = front.getContext('2d'), label = el.querySelector('b');
  const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = front.width = w * dpr; canvas.height = front.height = h * dpr;
  const { CELL, PIC, HALF, HOLE, hole, holes, TURN } = shape(films.length), pics = stills(count, films, dpr);
  const cells = pics.length, long = cells * CELL, keep = Math.ceil(long / STEP) + 3, leave = Math.max(LEAVE, (long + Math.hypot(w, h)) / .95);

  // İz: baştan kuyruğa doğru noktalar. Şerit ekranın dışından girer.
  const side = Math.random() < .5 ? -1 : 1, head = { x: side < 0 ? -HALF : w + HALF, y: h * (.12 + Math.random() * .2), a: side < 0 ? 0 : Math.PI, k: 0 };
  const trail = Array.from({ length: keep }, (_, i) => ({ x: head.x + side * i * STEP, y: head.y, a: head.a, k: 0 }));
  let goal, since = 0, leaving = false;
  // Ortadaki sayaçla pencerenin yeri; şeridin yarısı arkasında kalıyorsa orası dolu sayılır.
  const box = el.querySelector('.box'), top = (h - box.offsetHeight) / 2, blocks = [...box.children].map(e => ({ w: e.offsetWidth / 2 + HALF * .4, top: top + e.offsetTop - HALF * .4, end: top + e.offsetTop + e.offsetHeight + HALF * .4 }));
  const behind = (x, y) => blocks.some(b => Math.abs(x - w / 2) < b.w && y > b.top && y < b.end);
  const aim = () => {
    // Rastgele noktalardan en boş yerdeki seçilir: pencerenin arkasından en az geçilen, şeridin kendi gövdesine en uzak olan.
    let best = Infinity;
    for (let i = 0; i < 30; i++) {
      const x = 30 + Math.random() * (w - 60), y = 50 + Math.random() * (h - 100);
      if (Math.hypot(x - head.x, y - head.y) < Math.min(w, h) * .5) continue;
      let hidden = 0, room = 260;
      for (let j = 1; j <= 10; j++) if (behind(head.x + (x - head.x) * j / 10, head.y + (y - head.y) * j / 10)) hidden += .1;
      for (let j = 0; j < trail.length; j += 12) room = Math.min(room, Math.hypot(trail[j].x - x, trail[j].y - y));
      const cost = hidden * 1.2 - room / 260 + Math.random() * .35;
      if (cost < best) { best = cost; goal = { x, y }; }
    }
    goal ||= { x: w / 2, y: h * .85 };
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
    for (let j = 0; j < holes; j++) for (const o of [-1, 1]) patch(s + (j + .24) * CELL / holes, s + (j + .76) * CELL / holes, o * HOLE - hole, o * HOLE + hole, 1);
    g.fillStyle = '#fff6ea'; g.fill();
    const m = at(s + CELL / 2), size = (CELL - 4) * (1 + PIC * Math.abs(m.k)) + 1;   // dönüşte dış kenar açılır, afiş onu da kaplasın
    g.save(); g.beginPath(); patch(s + 2, s + CELL - 2, -PIC, PIC); g.clip();
    g.translate(m.x, m.y); g.rotate(m.a); g.drawImage(pics[i], -size / 2, -size * .75, size, size * 1.5); g.restore();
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
      const gap = last ? t - last : 16, dt = Math.min(40, gap) / 1000; last = t; time += Math.min(500, gap) / 1000;   // sayaç, kareler yavaş çizilse de gecikmez
      speed += ((leaving ? leave : SPEED) - speed) * Math.min(1, dt * (leaving ? 5 : 2.2));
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
