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
const training = () => page.getByRole('button', { name: /^Entrenamiento/ });
const office = () => page.getByRole('button', { name: /^Oficina del DT/ });
const settings = () => page.getByRole('button', { name: 'Ajustes Configuración general', exact: true });
const central = () => page.getByRole('button', { name: 'Central', exact: true }).click();
async function refresh() {
  version++;
  const before = Number(await page.locator('main[data-refreshes]').getAttribute('data-refreshes'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForFunction(count => Number(document.querySelector('main[data-refreshes]')?.getAttribute('data-refreshes')) > count && document.querySelector('main[data-refreshes]')?.getAttribute('aria-busy') === 'false', before);
}
const sizes = [];
async function checkLayout(width, height) {
  await page.setViewportSize({ width, height });
  const boxes = await Promise.all([training(), office(), settings()].map(card => card.boundingBox()));
  assert.ok(boxes.every(box => Math.abs(box.height - boxes[0].height) < 1), 'Equal card heights');
  if (width >= 1100) {
    const above = await Promise.all([
      page.getByRole('heading', { name: 'Tabla de posiciones', exact: true }).locator('..').locator('..'),
      page.getByRole('heading', { name: 'Próximos encuentros', exact: true }).locator('..').locator('..'),
      page.getByText('EL PULSO DEL CLUB', { exact: true }).locator('..'),
    ].map(card => card.boundingBox()));
    assert.ok(boxes.every((box, i) => Math.abs(box.width - above[i].width) < 1 && Math.abs(box.x - above[i].x) < 1), 'Shortcuts align with each card in the second row');
    const firstRow = await page.getByRole('heading', { name: 'Próximo partido', exact: true }).locator('..').boundingBox();
    const firstGap = above[0].y - firstRow.y - firstRow.height;
    assert.ok(boxes.every((box, i) => Math.abs(box.y - above[i].y - above[i].height - firstGap) < 1), 'Both row gaps match');
  } else {
    assert.ok(boxes.every(box => Math.abs(box.width - boxes[0].width) < 1), 'Equal shortcut widths on smaller screens');
  }
  if (width > 1000) assert.ok(boxes.every(box => box.y === boxes[0].y), 'Desktop cards share one row');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `No horizontal overflow at ${width}px`);
  assert.ok(await office().evaluate(card => [...card.querySelectorAll('span')].every(span => span.getBoundingClientRect().right <= card.getBoundingClientRect().right)), 'All DT attributes fit inside the card');
  assert.equal(await page.locator('[class*="supplementary"]').count(), 0, 'Old scrolling panel is gone');
  const row = training().locator('..');
  assert.ok(await row.evaluate(element => !['auto', 'scroll'].includes(getComputedStyle(element).overflowY)), 'Natural document scrolling');
  sizes.push({ width, height, cards: boxes });
}
try {
  await page.goto(base + '/carrera');
  await page.getByRole('button', { name: 'Cargar mi carrera', exact: true }).click();
  await page.getByRole('heading', { name: 'Próximo partido', exact: true }).waitFor();
  assert.match(await training().innerText(), /0\/2 jugadores/);
  assert.match(await office().innerText(), /1 actividad disponible/);
  assert.match(await office().innerText(), /Lectura 75\s+Temple 71\s+Liderazgo 79/);
  mkdirSync('tmp/central-navigation', { recursive: true });
  for (const [width, height] of [[1672, 941], [1440, 900], [1100, 720], [1001, 800], [1000, 800], [768, 1024], [390, 844], [381, 800], [360, 740], [320, 640]]) {
    await checkLayout(width, height);
    if ([1672, 390].includes(width)) await page.screenshot({ path: `tmp/central-navigation/central-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  // Click at a card's edge to verify the whole card is the navigation target.
  await training().click({ position: { x: 5, y: 5 } });
  await page.getByRole('region', { name: 'Entrenamiento', exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: /Oficina del DT/ }).count(), 0);
  const player = getClub(state.clubId).players.find(player => player.position === 'FWD');
  await page.getByRole('button', { name: new RegExp(player.name) }).click();
  await page.getByRole('button', { name: 'Iniciar entrenamiento', exact: true }).click();
  await page.getByRole('dialog', { name: 'Entrenamiento · ' + player.name }).waitFor();
  assert.equal(commands.length, 0, 'Opening training does not commit game decisions');
  // Reload leaves this untouched fixture intact, just as leaving before a result.
  await page.reload();
  await page.getByRole('button', { name: 'Cargar mi carrera', exact: true }).click();
  await office().click();
  await page.getByRole('region', { name: 'Oficina del DT', exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: /^Entrenamiento/ }).count(), 0);
  assert.equal(await page.locator('[data-office-activity]').count(), 3, 'Existing offered activities remain available');
  await page.locator('[data-office-activity]').first().getByRole('button', { name: /^Iniciar actividad:/ }).click();
  await page.getByRole('dialog', { name: 'Oficina del DT', exact: true }).waitFor();
  assert.equal(commands.length, 0, 'Opening office does not commit game decisions');
  await page.reload();
  await page.getByRole('button', { name: 'Cargar mi carrera', exact: true }).click();
  await settings().click({ position: { x: 5, y: 5 } });
  await page.getByRole('heading', { name: 'Así se ven tus jugadores.', exact: true }).waitFor();
  await central();
  state = transition(state, { type: 'train', season: 1, round: 1, playerId: player.id, scores: [80, 80, 80, 80, 80] });
  state = transition(state, { type: 'prepare', season: 1, round: 1, activity: 'fichaje', quality: 80 });
  state.reputation = 81;
  await refresh();
  assert.match(await training().innerText(), /1\/2 jugadores/);
  assert.match(await office().innerText(), /0 actividades disponibles/);
  assert.match(await office().innerText(), /Lectura 81\s+Temple 77\s+Liderazgo 85/);
  await office().click();
  const result = page.getByRole('dialog', { name: 'Actividad completada', exact: true });
  await result.waitFor();
  await result.getByRole('button', { name: 'Volver a Central', exact: true }).click();
  state = transition(state, { type: 'start', season: 1, round: 1, formation: '4-4-2', tactic: 'balanced', lineup: bestLineup(getClub(state.clubId), '4-4-2') });
  state = transition(state, { type: 'auto', season: 1, round: 1 });
  await refresh();
  assert.match(await training().innerText(), /0\/2 jugadores/, 'New round resets the training counter');
  assert.match(await office().innerText(), /1 actividad disponible/, 'New round restores the office activity');
  assert.equal(commands.length, 0, 'Navigation never mutates the career');
  assert.deepEqual(errors, [], 'No browser errors');
  writeFileSync('tmp/central-navigation/report.json', JSON.stringify({ passed: true, sizes, errors }, null, 2));
  console.log('PASS Central shortcuts: responsive layout, existing navigation/minigames, live counters and reputation stats; synthetic intercepted API only');
} finally {
  await browser.close();
}
