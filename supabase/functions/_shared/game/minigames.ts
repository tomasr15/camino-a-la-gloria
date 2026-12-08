// Minijuegos del modo carrera. El servidor asigna uno a cada ocasión controlable;
// el cliente solo decide cómo se juega y devuelve dirección/precisión o calidad.
import { clamp } from "./model.ts";
import type { Club } from "./model.ts";

export function emergencyKeeper(club: Club, training: Record<string, string>): string | null {
  const keepers = club.players.filter(player => player.position === "GK");
  if (!keepers.length || keepers.some(player => training[player.id] !== "injured")) return null;
  return [...keepers].sort((a, b) => b.saves - a.saves || a.id.localeCompare(b.id))[0].id;
}

export function protectedKeeper(club: Club, training: Record<string, string>, playerId: string, otherTrainees: readonly string[] = []): boolean {
  // A shared session must also leave a keeper outside the selected group.
  const available = club.players.filter(player => player.position === "GK" && training[player.id] !== "injured" && !otherTrainees.includes(player.id));
  return available.length === 1 && available[0].id === playerId;
}

/** Ocasiones de ataque: terminan en un remate (dirección + precisión). */
export const ATTACK_GAMES = [
  "timing", "picada", "leer-arquero", "primer-palo", "volea", "cabeza", "contra-reloj", "tiro-libre",
  "penal-decisivo", "pase-filtrado", "triangulacion", "elegi-pase", "cambio-frente", "gambeta", "cano",
  "pared", "posesion", "carrera", "control", "rebote", "duelo", "pateador"
] as const;
/** Solo aparece en los clásicos (Boca–River, Racing–Independiente). */
export const CLASSIC_GAME = "clasico";
/** Ocasiones del rival que defendés: atajada o quite (dirección leída + calidad). */
export const DEFENSE_GAMES = ["atajar-penal", "reflejos", "achicar", "barrida", "cruce", "offside", "despejar", "marca", "bloqueo", "arco-chico"] as const;
/** Momento del DT en el entretiempo: se juega con las stats del DT y cambia las ocasiones que siguen. */
export const DT_GAMES = ["saque-arco", "cambio-caliente", "charla", "leer-partido", "esquema", "arbitro", "lectura-rival", "simon", "canto", "calma"] as const;
/** Actividad de la previa (oficina del DT), una por fecha. */
export const PREP_GAMES = ["trivia", "memotest", "adivina", "conferencia", "plantel", "pronostico", "sopa", "ojeo", "fichaje"] as const;
/** Cinco ejercicios por jugador entrenado; en la fecha 1 se presentan como pretemporada. */
export const TRAINING_DRILLS = ["definicion", "jueguitos", "aire", "esquivar", "tanda"] as const;

export type AttackGame = typeof ATTACK_GAMES[number] | typeof CLASSIC_GAME;
export type DefenseGame = typeof DEFENSE_GAMES[number];
export type DtGame = typeof DT_GAMES[number];
export type PrepGame = typeof PREP_GAMES[number];
export type TrainingDrill = typeof TRAINING_DRILLS[number];
export type EventKind = "attack" | "defense" | "dt";

export const CONTROLLED_ATTACKS = 2;
export const CONTROLLED_DEFENSES = 2;
export const TRAINED_PER_ROUND = 2;
export const DRILL_PASS = 50;
/** Tope del efecto acumulado de previa y momento del DT sobre la conversión. */
export const MAX_BONUS = 0.12;

const CLASSICS: Array<[string, string]> = [["Boca Juniors", "River Plate"], ["Racing Club", "Independiente"]];
export function isClassic(homeName: string, awayName: string) {
  return CLASSICS.some(([a, b]) => (a === homeName && b === awayName) || (a === awayName && b === homeName));
}

/** Resultado de un entrenamiento: tres ejercicios fallados (de cinco) lesionan una fecha. */
export function trainingOutcome(scores: number[]): "fit" | "normal" | "injured" {
  const fails = scores.filter(s => s < DRILL_PASS).length;
  return fails >= 3 ? "injured" : fails <= 1 ? "fit" : "normal";
}

/** Stats del DT derivadas de la reputación (0-100): no requieren guardar nada nuevo. */
export function managerStats(reputation: number) {
  const base = 32 + reputation * 0.6;
  return {
    lectura: Math.round(clamp(base, 1, 99)),
    temple: Math.round(clamp(base - 4, 1, 99)),
    liderazgo: Math.round(clamp(base + 4, 1, 99))
  };
}

/** Bonus de la previa o del momento del DT a partir de la calidad 0-100. */
export function qualityBonus(quality: number, weight: number) {
  return ((clamp(quality, 0, 100) - 50) / 50) * weight;
}
