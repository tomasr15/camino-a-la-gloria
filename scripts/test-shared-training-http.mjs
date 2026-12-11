import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { clubs } from '../supabase/functions/_shared/game/data.ts';
const local=JSON.parse(execFileSync(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json'],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
assert.ok(['127.0.0.1','localhost'].includes(new URL(local.API_URL).hostname),'Local Supabase only');
const admin=createClient(local.API_URL,local.SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
let userId;
try {
 const email='shared-training-'+randomUUID()+'@example.invalid', password=randomUUID()+'!Test8';
 const created=await admin.auth.admin.createUser({email,password,email_confirm:true});assert.ifError(created.error);userId=created.data.user.id;
 const client=createClient(local.API_URL,local.ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
 const login=await client.auth.signInWithPassword({email,password});assert.ifError(login.error);
 const token=login.data.session.access_token;
 async function call(path,body){const r=await fetch(local.API_URL+'/functions/v1/'+path,{method:body?'POST':'GET',headers:{apikey:local.ANON_KEY,Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json()};}
 assert.equal((await call('careers',{managerName:'Prueba entrenamiento compartido'})).status,201);
 const initialized=await call('game',{requestId:randomUUID(),expectedVersion:0,command:{type:'initialize',clubId:clubs[0].id}});assert.equal(initialized.status,200);
 const club=clubs[0],ids=club.players.filter(p=>p.position!=='GK').slice(0,2).map(p=>p.id);
 const body=playerIds=>({requestId:randomUUID(),expectedVersion:1,command:{type:'train',season:1,round:1,playerIds,scores:[90,90,90,90,90]}});
 for(const group of [[ids[0],'unknown'],club.players.filter(p=>p.position==='GK').map(p=>p.id)]){
  const rejected=await call('game',body(group));assert.equal(rejected.status,400,JSON.stringify(rejected.body));
  const untouched=await call('game');assert.equal(untouched.body.version,1);assert.deepEqual(untouched.body.game.training,{});
 }
 const decision=body(ids),saved=await call('game',decision);assert.equal(saved.status,200,JSON.stringify(saved.body));
 assert.equal(saved.body.version,2);assert.deepEqual(saved.body.game.training,Object.fromEntries(ids.map(id=>[id,'fit'])));
 const replay=await call('game',decision);assert.equal(replay.status,200);assert.equal(replay.body.replayed,true);assert.equal(replay.body.version,2);
 const persisted=await call('game');assert.deepEqual(persisted.body.game.training,saved.body.game.training);
 console.log('PASS local Supabase HTTP: atomic group validation, both outcomes persisted, one version increment, idempotent retry and reload');
} finally {
 if(userId){
  assert.ok(['127.0.0.1','localhost'].includes(new URL(local.DB_URL).hostname));
  const db=new pg.Client({connectionString:local.DB_URL});await db.connect();
  try {
   await db.query('begin');
   for(const table of ['narrative_private.events','game_private.receipts','game_private.match_results','game_private.sessions'])await db.query('delete from '+table+' where career_id in (select id from public.careers where user_id=$1)',[userId]);
   await db.query('delete from public.careers where user_id=$1',[userId]);await db.query('commit');
  }catch(error){await db.query('rollback');throw error;}finally{await db.end();}
  const removed=await admin.auth.admin.deleteUser(userId);assert.ifError(removed.error);
 }

}
