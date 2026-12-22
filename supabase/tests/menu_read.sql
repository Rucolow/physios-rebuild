-- Run on a disposable database with migrations through 0014.
begin;
do $$
declare
  owner_id uuid;
  pid uuid;
  token text := gen_random_uuid()::text;
  snapshot jsonb;
  fn text;
begin
  foreach fn in array array['rehab_home(text)', 'rehab_week(uuid,uuid,date)', 'rehab_items(uuid,boolean)'] loop
    if has_function_privilege('anon',fn,'execute')
       or has_function_privilege('authenticated',fn,'execute')
       or not has_function_privilege('service_role',fn,'execute') then
      raise exception 'unexpected privileges for %',fn;
    end if;
  end loop;
  insert into trainer(name,time_zone) values ('test','Pacific/Auckland') returning id into owner_id;
  insert into player(trainer_id,family_name,given_name,share_token,is_fictional)
    values (owner_id,'test','player',token,true) returning id into pid;
  snapshot := rehab_home(token);
  if snapshot #>> '{selected,player_id}' is distinct from pid::text
     or (snapshot #>> '{selected,target_on}')::date is distinct from (now() at time zone 'Pacific/Auckland')::date
     or snapshot->'rx' is distinct from 'null'::jsonb
     or snapshot->'events' is distinct from '[]'::jsonb then
    raise exception 'invalid empty home';
  end if;
  if rehab_week(owner_id,pid,current_date) is distinct from '[]'::jsonb
     or rehab_week(gen_random_uuid(),pid,current_date) is not null then
    raise exception 'weekly menu access mismatch';
  end if;
  update player set share_token=gen_random_uuid()::text where id=pid;
  if rehab_home(token) is not null then raise exception 'revoked link'; end if;
  update player set share_token=token,is_active=false where id=pid;
  if rehab_home(token) is not null or rehab_week(owner_id,pid,current_date) is not null then
    raise exception 'inactive player';
  end if;
end $$;
rollback;
