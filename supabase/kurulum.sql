-- Filmligünler veritabanı kurulumu.
-- Supabase > SQL Editor'a tamamını yapıştırıp Run de. Tekrar çalıştırmak verileri silmez.
-- Üyeler, başkan ve çizimler ayrı bir dosyadan yüklenir (bilgisayarda: ozel/uyeler.sql); isimler herkese açık depoya konmaz.
--
-- Tablolar "fg" şemasında durur ve dışarıya kapalıdır. Uygulama yalnızca aşağıdaki
-- public.fg_* fonksiyonlarını çağırabilir; bütün kurallar onların içinde uygulanır.

-- Not: Supabase, API'den gelen çağrılarda WHERE içermeyen UPDATE ve DELETE'i reddeder.

begin;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists fg;
revoke all on schema fg from public, anon, authenticated;

create table if not exists fg.settings (
  one boolean primary key default true check (one),
  invite_code text not null
);
create table if not exists fg.members (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_mod boolean not null default false,
  active boolean not null default true,
  joined_at timestamptz not null default now()
);
create table if not exists fg.sessions (
  token_hash text primary key,
  member_id uuid not null references fg.members on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists fg.films (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  director text not null default '' check (char_length(director) <= 120),
  year int check (year between 1888 and 2100),
  minutes int check (minutes between 1 and 1000),
  note text not null default '' check (char_length(note) <= 500),
  poster text not null default '' check (char_length(poster) <= 600000),
  poster_rev text not null default '',
  rate_at timestamptz not null
);
-- Sonradan eklenen alanlar (eski kurulumlar da güncellensin diye ayrı).
alter table fg.films add column if not exists genre text not null default '' check (char_length(genre) <= 120);
alter table fg.films add column if not exists overview text not null default '' check (char_length(overview) <= 2000);
alter table fg.films add column if not exists imdb_id text not null default '' check (imdb_id ~ '^(tt[0-9]{5,12})?$');
alter table fg.films add column if not exists imdb_rating numeric(3,1) check (imdb_rating between 1 and 10);
-- old: uygulamadan önce izlenmiş film; puanlarını başkan girer ve düzeltir.
alter table fg.films add column if not exists old boolean not null default false;
-- Yorumlama: start_at başlangıç (puan ve yorumlar o an herkese açılır), rate_at yorumlama gününün gece yarısı (film arşive geçer, sıradaki öne gelir). İkisi de boş olabilir; saat belli değilse yalnızca day yazılır.
alter table fg.films alter column rate_at drop not null;
alter table fg.films add column if not exists start_at timestamptz;
alter table fg.films add column if not exists day date;
alter table fg.films add column if not exists added_at timestamptz not null default now();
-- open_end: bitiş saati yazılmadı.
alter table fg.films add column if not exists open_end boolean not null default false;
-- end_at: ekranda görünen bitiş saati. Geçişi belirlemez; yalnızca gece yarısını aşıyorsa film o saate kadar bekler.
create or replace function fg.day_end(t timestamptz) returns timestamptz language sql stable set search_path = '' as
$$ select (date_trunc('day', t at time zone 'Europe/Istanbul') + interval '1 day') at time zone 'Europe/Istanbul' $$;
alter table fg.films add column if not exists end_at timestamptz;
update fg.films set end_at = rate_at where end_at is null and start_at is not null and not open_end;
update fg.films set rate_at = greatest(fg.day_end(start_at), end_at) where start_at is not null and rate_at > now();
update fg.films set rate_at = (day + 1)::timestamp at time zone 'Europe/Istanbul' where rate_at is null and day is not null;
-- close_at: puanlamanın sessizce kapanacağı an. Yalnızca başkanlara gönderilir.
alter table fg.films add column if not exists close_at timestamptz;
-- past_open: geçmişteki filmlere üyeler puan ve yorum ekleyebilir mi?
alter table fg.settings add column if not exists past_open boolean not null default true;
-- Giriş yalnızca isimle: eski PIN alanları kalkar. slug: hazır profilin değişmeyen anahtarı.
alter table fg.settings drop column if exists setup_code;
alter table fg.members drop column if exists pin_hash, drop column if exists fails, drop column if exists locked_until;
alter table fg.members add column if not exists slug text unique;
alter table fg.members add column if not exists art text not null default '' check (char_length(art) <= 100000);
alter table fg.members add column if not exists bg text not null default '' check (bg ~ '^(#[0-9a-f]{6})?$');
create table if not exists fg.ratings (
  film_id uuid not null references fg.films on delete cascade,
  member_id uuid not null references fg.members on delete cascade,
  score numeric(3,1) not null check (score between 1 and 10),
  comment text not null default '' check (char_length(comment) <= 5000),
  primary key (film_id, member_id)
);
-- Yorum sınırı eskiden 1000 karakterdi.
alter table fg.ratings drop constraint if exists ratings_comment_check;
alter table fg.ratings add constraint ratings_comment_check check (char_length(comment) <= 5000);
-- film_top: üyenin puan verdiği en yüksek film sayısı. Puanını geri alıp yeniden verince film sayısı kutlaması tekrarlanmaz.
alter table fg.members add column if not exists film_top int not null default 0;
update fg.members m set film_top = x.n from (select member_id, count(*) as n from fg.ratings group by member_id) x where x.member_id = m.id and x.n > m.film_top;
create or replace function fg.top_up() returns trigger language plpgsql volatile set search_path = '' as $$
begin
  update fg.members set film_top = greatest(film_top, (select count(*) from fg.ratings where member_id = new.member_id)) where id = new.member_id;
  return null;
end $$;
drop trigger if exists top_up on fg.ratings;
create trigger top_up after insert on fg.ratings for each row execute function fg.top_up();
-- rules: grup kuralları, her satır bir kural.
alter table fg.settings add column if not exists rules text not null default '' check (char_length(rules) <= 3000);
-- Haftanın filmi anketi, herkes görür. yes: izleyeceğim, seen: izledim (ikisi de puan ve yorumu açar), no: izlemeyeceğim. Puan verenin işareti kilitlenir.
create table if not exists fg.plans (
  film_id uuid not null references fg.films on delete cascade,
  member_id uuid not null references fg.members on delete cascade,
  choice text not null check (choice in ('yes', 'no', 'seen')),
  at timestamptz not null default now(),
  primary key (film_id, member_id)
);
alter table fg.plans enable row level security;
-- İlk sürümde yalnızca evet/hayır vardı.
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'fg' and table_name = 'plans' and column_name = 'going') then
    alter table fg.plans add column choice text check (choice in ('yes', 'no', 'seen'));
    update fg.plans set choice = case when going then 'yes' else 'no' end where choice is null;
    alter table fg.plans alter column choice set not null, drop column going;
    -- Seçim yapmadan puan vermiş olanlar "izleyeceğim" sayılır.
    insert into fg.plans (film_id, member_id, choice) select r.film_id, r.member_id, 'yes' from fg.ratings r join fg.films f on f.id = r.film_id
      where f.rate_at is null or f.rate_at > now() on conflict do nothing;
  end if;
