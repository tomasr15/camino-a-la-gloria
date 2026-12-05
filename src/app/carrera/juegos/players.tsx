"use client";
import type { ReactNode } from 'react';
import type { Kit, Look } from './kits';
import type { PlayerStyle } from './player-style';
import s from './juegos.module.css';

/**
 * Las tres maneras de dibujar a un jugador. Cada estilo se dibuja en su propia escala
 * (pies en `FOOT`, centro en x = 100) y se lleva a la de la escena: unos 133 de alto con
 * los pies en (0, 0). Las piernas, brazos y cabeza son grupos separados para que las
 * poses CSS (legL, legR, armL, armR, head) funcionen igual en los tres.
 */
export function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.max(0, Math.min(255, Math.round(c + 255 * amount)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

export interface FigureProps { kit: Kit; look: Look; number?: number; name?: string; back: boolean; keeper: boolean; uid: string }
interface Box { x: number; y: number; w: number; h: number }

const SCALE: Record<PlayerStyle, { k: number; foot: number }> = {
  realista: { k: 0.36, foot: 388 },
  cartoon: { k: 0.38, foot: 390 },
  minimal: { k: 0.375, foot: 384 }
};

/** Diseño de la camiseta del club dentro del torso (se recorta con el contorno). */
function KitPattern({ kit, back, box }: { kit: Kit; back: boolean; box: Box }) {
  const { x, y, w, h } = box, c = kit.second;
  switch (kit.pattern) {
    case 'vstripes': {
      const n = 5, sw = w / (n * 2);
      return <>{Array.from({ length: n }, (_, i) => <rect key={i} x={x + sw * (2 * i + 0.5)} y={y} width={sw} height={h} fill={c} />)}</>;
    }
    case 'hband': return <rect x={x} y={y + h * 0.36} width={w} height={h * 0.2} fill={c} />;
    case 'sash': return <path d={back ? `M${x},${y} L${x + w},${y + h}` : `M${x + w},${y} L${x},${y + h}`} stroke={c} strokeWidth={w * 0.22} />;
    case 'chevron': return <path d={`M${x - 4},${y + h * 0.08} L${x + w / 2},${y + h * 0.46} L${x + w + 4},${y + h * 0.08}`} stroke={c} strokeWidth={h * 0.13} fill="none" />;
    case 'halves': return <rect x={x + w / 2} y={y} width={w / 2} height={h} fill={c} />;
    default: return null;
  }
}

function BackPrint({ kit, number, name, nameY, numberY, size, outline }: { kit: Kit; number?: number; name?: string; nameY: number; numberY: number; size: number; outline: number }) {
  const edge = shade(kit.shirt, -0.45);
  return <>
    {name && <text x={100} y={nameY} textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight={800} fontSize={size * 0.27} letterSpacing={1} fill={kit.number} stroke={edge} strokeWidth={outline * 0.6} paintOrder="stroke">{name}</text>}
    {!!number && <text x={100} y={numberY} textAnchor="middle" fontFamily="Arial Black, Arial, sans-serif" fontWeight={900} fontSize={size} fill={kit.number} stroke={edge} strokeWidth={outline} paintOrder="stroke">{number}</text>}
  </>;
}

// --- A · Realista ------------------------------------------------------------------------------
const A_TORSO = 'M58,96 C78,84 122,84 142,96 L146,118 L138,190 C114,198 86,198 62,190 L54,118 Z';
const A_OUT = '#0b120e';

function RealistaHair({ look, back }: { look: Look; back: boolean }) {
  const h = look.hair, hi = shade(h, 0.14);
  if (look.style === 'bald') return back ? null : <path d="M88,30 Q100,26 112,30" stroke="#fff" strokeOpacity={0.25} strokeWidth={2} fill="none" />;
  if (back) {
    const long = look.style === 'long';
    return <>
      <path d={long ? 'M80,56 C77,28 92,21 100,21 C110,21 123,28 120,56 L122,100 Q100,106 78,100 Z' : 'M80,56 C77,28 92,21 100,21 C110,21 123,28 120,56 C118,72 108,80 100,80 C92,80 82,72 80,56 Z'} fill={h} opacity={look.style === 'buzz' ? 0.85 : 1} />
      {look.style === 'curly' && [[86, 32], [100, 27], [114, 32], [92, 44], [108, 44], [100, 58]].map(([cx, cy]) => <circle key={`${cx}${cy}`} cx={cx} cy={cy} r={7} fill={hi} opacity={0.55} />)}
      <path d="M88,30 Q100,25 112,30" stroke={hi} strokeWidth={2} fill="none" />
    </>;
  }
  if (look.style === 'buzz') return <path d="M81,46 C81,29 90,23 100,23 C110,23 119,29 119,46 C114,37 108,34 100,34 C92,34 86,37 81,46 Z" fill={h} opacity={0.85} />;
  if (look.style === 'curly') return <>
    <path d="M80,52 C78,30 90,22 100,22 C112,22 122,30 120,52 C116,40 108,36 100,37 C90,37 84,42 80,52 Z" fill={h} />
    {[[84, 34], [92, 26], [100, 23], [108, 26], [116, 34]].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r={7} fill={h} />)}
    {[[90, 28], [106, 26]].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r={3} fill={hi} opacity={0.6} />)}
  </>;
  if (look.style === 'long') return <>
    <path d="M78,84 C72,40 84,20 100,20 C116,20 128,40 122,84 L116,84 C118,62 116,46 100,40 C84,46 82,62 84,84 Z" fill={h} />
    <path d="M82,46 C86,32 96,30 100,32 C104,30 114,32 118,46 C110,40 104,40 100,42 C96,40 90,40 82,46 Z" fill={h} />
    <path d="M80,40 Q100,30 120,40" stroke="#f2f0df" strokeWidth={3} fill="none" opacity={0.85} />
  </>;
  return <path d="M80,52 C78,30 90,22 100,22 C112,22 122,30 120,52 C116,40 108,36 98,37 C90,38 84,42 80,52 Z" fill={h} />;
}

