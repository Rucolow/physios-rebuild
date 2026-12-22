begin;
do $$
declare
  owner_id uuid;
  uid uuid := gen_random_uuid();
  pid uuid;
  snapshot jsonb;
  fn text := 'trainer_detail(uuid,uuid,boolean)';
begin
  if has_function_privilege('anon',fn,'execute') or has_function_privilege('authenticated',fn,'execute')
     or not has_function_privilege('service_role',fn,'execute') then
    raise exception 'unexpected privileges';
  end if;
  insert into trainer(name,auth_user_id,time_zone) values ('test',uid,'Pacific/Auckland') returning id into owner_id;
  insert into player(trainer_id,family_name,given_name,share_token,is_fictional)
    values(owner_id,'QA','Test',gen_random_uuid()::text,true) returning id into pid;
  insert into team(trainer_id,name) values(owner_id,'QA');
  insert into watch_period(player_id,added_by) values(pid,owner_id);
  snapshot := trainer_detail(uid,pid,true);
  if snapshot->>'id' is distinct from pid::text or snapshot->'menus' is distinct from 'null'::jsonb
     or snapshot->'watching' is distinct from 'true'::jsonb or snapshot->'teams' is distinct from '["QA"]'::jsonb
     or (snapshot->>'today')::date is distinct from (now() at time zone 'Pacific/Auckland')::date then
    raise exception 'invalid trainer snapshot';
  end if;
  if trainer_detail(gen_random_uuid(),pid,true) is not null or trainer_detail(null,pid,false) is not null then
    raise exception 'wrong owner';
  end if;
  update player set is_active=false where id=pid;
  if trainer_detail(uid,pid,true) is not null then raise exception 'inactive player'; end if;
end $$;
rollback;
