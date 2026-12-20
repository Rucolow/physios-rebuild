-- 日別集計は従来のまま、送信ごとの値を別に保管する。
alter table public.trainer add column report_guidance text check (length(report_guidance) <= 300);
create table public.player_report_event (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references public.player(id) on delete cascade,
  reported_on date not null,
  recorded_at timestamptz not null default now(),
  pain_score smallint check (pain_score between 0 and 6),
  fatigue smallint check (fatigue between 0 and 6),
  comment text,
  consult boolean not null default false,
  stopped_item uuid,
  exercise_name text,
  sets_done integer check (sets_done between 0 and 999),
  reviewed_at timestamptz,
  legacy boolean not null default false
);
alter table public.player_report_event enable row level security;
revoke all on public.player_report_event from anon, authenticated;
grant select, insert, update, delete on public.player_report_event to service_role;
create index player_event_recent on public.player_report_event(player_id, recorded_at desc);
create index player_event_inbox on public.player_report_event(player_id) where reviewed_at is null and not legacy;

-- 選手単位で直列化し、リンク、日付、メニュー、更新元を保存時に照合する。
create function public.record_player_field(p_player uuid, p_token text, p_day date, p_menu uuid, p_body jsonb)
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
    and r.injury_episode_id=(select id from injury_episode where player_id=p_player and status='active' order by created_at desc limit 1)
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
