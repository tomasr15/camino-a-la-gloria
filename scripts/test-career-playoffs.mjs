import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { initialize, nextShot, publicView, transition } from '../supabase/functions/_shared/game/engine.ts';
import { bestLineup, clubs, getClub } from '../supabase/functions/_shared/game/data.ts';
import { schedule, table } from '../supabase/functions/_shared/game/competition.ts';
import { buildFallbackNarrative } from '../supabase/functions/_shared/narrative.ts';
import { contextFromResult } from '../supabase/functions/_shared/narrative/handler.ts';
import { createPlayoffs } from '../supabase/functions/_shared/game/playoffs.ts';

const base=process.env.CAREER_BASE_URL ?? 'http://localhost:3100';
const api=process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://demo.supabase.co';
const browser=await chromium.launch({headless:true,...(process.env.EDGE_EXECUTABLE ? {executablePath:process.env.EDGE_EXECUTABLE} : {})});
const page=await browser.newPage({viewport:{width:1440,height:900}}), errors=[];
page.on('pageerror',e=>errors.push(e.message));
const start=s=>transition(s,{type:'start',season:s.season,round:s.round,formation:'4-4-2',tactic:'balanced',lineup:bestLineup(getClub(s.clubId),'4-4-2')});
const auto=s=>transition(s,{type:'auto',season:s.season,round:s.round});
function league(seed,rank=1) {
  const s=initialize(clubs[0].id,seed);
  s.results=schedule(seed,1).map(f=>({...f,homeGoals:0,awayGoals:0}));
  s.clubId=table(s.results,seed,1)[rank-1].clubId;
  s.round=15;createPlayoffs(s);return s;
}
function penalties(seed) {
  let s=start(league(seed));
  for(const m of s.pending) for(const shot of m.shots) {shot.resolved=true;shot.goal=false;}
  const moment=s.pending[0].shots[0];moment.resolved=false;moment.controlled=true;moment.kind='dt';
  s=transition(s,{type:'decide',season:1,round:15,eventId:moment.id,quality:50});return s;
}
let state=league('browser-cup'),version=1;
const receipts=new Map(),commands=[],narrativeCalls=[];
let delayed=false;
const session={access_token:'test-token',refresh_token:'test-refresh',expires_at:4102444800,expires_in:3600,token_type:'bearer',user:{id:'playoffs-browser',aud:'authenticated',role:'authenticated',email:'test@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-01-01T00:00:00Z'}};
await page.addInitScript(({api,session})=>localStorage.setItem('sb-'+new URL(api).hostname.split('.')[0]+'-auth-token',JSON.stringify(session)),{api,session});
await page.route(api+'/**',async route=>{
  const req=route.request(),url=req.url();
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET, POST, OPTIONS','content-type':'application/json'};
  const reply=(data,status=200)=>route.fulfill({status,headers,body:JSON.stringify(data)});
  if(req.method()==='OPTIONS') return reply({});
  if(delayed && req.method()==='GET') await new Promise(resolve=>setTimeout(resolve,250));
  if(url.includes('/functions/v1/narrative')) {
    const input=req.postDataJSON();narrativeCalls.push(input);const result=state.playoffs.results.find(r=>r.id===input.fixtureId);
    if(!result) return reply({error:'RESULT_NOT_FOUND'},404);
    return reply({source:'fallback',reason:'test',narrative:buildFallbackNarrative(contextFromResult('playoffs-browser/'+input.season+'/'+input.fixtureId,result,id=>clubs.find(c=>c.id===id).name))});
  }
  if(url.includes('/functions/v1/careers')) return reply({careers:[{id:'playoffs-browser',manager_name:'Tomás',reputation:state.reputation,created_at:'2026-01-01'}]});
  if(url.includes('/functions/v1/game')) {
    if(req.method()==='GET') return reply({version,game:publicView(state),clubs,isSynthetic:false});
    const body=req.postDataJSON();commands.push(body.command);
    if(receipts.has(body.requestId)) return reply(receipts.get(body.requestId));
    if(body.expectedVersion!==version) return reply({error:'STALE_VERSION'},409);
    try { state=transition(state,body.command);version++;const receipt={version,game:publicView(state)};receipts.set(body.requestId,receipt);return reply(receipt); }
    catch(error) {return reply({error:error.message},409);}
  }
  return reply(session);
});
mkdirSync('tmp/playoffs',{recursive:true});
async function dashboard() {
  await page.goto(base+'/carrera');
  const load=page.getByRole('button',{name:'Cargar mi carrera',exact:true});
  await load.click();
  await page.getByRole('navigation',{name:'Modo Carrera'}).waitFor();
}
try {
  await dashboard();
  await page.getByRole('region',{name:'Cuadro de playoffs'}).waitFor();
  assert.equal(await page.locator('main[data-career-theme="title"]').count(),1);
  const bracket=page.getByRole('region',{name:'Cuadro de playoffs'});
  assert.equal(await bracket.getByLabel(/^Semifinalista:/).count(),4);
  assert.equal(await bracket.getByLabel(/^Finalista:/).count(),2);
  assert.equal(await bracket.locator('svg[aria-hidden] path[data-active]').count(),6);
  assert.equal(await page.getByRole('button',{name:/Ver temporada completa/}).count(),0);
  for(const tab of ['Equipo','Tabla','Calendario','Ajustes','Central']) {
    await page.getByRole('button',{name:tab,exact:true}).click();
    assert.equal(await page.locator('main[data-career-theme="title"]').count(),1);
    assert.equal(await page.locator('main').evaluate(e=>getComputedStyle(e).getPropertyValue('--lime').trim()),'#e6c66b');
  }
  assert.ok(await page.locator('main').evaluate(e=>getComputedStyle(e).backgroundImage.includes('8, 8, 8')),'Dark title background');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow');
  assert.ok(await page.getByRole('region',{name:'Cuadro de playoffs'}).locator('img').evaluateAll(imgs=>imgs.every(img=>img.getBoundingClientRect().width<=48 && img.getBoundingClientRect().height<=48)),'Bracket crests fit their responsive containers');
  await page.screenshot({path:'tmp/playoffs/central-1440.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No mobile overflow');
  await page.screenshot({path:'tmp/playoffs/central-390.png',fullPage:true});
  await page.setViewportSize({width:1440,height:900});
  await page.getByRole('button',{name:/^Jugar partido/}).click();
  await page.getByRole('button',{name:'Empezar partido',exact:true}).waitFor();
  await page.getByRole('button',{name:'Empezar partido',exact:true}).click();
  await page.getByText('SEMIFINAL · CANCHA NEUTRAL',{exact:true}).waitFor();
  assert.ok(commands.some(c=>c.type==='start'&&c.round===15),'Starts the real semifinal command');

  // Force the regulation draw in the server fixture, then play two actual minigames.
  for(let i=0;i<100;i++) {state=penalties('browser-tanda'+i);if(nextShot(state).kind==='attack') break;}
  version++;await page.goto(base+'/carrera/partido');
  await page.getByRole('heading',{name:'Penal decisivo',exact:true}).waitFor();
  const before=commands.length;
  await page.getByRole('button',{name:'Empezar ▸',exact:true}).click();
  await page.getByRole('button',{name:/Palo izquierdo/}).click();
  await page.getByRole('button',{name:'¡Patear!',exact:true}).click();
  await page.getByRole('button',{name:'Seguir el partido ▸',exact:true}).waitFor();
  assert.equal(state.pending.find(m=>m.shootout)?.shootout.attempts.filter(s=>s.resolved).length,1);
  assert.ok(commands.slice(before).some(c=>c.type==='shoot'),'Confirms an actual kick');
  const saved=structuredClone(publicView(state).match.shootout);
  await page.reload();
  await page.getByRole('heading',{name:'Atajar el penal',exact:true}).waitFor();
  assert.deepEqual(publicView(state).match.shootout,saved,'Reload preserves confirmed attempt');
  await page.getByRole('button',{name:'Empezar ▸',exact:true}).click();
  await page.getByRole('button',{name:/Izquierda|izquierda/}).first().click();
  await page.getByRole('button',{name:/Estirar|estirar/}).click();
  await page.getByRole('button',{name:'Seguir el partido ▸',exact:true}).waitFor();
  assert.ok(commands.some(c=>c.type==='defend'),'Confirms an actual save attempt');
  await page.screenshot({path:'tmp/playoffs/penalties.png',fullPage:true});

  // The server can finish the knockout at the last interactive chance, before the visible 90 minutes.
  let lastAttack;
  for(let i=0;i<100;i++) {
    state=start(league('early-defeat'+i));const own=state.pending.find(m=>m.home===state.clubId||m.away===state.clubId);
    lastAttack=own.shots.find(s=>s.clubId===state.clubId && s.kind==='attack');
    if(lastAttack && own.shots.some(s=>s.clubId!==state.clubId && s.kind!=='dt')) break;
  }
  assert.ok(lastAttack);version++;
  for(const m of state.pending) for(const shot of m.shots) {shot.resolved=true;shot.goal=shot.kind!=='dt' && shot.clubId!==state.clubId;shot.minute=Math.min(shot.minute,60);}
  lastAttack.resolved=false;lastAttack.controlled=true;lastAttack.goal=null;lastAttack.minute=65;lastAttack.roll=1;lastAttack.minigame='timing';
  await page.goto(base+'/carrera/partido');
  await page.getByRole('heading',{name:'Timing de pegada',exact:true}).waitFor();
  await page.getByRole('button',{name:'Empezar ▸',exact:true}).click();
  await page.getByRole('button',{name:/Palo izquierdo/}).click();
  await page.getByRole('button',{name:'¡Patear!',exact:true}).click();
  await page.getByRole('button',{name:'Seguir el partido ▸',exact:true}).waitFor();
  assert.equal(state.phase,'finished');assert.equal(publicView(state).playoffTheme,false);
  assert.equal(await page.locator('main[data-career-theme="title"]').count(),1,'The last minigame keeps the knockout theme before 90 minutes');
  assert.equal(await page.getByText('90:00 · Final',{exact:true}).count(),0);
  await page.getByRole('button',{name:'Seguir el partido ▸',exact:true}).click();
  await page.getByRole('link',{name:/Volver a Carrera/}).waitFor();
  assert.equal(await page.locator('main[data-career-theme="title"]').count(),1,'Final result keeps the fixture presentation');
  await page.getByRole('link',{name:/Volver a Carrera/}).click();
  await page.getByRole('region',{name:'Cuadro de playoffs'}).waitFor();
  assert.equal(await page.locator('main[data-career-theme="title"]').count(),0,'Elimination returns to green in Central');

  // Force a semifinal win to keep title mode while testing delayed return navigation.
  state=start(league('return-theme'));version++;
  for(const m of state.pending) for(const shot of m.shots) {shot.resolved=true;shot.goal=shot.kind!=='dt' && shot.clubId===state.clubId;}
  assert.ok(state.pending.flatMap(m=>m.shots).some(s=>s.goal));
  state=auto(state);assert.equal(state.round,16);assert.equal(state.phase,'ready');
  await page.goto(base+'/carrera/partido');
  await page.getByRole('heading',{name:'Crónica del partido',exact:true}).waitFor();
  await page.getByText(/avanza a la final\./).waitFor();
  assert.ok(narrativeCalls.some(c=>c.fixtureId===state.lastMatch.id),'Requests the knockout chronicle');
  await page.evaluate(()=>{window.__themeFrames=[];window.__recordTheme=true;const tick=()=>{if(!window.__recordTheme)return;window.__themeFrames.push(document.querySelector('[data-career-theme]')?.getAttribute('data-career-theme'));requestAnimationFrame(tick);};tick();});
  delayed=true;
  await page.getByRole('link',{name:/Volver a Carrera/}).click();
  await page.getByRole('navigation',{name:'Modo Carrera'}).waitFor();
  await page.getByRole('region',{name:'Cuadro de playoffs'}).waitFor();
  const frames=await page.evaluate(()=>{window.__recordTheme=false;return window.__themeFrames;});
  assert.ok(frames.length>5);assert.ok(frames.every(t=>t==='title'),'Retains title mode across all loading frames');
  delayed=false;

  // A persisted title remains in the celebration across reloads and Continue closes it once.
  for(let i=0;i<100;i++) {let s=league('browser-winner'+i);while(s.phase!=='finished') s=auto(start(s));if(s.playoffs.champion===s.clubId){state=s;break;}}
  assert.ok(state.playoffs.celebrationPending);version++;
  await dashboard();await page.getByRole('dialog').waitFor();
  await page.reload();
  const load=page.getByRole('button',{name:'Cargar mi carrera',exact:true});await load.click();
  await page.getByRole('dialog').waitFor();
  await page.getByRole('dialog').locator('svg').evaluate(async el=>{await Promise.all(el.getAnimations().map(a=>a.finished));});
  await page.waitForFunction(()=>Array.from(document.querySelectorAll('dialog img')).every(img=>img.complete));
  await page.screenshot({path:'tmp/playoffs/champion.png',fullPage:true});
  await page.getByRole('button',{name:'Continuar',exact:true}).click();
  await page.getByRole('dialog').waitFor({state:'detached'});
  assert.equal(await page.locator('main[data-career-theme="title"]').count(),0);
  assert.equal(state.playoffs.celebrationPending,false);
  await bracket.getByLabel(/^Campeón del torneo:/).waitFor();
  assert.equal(await bracket.locator('[data-eliminated=true]').count(),3);
  assert.ok(await bracket.locator('path[data-active=true]').count()>=3);
  await page.getByRole('button',{name:new RegExp('Seguir en ')}).click();
  await page.getByRole('heading',{name:'Próximo partido',exact:true}).waitFor();
  assert.equal(state.season,2);assert.ok(state.history[0].playoffs.champion);

  state=league('browser-out',8);version++;await dashboard();
  assert.equal(await page.locator('main[data-career-theme="title"]').count(),0);
  await page.getByLabel(/^Campeón del torneo:/).waitFor();
  const loginPage=await browser.newPage();
  await loginPage.goto(base+'/carrera');
  await loginPage.getByLabel('Correo electrónico').waitFor();
  const entry=loginPage.locator('[data-career-theme="entry"]');await entry.waitFor();
  assert.ok(await entry.evaluate(el=>getComputedStyle(el).backgroundImage.includes('/images/career-stadium.png')),'Login retains the original stadium');
  await loginPage.screenshot({path:'tmp/playoffs/login-stadium.png',fullPage:true});await loginPage.close();
  assert.deepEqual(errors,[]);
  console.log('PASS: playoff navigation, neutral kickoff, two interactive penalty roles, reload recovery, title celebration, Continue, next season and non-qualifier champion; desktop/mobile screenshots in tmp/playoffs.');
} finally {await browser.close();}
