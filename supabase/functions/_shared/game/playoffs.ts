import { clamp } from "./model.ts";
import type { Direction, GameState, Match, PlayoffResult, Shot } from "./model.ts";
import { cpuSelection, getClub, lineupPlayers } from "./data.ts";
import { confidence, offers, seasonBonus, table } from "./competition.ts";
import { random } from "./random.ts";
import { directions, simulateMatch } from "./simulation.ts";

export function score90(match: Match) {
  return { homeGoals: match.shots.filter(s => s.clubId === match.home && s.goal).length,
    awayGoals: match.shots.filter(s => s.clubId === match.away && s.goal).length };
}
export function penaltyScore(match: Match) {
  const attempts = match.shootout?.attempts ?? [];
  return { home: attempts.filter(s => s.clubId === match.home && s.goal).length,
    away: attempts.filter(s => s.clubId === match.away && s.goal).length };
}
/** Early closure in the first five; sudden death only after a complete pair. */
export function shootoutWinner(home: string, away: string, attempts: Shot[]): string | null {
  const taken = (id: string) => attempts.filter(s => s.resolved && s.clubId === id);
  const h = taken(home), a = taken(away), hg = h.filter(s => s.goal).length, ag = a.filter(s => s.goal).length;
  if (h.length <= 5 && a.length <= 5) {
    if (hg > ag + 5 - a.length) return home;
    if (ag > hg + 5 - h.length) return away;
  }
  if (h.length >= 5 && h.length === a.length && hg !== ag) return hg > ag ? home : away;
  return null;
}
export function resolvePenalty(shot: Shot, direction: Direction, quality: number, automatic = false) {
  const defense = !automatic && shot.kind === "defense";
  const aim = defense || automatic ? shot.automaticDirection : direction;
  const dive = defense ? direction : shot.keeper;
  const precision = defense || automatic ? shot.automaticPrecision : quality;
  // Penalties have a higher baseline than open play; skill and reading the side both matter.
  const chance = clamp(.72 + .003 * (shot.attack - shot.saves) + .003 * (precision - 50)
    - (aim === dive ? .25 : 0) - (defense ? .004 * (quality - 50) : 0), .05, .97);
  shot.direction = aim; shot.precision = precision;
  if (defense) { shot.dive = direction; shot.quality = quality; }
  shot.goal = shot.roll < chance; shot.resolved = true;
}
/** Creates only the next attempt. Hidden rolls remain server-side and stable across reloads. */
export function advanceShootout(match: Match, seed: string, controlled: string): void {
  match.shootout ??= { attempts: [], first: random(seed + ":" + match.id + ":first")() < .5 ? match.home : match.away, winner: null };
  const tanda = match.shootout;
  if (tanda.attempts.some(s => !s.resolved)) return;
  tanda.winner = shootoutWinner(match.home, match.away, tanda.attempts);
  if (tanda.winner) return;
  const index = tanda.attempts.length;
  const clubId = index % 2 === 0 ? tanda.first : tanda.first === match.home ? match.away : match.home;
  const rivalId = clubId === match.home ? match.away : match.home;
  const selection = clubId === match.home ? match.homeSelection : match.awaySelection;
  const rival = rivalId === match.home ? match.homeSelection : match.awaySelection;
  const shooters = lineupPlayers(getClub(clubId), selection.formation, selection.lineup).slice().sort((a,b) => b.attack-a.attack || a.id.localeCompare(b.id));
  const player = shooters[Math.floor(index / 2) % shooters.length];
  const keeper = lineupPlayers(getClub(rivalId), rival.formation, rival.lineup).find(p => p.position === "GK")!;
  const draw = random(seed + ":" + match.id + ":penalty:" + index);
  const involved = match.home === controlled || match.away === controlled;
  tanda.attempts.push({ id: match.id + "-pen-" + index, minute: 90, clubId, playerId: player.id,
    attack: player.attack, saves: keeper.saves, keeper: directions[Math.floor(draw()*3)], roll: draw(),
    automaticDirection: directions[Math.floor(draw()*3)], automaticPrecision: 40 + draw()*40,
    controlled: involved, resolved: false, goal: null, kind: clubId === controlled ? "attack" : "defense",
    minigame: clubId === controlled ? "penal-decisivo" : "atajar-penal" });
}
export function simulateShootout(match: Match, seed: string) {
  do {
    advanceShootout(match, seed, "");
    const shot = match.shootout!.attempts.find(s => !s.resolved);
    if (shot) resolvePenalty(shot, shot.automaticDirection, shot.automaticPrecision, true);
  } while (!match.shootout!.winner);
}
export function createPlayoffs(state: GameState): void {
  const qualified = table(state.results, state.seed, state.season).slice(0,4).map(r => r.clubId);
  state.playoffs = { qualified, results: [], champion: null, celebrationPending: false,
    fixtures: [[0,3],[1,2]].map(([h,a],i) => ({ id: `s${state.season}-semi-${i}`, round: 15, home: qualified[h], away: qualified[a], stage: "semifinal", neutral: true })) };
  state.round = 15; state.phase = "ready";
  if (!qualified.includes(state.clubId)) completeRemainingPlayoffs(state);
}
function record(state: GameState, match: Match): PlayoffResult {
  const score = score90(match), pens = penaltyScore(match);
  const winner = score.homeGoals === score.awayGoals ? match.shootout!.winner! : score.homeGoals > score.awayGoals ? match.home : match.away;
  const result = { id: match.id, round: match.round, home: match.home, away: match.away, stage: match.stage, neutral: true,
    ...score, winner, ...(match.shootout ? { homePenalties: pens.home, awayPenalties: pens.away } : {}) };
  state.playoffs!.results.push(result);
  return result;
}
function closeSeason(state: GameState, champion: string) {
  const p = state.playoffs!;
  p.champion = champion; p.celebrationPending = champion === state.clubId;
  const standings = table(state.results, state.seed, state.season);
  state.reputation = clamp(state.reputation + seasonBonus(state.clubId, standings.find(r => r.clubId === state.clubId)!.rank) + (champion === state.clubId ? 5 : 0), 0, 100);
  state.offers = offers(state.clubId, state.reputation, standings, state.seed, state.season);
  state.pending = null; state.phase = "finished"; state.round = 17;
}
function advanceBracket(state: GameState) {
  const p = state.playoffs!;
  const final = p.results.find(r => r.stage === "final");
  if (final) { closeSeason(state, final.winner); return; }
  const semis = p.fixtures.filter(f => f.stage === "semifinal").map(f => p.results.find(r => r.id === f.id));
  if (semis.every(Boolean) && !p.fixtures.some(f => f.stage === "final")) {
    p.fixtures.push({ id: `s${state.season}-final`, round: 16, home: semis[0]!.winner, away: semis[1]!.winner, stage: "final", neutral: true });
    state.round = 16;
  }
}
export function finishPlayoffRound(state: GameState) {
  const matches = state.pending!;
  for (const m of matches) record(state, m);
  const own = matches.find(m => m.home === state.clubId || m.away === state.clubId);
  if (own) state.lastMatch = own;
  state.pending = null; state.phase = "ready";
  advanceBracket(state);
  if (!state.playoffs!.champion && !state.playoffs!.fixtures.some(f => f.round === state.round && (f.home === state.clubId || f.away === state.clubId))) completeRemainingPlayoffs(state);
}
export function completeRemainingPlayoffs(state: GameState) {
  const p = state.playoffs!;
  while (!p.champion) {
    for (const f of p.fixtures.filter(f => !p.results.some(r => r.id === f.id))) {
      const h = getClub(f.home), a = getClub(f.away);
      const m = simulateMatch(f,h,a,cpuSelection(h,a,random(state.seed+f.id+":h")),cpuSelection(a,h,random(state.seed+f.id+":a")),confidence(h.id,state.results),confidence(a.id,state.results),state.seed,"",{neutral:true});
      const score = score90(m);
      if (score.homeGoals === score.awayGoals) simulateShootout(m,state.seed);
      record(state,m);
    }
    advanceBracket(state);
  }
}
