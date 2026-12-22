-- Every caller locks the player first. A confirmed change takes effect on
-- anchor_on, never on the previous day's completed exercises.
create index if not exists rx_items_order on prescription_item(prescription_id,sort_order);
create index if not exists rx_player_date on prescription(player_id,target_on);
create index if not exists rehab_positions on menu_position(injury_episode_id,anchor_on desc,set_at desc);
create index if not exists rehab_cells on protocol_menu_cell(menu_row_id);
create index if not exists rehab_items on protocol_menu_item(menu_cell_id,sort_order);

create function rehab_target(pid uuid, on_day date) returns uuid
language sql stable set search_path=public,pg_temp as $$
 select e.id from injury_episode e left join lateral (
   select anchor_on,set_at,source_draft_id from menu_position m
   where m.injury_episode_id=e.id and m.anchor_on<=on_day
   order by anchor_on desc,set_at desc,id desc limit 1
 ) p on true
 where e.player_id=pid and e.status='active'
 order by p.anchor_on desc nulls last,p.set_at desc nulls last,
          e.created_at desc,e.id desc limit 1
$$;

-- Count non-Sundays in [first_day,on_day), independent of session timezone.
create function rehab_index(first_day date,on_day date) returns integer
language sql immutable as $$
 select (on_day-first_day)-((on_day-first_day+extract(isodow from first_day)::integer-1)/7)
$$;

-- Equivalent to fill.ts. Compute the A and B allocations once each, then
-- advance the per-heading cursor by the previous A/B occurrences.
create function rehab_pick(rid uuid, grp text, idx integer)
returns table(exid uuid,col text,cat text,ord integer)
language sql stable set search_path=public,pg_temp as $$
 with shelf as materialized (
   select c.id,c.column_label,c.category_label,c.column_order,c.category_order,
     coalesce(r.day_group,'both') dg,coalesce(r.category_type,'general') kind,
     coalesce(r.daily_pick_limit,case when r.category_type='high_intensity' then 2 else 1 end) lim,
     p.daily_volume_target budget, a.ids, cardinality(a.ids) n
   from protocol_menu_cell c join protocol_menu_row w on w.id=c.menu_row_id
   join protocol p on p.id=w.protocol_id
   left join protocol_menu_category_rule r on r.protocol_id=p.id and r.column_key=c.column_key and r.category_key=c.category_key
   cross join lateral (select array_agg(i.exercise_id order by i.sort_order,i.id) ids from protocol_menu_item i where i.menu_cell_id=c.id) a
   where c.menu_row_id=rid and cardinality(a.ids)>0
 ), base as (
   select *,least(lim,n) qty,
     row_number() over(partition by kind order by column_order,category_order,id)::int-1 slot,
     count(*) over(partition by kind)::int slots
   from shelf
 ), extra as (
   select id,count(*)::int more from (
     select id from base cross join lateral generate_series(1,n-qty) step
     where kind='general' and dg='A' order by step,column_order,category_order,id
     limit (select greatest(0,max(budget)-sum(qty) filter(where kind<>'cardio' and dg<>'B')
       - coalesce(max(qty) filter(where kind='cardio' and slot=idx%slots),0)) from base)
   ) distributed group by id
 ), chosen as (
   select b.*,qty+coalesce(more,0) amount,
     case when kind='cardio' then idx/slots when dg='both' then idx else idx/2 end occurrences
   from base b left join extra using(id)
   where dg in ('both',grp) and (kind<>'cardio' or slot=idx%slots)
 )
 select ids[1+(occurrences*amount+k)%n],column_label,category_label,
   row_number() over(order by column_order,category_order,id,k)::int-1
 from chosen cross join lateral generate_series(0,amount-1) k
$$;

create function rehab_ensure(pid uuid,on_day date) returns uuid
language plpgsql set search_path=public,pg_temp as $$
declare
 ep uuid;
 pos menu_position;
 old prescription;
 first_on date;
 rest boolean:=extract(isodow from on_day)=7;
 grp text;
 idx integer;
 rx uuid;
 num integer;
