-- Same rehab_days selector and locks as the write path. No shared result cache.
create function rehab_items(p_menu uuid, p_staff boolean) returns jsonb
language sql stable set search_path=public,pg_temp as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',i.id,'column_label',i.column_label,'category_label',i.category_label,
   'done_at',i.done_at,'sort_order',i.sort_order,
   'exercise',jsonb_build_object(
     'name',e.name,'start_position',e.start_position,'movement',e.movement,
     'focus_points',e.focus_points,'default_sets_raw',e.default_sets_raw,
     'default_reps_raw',e.default_reps_raw,'default_rest_raw',e.default_rest_raw,
     'default_load_raw',e.default_load_raw,'video_url',e.video_url
   ) || case when p_staff then jsonb_build_object('trainer_note',e.trainer_note) else '{}'::jsonb end
 ) order by i.sort_order),'[]'::jsonb)
 from prescription_item i join exercise e on e.id=i.exercise_id where i.prescription_id=p_menu
$$;

create function rehab_home(p_token text) returns jsonb
language plpgsql set search_path=public,pg_temp as $$
declare p record; d date; s record;
begin
 select a.id,a.trainer_id,a.family_name,a.given_name,t.time_zone,t.report_guidance into p
 from player a join trainer t on t.id=a.trainer_id
 where a.share_token=p_token and a.is_active for update of a;
 if not found then return null; end if;
 d := (now() at time zone p.time_zone)::date;
 select * into strict s from rehab_days(p.trainer_id,array[p.id],array[d]);
 return jsonb_build_object(
   'name',p.family_name||' '||p.given_name,'guidance',p.report_guidance,'selected',to_jsonb(s),
   'rx',(select jsonb_build_object('id',r.id,'is_rest_day',r.is_rest_day,'items',rehab_items(r.id,false),
     'period',m.period_raw) from prescription r join protocol_menu_row m on m.id=r.menu_row_id
     where r.id=s.menu and r.player_id=p.id),
   'rows',array(select jsonb_build_object('id',m.id,'period_raw',m.period_raw)
     from protocol_menu_row m where m.protocol_id=s.proto order by m.row_index),
   'cond',(select jsonb_build_object('pain_score',c.pain_score,'fatigue',c.fatigue,'comment',c.comment,
     'updated_at',c.updated_at) from condition_report c where c.player_id=p.id and c.reported_on=d),
   'events',array(select jsonb_build_object('reviewed_at',v.reviewed_at,'stopped_item',v.stopped_item)
     from player_report_event v where v.player_id=p.id and v.reported_on=d order by v.recorded_at desc),
   'eps',array(select jsonb_build_object('id',e.id,'player_id',e.player_id,'injured_on',e.injured_on,
     'label',e.label,'protocol_id',e.protocol_id,'hint',(
       select m.week_hint from menu_position x join protocol_menu_row m on m.id=x.menu_row_id
       where x.injury_episode_id=e.id and x.anchor_on<=d order by x.anchor_on desc,x.set_at desc,x.id desc limit 1))
     from injury_episode e where e.player_id=p.id and e.status='active'),
   'steps',array(select jsonb_build_object('protocol_id',u.protocol_id,'unlock_week',u.unlock_week,
     'condition_raw',u.condition_raw,'step',jsonb_build_object('name',t.name,'sort_order',t.sort_order))
     from protocol_team_unlock u join team_step t on t.id=u.team_step_id where u.protocol_id in
     (select protocol_id from injury_episode where player_id=p.id and status='active'))
 );
end $$;

create function rehab_week(p_trainer uuid,p_player uuid,p_today date) returns jsonb
language plpgsql set search_path=public,pg_temp as $$
declare menus uuid[]; focuses text[];
begin
 select array_agg(menu order by target_on),array_agg(focus order by target_on) into menus,focuses
 from rehab_days(p_trainer,array[p_player],array[p_today,p_today+1]);
 if menus is null then return null; end if;
 return (select coalesce(jsonb_agg(jsonb_build_object('target_on',r.target_on,
   'injury_episode_id',e.id,'period',m.period_raw,'day_group',r.day_group,'is_rest_day',r.is_rest_day,
   'focus',focuses[array_position(menus,r.id)],'items',rehab_items(r.id,true)) order by r.target_on),'[]'::jsonb)
   from prescription r join injury_episode e on e.id=r.injury_episode_id
   join protocol_menu_row m on m.id=r.menu_row_id
   where r.player_id=p_player and e.player_id=p_player and e.status='active'
     and r.target_on between date_trunc('week',p_today::timestamp)::date and p_today+1
     and (r.target_on<p_today or r.id=any(menus)));
end $$;

revoke execute on function rehab_items(uuid,boolean),rehab_home(text),rehab_week(uuid,uuid,date) from public,anon,authenticated;
grant execute on function rehab_items(uuid,boolean),rehab_home(text),rehab_week(uuid,uuid,date) to service_role;
