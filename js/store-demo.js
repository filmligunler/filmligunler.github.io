// Örnek veri katmanı: her şey yalnızca bu tarayıcıda (localStorage) durur.
// Kurallar (gizli puan, başkan yetkisi) burada da uygulanır ki arayüz gerçeğe uygun denensin.
// Gerçek güvenlik Supabase tarafında, sunucuda sağlanmalı.
import { CONFIG } from './config.js';
import { artUrl, cleanName } from './ui.js';

const KEY = 'filmligunler-demo-v3';
const SESSION = 'filmligunler-demo-oturum';
const DAY = 864e5;
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
// Büyük/küçük harf ve i/ı/İ/I farkını yok sayar (telefon klavyeleri karıştırabiliyor).
const fold = s => cleanName(s).replace(/ı/g, 'i');
const plain = s => fold(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');   // ş yerine s yazanı da bul
const same = (a, b) => fold(a) === fold(b);
const newCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKMNPRSTUVYZ23456789'[Math.floor(Math.random() * 28)]).join('');

// Bilgisayardaki denemede gerçek üye listesi (ozel/, depoya girmez) varsa o kullanılır.
let people = ['deniz aydın', 'ece şahin', 'mert kaya', 'zeynep arı', 'can yıldız', 'elif koç', 'burak tan', 'selin ışık', 'kerem usta', 'aslı güneş', 'onur çınar'].map(name => ({ name }));
if (location.hostname === 'localhost') try { const r = await fetch('ozel/uyeler.json'); if (r.ok) people = await r.json(); } catch { /* yoksa örnek isimler */ }

function seed() {
  const next = new Date();
  next.setHours(23, 0, 0, 0);
  next.setDate(next.getDate() + 3); // örnekler hep hafta ortasında başlasın
  const week = n => { const d = new Date(next); d.setDate(d.getDate() + n * 7); return d.toISOString(); };
  const members = people.map(({ name, art = '' }, i) => ({ id: 'u' + i, name, art, bg: '', isMod: i === 0, active: true }));
  const films = [
    ['f1', 'Selvi Boylum Al Yazmalım', 1977, 'Atıf Yılmaz', null, -4, ''],
    ['f2', 'Whiplash', 2014, 'Damien Chazelle', 106, -3, ''],
    ['f3', 'Kış Uykusu', 2014, 'Nuri Bilge Ceylan', 196, -2, 'Uzun film, iki akşama bölebilirsiniz.'],
    ['f4', 'Parazit', 2019, 'Bong Joon-ho', 132, -1, ''],
    ['f5', 'Perfect Days', 2023, 'Wim Wenders', 124, 0, 'Sakin bir film. Telefonu kenara koyup izleyin.'],
    ['f6', 'Sevmek Zamanı', 1965, 'Metin Erksan', null, 1, ''],
  ].map(([id, title, year, director, minutes, w, note]) => ({ id, title, year, director, minutes, note, poster: '', startAt: w > 0 ? null : new Date(new Date(week(w)) - 2 * 36e5).toISOString(), rateAt: w > 0 ? null : week(w), day: null, addedAt: week(w - 2) }));
  const scores = {
    f1: [9, 9.5, 8, 10, 7.5, 9, null, 9, 8.5, 9.5, 8],
    f2: [9, 8.5, 10, 8, 9, 7.5, 9.5, 8, 9, null, 9],
    f3: [8.5, 6, 7, 9, 5.5, 8, null, 7.5, 6.5, 9, null],
    f4: [9, 9.5, 9, 8.5, 9, 10, 8, 9, null, 8.5, 9.5],
    f5: [null, 8, null, 9, null, 7.5, 6.5, null, null, 8.5, null],
  };
  const comments = {
    f1: { 1: 'Sevgi neydi? Her izleyişte aynı yerde dağılıyorum.', 4: 'Müziği filmin yarısı.', 9: 'Finaldeki seçim hâlâ tartışılır.' },
    f2: { 2: 'Son on dakikada nefes almadım.', 5: 'Hocanın yöntemini savunan varsa konuşalım.', 8: 'Bateriye başlama isteği verdi, bir günde geçti.' },
    f3: { 1: 'Diyaloglar güzel ama bana uzun geldi.', 3: 'Kapadokya kışı ayrı bir karakter gibi.', 4: 'İkinci yarıda koptum.' },
    f4: { 0: 'Merdiven kullanımı çok iyi düşünülmüş.', 5: 'Kusursuz. Tür değiştirdiği an unutulmaz.', 6: 'Beklentim çok yüksekti, yine de sevdim.' },
    f5: { 3: 'Küçük şeylerin filmi.' },
  };
  const ratings = [];
  for (const f in scores) scores[f].forEach((score, i) => {
    if (score != null) ratings.push({ filmId: f, memberId: 'u' + i, score, comment: comments[f][i] || '' });
  });
  const ago = n => new Date(Date.now() - n * DAY).toISOString();
  const stars = [[3, 'Kış Uykusu için hazırladığı sahne notları', 13], [5, 'Parazit tartışmasını açan yorum', 6], [3, 'Dört haftadır ilk puan veren üye', 5],
    [2, 'Whiplash gecesini organize etti', 20], [9, 'Gelecek ay için film listesi hazırladı', 3], [1, 'Yeni üyeye grubu anlattı', 34], [3, 'Yönetmen hakkında bilgi paylaştı', 40]]
    .map(([m, reason, d], i) => ({ id: 's' + i, memberId: 'u' + m, reason, at: ago(d) }));
  const news = [
    { id: 'n1', text: 'Bu haftanın filmi Perfect Days. Puanlarınızı yorumlama başlamadan girmeyi unutmayın.', at: ago(1) },
    { id: 'n2', text: 'Gelecek ay için film önerilerinizi gruba yazabilirsiniz.', at: ago(5) }];
  return { inviteCode: 'FILM24', members, films, ratings, stars, news };
}

let db;
try { db = JSON.parse(localStorage.getItem(KEY)); } catch { /* bozuk kayıt: yeniden kur */ }
if (!db) { db = seed(); save(); }

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch { throw Error('Cihazda yer kalmadı, kaydedilemedi.'); }
}
const me = () => db.members.find(m => m.id === localStorage.getItem(SESSION) && m.active);
const user = () => me() || fail('Önce giriş yapmalısın.');
const mod = () => (user().isMod ? me() : fail('Bunu yalnızca başkan yapabilir.'));
const fail = msg => { throw Error(msg); };
const midnight = t => new Date(t).setHours(24, 0, 0, 0);   // o günün gece yarısı
const revealed = f => !!f.rateAt && new Date(f.rateAt) <= new Date();
// Sıra kuralları kurulum.sql içindeki film_order ve current_film ile aynı.
const timeOf = f => f.rateAt ? +new Date(f.rateAt) : f.day ? midnight(`${f.day}T12:00`) : null;
const orderOf = f => timeOf(f) ?? Math.min(Infinity, ...db.films.filter(x => !revealed(x) && x.addedAt > f.addedAt).map(timeOf).filter(t => t != null));
const queue = () => db.films.filter(f => !revealed(f)).sort((a, b) => (orderOf(a) === orderOf(b) ? 0 : orderOf(a) - orderOf(b)) || (timeOf(a) != null) - (timeOf(b) != null) || a.addedAt.localeCompare(b.addedAt));
const shared = f => !!f.rateAt && new Date(f.startAt || f.rateAt) <= new Date();   // puanlar herkese açık mı
const talking = f => f.startAt && new Date(f.startAt) <= new Date();
// Kurallar kurulum.sql içindeki can_rate ile aynı.
const canRate = (f, current) => { const left = f.closeAt && new Date(f.closeAt) > new Date(); return revealed(f) ? !!left || db.pastOpen !== false : f.id === current?.id && (!f.closeAt || left); };
const currentFilm = () => { const next = queue(); return next.find(talking) || next[0]; };
const checkScore = score => { const steps = (score - CONFIG.scoreMin) / CONFIG.scoreStep; if (!(score >= CONFIG.scoreMin && score <= CONFIG.scoreMax) || Math.abs(steps - Math.round(steps)) > 1e-6) fail('Önce puanını seç.'); };
function freeName(name, self) {
  name = cleanName(name);
  if (!name || [...name].length > 25) fail('İsim 1 ile 25 karakter arasında olmalı.');
  if (db.members.some(m => m.active && m !== self && same(m.name, name))) fail('Bu isim kullanılıyor, başka bir isim yaz.');
  return name;
}
function crowded() {
  const kinds = ['Dram', 'Komedi', 'Dram, Romantik', 'Gerilim, Gizem', 'Bilim-Kurgu', 'Animasyon, Aile', 'Suç, Dram'], makers = ['Nuri Bilge Ceylan', 'Agnès Varda', 'Hayao Miyazaki', 'Yılmaz Güney', 'Akira Kurosawa', 'Greta Gerwig', 'Bong Joon-ho', 'Metin Erksan', 'Alfred Hitchcock'];
  const films = [], ratings = [], dice = n => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };   // hep aynı örnek çıksın
  for (let i = 0; i < 110; i++) {
    if (dice(i + .3) < .2) continue;
    const id = `dolu${i}`, at = new Date(Date.now() - (120 - i + 5) * 7 * DAY), base = 5.5 + dice(i + .7) * 3.5;
    films.push({ id, title: `Örnek film ${films.length + 1}`, year: 1955 + Math.floor(dice(i + .1) * 70), director: makers[Math.floor(dice(i + .2) * makers.length)], minutes: i % 9 ? 85 + Math.floor(dice(i + .4) * 70) : null, note: '', poster: '', genre: kinds[Math.floor(dice(i + .5) * kinds.length)], overview: '', imdbId: '', imdbRating: i % 5 ? Math.round((base + dice(i + .6) * 2 - 1) * 10) / 10 : null, startAt: null, rateAt: at.toISOString(), day: null, addedAt: at.toISOString(), old: true, canRate: false });
    db.members.forEach((m, k) => { if (dice(i * 31 + k) > .35 + k * .03) ratings.push({ filmId: id, memberId: m.id, score: Math.min(10, Math.max(1, Math.round((base + (dice(i * 17 + k) - .5) * 3 + (k % 3 - 1) * .5) * 10) / 10)), comment: dice(i * 7 + k) > .7 ? 'Örnek yorum.' : '' }); });
  }
  return { films, ratings };
}
const topOf = u => Math.max(u.filmTop || 0, db.ratings.filter(r => r.memberId === u.id).length);   // kutlama tekrarlanmasın diye en yüksek sayı
// Doğum günü kuralları kurulum.sql içindeki is_bday ve party ile aynı.
const today = () => new Date().toLocaleDateString('sv');
const isBday = (born, day) => { if (!born) return false; const y = +day.slice(0, 4), md = born.slice(5), leap = new Date(y, 1, 29).getMonth() === 1; return (md === '02-29' && !leap ? '02-28' : md) === day.slice(5); };
const party = m => m.cakeDay === today() ? 'done' : m.partyDay === today() ? 'sent' : isBday(m.born, today()) ? 'today' : null;
const film = fid => db.films.find(f => f.id === fid) || fail('Film bulunamadı.');
const member = mid => db.members.find(m => m.id === mid) || fail('Üye bulunamadı.');

