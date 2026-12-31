// Başkanların istatistik sayfası. Yalnızca puanları açılmış filmler sayılır; hepsi ekrandaki veriden hesaplanır.
import { esc, num, avg, icon, poster } from './ui.js';

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const MODES = [['all', 'Tümü'], ['year', 'Yıl'], ['month', 'Ay'], ['years', 'Yıllar']];
const today = new Date();
// Seçili dönem; sayfadan çıkıp dönünce korunur.
const period = { mode: 'all', y: today.getFullYear(), m: today.getMonth(), from: today.getFullYear() - 1, to: today.getFullYear(), sort: 'films' };
export function setStat(key, value) { period[key] = ['mode', 'sort'].includes(key) ? value : +value; }

const mean = a => a.length ? a.reduce((t, x) => t + x, 0) / a.length : null;
const spread = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
const show = v => v == null ? '–' : avg(v);
const signed = v => `${v > 0 ? '+' : v < 0 ? '−' : ''}${avg(Math.abs(v))}`;
const group = (list, keys) => { const g = new Map(); for (const x of list) for (const k of keys(x)) g.has(k) ? g.get(k).push(x) : g.set(k, [x]); return [...g]; };
const split = t => [...new Set((t || '').split(',').map(x => x.trim()).filter(Boolean))];

// Dönemin başı ve sonu (son dahil değil); null: sınırsız.
function range({ mode, y, m, from, to }) {
  if (mode === 'year') return [new Date(y, 0), new Date(y + 1, 0)];
  if (mode === 'month') return [new Date(y, m), new Date(y, m + 1)];
  if (mode === 'years') return [new Date(Math.min(from, to), 0), new Date(Math.max(from, to) + 1, 0)];
  return null;
}
const inside = (r, iso) => { const d = new Date(iso); return !r || d >= r[0] && d < r[1]; };

// films: [{ f, at, rs }] puanları açık filmler, tarihleri ve puanları
function collect(S, all, r) {
  const films = all.filter(x => inside(r, x.at)), rs = films.flatMap(x => x.rs);
  return { films, rs, comments: rs.filter(x => x.comment).length, stars: S.stars.filter(s => inside(r, s.at)), news: S.news.filter(n => inside(r, n.at)).length,
    minutes: films.reduce((t, x) => t + (x.f.minutes || 0), 0), timeless: films.filter(x => !x.f.minutes).length };
}

// Sütunlar tek renk; sütuna dokununca altta ayrıntısı yazar.
let figs = 0;
function columns(list, hint) {
  const id = `fig${figs++}`, top = Math.max(1, ...list.map(x => x.n));
  return `<figure class="cols"><div role="group">${list.map(x => `<button type="button" data-act="stat-tip" data-id="${id}|${esc(x.tip)}" aria-label="${esc(x.tip)}"><b>${x.n || ''}</b><i style="height:${x.n / top * 110}px"></i><small>${x.label}</small></button>`).join('')}</div><figcaption id="${id}" aria-live="polite">${hint}</figcaption></figure>`;
}
const bars = list => { const top = Math.max(1, ...list.map(x => x.n));
  return `<ul class="bars-h">${list.map(x => `<li><span>${esc(x.label)}</span><small>${x.n} film, ort. ${show(x.avg)}</small><i style="width:${x.n / top * 100}%"></i></li>`).join('')}</ul>`; };
const pack = ([label, xs]) => ({ label, n: xs.length, avg: mean(xs.filter(x => x.avg != null).map(x => x.avg)) });

const filmLine = (x, note, value) => `<li><a href="#film/${esc(x.f.id)}"><span class="thumb">${poster(x.f, 'mini')}</span><span class="t">${note ? `<small>${note}</small>` : ''}<strong>${esc(x.f.title)}</strong></span><span class="n">${value}</span></a></li>`;

