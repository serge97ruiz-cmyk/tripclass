-- =====================================================================
-- TripClass · initial schema
-- Catalog of group trips, quote requests (inquiries) and admin profiles.
-- Permissions are enforced with Row Level Security; the application code
-- also checks roles server-side, but the database is the last line.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- Value lists (kept as CHECK constraints rather than enums so they can
-- evolve with a simple migration).
create or replace function public.all_in(arr text[], allowed text[])
returns boolean language sql immutable as $$
  select coalesce(arr <@ allowed, true)
$$;

-- ---------------------------------------------------------------------
-- Profiles & roles
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (char_length(full_name) <= 120),
  role text not null default 'public' check (role in ('admin', 'public')),
  created_at timestamptz not null default now()
);

-- Every new auth user gets a "public" profile. Admins are promoted manually
-- (see README: "Crear el primer administrador").
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- SECURITY DEFINER so policies can call it without recursive RLS checks.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  )
$$;

-- ---------------------------------------------------------------------
-- Providers (future: agencies / tour operators)
-- ---------------------------------------------------------------------
create table public.providers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 160),
  kind text not null default 'agency' check (kind in ('own', 'agency', 'operator')),
  website text,
  contact_email text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger providers_updated_at before update on public.providers
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug in ('culture','leisure','adventure','beach','sport','music','languages','gastronomy','combined')),
  name text not null,
  description text,
  icon text,
  sort_order int not null default 0
);

create table public.destinations (
  id uuid primary key default gen_random_uuid(),
  country text not null check (char_length(country) between 2 and 80),
  city text not null check (char_length(city) between 2 and 80),
  region text not null check (region in ('spain','europe','africa','america','asia','oceania')),
  description text,
  latitude numeric(9,6) check (latitude between -90 and 90),
  longitude numeric(9,6) check (longitude between -180 and 180),
  images text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (country, city)
);
create trigger destinations_updated_at before update on public.destinations
  for each row execute function public.set_updated_at();

create table public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  short_description text not null check (char_length(short_description) <= 280),
  description text not null,
  destination_id uuid not null references public.destinations (id) on delete restrict,
  category_id uuid not null references public.categories (id) on delete restrict,
  duration_days int not null check (duration_days between 1 and 60),
  interests text[] not null default '{}'
    check (public.all_in(interests, array['culture','leisure','adventure','beach','sport','music','languages','gastronomy','combined'])),
  recommended_group_types text[] not null default '{}'
    check (public.all_in(recommended_group_types, array['educational','students','associations','corporate','private','other'])),
  min_participants int not null check (min_participants >= 1),
  max_participants int not null,
  seasons text[] not null default '{}'
    check (public.all_in(seasons, array['spring','summer','autumn','winter'])),
  departure_cities text[] not null default '{}',
  main_image text,
  gallery text[] not null default '{}',
  itinerary jsonb not null default '[]' check (jsonb_typeof(itinerary) = 'array'),
  conditions text,
  tags text[] not null default '{}',
  publication_status text not null default 'draft'
    check (publication_status in ('draft','published','unpublished','archived')),
  -- Reliability of commercial data: demo records must never be presented as real offers.
  data_status text not null default 'pending' check (data_status in ('demo','pending','verified')),
  -- Own packages vs. third-party trips (future providers integration).
  source_type text not null default 'own' check (source_type in ('own','third_party')),
  provider_id uuid references public.providers (id) on delete restrict,
  external_ref text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trips_participants_range check (max_participants >= min_participants),
  constraint trips_third_party_provider check (source_type = 'own' or provider_id is not null)
);
create trigger trips_updated_at before update on public.trips
  for each row execute function public.set_updated_at();

create index trips_publication_status_idx on public.trips (publication_status);
create index trips_destination_idx on public.trips (destination_id);
create index trips_category_idx on public.trips (category_id);
create index trips_provider_idx on public.trips (provider_id) where provider_id is not null;
create index trips_interests_gin on public.trips using gin (interests);
create index trips_group_types_gin on public.trips using gin (recommended_group_types);
create index trips_seasons_gin on public.trips using gin (seasons);

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  description text,
  category text check (category in ('culture','leisure','adventure','beach','sport','music','languages','gastronomy','combined')),
  position int not null default 0
);
create index activities_trip_idx on public.activities (trip_id);

create table public.accommodations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  accommodation_type text not null check (accommodation_type in ('hotel','hostel','apartment','camp','residence','other')),
  capacity int check (capacity > 0),
  features text[] not null default '{}',
  position int not null default 0
);
create index accommodations_trip_idx on public.accommodations (trip_id);

create table public.transports (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  transport_type text not null check (transport_type in ('bus','plane','train','ferry','other')),
  origin text,
  destination text,
  details text,
  position int not null default 0
);
create index transports_trip_idx on public.transports (trip_id);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 160),
  description text,
  service_type text not null default 'other' check (service_type in ('insurance','guide','meals','tickets','coordination','other')),
  included boolean not null,
  position int not null default 0
);
create index services_trip_idx on public.services (trip_id);

