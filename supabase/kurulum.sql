-- Filmligünler veritabanı kurulumu.
-- Supabase > SQL Editor'a tamamını yapıştırıp Run de. Tekrar çalıştırmak verileri silmez.
-- En sonda çıkan KURULUM KODU ile uygulamaya ilk giren kişi moderatör olur.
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
  invite_code text not null,
  setup_code text
);
create table if not exists fg.members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 30),
  pin_hash text not null,
  is_mod boolean not null default false,
  active boolean not null default true,
  fails int not null default 0,
  locked_until timestamptz,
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
create table if not exists fg.ratings (
  film_id uuid not null references fg.films on delete cascade,
  member_id uuid not null references fg.members on delete cascade,
  score numeric(3,1) not null check (score between 1 and 10),
  comment text not null default '' check (char_length(comment) <= 1000),
  primary key (film_id, member_id)
);
create table if not exists fg.stars (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references fg.members on delete cascade,
  reason text not null check (char_length(reason) between 1 and 140),
  at timestamptz not null default now()
);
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

create unique index if not exists members_name on fg.members (fg.fold(name)) where active;
create unique index if not exists members_one_mod on fg.members (is_mod) where is_mod;

create or replace function fg.code(n int) returns text language sql volatile set search_path = '' as
$$ select string_agg(substr('ABCDEFGHJKMNPRSTUVYZ23456789', 1 + get_byte(extensions.gen_random_bytes(1), 0) % 28, 1), '')
   from generate_series(1, n) $$;

create or replace function fg.hash(t text) returns text language sql immutable set search_path = '' as
$$ select encode(extensions.digest(coalesce(t, ''), 'sha256'), 'hex') $$;

create or replace function fg.new_pin(p text) returns text language plpgsql volatile set search_path = '' as $$
begin
  if p is null or p !~ '^[0-9]{4}$' then raise exception 'PIN 4 rakam olmalı.'; end if;
  return extensions.crypt(p, extensions.gen_salt('bf', 8));
end $$;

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
  if not m.is_mod then raise exception 'Bunu yalnızca moderatör yapabilir.'; end if;
  return m;
end $$;

create or replace function fg.start_session(p_member uuid) returns text language plpgsql volatile set search_path = '' as $$
declare t text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  delete from fg.sessions where created_at < now() - interval '1 year';
  insert into fg.sessions (token_hash, member_id) values (fg.hash(t), p_member);
  return t;
end $$;

-- Doğruysa null, değilse hata metni döner. 5 yanlıştan sonra bekleme süresi her seferinde ikiye katlanır.
-- Hata "raise" edilmez; edilseydi yanlış deneme sayacı da geri alınırdı.
create or replace function fg.pin_error(p_member uuid, p_pin text) returns text language plpgsql volatile set search_path = '' as $$
declare m fg.members;
begin
  select * into m from fg.members where id = p_member for update;
  if m.locked_until > now() then
    return 'Çok fazla yanlış deneme yapıldı. ' || ceil(extract(epoch from m.locked_until - now()) / 60)::int || ' dakika sonra tekrar dene.';
  end if;
  if m.pin_hash = extensions.crypt(coalesce(p_pin, ''), m.pin_hash) then
    update fg.members set fails = 0, locked_until = null where id = m.id;
    return null;
  end if;
  update fg.members set fails = m.fails + 1,
    locked_until = case when m.fails + 1 >= 5 then now() + interval '15 minutes' * power(2, least(m.fails + 1 - 5, 6)) end
   where id = m.id;
  return 'İsim veya PIN yanlış.';
end $$;

create or replace function fg.current_film() returns uuid language sql stable set search_path = '' as
$$ select id from fg.films where rate_at > now() order by rate_at, id limit 1 $$;

/* ---------- uygulamanın çağırdığı fonksiyonlar ---------- */