export function viewStats({ S, isOpen, dayOf, head, avatar }) {
  figs = 0;
  const byFilm = new Map(); for (const r of S.ratings) byFilm.has(r.filmId) ? byFilm.get(r.filmId).push(r) : byFilm.set(r.filmId, [r]);
  const all = S.films.filter(f => isOpen(f) && dayOf(f)).map(f => { const rs = byFilm.get(f.id) || []; return { f, at: dayOf(f), rs, avg: mean(rs.map(r => r.score)) }; });
  const seen = [...all.map(x => x.at), ...S.stars.map(s => s.at), ...S.news.map(n => n.at)].map(t => new Date(t).getFullYear());
  const last = new Date().getFullYear(), first = Math.min(last, ...seen), years = Array.from({ length: last - first + 1 }, (_, i) => last - i);
  for (const k of ['y', 'from', 'to']) period[k] = Math.min(last, Math.max(first, period[k]));
  const { mode, y, m } = period, r = range(period), now = collect(S, all, r);
  // Yıl ve ayda bir önceki dönem de yazılır.
  const prev = mode === 'year' ? { mode, y: y - 1 } : mode === 'month' ? { mode, y: m ? y : y - 1, m: (m + 11) % 12 } : null;
  const old = prev && collect(S, all, range(prev)), oldName = prev && (mode === 'year' ? prev.y : MONTHS[prev.m]);

  const pick = (key, list, label) => `<select data-stat="${key}" aria-label="${label}">${list.map(([v, t]) => `<option value="${v}"${v === period[key] ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
  const ys = years.map(v => [v, v]);
  const filter = `<section class="period"><div class="modes" role="group" aria-label="Dönem">${MODES.map(([k, t]) => `<button type="button" data-act="stat-mode" data-id="${k}" aria-pressed="${k === mode}">${t}</button>`).join('')}</div>
    ${mode === 'year' ? pick('y', ys, 'Yıl') : mode === 'month' ? `<div class="two">${pick('m', MONTHS.map((t, i) => [i, t]), 'Ay')}${pick('y', ys, 'Yıl')}</div>` : mode === 'years' ? `<div class="two">${pick('from', ys, 'İlk yıl')}${pick('to', ys, 'Son yıl')}</div>` : ''}</section>`;
  const page = body => `${head('İstatistikler', `<a class="back" href="#yonet">${icon('geri')}Yönet</a>`)}<main class="stat">${filter}${body}</main>`;

  const per = d => d.films.length ? d.rs.length / d.films.length : null, net = d => d.stars.reduce((t, s) => t + (s.delta || 1), 0), time = d => d.minutes ? `${num(Math.round(d.minutes / 60))} saat` : '–';
  const tile = (name, f, note = '') => `<div><dt>${name}</dt><dd>${f(now)}</dd>${old ? `<small>${oldName}: ${f(old)}</small>` : ''}${note ? `<small>${note}</small>` : ''}</div>`;
  const tiles = `<dl class="tiles">${tile('Film', d => d.films.length)}${tile('Grup ortalaması', d => show(mean(d.rs.map(x => x.score))))}${tile('Verilen puan', d => num(d.rs.length))}${tile('Yazılan yorum', d => num(d.comments))}
    ${tile('Film başına puan veren', d => per(d) == null ? '–' : `${num(per(d))} kişi`)}${tile('İzleme süresi', time, now.timeless && now.minutes ? `${now.timeless} filmin süresi girilmemiş` : '')}${tile('Yıldız', net)}${tile('Duyuru', d => d.news)}</dl>`;
  if (!now.films.length) return page(`${tiles}<div class="empty"><h3>Bu dönemde film yok</h3><p>Başka bir dönem seçebilirsin.</p></div>`);

  // Film sayısı: tek yılda aylara, birden çok yılda yıllara göre
  const span = mode === 'year' ? [y] : mode === 'years' ? years.filter(v => v >= Math.min(period.from, period.to) && v <= Math.max(period.from, period.to)).reverse() : [...years].reverse();
  const count = (label, name, xs) => ({ label, n: xs.length, tip: xs.length ? `${name}: ${xs.length} film, ortalama ${show(mean(xs.flatMap(x => x.rs.map(q => q.score))))}` : `${name}: film yok` });
  const time2 = mode === 'month' ? '' : `<section><h2>${span.length > 1 ? 'Yıllara' : 'Aylara'} göre film</h2>${columns(span.length > 1
    ? span.map(v => count(span.length > 7 ? `’${String(v).slice(2)}` : v, v, now.films.filter(x => new Date(x.at).getFullYear() === v)))
    : MONTHS.map((t, i) => count(t[0], `${t} ${span[0]}`, now.films.filter(x => new Date(x.at).getMonth() === i))), 'Ortalamayı görmek için bir sütuna dokun.')}</section>`;

  const dist = now.rs.length ? `<section><h2>Puanların dağılımı</h2>${columns(Array.from({ length: 10 }, (_, i) => { const k = i + 1, n = now.rs.filter(x => Math.floor(x.score) === k).length;
    return { label: k, n, tip: `${k === 10 ? 'Tam 10' : `${k},0 – ${k},9 arası`}: ${n} puan, tüm puanların %${Math.round(n / now.rs.length * 100)} kadarı` }; }), '7 sütunu, 7,0 ile 7,9 arasındaki puanları gösterir.')}</section>` : '';

  // Tek kişinin puanı sıralamayı belirlemesin: yeterince puan almış film varsa yalnızca onlar yarışır.
  const rated = now.films.filter(x => x.rs.length), fair = rated.filter(x => x.rs.length >= 3), pool = fair.length ? fair : rated;
  const best = [...pool].sort((a, b) => b.avg - a.avg || b.rs.length - a.rs.length), max = (list, f) => list.reduce((a, x) => !a || f(x) > f(a) ? x : a, null);
  const said = x => x.rs.filter(q => q.comment).length, split2 = max(fair, x => spread(x.rs.map(q => q.score))), talk = max(rated, said), crowd = max(rated, x => x.rs.length), known = pool.filter(x => x.f.imdbRating), up = max(known, x => x.avg - x.f.imdbRating), down = max(known, x => x.f.imdbRating - x.avg);
  const tops = best.length ? `<section><h2>En yüksek puanlılar</h2><ul class="rows">${best.slice(0, 5).map(x => filmLine(x, '', avg(x.avg))).join('')}</ul></section>
    <section><h2>Öne çıkan filmler</h2><ul class="rows">${[best.length > 5 && filmLine(best.at(-1), 'En düşük puanlı', avg(best.at(-1).avg)),
      split2 && spread(split2.rs.map(q => q.score)) > 0 && filmLine(split2, 'Puanların en çok ayrıştığı', `${num(Math.min(...split2.rs.map(q => q.score)))} – ${num(Math.max(...split2.rs.map(q => q.score)))}`),
      filmLine(crowd, 'En çok kişinin puanladığı', `${crowd.rs.length} kişi`), said(talk) && filmLine(talk, 'En çok yorum alan', `${said(talk)} yorum`),
      up && up.avg > up.f.imdbRating && filmLine(up, `IMDb’den en çok beğendiğimiz (IMDb ${avg(up.f.imdbRating)})`, signed(up.avg - up.f.imdbRating)), down && down.avg < down.f.imdbRating && filmLine(down, `IMDb’den en az beğendiğimiz (IMDb ${avg(down.f.imdbRating)})`, signed(down.avg - down.f.imdbRating))].filter(Boolean).join('')}</ul></section>` : '';

  // Üyeler
  const people = S.members.filter(p => p.active).map(p => {
    const mine = [], away = [];
    for (const x of now.films) { const q = x.rs.find(q => q.memberId === p.id); if (!q) continue; mine.push(q); if (x.rs.length > 1) away.push(Math.abs(q.score - mean(x.rs.filter(o => o !== q).map(o => o.score)))); }
    return { p, films: mine.length, avg: mean(mine.map(q => q.score)), notes: mine.filter(q => q.comment).length, stars: now.stars.filter(s => s.memberId === p.id).reduce((t, s) => t + (s.delta || 1), 0), away: mean(away) };
  });
  const cols = [['films', 'Film'], ['avg', 'Ort.'], ['notes', 'Yorum'], ['stars', 'Yıldız']], key = period.sort;
  const table = `<table class="who"><thead><tr><th scope="col">Üye</th>${cols.map(([k, t]) => `<th scope="col"${k === key ? ' aria-sort="descending"' : ''}><button type="button" data-act="stat-sort" data-id="${k}">${t}</button></th>`).join('')}</tr></thead>
    <tbody>${people.sort((a, b) => (b[key] ?? -1) - (a[key] ?? -1) || b.films - a.films || a.p.name.localeCompare(b.p.name, 'tr')).map(x => `<tr><th scope="row"><a href="#profil/${esc(x.p.id)}">${avatar(x.p)}<span>${esc(x.p.name)}</span></a></th><td>${x.films}</td><td>${show(x.avg)}</td><td>${x.notes}</td><td>${x.stars}</td></tr>`).join('')}</tbody></table>`;
  const enough = people.filter(x => x.films >= Math.min(3, now.films.length) && x.films);
  // Eşitlikte ilk iki isim, sonra kalan sayı
  const who = (label, list, f, text) => { const v = list.map(f).filter(x => x != null); if (!v.length) return ''; const t = Math.max(...v), won = list.filter(x => f(x) === t); if (won.length === list.length && list.length > 1) return '';
    return `<li class="still">${avatar(won[0].p)}<span class="t"><small>${label}</small><strong>${esc(won.slice(0, 2).map(x => x.p.name).join(', '))}${won.length > 2 ? ` ve ${won.length - 2} kişi` : ''}</strong></span><span class="n">${text(won[0])}</span></li>`; };
  const some = people.some(x => x.notes), stories = [who('En çok film puanlayan', people, x => x.films, x => x.films), some ? who('En çok yorum yazan', people, x => x.notes, x => x.notes) : '', who('Ortalaması en yüksek', enough, x => x.avg, x => avg(x.avg)), who('Ortalaması en düşük', enough, x => -x.avg, x => avg(x.avg)),
    who('Gruba en yakın puan veren', enough, x => x.away == null ? null : -x.away, x => `±${avg(x.away)}`), who('Gruptan en çok ayrışan', enough, x => x.away, x => `±${avg(x.away)}`)].join('');
  const members = `<section><h2>Üyeler</h2><p class="sub">Sıralamak için bir başlığa dokun.</p>${table}</section>${stories ? `<section><h2>Öne çıkan üyeler</h2><ul class="rows">${stories}</ul></section>` : ''}`;

  const rank = list => list.map(pack).sort((a, b) => b.n - a.n || (b.avg ?? 0) - (a.avg ?? 0));
  const genres = rank(group(now.films, x => split(x.f.genre))).slice(0, 8), directors = rank(group(now.films, x => split(x.f.director))).filter(x => x.n > 1).slice(0, 6);
  const ages = group(now.films.filter(x => x.f.year), x => [Math.floor(x.f.year / 10) * 10]).sort((a, b) => b[0] - a[0]).map(([k, xs]) => pack([`${k}–${k + 9}`, xs]));
  const kinds = `${genres.length ? `<section><h2>Türler</h2><p class="sub">Bir film birden fazla türde sayılabilir.</p>${bars(genres)}</section>` : ''}${directors.length ? `<section><h2>Birden fazla filmi izlenen yönetmenler</h2>${bars(directors)}</section>` : ''}${ages.length ? `<section><h2>Yapım yılları</h2>${bars(ages)}</section>` : ''}`;
  return page(`${tiles}${time2}${dist}${tops}${members}${kinds}<p class="hint">Puanları henüz açılmamış film sayılmaz.</p>`);
}
