import { DATASET_CODE, ENGINE_VERSION, GameError, clamp } from "./model.ts";
import type { Command, Direction, GameState, Match, Result, Shot } from "./model.ts";
import { clubs, cpuSelection, dataset, getClub, lineupPlayers } from "./data.ts";
import { confidence, reputationDelta, schedule, table } from "./competition.ts";
import { random } from "./random.ts";
import { decide, defend, resolve, resolveAutomatically, simulateMatch } from "./simulation.ts";
import { MAX_BONUS, PREP_GAMES, TRAINED_PER_ROUND, emergencyKeeper, protectedKeeper, isClassic, managerStats, qualityBonus, trainingOutcome } from "./minigames.ts";

import { advanceShootout, createPlayoffs, finishPlayoffRound, penaltyScore, resolvePenalty, score90, simulateShootout } from "./playoffs.ts";

function assertSupportedVersion(state: GameState): void {
  if (state.engineVersion !== ENGINE_VERSION || state.datasetCode !== DATASET_CODE) throw new GameError("UNSUPPORTED_GAME_VERSION");
}

export function initialize(clubId: string, seed: string): GameState {
  if (getClub(clubId).tier !== "low") throw new GameError("INITIAL_CLUB_MUST_BE_LOW", 400);
  return { engineVersion: ENGINE_VERSION, datasetCode: DATASET_CODE, seed, season: 1, round: 1, clubId, reputation: 20, phase: "ready", results: [], offers: [], history: [], pending: null };
}
export function nextShot(state: GameState): Shot | undefined {
  return state.pending?.flatMap(m => [...m.shots, ...(m.shootout?.attempts ?? [])]).find(s => s.controlled && !s.resolved);
}
function finishRound(state: GameState): void {
  if (!state.pending || nextShot(state)) return;
  if (state.playoffs) {
    for (const match of state.pending) {
      const score = score90(match);
      if (score.homeGoals === score.awayGoals) {
        if (match.home === state.clubId || match.away === state.clubId) advanceShootout(match, state.seed, state.clubId);
        else simulateShootout(match, state.seed);
      }
    }
    if (nextShot(state)) return;
    finishPlayoffRound(state);
    return;
  }
  const results: Result[] = state.pending.map(m => ({
    id: m.id, round: m.round, home: m.home, away: m.away,
    homeGoals: m.shots.filter(s => s.clubId === m.home && s.goal).length,
    awayGoals: m.shots.filter(s => s.clubId === m.away && s.goal).length
  }));
  if (results.some(r => state.results.some(old => old.id === r.id))) throw new GameError("ROUND_ALREADY_COMMITTED");
  state.results.push(...results);
  // Keep the user's finished match: pending is cleared below and the client
  // still needs its final score and events.
  state.lastMatch = state.pending.find(m => m.home === state.clubId || m.away === state.clubId)!;
  const own = results.find(r => r.home === state.clubId || r.away === state.clubId)!;
  state.reputation = clamp(state.reputation + reputationDelta(state.clubId, own), 0, 100);
  state.round++; state.pending = null; state.phase = "ready";
  if (state.round === 15) createPlayoffs(state);
}
function currentTraining(state: GameState): Record<string, "fit" | "normal" | "injured"> {
  const t = state.training;
  const players = t && t.season === state.season && t.round === state.round ? t.players : {};
  const emergency = emergencyKeeper(getClub(state.clubId), players);
  return emergency ? { ...players, [emergency]: "normal" as const } : players;
}
function currentPreparation(state: GameState) {
  const p = state.preparation;
  return p && p.season === state.season && p.round === state.round ? p : null;
}
export function transition(previous: GameState, command: Exclude<Command, { type: "initialize" }>): GameState {
  assertSupportedVersion(previous);
  if (command.season !== previous.season) throw new GameError("STALE_SEASON");
  const state = structuredClone(previous);
  if (command.type === "celebrate") {
    if (state.phase !== "finished" || !state.playoffs?.champion || state.playoffs.champion !== state.clubId) throw new GameError("NO_CELEBRATION");
    state.playoffs.celebrationPending = false;
    return state;
  }
  if (command.type === "nextSeason") {
    if (state.phase !== "finished") throw new GameError("SEASON_NOT_FINISHED");
    if (state.playoffs?.celebrationPending) throw new GameError("CELEBRATION_PENDING");
    if (command.offerClubId !== null && !state.offers.includes(command.offerClubId)) throw new GameError("INVALID_OFFER", 400);
    state.history.push({ season: state.season, clubId: state.clubId, reputation: state.reputation, results: state.results, table: table(state.results, state.seed, state.season), ...(state.playoffs ? { playoffs: state.playoffs } : {}) });
    state.clubId = command.offerClubId ?? state.clubId;
    state.season++; state.round = 1; state.results = []; state.offers = []; state.pending = null; state.lastMatch = null; state.phase = "ready";
    delete state.training; delete state.preparation; delete state.playoffs;
    return state;
  }
  if (command.round !== state.round) throw new GameError("STALE_ROUND");
  if (command.type === "train") {
    if (state.phase !== "ready") throw new GameError("ROUND_NOT_READY");
    const club = getClub(state.clubId);
    const playerIds = command.playerIds ?? [command.playerId];
    if (playerIds.length < 1 || playerIds.length > TRAINED_PER_ROUND || new Set(playerIds).size !== playerIds.length) throw new GameError("INVALID_TRAINING", 400);
    if (playerIds.some(id => !club.players.some(p => p.id === id))) throw new GameError("UNKNOWN_PLAYER", 400);
    if (command.scores.length !== 5 || command.scores.some(s => !Number.isFinite(s) || s < 0 || s > 100)) throw new GameError("INVALID_TRAINING", 400);
    const current = currentTraining(state);
    if (playerIds.some(id => protectedKeeper(club, current, id, playerIds.filter(other => other !== id)))) throw new GameError("LAST_AVAILABLE_KEEPER", 400);
    if (playerIds.some(id => current[id])) throw new GameError("ALREADY_TRAINED");
    if (Object.keys(current).length + playerIds.length > TRAINED_PER_ROUND) throw new GameError("TRAINING_LIMIT");
    const outcome = trainingOutcome(command.scores);
    state.training = { season: state.season, round: state.round, players: { ...current, ...Object.fromEntries(playerIds.map(id => [id, outcome])) } };
    return state;
  }
  if (command.type === "prepare") {
    if (state.phase !== "ready") throw new GameError("ROUND_NOT_READY");
    if (!(PREP_GAMES as readonly string[]).includes(command.activity)) throw new GameError("UNKNOWN_ACTIVITY", 400);
    if (!Number.isFinite(command.quality) || command.quality < 0 || command.quality > 100) throw new GameError("INVALID_QUALITY", 400);
    if (currentPreparation(state)) throw new GameError("ALREADY_PREPARED");
    state.preparation = { season: state.season, round: state.round, activity: command.activity, quality: command.quality };
    return state;
  }
  if (command.type === "start") {
    if (state.phase !== "ready") throw new GameError("ROUND_NOT_READY");
    const user = getClub(state.clubId);
    lineupPlayers(user, command.formation, command.lineup);
    const training = currentTraining(state);
    if (command.lineup.some(id => training[id] === "injured")) throw new GameError("PLAYER_INJURED", 400);
    const fit = Object.keys(training).filter(id => training[id] === "fit");
    const prep = currentPreparation(state);
    const fixtures = state.playoffs?.fixtures ?? schedule(state.seed, state.season);
    state.pending = fixtures.filter(f => f.round === state.round).map(f => {
      const home = getClub(f.home), away = getClub(f.away);
      const homeSelection = home.id === state.clubId ? { formation: command.formation, tactic: command.tactic, lineup: command.lineup } : cpuSelection(home, away, random(state.seed + ":" + f.id + ":home-selection"));
      const awaySelection = away.id === state.clubId ? { formation: command.formation, tactic: command.tactic, lineup: command.lineup } : cpuSelection(away, home, random(state.seed + ":" + f.id + ":away-selection"));
      return simulateMatch(f, home, away, homeSelection, awaySelection, confidence(home.id, state.results), confidence(away.id, state.results), state.seed, state.clubId,
        { neutral: Boolean(f.neutral), fit, bonus: prep ? qualityBonus(prep.quality, 0.04) : 0, classic: isClassic(home.name, away.name) });
    });
    state.phase = "playing";
  } else {
    if (state.phase !== "playing") throw new GameError("NO_PENDING_ROUND");
    if (command.type === "auto") {
      for (const match of state.pending!) {
        for (const shot of match.shots) if (!shot.resolved) resolveAutomatically(shot);
        if (state.playoffs) {
          const score = score90(match);
          if (score.homeGoals === score.awayGoals) simulateShootout(match, state.seed);
        }
      }
    } else {
      const shot = nextShot(state);
      if (!shot || command.eventId !== shot.id) throw new GameError("STALE_EVENT");
      const kind = shot.kind ?? "attack";
      const match = state.pending!.find(m => (m.shots.includes(shot) || m.shootout?.attempts.includes(shot)))!;
      if (command.type === "decide") {
        if (kind !== "dt") throw new GameError("WRONG_EVENT_KIND");
        if (!Number.isFinite(command.quality) || command.quality < 0 || command.quality > 100) throw new GameError("INVALID_QUALITY", 400);
        decide(shot, command.quality);
        match.bonus = clamp((match.bonus ?? 0) + qualityBonus(command.quality, 0.06), -MAX_BONUS, MAX_BONUS);
      } else {
        if (kind !== (command.type === "shoot" ? "attack" : "defense")) throw new GameError("WRONG_EVENT_KIND");
        if (!["left", "center", "right"].includes(command.direction) || !Number.isFinite(command.precision) || command.precision < 0 || command.precision > 100) throw new GameError("INVALID_SHOT", 400);
        if (match.shootout?.attempts.includes(shot)) resolvePenalty(shot, command.direction, command.precision);
        else if (command.type === "shoot") resolve(shot, command.direction, command.precision, match.bonus ?? 0, true);
        else defend(shot, command.direction, command.precision, match.bonus ?? 0);
      }
    }
  }
  finishRound(state);
  return state;
}
/**
 * Lectura de la jugada rival: dice la verdad con más frecuencia cuanto mejor es el arquero
 * propio (shot.saves). Es determinista por ocasión, así que recargar no cambia la pista.
 */
