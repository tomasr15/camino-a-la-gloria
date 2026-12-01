import type { Club, Direction, Player as DataPlayer } from '../../../../supabase/functions/_shared/game/model';
import type { MiniCtx, Person } from './core';
import { kitsOf, lookOf, matchKits, numberOf, type Kit } from './kits';

const kitsOfClub = (name: string) => kitsOf(name).home;

export const KITS_DT: Kit = { shirt: '#2b2f36', second: '#2b2f36', pattern: 'plain', trim: '#d3ef6a', shorts: '#2b2f36', socks: '#151515', sockBand: '#151515', number: '#d3ef6a' };
export const refereeKit: Kit = { shirt: '#f2d43a', second: '#151515', pattern: 'plain', trim: '#151515', shorts: '#151515', socks: '#151515', sockBand: '#f2d43a', number: '#151515' };

export function person(club: Club, p: DataPlayer, kit: Kit): Person {
  return { id: p.id, name: p.name, number: numberOf(p.id, club.players.map(x => x.id)), look: lookOf(p.id), kit, position: p.position };
}

/**
 * Arma el contexto visual de un minijuego: camisetas del partido, protagonista, arqueros y
 * compañeros/rivales reales del dataset. `lineup` es el once propio (si no hay, el plantel).
 */
export function buildCtx(input: {
  clubs: Club[]; ourId: string; rivalId: string; homeId: string; lineup?: string[]; rivalLineup?: string[];
  protagonistId?: string; rivalShooterId?: string; manager: MiniCtx['manager']; minute?: number; hint?: Direction | null;
  score?: { us: number; them: number }; training?: boolean;
}): MiniCtx {
  const our = input.clubs.find(c => c.id === input.ourId)!;
  const rival = input.clubs.find(c => c.id === input.rivalId) ?? our;
  const home = input.homeId === our.id ? our : rival, away = home === our ? rival : our;
  const kits = matchKits(home.name, away.name);
  const usKit = input.training ? kitsOfClub(our.name) : home === our ? kits.home : kits.away;
  // En el entrenamiento los suplentes usan pechera naranja.
  const themKit = input.training ? { ...usKit, shirt: '#ff8a3d', second: '#ff8a3d', pattern: 'plain' as const } : home === our ? kits.away : kits.home;
  const usKeeper = home === our ? kits.homeKeeper : kits.awayKeeper, themKeeper = home === our ? kits.awayKeeper : kits.homeKeeper;
  const ours = (input.lineup?.length ? input.lineup : our.players.map(p => p.id)).map(id => our.players.find(p => p.id === id)).filter((p): p is DataPlayer => !!p);
  const theirs = (input.rivalLineup?.length ? input.rivalLineup : rival.players.map(p => p.id)).map(id => rival.players.find(p => p.id === id)).filter((p): p is DataPlayer => !!p);
  const gk = ours.find(p => p.position === 'GK') ?? our.players.find(p => p.position === 'GK') ?? our.players[0];
  const protagonist = our.players.find(p => p.id === input.protagonistId) ?? ours.find(p => p.position === 'FWD') ?? ours[0] ?? our.players[0];
  // En el entrenamiento no hay once: el plantel se parte en dos grupos (compañeros y suplentes con pechera).
  const squad = our.players.filter(p => p.position !== 'GK' && p.id !== protagonist.id);
  const outfield = input.training ? squad.filter((_, i) => i % 2 === 0) : ours.filter(p => p.position !== 'GK' && p.id !== protagonist.id);
  const rivalsOut = input.training ? squad.filter((_, i) => i % 2 === 1) : theirs.filter(p => p.position !== 'GK');
  const rgk = input.training
    ? our.players.filter(p => p.position === 'GK').find(p => p.id !== gk.id) ?? gk
    : theirs.find(p => p.position === 'GK') ?? rival.players.find(p => p.position === 'GK') ?? rival.players[0];
  const shooterClub = input.training ? our : rival;
  const shooter = shooterClub.players.find(p => p.id === input.rivalShooterId) ?? rivalsOut.find(p => p.position === 'FWD') ?? rivalsOut[0] ?? shooterClub.players[0];
  const mates = outfield.length >= 4 ? outfield : squad.length >= 4 ? squad : our.players;
  const rivalsShown = rivalsOut.length >= 4 ? rivalsOut : input.training ? squad : rival.players.filter(p => p.position !== 'GK');
  return {
    us: { name: our.name, kit: usKit, keeperKit: usKeeper },
    them: { name: input.training ? 'Suplentes' : rival.name, kit: themKit, keeperKit: input.training ? usKeeper : themKeeper },
    player: person(our, protagonist, usKit),
    keeper: person(our, gk, usKeeper),
    rivalKeeper: input.training ? person(our, rgk, usKeeper) : person(rival, rgk, themKeeper),
    rival: person(shooterClub, shooter, themKit),
    mates: mates.map(p => person(our, p, usKit)),
    rivals: rivalsShown.map(p => person(shooterClub, p, themKit)),
    clubs: input.clubs,
    manager: input.manager,
    minute: input.minute,
    hint: input.hint ?? undefined,
    score: input.score
  };
}