function Realista({ kit, look, number, name, back, keeper, uid }: FigureProps) {
  const skin = look.skin, skinDark = shade(skin, -0.16), skinLight = shade(skin, 0.07);
  const sockDark = shade(kit.socks, -0.2), shortsDark = shade(kit.shorts, -0.18);
  const leg = (side: -1 | 1) => {
    const sx = 100 + side * 12;
    const toe = side * 8;
    return <g className={side < 0 ? s.legL : s.legR}>
      <path d={`M${sx - 12},230 C${sx - 15},258 ${sx - 13},284 ${sx - 9},302 C${sx - 12},322 ${sx - 11},346 ${sx - 7},370 L${sx + 8},370 C${sx + 11},346 ${sx + 12},322 ${sx + 9},302 C${sx + 14},284 ${sx + 15},258 ${sx + 12},230 Z`} fill={`url(#al${uid})`} stroke={A_OUT} strokeWidth={1.3} />
      <path d={`M${sx - 3},244 Q${sx - 5},270 ${sx - 2},292`} stroke={skinLight} strokeWidth={2.4} fill="none" opacity={0.5} />
      <path d={`M${sx - 11},306 C${sx - 12},326 ${sx - 10},348 ${sx - 7},370 L${sx + 8},370 C${sx + 11},348 ${sx + 12},326 ${sx + 10},306 Z`} fill={kit.socks} stroke={A_OUT} strokeWidth={1.3} />
      <path d={`M${sx + 3},310 C${sx + 6},330 ${sx + 6},350 ${sx + 4},368`} stroke={sockDark} strokeWidth={4} fill="none" opacity={0.6} />
      <rect x={sx - 11.5} y={306} width={22} height={7} fill={kit.sockBand} />
      <path d={`M${sx - 8},369 C${sx - 11},378 ${sx - 10},386 ${sx - 2},388 L${sx + toe + 10},388 C${sx + toe + 13},384 ${sx + toe + 8},376 ${sx + 9},369 Z`} fill="#17191c" stroke={A_OUT} strokeWidth={1.3} />
      <path d={`M${sx - 6},381 L${sx + toe + 6},378`} stroke={kit.trim} strokeWidth={2.4} strokeLinecap="round" />
    </g>;
  };
  const arm = (side: -1 | 1) => {
    const x = (d: number) => 100 + side * d;
    const sleeveEnd = keeper ? 180 : 128;
    return <g className={side < 0 ? s.armL : s.armR}>
      {!keeper && <path d={`M${x(40)},128 C${x(44)},150 ${x(47)},166 ${x(47)},182 L${x(37)},182 C${x(36)},166 ${x(36)},148 ${x(38)},128 Z`} fill={`url(#al${uid})`} stroke={A_OUT} strokeWidth={1.2} />}
      <path d={`M${x(40)},98 C${x(52)},102 ${x(55)},116 ${x(54)},${sleeveEnd} L${x(keeper ? 36 : 38)},${sleeveEnd} C${x(37)},116 ${x(36)},104 ${x(34)},98 Z`} fill={side < 0 ? shade(kit.shirt, -0.12) : kit.shirt} stroke={A_OUT} strokeWidth={1.2} />
      <path d={`M${x(keeper ? 36 : 38)},${sleeveEnd - 6} L${x(54)},${sleeveEnd - 6} L${x(54)},${sleeveEnd} L${x(keeper ? 36 : 38)},${sleeveEnd} Z`} fill={kit.trim} />
      {keeper
        ? <g><rect x={x(42) - 9} y={178} width={18} height={20} rx={6} fill="#f4f4ee" stroke={A_OUT} strokeWidth={1.2} /><rect x={x(42) - 9} y={178} width={18} height={6} rx={2} fill={kit.trim} /></g>
        : <ellipse cx={x(42)} cy={188} rx={6.5} ry={8} fill={skin} stroke={A_OUT} strokeWidth={1.2} />}
    </g>;
  };
  return <>
    <defs>
      <linearGradient id={`al${uid}`} x1="0" x2="1"><stop offset="0" stopColor={skinDark} /><stop offset=".5" stopColor={skin} /><stop offset="1" stopColor={skinDark} /></linearGradient>
      <radialGradient id={`af${uid}`} cx=".42" cy=".4" r=".7"><stop offset="0" stopColor={skinLight} /><stop offset=".7" stopColor={skin} /><stop offset="1" stopColor={skinDark} /></radialGradient>
      <linearGradient id={`as${uid}`} x1="0" x2="1"><stop offset="0" stopColor="#000" stopOpacity={0.3} /><stop offset=".45" stopColor="#fff" stopOpacity={0.1} /><stop offset=".7" stopColor="#fff" stopOpacity={0.02} /><stop offset="1" stopColor="#000" stopOpacity={0.28} /></linearGradient>
      <clipPath id={`ac${uid}`}><path d={A_TORSO} /></clipPath>
    </defs>
    {leg(-1)}{leg(1)}
    <path d="M60,186 L140,186 L146,240 Q124,244 104,240 L100,224 L96,240 Q76,244 54,240 Z" fill={kit.shorts} stroke={A_OUT} strokeWidth={1.3} />
    <path d="M56,236 L60,190 L64,190 L61,238 Z M144,236 L140,190 L136,190 L139,238 Z" fill={kit.trim} />
    <path d="M86,196 Q84,216 88,238" stroke={shortsDark} strokeWidth={3} fill="none" opacity={0.5} />
    {arm(-1)}{arm(1)}
    <path d={A_TORSO} fill={kit.shirt} />
    <g clipPath={`url(#ac${uid})`}>
      <KitPattern kit={kit} back={back} box={{ x: 50, y: 84, w: 100, h: 116 }} />
      <rect x={50} y={84} width={100} height={116} fill={`url(#as${uid})`} />
      <path d="M80,104 Q76,140 82,186 M120,104 Q124,140 118,186" stroke="#000" strokeWidth={2} fill="none" opacity={0.12} />
    </g>
    <path d={A_TORSO} fill="none" stroke={A_OUT} strokeWidth={1.4} />
    {back
      ? <><path d="M88,87 Q100,93 112,87" stroke={kit.trim} strokeWidth={4} fill="none" /><BackPrint kit={kit} number={number} name={name} nameY={116} numberY={176} size={34} outline={2.6} /></>
      : <>
        <path d="M89,87 L100,100 L111,87" stroke={kit.trim} strokeWidth={4} fill="none" strokeLinejoin="round" />
        {!!number && <text x={100} y={122} textAnchor="middle" fontFamily="Arial Black, Arial, sans-serif" fontWeight={900} fontSize={17} fill={kit.number} stroke={shade(kit.shirt, -0.45)} strokeWidth={1.6} paintOrder="stroke">{number}</text>}
      </>}
    <path d="M92,74 L108,74 L110,90 Q100,95 90,90 Z" fill={skinDark} />
    <g className={s.head}>
      <ellipse cx={79} cy={58} rx={4} ry={7} fill={skinDark} stroke={A_OUT} strokeWidth={1} />
      <ellipse cx={121} cy={58} rx={4} ry={7} fill={skinDark} stroke={A_OUT} strokeWidth={1} />
      <path d="M80,50 C80,30 90,24 100,24 C110,24 120,30 120,50 C120,70 112,84 100,85 C88,84 80,70 80,50 Z" fill={back ? skin : `url(#af${uid})`} stroke={A_OUT} strokeWidth={1.2} />
      {!back && <>
        {look.beard && <path d="M83,64 Q85,83 100,87 Q115,83 117,64 Q110,76 100,77 Q90,76 83,64 Z" fill={look.hair} opacity={0.8} />}
        <path d="M86,50 Q92,46 97,49 M103,49 Q108,46 114,50" stroke={look.hair} strokeWidth={2.4} fill="none" strokeLinecap="round" />
        <ellipse cx={91.5} cy={57} rx={4} ry={2.6} fill="#f6f3ea" /><ellipse cx={108.5} cy={57} rx={4} ry={2.6} fill="#f6f3ea" />
        <circle cx={92} cy={57} r={1.9} fill="#2b1a0f" /><circle cx={108} cy={57} r={1.9} fill="#2b1a0f" />
        <path d="M100,58 Q98,66 96,69 Q100,71 103,69" stroke={skinDark} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <path d="M93,76 Q100,79 107,76" stroke="#6b2f22" strokeWidth={2} fill="none" strokeLinecap="round" />
      </>}
      <RealistaHair look={look} back={back} />
    </g>
  </>;
}

