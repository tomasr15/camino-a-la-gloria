import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { initialize, publicView, transition } from '../supabase/functions/_shared/game/engine.ts';
import { bestLineup, clubs, getClub } from '../supabase/functions/_shared/game/data.ts';

const base = process.env.CAREER_BASE_URL ?? 'http://localhost:3100';
const api = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://demo.supabase.co';
const browser = await chromium.launch({ headless: true, ...(process.env.EDGE_EXECUTABLE ? { executablePath: process.env.EDGE_EXECUTABLE } : {}) });
const page = await browser.newPage({ viewport: { width: 1672, height: 941 } });
const errors = [], commands = [];
page.on('pageerror', error => errors.push(error.message));
let state = initialize(clubs.find(club => club.tier === 'low').id, 'central-navigation');
state.reputation = 71;
let version = 1;
const session = { access_token: 'test-token', refresh_token: 'test-refresh', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user: { id: 'central-navigation', aud: 'authenticated', role: 'authenticated', email: 'test@example.invalid', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
await page.addInitScript(({ api, session }) => localStorage.setItem('sb-' + new URL(api).hostname.split('.')[0] + '-auth-token', JSON.stringify(session)), { api, session });
// Every backend call stays in this browser fixture; no saved career is touched.
await page.route(api + '/**', route => {
  const request = route.request(), url = request.url();
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'content-type': 'application/json' };
  const reply = body => route.fulfill({ status: 200, headers, body: JSON.stringify(body) });
  if (request.method() === 'OPTIONS') return reply({});
  if (url.includes('/functions/v1/careers')) return reply({ careers: [{ id: 'central-navigation', manager_name: 'DT de prueba', reputation: 71, created_at: '2026-01-01' }] });
  if (url.includes('/functions/v1/game')) {
    if (request.method() !== 'GET') commands.push(request.postDataJSON());
    return reply({ version, game: publicView(state), clubs, isSynthetic: true });
  }
  return reply(session);
});

const club = getClub(state.clubId);
const roster = () => page.getByRole('list',{name:'Plantel',exact:true});
const start = () => page.getByRole('button',{name:'Iniciar entrenamiento',exact:true});
async function openTraining(){
 await page.goto(base+'/carrera');
 await page.getByRole('button',{name:'Cargar mi carrera',exact:true}).click();
 await page.getByRole('button',{name:/^Entrenamiento/}).click();
 await page.getByRole('region',{name:'Entrenamiento',exact:true}).waitFor();
}
async function refresh(){
 version++;
  const before = Number(await page.locator('main[data-refreshes]').getAttribute('data-refreshes'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForFunction(count => Number(document.querySelector('main[data-refreshes]')?.getAttribute('data-refreshes')) > count && document.querySelector('main[data-refreshes]')?.getAttribute('aria-busy') === 'false', before);
}
try {
 await openTraining();
 assert.ok(await start().isDisabled(),'Choose a player before starting');
 assert.equal(await roster().getByRole('button').count(),club.players.length,'Whole squad remains available');
 const image=await page.evaluate(async()=>{const i=new Image();i.src='/images/training-ground.webp';await i.decode();return {width:i.naturalWidth,height:i.naturalHeight};});
 assert.ok(image.width>=1200 && image.height>=720,'Supplied training photo loads');
 await page.getByRole('group',{name:'Filtrar jugadores por posición'}).getByRole('button',{name:'ARQ',exact:true}).click();
 assert.equal(await roster().getByRole('button').count(),club.players.filter(p=>p.position==='GK').length);
 const keeperPair=club.players.filter(p=>p.position==='GK');
 await roster().getByRole('button',{name:new RegExp(keeperPair[0].name)}).click();
 assert.ok(await roster().getByRole('button',{name:new RegExp(keeperPair[1].name)}).isDisabled(),'Both available keepers cannot share a session');
 await roster().getByRole('button',{name:new RegExp(keeperPair[0].name)}).click();
 assert.ok(await roster().getByRole('button',{name:new RegExp(keeperPair[1].name)}).isEnabled(),'Deselecting restores the keeper option');
 await page.getByRole('group',{name:'Filtrar jugadores por posición'}).getByRole('button',{name:'DEL',exact:true}).click();
 const forwards=club.players.filter(p=>p.position==='FWD');
 assert.equal(await roster().getByRole('button').count(),forwards.length);
 await roster().getByRole('button',{name:new RegExp(forwards[0].name)}).click();
 assert.equal(commands.length,0,'Selecting a player never saves a decision');
 assert.ok(await start().isEnabled());
 await roster().getByRole('button',{name:new RegExp(forwards[1].name)}).click();
 assert.equal(await roster().locator('[aria-pressed=true]').count(),2,'Two players share one training session');
 assert.ok(await roster().getByRole('button',{name:new RegExp(forwards[2].name)}).isDisabled(),'A third player cannot be selected');
 await roster().getByRole('button',{name:new RegExp(forwards[0].name)}).click();
 assert.equal(await roster().locator('[aria-pressed=true]').count(),1,'Selected players can be deselected');
 await roster().getByRole('button',{name:new RegExp(forwards[0].name)}).click();
 await page.getByRole('region',{name:'Sesión de entrenamiento',exact:true}).getByText(forwards[1].name,{exact:true}).waitFor();
 await page.getByRole('group',{name:'Filtrar jugadores por posición'}).getByRole('button',{name:'Todos',exact:true}).click();
 mkdirSync('tmp/training-screen',{recursive:true});
 const layouts=[];
 for(const [width,height] of [[1672,941],[1440,900],[1100,720],[900,600],[768,1024],[390,844],[320,640]]){
  await page.setViewportSize({width,height});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow at '+width);
 if(width>760){
 assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),'No document scrolling at '+width+'x'+height);
 assert.ok(await roster().evaluate(el=>getComputedStyle(el).overflowY==='auto' && el.clientHeight>=40),'Only the squad list scrolls and remains usable');
 assert.ok(await start().evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}),'Start action remains visible');
 if(width===1672){
 await roster().hover();
 await page.mouse.wheel(0,400);
 await page.waitForTimeout(100);
 assert.ok(await roster().evaluate(el=>el.scrollTop>0),'The roster responds to the mouse wheel');
 assert.equal(await page.evaluate(()=>scrollY),0,'The page stays fixed while the roster scrolls');
 await roster().evaluate(el=>el.scrollTop=0);
 }
 }else{
 assert.ok(await roster().evaluate(el=>getComputedStyle(el).overflowY==='visible'),'Phones keep natural page scrolling');
 }
 const panel=page.getByRole('region',{name:'Sesión de entrenamiento',exact:true});
 assert.ok(await panel.evaluate(el=>el.scrollHeight<=el.clientHeight+1),'Preview fits without hidden overflow');
  const legend=page.locator('footer[aria-label="Resultados del entrenamiento"]');
  const colors=await legend.locator('b').evaluateAll(els=>els.map(el=>getComputedStyle(el).color));
  assert.deepEqual(colors,['rgb(155, 211, 106)','rgb(237, 200, 90)','rgb(239, 119, 119)'],'Green, yellow and red outcome labels');
  layouts.push({width,height});
  if(width===1672 || width===390)await page.screenshot({path:'tmp/training-screen/training-'+width+'.png',fullPage:true});
 }
 await page.setViewportSize({width:1440,height:900});
 await start().click();
 await page.getByRole('dialog',{name:'Entrenamiento compartido'}).waitFor();
 assert.equal(commands.length,0,'Opening drills does not save an incomplete training');
 await openTraining();
 const keeper=club.players.find(p=>p.position==='GK');
 state=transition(state,{type:'train',season:1,round:1,playerId:keeper.id,scores:[0,0,0,100,100]});
 await refresh();
 const otherKeeper=club.players.find(p=>p.position==='GK'&&p.id!==keeper.id);
 assert.ok(await roster().getByRole('button',{name:new RegExp(otherKeeper.name)}).isDisabled(),'Last available keeper stays protected');
 await roster().getByRole('button',{name:new RegExp(otherKeeper.name)}).getByText('Reservado para el partido',{exact:true}).waitFor();
 assert.ok(await roster().getByRole('button',{name:new RegExp(keeper.name)}).isDisabled(),'Injured player cannot train again');
 state=transition(state,{type:'train',season:1,round:1,playerId:forwards[0].id,scores:[80,80,80,80,80]});
 await refresh();
 await page.getByText('Completaste los entrenamientos de esta fecha.',{exact:true}).waitFor();
 assert.ok(await start().isDisabled(),'Round limit is preserved');
 assert.equal(await roster().getByRole('button').filter({visible:true}).evaluateAll(buttons=>buttons.every(b=>b.disabled)),true,'Every player is blocked at the existing per-round limit');
 await openTraining();
 await page.getByText('Completaste los entrenamientos de esta fecha.',{exact:true}).waitFor();
 state=initialize(club.id,'training-next-round');
 state=transition(state,{type:'start',season:1,round:1,formation:'4-4-2',tactic:'balanced',lineup:bestLineup(club,'4-4-2')});
 state=transition(state,{type:'auto',season:1,round:1});
 await refresh();
 await page.getByText('PREVIA · JORNADA 2',{exact:true}).waitFor();
 assert.equal(await roster().getByRole('button').evaluateAll(buttons=>buttons.filter(b=>!b.disabled).length),club.players.length,'New round restores training availability');
 assert.equal(commands.length,0,'Only test fixtures changed; UI navigation and selection sent no commands');
 assert.deepEqual(errors,[]);
 writeFileSync('tmp/training-screen/report.json',JSON.stringify({passed:true,layouts,image,checks:['filters','two player selection','shared drill entry','last keeper protected','outcomes and round limit','reload','new round','fixed screen and scrolling roster'],errors},null,2));
 console.log('PASS Training screen: selection, filters, existing drill entry, keeper protection, results, round limit, reload and responsive layout (synthetic intercepted API)');
}finally{await browser.close();}
