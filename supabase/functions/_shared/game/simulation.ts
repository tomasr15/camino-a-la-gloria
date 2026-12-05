import { clamp } from "./model.ts";
import type { Club, Direction, Fixture, Match, Selection, Shot } from "./model.ts";
import { lineupPlayers, strength } from "./data.ts";
import { poisson, random, shuffle } from "./random.ts";
import { ATTACK_GAMES, CLASSIC_GAME, CONTROLLED_ATTACKS, CONTROLLED_DEFENSES, DEFENSE_GAMES, DT_GAMES } from "./minigames.ts";
export const directions: Direction[] = ["left", "center", "right"];
export function conversion(attack: number, saves: number, precision: number, sameDirection: boolean): number {
  return clamp(0.3 + 0.004 * precision + 0.003 * (attack - saves) - (sameDirection ? 0.2 : 0), 0.1, 0.9);
}
export function expectedGoals(attack: number, defense: number, home: boolean): number {
  return clamp(1.3 * attack / defense * (home ? 1.1 : 1), 0.2, 3.5);
}
// Mean of the automatic precision law (average of two independent uniforms),
// including goal-probability clamps. Numerical integration is deterministic.
export function automaticConversion(attack: number, saves: number): number {
  let total = 0;
  for (let i = 0; i < 100; i++) {
    const q = i + 0.5;
    const weight = q < 50 ? q / 2500 : (100 - q) / 2500;
    total += weight * (conversion(attack, saves, q, true) / 3 + 2 * conversion(attack, saves, q, false) / 3);
  }
  return total;
}
function opportunities(club: Club, opponent: Club, selection: Selection, other: Selection, meanGoals: number, seed: string, fit: string[] = []): Shot[] {
  const attackers = lineupPlayers(club, selection.formation, selection.lineup).filter(p => p.position === "FWD");
  const keeper = lineupPlayers(opponent, other.formation, other.lineup).find(p => p.position === "GK")!;
  const meanConversion = attackers.reduce((sum, p) => sum + automaticConversion(p.attack, keeper.saves), 0) / attackers.length;
  // Poisson thinning: target E[goals] = E[chances] * mean conversion.
  // Interactive precision can improve this expectation; there is no extra
  // precomputed score to which interactive goals could be added twice.
  const rng = random(seed + ":count");
  const count = poisson(meanGoals / meanConversion, rng);
  return Array.from({ length: count }, (_, i) => {
    const draw = random(seed + ":shot:" + i);
    const player = attackers[Math.floor(draw() * attackers.length)];
    return {
      id: seed.split(":").slice(-2).join("-") + "-" + i, minute: 1 + Math.floor(draw() * 90),
      // Trained players arrive in form: their chances are slightly better.
      clubId: club.id, playerId: player.id, attack: Math.min(100, player.attack + (fit.includes(player.id) ? 6 : 0)), saves: keeper.saves,
      keeper: directions[Math.floor(draw() * 3)], roll: draw(),
      automaticDirection: directions[Math.floor(draw() * 3)],
      automaticPrecision: (draw() + draw()) * 50,
      controlled: false, resolved: false, goal: null
    };
  });
}
const bounded = (p: number) => clamp(p, 0.05, 0.95);
/** Controlled attack: `offset` is the match bonus from the preparation and the manager moment. */
// Peso extra del minijuego en las ocasiones que juega el usuario (no cambia las simuladas):
// un remate perfecto suma 7,5 puntos de probabilidad de gol y uno muy malo resta lo mismo.
export const CONTROLLED_SHOT_WEIGHT = 0.0015;
// Cuánto baja la probabilidad de gol rival cada punto de calidad defensiva sobre 50.
export const DEFENSE_QUALITY_WEIGHT = 0.0045;
export function resolve(shot: Shot, direction: Direction, precision: number, offset = 0, controlled = false): void {
  shot.direction = direction; shot.precision = precision;
  const base = conversion(shot.attack, shot.saves, precision, direction === shot.keeper);
  const extra = controlled ? CONTROLLED_SHOT_WEIGHT * (precision - 50) : 0;
  shot.goal = shot.roll < (offset || extra ? bounded(base + offset + extra) : base);
  shot.resolved = true;
}
/**
 * Controlled defense of a rival chance. The rival shoots its automatic shot; the user
 * reads it (`dive`) and the defensive minigame quality (0-100) moves the probability.
 */
