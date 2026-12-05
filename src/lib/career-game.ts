import type { View } from '../../supabase/functions/_shared/game/handler';
import type { Club, Command } from '../../supabase/functions/_shared/game/model';
import { errorStatus, invokeFunction, type FunctionsClient } from './functions';

export type GameSnapshot = { version: number; game: View | null; clubs: Club[]; isSynthetic: boolean };
export type GameReceipt = Pick<GameSnapshot, 'version' | 'game'>;
export type Decision = { requestId: string; expectedVersion: number; command: Command };
export class GameRequestError extends Error {
  constructor(public status: number | undefined, public reference: string | null) {
    super(status === 409 ? 'La partida cambió o no es compatible. Actualizá para consultar su estado.' : status === 401 ? 'Tu sesión venció. Volvé a iniciar sesión.' : 'No pudimos confirmar la operación. Reintentá la misma acción para recuperar su resultado.');
  }
}
export async function readGame(client: FunctionsClient) {
  const response = await invokeFunction<GameSnapshot>(client, 'game', { method: 'GET' });
  if (response.error || !response.data) throw new GameRequestError(errorStatus(response.error), response.requestId);
  return response.data;
}
export async function sendDecision(client: FunctionsClient, decision: Decision) {
  const response = await invokeFunction<GameReceipt>(client, 'game', { body: decision });
  if (response.error || !response.data) throw new GameRequestError(errorStatus(response.error), response.requestId);
  return response.data;
}

// League matches left outside their live screen settle automatically. Playoffs resume
// from persisted events, including the last confirmed penalty. Reuse auto and its
// version checks; a concurrent shot/exit may win, but never finish a new fixture.
export async function readSettledGame(client: FunctionsClient, expectedMatch?: { fixtureId: string; season: number }): Promise<GameSnapshot> {
  let snapshot = await readGame(client);
  const fixtureId = expectedMatch?.fixtureId ?? snapshot.game?.match?.id;
  const season = expectedMatch?.season ?? snapshot.game?.season;
  for (let attempt = 0; attempt < 3; attempt++) {
    const game = snapshot.game;
    if (game?.playoffs) return snapshot;
    if (game?.phase !== 'playing' || game.match?.id !== fixtureId || game.season !== season) return snapshot;
    try {
      const receipt = await sendDecision(client, { requestId: crypto.randomUUID(), expectedVersion: snapshot.version,
        command: { type: 'auto', season: game.season, round: game.round } });
      return { ...snapshot, ...receipt };
    } catch (error) {
      if (!(error instanceof GameRequestError) || error.status !== 409) throw error;
      snapshot = await readGame(client);
    }
  }
  throw new GameRequestError(409, null);
}

// Presentation-only estimate, stable for a fixture and its visible events.
export function simulatedPossession(season: number, fixtureId: string, homeId: string, events: { clubId: string; kind?: string | null }[]) {
  const hash = Array.from(`${season}/${fixtureId}`).reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 0);
  const balance = events.filter(event => event.kind !== 'dt').reduce((n, event) => n + (event.clubId === homeId ? 1 : -1), 0);
  const home = Math.max(35, Math.min(65, Math.round(50 + hash % 17 - 8 + balance * 1.5)));
  return { home, away: 100 - home };
}
export function careerOverview(game: View) {
  const fixtures = game.calendar.filter(f => f.home === game.clubId || f.away === game.clubId);
  const next = fixtures.find(f => f.round === game.round);
  const index = game.table.findIndex(row => row.clubId === game.clubId);
  const start = Math.max(0, Math.min(index - 2, game.table.length - 5));
  return { next, fixtures, nearby: game.table.slice(start, start + 5), standing: game.table[index] };
}