export const store = {
  isDemo: true,

  demoNames: () => { const a = db.members.filter(m => m.active); return [a.find(m => m.isMod).name, a.find(m => !m.isMod).name]; },
  async login(code, name) {
    if (!same(code, db.inviteCode)) throw Object.assign(Error('Davet kodu geçersiz. Gruptaki son davet linkine dokun.'), { badCode: true });
    const on = db.members.filter(m => m.active), near = on.filter(m => plain(m.name) === plain(name));
    const m = on.find(m => same(m.name, name)) || (near.length === 1 && near[0]) || fail('Bu isimde bir üye yok. Adını ve soyadını yaz.');
    localStorage.setItem(SESSION, m.id);
  },
  async setBg(bg) { if (!/^#[0-9a-f]{6}$/.test(bg)) fail('Bir renk seç.'); user().bg = bg; save(); },
  async rename(name) { const u = user(); u.name = freeName(name, u); save(); },
  async addMember(name) { mod(); db.members.push({ id: id(), name: freeName(name), art: '', bg: '', isMod: false, active: true }); save(); },
  async logout() { localStorage.removeItem(SESSION); },

  // Ekranların ihtiyaç duyduğu her şey. Giriş yoksa null.
  async load() {
    const u = me();
    if (!u) return null;
    if (!u.starSeen) { u.starSeen = new Date().toISOString(); save(); }   // var olan yıldızlar kutlanmaz
    const next = queue(), films = [...db.films.filter(revealed).sort((a, b) => a.rateAt.localeCompare(b.rateAt)), ...next];
    const current = currentFilm();
    const open = new Set(films.filter(shared).map(f => f.id));
    const rated = {};
    for (const r of db.ratings) (rated[r.filmId] ||= []).push(r.memberId);
    const extra = new URLSearchParams(location.search).has('dolu') ? crowded() : null;   // ?ornek&dolu: istatistikler için üç yıllık örnek arşiv, kaydedilmez
    if (extra) { films.unshift(...extra.films); for (const f of extra.films) { open.add(f.id); rated[f.id] = extra.ratings.filter(r => r.filmId === f.id).map(r => r.memberId); } }
    return structuredClone({
      me: { id: u.id, name: u.name, isMod: u.isMod, bg: u.bg, starSeen: u.starSeen, filmTop: topOf(u), bday: ['sent', 'today'].includes(party(u)) }, rules: db.rules || '',
      inviteCode: u.isMod ? db.inviteCode : null,
      members: db.members.map(({ art, born, partyDay, cakeDay, ...m }) => ({ ...m, img: artUrl(art), ...(u.isMod && { born: born || null, party: party({ born, partyDay, cakeDay }) }) })),
      pastOpen: u.isMod ? db.pastOpen !== false : null,
      films: films.map(f => ({ ...f, canRate: canRate(f, current), closeAt: u.isMod ? f.closeAt : null })), current: current?.id || null,
      ratings: [...(extra?.ratings || []), ...db.ratings.filter(r => open.has(r.filmId) || r.memberId === u.id)],
      plans: (db.plans || []).filter(p => p.choice && next.some(f => f.id === p.filmId)),
      rated, stars: db.stars, news: db.news,
    });
  },

  async saveRating(filmId, score, comment) {
    const u = user(), f = film(filmId);
    if (!canRate(f, currentFilm())) fail('Bu filmin puanlaması kapandı.');
    if (!revealed(f) && !db.plans?.some(p => p.filmId === filmId && p.memberId === u.id && ['yes', 'seen'].includes(p.choice))) fail('Puan vermek için önce "İzleyeceğim" ya da "İzledim" seçeneğine dokun.');
    checkScore(score);
    const old = db.ratings.find(r => r.filmId === filmId && r.memberId === u.id);
    if (old && shared(f)) fail('Puanlar açıldı, puanın artık değiştirilemez.');
    comment = comment.trim().slice(0, 5000);
    if (old) Object.assign(old, { score, comment });
    else db.ratings.push({ filmId, memberId: u.id, score, comment });
    u.filmTop = topOf(u);
    save();
  },
  async deleteRating(filmId) {
    const u = user(), f = film(filmId);
    if (shared(f)) fail('Puanlar açıldı, puanın artık geri alınamaz.');
    if (!canRate(f, currentFilm())) fail('Bu filmin puanlaması kapandı.');
    u.filmTop = topOf(u);
    db.ratings = db.ratings.filter(r => r.filmId !== filmId || r.memberId !== u.id); save();
  },

  async setPlan(filmId, choice, seat) {
    const u = user(), mine = p => p.filmId === filmId && p.memberId === u.id;
    if (revealed(film(filmId))) fail('Bu filmin haftası bitti.');
    if (db.ratings.some(mine)) fail('Bu filme puan verdin, işaretin değişmez.');
    const old = (db.plans || []).find(mine), others = (db.plans || []).filter(p => !mine(p)), taken = others.filter(p => p.filmId === filmId && p.choice === 'yes').map(p => p.seat);
    if (choice === 'yes') {
      seat ??= old?.seat;
      if (seat == null) for (seat = 0; taken.includes(seat);) seat++;
      if (taken.includes(seat)) fail('Bu koltuk az önce doldu, başka bir yer seç.');
    } else seat = null;
    db.plans = others;
    if (choice) db.plans.push({ filmId, memberId: u.id, choice, seat });
    save();
    return seat;
  },
  async setRating(memberId, filmId, score, comment) {
    mod(); member(memberId); checkScore(score);
    if (!revealed(film(filmId))) fail('Yalnızca geçmişteki filmlerin puanı düzenlenebilir.');
    const old = db.ratings.find(r => r.filmId === filmId && r.memberId === memberId);
    comment = comment.trim().slice(0, 5000);
    if (old) Object.assign(old, { score, comment }); else db.ratings.push({ filmId, memberId, score, comment });
    save();
  },
  async setPastOpen(on) { mod(); db.pastOpen = on; save(); },

  async saveFilm(data, isOld) {
    mod();
    const title = data.title.trim();
    if (!title) fail('Film adını yaz.');
    const old = data.id && film(data.id), done = old && revealed(old);
    let { startAt = null, rateAt = null, day = null, closeAt = null } = data, openEnd = !!startAt && !rateAt, endAt = isOld ? null : rateAt;
    if (!isOld && done) { if (rateAt !== old.rateAt) fail('Yorumlaması bitmiş filmin zamanı değiştirilemez.'); ({ startAt, day, openEnd, endAt } = old); }
    else if (!isOld) {
      if (startAt && endAt && !(endAt > startAt)) fail('Yorumlama bitişi başlangıçtan sonra olmalı.');
      if (startAt) rateAt = new Date(Math.max(midnight(startAt), endAt ? +new Date(endAt) : 0)).toISOString();
      else if (!rateAt && day) rateAt = new Date(midnight(`${day}T12:00`)).toISOString();
      if (rateAt && new Date(rateAt) <= new Date()) fail('Yorumlama günü geçmişte kaldı, ileri bir gün seç.');
    }
    const f = { title, director: data.director.trim(), year: data.year || null, minutes: data.minutes || null, note: data.note.trim(), genre: data.genre.trim(), overview: data.overview.trim(), imdbId: data.imdbId, imdbRating: data.imdbRating || null, poster: data.poster || '', startAt, rateAt, endAt, day, openEnd: !!openEnd, closeAt, addedAt: old ? old.addedAt : new Date().toISOString(), old: isOld || !!(old && old.old) };
    const before = structuredClone(db.films);
    const fid = old ? old.id : id();
    if (old) Object.assign(old, f); else db.films.push({ id: fid, ...f });
    try { save(); } catch (e) { db.films = before; throw e; }
    return fid;
  },
  async saveOldFilm(data) {
    mod();
    if (new Date(data.rateAt) > new Date()) fail('İzlenme tarihi ileri bir gün olamaz.');
    if (data.id && !film(data.id).old) fail('Bu filmin puanları uygulamada verildi, buradan değiştirilemez.');
    if (Object.values(data.ratings).some(s => s != null && !(s >= CONFIG.scoreMin && s <= CONFIG.scoreMax))) fail('Puanlar 1 ile 10 arasında olmalı.');
    const fid = await this.saveFilm(data, true);
    for (const [memberId, score] of Object.entries(data.ratings)) {
      const r = db.ratings.find(r => r.filmId === fid && r.memberId === memberId);
      if (score == null) db.ratings = db.ratings.filter(x => x !== r);
      else if (r) r.score = score; else db.ratings.push({ filmId: fid, memberId, score, comment: '' });
    }
    save();
  },
  async deleteFilm(fid) {
    mod();
    db.films = db.films.filter(f => f.id !== fid);
    db.ratings = db.ratings.filter(r => r.filmId !== fid);
    save();
  },

  async addStar(memberId, reason, count) {
    mod(); member(memberId);
    if (!(count >= 1 && count <= 5)) fail('Bir seferde 1 ile 5 arasında yıldız verilebilir.');
    db.stars.push({ id: id(), memberId, reason: reason.trim(), delta: count, at: new Date().toISOString() }); save();
  },
  async starSeen(at) { user().starSeen = at; save(); },
  async removeStar(memberId, reason) {
    mod(); member(memberId);
    if (db.stars.reduce((t, s) => t + (s.memberId === memberId ? s.delta || 1 : 0), 0) < 1) fail('Bu üyenin silinecek yıldızı yok.');
    db.stars.push({ id: id(), memberId, reason: reason.trim(), delta: -1, at: new Date().toISOString() }); save();
  },

  async setBorn(memberId, born) {
    mod(); const m = member(memberId);
    if (born && (born < '1900-01-01' || born > today())) fail('Doğum tarihi doğru görünmüyor, yılını kontrol et.');
    m.born = born || null; save();
  },
  async sendParty(memberId, on) {
    mod(); const m = member(memberId);
    if (party(m) === 'done') fail('Bu üyenin doğum günü bugün zaten kutlandı.');
    m.partyDay = on ? today() : null; save();
  },
  async birthday() {
    const u = user(), at = new Date().toISOString();
    if (!['sent', 'today'].includes(party(u))) return null;
    u.cakeDay = today(); db.stars.push({ id: id(), memberId: u.id, reason: 'Doğum günü', delta: 1, bday: true, at }); save();
    return at;
  },

  async addNews(text) {
    mod();
    if (!text.trim()) fail('Duyuru metnini yaz.');
    db.news.push({ id: id(), text: text.trim(), at: new Date().toISOString() }); save();
  },
  async setRules(text) { mod(); db.rules = text.trim(); save(); },
  async sendPush(ids, title, text) { mod(); if (!text.trim()) fail('Bildirim metnini yaz.'); return ids ? ids.length : db.members.filter(m => m.active).length; },
  async deleteNews(nid) { mod(); db.news = db.news.filter(n => n.id !== nid); save(); },

  async removeMember(mid) {
    const u = mod();
    if (mid === u.id) fail('Önce başkanlığı başka birine devret.');
    member(mid).active = false; save();
  },
  async restoreMember(mid) {
    mod(); const m = member(mid);
    if (db.members.some(x => x.active && x !== m && same(x.name, m.name))) fail('Bu isimde aktif bir üye var. Önce onun adı değişmeli.');
    m.active = true; save();
  },
  async makeMod(mid) {
    const u = mod(), m = member(mid);
    if (!m.active) fail('Bu üye grupta değil.');
    u.isMod = false; m.isMod = true; save();
  },
  async renewCode() { mod(); db.inviteCode = newCode(); save(); },

  async resetDemo() { db = seed(); save(); localStorage.removeItem(SESSION); },
};