// --- B · Cartoon cabezón -----------------------------------------------------------------------
const B_TORSO = 'M58,178 Q100,164 142,178 L160,206 L140,214 L136,256 Q100,266 64,256 L60,214 L40,206 Z';
const B_OUT = '#101010';
const bo = { stroke: B_OUT, strokeWidth: 4, strokeLinejoin: 'round' as const };

function CartoonHair({ look, back }: { look: Look; back: boolean }) {
  const h = look.hair, hi = shade(h, 0.16);
  if (look.style === 'bald') return back ? null : <path d="M78,68 Q100,58 122,68" stroke="#fff" strokeOpacity={0.35} strokeWidth={5} fill="none" strokeLinecap="round" />;
  if (back) {
    const d = look.style === 'long'
      ? 'M46,118 C40,56 74,38 100,38 C126,38 160,56 154,118 L158,184 Q100,196 42,184 Z'
      : 'M50,118 C44,56 74,40 100,40 C128,40 158,56 150,118 C144,150 124,164 100,164 C76,164 56,150 50,118 Z';
    return <>
      <path d={d} fill={h} {...bo} opacity={look.style === 'buzz' ? 0.9 : 1} />
      {look.style === 'curly' && [[72, 66], [100, 56], [128, 66], [84, 96], [116, 96], [100, 128]].map(([cx, cy]) => <circle key={`${cx}${cy}`} cx={cx} cy={cy} r={12} fill={hi} opacity={0.5} />)}
      <path d="M74,62 Q100,50 126,62" stroke={hi} strokeWidth={4} fill="none" strokeLinecap="round" />
    </>;
  }
  if (look.style === 'buzz') return <path d="M52,100 C52,60 76,46 100,46 C124,46 148,60 148,100 C136,80 120,74 100,74 C80,74 64,80 52,100 Z" fill={h} {...bo} opacity={0.92} />;
  if (look.style === 'curly') return <>
    {[[54, 92], [64, 64], [84, 48], [108, 44], [130, 54], [146, 78], [150, 102]].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r={16} fill={h} {...bo} />)}
    <path d="M50,108 C48,64 76,44 100,44 C128,44 154,62 150,108 C140,86 124,80 100,82 C78,80 60,90 50,108 Z" fill={h} />
    {[[80, 56], [118, 54]].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r={5} fill={hi} opacity={0.6} />)}
  </>;
  if (look.style === 'long') return <>
    <path d="M40,176 C28,60 70,36 100,36 C130,36 172,60 160,176 L144,176 C150,110 140,86 100,84 C60,86 50,110 56,176 Z" fill={h} {...bo} />
    <path d="M52,104 C50,64 76,46 100,46 C126,46 152,64 148,104 C138,84 122,78 100,80 C80,78 62,86 52,104 Z" fill={h} {...bo} />
    <path d="M52,84 Q100,62 148,84" stroke="#f2f0df" strokeWidth={6} fill="none" />
  </>;
  return <path d="M50,110 C46,58 74,40 100,40 C128,40 156,58 150,110 C140,86 124,78 100,80 C78,78 60,88 50,110 Z" fill={h} {...bo} />;
}

