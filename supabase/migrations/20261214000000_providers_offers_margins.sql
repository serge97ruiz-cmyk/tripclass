-- =====================================================================
-- TripClass · providers, offers, margins and price history
--
-- * Trips become OFFERS from authorised providers (or own packages).
-- * pricing_rules keeps the PUBLIC tariff (final price per person, with
--   mandatory per-person extras and the margin already applied).
-- * pricing_rule_costs keeps the provider COST: admin-only (RLS), so the
--   margin is never exposed through the public API.
-- * margin_settings: configurable margin (default 5 %, max 150 €/person).
-- * offer_price_history: audit trail of costs and final prices.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Group types: new audiences (old keys are mapped)
-- ---------------------------------------------------------------------
create or replace function public.map_group_type(v text)
returns text language sql immutable as $$
  select case v
    when 'educational' then 'school'
    when 'students' then 'university'
    when 'associations' then 'cultural'
    when 'private' then 'friends'
    else v end
$$;

alter table public.trips drop constraint if exists trips_recommended_group_types_check;
update public.trips
  set recommended_group_types = array(select distinct public.map_group_type(g) from unnest(recommended_group_types) g);
alter table public.trips add constraint trips_recommended_group_types_check
  check (public.all_in(recommended_group_types,
    array['school','university','cultural','sports','corporate','professional','friends','family','seniors','other']));

alter table public.inquiries drop constraint if exists inquiries_group_type_check;
update public.inquiries set group_type = public.map_group_type(group_type) where group_type is not null;
alter table public.inquiries add constraint inquiries_group_type_check
  check (group_type in ('school','university','cultural','sports','corporate','professional','friends','family','seniors','other'));

-- ---------------------------------------------------------------------
-- Destinations: wider area for searches ("Andalucía", "Toscana")
-- ---------------------------------------------------------------------
alter table public.destinations add column if not exists area text check (char_length(area) <= 80);
create index if not exists destinations_area_idx on public.destinations (lower(area));

-- ---------------------------------------------------------------------
-- Providers
-- ---------------------------------------------------------------------
alter table public.providers drop constraint if exists providers_kind_check;
alter table public.providers rename column kind to provider_type;
update public.providers set provider_type = case provider_type
  when 'operator' then 'tour_operator' when 'own' then 'agency' else provider_type end;
alter table public.providers
  alter column provider_type set default 'agency',
  add constraint providers_type_check check (provider_type in
    ('agency','wholesaler','tour_operator','accommodation','transport','activities','guides')),
  add column integration_type text not null default 'manual' check (integration_type in ('manual','feed','api')),
  add column agreement_status text not null default 'pending' check (agreement_status in ('pending','active','suspended','ended')),
  add column contact_phone text check (contact_phone ~ '^[+()0-9 .-]{6,25}$'),
  add column notes text check (char_length(notes) <= 2000),
  add column is_demo boolean not null default false,
  add constraint providers_name_unique unique (name);

-- ---------------------------------------------------------------------
-- Offers (trips): commercial data
-- ---------------------------------------------------------------------
alter table public.trips
  add column meal_plan text check (meal_plan in ('room_only','breakfast','half_board','full_board','all_inclusive')),
  add column accommodation_level text check (accommodation_level in ('basic','mid','high')),
  add column availability_status text not null default 'available'
    check (availability_status in ('available','limited','on_request','sold_out')),
  add column available_places int check (available_places >= 0),
  add column price_checked_at timestamptz;

create unique index if not exists trips_provider_external_ref_key
  on public.trips (provider_id, external_ref) where external_ref is not null;

