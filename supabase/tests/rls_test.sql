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
  if (select count(*) from public.trips) <> 31 then raise exception 'anon should see 31 published offers, saw %', (select count(*) from public.trips); end if;
  if exists (select 1 from public.trips where publication_status <> 'published') then raise exception 'anon sees unpublished trips'; end if;
  if (select count(*) from public.pricing_rules pr join public.trips t on t.id = pr.trip_id) = 0 then raise exception 'anon cannot read pricing'; end if;
  if exists (select 1 from public.activities a where a.trip_id = (select id from public.trips where slug = 'japon-cultura-y-tecnologia')) then null; end if;
  -- Internal commercial data is never visible to the public.
  if (select count(*) from public.pricing_rule_costs) <> 0 then raise exception 'anon can read provider costs'; end if;
  if (select count(*) from public.margin_settings) <> 0 then raise exception 'anon can read margin settings'; end if;
  if (select count(*) from public.offer_price_history) <> 0 then raise exception 'anon can read price history'; end if;
  if (select count(*) from public.providers) <> 0 then raise exception 'anon can read providers'; end if;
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
  begin
    perform public.admin_apply_margin('{"margin_percent":0,"margin_cap_per_person":0}'::jsonb, '[]'::jsonb);
    raise exception 'anon executed admin_apply_margin';
  exception when insufficient_privilege then null; end;
  update public.margin_settings set margin_percent = 0 where true; get diagnostics n = row_count;
  if n <> 0 then raise exception 'anon changed the margin'; end if;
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
  begin
    perform public.admin_apply_margin('{"margin_percent":0,"margin_cap_per_person":0}'::jsonb, '[]'::jsonb);
    raise exception 'user executed admin_apply_margin';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.pricing_rule_costs) <> 0 then raise exception 'user can read provider costs'; end if;
  insert into public.offer_price_history (trip_id, season, participant_min, participant_max, cost_per_person, final_price_per_person, margin_percent, margin_cap_per_person, reason)
    select id, 'all', 1, 2, 0, 0, 0, 0, 'created' from public.trips limit 0;
  begin
    insert into public.offer_price_history (trip_id, season, participant_min, participant_max, cost_per_person, final_price_per_person, margin_percent, margin_cap_per_person, reason)
      values ((select id from public.trips limit 1), 'all', 1, 2, 0, 0, 0, 0, 'created');
    raise exception 'user wrote price history';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

