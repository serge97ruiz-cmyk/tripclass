-- RLS and permission tests. Run with scripts/test-db.sh.
-- Each check raises an exception on failure (psql runs with ON_ERROR_STOP).
\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'admin@example.com'),
  ('00000000-0000-4000-8000-000000000002', 'user@example.com');
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000001';

-- A draft trip to check visibility.
update public.trips set publication_status = 'draft' where slug = 'japon-cultura-y-tecnologia';

-- ---------- anonymous visitor ----------
set role anon;
do $$ begin perform set_config('request.jwt.claim.sub', '', false); end $$;
do $$ begin
  if (select count(*) from public.trips) <> 25 then raise exception 'anon should see 25 published trips, saw %', (select count(*) from public.trips); end if;
  if exists (select 1 from public.trips where publication_status <> 'published') then raise exception 'anon sees unpublished trips'; end if;
  if (select count(*) from public.pricing_rules pr join public.trips t on t.id = pr.trip_id) = 0 then raise exception 'anon cannot read pricing'; end if;
  if exists (select 1 from public.activities a where a.trip_id = (select id from public.trips where slug = 'japon-cultura-y-tecnologia')) then null; end if;
end $$;
-- Children of the draft trip must be hidden.
do $$ begin
  if (select count(*) from public.activities where trip_id::text like '%') <> (select count(*) from public.activities a where exists (select 1 from public.trips t where t.id = a.trip_id)) then
    raise exception 'anon sees activities of hidden trips';
  end if;
end $$;
-- Anonymous users can create a request...
insert into public.inquiries (contact_name, email, privacy_accepted, source) values ('Test Anon', 'anon@example.com', true, 'quote');
-- ...but cannot read requests back.
do $$ begin
  if (select count(*) from public.inquiries) <> 0 then raise exception 'anon can read inquiries'; end if;
end $$;
-- ...cannot inject internal fields or statuses.
do $$ begin
  begin
    insert into public.inquiries (contact_name, email, privacy_accepted, status) values ('X Y', 'x@example.com', true, 'closed');
    raise exception 'anon inserted a non-new inquiry';
  exception when insufficient_privilege then null; end;
end $$;
-- ...requests without privacy consent are rejected.
do $$ begin
  begin
    insert into public.inquiries (contact_name, email, privacy_accepted) values ('X Y', 'x@example.com', false);
    raise exception 'inquiry without consent accepted';
  exception when check_violation then null; end;
end $$;
-- ...cannot modify the catalog.
do $$ declare n int; begin
  update public.trips set name = 'hacked' where true; get diagnostics n = row_count;
  if n <> 0 then raise exception 'anon updated % trips', n; end if;
  begin
    insert into public.destinations (country, city, region) values ('X', 'Hack', 'spain');
    raise exception 'anon inserted a destination';
  exception when insufficient_privilege then null; end;
  begin
    perform public.admin_save_trip('{}'::jsonb);
    raise exception 'anon executed admin_save_trip';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---------- authenticated non-admin ----------
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000002', false); end $$;
do $$ declare n int; begin
  if public.is_admin() then raise exception 'regular user is admin'; end if;
  if (select count(*) from public.inquiries) <> 0 then raise exception 'user can read inquiries'; end if;
  update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-000000000002'; get diagnostics n = row_count;
  if n <> 0 then raise exception 'user escalated own role'; end if;
  delete from public.trips where true; get diagnostics n = row_count;
  if n <> 0 then raise exception 'user deleted trips'; end if;
  begin
    perform public.admin_save_trip('{"name":"x"}'::jsonb);
    raise exception 'user executed admin_save_trip';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---------- admin ----------
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
do $$ declare n int; v record; begin
  if not public.is_admin() then raise exception 'admin not recognised'; end if;
  if (select count(*) from public.trips) <> 26 then raise exception 'admin should see all 26 trips'; end if;
  if (select count(*) from public.inquiries) <> 1 then raise exception 'admin should see the inquiry'; end if;
  update public.inquiries set status = 'in_review', internal_notes = 'ok' where true; get diagnostics n = row_count;
  if n <> 1 then raise exception 'admin could not update inquiry'; end if;

  select * into v from public.admin_save_trip(jsonb_build_object(
    'name', 'Viaje de prueba', 'slug', 'viaje-de-prueba', 'short_description', 'Breve', 'description', 'Descripción larga de prueba',
    'destination_id', (select id from public.destinations where city = 'Madrid'),
    'category_id', (select id from public.categories where slug = 'culture'),
    'duration_days', 3, 'interests', jsonb_build_array('leisure'), 'recommended_group_types', jsonb_build_array('educational'),
    'min_participants', 10, 'max_participants', 40, 'seasons', jsonb_build_array('spring'), 'departure_cities', '[]'::jsonb,
    'gallery', '[]'::jsonb, 'itinerary', jsonb_build_array(jsonb_build_object('day', 1, 'title', 'Llegada', 'description', '')),
    'tags', '[]'::jsonb, 'publication_status', 'draft', 'data_status', 'pending', 'source_type', 'own',
    'activities', jsonb_build_array(jsonb_build_object('name', 'Visita', 'description', null, 'category', 'culture')),
    'accommodations', jsonb_build_array(jsonb_build_object('name', 'Hotel', 'accommodation_type', 'hotel', 'capacity', 40, 'features', jsonb_build_array('Desayuno'))),
    'transports', '[]'::jsonb,
    'services', jsonb_build_array(jsonb_build_object('name', 'Seguro', 'service_type', 'insurance', 'included', true)),
    'pricing_rules', jsonb_build_array(jsonb_build_object('season', 'all', 'participant_min', 10, 'participant_max', 40, 'price_per_person', 199.5,
       'supplements', jsonb_build_array(jsonb_build_object('name', 'Individual', 'amount', 30, 'per', 'person', 'optional', true)),
       'validity_start', '2026-09-01', 'validity_end', '2027-08-31', 'conditions', null))
  ));
  if v.slug <> 'viaje-de-prueba' then raise exception 'admin_save_trip returned %', v.slug; end if;
  if (select count(*) from public.pricing_rules where trip_id = v.id) <> 1 then raise exception 'pricing not saved'; end if;
  -- Update replaces children atomically.
  perform public.admin_save_trip(jsonb_build_object(
    'id', v.id, 'name', 'Viaje de prueba 2', 'slug', 'viaje-de-prueba', 'short_description', 'Breve', 'description', 'Descripción larga de prueba',
    'destination_id', (select id from public.destinations where city = 'Madrid'),
    'category_id', (select id from public.categories where slug = 'culture'),
    'duration_days', 3, 'recommended_group_types', jsonb_build_array('educational'),
    'min_participants', 10, 'max_participants', 40, 'publication_status', 'published'));
  if (select name from public.trips where id = v.id) <> 'Viaje de prueba 2' then raise exception 'update failed'; end if;
  if (select count(*) from public.pricing_rules where trip_id = v.id) <> 0 then raise exception 'children not replaced'; end if;
  -- Constraint: max >= min
  begin
    update public.trips set max_participants = 1 where id = v.id;
    raise exception 'participants range not enforced';
  exception when check_violation then null; end;
  -- Constraint: third-party trips need a provider
  begin
    update public.trips set source_type = 'third_party' where id = v.id;
    raise exception 'provider constraint not enforced';
  exception when check_violation then null; end;
  -- Constraint: destination in use cannot be deleted
  begin
    delete from public.destinations where city = 'Madrid';
    raise exception 'destination with trips deleted';
  exception when foreign_key_violation then null; end;
end $$;
reset role;

select 'RLS tests passed' as result;
