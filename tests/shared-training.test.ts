import { describe, expect, it } from 'vitest';
import { bestLineup, clubs } from '../supabase/functions/_shared/game/data';
import { initialize, publicView, transition } from '../supabase/functions/_shared/game/engine';
import { parseCommand } from '../supabase/functions/_shared/game/contracts';
import { protectedKeeper } from '../supabase/functions/_shared/game/minigames';

const club = clubs[0];
const outfield = club.players.filter(p => p.position !== 'GK');
const keepers = club.players.filter(p => p.position === 'GK');
const ids = outfield.slice(0, 2).map(p => p.id);
const command = (playerIds = ids, scores = [90, 90, 90, 90, 90]) => ({ type: 'train' as const, season: 1, round: 1, playerIds, scores });

describe('shared training', () => {
  it.each([
    [[90, 90, 90, 40, 90], 'fit'],
    [[40, 40, 90, 90, 90], 'normal'],
    [[40, 40, 40, 90, 90], 'injured'],
  ] as const)('applies one shared set of scores %j to both players as %s', (scores, outcome) => {
    const previous = initialize(club.id, 'shared');
    const result = transition(previous, command(ids, [...scores]));
    expect(publicView(result).training).toEqual(Object.fromEntries(ids.map(id => [id, outcome])));
    expect(previous.training).toBeUndefined();
    expect(() => transition(result, command([outfield[2].id]))).toThrow('TRAINING_LIMIT');
  });

  it('rejects an invalid group atomically, including duplicates, outsiders and already-trained players', () => {
    const state = initialize(club.id, 'invalid-shared');
    for (const playerIds of [[], [ids[0], ids[0]], [ids[0], 'unknown'], outfield.slice(0, 3).map(p => p.id)]) {
      expect(() => transition(state, command(playerIds))).toThrow();
      expect(state.training).toBeUndefined();
    }
    const trained = transition(state, command([ids[0]]));
    expect(() => transition(trained, command(ids))).toThrow('ALREADY_TRAINED');
    expect(trained.training!.players).toEqual({ [ids[0]]: 'fit' });
    expect(() => transition(trained, command(outfield.slice(1, 3).map(p => p.id)))).toThrow('TRAINING_LIMIT');
    expect(transition(trained, command([ids[1]])).training!.players).toEqual({ [ids[0]]: 'fit', [ids[1]]: 'fit' });
  });

  it('keeps one healthy keeper outside the group even if both would pass', () => {
    const state = initialize(club.id, 'group-keepers');
    expect(protectedKeeper(club, {}, keepers[1].id, [keepers[0].id])).toBe(true);
    expect(() => transition(state, command(keepers.map(p => p.id)))).toThrow('LAST_AVAILABLE_KEEPER');
    expect(state.training).toBeUndefined();
    const trained = transition(state, command([keepers[0].id, ids[0]], [0, 0, 0, 0, 0]));
    expect(publicView(trained).training).toEqual({ [keepers[0].id]: 'injured', [ids[0]]: 'injured' });
    expect(protectedKeeper(club, publicView(trained).training, keepers[1].id)).toBe(true);
  });

  it('blocks both injured players from a match, and keeps the fit bonus for both', () => {
    const lineup = bestLineup(club, '4-4-2');
    const starters = outfield.filter(p => p.position === 'FWD' && lineup.includes(p.id)).slice(0, 2);
    const playerIds = starters.map(p => p.id);
    const state = initialize(club.id, 'shared-match1');
    const injured = transition(state, command(playerIds, [0, 0, 0, 0, 0]));
    const start = { type: 'start' as const, season: 1, round: 1, formation: '4-4-2' as const, tactic: 'balanced' as const, lineup };
    for (const player of starters) {
      const eligible = { ...club, players: club.players.filter(p => playerIds.every(id => id === player.id || id !== p.id)) };
      expect(() => transition(injured, { ...start, lineup: bestLineup(eligible, '4-4-2') })).toThrow('PLAYER_INJURED');
    }
    const fit = transition(state, command(playerIds));
    const playing = transition(fit, start);
    for (const id of playerIds) expect(playing.pending!.flatMap(match => match.shots).some(shot => shot.playerId === id && shot.kind !== 'dt')).toBe(true);
    for (const shot of playing.pending!.flatMap(match => match.shots).filter(shot => playerIds.includes(shot.playerId) && shot.kind !== 'dt')) {
      expect(shot.attack).toBe(Math.min(100, club.players.find(p => p.id === shot.playerId)!.attack + 6));
    }
    const finished = transition(playing, { type: 'auto', season: 1, round: 1 });
    expect(publicView(finished).training).toEqual({});
  });
});

describe('shared training request validation', () => {
  it('accepts a group and retains the legacy single-player command', () => {
    expect(parseCommand(command())).toEqual(command());
    const legacy = { type: 'train', season: 1, round: 1, playerId: ids[0], scores: [90, 90, 90, 90, 90] };
    expect(parseCommand(legacy)).toEqual(legacy);
    expect(JSON.stringify(parseCommand(legacy))).toBe(JSON.stringify(legacy));
  });

  it.each([
    { playerIds: [] }, { playerIds: [ids[0], ids[0]] }, { playerIds: [ids[0], ids[1], outfield[2].id] },
    { playerIds: 'invalid' }, { playerIds: [null] }, { playerId: ids[0] },
    { scores: [90, 90] }, { scores: [90, 90, 90, 90, 101] },
  ])('rejects malformed or ambiguous input %j', extra => {
    expect(() => parseCommand({ ...command(), ...extra })).toThrow('INVALID_INPUT');
  });
});
