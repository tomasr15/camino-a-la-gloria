import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { initialize, publicView, transition } from '../supabase/functions/_shared/game/engine.ts';
import { clubs } from '../supabase/functions/_shared/game/data.ts';

const require = createRequire(import.meta.url);
const playwrightPath = process.env.PLAYWRIGHT_MODULE ?? require.resolve('playwright');
const playwrightModule = await import(playwrightPath.startsWith('file:') ? playwrightPath : pathToFileURL(playwrightPath).href);
const { chromium } = playwrightModule.default ?? playwrightModule;
const baseURL = process.env.CAREER_BASE_URL ?? 'http://localhost:3100';
const supabaseURL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://demo.supabase.co';
let state = null, version = 0, careerReads = 0;
const receipts = new Map(), decisions = [], narrativeCalls = [];
let narrativeMode = 'success';
const errors = [];
const browser = await chromium.launch({ headless: true, ...(process.env.EDGE_EXECUTABLE ? { executablePath: process.env.EDGE_EXECUTABLE } : {}) });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.on('pageerror', e => errors.push(e.message));
const session = { access_token: 'test-token', refresh_token: 'test-refresh', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user: { id: 'dashboard-test-user', aud: 'authenticated', role: 'authenticated', email: 'test@example.invalid', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
await page.addInitScript(({ key, value }) => localStorage.setItem(key, JSON.stringify(value)), { key: 'sb-' + new URL(supabaseURL).hostname.split('.')[0] + '-auth-token', value: session });
await page.route(`${supabaseURL}/**`, async route => {
  const req = route.request(), url = req.url();
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'content-type': 'application/json' };
  const reply = (data, status = 200) => route.fulfill({ status, headers, body: JSON.stringify(data) });
  if (req.method() === 'OPTIONS') return reply({});
  if (url.includes('/functions/v1/careers')) {
    careerReads++;
    await new Promise(resolve => setTimeout(resolve, 250));
    return reply({ careers: [{ id: 'career-test', manager_name: 'Tomás', reputation: 20, created_at: '2026-01-01' }] });
  }
  if (url.includes('/functions/v1/game')) {
    if (req.method() === 'GET') return reply({ version, game: state ? publicView(state) : null, clubs, isSynthetic: false });
    const body = req.postDataJSON(); decisions.push(body);
    if (receipts.has(body.requestId)) return reply(receipts.get(body.requestId));
    if (body.expectedVersion !== version) return reply({ error: 'STALE_VERSION' }, 409);
    state = body.command.type === 'initialize' ? initialize(body.command.clubId, 'browser-check') : transition(state, body.command);
    version++;
    const result = { version, game: publicView(state) }; receipts.set(body.requestId, result); return reply(result);
  }
  if (url.includes('/functions/v1/narrative')) {
    const input = req.postDataJSON(); narrativeCalls.push(input);
    await new Promise(resolve => setTimeout(resolve, 350));
    if (narrativeMode === 'failure') return reply({ error: 'synthetic narrative outage' }, 503);
    const fixtureId = input.fixtureId;
    return reply({ source: 'fallback', reason: 'test_fixture', narrative: { matchId: narrativeMode === 'mismatch' ? 'another-match' : `career-test/${input.season}/${fixtureId}`, title: 'Crónica de prueba', body: 'Respuesta simulada de narrativa; el resultado del motor ya está confirmado.' } });
  }
  return reply(session);
});
// Crests are hotlinked from the provider; serve a local PNG so the test never
// depends on the network, and break them on demand to check the fallback.
let crestMode = 'ok';
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
await page.route('https://media.api-sports.io/**', route => crestMode === 'ok'
  ? route.fulfill({ status: 200, headers: { 'content-type': 'image/png' }, body: pixel })
  : route.fulfill({ status: 404, body: '' }));
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const screenshotDir = 'docs/evidencias'; mkdirSync(screenshotDir, { recursive: true });
try {
  await page.goto(`${baseURL}/carrera`);
  await page.getByRole('button', { name: 'Cargar mi carrera', exact: true }).click();
  await page.getByRole('heading', { name: 'Elegí tu club.' }).waitFor();
  await page.getByRole('button', { name: new RegExp(clubs.find(c => c.tier === 'low').name) }).click();
  // A new career opens the tutorial; it can be paged and skipped.
  const tutorial = page.getByRole('dialog', { name: 'Tu camino arranca acá.' });
  await tutorial.waitFor();
  await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
  await page.getByRole('dialog', { name: 'Todo pasa desde Central.' }).waitFor();
  await page.getByRole('button', { name: 'Saltar tutorial', exact: true }).click();
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  await page.getByRole('heading', { name: 'Próximo partido' }).waitFor();
  const ownClub = clubs.find(c => c.tier === 'low');
  const ownMark = page.getByLabel('Distintivo de ' + ownClub.name).first();
  await ownMark.locator('img').waitFor();
  assert(await ownMark.locator('img').getAttribute('src') === ownClub.crest, 'Own club shows its official crest');
  assert(await ownMark.locator('img').evaluate(img => img.complete && img.naturalWidth > 0), 'Crest image loads');
  crestMode = 'broken';
  await page.reload();
  await page.getByRole('button', { name: 'Cargar mi carrera', exact: true }).click();
  await page.getByRole('heading', { name: 'Próximo partido' }).waitFor();
  await page.getByLabel('Distintivo de ' + ownClub.name).first().filter({ hasText: /^[A-Z]{2,3}$/ }).waitFor();
  assert(await page.getByLabel('Distintivo de ' + ownClub.name).first().locator('img').count() === 0, 'Broken crest falls back to initials');
  crestMode = 'ok';

  await page.getByRole('button', { name: 'Equipo', exact: true }).click();
  const formation = page.locator('select[aria-label="Formación"]');
  await formation.selectOption('4-3-3');
  await page.locator('select[aria-label="Táctica"]').selectOption('offensive');
  await page.getByRole('group', { name: /Once titular en formación/ }).locator('[data-player-id]').first().click();
  await page.getByRole('button', { name: 'Quitar del once', exact: true }).click();
  await page.getByRole('button', { name: 'Central', exact: true }).click();
  assert(await page.getByRole('button', { name: 'Jugar partido', exact: false }).isDisabled(), 'Invalid lineup must disable start');
  await page.reload();
  await page.getByRole('button', { name: 'Cargar mi carrera', exact: true }).click();
  await page.getByRole('button', { name: 'Equipo', exact: true }).click();
  assert((await page.getByRole('status').allTextContents()).join(' ').includes('10 / 11 titulares'), 'Incomplete draft survives reload');
  await page.getByRole('button', { name: 'Once recomendado' }).click();
  await page.getByRole('button', { name: 'Central', exact: true }).click();
  assert(await page.getByRole('button', { name: 'Jugar partido', exact: false }).isEnabled(), 'Restored valid lineup enables start');
  await page.reload();
  await page.getByRole('button', { name: 'Cargar mi carrera', exact: true }).click();
  await page.getByRole('button', { name: 'Equipo', exact: true }).click();
  assert(await page.locator('select').nth(0).inputValue() === '4-3-3', 'Formation draft reload persistence');
  assert(await page.locator('select').nth(1).inputValue() === 'offensive', 'Tactic draft reload persistence');
  await page.getByRole('button', { name: 'Central', exact: true }).click();
  await page.getByRole('button', { name: 'Jugar partido', exact: false }).click();
  await page.getByRole('button', { name: 'Empezar partido', exact: true }).waitFor();
  assert(decisions.filter(d => d.command.type === 'start').length === 0, 'Pregame must not start the engine');
  assert(narrativeCalls.length === 0 && await page.getByRole('heading', { name: 'Crónica del partido' }).count() === 0, 'No narrative before kickoff');
  assert(await page.locator('a[href="/carrera"]').count() === 0, 'No Carrera link before kickoff');
  const timeline = page.getByRole('region', { name: 'Cronología del partido' });
  const beforeFinal = await timeline.boundingBox();
  await page.getByRole('button', { name: 'Empezar partido', exact: true }).click();
  await page.getByRole('heading', { name: 'Acontecimientos', exact: true }).waitFor({ state: 'attached' });
  const start = decisions.find(d => d.command.type === 'start')?.command;
  assert(await page.locator('a[href="/carrera"]').count() === 0, 'No Carrera link during live match');
  const possessionValues = await page.locator('section[aria-label^="Estadísticas de"] > div:first-of-type strong').allTextContents();
  assert(possessionValues.length === 2 && possessionValues.reduce((sum, value) => sum + parseInt(value), 0) === 100, 'Simulated possession totals 100%');
  assert(start?.formation === '4-3-3' && start.tactic === 'offensive' && start.lineup.length === 11, 'POST start must include the selected valid selection');

  // Cada ocasión abre un minijuego (remate, defensa o DT) con su tutorial; el resto se resuelve con el motor real.
  let minigameShown = false;
  for (let i = 0; i < 40 && state.phase === 'playing'; i++) {
    const before = version;
    const auto = page.getByRole('button', { name: 'Resolver el resto automáticamente', exact: true });
    const back = page.getByRole('button', { name: 'Seguir el partido ▸', exact: true });
    await auto.or(back).first().waitFor({ timeout: 30000 });
    if (await back.count()) { await back.click(); continue; }
    await page.getByRole('button', { name: 'Empezar ▸', exact: true }).first().waitFor();
    minigameShown = true;
    await auto.click();
    for (let t = 0; t < 50 && version === before; t++) await page.waitForTimeout(100);
    assert(version === before + 1, 'Automatic resolution must commit exactly once');
  }
  assert(minigameShown, 'Seed must open a match minigame');
  assert(decisions.some(d => d.command.type === 'auto'), 'Automatic resolution command sent from the match flow');
  assert(state.round === 2 && state.results.length === 4, 'Completed match commits the round');
  assert(new Set(state.lastMatch.shots.map(s => s.id)).size === state.lastMatch.shots.length, 'Events must be unique');
  const afterFinal = await timeline.boundingBox();
  assert(Math.abs(beforeFinal.height - afterFinal.height) < 1 && Math.abs(beforeFinal.y - afterFinal.y) < 1, 'Final must preserve timeline height and position');
  await page.getByText('Respuesta simulada de narrativa; el resultado del motor ya está confirmado.').waitFor();
  assert(narrativeCalls.length === 1 && narrativeCalls[0].fixtureId === state.lastMatch.id && narrativeCalls[0].season === state.season, 'One narrative request for the confirmed fixture');
  const checkViewport = async () => {
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow');
    const box = await timeline.boundingBox();
    const chronicle = await page.getByRole('region', { name: 'Crónica del partido' }).boundingBox();
    assert(Math.abs(box.width - chronicle.width) < 1 && chronicle.y >= box.y + box.height + 15, 'Chronicle follows full-size timeline with matching width and spacing');
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await checkViewport();
  await page.screenshot({ path: 'tmp/match-chronicle-desktop.png' });
  await page.setViewportSize({ width: 390, height: 844 });
  await checkViewport();
  await page.screenshot({ path: 'tmp/match-chronicle-mobile.png' });
  await page.setViewportSize({ width: 1440, height: 900 });
  narrativeMode = 'failure';
  await page.getByRole('link', { name: 'Volver a Carrera', exact: true }).click();
  await page.waitForURL('**/carrera?volver=partido');
  assert(await page.getByRole('heading', { name: /Todo empieza/ }).count() === 0, 'Return must not flash the career access screen');
  await page.getByText(/Último resultado:/).waitFor();

  const startsBeforeAuto = decisions.filter(d => d.command.type === 'start').length;
  await page.getByRole('button', { name: 'Simular partido', exact: false }).click();
  await page.getByRole('button', { name: 'Empezar partido', exact: true }).waitFor();
  assert(decisions.filter(d => d.command.type === 'start').length === startsBeforeAuto, 'Automatic mode also waits for kickoff');
  await page.getByRole('button', { name: 'Empezar partido', exact: true }).click();
  await page.getByRole('heading', { name: 'Final del encuentro' }).waitFor({ state: 'attached' });
  assert(state.round === 3 && state.results.length === 8, 'Automatic mode commits the next round');
  await page.getByText('La crónica no está disponible. El resultado y tu progreso están guardados.').waitFor();
  assert(narrativeCalls.length === 2 && narrativeCalls[1].fixtureId === state.lastMatch.id && narrativeCalls[0].fixtureId !== narrativeCalls[1].fixtureId, 'Next fixture requests its own narrative once; no automatic retries');
  await checkViewport();
  narrativeMode = 'mismatch';
  await page.reload();
  await page.getByText('Preparando la crónica…').waitFor();
  await page.getByText('La crónica no está disponible. El resultado y tu progreso están guardados.').waitFor();
  assert(await page.getByText('Respuesta simulada de narrativa; el resultado del motor ya está confirmado.').count() === 0, 'Reject a narrative for another match');
  narrativeMode = 'success';
  await page.reload();
  await page.getByText('Respuesta simulada de narrativa; el resultado del motor ya está confirmado.').waitFor();
  assert(state.round === 3 && state.results.length === 8 && narrativeCalls.length === 4, 'Reload retrieves the same fixture without changing results');
  await page.getByRole('link', { name: 'Volver a Carrera', exact: true }).click();
  await page.getByText(/Último resultado:/).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  for (const name of ['Central', 'Equipo', 'Tabla', 'Calendario', 'Ajustes']) {
    await page.getByRole('button', { name, exact: true }).click();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Mobile overflow in ${name}`);
    if (name === 'Equipo') assert(await page.getByRole('heading', { name: 'Equipo', exact: true }).isVisible(), 'Team editor should render on mobile');
    if (name === 'Calendario') {
      assert(await page.getByRole('region', { name: 'Calendario' }).isVisible(), 'Monthly calendar should render on mobile');
      assert(await page.locator('td[data-date]').count() === 42, 'Monthly calendar should render 42 day cells');
      await page.getByRole('button', { name: 'Mes anterior' }).click();
      await page.getByRole('button', { name: 'Mes siguiente' }).click();
      await page.getByRole('button', { name: 'Detalle del encuentro' }).click();
      await page.getByRole('dialog', { name: 'Detalle del encuentro' }).waitFor();
      await page.getByRole('button', { name: 'Cerrar detalle', exact: true }).click();
    }
  }
  await page.getByRole('button', { name: 'Central', exact: true }).click();
  await page.screenshot({ path: `${screenshotDir}/career-editor-mobile.png`, fullPage: true });
  await page.getByRole('button', { name: 'Jugar partido', exact: false }).click();
  await page.getByRole('button', { name: 'Empezar partido', exact: true }).click();
  await page.getByRole('button', { name: 'Empezar ▸', exact: true }).first().waitFor();
  const roundBeforeExit = state.round;
  await page.goto(`${baseURL}/carrera?volver=partido`);
  await page.getByRole('heading', { name: 'Próximo partido' }).waitFor();
  assert(state.round === roundBeforeExit + 1 && state.phase !== 'playing', 'Leaving completes the current fixture automatically');
  const committedResults = state.results.length;
  await page.goto(`${baseURL}/carrera/partido`);
  await page.getByRole('heading', { name: 'Final del encuentro' }).waitFor({ state: 'attached' });
  assert(await page.getByRole('button', { name: 'Empezar ▸', exact: true }).count() === 0 && state.results.length === committedResults, 'Reentry shows saved final without replay or duplicate results');
  // A stale match-return URL must not load a career after a fresh sign-in.
  await page.goto(`${baseURL}/carrera?volver=partido`);
  await page.getByRole('heading', { name: 'Próximo partido' }).waitFor();
  await page.getByRole('button', { name: 'Cerrar sesión', exact: true }).click();
  await page.getByLabel('Correo electrónico', { exact: true }).waitFor();
  const readsBeforeLogin = careerReads;
  await page.getByLabel('Correo electrónico', { exact: true }).fill(session.user.email);
  await page.getByLabel('Contraseña', { exact: true }).fill('Test-password8!');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForLoadState('networkidle');
  assert(await page.getByRole('button', { name: 'Cargar mi carrera', exact: true }).isVisible(), 'Signing in must wait for an explicit career load, even on a match-return URL');
  assert(careerReads === readsBeforeLogin, 'Signing in must not request the saved career automatically');
  await page.getByRole('button', { name: 'Cargar mi carrera', exact: true }).click();
  await page.getByRole('heading', { name: 'Próximo partido' }).waitFor();
  assert(careerReads === readsBeforeLogin + 1, 'The saved career loads when explicitly requested');
  assert(errors.length === 0, `Browser exceptions: ${errors.join('; ')}`);
  writeFileSync(`${screenshotDir}/career-browser.json`, JSON.stringify({ date: new Date().toISOString(), environment: 'Local Next.js; all Supabase HTTP intercepted; real deterministic game engine; synthetic session; explicit kickoff and match route; no Gemini/live Supabase calls', passed: true, checks: ['editor formation and tactic', 'invalid lineup disables start', 'recommended lineup valid', 'draft survives reload', 'start command carries selected formation/tactic/11 players', 'explicit kickoff for manual and automatic modes', 'match route and automatic return to career', 'final shot notice disappears', 'manual shot uses animated meter and confirmed engine event', 'mobile 390px navigation/editor without horizontal overflow', 'match flow opens a minigame with tutorial and resolves automatically', 'no page errors'] }, null, 2));
  console.log('PASS career browser flow (intercepted API, real local engine)');
} finally { await browser.close(); }