-- ---------------------------------------------------------------------
-- Margin settings (single row)
-- ---------------------------------------------------------------------
create table public.margin_settings (
  id boolean primary key default true check (id),
  margin_percent numeric(5,2) not null default 5 check (margin_percent between 0 and 50),
  margin_cap_per_person numeric(10,2) not null default 150 check (margin_cap_per_person between 0 and 5000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
insert into public.margin_settings (id) values (true) on conflict do nothing;

-- ---------------------------------------------------------------------
-- Provider costs of each public tariff (admin only)
-- ---------------------------------------------------------------------
create table public.pricing_rule_costs (
  rule_id uuid primary key references public.pricing_rules (id) on delete cascade,
  cost_per_person numeric(10,2) not null check (cost_per_person >= 0),
  cost_supplements jsonb not null default '[]' check (jsonb_typeof(cost_supplements) = 'array'),
  margin_percent numeric(5,2) not null check (margin_percent between 0 and 50),
  margin_cap_per_person numeric(10,2) not null check (margin_cap_per_person >= 0),
  priced_at timestamptz not null default now()
);

-- Existing tariffs: their price is taken as the cost with a 0 % margin, so
-- nothing changes for the public until an admin saves the margin settings
-- (which re-prices every tariff with the configured margin).
insert into public.pricing_rule_costs (rule_id, cost_per_person, cost_supplements, margin_percent, margin_cap_per_person)
select id, price_per_person, supplements, 0, 0 from public.pricing_rules
on conflict do nothing;

-- ---------------------------------------------------------------------
-- Price history (admin only)
-- ---------------------------------------------------------------------
create table public.offer_price_history (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  season text not null check (season in ('all','spring','summer','autumn','winter')),
  participant_min int not null,
  participant_max int not null,
  cost_per_person numeric(10,2) not null check (cost_per_person >= 0),
  final_price_per_person numeric(10,2) not null check (final_price_per_person >= 0),
  margin_percent numeric(5,2) not null,
  margin_cap_per_person numeric(10,2) not null,
  reason text not null check (reason in ('created','cost_change','margin_change','import')),
  price_checked_at timestamptz,
  recorded_at timestamptz not null default now(),
  recorded_by uuid default auth.uid() references auth.users (id) on delete set null
);
create index offer_price_history_trip_idx on public.offer_price_history (trip_id, recorded_at desc);
create index offer_price_history_recorded_idx on public.offer_price_history (recorded_at desc);

-- ---------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------
alter table public.margin_settings enable row level security;
alter table public.pricing_rule_costs enable row level security;
alter table public.offer_price_history enable row level security;

create policy margin_settings_admin_all on public.margin_settings for all
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy pricing_rule_costs_admin_all on public.pricing_rule_costs for all
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy offer_price_history_admin_all on public.offer_price_history for all
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- ---------------------------------------------------------------------
-- Transactional save of an offer (replaces the previous version).
-- The application computes the public prices from the costs with the
-- margin; both are stored atomically. SECURITY INVOKER: RLS applies.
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
    main_image, gallery, itinerary, conditions, tags, publication_status, data_status, source_type, provider_id,
    external_ref, meal_plan, accommodation_level, availability_status, available_places, price_checked_at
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
    nullif(payload ->> 'provider_id', '')::uuid,
    nullif(payload ->> 'external_ref', ''),
    nullif(payload ->> 'meal_plan', ''),
    nullif(payload ->> 'accommodation_level', ''),
    coalesce(nullif(payload ->> 'availability_status', ''), 'available'),
    nullif(payload ->> 'available_places', '')::int,
    nullif(payload ->> 'price_checked_at', '')::timestamptz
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
    source_type = excluded.source_type, provider_id = excluded.provider_id,
    external_ref = excluded.external_ref, meal_plan = excluded.meal_plan,
    accommodation_level = excluded.accommodation_level, availability_status = excluded.availability_status,
    available_places = excluded.available_places, price_checked_at = excluded.price_checked_at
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

  -- Tariffs: public price + private cost (cascade removes old costs).
  delete from public.pricing_rules a where a.trip_id = v_id;
  insert into public.pricing_rules (id, trip_id, season, participant_min, participant_max, price_per_person, supplements, validity_start, validity_end, conditions)
  select (e ->> 'id')::uuid, v_id, coalesce(e ->> 'season', 'all'), (e ->> 'participant_min')::int, (e ->> 'participant_max')::int,
         (e ->> 'price_per_person')::numeric, coalesce(e -> 'supplements', '[]'),
         nullif(e ->> 'validity_start', '')::date, nullif(e ->> 'validity_end', '')::date, nullif(e ->> 'conditions', '')
  from jsonb_array_elements(coalesce(payload -> 'pricing_rules', '[]')) as x(e);

  insert into public.pricing_rule_costs (rule_id, cost_per_person, cost_supplements, margin_percent, margin_cap_per_person, priced_at)
  select (e ->> 'id')::uuid, (e -> 'cost' ->> 'cost_per_person')::numeric, coalesce(e -> 'cost' -> 'cost_supplements', '[]'),
         (e -> 'cost' ->> 'margin_percent')::numeric, (e -> 'cost' ->> 'margin_cap_per_person')::numeric,
         coalesce(nullif(e -> 'cost' ->> 'priced_at', '')::timestamptz, now())
  from jsonb_array_elements(coalesce(payload -> 'pricing_rules', '[]')) as x(e);

  return query select v_id, v_slug;
end $$;

-- ---------------------------------------------------------------------
-- Margin change: saves the settings and the re-priced public tariffs
-- atomically (prices are computed by the application from the costs).
-- ---------------------------------------------------------------------
create or replace function public.admin_apply_margin(p_settings jsonb, p_rules jsonb)
returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  update public.margin_settings set
    margin_percent = (p_settings ->> 'margin_percent')::numeric,
    margin_cap_per_person = (p_settings ->> 'margin_cap_per_person')::numeric,
    updated_at = now(),
    updated_by = auth.uid()
  where id;

  update public.pricing_rules r set
    price_per_person = (e ->> 'price_per_person')::numeric,
    supplements = coalesce(e -> 'supplements', '[]')
  from jsonb_array_elements(coalesce(p_rules, '[]')) as x(e)
  where r.id = (e ->> 'id')::uuid;

  update public.pricing_rule_costs c set
    margin_percent = (e -> 'cost' ->> 'margin_percent')::numeric,
    margin_cap_per_person = (e -> 'cost' ->> 'margin_cap_per_person')::numeric,
    priced_at = coalesce(nullif(e -> 'cost' ->> 'priced_at', '')::timestamptz, now())
  from jsonb_array_elements(coalesce(p_rules, '[]')) as x(e)
  where c.rule_id = (e ->> 'id')::uuid;
end $$;

revoke execute on function public.admin_save_trip(jsonb) from public, anon;
grant execute on function public.admin_save_trip(jsonb) to authenticated;
revoke execute on function public.admin_apply_margin(jsonb, jsonb) from public, anon;
grant execute on function public.admin_apply_margin(jsonb, jsonb) to authenticated;