function defenseHint(shot: Shot): Direction {
  const draw = random(shot.id + ":hint");
  const honest = draw() < clamp(0.55 + (shot.saves - 30) / 65 * 0.35, 0.55, 0.9);
  if (honest) return shot.automaticDirection;
  const others = (["left", "center", "right"] as Direction[]).filter(d => d !== shot.automaticDirection);
  return others[Math.floor(draw() * 2)];
}
function projectMatch(match: Match, visible: Shot[], pendingShot?: Shot) {
  return {
    id: match.id, round: match.round, home: match.home, away: match.away, stage: match.stage, neutral: match.neutral,
    shootout: match.shootout ? { ...penaltyScore(match), winner: match.shootout.winner, attempts: match.shootout.attempts.filter(s => s.resolved).map(s => ({ id:s.id, clubId:s.clubId, playerId:s.playerId, goal:s.goal })) } : null,
    homeSelection: match.homeSelection, awaySelection: match.awaySelection,
    homeGoals: visible.filter(s => s.clubId === match.home && s.goal).length,
    awayGoals: visible.filter(s => s.clubId === match.away && s.goal).length,
    events: [...visible, ...(match.shootout?.attempts.filter(s => s.resolved) ?? [])].map(s => ({ penalty: Boolean(match.shootout?.attempts.includes(s)), id: s.id, minute: s.minute, clubId: s.clubId, playerId: s.playerId, goal: s.goal, kind: s.kind ?? (s.controlled ? "attack" as const : null) })),
    pendingEvent: pendingShot ? { id: pendingShot.id, minute: pendingShot.minute, clubId: pendingShot.clubId, playerId: pendingShot.playerId, kind: pendingShot.kind ?? "attack" as const, minigame: pendingShot.minigame ?? null, hint: pendingShot.kind === "defense" ? defenseHint(pendingShot) : null } : null,
    bonus: Math.round((match.bonus ?? 0) * 1000) / 1000
  };
}
// Explicit public projection: never return root seed, keeper decision, future
// events, probability roll or automatic execution to a browser.
export function publicView(state: GameState) {
  assertSupportedVersion(state);
  const pendingShot = nextShot(state);
  const match = state.pending?.find(m => m.home === state.clubId || m.away === state.clubId);
  const visible = match?.shots.filter(s => s.resolved && (!pendingShot || match.shots.indexOf(pendingShot) < 0 || match.shots.indexOf(s) < match.shots.indexOf(pendingShot))) ?? [];
  const last = state.lastMatch;
  const standings = table(state.results, state.seed, state.season);
  return {
    engineVersion: state.engineVersion, datasetCode: state.datasetCode, isSynthetic: dataset.isSynthetic,
    season: state.season, round: state.round, phase: state.phase, clubId: state.clubId, reputation: state.reputation,
    confidence: Object.fromEntries(clubs.map(c => [c.id, confidence(c.id, state.results)])),
    calendar: [...schedule(state.seed, state.season), ...(state.playoffs?.fixtures ?? [])], results: state.results, table: standings,
    playoffs: state.playoffs ?? null,
    playoffTheme: Boolean(state.playoffs && (state.playoffs.celebrationPending || (state.phase !== "finished" && state.playoffs.qualified.includes(state.clubId) && !state.playoffs.results.some(r => (r.home === state.clubId || r.away === state.clubId) && r.winner !== state.clubId)))),
    tieBreakOrder: table([], state.seed, state.season).map(r => r.clubId),
    offers: state.offers, history: state.history,
    manager: managerStats(state.reputation),
    training: state.phase === "ready" ? currentTraining(state) : {},
    preparation: state.phase === "ready" ? currentPreparation(state) : null,
    match: match ? projectMatch(match, visible, pendingShot) : null,
    // Finished user match, fully resolved, so every shot is visible.
    lastMatch: last ? projectMatch(last, last.shots) : null
  };
}
