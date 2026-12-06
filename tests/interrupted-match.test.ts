import { describe, expect, it } from 'vitest';
import { initialize, publicView, transition } from '../supabase/functions/_shared/game/engine';
import { bestLineup, clubs } from '../supabase/functions/_shared/game/data';
import { readSettledGame, simulatedPossession, type Decision } from '../src/lib/career-game';
import type { FunctionsClient } from '../src/lib/functions';

function fixture(conflict = false) {
  const club = clubs.find(c => c.tier === 'low')!;
  let state = transition(initialize(club.id, 'browser-check'), { type: 'start', season: 1, round: 1, formation: '4-3-3', tactic: 'offensive', lineup: bestLineup(club, '4-3-3') });
  let version = 2;
  const commands: Decision[] = [];
  const client: FunctionsClient = { functions: { invoke: async (_name, options) => {
    if (options.method === 'GET') return { data: { version, game: publicView(state), clubs, isSynthetic: false }, error: null };
    const decision = options.body as unknown as Decision;
    commands.push(decision);
    if (conflict) {
      conflict = false;
      state = transition(state, { type: 'auto', season: 1, round: 1 });
      version++;
      return { data: null, error: { context: { status: 409 } } };
    }
    if (decision.command.type !== 'initialize') state = transition(state, decision.command);
    version++;
    return { data: { version, game: publicView(state) }, error: null };
  } } };
  return { client, commands };
}

describe('interrupted match recovery', () => {
  it('keeps a playoff in progress instead of automatically settling on reload or exit', async () => {
    const club=clubs[0];
    const state=transition(initialize(club.id,'resume'),{type:'start',season:1,round:1,formation:'4-4-2',tactic:'balanced',lineup:bestLineup(club,'4-4-2')});
    state.playoffs={qualified:[club.id],fixtures:[],results:[],champion:null,celebrationPending:false};
    const commands: unknown[]=[];
    const client: FunctionsClient={functions:{invoke:async (_name,options)=>{
      if(options.method!=='GET') commands.push(options.body);
      return {data:{version:5,game:publicView(state),clubs,isSynthetic:false},error:null};
    }}};
    const reloaded=await readSettledGame(client);
    expect(reloaded.game?.phase).toBe('playing');
    expect(reloaded.game?.match?.pendingEvent).toEqual(publicView(state).match?.pendingEvent);
    expect(commands).toHaveLength(0);
  });
  it('finishes once using auto and preserves confirmed results', async () => {
    const { client, commands } = fixture();
    const completed = await readSettledGame(client);
    expect(completed.game?.phase).toBe('ready');
    expect(completed.game?.results).toHaveLength(4);
    const reload = await readSettledGame(client);
    expect(reload.game?.results).toEqual(completed.game?.results);
    expect(commands.map(d => d.command.type)).toEqual(['auto']);
  });
  it('recovers a concurrent completion without another result', async () => {
    const { client, commands } = fixture(true);
    const completed = await readSettledGame(client);
    expect(completed.game?.results).toHaveLength(4);
    expect(commands).toHaveLength(1);
  });
  it('ignores an exit belonging to another fixture', async () => {
    const { client, commands } = fixture();
    const snapshot = await readSettledGame(client, { fixtureId: 'old-fixture', season: 1 });
    expect(snapshot.game?.phase).toBe('playing');
    expect(commands).toHaveLength(0);
  });
});

it('possession stays stable and complementary for the same fixture and events', () => {
  const events = [{ clubId: 'home' }, { clubId: 'away' }, { clubId: 'home' }];
  const value = simulatedPossession(1, 'fixture-1', 'home', events);
  expect(value.home + value.away).toBe(100);
  expect(value.home).toBeGreaterThanOrEqual(35);
  expect(value.home).toBeLessThanOrEqual(65);
  expect(simulatedPossession(1, 'fixture-1', 'home', events)).toEqual(value);
});
