import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { initialize, publicView, transition } from '../supabase/functions/_shared/game/engine.ts';
import { bestLineup, clubs, getClub } from '../supabase/functions/_shared/game/data.ts';
import { managerStats, PREP_GAMES } from '../supabase/functions/_shared/game/minigames.ts';

const base = process.env.CAREER_BASE_URL ?? 'http://localhost:3100';
const api = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://demo.supabase.co';
const browser = await chromium.launch({ headless: true, ...(process.env.EDGE_EXECUTABLE ? { executablePath: process.env.EDGE_EXECUTABLE } : {}) });
const page = await browser.newPage({ viewport: { width: 1672, height: 941 } });
const errors = [], commands = [];
page.on('pageerror', error => errors.push(error.message));
let state = initialize(clubs.find(c => c.tier === 'low').id, 'office-screen');
state.reputation = 71;
let version = 1;
let titleTheme = false;
let holdPrepare = false, releasePrepare;
let holdRead = false, releaseRead;
const session = { access_token: 'test-token', refresh_token: 'test-refresh', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user: { id: 'office-screen', aud: 'authenticated', role: 'authenticated', email: 'test@example.invalid', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
await page.addInitScript(({ api, session }) => localStorage.setItem('sb-' + new URL(api).hostname.split('.')[0] + '-auth-token', JSON.stringify(session)), { api, session });
// Only the in-memory fixture receives commands. No real career is read or changed.
await page.route(api + '/**', async route => {
  const request = route.request(), url = request.url();
  const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'content-type': 'application/json' };
  const reply = body => route.fulfill({ status: 200, headers, body: JSON.stringify(body) });
  if (request.method() === 'OPTIONS') return reply({});
  if (url.includes('/functions/v1/careers')) return reply({ careers: [{ id: 'office-screen', manager_name: 'DT de prueba', reputation: state.reputation, created_at: '2026-01-01' }] });
  if (url.includes('/functions/v1/game')) {
    if (request.method() !== 'GET') {
      const decision = request.postDataJSON();
      commands.push(decision);
      assert.equal(decision.expectedVersion, version);
      assert.equal(decision.command.type, 'prepare');
      state = transition(state, decision.command); version++;
      if (holdPrepare) await new Promise(resolve => { releasePrepare = resolve; });
    } else if (holdRead) await new Promise(resolve => { releaseRead = resolve; });
    return reply({ version, game: { ...publicView(state), playoffTheme: titleTheme }, clubs, isSynthetic: true });
  }
  return reply(session);
});
const office = () => page.getByRole('region', { name: 'Oficina del DT', exact: true });
const choices = () => office().locator('[data-office-activity]');
const buttonColors = button => button.evaluate(el => ({ background: getComputedStyle(el).backgroundImage, color: getComputedStyle(el).color }));
let playColors;
async function open() {
  await page.goto(base + '/carrera');
  await page.getByRole('button', { name: 'Cargar mi carrera', exact: true }).click();
  playColors = await buttonColors(page.getByRole('button', { name: /^Jugar partido/ }));
  await page.getByRole('button', { name: /^Oficina del DT/ }).click();
  await page.locator('section[aria-label="Oficina del DT"]').waitFor();
}
async function refresh() {
  const before = Number(await page.locator('main[data-refreshes]').getAttribute('data-refreshes'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForFunction(count => Number(document.querySelector('main[data-refreshes]')?.getAttribute('data-refreshes')) > count && document.querySelector('main[data-refreshes]')?.getAttribute('aria-busy') === 'false', before);
}
async function expectCommand() {
  for (let i = 0; i < 100 && commands.length === 0; i++) await page.waitForTimeout(50);
  assert.equal(commands.length, 1, 'The activity saved during a refresh is sent once the refresh ends');
}
function nextRound() {
  const club = getClub(state.clubId);
  state = transition(state, { type: 'start', season: state.season, round: state.round, formation: '4-4-2', tactic: 'balanced', lineup: bestLineup(club, '4-4-2') });
  state = transition(state, { type: 'auto', season: state.season, round: state.round });
  version++;
}

try {
  mkdirSync('tmp/office-screen', { recursive: true });
  await open();
  const seen = new Map();
  const expected = [['memotest', 'pronostico', 'trivia'], ['plantel', 'fichaje', 'conferencia'], ['ojeo', 'adivina', 'sopa']];
  for (let round = 1; round <= 3; round++) {
    if (round > 1) { nextRound(); await refresh(); }
    assert.deepEqual(await choices().evaluateAll(els => els.map(el => el.dataset.officeActivity)), expected[round - 1], 'Original rotation is unchanged');
    for (const image of await choices().locator('img').all()) {
      await image.scrollIntoViewIfNeeded();
      await image.evaluate(img => img.decode());
      const src = await image.getAttribute('src');
      const id = src.split('/').at(-1).replace('.webp', '');
      assert.equal(src, '/images/office/' + id + '.webp');
      assert.ok(await image.evaluate(img => img.naturalWidth >= 900 && img.naturalHeight >= 600));
      seen.set(id, src);
    }
    await page.screenshot({ path: `tmp/office-screen/round-${round}.png`, fullPage: true });
  }
  assert.deepEqual([...seen.keys()].sort(), [...PREP_GAMES].sort(), 'Every activity has its own local image');
  assert.equal(new Set([...seen.values()].map(src => createHash('sha256').update(readFileSync('public' + src)).digest('hex'))).size, 9, 'All nine photographs are different');
  assert.equal(commands.length, 0, 'Browsing activities sends no game commands');

  // Return to the mockup combination with an unplayed local career.
  state = initialize(state.clubId, 'office-screen'); nextRound(); state.reputation = 71; version++;
  await refresh();
  const restingBorder = await choices().first().evaluate(el => getComputedStyle(el).borderColor);
  await choices().first().hover();
  await page.waitForFunction(border => getComputedStyle(document.querySelector('[data-office-activity]')).borderColor !== border, restingBorder);
  await choices().first().locator('img').click();
  await choices().first().getByRole('heading').click();
  assert.equal(await page.getByRole('dialog', { name: 'Oficina del DT', exact: true }).count(), 0, 'Clicking the photo or card title does not start an activity');
  assert.equal(commands.length, 0);
  assert.equal(await choices().first().getAttribute('role'), null, 'The card is not a button');
  for (const button of await choices().getByRole('button', { name: /^Iniciar actividad:/ }).all()) assert.deepEqual(await buttonColors(button), playColors, 'Start buttons reuse the Central play colors');
  const layouts = [];
  for (const [width, height] of [[1672, 941], [1440, 900], [1100, 720], [900, 600], [768, 1024], [760, 900], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'No horizontal overflow at ' + width);
    const boxes = await choices().evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
    assert.ok(boxes.every(b => Math.abs(b.width - boxes[0].width) < 1 && Math.abs(b.height - boxes[0].height) < 1), 'Activity cards have matching dimensions at ' + width);
    if (width > 760) {
      assert.ok(boxes.every(b => Math.abs(b.y - boxes[0].y) < 1), 'Desktop cards align in one row');
      assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'No page scrolling on desktop at ' + width + 'x' + height);
      assert.ok(boxes.every(b => b.y >= 0 && b.y + b.height <= height), 'All cards fit the desktop viewport');
      for (const button of await choices().getByRole('button').all()) assert.ok(await button.evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'Start actions stay visible');
      assert.ok(await office().evaluate(el => [...el.querySelectorAll('*')].every(node => !['auto', 'scroll'].includes(getComputedStyle(node).overflowY) || node.scrollHeight <= node.clientHeight + 1)), 'No internal scrolling panels');
    }
    else assert.ok(boxes[1].y >= boxes[0].y + boxes[0].height, 'Phones stack cards naturally');
    assert.equal(await office().getByText('1 actividad por fecha', { exact: true }).count(), 0, 'No top activity badge');
    assert.equal(await office().getByText('ATRIBUTOS DEL DT', { exact: true }).count(), 0, 'No attributes banner heading');
    for (const key of ['lectura', 'temple', 'liderazgo']) assert.equal(await office().locator(`[data-manager-stat="${key}"] dd`).textContent(), String(managerStats(state.reputation)[key]));
    layouts.push({ width, height });
    if (width === 1672 || width === 390) await page.screenshot({ path: `tmp/office-screen/office-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1672, height: 941 });
  state.reputation = 81; version++; await refresh();
  for (const key of ['lectura', 'temple', 'liderazgo']) assert.equal(await office().locator(`[data-manager-stat="${key}"] dd`).textContent(), String(managerStats(81)[key]), 'Stats update with reputation');
  titleTheme = true; version++; await refresh();
  await page.getByRole('button', { name: '← Volver a Central', exact: true }).click();
  const playoffColors = await buttonColors(page.getByRole('button', { name: /^Jugar partido/ }));
  await page.getByRole('button', { name: /^Oficina del DT/ }).click();
  assert.deepEqual(await buttonColors(choices().first().getByRole('button')), playoffColors, 'Playoff theme also reuses the Central colors');
  assert.notDeepEqual(playoffColors, playColors);
  titleTheme = false; version++; await refresh();
  await office().getByRole('button', { name: 'Iniciar actividad: Recibir al plantel', exact: true }).press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Oficina del DT', exact: true });
  await dialog.waitFor();
  assert.equal(commands.length, 0, 'Opening the original minigame does not save a result');
  await dialog.getByRole('button', { name: 'Empezar ▸', exact: true }).click();
  const options = dialog.locator('[class*="options"] button');
  const order = (await options.allTextContents()).map((text, index) => ({ index, attack: Number(/ataque (\d+)/.exec(text)?.[1]) })).sort((a, b) => b.attack - a.attack);
  assert.equal(order.length, 5);
  holdPrepare = true;
  for (const { index } of order.slice(0, -1)) await options.nth(index).click();
  // Returning to the tab starts a refresh; the activity ends while that read is still open.
  holdRead = true; releaseRead = undefined;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForFunction(() => document.querySelector('main[data-refreshes]')?.getAttribute('aria-busy') === 'true');
  await options.nth(order.at(-1).index).click();
  await page.getByText('Guardando la actividad…', { exact: true }).waitFor();
  assert.equal(commands.length, 0, 'The result waits for the refresh instead of racing it');
  assert.equal(typeof releaseRead, 'function'); releaseRead(); holdRead = false;
  await expectCommand();
  assert.equal(await page.getByRole('dialog', { name: 'Actividad completada', exact: true }).count(), 0, 'No completed receipt before the server confirms the save');
  assert.equal(typeof releasePrepare, 'function'); releasePrepare(); holdPrepare = false;
  const result = () => page.getByRole('dialog', { name: 'Actividad completada', exact: true });
  await result().waitFor();
  assert.equal(commands.length, 1, 'One activity submits exactly one existing prepare command');
  assert.deepEqual(Object.keys(commands[0].command).sort(), ['activity', 'quality', 'round', 'season', 'type']);
  assert.equal(commands[0].command.activity, 'plantel');
  assert.equal(state.preparation.activity, 'plantel');
  assert.equal(state.preparation.quality, commands[0].command.quality);
  assert.equal(await result().locator('[data-office-score]').textContent(), String(state.preparation.quality), 'The dialog uses the saved score');
  await result().getByText('Recibir al plantel', { exact: true }).waitFor();
  assert.ok(await result().getByRole('button', { name: 'Volver a Central', exact: true }).evaluate(el => el === document.activeElement), 'The result action receives focus');
  assert.equal(await page.locator('[data-office-activity] button:disabled').count(), 3, 'Completed activities cannot be started again behind the dialog');
  assert.match(await result().evaluate(el => getComputedStyle(el, '::backdrop').backdropFilter), /blur\(4px\)/);
  await page.mouse.click(15, 250);
  assert.ok(await result().isVisible(), 'Clicking outside the receipt does not dismiss it');
  for (const [width, height] of [[1672, 941], [900, 600], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    const box = await result().boundingBox();
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height, 'The complete result fits the viewport at ' + width);
    assert.ok(await result().evaluate(el => el.scrollHeight <= el.clientHeight + 1), 'Result content remains visible without scrolling at ' + width);
    if (width > 760) assert.ok(box.width > box.height * 2, 'Desktop receipt has a horizontal rectangular shape');
    if (width === 1672 || width === 390) await page.screenshot({ path: `tmp/office-screen/result-${width}.png` });
  }
  await result().getByRole('button', { name: 'Volver a Central', exact: true }).click();
  await page.getByRole('heading', { name: 'Próximo partido', exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.body.style.overflow), '', 'Closing the result restores body scrolling');
  assert.equal(commands.length, 1, 'Returning to Central does not save another command');
  await page.setViewportSize({ width: 1672, height: 941 });
  await open();
  await result().waitFor();
  assert.equal(commands.length, 1, 'Reload keeps the saved activity without resubmitting');
  await page.keyboard.press('Escape');
  await page.getByRole('heading', { name: 'Próximo partido', exact: true }).waitFor();
  assert.equal(await page.evaluate(() => document.body.style.overflow), '');
  for (const [quality, message] of [[0, 'pequeña desventaja'], [50, 'no cambia la preparación'], [84, 'mejor preparado'], [100, 'mejor preparado']]) {
    state.preparation.quality = quality; version++; await refresh();
    await page.getByRole('button', { name: /^Oficina del DT/ }).click();
    await result().waitFor();
    assert.equal(await result().locator('[data-office-score]').textContent(), String(quality));
    assert.ok((await result().innerText()).includes(message), 'Message reflects the existing bonus at ' + quality);
    await result().getByRole('button', { name: 'Volver a Central', exact: true }).click();
  }
  nextRound(); await refresh();
  await page.getByRole('button', { name: /^Oficina del DT/ }).click();
  assert.equal(await choices().count(), 3, 'Next round restores the existing choices');
  assert.deepEqual(errors, []);
  writeFileSync('tmp/office-screen/report.json', JSON.stringify({ passed: true, layouts, images: [...seen.keys()], commands: commands.length, errors }, null, 2));
  console.log('PASS Office screen: nine unique local photos, unchanged rotation, live reputation stats, responsive cards, original minigame and one saved prepare command (synthetic intercepted API)');
} finally { await browser.close(); }
