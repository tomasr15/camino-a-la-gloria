import { describe, expect, it } from 'vitest';
import { bestLineup, clubs } from '../supabase/functions/_shared/game/data';
import { initialize, publicView, transition } from '../supabase/functions/_shared/game/engine';
import { simulatedPossession } from '../src/lib/career-game';

describe('keeper availability', () => {
  const club = clubs.find(item => item.tier === 'low')!;
  const keepers = club.players.filter(player => player.position === 'GK');
  const train = (playerId: string) => ({ type: 'train' as const, season: 1, round: 1, playerId, scores: [0, 0, 0, 0, 0] });

  it('reserves the last healthy keeper on the server', () => {
    const state = transition(initialize(club.id, 'keepers'), train(keepers[0].id));
    expect(() => transition(state, train(keepers[1].id))).toThrow('LAST_AVAILABLE_KEEPER');
  });

  it('recovers legacy injuries consistently for the view and both formations', () => {
    const state = initialize(club.id, 'legacy-keepers');
    state.training = { season: 1, round: 1, players: Object.fromEntries(keepers.map(player => [player.id, 'injured' as const])) };
    const available = publicView(state).training;
    const keeper = [...keepers].sort((a, b) => b.saves - a.saves || a.id.localeCompare(b.id))[0];
    expect(available[keeper.id]).toBe('normal');
    for (const formation of ['4-4-2', '4-3-3'] as const) {
      const eligible = { ...club, players: club.players.filter(player => available[player.id] !== 'injured') };
      const playing = transition(state, { type: 'start', season: 1, round: 1, formation, tactic: 'balanced', lineup: bestLineup(eligible, formation) });
      expect(playing.phase).toBe('playing');
      expect(transition(playing, { type: 'auto', season: 1, round: 1 }).round).toBe(2);
    }
    expect(state.training.players[keeper.id]).toBe('injured');
  });
});

it('manager decisions do not alter possession', () => {
  const shots = [{ clubId: 'home' }, { clubId: 'away' }];
  expect(simulatedPossession(1, 'match', 'home', [...shots, { clubId: 'home', kind: 'dt' }]))
    .toEqual(simulatedPossession(1, 'match', 'home', shots));
});