begin
 perform 1 from player where id=pid and is_active for update;
 if not found then return null; end if;
 ep:=rehab_target(pid,on_day);
 select * into pos from menu_position where injury_episode_id=ep and anchor_on<=on_day
   order by anchor_on desc,set_at desc,id desc limit 1;
 if not found then return null; end if;
 select * into old from prescription where injury_episode_id=ep and target_on=on_day;
 if found then
   select count(*) into num from prescription_item where prescription_id=old.id;
   if old.menu_position_id=pos.id and (old.is_rest_day or
      coalesce((old.generation_log->>'count')::int,-1)=num or (num>0 and not coalesce(old.generation_log?'count',false))) then
     return old.id;
   end if;
   if exists(select from prescription_item where prescription_id=old.id and done_at is not null) then
     raise exception '実施済みの種目があります。処方を確認してください。';
   end if;
   delete from prescription where id=old.id;
 end if;
 if not rest then
   select min(anchor_on) into first_on from menu_position where injury_episode_id=ep;
   grp:=case when rehab_index(first_on,on_day)%2=0 then 'A' else 'B' end;
   idx:=rehab_index(pos.anchor_on,on_day);
 end if;
 insert into prescription(player_id,injury_episode_id,target_on,menu_row_id,menu_position_id,is_rest_day,day_group)
 values(pid,ep,on_day,pos.menu_row_id,pos.id,rest,grp) returning id into rx;
 if not rest then
   insert into prescription_item(prescription_id,exercise_id,column_label,category_label,sort_order)
   select rx,exid,col,cat,ord from rehab_pick(pos.menu_row_id,grp,idx);
   get diagnostics num=row_count;
 end if;
 update prescription set generation_log=jsonb_build_object('count',coalesce(num,0),'rest',rest,'workdayIndex',idx) where id=rx;
 return rx;
end $$;

create function rehab_days(p_trainer uuid,p_players uuid[],p_dates date[])
returns table(player_id uuid,target_on date,episode uuid,menu uuid,focus text,starts date,injured date,label text,proto uuid,period_id uuid)
language plpgsql set search_path=public,pg_temp as $$
declare pid uuid; d date;
begin
 for pid in select p.id from player p where p.id=any(p_players) and p.trainer_id=p_trainer and p.is_active order by p.id loop
   foreach d in array p_dates loop
     player_id:=pid;target_on:=d;menu:=rehab_ensure(pid,d);episode:=rehab_target(pid,d);
     select e.label,e.protocol_id,e.injured_on into label,proto,injured from injury_episode e where e.id=episode;
     select min(m.anchor_on) into starts from menu_position m where m.injury_episode_id=episode;
     select r.menu_row_id into period_id from prescription r where r.id=menu;
     select string_agg(distinct regexp_replace(regexp_replace(c.column_label,'^[0-9]+ *',''),'メニュー$',''),'・')||'メイン'
       into focus from prescription r join protocol_menu_cell c on c.menu_row_id=r.menu_row_id
       join protocol_menu_category_rule k on k.protocol_id=proto and k.column_key=c.column_key
       and k.category_key=c.category_key and k.day_group=r.day_group
       where r.id=menu and exists(select from prescription_item i where i.prescription_id=r.id and i.column_label=c.column_label);
     return next;
   end loop;
 end loop;
end $$;

-- Preview runs exactly the same transaction, rolled back inside a subtransaction.
-- Confirmation must match the reviewed player/date/episode/exercises and doses.
create function rehab_digest(tid uuid, answers jsonb, reviewed jsonb default null)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare
 today date;
 tomorrow date;
 d draft;
 a jsonb;
 pid uuid;
 eid uuid;
 proto uuid;
 rowid uuid;
 squad uuid;
 prev team_event;
 eventid uuid;
 chosen uuid[]:='{}';
 confirmed int:=0;
 rejected int:=0;
 remaining int;
 result jsonb;
 menus jsonb;