function Cartoon({ kit, look, number, name, back, keeper, uid }: FigureProps) {
  const skin = look.skin;
  const leg = (side: -1 | 1) => {
    const sx = 100 + side * 17, toe = side * 5;
    return <g className={side < 0 ? s.legL : s.legR}>
      <path d={`M${sx - 13},298 L${sx - 12},322 L${sx + 13},322 L${sx + 13},298 Z`} fill={skin} {...bo} />
      <path d={`M${sx - 12},320 L${sx - 12},372 L${sx + 13},372 L${sx + 13},320 Z`} fill={kit.socks} {...bo} />
      <rect x={sx - 10} y={322} width={21} height={9} fill={kit.sockBand} />
      <path d={`M${sx - 15 + toe},370 L${sx + 15 + toe},370 Q${sx + 22 + toe},372 ${sx + 21 + toe},382 Q${sx + 20 + toe},390 ${sx + 8 + toe},390 L${sx - 12 + toe},390 Q${sx - 20 + toe},390 ${sx - 19 + toe},380 Q${sx - 18 + toe},371 ${sx - 15 + toe},370 Z`} fill="#1a1a1a" {...bo} />
      <path d={`M${sx - 10 + toe},380 L${sx + 12 + toe},378`} stroke={kit.trim} strokeWidth={4} strokeLinecap="round" />
    </g>;
  };
  const arm = (side: -1 | 1) => {
    const m = (x: number) => (side < 0 ? x : 200 - x);
    const fill = keeper ? kit.shirt : skin;
    return <g className={side < 0 ? s.armL : s.armR}>
      <path d={`M${m(44)},190 Q${m(38)},232 ${m(46)},262 L${m(64)},262 Q${m(60)},232 ${m(64)},200 Z`} fill={fill} {...bo} />
      {keeper
        ? <g><circle cx={m(55)} cy={270} r={14} fill="#f6f6f0" {...bo} /><rect x={m(55) - 12} y={256} width={24} height={6} fill={kit.trim} /></g>
        : <circle cx={m(55)} cy={268} r={11} fill={skin} {...bo} />}
    </g>;
  };
  return <>
    <defs><clipPath id={`bc${uid}`}><path d={B_TORSO} /></clipPath></defs>
    {leg(-1)}{leg(1)}
    <path d="M66,250 L134,250 L138,304 L104,306 L100,292 L96,306 L62,304 Z" fill={kit.shorts} {...bo} />
    <path d="M66,256 L64,300 M134,256 L136,300" stroke={kit.trim} strokeWidth={5} />
    {arm(-1)}{arm(1)}
    <path d={B_TORSO} fill={kit.shirt} />
    <g clipPath={`url(#bc${uid})`}>
      <KitPattern kit={kit} back={back} box={{ x: 40, y: 166, w: 120, h: 96 }} />
      <path d="M40,166 L64,166 L64,262 L40,262 Z M136,166 L160,166 L160,262 L136,262 Z" fill="#000" opacity={0.12} />
    </g>
    <path d={B_TORSO} fill="none" {...bo} />
    <path d="M44,204 L58,198 M156,204 L142,198" stroke={kit.trim} strokeWidth={4} />
    {back
      ? <BackPrint kit={kit} number={number} name={name} nameY={198} numberY={250} size={42} outline={3.5} />
      : !!number && <text x={100} y={240} textAnchor="middle" fontFamily="Arial Black, Arial, sans-serif" fontWeight={900} fontSize={26} fill={kit.number} stroke={B_OUT} strokeWidth={3} paintOrder="stroke">{number}</text>}
    <g className={s.head}>
      <ellipse cx={38} cy={120} rx={10} ry={14} fill={skin} {...bo} />
      <ellipse cx={162} cy={120} rx={10} ry={14} fill={skin} {...bo} />
      <circle cx={100} cy={112} r={62} fill={skin} {...bo} />
      {!back && <>
        {look.beard && <path d="M58,128 Q62,170 100,174 Q138,170 142,128 Q132,156 100,158 Q68,156 58,128 Z" fill={look.hair} opacity={0.85} />}
        <ellipse cx={84} cy={118} rx={10} ry={13} fill="#fff" stroke={B_OUT} strokeWidth={3} />
        <ellipse cx={116} cy={118} rx={10} ry={13} fill="#fff" stroke={B_OUT} strokeWidth={3} />
        <circle cx={86} cy={121} r={5.5} fill={B_OUT} /><circle cx={114} cy={121} r={5.5} fill={B_OUT} />
        <circle cx={88} cy={118.5} r={1.8} fill="#fff" /><circle cx={116} cy={118.5} r={1.8} fill="#fff" />
        <path d="M70,98 L94,102 M130,98 L106,102" stroke={look.style === 'bald' ? shade(skin, -0.4) : look.hair} strokeWidth={6} strokeLinecap="round" />
        <path d="M84,146 Q100,160 116,146 Z" fill="#fff" stroke={B_OUT} strokeWidth={3.5} strokeLinejoin="round" />
        <ellipse cx={70} cy={138} rx={8} ry={4.5} fill="#ff8a7a" opacity={0.45} /><ellipse cx={130} cy={138} rx={8} ry={4.5} fill="#ff8a7a" opacity={0.45} />
      </>}
      <CartoonHair look={look} back={back} />
    </g>
  </>;
}

