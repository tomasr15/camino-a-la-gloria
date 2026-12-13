begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Disposable rows; every assertion, including deletion, is rolled back.
insert into auth.users(id,email) values
  ('30000000-0000-4000-8000-000000000001','delete-a@example.invalid'),
  ('30000000-0000-4000-8000-000000000002','delete-b@example.invalid');
insert into public.careers(id,user_id,dataset_version_id,manager_name) values
  ('30000000-0000-4000-8000-000000000011','30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000008','Delete A'),
  ('30000000-0000-4000-8000-000000000012','30000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000008','Keep B');
insert into game_private.sessions(career_id,version,state) values
  ('30000000-0000-4000-8000-000000000011',1,'{}'),
  ('30000000-0000-4000-8000-000000000012',1,'{}');
insert into game_private.receipts(career_id,request_id,command_hash,command,version,response_view)
values ('30000000-0000-4000-8000-000000000011','30000000-0000-4000-8000-000000000021','fixture','{}',1,'{}');
insert into game_private.match_results(career_id,season,fixture_id,round,home_goals,away_goals,result) values
  ('30000000-0000-4000-8000-000000000011',1,'deletion-test',1,1,0,'{}'),
  ('30000000-0000-4000-8000-000000000012',1,'deletion-test',1,0,1,'{}');
insert into narrative_private.events(career_id,season,fixture_id,entry) values
  ('30000000-0000-4000-8000-000000000011',1,'deletion-test','{}'),
  ('30000000-0000-4000-8000-000000000012',1,'deletion-test','{}');

set local role anon;
select throws_ok($$select public.delete_career('30000000-0000-4000-8000-000000000011')$$,'42501',null,'Anonymous cannot delete a career');
set local role authenticated;
select set_config('request.jwt.claim.sub','',true);
select throws_ok($$select public.delete_career('30000000-0000-4000-8000-000000000011')$$,'42501','UNAUTHORIZED','Missing identity cannot delete a career');
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000001',true);
select is(public.delete_career('30000000-0000-4000-8000-000000000012'),false,'Owner A cannot delete career B');
select throws_ok($$delete from public.careers$$,'42501',null,'Direct table deletion remains forbidden');
select is(public.delete_career('30000000-0000-4000-8000-000000000011'),true,'Owner can delete the selected career');
reset role;
select is((select count(*)::integer from public.careers where id='30000000-0000-4000-8000-000000000011'),0,'Career is gone');
select is((select count(*)::integer from game_private.sessions where career_id='30000000-0000-4000-8000-000000000011'),0,'Saved game is gone');
select is((select count(*)::integer from game_private.receipts where career_id='30000000-0000-4000-8000-000000000011'),0,'Receipts are gone');
select is((select count(*)::integer from game_private.match_results where career_id='30000000-0000-4000-8000-000000000011'),0,'Results are gone');
select is((select count(*)::integer from narrative_private.events where career_id='30000000-0000-4000-8000-000000000011'),0,'Chronicles are gone');
select is((select count(*)::integer from auth.users where id='30000000-0000-4000-8000-000000000001'),1,'Account remains');
select is((select count(*)::integer from public.careers where id='30000000-0000-4000-8000-000000000012'),1,'Other career remains');
select is((select count(*)::integer from game_private.sessions where career_id='30000000-0000-4000-8000-000000000012'),1,'Other saved game remains');
select is((select count(*)::integer from narrative_private.events where career_id='30000000-0000-4000-8000-000000000012'),1,'Other chronicle remains');
set local role authenticated;
select is(public.delete_career('30000000-0000-4000-8000-000000000011'),false,'Retrying a deleted ID is harmless');
select lives_ok($$insert into public.careers(user_id,dataset_version_id,manager_name) values ('30000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000008','Fresh start')$$,'Owner can create a replacement career');
select is(public.delete_career('30000000-0000-4000-8000-000000000011'),false,'An old delete request cannot delete the replacement');
select is((select count(*)::integer from public.careers),1,'Replacement is still visible to its owner');
select * from finish();
rollback;