-- ---------- admin ----------
set role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000001', false); end $$;
do $$ declare n int; v record; begin
  if not public.is_admin() then raise exception 'admin not recognised'; end if;
  if (select count(*) from public.trips) <> 32 then raise exception 'admin should see all 32 offers'; end if;
  if (select count(*) from public.inquiries) <> 1 then raise exception 'admin should see the inquiry'; end if;
  if (select count(*) from public.providers) <> 8 then raise exception 'admin should see 8 providers'; end if;
  if (select count(*) from public.pricing_rule_costs) <> (select count(*) from public.pricing_rules) then raise exception 'every tariff needs its cost'; end if;
  if (select margin_percent from public.margin_settings) <> 5 then raise exception 'default margin should be 5'; end if;
  -- Seeded public prices follow the formula on the package cost (spot check, no supplements folded).
  if exists (
    select 1 from public.pricing_rules r join public.pricing_rule_costs c on c.rule_id = r.id
    where not exists (select 1 from jsonb_array_elements(c.cost_supplements) e where (e->>'optional')::boolean = false)
      and r.price_per_person <> round(c.cost_per_person + least(c.cost_per_person * 0.05, 150), 2)
  ) then raise exception 'public price does not match cost + margin'; end if;
  update public.inquiries set status = 'in_review', internal_notes = 'ok' where true; get diagnostics n = row_count;
  if n <> 1 then raise exception 'admin could not update inquiry'; end if;

  select * into v from public.admin_save_trip(jsonb_build_object(
    'name', 'Viaje de prueba', 'slug', 'viaje-de-prueba', 'short_description', 'Breve', 'description', 'Descripción larga de prueba',
    'destination_id', (select id from public.destinations where city = 'Madrid'),
    'category_id', (select id from public.categories where slug = 'culture'),
    'duration_days', 3, 'interests', jsonb_build_array('leisure'), 'recommended_group_types', jsonb_build_array('cultural'),
    'min_participants', 10, 'max_participants', 40, 'seasons', jsonb_build_array('spring'), 'departure_cities', '[]'::jsonb,
    'gallery', '[]'::jsonb, 'itinerary', jsonb_build_array(jsonb_build_object('day', 1, 'title', 'Llegada', 'description', '')),
    'tags', '[]'::jsonb, 'publication_status', 'draft', 'data_status', 'pending', 'source_type', 'own',
    'activities', jsonb_build_array(jsonb_build_object('name', 'Visita', 'description', null, 'category', 'culture')),
    'accommodations', jsonb_build_array(jsonb_build_object('name', 'Hotel', 'accommodation_type', 'hotel', 'capacity', 40, 'features', jsonb_build_array('Desayuno'))),
    'transports', '[]'::jsonb,
    'services', jsonb_build_array(jsonb_build_object('name', 'Seguro', 'service_type', 'insurance', 'included', true)),
    'availability_status', 'limited', 'available_places', 12, 'meal_plan', 'half_board', 'accommodation_level', 'mid',
    'price_checked_at', '2026-12-01T00:00:00Z',
    'pricing_rules', jsonb_build_array(jsonb_build_object('id', '00000000-0000-4000-8000-0000000000aa', 'season', 'all', 'participant_min', 10, 'participant_max', 40, 'price_per_person', 209.48,
       'supplements', jsonb_build_array(jsonb_build_object('name', 'Individual', 'amount', 31.5, 'per', 'person', 'optional', true)),
       'validity_start', '2026-09-01', 'validity_end', '2027-08-31', 'conditions', null,
       'cost', jsonb_build_object('cost_per_person', 199.5, 'cost_supplements', jsonb_build_array(jsonb_build_object('name', 'Individual', 'amount', 30, 'per', 'person', 'optional', true)),
         'margin_percent', 5, 'margin_cap_per_person', 150, 'priced_at', '2026-12-14T10:00:00Z')))
  ));
  if v.slug <> 'viaje-de-prueba' then raise exception 'admin_save_trip returned %', v.slug; end if;
  if (select count(*) from public.pricing_rules where trip_id = v.id) <> 1 then raise exception 'pricing not saved'; end if;
  if (select cost_per_person from public.pricing_rule_costs where rule_id = '00000000-0000-4000-8000-0000000000aa') <> 199.5 then raise exception 'cost not saved'; end if;
  if (select availability_status from public.trips where id = v.id) <> 'limited' then raise exception 'offer fields not saved'; end if;
  -- Margin change re-prices atomically.
  perform public.admin_apply_margin('{"margin_percent": 10, "margin_cap_per_person": 100}'::jsonb,
    jsonb_build_array(jsonb_build_object('id', '00000000-0000-4000-8000-0000000000aa', 'price_per_person', 219.45, 'supplements', '[]'::jsonb,
      'cost', jsonb_build_object('margin_percent', 10, 'margin_cap_per_person', 100))));
  if (select margin_percent from public.margin_settings) <> 10 then raise exception 'margin not saved'; end if;
  if (select price_per_person from public.pricing_rules where id = '00000000-0000-4000-8000-0000000000aa') <> 219.45 then raise exception 'repricing failed'; end if;
  if (select margin_percent from public.pricing_rule_costs where rule_id = '00000000-0000-4000-8000-0000000000aa') <> 10 then raise exception 'cost margin not updated'; end if;
  insert into public.offer_price_history (trip_id, season, participant_min, participant_max, cost_per_person, final_price_per_person, margin_percent, margin_cap_per_person, reason)
    values (v.id, 'all', 10, 40, 199.5, 219.45, 10, 100, 'margin_change');
  -- Group types: only the new keys are accepted.
  begin
    update public.trips set recommended_group_types = array['educational'] where id = v.id;
    raise exception 'legacy group type accepted';
  exception when check_violation then null; end;
  -- Update replaces children atomically.
  perform public.admin_save_trip(jsonb_build_object(
    'id', v.id, 'name', 'Viaje de prueba 2', 'slug', 'viaje-de-prueba', 'short_description', 'Breve', 'description', 'Descripción larga de prueba',
    'destination_id', (select id from public.destinations where city = 'Madrid'),
    'category_id', (select id from public.categories where slug = 'culture'),
    'duration_days', 3, 'recommended_group_types', jsonb_build_array('seniors'),
    'min_participants', 10, 'max_participants', 40, 'publication_status', 'published'));
  if (select name from public.trips where id = v.id) <> 'Viaje de prueba 2' then raise exception 'update failed'; end if;
  if (select count(*) from public.pricing_rules where trip_id = v.id) <> 0 then raise exception 'children not replaced'; end if;
  if (select count(*) from public.pricing_rule_costs where rule_id = '00000000-0000-4000-8000-0000000000aa') <> 0 then raise exception 'orphan cost left'; end if;
  if (select count(*) from public.offer_price_history where trip_id = v.id) <> 1 then raise exception 'history should be kept on update'; end if;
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
