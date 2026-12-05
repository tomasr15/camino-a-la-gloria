"use client";
import { useId, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import type { Kit, Look } from './kits';
import { Figure, shade } from './players';
import { usePlayerStyle, type PlayerStyle } from './player-style';
import s from './juegos.module.css';

export type Pose =
  | 'idle' | 'ready' | 'run' | 'kick' | 'header' | 'jump' | 'celebrate' | 'diveLeft' | 'diveRight'
  | 'slide' | 'point' | 'sad' | 'block';

const POSE: Record<Pose, string> = {
  idle: s.poseIdle, ready: s.poseReady, run: s.poseRun, kick: s.poseKick, header: s.poseHeader, jump: s.poseJump,
  celebrate: s.poseCelebrate, diveLeft: s.poseDiveLeft, diveRight: s.poseDiveRight, slide: s.poseSlide,
  point: s.posePoint, sad: s.poseSad, block: s.poseBlock
};

export { shade };
const OUTLINE = '#0c140f';

function Pattern({ kit, back }: { kit: Kit; back: boolean }) {
  const c = kit.second;
  switch (kit.pattern) {
    case 'vstripes': return <>{[-15, -7, 1, 9].map(x => <rect key={x} x={x} y={-106} width={4} height={42} fill={c} />)}</>;
    case 'hband': return <rect x={-18} y={-91} width={36} height={9} fill={c} />;
    case 'sash': return <path d={back ? 'M-16,-104 L-8,-104 L16,-74 L15,-66 L9,-66 Z' : 'M8,-106 L17,-102 L-8,-66 L-17,-68 Z'} fill={c} />;
    case 'chevron': return <path d="M-17,-101 L0,-84 L17,-101 L17,-94 L0,-77 L-17,-94 Z" fill={c} />;
    case 'halves': return <rect x={0} y={-106} width={18} height={42} fill={c} />;
    default: return null;
  }
}

/**
 * Jugador ilustrado de frente o de espaldas, con la camiseta de su club. Los pies quedan en (x, y).
 * Se dibuja en el estilo que eligió el usuario (o en `drawStyle`, para las vistas previas).
 * Las poses son animaciones CSS por grupos: cuerpo, piernas, brazos y cabeza.
 */
export function Player({ kit, look, number, name, pose = 'idle', x = 0, y = 0, scale = 1, facing = 'back', keeper = false, mirror = false, style, drawStyle }: {
  kit: Kit; look: Look; number?: number; name?: string; pose?: Pose; x?: number; y?: number; scale?: number;
  facing?: 'front' | 'back'; keeper?: boolean; mirror?: boolean; style?: CSSProperties; drawStyle?: PlayerStyle;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const chosen = usePlayerStyle();
  const drawn = drawStyle ?? chosen;
  return <g transform={`translate(${x},${y}) scale(${mirror ? -scale : scale},${scale})`} style={style}>
    <ellipse cx={0} cy={1.2} rx={drawn === 'cartoon' ? 25 : 21} ry={4.6} fill="#000" opacity={0.3} className={s.shadow} />
    <g className={`${s.fig} ${POSE[pose]}`}>
      <Figure style={drawn} kit={kit} look={look} number={number} name={name} back={facing === 'back'} keeper={keeper} uid={uid} />
    </g>
  </g>;
}

/** Pelota con gajos y sombra; gira mientras viaja. */
export function Ball({ x, y, r = 8, spin = true, style }: { x: number; y: number; r?: number; spin?: boolean; style?: CSSProperties }) {
  return <g transform={`translate(${x},${y})`} style={style}>
    <g className={spin ? s.ballSpin : undefined}>
      <circle r={r} fill="#fbfbf6" stroke="#5b625b" strokeWidth={r * 0.07} />
      <path d={`M0,${-r * 0.42} L${r * 0.4},${-r * 0.13} L${r * 0.25},${r * 0.34} L${-r * 0.25},${r * 0.34} L${-r * 0.4},${-r * 0.13} Z`} fill="#20242a" />
      <path d={`M0,${-r * 0.42} L0,${-r * 0.95} M${r * 0.4},${-r * 0.13} L${r * 0.9},${-r * 0.3} M${r * 0.25},${r * 0.34} L${r * 0.56},${r * 0.78} M${-r * 0.25},${r * 0.34} L${-r * 0.56},${r * 0.78} M${-r * 0.4},${-r * 0.13} L${-r * 0.9},${-r * 0.3}`} stroke="#20242a" strokeWidth={r * 0.1} />
      <circle r={r} fill="url(#ballShade)" />
    </g>
  </g>;
}

export function SceneDefs() {
  return <defs>
    <radialGradient id="ballShade" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" stopOpacity={0.55} /><stop offset="0.6" stopColor="#fff" stopOpacity={0} /><stop offset="1" stopColor="#000" stopOpacity={0.38} /></radialGradient>
    <linearGradient id="shirtShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#000" stopOpacity={0.28} /><stop offset="0.38" stopColor="#fff" stopOpacity={0.12} /><stop offset="0.62" stopColor="#fff" stopOpacity={0.05} /><stop offset="1" stopColor="#000" stopOpacity={0.3} /></linearGradient>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#070d0a" /><stop offset="1" stopColor="#1a2a20" /></linearGradient>
    <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2c5a2a" /><stop offset="1" stopColor="#428437" /></linearGradient>
    <pattern id="net" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0,6 L6,0 L12,6 L6,12 Z" fill="none" stroke="#f2f0df" strokeOpacity={0.32} strokeWidth={0.8} /></pattern>
    <pattern id="crowd" width="26" height="18" patternUnits="userSpaceOnUse">
      <circle cx="4" cy="6" r="3" fill="#c8d28c" opacity={0.35} /><circle cx="13" cy="5" r="3" fill="#e9e4cf" opacity={0.25} />
      <circle cx="21" cy="7" r="3" fill="#d3ef6a" opacity={0.3} /><circle cx="8" cy="14" r="3" fill="#9fb0a0" opacity={0.25} /><circle cx="18" cy="15" r="3" fill="#e9e4cf" opacity={0.2} />
    </pattern>
    <radialGradient id="flood" cx="50%" cy="0%" r="70%"><stop offset="0" stopColor="#fffbe0" stopOpacity={0.4} /><stop offset="1" stopColor="#fffbe0" stopOpacity={0} /></radialGradient>
    <linearGradient id="topGrass" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#2d5b2b" /><stop offset="1" stopColor="#367034" /></linearGradient>
  </defs>;
}

/** Estadio visto desde atrás del punto penal. `home` tiñe la tribuna con los colores del local. */
export function GoalScene({ children, shake = 0, crowdPulse = false, tint, label = 'Estadio con arco' }: { children?: ReactNode; shake?: number; crowdPulse?: boolean; tint?: [string, string]; label?: string }) {
  return <svg viewBox="0 0 800 460" className={s.scene} style={{ '--shake': `${shake}px` } as CSSProperties} role="img" aria-label={label}>
    <SceneDefs />
    <g className={shake > 0 ? s.shaking : undefined}>
      <rect width="800" height="460" fill="url(#sky)" />
      <rect x="0" y="40" width="800" height="110" fill="url(#crowd)" className={crowdPulse ? s.crowdPulse : undefined} />
      {tint && Array.from({ length: 16 }, (_, i) => <rect key={i} x={i * 50} y={58} width={50} height={6} fill={i % 2 ? tint[0] : tint[1]} opacity={0.45} />)}
      <rect x="0" y="40" width="800" height="110" fill="#0b1510" opacity={0.4} />
      {[90, 710].map(x => <g key={x}><rect x={x - 3} y="0" width="6" height="40" fill="#1a241d" /><rect x={x - 26} y="4" width="52" height="14" rx="2" fill="#fffbe0" opacity={0.9} /><circle cx={x} cy="11" r="90" fill="url(#flood)" /></g>)}
      <rect x="0" y="146" width="800" height="12" fill="#152219" />
      <path d="M0,158 L800,158 L800,460 L0,460 Z" fill="url(#grass)" />
      {[0, 1, 2, 3, 4, 5].map(i => <path key={i} d={`M0,${170 + i * 52} L800,${170 + i * 52} L800,${196 + i * 52} L0,${196 + i * 52} Z`} fill="#000" opacity={0.06} />)}
      <path d="M40,272 L760,272" stroke="#f2f0df" strokeOpacity={0.7} strokeWidth={2} />
      <path d="M180,272 L130,345 L670,345 L620,272" fill="none" stroke="#f2f0df" strokeOpacity={0.55} strokeWidth={2} />
      <circle cx="400" cy="405" r="3.5" fill="#f2f0df" opacity={0.8} />
      <path d="M232,122 L232,272 M568,122 L568,272" stroke="#000" strokeOpacity={0.25} strokeWidth={6} transform="translate(5,3)" />
      <path d="M244,132 L556,132 L548,262 L252,262 Z" fill="url(#net)" />
      <path d="M232,122 L244,132 M568,122 L556,132 M232,272 L252,262 M568,272 L548,262" stroke="#f2f0df" strokeOpacity={0.4} strokeWidth={1.2} />
      <path d="M232,272 L232,120 L568,120 L568,272" fill="none" stroke="#f7f7ee" strokeWidth={7} strokeLinejoin="round" />
      {children}
    </g>
  </svg>;
}

/** Cancha en vista cenital. */
export function TopPitch({ children, w = 800, h = 460, half = false, onPointerMove, onPointerDown, onPointerUp, className }: {
  children?: ReactNode; w?: number; h?: number; half?: boolean; className?: string;
  onPointerMove?: (e: PointerEvent<SVGSVGElement>) => void; onPointerDown?: (e: PointerEvent<SVGSVGElement>) => void; onPointerUp?: (e: PointerEvent<SVGSVGElement>) => void;
}) {
  return <svg viewBox={`0 0 ${w} ${h}`} className={`${s.scene} ${className ?? ''}`} onPointerMove={onPointerMove} onPointerDown={onPointerDown} onPointerUp={onPointerUp} role="img" aria-label="Cancha vista desde arriba">
    <SceneDefs />
    <rect width={w} height={h} fill="url(#topGrass)" />
    {Array.from({ length: 10 }, (_, i) => i % 2 ? <rect key={i} x={(w / 10) * i} y={0} width={w / 10} height={h} fill="#000" opacity={0.07} /> : null)}
    <g fill="none" stroke="#f2f0df" strokeOpacity={0.6} strokeWidth={2}>
      <rect x={20} y={20} width={w - 40} height={h - 40} />
      {half ? <>
        <rect x={w - 20 - 130} y={h / 2 - 120} width={130} height={240} />
        <rect x={w - 20 - 45} y={h / 2 - 55} width={45} height={110} />
        <path d={`M${w - 150},${h / 2 - 50} A70,70 0 0,0 ${w - 150},${h / 2 + 50}`} />
        <path d={`M20,${h / 2 - 70} A70,70 0 0,1 20,${h / 2 + 70}`} />
      </> : <>
        <path d={`M${w / 2},20 L${w / 2},${h - 20}`} />
        <circle cx={w / 2} cy={h / 2} r={58} />
        <rect x={20} y={h / 2 - 100} width={110} height={200} />
        <rect x={w - 130} y={h / 2 - 100} width={110} height={200} />
      </>}
    </g>
    {half && <rect x={w - 22} y={h / 2 - 32} width={14} height={64} fill="url(#net)" stroke="#f7f7ee" strokeWidth={3} />}
    {children}
  </svg>;
}

/** Jugador cenital: hombros con la camiseta del club, brazos, botines y número. */
export function TopPlayer({ kit, look, x, y, angle = 0, r = 15, active = false, dim = false, label, onClick, pulse = false, running = false }: {
  kit: Kit; look: Look; x: number; y: number; angle?: number; r?: number; active?: boolean; dim?: boolean;
  label?: string; onClick?: () => void; pulse?: boolean; running?: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const style = usePlayerStyle();
  // Mismo estilo que los jugadores de cuerpo entero: contorno, tamaño de cabeza y detalles.
  const line = style === 'cartoon' ? 2.4 : style === 'minimal' ? 0 : 1.2;
  const headR = style === 'cartoon' ? r * 0.64 : style === 'minimal' ? r * 0.46 : r * 0.5;
  const out = style === 'cartoon' ? '#101010' : OUTLINE;
  return <g transform={`translate(${x},${y})`} className={`${s.topPlayer} ${onClick ? s.clickable : ''} ${dim ? s.dim : ''}`} onClick={onClick} role={onClick ? 'button' : undefined} aria-label={label}>
    {onClick && <circle r={r * 2.2} fill="#000" opacity={0.001} />}
    {active && <circle r={r * 1.9} fill="none" stroke="#d3ef6a" strokeWidth={3} className={s.ringPulse} />}
    {pulse && <circle r={r * 1.6} fill="#d3ef6a" opacity={0.25} className={s.ringPulse} />}
    <ellipse cx={3} cy={4} rx={r * 1.2} ry={r * 0.85} fill="#000" opacity={0.25} />
    <g transform={`rotate(${angle})`}>
      <g className={running ? s.topRun : undefined}>
        <ellipse cx={r * 0.7} cy={-r * 0.38} rx={r * 0.42} ry={r * 0.2} fill="#16181a" />
        <ellipse cx={-r * 0.1} cy={r * 0.38} rx={r * 0.42} ry={r * 0.2} fill="#16181a" />
      </g>
      <ellipse cx={-r * 0.15} cy={-r * 0.98} rx={r * 0.3} ry={r * 0.34} fill={look.skin} stroke={out} strokeWidth={line * 0.7} />
      <ellipse cx={-r * 0.15} cy={r * 0.98} rx={r * 0.3} ry={r * 0.34} fill={look.skin} stroke={out} strokeWidth={line * 0.7} />
      <defs><clipPath id={`p${uid}`}>{style === 'minimal' ? <rect x={-r * 0.8} y={-r * 1.15} width={r * 1.6} height={r * 2.3} rx={r * 0.5} /> : <ellipse cx={0} cy={0} rx={r * 0.78} ry={r * 1.15} />}</clipPath></defs>
      {style === 'minimal' ? <rect x={-r * 0.8} y={-r * 1.15} width={r * 1.6} height={r * 2.3} rx={r * 0.5} fill={kit.shirt} /> : <ellipse cx={0} cy={0} rx={r * 0.78} ry={r * 1.15} fill={kit.shirt} />}
      <g clipPath={`url(#p${uid})`} transform="rotate(90)">
        <g transform={`scale(${r / 16})`}><g transform="translate(0,85)"><Pattern kit={kit} back /></g></g>
      </g>
      {line > 0 && <ellipse cx={0} cy={0} rx={r * 0.78} ry={r * 1.15} fill="none" stroke={out} strokeWidth={line} />}
      <circle cx={r * 0.05} cy={0} r={headR} fill={look.style === 'bald' ? look.skin : look.hair} stroke={out} strokeWidth={line * 0.7} />
    </g>
    {label !== '' && <text y={r + 15} textAnchor="middle" fontSize={12} fontWeight={800} fill="#f2f0df" fontFamily="Arial, sans-serif" stroke="#0b1510" strokeWidth={3} paintOrder="stroke">{label}</text>}
  </g>;
}
