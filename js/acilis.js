// İlk giriş: kırmızı perde, adına kesilen bilet, perde açılınca üyenin çizimi. Zamanlama css/app.css içinde (.intro).
const corn = '<svg viewBox="0 0 40 40"><g fill="#fff0c2" stroke="#d9963c" stroke-width="1.6"><circle cx="13" cy="16" r="8.5"/><circle cx="26" cy="13" r="8.5"/><circle cx="28" cy="25" r="8"/><circle cx="16" cy="27" r="8"/></g><circle cx="20.5" cy="20" r="7.5" fill="#fff0c2"/><path d="M15 20q4-4 8 0" fill="none" stroke="#d9963c" stroke-width="1.6" stroke-linecap="round"/></svg>';
const COUNT = 18;

// name ve face hazır HTML'dir. spot: alttaki ekranda aynı çizim varsa yeri; perde tam onun üstünde açılır.
export function playIntro({ name, face, spot }) {
  const el = document.createElement('div');
  el.className = 'intro';
  el.setAttribute('aria-hidden', 'true');
  if (spot?.width) el.style.cssText = `--x:${spot.left + spot.width / 2}px;--y:${spot.top + spot.height / 2}px`;
  const pops = Array.from({ length: COUNT }, (_, i) => {
    const a = (i + .5) / COUNT * Math.PI * 2, far = 125 + i * 37 % 60;
    return `<i style="--dx:${Math.round(Math.cos(a) * far)}px;--dy:${Math.round(Math.sin(a) * far - 70)}px;--r:${i * 97 % 360 - 180}deg;--s:${(.7 + i * 13 % 7 / 12).toFixed(2)}">${corn}</i>`;
  }).join('');
  el.innerHTML = `<div class="stage"><div class="pops">${pops}</div><div class="face">${face}</div></div>
    <div class="drape l"></div><div class="drape r"></div><div class="valance"></div>
    <div class="entry"><div class="badge"><img src="icons/logo.png" alt=""></div>
      <div class="slot"><div class="ticket"><div class="part"><small>1 kişilik üyelik</small><b>Hoş geldin</b><span>${name}</span></div><div class="stub"><i></i></div></div></div></div>
    <p class="skip">Geçmek için dokun</p>`;
  return new Promise(done => {
    let over = false;
    const end = () => { if (over) return; over = true; removeEventListener('keydown', pass, true); clearTimeout(limit); el.remove(); done(); };
    const pass = e => { e.stopPropagation(); if (e.type === 'keydown') e.preventDefault(); el.classList.add('leave'); setTimeout(end, 220); };
    const limit = setTimeout(end, 9000);   // animasyon bir nedenle bitmezse ekran kapalı kalmasın
    for (const t of ['touchstart', 'touchmove', 'touchend']) el.addEventListener(t, e => e.stopPropagation(), { passive: true });   // alttaki sayfa çekilip yenilenmesin
    el.addEventListener('click', pass);
    addEventListener('keydown', pass, true);
    el.addEventListener('animationend', e => { if (e.target === el) end(); });
    document.body.append(el);
    // Görseller hazır olunca başlar; bağlantı yavaşsa en çok 1,5 saniye bekler.
    Promise.race([Promise.all([...el.querySelectorAll('img')].map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 1500))]).then(() => el.classList.add('go'));
  });
}