end $$;
-- Koltuk numarası (0'dan başlar), yalnızca "izleyeceğim" diyenlerde dolu. Eski işaretler sırayla oturtulur.
alter table fg.plans add column if not exists seat int;
update fg.plans p set seat = x.n from (
  select q.film_id, q.member_id, row_number() over (partition by q.film_id order by m.active desc, q.at, q.member_id) - 1 as n
    from fg.plans q join fg.members m on m.id = q.member_id where q.choice = 'yes'
) x where p.film_id = x.film_id and p.member_id = x.member_id and p.choice = 'yes'
  and exists (select 1 from fg.plans z where z.film_id = p.film_id and z.choice = 'yes' and z.seat is null);
create table if not exists fg.stars (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references fg.members on delete cascade,
  reason text not null check (char_length(reason) <= 140),
  at timestamptz not null default now()
);
-- Yıldızın sebebi isteğe bağlı (önceki kurulumlarda zorunluydu).
alter table fg.stars drop constraint if exists stars_reason_check;
alter table fg.stars add constraint stars_reason_check check (char_length(reason) <= 140);
-- delta: verilen yıldız sayısı (1-5), -1 silinen yıldız.
alter table fg.stars add column if not exists delta smallint not null default 1;
alter table fg.stars drop constraint if exists stars_delta_check;
alter table fg.stars add constraint stars_delta_check check (delta = -1 or delta between 1 and 5);
-- Üyenin kutlamasını gördüğü son yıldızın zamanı. Eklendiği an var olan yıldızlar görülmüş sayılır.
alter table fg.members add column if not exists star_seen timestamptz not null default now();
-- Doğum günü. born: doğum tarihi (yalnızca başkanlar görür), party_day: başkanın elle kutlama gönderdiği gün, cake_day: son kutlandığı gün.
alter table fg.members add column if not exists born date;
alter table fg.members add column if not exists party_day date;
alter table fg.members add column if not exists cake_day date;
alter table fg.stars add column if not exists bday boolean not null default false;   -- doğum günü hediyesi olan yıldız
create table if not exists fg.news (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(text) between 1 and 1000),
  at timestamptz not null default now()
);
alter table fg.settings enable row level security;
alter table fg.members enable row level security;
alter table fg.sessions enable row level security;
alter table fg.films enable row level security;
alter table fg.ratings enable row level security;
alter table fg.stars enable row level security;
alter table fg.news enable row level security;

/* ---------- iç yardımcılar ---------- */

-- Büyük/küçük harf ve i/ı/İ/I farkını yok sayar.
create or replace function fg.fold(t text) returns text language sql immutable set search_path = '' as
$$ select lower(translate(trim(t), 'ıİIĞÜŞÖÇ', 'iiiğüşöç')) $$;

-- İsimler hep küçük harf durur (İ -> i, I -> ı), fazla boşluklar silinir.
create or replace function fg.clean_name(t text) returns text language sql immutable set search_path = '' as
$$ select lower(translate(trim(regexp_replace(normalize(coalesce(t, ''), NFC), '\s+', ' ', 'g')), 'IİĞÜŞÖÇ', 'ıiğüşöç')) $$;
-- Girişte ş yerine s yazanı da bulabilmek için.
create or replace function fg.plain(t text) returns text language sql immutable set search_path = '' as
$$ select translate(fg.fold(fg.clean_name(t)), 'ğüşöçâîû', 'gusocaiu') $$;
create or replace function fg.valid_name(t text) returns text language plpgsql immutable set search_path = '' as $$
begin
  t := fg.clean_name(t);
  if char_length(t) not between 1 and 25 then raise exception 'İsim 1 ile 25 karakter arasında olmalı.'; end if;
  return t;
end $$;
update fg.members set name = fg.clean_name(name) where name <> fg.clean_name(name);
alter table fg.members drop constraint if exists members_name_check;
alter table fg.members add constraint members_name_check check (char_length(name) between 1 and 25);

create unique index if not exists members_name on fg.members (fg.fold(name)) where active;
drop index if exists fg.members_one_mod; -- birden fazla başkan olabilir

create or replace function fg.code(n int) returns text language sql volatile set search_path = '' as
$$ select string_agg(substr('ABCDEFGHJKMNPRSTUVYZ23456789', 1 + get_byte(extensions.gen_random_bytes(1), 0) % 28, 1), '')
   from generate_series(1, n) $$;

create or replace function fg.hash(t text) returns text language sql immutable set search_path = '' as
$$ select encode(extensions.digest(coalesce(t, ''), 'sha256'), 'hex') $$;

create or replace function fg.me(p_token text) returns fg.members language plpgsql stable set search_path = '' as $$
declare m fg.members;
begin
  select x.* into m from fg.sessions s join fg.members x on x.id = s.member_id
   where s.token_hash = fg.hash(p_token) and x.active;
  if m.id is null then raise exception 'Önce giriş yapmalısın.'; end if;
  return m;
end $$;

create or replace function fg.moderator(p_token text) returns fg.members language plpgsql stable set search_path = '' as $$
declare m fg.members := fg.me(p_token);
begin
  if not m.is_mod then raise exception 'Bunu yalnızca başkan yapabilir.'; end if;
  return m;
end $$;

create or replace function fg.start_session(p_member uuid) returns text language plpgsql volatile set search_path = '' as $$
declare t text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  delete from fg.sessions where created_at < now() - interval '1 year';
  insert into fg.sessions (token_hash, member_id) values (fg.hash(t), p_member);
  return t;
end $$;