// --- C · Minimal -------------------------------------------------------------------------------
function MinimalHair({ look, back }: { look: Look; back: boolean }) {
  const h = look.hair;
  if (look.style === 'bald') return null;
  const op = look.style === 'buzz' ? 0.7 : 1;
  if (back) return <>
    <path d={look.style === 'long' ? 'M72,56 A28,28 0 0,1 128,56 L130,92 Q100,98 70,92 Z' : 'M72,58 A28,28 0 0,1 128,58 L128,66 Q100,80 72,66 Z'} fill={h} opacity={op} />
    {look.style === 'curly' && [80, 92, 104, 116].map(x => <circle key={x} cx={x + 2} cy={36} r={7} fill={h} />)}
  </>;
  return <>
    <path d="M72,54 A28,28 0 0,1 128,54 Q100,38 72,54 Z" fill={h} opacity={op} />
    {look.style === 'curly' && [78, 90, 102, 114, 124].map(x => <circle key={x} cx={x} cy={36 + Math.abs(x - 101) * 0.3} r={7} fill={h} />)}
    {look.style === 'long' && <path d="M72,54 L70,90 L80,90 L78,58 Z M128,54 L130,90 L120,90 L122,58 Z" fill={h} />}
  </>;
}

function Minimal({ kit, look, number, name, back, keeper, uid }: FigureProps) {
  const skin = look.skin;
  const leg = (side: -1 | 1) => {
    const sx = 100 + side * 12.5;
    return <g className={side < 0 ? s.legL : s.legR}>
      <rect x={sx - 9.5} y={236} width={19} height={76} rx={9.5} fill={skin} />
      <rect x={sx - 10.5} y={300} width={21} height={72} rx={9} fill={kit.socks} />
      <rect x={sx - 10.5} y={300} width={21} height={8} fill={kit.sockBand} />
      <rect x={sx - 16 + side * 3} y={366} width={32} height={18} rx={9} fill="#141414" />
    </g>;
  };
  const arm = (side: -1 | 1) => {
    const x = side < 0 ? 46 : 134;
    return <g className={side < 0 ? s.armL : s.armR}>
      {!keeper && <rect x={x} y={100} width={20} height={112} rx={10} fill={skin} />}
      <rect x={x} y={100} width={20} height={keeper ? 108 : 38} rx={10} fill={keeper ? kit.shirt : shade(kit.shirt, side < 0 ? -0.08 : 0)} />
      <rect x={x} y={keeper ? 196 : 128} width={20} height={6} fill={kit.trim} />
      {keeper && <circle cx={x + 10} cy={214} r={12} fill="#f4f4ee" />}
    </g>;
  };
  return <>
    <defs><clipPath id={`cc${uid}`}><rect x={58} y={92} width={84} height={108} rx={24} /></clipPath></defs>
    {leg(-1)}{leg(1)}
    <rect x={70} y={190} width={60} height={58} rx={10} fill={kit.shorts} />
    <rect x={98} y={214} width={4} height={34} fill="#000" opacity={0.15} />
    {arm(-1)}{arm(1)}
    <rect x={58} y={92} width={84} height={108} rx={24} fill={kit.shirt} />
    <g clipPath={`url(#cc${uid})`}><KitPattern kit={kit} back={back} box={{ x: 58, y: 92, w: 84, h: 108 }} /></g>
    {back
      ? <BackPrint kit={kit} number={number} name={name} nameY={116} numberY={182} size={32} outline={0} />
      : !!number && <text x={100} y={130} textAnchor="middle" fontFamily="Arial Black, Arial, sans-serif" fontWeight={900} fontSize={18} fill={kit.number}>{number}</text>}
    <rect x={92} y={78} width={16} height={18} fill={shade(skin, -0.12)} />
    <g className={s.head}>
      <circle cx={100} cy={56} r={28} fill={skin} />
      {!back && look.beard && <path d="M75,66 A28,28 0 0,0 125,66 Q100,76 75,66 Z" fill={look.hair} opacity={0.85} />}
      <MinimalHair look={look} back={back} />
    </g>
  </>;
}

const RENDER: Record<PlayerStyle, (p: FigureProps) => ReactNode> = {
  realista: p => <Realista {...p} />,
  cartoon: p => <Cartoon {...p} />,
  minimal: p => <Minimal {...p} />
};

/** Figura del jugador en el estilo pedido, con los pies en (0, 0). */
export function Figure({ style, ...props }: FigureProps & { style: PlayerStyle }) {
  const { k, foot } = SCALE[style];
  return <g transform={`scale(${k}) translate(-100,-${foot})`}>{RENDER[style](props)}</g>;
}
