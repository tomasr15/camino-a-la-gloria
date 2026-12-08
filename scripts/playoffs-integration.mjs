import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { initialize, nextShot, transition } from '../supabase/functions/_shared/game/engine.ts';
import { bestLineup, clubs, getClub } from '../supabase/functions/_shared/game/data.ts';
import { schedule, table } from '../supabase/functions/_shared/game/competition.ts';
import { createPlayoffs } from '../supabase/functions/_shared/game/playoffs.ts';

// Seed only a newly-created test user's private session in a local database.
const local=JSON.parse(execFileSync(process.execPath,['node_modules/supabase/dist/supabase.js','status','-o','json'],{encoding:'utf8'}));
assert.ok(['localhost','127.0.0.1'].includes(new URL(local.API_URL).hostname));
assert.ok(['localhost','127.0.0.1'].includes(new URL(local.DB_URL).hostname));
const admin=createClient(local.API_URL,local.SERVICE_ROLE_KEY,{auth:{persistSession:false}});
const email=`playoffs-${randomUUID()}@example.invalid`,password=randomUUID()+'!Test8';
const created=await admin.auth.admin.createUser({email,password,email_confirm:true});assert.ifError(created.error);
const client=createClient(local.API_URL,local.ANON_KEY,{auth:{persistSession:false}});
const login=await client.auth.signInWithPassword({email,password});assert.ifError(login.error);
async function call(path,body) {
  const r=await fetch(local.API_URL+'/functions/v1/'+path,{method:body?'POST':'GET',headers:{apikey:local.ANON_KEY,Authorization:'Bearer '+login.data.session.access_token,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  return {status:r.status,body:await r.json()};
}
const career=await call('careers',{managerName:'Prueba de playoffs'});assert.equal(career.status,201);
const init=await call('game',{requestId:randomUUID(),expectedVersion:0,command:{type:'initialize',clubId:clubs[0].id}});assert.equal(init.status,200);
let s=initialize(clubs[0].id,'http-playoffs');
s.results=schedule(s.seed,1).map(f=>({...f,homeGoals:0,awayGoals:0}));
s.clubId=table(s.results,s.seed,1)[0].clubId;s.round=15;createPlayoffs(s);
s=transition(s,{type:'start',season:1,round:15,formation:'4-4-2',tactic:'balanced',lineup:bestLineup(getClub(s.clubId),'4-4-2')});
for(const m of s.pending)for(const shot of m.shots){shot.resolved=true;shot.goal=false;}
const moment=s.pending[0].shots[0];moment.controlled=true;moment.resolved=false;moment.kind='dt';
s=transition(s,{type:'decide',season:1,round:15,eventId:moment.id,quality:50});
const db=new pg.Client({connectionString:local.DB_URL});await db.connect();
try {
  const update=await db.query('update game_private.sessions set state=$1 where career_id=(select id from public.careers where user_id=$2)',[JSON.stringify(s),created.data.user.id]);assert.equal(update.rowCount,1);
  const before=await call('game');assert.equal(before.status,200);assert.ok(before.body.game.match.shootout);
  const event=nextShot(s),command={type:event.kind==='attack'?'shoot':'defend',season:1,round:15,eventId:event.id,direction:'left',precision:80};
  const decision={requestId:randomUUID(),expectedVersion:before.body.version,command};
  const decisions=[decision,{...decision,requestId:randomUUID()}];
  const race=await Promise.all(decisions.map(d=>call('game',d)));
  assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
  const confirmed=race.find(r=>r.status===200).body;
  const replay=await call('game',decisions[race.findIndex(r=>r.status===200)]);
  // The winning receipt is recoverable; rereads never add an attempt.
  assert.equal(replay.status,200);assert.equal(replay.body.replayed,true);
  const reload=await call('game');assert.deepEqual(reload.body.game.match.shootout,confirmed.game.match.shootout);
  assert.equal(reload.body.game.match.shootout.attempts.length,1);
  const stale=await call('game',{requestId:randomUUID(),expectedVersion:reload.body.version,command});assert.equal(stale.status,409);
  const stored=await db.query('select state from game_private.sessions where career_id=(select id from public.careers where user_id=$1)',[created.data.user.id]);
  assert.equal(stored.rows[0].state.pending.find(m=>m.shootout).shootout.attempts.filter(a=>a.resolved).length,1);
  const finished=await call('game',{requestId:randomUUID(),expectedVersion:reload.body.version,command:{type:'auto',season:1,round:15}});
  assert.equal(finished.status,200,JSON.stringify(finished.body));
  const input={season:1,fixtureId:finished.body.game.lastMatch.id};
  const narrative=await call('narrative',input);
  assert.equal(narrative.status,200,JSON.stringify(narrative.body));
  assert.ok(narrative.body.narrative.body.includes('Penales:'));
  assert.ok(narrative.body.narrative.body.includes('avanza a la final.'));
  const again=await call('narrative',input);assert.deepEqual(again.body.narrative,narrative.body.narrative);
  assert.equal((await call('game')).body.version,finished.body.version);
  console.log('PASS: actual local HTTP + PostgreSQL penalty persistence, concurrent version conflict, receipt replay, reload, stale-event rejection and persisted playoff chronicle with penalty winner.');
} finally {await db.end();}
