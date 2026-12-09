import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { initialize, publicView } from '../supabase/functions/_shared/game/engine.ts';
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
let unknownPhoto=false;
const unknownId='legacy-player-without-photo';
const benchPlayer=clubs[0].players.find(p=>!bestLineup(clubs[0],'4-4-2').includes(p.id));
function fixtureClubs(){if(!unknownPhoto)return clubs;const copy=structuredClone(clubs);copy[0].players.find(p=>p.id===benchPlayer.id).id=unknownId;return copy;}
await page.route(api + '/**', route => {
  const request = route.request(), url = request.url();
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'content-type': 'application/json' };
  const reply = body => route.fulfill({ status: 200, headers, body: JSON.stringify(body) });
  if (request.method() === 'OPTIONS') return reply({});
  if (url.includes('/functions/v1/careers')) return reply({ careers: [{ id: 'central-navigation', manager_name: 'DT de prueba', reputation: 71, created_at: '2026-01-01' }] });
  if (url.includes('/functions/v1/game')) {
    if (request.method() !== 'GET') commands.push(request.postDataJSON());
    return reply({ version, game: publicView(state), clubs:fixtureClubs(), isSynthetic: true });
  }
  return reply(session);
});


const club=getClub(state.clubId), forwards=club.players.filter(p=>p.position==='FWD');
const failedId=forwards[0].id, failedProviderId=failedId.split('-').at(-1);
const failed=new Set(), requested=[];
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
await page.route('https://media.api-sports.io/football/players/*.png',route=>{
 const url=route.request().url();requested.push(url);
 if(failed.has(url))return route.fulfill({status:404,body:''});
 return route.fulfill({status:200,headers:{'content-type':'image/png','cache-control':'no-store'},body:pixel});
});
const url=id=>'https://media.api-sports.io/football/players/'+id.split('-').at(-1)+'.png';
const details=()=>page.getByRole('region',{name:'Detalle del jugador',exact:true});
const photo=(scope,id)=>scope.locator('[data-player-photo="'+id+'"]');
const toTeam=async()=>page.getByRole('button',{name:'Equipo',exact:true}).click();
const toCentral=async()=>page.getByRole('button',{name:'Central',exact:true}).click();
async function open(){await page.goto(base+'/carrera');await page.getByRole('button',{name:'Cargar mi carrera',exact:true}).click();await toTeam();}
const waitState=async(scope,id,state)=>{try{await scope.locator('[data-player-photo="'+id+'"][data-photo-state="'+state+'"]').waitFor({state:'visible',timeout:6000});}catch(error){console.log({id,state,actual:await photo(scope,id).evaluateAll(els=>els.map(el=>({state:el.getAttribute('data-photo-state'),html:el.innerHTML.slice(0,220)}))),requested:requested.filter(u=>u.includes(id.split('-').at(-1)))});throw error;}};
const sameSize=(a,b)=>Math.abs(a.width-b.width)<1&&Math.abs(a.height-b.height)<1;
try{
 await open();
 const initialLineup=[...bestLineup(club,'4-4-2')].sort();
 for(const player of club.players){
  const card=page.locator('[data-player-id="'+player.id+'"]');
  for(const key of ['attack','defense','saves'])assert.equal(await card.locator('[data-card-stat="'+key+'"] strong').textContent(),String(player[key]),'Gold card uses the current '+key+' value for '+player.name);
  assert.equal(await card.locator('img[src="'+club.crest+'"]').count(),1,'Each card uses its actual club crest');
 }
 await page.locator('[data-player-id="'+failedId+'"]').click();
 await waitState(details(),failedId,'loaded');
 assert.equal(await photo(details(),failedId).locator('img').getAttribute('src'),url(failedId),'Provider ID selects the corresponding photo');
 const goodBox=await photo(details(),failedId).boundingBox();
 const beforeDraft=await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.includes('lineup'))));
 failed.add(url(failedId));
 await open();
 await page.locator('[data-player-id="'+failedId+'"]').click();
 await waitState(details(),failedId,'failed');
 await photo(page.locator('[data-player-id="'+failedId+'"]'),failedId).locator('[data-player-silhouette]').waitFor();
 assert.equal(await photo(details(),failedId).locator('img').count(),0,'Broken image is removed');
 assert.ok(sameSize(goodBox,await photo(details(),failedId).boundingBox()),'Portrait failure does not resize details');
 await page.locator('[data-player-id="'+forwards[1].id+'"]').click();
 await waitState(details(),forwards[1].id,'loaded');
 await details().getByRole('heading',{name:forwards[1].name,exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.includes('lineup')))),beforeDraft,'Image changes preserve the lineup draft');
 const starters=await page.getByRole('group',{name:/Once titular en formación/}).locator('[data-player-id]').evaluateAll(els=>els.map(el=>el.getAttribute('data-player-id')).sort());
 assert.deepEqual(starters,initialLineup);
 unknownPhoto=true;
 await open();
 const unknownCard=page.locator('[data-player-id="'+unknownId+'"]');
 await unknownCard.scrollIntoViewIfNeeded();
 await photo(unknownCard,unknownId).locator('svg').waitFor();
 assert.equal(await photo(unknownCard,unknownId).locator('img').count(),0,'Unknown IDs render a silhouette without a remote request');
 assert.equal(await photo(unknownCard,unknownId).locator('[data-player-silhouette]').count(),1);
 unknownPhoto=false;
 await open();await toCentral();
 await page.getByRole('button',{name:/^Entrenamiento/}).click();
 const roster=page.getByRole('list',{name:'Plantel',exact:true});
 const filters=page.getByRole('group',{name:'Filtrar jugadores por posición'});
 await filters.getByRole('button',{name:'DEL',exact:true}).click();
 await roster.getByRole('button',{name:new RegExp(forwards[0].name)}).click();
 await roster.getByRole('button',{name:new RegExp(forwards[1].name)}).click();
 const preview=page.getByRole('region',{name:'Sesión de entrenamiento',exact:true});
 await waitState(preview,failedId,'failed');
 await waitState(preview,forwards[1].id,'loaded');
 await waitState(roster,failedId,'failed');
 assert.equal(await roster.locator('[aria-pressed=true]').count(),2);
 assert.ok(await page.getByRole('button',{name:'Iniciar entrenamiento',exact:true}).isEnabled());
 const layouts=[];
 for(const [width,height] of [[1672,941],[1440,900],[1100,720],[768,1024],[390,844],[320,640]]){
  await page.setViewportSize({width,height});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Training has no horizontal overflow at '+width);
  if(width>760)assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),'Training keeps the desktop viewport');
  await toTeam();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Team has no horizontal overflow at '+width);
  const photoNodes=page.locator('[data-player-photo]');
  assert.ok(await photoNodes.count()>=12,'Team cards and details all have portraits');
  await toCentral();await page.getByRole('button',{name:/^Entrenamiento/}).click();
  await filters.getByRole('button',{name:'DEL',exact:true}).click();
  await roster.getByRole('button',{name:new RegExp(forwards[0].name)}).click();
  await roster.getByRole('button',{name:new RegExp(forwards[1].name)}).click();
  layouts.push({width,height});
 }
 assert.ok(requested.some(u=>u.endsWith('/'+failedProviderId+'.png')));
 assert.equal(commands.length,0,'Photos, selection and fallbacks send no game decisions');
 assert.deepEqual(errors,[],'No browser exceptions');
 mkdirSync('tmp/player-photos',{recursive:true});
 writeFileSync('tmp/player-photos/report.json',JSON.stringify({passed:true,layouts,checks:['team and training portraits','missing provider ID','404 fallback','fixed portrait dimensions','failure followed by different player','lineup preserved','two-player selection preserved'],errors},null,2));
 console.log('PASS Player photos: loaded/missing/failed images, player changes, stable layout and unchanged game state (intercepted API/media)');
}finally{await browser.close();}
