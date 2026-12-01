"use client";
import { useSyncExternalStore } from 'react';

/** Estilos de dibujo de los jugadores. Cada usuario elige el suyo; se guarda en su navegador. */
export type PlayerStyle = 'realista' | 'cartoon' | 'minimal';
export const PLAYER_STYLES: { id: PlayerStyle; name: string; desc: string }[] = [
  { id: 'realista', name: 'Realista', desc: 'Proporciones de jugador real, con volumen y caras con detalle.' },
  { id: 'cartoon', name: 'Cartoon cabezón', desc: 'Cabeza grande, contornos gruesos y caras expresivas.' },
  { id: 'minimal', name: 'Minimal', desc: 'Figuras planas y geométricas, sin caras: se lee todo de un vistazo.' }
];
export const DEFAULT_STYLE: PlayerStyle = 'realista';

const KEY = 'camino.estiloJugadores';
const listeners = new Set<() => void>();
const isStyle = (v: unknown): v is PlayerStyle => PLAYER_STYLES.some(s => s.id === v);
// Si el navegador no deja guardar, el cambio igual vale mientras la página está abierta.
let chosen: PlayerStyle | null = null;

function read(): PlayerStyle {
  if (chosen) return chosen;
  try {
    const v = window.localStorage.getItem(KEY);
    return isStyle(v) ? v : DEFAULT_STYLE;
  } catch {
    return DEFAULT_STYLE;
  }
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { chosen = null; fn(); } };
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage); };
}

/** Estilo elegido por este usuario (en el servidor, el de por defecto). */
export function usePlayerStyle(): PlayerStyle {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_STYLE);
}
export function setPlayerStyle(style: PlayerStyle) {
  chosen = style;
  try { window.localStorage.setItem(KEY, style); } catch { /* sin almacenamiento: vale para esta sesión */ }
  listeners.forEach(fn => fn());
}