create or replace function public.fg_login(p_name text, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare v uuid; e text;
begin
  select id into v from fg.members where active and fg.fold(name) = fg.fold(p_name);
  if v is null then return jsonb_build_object('error', 'İsim veya PIN yanlış.'); end if;
  e := fg.pin_error(v, p_pin);
  if e is not null then return jsonb_build_object('error', e); end if;
  return jsonb_build_object('token', fg.start_session(v));
end $$;

create or replace function public.fg_join(p_code text, p_name text, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare s fg.settings; v uuid; first boolean;
begin
  select * into s from fg.settings for update;
  p_code := coalesce(p_code, '');
  first := s.setup_code is not null and fg.fold(p_code) = fg.fold(s.setup_code);
  if not first and fg.fold(p_code) <> fg.fold(s.invite_code) then raise exception 'Davet kodu yanlış.'; end if;
  p_name := trim(coalesce(p_name, ''));
  if char_length(p_name) not between 1 and 30 then raise exception 'İsmini yaz (en fazla 30 harf).'; end if;
  begin
    insert into fg.members (name, pin_hash, is_mod) values (p_name, fg.new_pin(p_pin), first) returning id into v;
  exception when unique_violation then
    raise exception 'Bu isim kullanılıyor. Soyadının baş harfini ekleyebilirsin.';
  end;
  if first then update fg.settings set setup_code = null where one; end if;
  return jsonb_build_object('token', fg.start_session(v));
end $$;

create or replace function public.fg_logout(p_token text) returns void
language sql volatile security definer set search_path = '' as
$$ delete from fg.sessions where token_hash = fg.hash(p_token) $$;

-- Ekranların ihtiyaç duyduğu her şey. Oturum geçersizse null.
create or replace function public.fg_load(p_token text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u fg.members; cur uuid := fg.current_film();
begin
  begin u := fg.me(p_token); exception when raise_exception then return null; end;
  return jsonb_build_object(
    'now', now(),
    'me', jsonb_build_object('id', u.id, 'name', u.name, 'isMod', u.is_mod),
    'inviteCode', case when u.is_mod then (select invite_code from fg.settings) end,
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'isMod', is_mod, 'active', active) order by joined_at, id), '[]') from fg.members),
    'films', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'title', title, 'director', director, 'year', year, 'minutes', minutes, 'note', note, 'posterRev', poster_rev, 'genre', genre, 'overview', overview, 'imdbId', imdb_id, 'imdbRating', imdb_rating, 'rateAt', rate_at) order by rate_at, id), '[]')
                from fg.films where u.is_mod or rate_at <= now() or id = cur),
    'ratings', (select coalesce(jsonb_agg(jsonb_build_object('filmId', r.film_id, 'memberId', r.member_id, 'score', r.score, 'comment', r.comment) order by r.film_id, r.member_id), '[]')
                  from fg.ratings r join fg.films f on f.id = r.film_id where f.rate_at <= now() or r.member_id = u.id),
    'rated', (select coalesce(jsonb_object_agg(x.film_id, x.ids), '{}') from
                (select r.film_id, jsonb_agg(r.member_id order by r.member_id) ids from fg.ratings r join fg.films f on f.id = r.film_id
                  where u.is_mod or f.rate_at <= now() or f.id = cur group by r.film_id) x),
    'stars', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'memberId', member_id, 'reason', reason, 'at', at) order by at, id), '[]') from fg.stars),
    'news', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'text', text, 'at', at) order by at, id), '[]') from fg.news));
end $$;

