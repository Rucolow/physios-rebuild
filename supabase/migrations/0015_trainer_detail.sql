-- The caller passes only the server-verified auth user. Never accept a trainer
-- id from the browser. Check ownership before reading or generating any menu.
create function trainer_detail(p_user uuid, p_player uuid, p_week boolean)
returns jsonb language plpgsql set search_path=public,pg_temp as $$
declare
  p record;
  d date;
  menus jsonb;
begin
  select a.id,a.trainer_id,a.family_name,a.given_name,a.aliases,a.team,a.team_id,
         a.share_token,a.is_fictional,t.time_zone
  into p from player a join trainer t on t.id=a.trainer_id
  where a.id=p_player and a.is_active and t.auth_user_id=p_user;
  if not found then return null; end if;
  d := (now() at time zone p.time_zone)::date;

  if p_week and exists(select 1 from injury_episode where player_id=p.id and status='active') then
    menus := rehab_week(p.trainer_id,p.id,d);
    if menus is null then return null; end if;
  end if;

  return to_jsonb(p) || jsonb_build_object(
    'today',d, 'menus',menus,
    'teams',array(select name from team where trainer_id=p.trainer_id order by sort_order,created_at),
    'watching',exists(select 1 from watch_period where player_id=p.id and released_at is null),
    'past',array(select jsonb_build_object('id',id,'label',label,'injuredOn',injured_on,'closedOn',closed_on)
      from injury_episode where player_id=p.id and status='closed' order by injured_on desc),
    'episodes',array(select jsonb_build_object(
      'id',e.id,'player_id',e.player_id,'label',e.label,'injured_on',e.injured_on,
      'protocol_id',e.protocol_id,'created_at',e.created_at,'hint',(
        select m.week_hint from menu_position x join protocol_menu_row m on m.id=x.menu_row_id
        where x.injury_episode_id=e.id and x.anchor_on<=d
        order by x.anchor_on desc,x.set_at desc,x.id desc limit 1))
      from injury_episode e where e.player_id=p.id and e.status='active'),
    'steps',array(select jsonb_build_object('protocol_id',u.protocol_id,'unlock_week',u.unlock_week,
      'condition_raw',u.condition_raw,'step',jsonb_build_object('name',t.name,'sort_order',t.sort_order))
      from protocol_team_unlock u join team_step t on t.id=u.team_step_id where u.protocol_id in
      (select protocol_id from injury_episode where player_id=p.id and status='active'))
  );
end $$;
revoke execute on function trainer_detail(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function trainer_detail(uuid,uuid,boolean) to service_role;