-- Sıra: zamanı belli filmler tarihine göre; belli olmayan, kendisinden sonra eklenen ilk tarihli filmin önünde, yoksa en sonda.
-- Bu fonksiyonlara satırın tamamı (fg.films) verilmez: satırla birlikte afişi de okunur, açılış ağırlaşıp süre aşımına (57014) düşer.
create or replace function fg.film_time(rate_at timestamptz, day date) returns timestamptz language sql stable set search_path = '' as
$$ select coalesce(rate_at, (day + 1)::timestamp at time zone 'Europe/Istanbul') $$;
create or replace function fg.film_order(p_rate_at timestamptz, p_day date, p_added_at timestamptz) returns timestamptz language sql stable set search_path = '' as
$$ select coalesce(fg.film_time(p_rate_at, p_day), (select min(fg.film_time(x.rate_at, x.day)) from fg.films x where (x.rate_at is null or x.rate_at > now()) and x.added_at > p_added_at), 'infinity') $$;
-- Haftanın filmi: yorumlaması süren film, yoksa sıradaki ilk film.
create or replace function fg.current_film() returns uuid language sql stable set search_path = '' as
$$ select f.id from fg.films f where f.rate_at is null or f.rate_at > now()
   order by coalesce(f.start_at <= now() and f.rate_at > now(), false) desc, fg.film_order(f.rate_at, f.day, f.added_at), fg.film_time(f.rate_at, f.day) nulls first, f.added_at, f.id limit 1 $$;

-- Üyeler bu filme şu an puan verebilir mi? Haftanın filmi: puanlama bitişine kadar.
-- Geçmişteki film: puanlama bitişi ilerideyse evet, değilse başkanın past_open ayarı belirler.
create or replace function fg.can_rate(p_id uuid, p_rate_at timestamptz, p_close_at timestamptz, cur uuid) returns boolean language sql stable set search_path = '' as
$$ select case when p_rate_at <= now() then coalesce(p_close_at > now(), false) or (select past_open from fg.settings)
               when p_id = cur then p_close_at is null or p_close_at > now() else false end $$;

/* ---------- uygulamanın çağırdığı fonksiyonlar ---------- */

-- eski sürüm (PIN'li giriş)
drop function if exists public.fg_login(text, text);
drop function if exists public.fg_join(text, text, text);
drop function if exists public.fg_reset_pin(text, uuid, text);
drop function if exists public.fg_change_pin(text, text, text);
drop function if exists fg.pin_error(uuid, text);
drop function if exists fg.new_pin(text);

-- Kod davet linkinin içinden gelir. badCode: uygulama kod kutusunu açsın.
create or replace function public.fg_login(p_code text, p_name text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v uuid; ids uuid[];
begin
  if fg.fold(coalesce(p_code, '')) <> (select fg.fold(invite_code) from fg.settings) then
    return jsonb_build_object('error', 'Davet kodu geçersiz. Gruptaki son davet linkine dokun.', 'badCode', true);
  end if;
  select id into v from fg.members where active and fg.fold(name) = fg.fold(fg.clean_name(p_name));
  if v is null then
    select array_agg(id) into ids from fg.members where active and fg.plain(name) = fg.plain(p_name);
    if cardinality(ids) = 1 then v := ids[1]; end if;
  end if;
  if v is null then return jsonb_build_object('error', 'Bu isimde bir üye yok. Adını ve soyadını yaz.'); end if;
  return jsonb_build_object('token', fg.start_session(v));
end $$;

create or replace function public.fg_logout(p_token text) returns void
language sql volatile security definer set search_path = '' as
$$ delete from fg.sessions where token_hash = fg.hash(p_token) $$;

-- Ekranların ihtiyaç duyduğu her şey. Oturum geçersizse null.
-- Doğum günleri Türkiye saatine göredir. 29 Şubat'ta doğanların günü, artık olmayan yıllarda 28 Şubat'tır.
create or replace function fg.today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Istanbul')::date $$;
create or replace function fg.is_bday(p_born date, p_day date) returns boolean language sql immutable set search_path = '' as
$$ select coalesce((p_born + make_interval(years => (extract(year from p_day) - extract(year from p_born))::int))::date = p_day, false) $$;
-- Başkanın gördüğü durum: done bugün kutlandı, sent elle gönderildi, today bugün doğum günü; son ikisi üyenin girmesini bekler.
create or replace function fg.party(m fg.members) returns text language sql stable set search_path = '' as
$$ select case when m.cake_day = fg.today() then 'done' when m.party_day = fg.today() then 'sent' when fg.is_bday(m.born, fg.today()) then 'today' end $$;

create or replace function public.fg_load(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u fg.members; cur uuid := fg.current_film();
begin
  begin u := fg.me(p_token); exception when raise_exception then return null; end;
  return jsonb_build_object(
    'now', now(), 'current', cur,
    'me', jsonb_build_object('id', u.id, 'name', u.name, 'isMod', u.is_mod, 'bg', u.bg, 'starSeen', u.star_seen, 'filmTop', u.film_top, 'bday', coalesce(fg.party(u) in ('sent', 'today'), false)),
    'rules', (select rules from fg.settings),
    'inviteCode', case when u.is_mod then (select invite_code from fg.settings) end,
    'pastOpen', case when u.is_mod then (select past_open from fg.settings) end,
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'isMod', is_mod, 'active', active, 'bg', bg, 'artRev', case when art = '' then '' else left(fg.hash(art), 12) end)
                  || case when u.is_mod then jsonb_build_object('born', born, 'party', fg.party(m)) else '{}' end order by joined_at, id), '[]') from fg.members m),
    'films', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'director', director, 'year', year, 'minutes', minutes, 'note', note, 'posterRev', poster_rev, 'genre', genre, 'overview', overview, 'imdbId', imdb_id, 'imdbRating', imdb_rating, 'startAt', start_at, 'rateAt', rate_at, 'endAt', end_at, 'day', day, 'old', old, 'openEnd', open_end, 'canRate', fg.can_rate(f.id, f.rate_at, f.close_at, cur), 'closeAt', case when u.is_mod then close_at end)
                order by coalesce(rate_at <= now(), false) desc, fg.film_order(f.rate_at, f.day, f.added_at), fg.film_time(f.rate_at, f.day) nulls first, added_at, id), '[]')
                from fg.films f),
    'ratings', (select coalesce(jsonb_agg(jsonb_build_object('filmId', r.film_id, 'memberId', r.member_id, 'score', r.score, 'comment', r.comment) order by r.film_id, r.member_id), '[]')
                  from fg.ratings r join fg.films f on f.id = r.film_id where coalesce(f.start_at, f.rate_at) <= now() or r.member_id = u.id),
    'rated', (select coalesce(jsonb_object_agg(x.film_id, x.ids), '{}') from
                (select r.film_id, jsonb_agg(r.member_id order by r.member_id) ids from fg.ratings r group by r.film_id) x),
    'plans', (select coalesce(jsonb_agg(jsonb_build_object('filmId', p.film_id, 'memberId', p.member_id, 'choice', p.choice, 'seat', p.seat, 'going', case p.choice when 'yes' then true when 'no' then false end) order by p.film_id, p.at, p.member_id), '[]')
                from fg.plans p join fg.films f on f.id = p.film_id where f.rate_at is null or f.rate_at > now()),
    'stars', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'memberId', member_id, 'reason', reason, 'delta', delta, 'bday', bday, 'at', at) order by at, id), '[]') from fg.stars),
    'news', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'text', text, 'at', at) order by at, id), '[]') from fg.news));
