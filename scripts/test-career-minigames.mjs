import { chromium } from 'playwright';
import { initialize, publicView, transition, nextShot } from '../supabase/functions/_shared/game/engine.ts';
import { bestLineup, clubs } from '../supabase/functions/_shared/game/data.ts';
const base = process.env.CAREER_BASE_URL ?? 'http://localhost:3100', api = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://demo.supabase.co';
const browser = await chromium.launch({ headless: true, ...(process.env.EDGE_EXECUTABLE ? { executablePath: process.env.EDGE_EXECUTABLE } : {}) });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const club = clubs.find(c => c.tier === 'low');
let seed;
for (let i = 0; i < 100; i++) {
    const s = transition(initialize(club.id, 'probe' + i), { type: 'start', season: 1, round: 1, formation: '4-4-2', tactic: 'balanced', lineup: bestLineup(club, '4-4-2') });
    if (nextShot(s)?.kind === 'attack') {
        seed = 'probe' + i;
        break;
    }
}
let state = initialize(club.id, seed), version = 1, reject = 429;
let loseTrainingResponse = false;
const receipts = new Map();
const session = { access_token: 'test-token', refresh_token: 'test-refresh', expires_at: 4102444800, expires_in: 3600, token_type: 'bearer', user: { id: 'probe', aud: 'authenticated', role: 'authenticated', email: 'test@example.invalid', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' } };
await page.addInitScript(({ session, api }) => localStorage.setItem('sb-' + new URL(api).hostname.split('.')[0] + '-auth-token', JSON.stringify(session)), { session, api });
await page.route(api + '/**', async (route) => {
    const req = route.request(), url = req.url();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' };
    const reply = (data, status = 200) => route.fulfill({ status, headers, body: JSON.stringify(data) });
    if (req.method() === 'OPTIONS')
        return reply({});
    if (url.includes('/functions/v1/careers'))
        return reply({ careers: [{ id: 'probe', manager_name: 'Probe', reputation: 20, created_at: '2026-01-01' }] });
    if (url.includes('/functions/v1/game')) {
        if (req.method() === 'GET')
            return reply({ version, game: publicView(state), clubs, isSynthetic: false });
        const { command, requestId } = req.postDataJSON();
        if (receipts.has(requestId)) return reply(receipts.get(requestId));
        if (['shoot', 'train'].includes(command.type) && reject)
            return reply({ error: 'probe' }, reject);
        state = transition(state, command);
        version++;
        if (command.type === 'start')
            nextShot(state).minigame = 'timing';
        const receipt = { version, game: publicView(state) };
        receipts.set(requestId, receipt);
        if (command.type === 'train' && loseTrainingResponse) {
            loseTrainingResponse = false;
            return reply({ error: 'lost response after commit' }, 503);
        }
        return reply(receipt);
    }
    if (url.includes('/functions/v1/narrative'))
        return reply({ error: 'probe' }, 503);
    return reply(session);
});
async function dashboard() { await page.goto(base + '/carrera'); await page.getByRole('button', { name: 'Cargar mi carrera', exact: true }).click(); await page.getByRole('heading', { name: 'Próximo partido', exact: true }).waitFor(); }
try {
    await dashboard();
    await page.getByRole('button', { name: 'Jugar partido', exact: false }).click();
    await page.getByRole('button', { name: 'Empezar partido', exact: true }).click();
    await page.getByRole('button', { name: 'Empezar ▸', exact: true }).click();
    await page.getByRole('button', { name: 'Al medio', exact: false }).click();
    await page.waitForTimeout(1000);
    await page.keyboard.press('Space');
    await page.getByText(/No pudimos confirmar la operación/).waitFor();
    await page.waitForTimeout(3500);
    if (await page.getByRole('button', { name: 'Reintentar jugada' }).count() !== 1)
        throw new Error('Missing shot retry');
    reject = 409;
    await page.getByRole('button', { name: 'Reintentar jugada' }).click();
    await page.getByText('La partida cambió. Reintentá la jugada con el estado actualizado.').waitFor();
    if (state.phase !== 'playing') throw new Error('Conflict must preserve the live match');
    reject = 0;
    await page.getByRole('button', { name: 'Reintentar jugada' }).click();
    await page.getByRole('button', { name: 'Seguir el partido ▸' }).waitFor();
    if (version !== 3)
        throw new Error('Shot must commit once');
    // A clean ready fixture for the training persistence failure.
    state = initialize(club.id, seed);
    version = 1;
    reject = 503;
    await dashboard();
    await page.getByRole('button', { name: /^Entrenamiento/ }).click();
    await page.getByRole('button', { name: new RegExp(club.players.find(p => p.position === 'FWD').name) }).click();
    await page.getByRole('button', { name: new RegExp(club.players.filter(p => p.position === 'FWD')[1].name) }).click();
    await page.getByRole('button', { name: 'Iniciar entrenamiento', exact: true }).click();
    for (let i = 0; i < 80; i++) {
        if (await page.getByText('Guardando el entrenamiento…', { exact: true }).count())
            break;
        const start = page.getByRole('button', { name: 'Empezar ▸', exact: true });
        if (await start.count())
            await start.click();
        const middle = page.getByRole('button', { name: 'Al medio', exact: false });
        if (await middle.count())
            await middle.click();
        await page.keyboard.press('Space');
        await page.waitForTimeout(1000);
    }
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Reintentar entrenamiento' }).waitFor();
    reject = 0;
    loseTrainingResponse = true;
    const lostResponse = page.waitForResponse(response => response.url().includes('/functions/v1/game') && response.status() === 503);
    await dialog.getByRole('button', { name: 'Reintentar entrenamiento' }).click();
    await lostResponse;
    await dialog.getByRole('button', { name: 'Reintentar entrenamiento' }).click();
    await page.getByRole('button', { name: 'Volver al panel ▸' }).click();
    if (Object.keys(state.training.players).length !== 2 || version !== 2)
        throw new Error('Both training outcomes must commit once');
    if (new Set(Object.values(state.training.players)).size !== 1)
        throw new Error('Both players must receive the shared outcome');
    state = transition(initialize(club.id, seed), { type: 'start', season: 1, round: 1, formation: '4-4-2', tactic: 'balanced', lineup: bestLineup(club, '4-4-2') });
    state = transition(state, { type: 'auto', season: 1, round: 1 });
    version++;
    await page.goto(base + '/carrera/partido');
    await page.getByRole('heading', { name: 'Final del encuentro', exact: true }).waitFor();
    const expectedShots = state.lastMatch.shots.filter(shot => shot.clubId === club.id && shot.kind !== 'dt').length;
    const shownShots = await page.getByRole('region', { name: 'Estadísticas de ' + club.name, exact: true }).locator('div').filter({ has: page.locator('span', { hasText: /^Tiros$/ }) }).locator('strong').innerText();
    if (Number(shownShots) !== expectedShots)
        throw new Error('Incorrect shot count');
    if (await page.getByRole('listitem').filter({ hasText: 'Jugador' }).count())
        throw new Error('Fake manager shot');
    console.log('PASS PR28 shot retry, training retry and manager timeline');
}
finally {
    await browser.close();
}
