-- Run against a disposable database after the migrations. No clinical data required.
begin;
do $$
declare
 t uuid;
 p uuid;
 proto uuid:=gen_random_uuid();
 row1 uuid:=gen_random_uuid();
 row2 uuid:=gen_random_uuid();
 cell uuid:=gen_random_uuid();
 move uuid:=gen_random_uuid();
 d uuid;
 bad uuid;
 ans jsonb;
 plan jsonb;
 ep uuid;
 other uuid;
 rx uuid;
begin
 assert rehab_index(date '2026-12-27',date '2026-12-28')=0;
 assert rehab_index(date '2026-12-29',date '2027-01-04')=5;
 insert into trainer(name) values ('QA') returning id into t;
 insert into player(trainer_id,family_name,given_name,share_token,is_fictional)
   values(t,'TEST','Player',gen_random_uuid()::text,true) returning id into p;
 insert into protocol(id,title,injury_key,daily_volume_target) values(proto,'test','test',16);
 insert into protocol_menu_row(id,protocol_id,row_index,period_raw) values(row1,proto,1,'1'),(row2,proto,2,'2');
 insert into protocol_menu_cell(id,menu_row_id,column_key,column_label,column_order,category_key,category_label,category_order)
   values(cell,row1,'a','a',1,'b','b',1);
 insert into exercise(id,name) values(move,'test');
 insert into protocol_menu_item(id,menu_cell_id,exercise_id,sort_order) values(gen_random_uuid(),cell,move,1);
 insert into draft(trainer_id,local_date,kind,player_id,payload) values(t,current_date-1,'injury',p,'{}') returning id into d;
 ans:=jsonb_build_object(d,jsonb_build_object('action','confirm','protocol_id',proto,'menu_row_id',row1));
 plan:=rehab_digest(t,ans);
 assert not exists(select from injury_episode where player_id=p);
 begin
   perform rehab_digest(t,ans,'{}');
   raise exception using errcode='ZX001';
 exception when sqlstate 'P0001' then
   assert not exists(select from injury_episode where player_id=p);
 end;
 perform rehab_digest(t,ans,plan);
 select id into strict ep from injury_episode where player_id=p;
 insert into injury_episode(player_id,protocol_id,injured_on,label) values(p,proto,current_date,'second') returning id into other;
 insert into menu_position(injury_episode_id,menu_row_id,anchor_on,set_at)
   values(other,row1,'2099-01-01',now()),(other,row2,'2099-01-02',now());
 assert rehab_target(p,date '2099-01-01')=other;
 rx:=rehab_ensure(p,date '2099-01-01');
 assert exists(select from prescription_item where prescription_id=rx);
 update prescription_item set done_at=now() where prescription_id=rx;
 assert rehab_ensure(p,date '2099-01-01')=rx;
 assert exists(select from prescription_item where prescription_id=rx and done_at is not null);
 rx:=rehab_ensure(p,date '2099-01-02');
 assert exists(select from prescription where id=rx and menu_row_id=row2);
 assert not exists(select from prescription_item where prescription_id=rx);
 insert into draft(trainer_id,local_date,kind,player_id,payload) values(t,current_date-1,'menu_row',p,'{}') returning id into bad;
 ans:=jsonb_build_object(bad,jsonb_build_object('action','confirm','menu_row_id',row1));
 begin
   perform rehab_digest(t,ans);
   raise exception using errcode='ZX001';
 exception when sqlstate 'P0001' then
   assert exists(select from draft where id=bad and status='pending');
 end;
end $$;
rollback;