end $$;

-- Afişler büyük olduğu için ayrı gelir; uygulama bir kez indirip saklar.
create or replace function public.fg_poster(p_token text, p_film uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform fg.me(p_token);
  return (select poster from fg.films where id = p_film);
end $$;

-- Üye çizimi (SVG); afişler gibi bir kez indirilip saklanır.
create or replace function public.fg_art(p_token text, p_member uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  perform fg.me(p_token);
  return (select art from fg.members where id = p_member);
end $$;

create or replace function public.fg_set_bg(p_token text, p_bg text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.me(p_token);
begin
  if p_bg is null or p_bg !~ '^#[0-9a-f]{6}$' then raise exception 'Bir renk seç.'; end if;
  update fg.members set bg = p_bg where id = u.id;
end $$;

-- İsim aynı zamanda giriş bilgisidir; puanlar ve yıldızlar kimliğe (id) bağlı olduğu için etkilenmez.
create or replace function public.fg_rename(p_token text, p_name text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.me(p_token);
begin
  update fg.members set name = fg.valid_name(p_name) where id = u.id;
exception when unique_violation then raise exception 'Bu isim kullanılıyor, başka bir isim yaz.';
end $$;

create or replace function public.fg_add_member(p_token text, p_name text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.moderator(p_token);
  insert into fg.members (name) values (fg.valid_name(p_name));
exception when unique_violation then raise exception 'Bu isimde bir üye zaten var.';
end $$;

create or replace function public.fg_save_rating(p_token text, p_film uuid, p_score numeric, p_comment text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.me(p_token); f fg.films;
begin
  select * into f from fg.films where id = p_film and (rate_at <= now() or id = fg.current_film());
  if f.id is null then raise exception 'Film bulunamadı.'; end if;
  if not fg.can_rate(f.id, f.rate_at, f.close_at, fg.current_film()) then raise exception 'Bu filmin puanlaması kapandı.'; end if;
  if (f.rate_at is null or f.rate_at > now()) and not exists (select 1 from fg.plans where film_id = f.id and member_id = u.id and choice in ('yes', 'seen')) then
    raise exception 'Puan vermek için önce "İzleyeceğim" ya da "İzledim" seçeneğine dokun.';
  end if;
  if p_score is null or p_score not between 1 and 10 or p_score <> round(p_score, 1) then raise exception 'Önce puanını seç.'; end if;
  if coalesce(f.start_at, f.rate_at) <= now() then   -- puanlar açıldı: verilmiş puan değişmez, vermeyen bir kez ekler
    insert into fg.ratings values (f.id, u.id, p_score, left(trim(coalesce(p_comment, '')), 5000)) on conflict do nothing;
    if not found then raise exception 'Puanlar açıldı, puanın artık değiştirilemez.'; end if;
  else
    insert into fg.ratings values (f.id, u.id, p_score, left(trim(coalesce(p_comment, '')), 5000))
      on conflict (film_id, member_id) do update set score = excluded.score, comment = excluded.comment;
  end if;
end $$;
-- Puanı geri alma: yalnızca puanlar açılana kadar. Açıldıktan sonra verilmiş puan sabittir.
create or replace function public.fg_delete_rating(p_token text, p_film uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.me(p_token); f fg.films;
begin
  select * into f from fg.films where id = p_film;
  if f.id is null then raise exception 'Film bulunamadı.'; end if;
  if coalesce(f.start_at, f.rate_at) <= now() then raise exception 'Puanlar açıldı, puanın artık geri alınamaz.'; end if;
  if not fg.can_rate(f.id, f.rate_at, f.close_at, fg.current_film()) then raise exception 'Bu filmin puanlaması kapandı.'; end if;
  delete from fg.ratings where film_id = f.id and member_id = u.id;
end $$;

-- p_choice null: işaret kaldırılır. p_seat null: oturduğu yerde kalır, yeni geldiyse ilk boş koltuğa oturur. Oturduğu koltuğu döndürür.
create or replace function public.fg_set_plan(p_token text, p_film uuid, p_choice text, p_seat int) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.me(p_token); s int := p_seat; taken int[]; total int;
begin
  -- Film satırı kilitlenir: aynı koltuğa aynı anda dokunan iki kişiden ilki oturur.
  perform 1 from fg.films where id = p_film and (rate_at is null or rate_at > now()) for update;
  if not found then raise exception 'Bu filmin haftası bitti.'; end if;
  if exists (select 1 from fg.ratings where film_id = p_film and member_id = u.id) then raise exception 'Bu filme puan verdin, işaretin değişmez.'; end if;
  if p_choice is null then delete from fg.plans where film_id = p_film and member_id = u.id; return null; end if;
  if p_choice not in ('yes', 'no', 'seen') then raise exception 'Bir seçim yap.'; end if;
  if p_choice = 'yes' then
    select coalesce(array_agg(p.seat) filter (where p.seat is not null), '{}') into taken
      from fg.plans p join fg.members m on m.id = p.member_id where p.film_id = p_film and p.choice = 'yes' and m.active and p.member_id <> u.id;
    select count(*) into total from fg.members where active;
    if s is null then
      select p.seat into s from fg.plans p where p.film_id = p_film and p.member_id = u.id and p.choice = 'yes' and p.seat <> all(taken);
      if s is null then select min(n) into s from generate_series(0, total) n where n <> all(taken); end if;
    elsif s < 0 or s >= greatest(total, (select coalesce(max(t), 0) + 1 from unnest(taken) t)) then raise exception 'Böyle bir koltuk yok.';
    elsif s = any(taken) then raise exception 'Bu koltuk az önce doldu, başka bir yer seç.';
    end if;
  else s := null; end if;
  insert into fg.plans (film_id, member_id, choice, seat) values (p_film, u.id, p_choice, s)
    on conflict (film_id, member_id) do update set choice = excluded.choice, seat = excluded.seat, at = now();
  return s;
end $$;
-- Telefonunda eski sürüm açık kalanlar için.
create or replace function public.fg_set_plan(p_token text, p_film uuid, p_choice text) returns void
language plpgsql volatile security definer set search_path = '' as $$ begin perform public.fg_set_plan(p_token, p_film, p_choice, null::int); end $$;
create or replace function public.fg_set_plan(p_token text, p_film uuid, p_going boolean) returns void
language sql volatile security definer set search_path = '' as
$$ select public.fg_set_plan(p_token, p_film, p_choice => case when p_going then 'yes' else 'no' end) $$;

-- Başkan bir üyenin geçmiş filmlerdeki puanını ve yorumunu düzeltir ya da onun adına ekler. Süren filme dokunamaz.
create or replace function public.fg_set_rating(p_token text, p_member uuid, p_film uuid, p_score numeric, p_comment text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.moderator(p_token);
  if not exists (select 1 from fg.members where id = p_member) then raise exception 'Üye bulunamadı.'; end if;
  if not exists (select 1 from fg.films where id = p_film and rate_at <= now()) then raise exception 'Yalnızca geçmişteki filmlerin puanı düzenlenebilir.'; end if;
  if p_score is null or p_score not between 1 and 10 or p_score <> round(p_score, 1) then raise exception 'Puan 1 ile 10 arasında olmalı.'; end if;
  insert into fg.ratings values (p_film, p_member, p_score, left(trim(coalesce(p_comment, '')), 5000))
    on conflict (film_id, member_id) do update set score = excluded.score, comment = excluded.comment;
end $$;

create or replace function public.fg_set_past_open(p_token text, p_open boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin perform fg.moderator(p_token); update fg.settings set past_open = coalesce(p_open, past_open) where one; end $$;

-- eski sürümler
drop function if exists public.fg_save_film(text, uuid, text, text, int, int, text, text, timestamptz);
drop function if exists public.fg_save_film(text, uuid, text, text, int, int, text, text, timestamptz, text, text, text, numeric);
drop function if exists public.fg_save_film(text, uuid, text, text, int, int, text, text, timestamptz, text, text, text, numeric, timestamptz, date);
-- p_poster: null = afişe dokunma, '' = afişi kaldır. p_rate_at yorumlamanın bitiş saatidir (end_at); p_start_at dolu, o boşsa bitiş belirsizdir (open_end).
-- Arşive geçiş (rate_at) buradan hesaplanır: yorumlama gününün gece yarısı. Yorumlaması bitmiş filmde p_rate_at, filmin rate_at değeridir.
create or replace function public.fg_save_film(p_token text, p_id uuid, p_title text, p_director text, p_year int, p_minutes int, p_note text, p_poster text, p_rate_at timestamptz,
  p_genre text, p_overview text, p_imdb_id text, p_imdb_rating numeric, p_start_at timestamptz default null, p_day date default null, p_close_at timestamptz default null) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.moderator(p_token); old fg.films; rev text; no_end boolean := p_start_at is not null and p_rate_at is null; till timestamptz := p_rate_at;
begin
  p_title := trim(coalesce(p_title, ''));
  if p_title = '' then raise exception 'Film adını yaz.'; end if;
  if p_poster <> '' and p_poster !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then raise exception 'Bu görsel açılamadı, başka bir dosya dene.'; end if;
  if char_length(p_poster) > 600000 then raise exception 'Afiş dosyası çok büyük.'; end if;
  if p_id is not null then
    select * into old from fg.films where id = p_id for update;
    if old.id is null then raise exception 'Film bulunamadı.'; end if;
  end if;
  if old.rate_at <= now() then
    if p_rate_at is distinct from old.rate_at then raise exception 'Yorumlaması bitmiş filmin zamanı değiştirilemez.'; end if;
    p_start_at := old.start_at; p_day := old.day; no_end := old.open_end; till := old.end_at;
  else
    if p_start_at >= till then raise exception 'Yorumlama bitişi başlangıçtan sonra olmalı.'; end if;
    if p_start_at is not null then p_rate_at := greatest(fg.day_end(p_start_at), till); p_day := null;
    elsif p_rate_at is not null then p_day := null;
    elsif p_day is not null then p_rate_at := (p_day + 1)::timestamp at time zone 'Europe/Istanbul'; end if;
    if p_rate_at <= now() then raise exception 'Yorumlama günü geçmişte kaldı, ileri bir gün seç.'; end if;
  end if;
  rev := case when p_poster is null then coalesce(old.poster_rev, '') when p_poster = '' then '' else left(fg.hash(p_poster), 12) end;
  if old.id is null then
    insert into fg.films (title, director, year, minutes, note, poster, poster_rev, rate_at, start_at, end_at, day, open_end, close_at, genre, overview, imdb_id, imdb_rating)
      values (p_title, trim(coalesce(p_director, '')), p_year, p_minutes, trim(coalesce(p_note, '')), coalesce(p_poster, ''), rev, p_rate_at, p_start_at, till, p_day, no_end, p_close_at,
        left(trim(coalesce(p_genre, '')), 120), left(trim(coalesce(p_overview, '')), 2000), coalesce(p_imdb_id, ''), p_imdb_rating);
  else
    update fg.films set title = p_title, director = trim(coalesce(p_director, '')), year = p_year, minutes = p_minutes,
      note = trim(coalesce(p_note, '')), poster = coalesce(p_poster, poster), poster_rev = rev, rate_at = p_rate_at, start_at = p_start_at, end_at = till, day = p_day, open_end = no_end, close_at = p_close_at,
      genre = left(trim(coalesce(p_genre, '')), 120), overview = left(trim(coalesce(p_overview, '')), 2000), imdb_id = coalesce(p_imdb_id, ''), imdb_rating = p_imdb_rating where id = old.id;
  end if;
end $$;

-- Eski film: tarihi geçmiştedir, üyelerin puanlarını başkan girer. Yalnızca "old" filmlerde çalışır;
-- uygulamada oylanan filmlerin puanlarına başkan dokunamaz.
-- p_ratings: {"üye id": puan ya da null}; null o puanı siler, listede olmayan üyeye dokunulmaz, yorumlar korunur.
create or replace function public.fg_save_old_film(p_token text, p_id uuid, p_title text, p_director text, p_year int, p_minutes int, p_note text, p_poster text, p_rate_at timestamptz,
  p_genre text, p_overview text, p_imdb_id text, p_imdb_rating numeric, p_ratings jsonb) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.moderator(p_token); r record; s numeric;
begin
  if p_rate_at is null then raise exception 'İzlenme tarihini seç.'; end if;
  if p_rate_at > now() then raise exception 'İzlenme tarihi ileri bir gün olamaz.'; end if;
  if trim(coalesce(p_title, '')) = '' then raise exception 'Film adını yaz.'; end if;
  if p_id is null then
    insert into fg.films (title, rate_at, old) values (trim(p_title), p_rate_at, true) returning id into p_id;
  else
    update fg.films set rate_at = p_rate_at where id = p_id and old;
    if not found then raise exception 'Bu filmin puanları uygulamada verildi, buradan değiştirilemez.'; end if;
  end if;
  perform public.fg_save_film(p_token, p_id, p_title, p_director, p_year, p_minutes, p_note, p_poster, p_rate_at, p_genre, p_overview, p_imdb_id, p_imdb_rating);
  for r in select key, value from jsonb_each_text(coalesce(p_ratings, '{}')) loop
    if r.value is null then
      delete from fg.ratings where film_id = p_id and member_id = r.key::uuid;
    else
      s := r.value::numeric;
      if s not between 1 and 10 or s <> round(s, 1) then raise exception 'Puanlar 1 ile 10 arasında olmalı.'; end if;
      insert into fg.ratings (film_id, member_id, score) values (p_id, r.key::uuid, s)
        on conflict (film_id, member_id) do update set score = excluded.score;
    end if;
  end loop;
end $$;

create or replace function public.fg_delete_film(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin perform fg.moderator(p_token); delete from fg.films where id = p_id; end $$;

drop function if exists public.fg_add_star(text, uuid, text);
create or replace function public.fg_add_star(p_token text, p_member uuid, p_reason text, p_count int default 1) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.moderator(p_token);
  if p_count is null or p_count not between 1 and 5 then raise exception 'Bir seferde 1 ile 5 arasında yıldız verilebilir.'; end if;
  if not exists (select 1 from fg.members where id = p_member and active) then raise exception 'Üye bulunamadı.'; end if;
  insert into fg.stars (member_id, reason, delta) values (p_member, left(trim(coalesce(p_reason, '')), 140), p_count);
end $$;
-- Yıldız kutlaması görüldü; aynı yıldız başka telefonda yeniden oynamaz.
create or replace function public.fg_star_seen(p_token text, p_at timestamptz) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.me(p_token);
begin update fg.members set star_seen = greatest(star_seen, least(p_at, now())) where id = u.id; end $$;

-- Doğum tarihi; boş bırakılırsa silinir.
create or replace function public.fg_set_born(p_token text, p_member uuid, p_born date) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.moderator(p_token);
  if p_born not between '1900-01-01' and fg.today() then raise exception 'Doğum tarihi doğru görünmüyor, yılını kontrol et.'; end if;
  update fg.members set born = p_born where id = p_member and active;
  if not found then raise exception 'Üye bulunamadı.'; end if;
end $$;
-- Başkan doğum günü kutlamasını bugün için gönderir ya da üye görmeden geri alır.
create or replace function public.fg_send_party(p_token text, p_member uuid, p_on boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare m fg.members;
begin
  perform fg.moderator(p_token);
  select x.* into m from fg.members x where x.id = p_member and x.active for update;
  if m.id is null then raise exception 'Üye bulunamadı.'; end if;
  if m.cake_day = fg.today() then raise exception 'Bu üyenin doğum günü bugün zaten kutlandı.'; end if;
  update fg.members set party_day = case when p_on then fg.today() end where id = p_member;
end $$;
-- Günü gelen üye uygulamaya girince çağrılır: yıldızını bir kez verir, yıldızın zamanını döndürür. Kutlanacak bir şey yoksa boş döner.
-- told: kutlamayı zaten ekranda görüyor, ayrıca yıldız bildirimi gitmesin.
create or replace function public.fg_birthday(p_token text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.me(p_token); t timestamptz;
begin
  select x.* into u from fg.members x where x.id = u.id for update;
  if fg.party(u) is null or fg.party(u) = 'done' then return null; end if;
  update fg.members set cake_day = fg.today() where id = u.id;
  insert into fg.stars (member_id, reason, bday, told) values (u.id, 'Doğum günü', true, true) returning at into t;
  return to_jsonb(t);
end $$;

-- Yıldız silme: kayıt silinmez, sebebiyle birlikte -1 yazılır; toplam sıfırın altına inmez.
drop function if exists public.fg_delete_star(text, uuid);
create or replace function public.fg_remove_star(p_token text, p_member uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.moderator(p_token);
  perform 1 from fg.members where id = p_member and active for update;
  if not found then raise exception 'Üye bulunamadı.'; end if;
  if (select coalesce(sum(delta), 0) from fg.stars where member_id = p_member) < 1 then raise exception 'Bu üyenin silinecek yıldızı yok.'; end if;
  insert into fg.stars (member_id, reason, delta) values (p_member, left(trim(coalesce(p_reason, '')), 140), -1);
end $$;

-- p_push: duyuru bildirim olarak da gitsin mi?
create or replace function public.fg_add_news(p_token text, p_text text, p_push boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.moderator(p_token);
  if trim(coalesce(p_text, '')) = '' then raise exception 'Duyuru metnini yaz.'; end if;
  insert into fg.news (text, told) values (left(trim(p_text), 1000), not coalesce(p_push, false));
end $$;
-- Telefonunda eski sürüm açık kalanlar için: orada seçenek yoktu, bildirim hep giderdi.
create or replace function public.fg_add_news(p_token text, p_text text) returns void
language plpgsql volatile security definer set search_path = '' as $$ begin perform public.fg_add_news(p_token, p_text, true); end $$;

create or replace function public.fg_delete_news(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin perform fg.moderator(p_token); delete from fg.news where id = p_id; end $$;
create or replace function public.fg_set_rules(p_token text, p_text text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.moderator(p_token);
  if char_length(trim(coalesce(p_text, ''))) > 3000 then raise exception 'Kurallar çok uzun, biraz kısalt.'; end if;
  update fg.settings set rules = trim(coalesce(p_text, '')) where one;
end $$;

-- Üyeyi pasif yapar: grupta görünmez, giriş yapamaz; kayıtları silinmez.
create or replace function public.fg_remove_member(p_token text, p_member uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.moderator(p_token);
begin
  if p_member = u.id then raise exception 'Önce başkanlığı başka birine devret.'; end if;
  update fg.members set active = false where id = p_member;
  delete from fg.sessions where member_id = p_member;
end $$;

-- Pasif üyeyi geri getirir. Pasifken puanları, yorumları ve yıldızları kayıtlı kalır.
create or replace function public.fg_restore_member(p_token text, p_member uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.moderator(p_token);
  update fg.members set active = true where id = p_member;
  if not found then raise exception 'Üye bulunamadı.'; end if;
exception when unique_violation then raise exception 'Bu isimde aktif bir üye var. Önce onun adı değişmeli.';
end $$;

create or replace function public.fg_make_mod(p_token text, p_member uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.moderator(p_token);
begin
  update fg.members set is_mod = false where id = u.id;
  update fg.members set is_mod = true where id = p_member and active;
  if not found then raise exception 'Üye bulunamadı.'; end if;
end $$;

create or replace function public.fg_renew_code(p_token text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin perform fg.moderator(p_token); update fg.settings set invite_code = fg.code(6) where one; end $$;

/* ---------- bildirimler ---------- */
-- Dakikada bir fg.push_tick() çalışır: yeni olanları sıraya koyar, bekleyen varsa "bildirim" adlı Edge Function'ı çağırır.
-- Eklenirken var olan film, duyuru ve yıldızlar "bildirildi" sayılır; kimseye eski şeyler gitmez.
alter table fg.films add column if not exists told_at timestamptz default now();      -- haftanın filmi olarak duyuruldu
alter table fg.films alter column told_at drop default;
alter table fg.films add column if not exists last_day_at date;                       -- "son gün" bildiriminin gittiği pazar
alter table fg.news add column if not exists told boolean not null default true;
alter table fg.news alter column told set default false;
alter table fg.stars add column if not exists told boolean not null default true;
alter table fg.stars alter column told set default false;
alter table fg.settings add column if not exists push_key text not null default encode(extensions.gen_random_bytes(32), 'hex');
alter table fg.settings add column if not exists vapid_pub text;
alter table fg.settings add column if not exists vapid_priv text;
-- Abonelik oturuma bağlıdır: çıkış yapan ya da pasif yapılan üyeye bildirim gitmez.
create table if not exists fg.push_subs (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,40}$'),
  session_hash text not null references fg.sessions on delete cascade,
  at timestamptz not null default now()
);
create table if not exists fg.push_queue (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null references fg.push_subs on delete cascade,
  title text not null, body text not null, url text not null, ttl int not null,
  at timestamptz not null default now(),
  tries int not null default 0,
  taken_at timestamptz
);
alter table fg.push_subs enable row level security;
alter table fg.push_queue enable row level security;

-- p_members: null = herkes
create or replace function fg.push_say(p_members uuid[], p_title text, p_body text, p_url text, p_ttl int) returns void language sql volatile set search_path = '' as
$$ insert into fg.push_queue (endpoint, title, body, url, ttl)
   select p.endpoint, p_title, p_body, p_url, p_ttl from fg.push_subs p join fg.sessions s on s.token_hash = p.session_hash join fg.members m on m.id = s.member_id
   where m.active and (p_members is null or m.id = any(p_members)) $$;

-- Haftanın filmi pazartesi 10.00'da herkese duyurulur; pazar 10.00'da "izleyeceğim" diyenlere son gün bildirimi gider (Türkiye saati).
-- p_now yalnızca denemek için.
drop function if exists fg.push_tick();
create or replace function fg.push_tick(p_now timestamptz default now()) returns void language plpgsql volatile set search_path = '' as $$
declare
  f fg.films; r record;
  t timestamp := p_now at time zone 'Europe/Istanbul';
  dow int := extract(isodow from t);
  monday timestamptz := (date_trunc('week', t - interval '10 hours') + interval '10 hours') at time zone 'Europe/Istanbul';   -- son pazartesi 10.00
begin
  -- Yorumlaması başlamamış ilk film. Pazar akşamı yorumlanan film pazartesi sabahı hâlâ haftanın filmi görünebilir, o yüzden current_film değil.
  select x.* into f from fg.films x where (x.rate_at is null or x.rate_at > p_now) and (x.start_at is null or x.start_at > p_now)
   order by fg.film_order(x.rate_at, x.day, x.added_at), fg.film_time(x.rate_at, x.day) nulls first, x.added_at, x.id limit 1;
  -- Haftada bir film duyurulur. Pazartesi 10.00'dan sonra eklenen hemen duyurulur; gelecek haftanın filmi (pazar eklenen ya da yorumlaması
  -- gelecek pazartesiden sonra olan) kendi pazartesisini bekler.
  if f.id is not null and f.told_at is null and not exists (select 1 from fg.films where told_at >= monday)
     and (case dow when 1 then t::time >= '10:00' else coalesce(f.start_at < monday + interval '7 days', dow < 7) end) then
    update fg.films set told_at = p_now where id = f.id;
    perform fg.push_say(null, 'Haftanın filmi: ' || f.title, 'İzleyecek misin? Uygulamada işaretle.', '#film/' || f.id, 86400);
  end if;
  if dow = 7 and t::time >= '10:00' and t::time < '13:00' and f.told_at is not null and f.last_day_at is distinct from t::date
     and coalesce(f.start_at < p_now + interval '7 days', true) and coalesce(f.close_at > p_now, true) then
    update fg.films set last_day_at = t::date where id = f.id;
    perform fg.push_say(array(select p.member_id from fg.plans p where p.film_id = f.id and p.choice = 'yes' and not exists (select 1 from fg.ratings x where x.film_id = f.id and x.member_id = p.member_id)),
      'Filmi izlemek için son gün', f.title || ' seni bekliyor. İzleyince puanını ve yorumunu ekle.', '#film/' || f.id, 36000);
  end if;
  for r in update fg.news set told = true where not told returning text, at loop
    if r.at > now() - interval '3 hours' then
      perform fg.push_say(null, 'Duyuru', case when char_length(r.text) > 180 then left(r.text, 179) || '…' else r.text end, '#grup', 86400);
    end if;
  end loop;
  for r in update fg.stars set told = true where not told returning member_id, reason, delta, at loop
    if r.at > now() - interval '3 hours' then
      perform fg.push_say(array[r.member_id], case when r.delta > 1 then r.delta || ' yıldız kazandın' when r.delta = 1 then 'Bir yıldız kazandın' else 'Bir yıldız kaybettin' end,
        coalesce(nullif(r.reason, ''), case when r.delta > 0 then 'Tebrikler!' else 'Yıldızlarını uygulamadan görebilirsin.' end), '#yildiz', 86400);
    end if;
  end loop;

  delete from fg.push_queue where tries >= 5 and taken_at < now() - interval '2 minutes' or at < now() - interval '1 day';
  if exists (select 1 from fg.push_queue where taken_at is null or taken_at < now() - interval '2 minutes') or (select vapid_pub is null from fg.settings) then
    -- Adres ve anahtar js/config.js ile aynıdır, gizli değildir; gizli olan push_key'dir.
    perform net.http_post(url := 'https://vcldwqyupokgnmnjrxoi.supabase.co/functions/v1/bildirim', body := jsonb_build_object('key', (select push_key from fg.settings)),
      headers := '{"content-type": "application/json", "apikey": "sb_publishable_N4dD_S5GZLlV7K7knk8A3Q_tFY7WyF2"}'::jsonb, timeout_milliseconds := 20000);
  end if;
end $$;

-- Yalnızca Edge Function kullanır; gizli anahtar olmadan bir şey vermez.
create or replace function fg.push_door(p_key text) returns void language plpgsql stable set search_path = '' as $$
begin
  if p_key is null or p_key <> (select push_key from fg.settings) then raise exception 'Yetkisiz.'; end if;
end $$;
create or replace function public.fg_push_take(p_key text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare items jsonb;
begin
  perform fg.push_door(p_key);
  with t as (
    update fg.push_queue set taken_at = now(), tries = tries + 1
     where id in (select id from fg.push_queue where taken_at is null or taken_at < now() - interval '2 minutes' order by at limit 100 for update skip locked)
     returning *)
  select jsonb_agg(jsonb_build_object('id', t.id, 'endpoint', t.endpoint, 'p256dh', p.p256dh, 'auth', p.auth, 'title', t.title, 'body', t.body, 'url', t.url, 'ttl', t.ttl))
    into items from t join fg.push_subs p using (endpoint);
  return jsonb_build_object('items', coalesce(items, '[]'),
    'vapid', (select case when vapid_pub is not null then jsonb_build_object('pub', vapid_pub, 'priv', vapid_priv) end from fg.settings));
end $$;
create or replace function public.fg_push_keys(p_key text, p_pub text, p_priv text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.push_door(p_key);
  update fg.settings set vapid_pub = p_pub, vapid_priv = p_priv where one and vapid_pub is null;   -- bir kez yazılır
  return (select jsonb_build_object('pub', vapid_pub, 'priv', vapid_priv) from fg.settings);
end $$;
create or replace function public.fg_push_done(p_key text, p_ids uuid[], p_gone text[]) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.push_door(p_key);
  delete from fg.push_queue where id = any(p_ids);
  delete from fg.push_subs where endpoint = any(p_gone);
end $$;

-- Telefonların abone olurken kullandığı açık anahtar. Null: gönderim henüz kurulmadı.
create or replace function public.fg_push_key() returns text
language sql stable security definer set search_path = '' as $$ select vapid_pub from fg.settings $$;
create or replace function public.fg_push_on(p_token text, p_endpoint text, p_p256dh text, p_auth text, p_test boolean) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.me(p_token);
begin
  -- Yalnızca bilinen bildirim sunucuları: Google, Apple, Mozilla, Microsoft.
  if coalesce(p_endpoint, '') !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)+(push\.apple\.com|push\.services\.mozilla\.com|notify\.windows\.com))/' then
    raise exception 'Bu tarayıcıda bildirim desteklenmiyor.';
  end if;
  delete from fg.push_subs where session_hash = fg.hash(p_token) and endpoint <> p_endpoint;
  insert into fg.push_subs (endpoint, p256dh, auth, session_hash) values (p_endpoint, p_p256dh, p_auth, fg.hash(p_token))
    on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, session_hash = excluded.session_hash, at = now();
  if p_test then
    insert into fg.push_queue (endpoint, title, body, url, ttl) values (p_endpoint, 'Bildirimler açık', 'Haftanın filmi, duyurular ve yıldızların buraya gelecek.', '#film', 3600);
  end if;
end $$;
create or replace function public.fg_push_off(p_token text) returns void
language sql volatile security definer set search_path = '' as
$$ delete from fg.push_subs where session_hash = fg.hash(p_token) $$;

-- Başkanın elle yazdığı bildirim; uygulamada bir yere yazılmaz. p_members: null = herkes. Bildirimi açık kaç kişiye gideceğini döner.
create or replace function public.fg_send_push(p_token text, p_members uuid[], p_title text, p_text text) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  perform fg.moderator(p_token);
  p_text := trim(coalesce(p_text, '')); p_title := trim(coalesce(p_title, ''));
  if p_text = '' then raise exception 'Bildirim metnini yaz.'; end if;
  if char_length(p_title) > 40 then raise exception 'Başlık en fazla 40 karakter olabilir.'; end if;
  if char_length(p_text) > 240 then raise exception 'Mesaj en fazla 240 karakter olabilir.'; end if;
  if cardinality(p_members) = 0 then raise exception 'En az bir üye seç.'; end if;
  select count(distinct m.id) into n from fg.push_subs p join fg.sessions s on s.token_hash = p.session_hash join fg.members m on m.id = s.member_id
   where m.active and (p_members is null or m.id = any(p_members));
  if n > 0 then perform fg.push_say(p_members, coalesce(nullif(p_title, ''), 'Filmligünler'), p_text, '#film', 86400); end if;
  return n;
end $$;
-- Telefonunda eski sürüm açık kalanlar için.
create or replace function public.fg_send_push(p_token text, p_member uuid, p_text text) returns int
language plpgsql volatile security definer set search_path = '' as $$
begin return public.fg_send_push(p_token, case when p_member is not null then array[p_member] end, '', p_text); end $$;

-- Satırın tamamını alan eski biçimler.
drop function if exists fg.film_order(fg.films);
drop function if exists fg.film_time(fg.films);
drop function if exists fg.can_rate(fg.films, uuid);

-- Dakikada bir çalışan görev (aynı adla yeniden yazılınca kopyası oluşmaz).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
    perform cron.schedule('filmligunler-bildirim', '* * * * *', 'select fg.push_tick()');
    perform cron.schedule('filmligunler-temizlik', '15 4 * * *', 'delete from cron.job_run_details where end_time < now() - interval ''2 days''');
  end if;
end $$;

/* ---------- izinler ve ilk ayar ---------- */
revoke all on all tables in schema fg from public, anon, authenticated;
revoke all on all functions in schema fg from public, anon, authenticated;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'fg\_%' loop
    execute format('revoke all on function %s from public, authenticated', f);
    execute format('grant execute on function %s to anon', f);
  end loop;
end $$;

insert into fg.settings (invite_code) values (fg.code(6)) on conflict do nothing;
notify pgrst, 'reload schema';
commit;

select 'Tamam. Sırada ozel/uyeler.sql var.' as "KURULUM" from fg.settings;