begin
 select (clock_timestamp() at time zone time_zone)::date into strict today from trainer where id=tid for update;
 tomorrow:=today+1;
 begin
  perform id from player where trainer_id=tid and is_active order by id for update;
  for d in select * from draft where trainer_id=tid and status='pending' and local_date<=today and answers?id::text
    order by case kind when 'injury' then 1 when 'menu_row' then 2 when 'karte' then 3 else 4 end,created_at,seq,id for update loop
   a:=answers->d.id::text;
   if a->>'action'='reject' then
    update draft set status='rejected',answer=a,resolved_at=now() where id=d.id;
    rejected:=rejected+1; continue;
   end if;
   if a->>'action' is distinct from 'confirm' then raise exception '回答を確認してください。'; end if;
   pid:=coalesce((a->>'player_id')::uuid,d.player_id);
   if (pid is null and d.kind<>'schedule') or (pid is not null and not exists(
      select from player where id=pid and trainer_id=tid and is_active)) then raise exception '選手を確認してください。'; end if;
   eid:=(a->>'episode_id')::uuid;
   if eid is not null and not exists(select from injury_episode where id=eid and player_id=pid and status='active') then
     raise exception '負傷が変更されました。選び直してください。';
   end if;
   if d.kind in ('menu_row','karte') and eid is null then
    if (select count(*) from injury_episode where player_id=pid and status='active')>1 then
      raise exception '対象の負傷を選んでください。';
    end if;
    eid:=rehab_target(pid,tomorrow);
   end if;
   if d.kind in ('injury','menu_row') then
    if pid=any(chosen) then raise exception '同じ選手への配信は1件ずつ確定してください。'; end if;
    chosen:=array_append(chosen,pid);
    rowid:=(a->>'menu_row_id')::uuid;
    if d.kind='injury' then
     proto:=(a->>'protocol_id')::uuid;
     insert into injury_episode(player_id,protocol_id,injured_on,label)
     select pid,id,coalesce((a->>'injured_on')::date,(d.payload->>'injured_on')::date,d.local_date),title from protocol where id=proto returning id into eid;
    else
     select protocol_id into proto from injury_episode where id=eid;
    end if;
    if not exists(select from protocol_menu_row where id=rowid and protocol_id=proto) then
      raise exception '負傷と時期の組み合わせを確認してください。';
    end if;
    insert into menu_position(injury_episode_id,menu_row_id,anchor_on,set_by,source_draft_id,set_at)
      values(eid,rowid,tomorrow,tid,d.id,clock_timestamp());
   elsif d.kind='karte' then
    insert into karte_entry(player_id,injury_episode_id,written_on,summary,subjective,objective,assessment,treatment,plan,source_draft_id,confirmed_by)
    values(pid,eid,d.local_date,coalesce(a->>'summary',d.payload->>'summary'),
     case when coalesce(a->>'summary','')='' then d.payload->>'subjective' end,
     case when coalesce(a->>'summary','')='' then d.payload->>'objective' end,
     case when coalesce(a->>'summary','')='' then d.payload->>'assessment' end,
     case when coalesce(a->>'summary','')='' then d.payload->>'treatment' end,
     case when coalesce(a->>'summary','')='' then d.payload->>'plan' end,d.id,tid);
    if (d.payload->>'returned')::boolean and eid is not null then
     if a->>'close_episode' is null then raise exception '復帰の回答を確認してください。'; end if;
     if (a->>'close_episode')::boolean then
      update injury_episode set status='closed',closed_on=d.local_date where id=eid;
      delete from prescription where injury_episode_id=eid and target_on>greatest(today,d.local_date);
     end if;
    end if;
   else
    if (a->>'accept_schedule')::boolean is not true or d.payload->>'kickoff_at' is null then raise exception '試合日時を確認してください。'; end if;
    select team_id into squad from player where id=pid;
    select e.* into prev from team_event e join team t on t.id=e.team_id where t.trainer_id=tid and (squad is null or t.id=squad)
      and e.kind='match' and e.replaced_by is null and e.starts_at>=now() order by e.starts_at limit 1;
    select id into squad from team where trainer_id=tid and (squad is null or id=squad) order by id limit 1;
    if squad is null then raise exception 'チームを確認してください。'; end if;
    insert into team_event(team_id,kind,opponent,home_away,venue,starts_at,note,source)
     values(coalesce(prev.team_id,squad),'match',prev.opponent,prev.home_away,prev.venue,(d.payload->>'kickoff_at')::timestamptz,d.payload->>'schedule_note','voice') returning id into eventid;
    update team_event set replaced_by=eventid where id=prev.id;
   end if;
   update draft set status='confirmed',answer=a,player_id=pid,resolved_at=now() where id=d.id;
   confirmed:=confirmed+1;
  end loop;
  if confirmed+rejected=0 or confirmed+rejected<>(select count(*) from jsonb_object_keys(answers)) then
    raise exception '下書きが変わりました。更新して確認してください。';
  end if;
  for pid in select distinct p.id from player p join injury_episode e on e.player_id=p.id
      where p.trainer_id=tid and p.is_active and e.status='active' loop
    perform rehab_ensure(pid,tomorrow);
    delete from prescription r where r.player_id=pid and r.target_on=tomorrow
      and r.injury_episode_id<>rehab_target(pid,tomorrow) and not exists
        (select from prescription_item i where i.prescription_id=r.id and i.done_at is not null);
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('player',p.id,'name',p.family_name||' '||p.given_name,
    'label',e.label,'injured',e.injured_on,'period',w.period_raw,'rest',r.is_rest_day,
    'episode',coalesce(m.source_draft_id,e.id),'items',coalesce((
      select jsonb_agg(jsonb_build_object('id',x.id,'name',x.name,'sets',x.default_sets_raw,'reps',x.default_reps_raw,
       'load',x.default_load_raw,'rest',x.default_rest_raw) order by i.sort_order)
      from prescription_item i join exercise x on x.id=i.exercise_id where i.prescription_id=r.id),'[]'::jsonb)) order by p.id),'[]'::jsonb)
   into menus from player p join injury_episode e on e.id=rehab_target(p.id,tomorrow)
   left join prescription r on r.injury_episode_id=e.id and r.target_on=tomorrow
   left join menu_position m on m.id=r.menu_position_id left join protocol_menu_row w on w.id=r.menu_row_id
   where p.trainer_id=tid and p.is_active;
  select count(*) into remaining from draft where trainer_id=tid and status='pending' and local_date<=today;
  result:=jsonb_build_object('confirmed',confirmed,'rejected',rejected,'left',remaining,'day',tomorrow,'menus',menus);
  if reviewed is null then raise exception using errcode='PX001'; end if;
  if reviewed<>result then raise exception '内容が変わりました。もう一度確認してください。'; end if;
 exception when sqlstate 'PX001' then return result;
 end;
 return result;