export function defend(shot: Shot, dive: Direction, quality: number, offset = 0): void {
  shot.direction = shot.automaticDirection; shot.precision = shot.automaticPrecision;
  shot.dive = dive; shot.quality = quality;
  const base = conversion(shot.attack, shot.saves, shot.automaticPrecision, dive === shot.automaticDirection);
  shot.goal = shot.roll < bounded(base - DEFENSE_QUALITY_WEIGHT * (quality - 50) - offset);
  shot.resolved = true;
}
export function decide(shot: Shot, quality: number): void {
  shot.quality = quality; shot.goal = null; shot.resolved = true;
}
export function resolveAutomatically(shot: Shot): void {
  if (shot.kind === "dt") return decide(shot, 50);
  resolve(shot, shot.automaticDirection, shot.automaticPrecision);
}
export interface MatchOptions { fit?: string[]; bonus?: number; classic?: boolean; neutral?: boolean }
export function simulateMatch(fixture: Fixture, home: Club, away: Club, homeSelection: Selection, awaySelection: Selection,
  homeConfidence: number, awayConfidence: number, rootSeed: string, controlledClubId: string, options: MatchOptions = {}): Match {
  const hs = strength(home, homeSelection, homeConfidence), as = strength(away, awaySelection, awayConfidence);
  const homeExpected = expectedGoals(hs.attack, as.defense, !options.neutral), awayExpected = expectedGoals(as.attack, hs.defense, false);
  const seed = rootSeed + ":" + fixture.id;
  const fit = (id: string) => (id === controlledClubId ? options.fit ?? [] : []);
  const shots = [
    ...opportunities(home, away, homeSelection, awaySelection, homeExpected, seed + ":" + home.id, fit(home.id)),
    ...opportunities(away, home, awaySelection, homeSelection, awayExpected, seed + ":" + away.id, fit(away.id))
  ].sort((a, b) => a.minute - b.minute || a.id.localeCompare(b.id));
  const involved = home.id === controlledClubId || away.id === controlledClubId;
  const games = random(seed + ":games");
  const attackGames: string[] = shuffle<string>([...ATTACK_GAMES], games), defenseGames: string[] = shuffle<string>([...DEFENSE_GAMES], games);
  if (options.classic) attackGames.unshift(CLASSIC_GAME);
  let attacks = 0, defenses = 0;
  for (const shot of shots) {
    if (involved && shot.clubId === controlledClubId && attacks < CONTROLLED_ATTACKS) {
      shot.controlled = true; shot.kind = "attack"; shot.minigame = attackGames[attacks++];
    } else if (involved && shot.clubId !== controlledClubId && defenses < CONTROLLED_DEFENSES) {
      shot.controlled = true; shot.kind = "defense"; shot.minigame = defenseGames[defenses++];
    } else resolveAutomatically(shot);
  }
  if (involved) {
    // Manager moment at half time: no goal, it changes the bonus of the chances that follow.
    const moment: Shot = {
      id: seed.split(":").slice(-1)[0] + "-dt", minute: 45, clubId: controlledClubId, playerId: "", attack: 0, saves: 0,
      keeper: "center", roll: 0, automaticDirection: "center", automaticPrecision: 50,
      controlled: true, resolved: false, goal: null, kind: "dt", minigame: shuffle([...DT_GAMES], games)[0]
    };
    const at = shots.findIndex(s => s.minute > 45);
    shots.splice(at < 0 ? shots.length : at, 0, moment);
  }
  return { ...fixture, homeSelection, awaySelection, homeExpected, awayExpected, shots, ...(involved && options.bonus ? { bonus: options.bonus } : {}) };
}
