import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
import { bestLineup, clubs } from '../supabase/functions/_shared/game/data.ts';

// Only newly-created disposable accounts in the local Supabase stack are used.
const local = JSON.parse(execFileSync(process.execPath, ['node_modules/supabase/dist/supabase.js', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
for (const url of [local.API_URL, local.DB_URL]) assert.ok(['127.0.0.1', 'localhost'].includes(new URL(url).hostname));
const admin = createClient(local.API_URL, local.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
async function user() {
  const email = `delete-fixture-${randomUUID()}@example.invalid`, password = `${randomUUID()}!Test8`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true }); assert.ifError(created.error);
  const client = createClient(local.API_URL, local.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const login = await client.auth.signInWithPassword({ email, password }); assert.ifError(login.error);
  return { client, id: created.data.user.id, token: login.data.session.access_token };
}
async function call(token, path, method = 'GET', body, origin = 'http://localhost:3000') {
  const response = await fetch(`${local.API_URL}/functions/v1/${path}`, { method, signal: AbortSignal.timeout(20000), headers: { apikey: local.ANON_KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}), Origin: origin, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: response.status, body: await response.json() };
}
const a = await user(), b = await user();
const created = await call(a.token, 'careers', 'POST', { managerName: 'Carrera descartable' }); assert.equal(created.status, 201);
const foreign = await call(b.token, 'careers', 'POST', { managerName: 'Carrera protegida' }); assert.equal(foreign.status, 201);
const id = created.body.career.id;
const initialized = await call(a.token, 'game', 'POST', { requestId: randomUUID(), expectedVersion: 0, command: { type: 'initialize', clubId: clubs[0].id } }); assert.equal(initialized.status, 200, JSON.stringify(initialized.body));
let game = await call(a.token, 'game', 'POST', { requestId: randomUUID(), expectedVersion: initialized.body.version, command: { type: 'start', season: 1, round: 1, formation: '4-4-2', tactic: 'balanced', lineup: bestLineup(clubs[0], '4-4-2') } }); assert.equal(game.status, 200, JSON.stringify(game.body));
if (game.body.game.phase === 'playing') game = await call(a.token, 'game', 'POST', { requestId: randomUUID(), expectedVersion: game.body.version, command: { type: 'auto', season: 1, round: 1 } });
assert.equal(game.status, 200);
const narrative = await call(a.token, 'narrative', 'POST', { season: 1, fixtureId: game.body.game.lastMatch.id }); assert.equal(narrative.status, 200, JSON.stringify(narrative.body));
const db = new pg.Client({ connectionString: local.DB_URL }); await db.connect();
try {
  async function counts(careerId) {
    const result = await db.query(`select
      (select count(*)::integer from public.careers where id=$1) careers,
      (select count(*)::integer from game_private.sessions where career_id=$1) sessions,
      (select count(*)::integer from game_private.receipts where career_id=$1) receipts,
      (select count(*)::integer from game_private.match_results where career_id=$1) results,
      (select count(*)::integer from narrative_private.events where career_id=$1) narratives`, [careerId]);
    return result.rows[0];
  }
  const before = await counts(id); for (const value of Object.values(before)) assert.ok(value > 0);
  assert.equal((await call(null, 'careers', 'DELETE', { careerId: id })).status, 401);
  assert.equal((await call(a.token, 'careers', 'DELETE', { careerId: id }, 'https://evil.example')).status, 403);
  assert.equal((await call(b.token, 'careers', 'DELETE', { careerId: id })).status, 404);
  assert.deepEqual(await counts(id), before);
  assert.equal((await call(a.token, 'careers', 'DELETE', { careerId: foreign.body.career.id })).status, 404);
  const deleted = await call(a.token, 'careers', 'DELETE', { careerId: id }); assert.equal(deleted.status, 200); assert.equal(deleted.body.deleted, true);
  assert.deepEqual(await counts(id), { careers: 0, sessions: 0, receipts: 0, results: 0, narratives: 0 });
  assert.equal((await call(a.token, 'careers')).body.careers.length, 0);
  assert.equal((await admin.auth.admin.getUserById(a.id)).data.user.id, a.id);
  assert.equal((await counts(foreign.body.career.id)).careers, 1);
  const replacement = await call(a.token, 'careers', 'POST', { managerName: 'Empezar otra vez' }); assert.equal(replacement.status, 201); assert.notEqual(replacement.body.career.id, id);
  assert.equal((await call(a.token, 'careers', 'DELETE', { careerId: id })).status, 404);
  assert.equal((await call(a.token, 'careers')).body.careers[0].id, replacement.body.career.id);
  assert.equal((await call(a.token, 'careers', 'POST', { managerName: 'Segunda simultánea' })).status, 409);
  assert.equal((await call(a.token, 'game', 'POST', { requestId: randomUUID(), expectedVersion: 0, command: { type: 'initialize', clubId: clubs[0].id } })).status, 200);
  console.log('PASS local career deletion: own data removed, account and other users preserved, stale retry harmless, replacement playable, one-career limit retained.');
} finally { await db.end(); }
