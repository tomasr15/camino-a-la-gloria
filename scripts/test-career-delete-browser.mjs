import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { clubs } from '../supabase/functions/_shared/game/data.ts';

const base = process.env.CAREER_BASE_URL ?? 'http://localhost:3100';
const api = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://demo.supabase.co';
const browser = await chromium.launch({ headless: true, ...(process.env.EDGE_EXECUTABLE ? { executablePath: process.env.EDGE_EXECUTABLE } : {}) });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const session = { access_token: 'test-token', refresh_token: 'test-refresh', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user: { id: 'delete-browser', aud: 'authenticated', role: 'authenticated', email: 'delete-browser@example.invalid', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
const oldId = 'a1000000-0000-4000-8000-000000000001', newId = 'a1000000-0000-4000-8000-000000000002';
let careers = [{ id: oldId, manager_name: 'DT de la carrera anterior', reputation: 70, created_at: '2026-01-01' }];
let reads = 0, failDeletion = true;
const deletions = [], creations = [], errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.addInitScript(({ api, session }) => localStorage.setItem('sb-' + new URL(api).hostname.split('.')[0] + '-auth-token', JSON.stringify(session)), { api, session });
// Every function call stays in this disposable browser fixture.
await page.route(`${api}/**`, async route => {
  const request = route.request(), url = request.url();
  const reply = (body, status = 200) => route.fulfill({ status, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS', 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (request.method() === 'OPTIONS') return reply({});
  if (url.includes('/functions/v1/careers')) {
    if (request.method() === 'DELETE') {
      const body = request.postDataJSON(); deletions.push(body);
      assert.deepEqual(body, { careerId: oldId });
      if (failDeletion) { failDeletion = false; return reply({ error: 'STORAGE_UNAVAILABLE' }, 503); }
      careers = []; return reply({ deleted: true });
    }
    if (request.method() === 'POST') {
      const body = request.postDataJSON(); creations.push(body);
      careers = [{ id: newId, manager_name: body.managerName, reputation: 0, created_at: '2026-12-13' }];
      return reply({ career: careers[0] }, 201);
    }
    reads++; return reply({ careers });
  }
  if (url.includes('/functions/v1/game')) return reply({ version: 0, game: null, clubs, isSynthetic: true });
  return reply(session);
});
try {
  mkdirSync('tmp/career-delete', { recursive: true });
  await page.goto(`${base}/carrera`);
  const trash = () => page.getByRole('button', { name: 'Eliminar carrera', exact: true });
  await trash().waitFor();
  assert.equal(reads, 0, 'The access screen does not load a career automatically');
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.getByRole('button', { name: 'Cargar mi carrera', exact: true }).isVisible());
    assert.ok(await trash().isVisible());
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.screenshot({ path: `tmp/career-delete/access-${width}.png`, fullPage: true });
  }
  await trash().click();
  const dialog = () => page.getByRole('dialog', { name: '¿Eliminar tu carrera?', exact: true });
  await dialog().waitFor();
  assert.ok(await dialog().getByText('DT de la carrera anterior', { exact: true }).isVisible());
  assert.equal(deletions.length, 0, 'Opening confirmation never deletes anything');
  assert.ok(await dialog().getByRole('button', { name: 'Cancelar', exact: true }).evaluate(el => document.activeElement === el));
  await page.screenshot({ path: 'tmp/career-delete/confirm-mobile.png', fullPage: true });
  await page.keyboard.press('Escape');
  await dialog().waitFor({ state: 'detached' });
  assert.equal(deletions.length, 0, 'Escape safely cancels deletion');
  await page.setViewportSize({ width: 1440, height: 900 });
  await trash().click(); await dialog().waitFor();
  await page.screenshot({ path: 'tmp/career-delete/confirm-desktop.png', fullPage: true });
  await dialog().getByRole('button', { name: 'Cancelar', exact: true }).click();
  assert.equal(deletions.length, 0, 'Cancel safely closes the confirmation');
  await trash().click(); await dialog().waitFor();
  await dialog().getByRole('button', { name: 'Eliminar carrera', exact: true }).click();
  await dialog().getByRole('alert').waitFor();
  assert.equal(careers.length, 1, 'A failed request does not discard the career');
  await dialog().getByRole('button', { name: 'Eliminar carrera', exact: true }).click();
  await dialog().waitFor({ state: 'detached' });
  assert.equal(deletions.length, 2, 'Retry uses the same explicitly selected career ID');
  assert.equal(careers.length, 0);
  assert.ok(await page.getByText('Sesión iniciada', { exact: true }).isVisible(), 'Deleting a career keeps the account signed in');
  assert.ok(await trash().isDisabled(), 'No second deletion is offered for an empty account');
  await page.getByLabel('Nombre del director técnico', { exact: true }).fill('Una nueva oportunidad');
  await page.getByRole('button', { name: 'Guardar mi primera carrera ↗', exact: true }).click();
  await page.getByRole('heading', { name: 'Elegí tu club.', exact: true }).waitFor();
  assert.deepEqual(creations, [{ managerName: 'Una nueva oportunidad' }]);
  assert.equal(careers[0].id, newId);
  assert.deepEqual(errors, []);
  console.log('PASS career deletion UI: visible trash icon, explicit confirmation, safe cancellation, retryable failure, preserved login, and replacement career creation.');
} finally { await browser.close(); }