-- Prices vary by season, group size and validity window; supplements is a
-- JSON array of {name, amount, per: 'person'|'group', optional}.
create table public.pricing_rules (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  season text not null default 'all' check (season in ('all','spring','summer','autumn','winter')),
  participant_min int not null check (participant_min >= 1),
  participant_max int not null,
  price_per_person numeric(10,2) not null check (price_per_person >= 0),
  currency char(3) not null default 'EUR',
  supplements jsonb not null default '[]' check (jsonb_typeof(supplements) = 'array'),
  validity_start date,
  validity_end date,
  conditions text,
  constraint pricing_participants_range check (participant_max >= participant_min),
  constraint pricing_validity_range check (validity_end is null or validity_start is null or validity_end >= validity_start)
);
create index pricing_rules_trip_idx on public.pricing_rules (trip_id);

-- ---------------------------------------------------------------------
-- Inquiries (quote / information requests)
-- Personal data is limited to what is needed to answer the request.
-- ---------------------------------------------------------------------
create table public.inquiries (
  id uuid primary key default gen_random_uuid(),
  contact_name text not null check (char_length(contact_name) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 160),
  phone text check (phone ~ '^[+()0-9 .-]{6,25}$'),
  organization text check (char_length(organization) <= 160),
  group_type text check (group_type in ('educational','students','associations','corporate','private','other')),
  participants int check (participants between 1 and 2000),
  origin text check (char_length(origin) <= 80),
  requested_trip_id uuid references public.trips (id) on delete set null,
  budget int check (budget between 1 and 100000),
  preferred_dates text check (char_length(preferred_dates) <= 160),
  comments text check (char_length(comments) <= 2000),
  source text not null default 'quote' check (source in ('quote','trip','contact')),
  privacy_accepted boolean not null check (privacy_accepted),
  status text not null default 'new'
    check (status in ('new','in_review','contacted','quote_sent','closed','discarded')),
  internal_notes text check (char_length(internal_notes) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger inquiries_updated_at before update on public.inquiries
  for each row execute function public.set_updated_at();
create index inquiries_status_created_idx on public.inquiries (status, created_at desc);
create index inquiries_trip_idx on public.inquiries (requested_trip_id);

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.providers enable row level security;
alter table public.categories enable row level security;
alter table public.destinations enable row level security;
alter table public.trips enable row level security;
alter table public.activities enable row level security;
alter table public.accommodations enable row level security;
alter table public.transports enable row level security;
alter table public.services enable row level security;
alter table public.pricing_rules enable row level security;
alter table public.inquiries enable row level security;

-- Profiles: users read their own profile; only admins read all and change roles.
create policy profiles_select on public.profiles for select
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_admin_update on public.profiles for update
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Providers: admin only (not public yet).
create policy providers_admin_all on public.providers for all
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Reference data: public read, admin write.
create policy categories_read on public.categories for select using (true);
create policy categories_admin_write on public.categories for all
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy destinations_read on public.destinations for select using (true);
create policy destinations_admin_write on public.destinations for all
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Trips: the public only sees published trips.
create policy trips_read on public.trips for select
  using (publication_status = 'published' or (select public.is_admin()));
create policy trips_admin_write on public.trips for all
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Trip children: visible when the parent trip is visible.
create or replace function public.trip_is_visible(p_trip_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip_id and (t.publication_status = 'published' or public.is_admin())
  )
$$;

do $$
declare tbl text;
begin
  foreach tbl in array array['activities','accommodations','transports','services','pricing_rules'] loop
    execute format('create policy %I on public.%I for select using ((select public.trip_is_visible(trip_id)))', tbl || '_read', tbl);
    execute format('create policy %I on public.%I for all using ((select public.is_admin())) with check ((select public.is_admin()))', tbl || '_admin_write', tbl);
  end loop;
end $$;

-- Inquiries: anyone may create a NEW request (no internal fields); only
-- admins can read, update or delete them.
create policy inquiries_public_insert on public.inquiries for insert to anon, authenticated
  with check (status = 'new' and internal_notes is null);
create policy inquiries_admin_select on public.inquiries for select using ((select public.is_admin()));
create policy inquiries_admin_update on public.inquiries for update
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy inquiries_admin_delete on public.inquiries for delete using ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- Transactional save of a trip and all its children (admin only).
-- SECURITY INVOKER: RLS policies apply to every statement.
-- ---------------------------------------------------------------------
create or replace function public.admin_save_trip(payload jsonb)
returns table (id uuid, slug text)
language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := coalesce(nullif(payload ->> 'id', '')::uuid, gen_random_uuid());
  v_slug text;
begin
  if not public.is_admin() then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  insert into public.trips as t (
    id, name, slug, short_description, description, destination_id, category_id, duration_days,
    interests, recommended_group_types, min_participants, max_participants, seasons, departure_cities,
    main_image, gallery, itinerary, conditions, tags, publication_status, data_status, source_type, provider_id
  ) values (
    v_id,
    payload ->> 'name',
    payload ->> 'slug',
    payload ->> 'short_description',
    payload ->> 'description',
    (payload ->> 'destination_id')::uuid,
    (payload ->> 'category_id')::uuid,
    (payload ->> 'duration_days')::int,
    array(select jsonb_array_elements_text(coalesce(payload -> 'interests', '[]'))),
    array(select jsonb_array_elements_text(coalesce(payload -> 'recommended_group_types', '[]'))),
    (payload ->> 'min_participants')::int,
    (payload ->> 'max_participants')::int,
    array(select jsonb_array_elements_text(coalesce(payload -> 'seasons', '[]'))),
    array(select jsonb_array_elements_text(coalesce(payload -> 'departure_cities', '[]'))),
    nullif(payload ->> 'main_image', ''),
    array(select jsonb_array_elements_text(coalesce(payload -> 'gallery', '[]'))),
    coalesce(payload -> 'itinerary', '[]'),
    nullif(payload ->> 'conditions', ''),
    array(select jsonb_array_elements_text(coalesce(payload -> 'tags', '[]'))),
    coalesce(payload ->> 'publication_status', 'draft'),
    coalesce(payload ->> 'data_status', 'pending'),
    coalesce(payload ->> 'source_type', 'own'),
    nullif(payload ->> 'provider_id', '')::uuid
  )
  on conflict on constraint trips_pkey do update set
    name = excluded.name, slug = excluded.slug, short_description = excluded.short_description,
    description = excluded.description, destination_id = excluded.destination_id,
    category_id = excluded.category_id, duration_days = excluded.duration_days,
    interests = excluded.interests, recommended_group_types = excluded.recommended_group_types,
    min_participants = excluded.min_participants, max_participants = excluded.max_participants,
    seasons = excluded.seasons, departure_cities = excluded.departure_cities,
    main_image = excluded.main_image, gallery = excluded.gallery, itinerary = excluded.itinerary,
    conditions = excluded.conditions, tags = excluded.tags,
    publication_status = excluded.publication_status, data_status = excluded.data_status,
    source_type = excluded.source_type, provider_id = excluded.provider_id
  returning t.slug into v_slug;

  delete from public.activities a where a.trip_id = v_id;
  insert into public.activities (trip_id, name, description, category, position)
  select v_id, e ->> 'name', nullif(e ->> 'description', ''), nullif(e ->> 'category', ''), o::int
  from jsonb_array_elements(coalesce(payload -> 'activities', '[]')) with ordinality as x(e, o);

  delete from public.accommodations a where a.trip_id = v_id;
  insert into public.accommodations (trip_id, name, accommodation_type, capacity, features, position)
  select v_id, e ->> 'name', e ->> 'accommodation_type', nullif(e ->> 'capacity', '')::int,
         array(select jsonb_array_elements_text(coalesce(e -> 'features', '[]'))), o::int
  from jsonb_array_elements(coalesce(payload -> 'accommodations', '[]')) with ordinality as x(e, o);

  delete from public.transports a where a.trip_id = v_id;
  insert into public.transports (trip_id, transport_type, origin, destination, details, position)
  select v_id, e ->> 'transport_type', nullif(e ->> 'origin', ''), nullif(e ->> 'destination', ''), nullif(e ->> 'details', ''), o::int
  from jsonb_array_elements(coalesce(payload -> 'transports', '[]')) with ordinality as x(e, o);

  delete from public.services a where a.trip_id = v_id;
  insert into public.services (trip_id, name, description, service_type, included, position)
  select v_id, e ->> 'name', nullif(e ->> 'description', ''), coalesce(e ->> 'service_type', 'other'), (e ->> 'included')::boolean, o::int
  from jsonb_array_elements(coalesce(payload -> 'services', '[]')) with ordinality as x(e, o);

  delete from public.pricing_rules a where a.trip_id = v_id;
  insert into public.pricing_rules (trip_id, season, participant_min, participant_max, price_per_person, supplements, validity_start, validity_end, conditions)
  select v_id, coalesce(e ->> 'season', 'all'), (e ->> 'participant_min')::int, (e ->> 'participant_max')::int,
         (e ->> 'price_per_person')::numeric, coalesce(e -> 'supplements', '[]'),
         nullif(e ->> 'validity_start', '')::date, nullif(e ->> 'validity_end', '')::date, nullif(e ->> 'conditions', '')
  from jsonb_array_elements(coalesce(payload -> 'pricing_rules', '[]')) as x(e);

  return query select v_id, v_slug;
end $$;

revoke execute on function public.admin_save_trip(jsonb) from public, anon;
grant execute on function public.admin_save_trip(jsonb) to authenticated;