end $$;

revoke execute on function rehab_target(uuid,date),rehab_index(date,date),rehab_pick(uuid,text,int),rehab_ensure(uuid,date),rehab_days(uuid,uuid[],date[]),rehab_digest(uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function rehab_target(uuid,date),rehab_index(date,date),rehab_pick(uuid,text,int),rehab_ensure(uuid,date),rehab_days(uuid,uuid[],date[]),rehab_digest(uuid,jsonb,jsonb) to service_role;
create or replace function public.record_player_field(p_player uuid, p_token text, p_day date, p_menu uuid, p_body jsonb)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  tz text;
  menu uuid;
  previous public.condition_report%rowtype;
  evt public.player_report_event%rowtype;
  item uuid := (p_body->>'itemId')::uuid;
  exercise_label text;
  stamp timestamptz;
begin
  select t.time_zone into tz from player p join trainer t on t.id=p.trainer_id
    where p.id=p_player and p.share_token=p_token and p.is_active for update of p;
  if not found then return '{"error":"link"}'; end if;
  if p_day is distinct from (clock_timestamp() at time zone coalesce(tz,'Europe/Berlin'))::date then
    return '{"error":"date"}';
  end if;
  select r.id into menu from prescription r where r.player_id=p_player and r.target_on=p_day
    and r.injury_episode_id=rehab_target(p_player,p_day)
    for share;
  if menu is distinct from p_menu then return '{"error":"menu"}'; end if;
  if item is not null then
    select e.name into exercise_label from prescription_item i join exercise e on e.id=i.exercise_id
      where i.id=item and i.prescription_id=menu for update of i;
    if not found then return '{"error":"menu"}'; end if;
  end if;
  if p_body ? 'done' then
    if item is null then return '{"error":"menu"}'; end if;
    update prescription_item set done_at=case when (p_body->>'done')::boolean then now() else null end where id=item;
    return '{"ok":true}';
  end if;
  select * into evt from player_report_event where player_id=p_player and id=(p_body->>'requestId')::uuid;
  if found then return jsonb_build_object('ok',true,'revision',evt.recorded_at); end if;
  select * into previous from condition_report where player_id=p_player and reported_on=p_day for update;
  if previous.updated_at is distinct from (p_body->>'revision')::timestamptz then return '{"error":"conflict"}'; end if;
  if previous.id is not null and not exists (select 1 from player_report_event
    where player_id=p_player and reported_on=p_day and recorded_at=previous.updated_at) then
    insert into player_report_event(player_id,reported_on,recorded_at,pain_score,fatigue,comment,legacy)
      values(p_player,p_day,previous.updated_at,previous.pain_score,previous.fatigue,previous.comment,true);
  end if;
  stamp := clock_timestamp();
  if item is not null then update prescription_item set done_at=null where id=item; end if;
  insert into player_report_event(id,player_id,reported_on,recorded_at,pain_score,fatigue,comment,consult,stopped_item,exercise_name,sets_done)
    values((p_body->>'requestId')::uuid,p_player,p_day,stamp,(p_body->>'pain')::smallint,(p_body->>'fatigue')::smallint,
      p_body->>'comment',(p_body->>'consult')::boolean,item,exercise_label,(p_body->>'sets')::integer)
    returning * into evt;
  insert into condition_report(player_id,reported_on,pain_score,fatigue,comment,updated_at)
    values(p_player,p_day,evt.pain_score,evt.fatigue,evt.comment,stamp)
    on conflict (player_id,reported_on) do update set pain_score=excluded.pain_score,fatigue=excluded.fatigue,
      comment=excluded.comment,updated_at=excluded.updated_at;
  return jsonb_build_object('ok',true,'revision',stamp);
end;
$$;
revoke execute on function public.record_player_field(uuid,text,date,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.record_player_field(uuid,text,date,uuid,jsonb) to service_role;