-- Afişler büyük olduğu için ayrı gelir; uygulama bir kez indirip saklar.
create or replace function public.fg_poster(p_token text, p_film uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare u fg.members := fg.me(p_token);
begin
  return (select poster from fg.films where id = p_film and (u.is_mod or rate_at <= now() or id = fg.current_film()));
end $$;

create or replace function public.fg_save_rating(p_token text, p_film uuid, p_score numeric, p_comment text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.me(p_token); f fg.films;
begin
  select * into f from fg.films where id = p_film and (rate_at <= now() or id = fg.current_film());
  if f.id is null then raise exception 'Film bulunamadı.'; end if;
  if p_score is null or p_score not between 1 and 10 or p_score <> round(p_score, 1) then raise exception 'Önce puanını seç.'; end if;
  if f.rate_at <= now() then
    insert into fg.ratings values (f.id, u.id, p_score, left(trim(coalesce(p_comment, '')), 1000)) on conflict do nothing;
    if not found then raise exception 'Sonuçlar açıldı, puan artık değiştirilemez.'; end if;
  else
    insert into fg.ratings values (f.id, u.id, p_score, left(trim(coalesce(p_comment, '')), 1000))
      on conflict (film_id, member_id) do update set score = excluded.score, comment = excluded.comment;
  end if;
end $$;

drop function if exists public.fg_save_film(text, uuid, text, text, int, int, text, text, timestamptz); -- eski sürüm
-- p_poster: null = afişe dokunma, '' = afişi kaldır.
create or replace function public.fg_save_film(p_token text, p_id uuid, p_title text, p_director text, p_year int, p_minutes int, p_note text, p_poster text, p_rate_at timestamptz,
  p_genre text, p_overview text, p_imdb_id text, p_imdb_rating numeric) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.moderator(p_token); old fg.films; rev text;
begin
  p_title := trim(coalesce(p_title, ''));
  if p_title = '' then raise exception 'Film adını yaz.'; end if;
  if p_rate_at is null then raise exception 'Puanlama zamanını seç.'; end if;
  if p_poster <> '' and p_poster !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$' then raise exception 'Bu görsel açılamadı, başka bir dosya dene.'; end if;
  if char_length(p_poster) > 600000 then raise exception 'Afiş dosyası çok büyük.'; end if;
  if p_id is not null then
    select * into old from fg.films where id = p_id for update;
    if old.id is null then raise exception 'Film bulunamadı.'; end if;
  end if;
  if old.rate_at <= now() then
    if p_rate_at <> old.rate_at then raise exception 'Sonuçları açılmış filmin zamanı değiştirilemez.'; end if;
  elsif p_rate_at <= now() then raise exception 'Puanlama zamanı ileri bir tarih olmalı.';
  end if;
  rev := case when p_poster is null then coalesce(old.poster_rev, '') when p_poster = '' then '' else left(fg.hash(p_poster), 12) end;
  if old.id is null then
    insert into fg.films (title, director, year, minutes, note, poster, poster_rev, rate_at, genre, overview, imdb_id, imdb_rating)
      values (p_title, trim(coalesce(p_director, '')), p_year, p_minutes, trim(coalesce(p_note, '')), coalesce(p_poster, ''), rev, p_rate_at,
        left(trim(coalesce(p_genre, '')), 120), left(trim(coalesce(p_overview, '')), 2000), coalesce(p_imdb_id, ''), p_imdb_rating);
  else
    update fg.films set title = p_title, director = trim(coalesce(p_director, '')), year = p_year, minutes = p_minutes,
      note = trim(coalesce(p_note, '')), poster = coalesce(p_poster, poster), poster_rev = rev, rate_at = p_rate_at,
      genre = left(trim(coalesce(p_genre, '')), 120), overview = left(trim(coalesce(p_overview, '')), 2000), imdb_id = coalesce(p_imdb_id, ''), imdb_rating = p_imdb_rating where id = old.id;
  end if;
end $$;

create or replace function public.fg_delete_film(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin perform fg.moderator(p_token); delete from fg.films where id = p_id; end $$;

create or replace function public.fg_add_star(p_token text, p_member uuid, p_reason text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.moderator(p_token);
  if trim(coalesce(p_reason, '')) = '' then raise exception 'Yıldızın sebebini yaz.'; end if;
  if not exists (select 1 from fg.members where id = p_member and active) then raise exception 'Üye bulunamadı.'; end if;
  insert into fg.stars (member_id, reason) values (p_member, left(trim(p_reason), 140));
end $$;

create or replace function public.fg_delete_star(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin perform fg.moderator(p_token); delete from fg.stars where id = p_id; end $$;

create or replace function public.fg_add_news(p_token text, p_text text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.moderator(p_token);
  if trim(coalesce(p_text, '')) = '' then raise exception 'Duyuru metnini yaz.'; end if;
  insert into fg.news (text) values (left(trim(p_text), 1000));
end $$;

create or replace function public.fg_delete_news(p_token text, p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin perform fg.moderator(p_token); delete from fg.news where id = p_id; end $$;

create or replace function public.fg_remove_member(p_token text, p_member uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.moderator(p_token);
begin
  if p_member = u.id then raise exception 'Önce moderatörlüğü başka birine devret.'; end if;
  update fg.members set active = false where id = p_member;
  delete from fg.sessions where member_id = p_member;
end $$;

-- Moderatör sıfırlarsa üyenin açık oturumları da kapanır.
create or replace function public.fg_reset_pin(p_token text, p_member uuid, p_pin text) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  perform fg.moderator(p_token);
  update fg.members set pin_hash = fg.new_pin(p_pin), fails = 0, locked_until = null where id = p_member and active;
  if not found then raise exception 'Üye bulunamadı.'; end if;
  delete from fg.sessions where member_id = p_member and token_hash <> fg.hash(p_token);
end $$;

create or replace function public.fg_change_pin(p_token text, p_old text, p_pin text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare u fg.members := fg.me(p_token); h text := fg.new_pin(p_pin); e text;
begin
  e := fg.pin_error(u.id, p_old);
  if e is not null then return jsonb_build_object('error', replace(e, 'İsim veya PIN', 'Şimdiki PIN')); end if;
  update fg.members set pin_hash = h where id = u.id;
  delete from fg.sessions where member_id = u.id and token_hash <> fg.hash(p_token);
  return '{}';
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

insert into fg.settings (invite_code, setup_code) values (fg.code(6), fg.code(10)) on conflict do nothing;
notify pgrst, 'reload schema';
commit;

select coalesce(setup_code, 'Kurulum tamamlanmış, moderatör zaten var') as "KURULUM KODU" from fg.settings;
