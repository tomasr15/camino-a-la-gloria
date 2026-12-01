// Camisetas de los clubes del dataset: colores y diseño genéricos (sin escudos ni marcas).
export type Pattern = 'plain' | 'vstripes' | 'hband' | 'sash' | 'chevron' | 'halves';
export interface Kit {
  shirt: string; second: string; pattern: Pattern; trim: string;
  shorts: string; socks: string; sockBand: string; number: string;
}
export interface Look { skin: string; hair: string; style: 'short' | 'buzz' | 'curly' | 'long' | 'bald'; beard: boolean }

const K = (shirt: string, second: string, pattern: Pattern, trim: string, shorts: string, socks: string, sockBand: string, number: string): Kit =>
  ({ shirt, second, pattern, trim, shorts, socks, sockBand, number });

/** Titular y alternativa de cada club, por nombre del dataset. */
export const CLUB_KITS: Record<string, { home: Kit; away: Kit; keeper: Kit }> = {
  'Sarmiento Junin': { home: K('#1f7a3a', '#ffffff', 'plain', '#ffffff', '#ffffff', '#1f7a3a', '#ffffff', '#ffffff'), away: K('#ffffff', '#1f7a3a', 'hband', '#1f7a3a', '#1f7a3a', '#ffffff', '#1f7a3a', '#1f7a3a'), keeper: K('#f2c230', '#1b1b1b', 'plain', '#1b1b1b', '#1b1b1b', '#f2c230', '#1b1b1b', '#1b1b1b') },
  'Deportivo Riestra': { home: K('#151515', '#ffffff', 'plain', '#ffffff', '#151515', '#151515', '#ffffff', '#ffffff'), away: K('#ffffff', '#151515', 'plain', '#151515', '#ffffff', '#ffffff', '#151515', '#151515'), keeper: K('#2fb5a6', '#0f3b36', 'plain', '#0f3b36', '#0f3b36', '#2fb5a6', '#0f3b36', '#0f3b36') },
  'Barracas Central': { home: K('#c8202f', '#ffffff', 'vstripes', '#ffffff', '#ffffff', '#c8202f', '#ffffff', '#151515'), away: K('#ffffff', '#c8202f', 'chevron', '#c8202f', '#c8202f', '#ffffff', '#c8202f', '#c8202f'), keeper: K('#7a3fc2', '#2a1446', 'plain', '#2a1446', '#2a1446', '#7a3fc2', '#2a1446', '#ffffff') },
  'Independiente': { home: K('#c8102e', '#c8102e', 'plain', '#ffffff', '#1b2d6b', '#c8102e', '#ffffff', '#ffffff'), away: K('#ffffff', '#c8102e', 'plain', '#c8102e', '#ffffff', '#ffffff', '#c8102e', '#c8102e'), keeper: K('#3fa34d', '#13361a', 'plain', '#13361a', '#13361a', '#3fa34d', '#13361a', '#ffffff') },
  'Racing Club': { home: K('#7fc4ef', '#ffffff', 'vstripes', '#1b1b1b', '#1b1b1b', '#ffffff', '#7fc4ef', '#1b1b1b'), away: K('#3a2f6b', '#7fc4ef', 'plain', '#7fc4ef', '#3a2f6b', '#3a2f6b', '#7fc4ef', '#ffffff'), keeper: K('#f08a24', '#1c1c1c', 'plain', '#1c1c1c', '#1c1c1c', '#f08a24', '#1c1c1c', '#1c1c1c') },
  'Velez Sarsfield': { home: K('#ffffff', '#1d3c8f', 'chevron', '#1d3c8f', '#1d3c8f', '#ffffff', '#1d3c8f', '#1d3c8f'), away: K('#1d3c8f', '#ffffff', 'chevron', '#ffffff', '#ffffff', '#1d3c8f', '#ffffff', '#ffffff'), keeper: K('#d6d83a', '#272a10', 'plain', '#272a10', '#272a10', '#d6d83a', '#272a10', '#272a10') },
  'Boca Juniors': { home: K('#103f8f', '#f4c400', 'hband', '#f4c400', '#103f8f', '#103f8f', '#f4c400', '#f4c400'), away: K('#f4c400', '#103f8f', 'hband', '#103f8f', '#f4c400', '#f4c400', '#103f8f', '#103f8f'), keeper: K('#2b2b2b', '#e0e0e0', 'plain', '#e0e0e0', '#2b2b2b', '#2b2b2b', '#e0e0e0', '#e0e0e0') },
  'River Plate': { home: K('#f6f6f2', '#d0202e', 'sash', '#d0202e', '#151515', '#f6f6f2', '#d0202e', '#151515'), away: K('#d0202e', '#151515', 'sash', '#151515', '#d0202e', '#d0202e', '#151515', '#ffffff'), keeper: K('#2e7fd1', '#0d2440', 'plain', '#0d2440', '#0d2440', '#2e7fd1', '#0d2440', '#ffffff') }
};
const FALLBACK = CLUB_KITS['Sarmiento Junin'];
export const kitsOf = (clubName?: string) => (clubName && CLUB_KITS[clubName]) || FALLBACK;

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
}
function distance(a: string, b: string) {
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  return Math.hypot((x >> 16) - (y >> 16), ((x >> 8) & 255) - ((y >> 8) & 255), (x & 255) - (y & 255));
}
/** Camisetas del partido: el visitante usa la alternativa si se confunde con el local. */
export function matchKits(home: string, away: string) {
  const h = kitsOf(home), a = kitsOf(away);
  const clash = distance(h.home.shirt, a.home.shirt) < 120 || Math.abs(luminance(h.home.shirt) - luminance(a.home.shirt)) < 25 && distance(h.home.shirt, a.home.shirt) < 160;
  return { home: h.home, away: clash ? a.away : a.home, homeKeeper: h.keeper, awayKeeper: a.keeper };
}

const SKINS = ['#f1c7a3', '#e2a97a', '#c98d60', '#a8714b', '#7c4f31', '#5b3a24'];
const HAIRS = ['#121212', '#2b1a10', '#3b2416', '#6b4423', '#9a6a3a', '#c9a15f'];
const STYLES: Look['style'][] = ['short', 'buzz', 'curly', 'long', 'short', 'bald'];
/** Aspecto estable por jugador (mismo id, mismo jugador dibujado). */
export function lookOf(id: string): Look {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return { skin: SKINS[h % SKINS.length], hair: HAIRS[(h >>> 3) % HAIRS.length], style: STYLES[(h >>> 6) % STYLES.length], beard: ((h >>> 9) & 3) === 0 };
}
/** Dorsal estable a partir del orden del plantel. */
export function numberOf(id: string, ids: string[]) {
  const i = ids.indexOf(id);
  return i < 0 ? 0 : [1, 12, 2, 4, 6, 3, 13, 14, 5, 8, 10, 7, 11, 15, 16, 9, 19, 20][i] ?? i + 1;
}
export function surname(name: string) {
  return name.split(' ').slice(-1)[0].toUpperCase();
}
