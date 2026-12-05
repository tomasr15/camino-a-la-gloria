"use client";
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import type { Club, Direction } from '../../../../supabase/functions/_shared/game/model';
import type { Kit, Look } from './kits';
import s from './juegos.module.css';

export type { Direction };
export interface Person { id: string; name: string; number: number; look: Look; kit: Kit; position?: string }
/** Todo lo que un minijuego necesita saber del partido para dibujarse. */
export interface MiniCtx {
  us: { name: string; kit: Kit; keeperKit: Kit };
  them: { name: string; kit: Kit; keeperKit: Kit };
  /** Protagonista: pateador, defensor, arquero o jugador entrenado. */
  player: Person;
  keeper: Person;
  rivalKeeper: Person;
  rival: Person;
  mates: Person[];
  rivals: Person[];
  clubs: Club[];
  manager: { lectura: number; temple: number; liderazgo: number };
  minute?: number;
  /** Lectura de la jugada rival que da el servidor en las ocasiones de defensa. */
  hint?: Direction;
  /** Marcador propio y del rival en el momento del minijuego. */
  score?: { us: number; them: number };
}
export interface MiniResult {
  /** Puntaje 0-100 (calidad que se manda al servidor en DT, previa y entrenamiento). */
  score: number;
  /** Para ataque y defensa: palo elegido y precisión 0-100. */
  direction?: Direction;
  precision?: number;
  title: string;
  detail?: string;
}
export interface MiniProps<C = object> {
  ctx: MiniCtx;
  skill: number;
  config: C;
  onDone: (result: MiniResult) => void;
}

export const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Stat 0-100 a habilidad 0-1 (30 o menos es el piso). */
export const skillOf = (stat: number) => clamp((stat - 30) / 65, 0, 1);
/** Interpola entre la versión difícil (habilidad 0) y la fácil (habilidad 1). */
export const tune = (skill: number, hard: number, easy: number) => lerp(hard, easy, clamp(skill, 0, 1));
/** Factor de tiempo de los juegos de habilidad (timing, reflejos, barras): más alto, más tiempo para reaccionar. */
export const TIME = 1.4;
/** Factor de tiempo de los juegos de decisión y lectura (DT, oficina): hay que leer antes de elegir. */
export const READ_TIME = 1.7;
/** Duración en segundos (o ms) de un juego de habilidad, ajustada por habilidad y por el factor de tiempo. */
export const secs = (skill: number, hard: number, easy: number) => tune(skill, hard, easy) * TIME;
/** Igual que `secs`, para los juegos de decisión y lectura. */
export const readSecs = (skill: number, hard: number, easy: number) => tune(skill, hard, easy) * READ_TIME;
export function precisionFromError(error: number, tolerance: number) {
  return tolerance <= 0 ? 0 : Math.round(clamp(100 - (Math.abs(error) / tolerance) * 100, 0, 100));
}
export const rand = () => Math.random();
export const pick = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];
export function shuffled<T>(items: readonly T[]) {
  const b = [...items];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

export function useRaf(fn: (dt: number) => void, active: boolean) {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; });
  useEffect(() => {
    if (!active) return;
    let id = 0, last = performance.now();
    const loop = (now: number) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; ref.current(dt); id = requestAnimationFrame(loop); };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [active]);
}

export function useKeys(map: Record<string, () => void>, active = true) {
  const ref = useRef(map);
  useEffect(() => { ref.current = map; });
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const fn = ref.current[e.key === ' ' ? 'Space' : e.key];
      if (fn) { e.preventDefault(); fn(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);
}

export function useTimeout() {
  const ids = useRef<number[]>([]);
  useEffect(() => () => ids.current.forEach(id => window.clearTimeout(id)), []);
  return useCallback((fn: () => void, ms: number) => { ids.current.push(window.setTimeout(fn, ms)); }, []);
}

const ICON: Record<Direction, string> = { left: '←', center: '↑', right: '→' };
export function DirectionPicker({ onPick, labels, disabled }: { onPick: (d: Direction) => void; labels?: Partial<Record<Direction, string>>; disabled?: boolean }) {
  useKeys({ ArrowLeft: () => onPick('left'), ArrowUp: () => onPick('center'), ArrowRight: () => onPick('right') }, !disabled);
  const text: Record<Direction, string> = { left: 'Palo izquierdo', center: 'Al medio', right: 'Palo derecho' };
  return <div className={s.choiceRow}>
    {(['left', 'center', 'right'] as Direction[]).map(d => <button key={d} type="button" className={s.choice} onClick={() => onPick(d)} disabled={disabled}>
      <span>{ICON[d]}</span>{labels?.[d] ?? text[d]}
    </button>)}
  </div>;
}

export function Meter({ value, zone, width, label, hint }: { value: number; zone: number; width: number; label: string; hint?: string }) {
  return <div className={s.meter} aria-label={label}>
    <div className={s.meterLabel}><span>{label}</span>{hint && <small>{hint}</small>}</div>
    <div className={s.meterTrack}>
      <i className={s.meterOk} style={{ left: `${(zone - width * 2.2) * 100}%`, width: `${width * 4.4 * 100}%` }} />
      <i className={s.meterSweet} style={{ left: `${(zone - width / 2) * 100}%`, width: `${width * 100}%` }} />
      <b className={s.meterCursor} style={{ left: `${value * 100}%` }} />
    </div>
  </div>;
}

export function TimerBar({ left, total }: { left: number; total: number }) {
  const pct = clamp(left / total, 0, 1);
  return <div className={s.timer}><i style={{ width: `${pct * 100}%`, background: pct < 0.3 ? '#ff7a59' : undefined }} /><span>{Math.max(0, left).toFixed(1)} s</span></div>;
}
export function Hud({ children }: { children: ReactNode }) { return <div className={s.hud}>{children}</div>; }
export function Banner({ text, tone = 'good' }: { text: string; tone?: 'good' | 'bad' | 'info' }) {
  return <div className={`${s.banner} ${tone === 'bad' ? s.bannerBad : tone === 'info' ? s.bannerInfo : ''}`} role="status">{text}</div>;
}
/** Convierte la posición de un puntero en coordenadas del viewBox del SVG. */
export function svgPoint(e: { clientX: number; clientY: number; currentTarget: Element }, w = 800, h = 460) {
  const r = e.currentTarget.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * w, y: ((e.clientY - r.top) / r.height) * h };
}
