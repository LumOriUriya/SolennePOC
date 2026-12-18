-- SolennePOC: schema "solenne" in "LumOU DB". Run once in the Supabase SQL editor; safe to re-run.
-- After running: Settings > API > Exposed schemas: add "solenne".
-- Public: read products and settings. Anon: insert reservations only (no read). Only lumoriuriya@gmail.com writes products/settings and reads reservations.

create schema if not exists solenne;

-- sizes and prices ---------------------------------------------------------
create table if not exists solenne.products (
  id          bigint generated always as identity primary key,
  size_ml     integer not null unique check (size_ml > 0),
  price       integer not null check (price >= 0),
  name        jsonb   not null default '{}'::jsonb,   -- {"he": "...", "en": "...", "ru": "...", "ar": "..."}
  available   boolean not null default true,
  sort        integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table solenne.products enable row level security;
drop policy if exists "public read" on solenne.products;
create policy "public read" on solenne.products for select to anon, authenticated using (true);
drop policy if exists "lumou admin write" on solenne.products;
create policy "lumou admin write" on solenne.products for all to authenticated
  using (lower(auth.jwt() ->> 'email') = 'lumoriuriya@gmail.com')
  with check (lower(auth.jwt() ->> 'email') = 'lumoriuriya@gmail.com');

-- reservations from the site form --------------------------------------------
create table if not exists solenne.reservations (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  name        text    not null check (char_length(name) between 1 and 120),
  email       text    not null check (char_length(email) between 3 and 200 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  size_ml     integer not null check (size_ml > 0),
  message     text    not null default '' check (char_length(message) <= 2000),
  consent     boolean not null check (consent),
  lang        text    not null default 'he' check (lang in ('he','en','ru','ar'))
);
alter table solenne.reservations enable row level security;
drop policy if exists "anon insert" on solenne.reservations;
create policy "anon insert" on solenne.reservations for insert to anon, authenticated with check (consent);
drop policy if exists "lumou admin read" on solenne.reservations;
create policy "lumou admin read" on solenne.reservations for select to authenticated
  using (lower(auth.jwt() ->> 'email') = 'lumoriuriya@gmail.com');
drop policy if exists "lumou admin delete" on solenne.reservations;
create policy "lumou admin delete" on solenne.reservations for delete to authenticated
  using (lower(auth.jwt() ->> 'email') = 'lumoriuriya@gmail.com');

-- site settings (one row, id = 1): contact email for the legal pages ---------
create table if not exists solenne.settings (
  id          integer primary key default 1 check (id = 1),
  data        jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);
alter table solenne.settings enable row level security;
drop policy if exists "public read" on solenne.settings;
create policy "public read" on solenne.settings for select to anon, authenticated using (true);
drop policy if exists "lumou admin write" on solenne.settings;
create policy "lumou admin write" on solenne.settings for all to authenticated
  using (lower(auth.jwt() ->> 'email') = 'lumoriuriya@gmail.com')
  with check (lower(auth.jwt() ->> 'email') = 'lumoriuriya@gmail.com');

-- grants ---------------------------------------------------------------------
grant usage on schema solenne to anon, authenticated;
grant select on solenne.products, solenne.settings to anon, authenticated;
grant insert on solenne.reservations to anon, authenticated;
grant insert, update, delete on solenne.products, solenne.settings to authenticated;
grant select, delete on solenne.reservations to authenticated;
grant usage on all sequences in schema solenne to anon, authenticated;

-- seed (only when empty) -----------------------------------------------------
insert into solenne.products (size_ml, price, sort, name)
select * from (values
  (30, 420, 1, '{"he":"Solenne Nº1, 30 מ״ל","en":"Solenne Nº1, 30 ml","ru":"Solenne Nº1, 30 мл","ar":"Solenne Nº1، 30 مل"}'::jsonb),
  (50, 590, 2, '{"he":"Solenne Nº1, 50 מ״ל","en":"Solenne Nº1, 50 ml","ru":"Solenne Nº1, 50 мл","ar":"Solenne Nº1، 50 مل"}'::jsonb),
  (100, 840, 3, '{"he":"Solenne Nº1, 100 מ״ל","en":"Solenne Nº1, 100 ml","ru":"Solenne Nº1, 100 мл","ar":"Solenne Nº1، 100 مل"}'::jsonb)
) v(size_ml, price, sort, name)
where not exists (select 1 from solenne.products);

insert into solenne.settings (id, data) values (1, '{}'::jsonb) on conflict (id) do nothing;

notify pgrst, 'reload schema';
