"use client";
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ball, GoalScene, Player, TopPitch, TopPlayer } from './art';
import { useRing } from './attack';
import { Banner, DirectionPicker, Hud, TimerBar, clamp, rand, secs, skillOf, svgPoint, tune, useKeys, useRaf, useTimeout, type Direction, type MiniProps, type MiniResult } from './core';
import { surname } from './kits';
import s from './juegos.module.css';

const other = (d: Direction): Direction => (d === 'left' ? 'right' : d === 'right' ? 'left' : rand() < 0.5 ? 'left' : 'right');
const DIR_TEXT: Record<Direction, string> = { left: 'a tu izquierda', center: 'al medio', right: 'a tu derecha' };

/** Las defensas de campo mandan la lectura del servidor si jugaste bien, y otra si no. */
function fieldResult(ctx: MiniProps['ctx'], quality: number, title: string, detail?: string): MiniResult {
  const hint = ctx.hint ?? 'center';
  return { score: quality, direction: quality >= 50 ? hint : other(hint), precision: quality, title, detail };
}

const GLOVE: Record<Direction, { x: number; y: number }> = { left: { x: 300, y: 196 }, center: { x: 400, y: 168 }, right: { x: 500, y: 196 } };
const DIVE: Record<Direction, 'diveLeft' | 'diveRight' | 'jump'> = { left: 'diveLeft', center: 'jump', right: 'diveRight' };

/** La atajada se juega con las atajadas del arquero propio, aunque la jugada la empiece un defensor. */
function keeperSkill(ctx: MiniProps['ctx'], fallback: number) {
  const k = ctx.clubs.flatMap(c => c.players).find(p => p.id === ctx.keeper.id);
  return k ? skillOf(k.saves) : fallback;
}

/**
 * Atajada con precisión. 1) Leé la carrera del pateador y elegí a qué lado tirarte.
 * 2) Sale el remate: estirate en el momento justo (anillo sobre el guante).
 * `base` llega cuando la jugada de campo salió mal y el rival quedó mano a mano.
 */
function SaveShot({ ctx, skill, onDone, base }: MiniProps & { base?: MiniResult }) {
  const ks = keeperSkill(ctx, skill);
  const runTime = secs(ks, 1.5, 2.3), tellAt = tune(ks, 0.78, 0.32);
  const [t, setT] = useState(0);
  const [guess, setGuess] = useState<Direction | null>(null);
  const [phase, setPhase] = useState<'read' | 'stretch' | 'done'>('read');
  const [save, setSave] = useState<{ value: number; ok: boolean } | null>(null);
  const [pickScore, setPickScore] = useState(25);
  const later = useTimeout();
  const hint = ctx.hint ?? 'center', side = guess ?? 'center';
  useRaf(dt => {
    const next = Math.min(runTime, t + dt);
    setT(next);
    if (next >= runTime) { if (!guess) setGuess('center'); setPhase('stretch'); }
  }, phase === 'read');
  function pick(d: Direction) {
    if (guess || phase !== 'read') return;
    // Tirarse a tiempo vale: muy temprano te lee, muy tarde no llegás.
    const timing = clamp(t / runTime, 0, 1);
    setPickScore(Math.round(clamp(55 + 45 * (1 - Math.abs(timing - 0.8) * 2), 30, 100)));
    setGuess(d);
  }
  const r = useRing(ks, 1, (precision, ok) => {
    const own = Math.round(pickScore * 0.4 + (ok ? precision : 10) * 0.6);
    const value = base ? Math.round(base.score * 0.35 + own * 0.65) : own;
    setSave({ value, ok }); setPhase('done');
    later(() => onDone({
      score: value, direction: side, precision: value,
      title: ok ? `Te estiraste ${DIR_TEXT[side]}` : `Te tiraste ${DIR_TEXT[side]} a destiempo`,
      detail: `${base ? base.title + '. ' : ''}Atajada con ${value}/100 de precisión.`
    }), 1000);
  }, phase === 'stretch', 0.45);
  useKeys({ Space: r.tap, Enter: r.tap }, phase === 'stretch');
  const k = Math.min(1, t / runTime);
  const lean = phase === 'read' && k > tellAt ? (hint === 'left' ? -1 : hint === 'right' ? 1 : 0) * Math.min(1, (k - tellAt) / 0.2) : 0;
  const q = clamp(r.p, 0, 1);
  const pose = phase === 'done' ? DIVE[side] : 'ready';
  const text = phase === 'read'
    ? (base ? `${base.title}. ¡Quedó mano a mano: te toca atajar!` : '1 · Mirá cómo se perfila el pateador y elegí a qué lado tirarte')
    : phase === 'stretch' ? '2 · ¡Remate! Tocá cuando el anillo se ponga lima para estirarte'
      : save?.ok ? `¡Bien estirado! Precisión ${save.value}/100` : 'Te tiraste a destiempo';
  return <div className={s.engine}>
    <Hud><span>{text}</span></Hud>
    <div className={s.tapLayer} onPointerDown={e => { if (phase !== 'stretch') return; e.preventDefault(); r.tap(); }}>
      <GoalScene tint={[ctx.them.kit.shirt, ctx.them.kit.second]}>
        <Player kit={ctx.us.keeperKit} look={ctx.keeper.look} number={ctx.keeper.number} pose={pose} x={400 + (guess && phase === 'read' ? (side === 'left' ? -10 : side === 'right' ? 10 : 0) : 0)} y={266} scale={1.18} facing="front" keeper />
        {phase === 'read' && (['left', 'center', 'right'] as Direction[]).map(d => <g key={d} onPointerDown={e => { e.stopPropagation(); pick(d); }} style={{ cursor: 'pointer' }}>
          <rect x={GLOVE[d].x - 48} y={136} width={96} height={122} rx={4} fill="#d3ef6a" opacity={guess === d ? 0.26 : 0.06} stroke="#d3ef6a" strokeOpacity={0.4} strokeDasharray="6 6" />
        </g>)}
        <g style={{ transform: `rotate(${lean * 10}deg)`, transformOrigin: `${340 + 60 * k}px 455px`, transition: 'transform .15s' }}>
          <Player kit={ctx.them.kit} look={ctx.rival.look} number={ctx.rival.number} name={surname(ctx.rival.name)} pose={phase === 'read' ? (k > 0 ? 'run' : 'idle') : 'kick'} x={340 + 60 * k} y={455} scale={1.4} facing="back" />
        </g>
        <Ball x={400} y={phase === 'read' ? 412 : 412 - 170 * q} r={phase === 'read' ? 9.5 : 9.5 - 3 * q} spin={phase !== 'read'} />
        {phase === 'read' && <rect x={60} y={430} width={680 * (1 - k)} height={6} rx={3} fill="#d3ef6a" opacity={0.7} />}
        {phase !== 'read' && r.ring(GLOVE[side].x, GLOVE[side].y, 32)}
      </GoalScene>
    </div>
    {phase === 'read' && <DirectionPicker onPick={pick} disabled={!!guess} labels={{ left: 'Tirarme a la izquierda', center: 'Quedarme al medio', right: 'Tirarme a la derecha' }} />}
    {phase === 'read' && guess && <p className={s.note}>Decidido: te vas a tirar {DIR_TEXT[guess]}. Esperá el remate…</p>}
    {phase === 'stretch' && <button className={s.action} onPointerDown={e => { e.stopPropagation(); r.tap(); }}>¡Estirarme!</button>}
  </div>;
}

/** Defensa de campo: si sale bien, el remate rival queda muy complicado; si sale mal, el rival queda solo y atajás. */
function Backstop({ props, children }: { props: MiniProps; children: (done: (r: MiniResult) => void) => ReactNode }) {
  const [miss, setMiss] = useState<MiniResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(false);
  const later = useTimeout();
  const done = (r: MiniResult) => {
    if (sent) return;
    setSent(true);
    if (r.score >= 50) { props.onDone(r); return; }
    setMiss(r); later(() => setSaving(true), 1300);
  };
  if (miss && saving) return <SaveShot {...props} base={miss} />;
  return <>{children(done)}{miss && <Banner tone="bad" text={`${miss.title}. ¡${surname(props.ctx.rival.name)} queda solo frente a tu arquero!`} />}</>;
}

interface Target { id: number; x: number; y: number; age: number; life: number; state: 'live' | 'hit' | 'miss' }
function Saves({ ctx, skill, onDone, small }: MiniProps & { small: boolean }) {
  const total = small ? 10 : 8;
  const life = secs(skill, 0.72, 1.45) * (small ? 0.8 : 1), gap = secs(skill, 0.75, 1.05) * (small ? 0.75 : 1);
  const box = small ? { x: 320, y: 175, w: 160, h: 80 } : { x: 252, y: 136, w: 296, h: 122 };
  const [targets, setTargets] = useState<Target[]>([]);
  const [hits, setHits] = useState(0);
  const [over, setOver] = useState(false);
  const [dive, setDive] = useState<{ x: number; pose: 'ready' | 'diveLeft' | 'diveRight' | 'jump'; k: number }>({ x: 400, pose: 'ready', k: 0 });
  const spawned = useRef(0), nextAt = useRef(0.6), clock = useRef(0), id = useRef(0), hitCount = useRef(0), finished = useRef(false);
  useRaf(dt => {
    clock.current += dt;
    let fresh: Target | null = null;
    if (spawned.current < total && clock.current >= nextAt.current) {
      spawned.current++; nextAt.current = clock.current + gap * (0.7 + rand() * 0.6);
      fresh = { id: id.current++, x: box.x + 18 + rand() * (box.w - 36), y: box.y + 14 + rand() * (box.h - 28), age: 0, life, state: 'live' };
    }
    setTargets(list => {
      const next = list.map(t => (t.state === 'live' ? { ...t, age: t.age + dt, state: t.age + dt > t.life ? 'miss' as const : t.state } : { ...t, age: t.age + dt }));
      return (fresh ? [...next, fresh] : next).filter(t => t.state === 'live' || t.age < 0.6);
    });
    if (spawned.current >= total && !finished.current && !targets.some(t => t.state === 'live') && clock.current > nextAt.current + 0.2) {
      finished.current = true; setOver(true);
      const q = Math.round((hitCount.current / total) * 100);
      window.setTimeout(() => onDone(fieldResult(ctx, q, `${hitCount.current} de ${total} pelotas tapadas`, `Cada remate tardaba ${life.toFixed(2)} s.`)), 300);
    }
  }, !over);
  function hit(t: Target) {
    if (t.state !== 'live') return;
    hitCount.current++; setHits(hitCount.current);
    setTargets(list => list.map(x => (x.id === t.id ? { ...x, state: 'hit', age: 0 } : x)));
    setDive(v => ({ x: 400 + (t.x - 400) * 0.3, pose: t.x < 360 ? 'diveLeft' : t.x > 440 ? 'diveRight' : 'jump', k: v.k + 1 }));
    window.setTimeout(() => setDive(v => ({ ...v, pose: 'ready', x: 400 })), 420);
  }
  return <div className={s.engine}>
    <Hud><span>Tapadas {hits}/{total}</span><span>{small ? 'Arco chico: más rápido' : 'Tocá cada pelota antes de que entre'}</span></Hud>
    <GoalScene tint={[ctx.them.kit.shirt, ctx.them.kit.second]}>
      {small && <rect x={box.x - 6} y={box.y - 8} width={box.w + 12} height={box.h + 10} fill="none" stroke="#f7f7ee" strokeWidth={5} />}
      <g key={dive.k}><Player kit={ctx.us.keeperKit} look={ctx.keeper.look} number={ctx.keeper.number} x={dive.x} y={266} scale={small ? 0.9 : 1.15} facing="front" keeper pose={dive.pose} /></g>
      {targets.map(t => {
        const k = Math.min(1, t.age / Math.max(0.01, t.life));
        if (t.state === 'hit') return <g key={t.id} className={s.burst} transform={`translate(${t.x},${t.y})`}><circle r={24} fill="#d3ef6a" opacity={0.5} /></g>;
        if (t.state === 'miss') return <g key={t.id} transform={`translate(${t.x},${t.y})`}><Ball x={0} y={0} r={7} spin={false} /><circle r={16} fill="none" stroke="#ff7a59" strokeWidth={3} /></g>;
        return <g key={t.id} onPointerDown={e => { e.preventDefault(); hit(t); }} className={s.clickable}>
          <circle cx={t.x} cy={t.y} r={30} fill="#000" opacity={0.01} />
          <circle cx={t.x} cy={t.y} r={10 + 16 * (1 - k)} fill="none" stroke="#ffb24a" strokeWidth={3} opacity={0.8} />
          <Ball x={t.x} y={t.y} r={5 + 13 * k} />
        </g>;
      })}
    </GoalScene>
  </div>;
}

type RingScene = 'sweeper' | 'tackle' | 'offside' | 'block';
const RING_TEXT: Record<RingScene, { ok: string; bad: string; early: string; help: string }> = {
  sweeper: { ok: '¡Buen achique! Le cerraste el ángulo', bad: 'Te pasó por al lado', early: 'Saliste muy temprano y te picó', help: 'Salí a achicar cuando el 9 llega al anillo' },
  tackle: { ok: '¡Buena barrida! Lo incomodaste', bad: 'Se te fue', early: '¡Falta! Te tiraste antes', help: 'Tirate cuando el anillo se cierre: temprano es falta, tarde se va' },
  offside: { ok: '¡Buena línea! Lo dejaste muy justo', bad: 'Lo habilitaste', early: 'Te adelantaste solo y quedó habilitado', help: 'Adelantá la línea justo cuando el 10 da el pase' },
  block: { ok: '¡Pusiste el cuerpo!', bad: 'Pasó el remate', early: 'Te tiraste antes y te la amagó', help: 'Poné el cuerpo cuando el remate llega al anillo' }
};
function RingDefense({ ctx, skill, onDone, scene }: MiniProps & { scene: RingScene }) {
  const text = RING_TEXT[scene];
  const r = useRing(skill, 1, (p, ok) => {
    const late = !ok;
    window.setTimeout(() => onDone(fieldResult(ctx, ok ? Math.max(55, p) : 20, ok ? text.ok : late ? text.bad : text.early)), 900);
  }, true, 0.7);
  useKeys({ Space: r.tap, Enter: r.tap });
  const q = Math.min(r.p, 1), hit = r.status === 'hit', fail = r.status === 'early' || r.status === 'late';
  const mates = ctx.mates, rv = ctx.rivals;
  let content: ReactNode;
  if (scene === 'tackle') {
    const rx = 120 + 330 * q;
    content = <>
      <TopPlayer kit={ctx.them.kit} look={ctx.rival.look} x={hit ? 470 : r.status === 'late' ? 640 : rx} y={hit ? 240 : 230} label={`${ctx.rival.number}`} running={r.status === 'run'} />
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={hit ? 470 : 480} y={hit ? 228 : 232 + (r.status === 'early' ? 20 : 0)} angle={hit ? 160 : 180} label={surname(ctx.player.name)} />
      <Ball x={hit ? 520 : r.status === 'late' ? 680 : rx + 22} y={hit ? 290 : 236} r={8} />
      {r.status === 'early' && <rect x={455} y={150} width={22} height={30} rx={3} fill="#ffd23f" />}
      {r.ring(472, 232, 28)}
    </>;
  } else if (scene === 'offside') {
    const lineX = hit ? 560 : 500;
    content = <>
      <TopPlayer kit={ctx.them.kit} look={rv[0].look} x={300} y={230} label={`${rv[0].number}`} pulse={r.status === 'run'} />
      <Ball x={hit || fail ? 300 + 260 * q : 322} y={hit || fail ? 230 - 70 * q : 232} r={8} />
      <TopPlayer kit={ctx.them.kit} look={ctx.rival.look} x={545} y={160} label={`${ctx.rival.number}`} />
      {[90, 180, 280, 370].map((y, i) => <TopPlayer key={y} kit={ctx.us.kit} look={(i === 1 ? ctx.player : mates[i]).look} x={lineX} y={y} angle={180} r={13} label={i === 1 ? surname(ctx.player.name) : ''} />)}
      <path d={`M${lineX},40 L${lineX},420`} stroke="#d3ef6a" strokeDasharray="8 8" strokeWidth={2} opacity={0.7} />
      {hit && <g transform="translate(610,70)"><rect width={4} height={60} fill="#eee" /><path d="M4,0 L44,10 L4,24 Z" fill="#ffd23f" className={s.flag} /></g>}
      {r.ring(300, 230, 28)}
    </>;
  } else if (scene === 'sweeper') {
    const ax = 200 + 380 * q;
    content = <>
      <TopPlayer kit={ctx.them.kit} look={ctx.rival.look} x={hit ? 640 : ax} y={232} label={`${ctx.rival.number}`} running={r.status === 'run'} />
      <Ball x={hit ? 700 : ax + 22} y={hit ? 300 : 238} r={8} />
      <TopPlayer kit={ctx.us.keeperKit} look={ctx.keeper.look} x={hit ? 650 : r.status === 'early' ? 640 : 735} y={232} angle={180} label={surname(ctx.keeper.name)} />
      {r.ring(640, 232, 28)}
    </>;
  } else {
    const bx = 330 + 240 * q;
    content = <>
      <TopPlayer kit={ctx.them.kit} look={ctx.rival.look} x={330} y={232} label={`${ctx.rival.number}`} />
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={575} y={hit ? 232 : 270} angle={180} label={surname(ctx.player.name)} />
      <Ball x={hit ? 520 : r.status === 'late' ? 760 : bx} y={hit ? 140 : 232} r={8} />
      {r.ring(575, 232, 28)}
    </>;
  }
  return <div className={s.engine}>
    <Hud><span>{text.help}</span></Hud>
    <div className={s.tapLayer} onPointerDown={e => { e.preventDefault(); r.tap(); }}><TopPitch half={scene !== 'offside'}>{content}</TopPitch></div>
    <button className={s.action} onPointerDown={r.tap}>¡Ahora!</button>
  </div>;
}

/** Cruce del central: el cuerpo del 9 (la pista del servidor) marca el carril. */
function Cross({ ctx, skill, onDone }: MiniProps) {
  const lanes: { d: Direction; y: number; label: string }[] = [{ d: 'left', y: 130, label: 'Arriba' }, { d: 'center', y: 230, label: 'Centro' }, { d: 'right', y: 330, label: 'Abajo' }];
  const limit = secs(skill, 1.1, 2.2);
  const [left, setLeft] = useState(limit);
  const [ans, setAns] = useState<Direction | null>(null);
  const clock = useRef(limit);
  const hint = ctx.hint ?? 'center', leanY = hint === 'left' ? -26 : hint === 'right' ? 26 : 0;
  function choose(d: Direction | null) {
    if (ans) return;
    const dd = d ?? 'center';
    setAns(dd);
    const quality = d ? Math.round(55 + 45 * (clock.current / limit)) : 15;
    window.setTimeout(() => onDone({ score: quality, direction: dd, precision: quality, title: d ? `Cerraste el carril ${lanes.find(l => l.d === dd)!.label.toLowerCase()}` : 'No llegaste a cerrar' }), 700);
  }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) choose(null); }, !ans);
  useKeys({ '1': () => choose('left'), '2': () => choose('center'), '3': () => choose('right'), ArrowUp: () => choose('left'), ArrowDown: () => choose('right'), ArrowRight: () => choose('center') }, !ans);
  const yOf = (d: Direction) => lanes.find(l => l.d === d)!.y;
  return <div className={s.engine}>
    <Hud><span>Leé el cuerpo del 9 y cerrá su carril</span><TimerBar left={left} total={limit} /></Hud>
    <TopPitch half>
      {lanes.map(l => <g key={l.d} className={s.clickable} onPointerDown={() => choose(l.d)}>
        <rect x={180} y={l.y - 45} width={560} height={90} fill="#d3ef6a" opacity={ans === l.d ? 0.25 : 0.06} rx={6} />
        <text x={700} y={l.y + 6} textAnchor="end" fontSize={15} fontWeight={700} fill="#f2f0df" opacity={0.7}>{l.label}</text>
      </g>)}
      <TopPlayer kit={ctx.them.kit} look={ctx.rival.look} x={250} y={230 + leanY} angle={leanY} label={`${ctx.rival.number}`} running />
      <Ball x={276} y={236 + leanY} r={8} />
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={ans ? 450 : 560} y={ans ? yOf(ans) : 230} angle={180} label={surname(ctx.player.name)} running={!!ans} />
    </TopPitch>
  </div>;
}

/** Despejar el centro: tres centros, tocar el que va al arco. */
function Clear({ ctx, skill, onDone }: MiniProps) {
  const rounds = 3, limit = secs(skill, 1.1, 2.3);
  const make = () => { const c = Math.floor(rand() * 3); return { c, ys: [0, 1, 2].map(() => 120 + rand() * 240) }; };
  const [round, setRound] = useState(make);
  const [n, setN] = useState(0);
  const [ans, setAns] = useState<number | null>(null);
  const [left, setLeft] = useState(limit);
  const clock = useRef(limit), hits = useRef(0);
  function choose(i: number) {
    if (ans !== null) return;
    setAns(i);
    if (i === round.c) hits.current++;
    window.setTimeout(() => {
      if (n + 1 >= rounds) { const q = Math.round((hits.current / rounds) * 100); onDone(fieldResult(ctx, q, `Despejaste ${hits.current} de ${rounds} centros`)); return; }
      setN(n + 1); setRound(make()); setAns(null); clock.current = limit; setLeft(limit);
    }, 700);
  }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) choose(-1); }, ans === null);
  useKeys({ '1': () => choose(0), '2': () => choose(1), '3': () => choose(2) }, ans === null);
  return <div className={s.engine}>
    <Hud><span>Centro {n + 1}/{rounds}: tocá la pelota que va a tu arco</span><TimerBar left={left} total={limit} /></Hud>
    <TopPitch half>
      {[0, 1, 2].map(i => {
        const x = 260 + i * 120, y = round.ys[i], goes = i === round.c, ty = goes ? 230 : y < 230 ? 40 : 420;
        return <g key={i} className={s.clickable} onPointerDown={() => choose(i)}>
          <path d={`M${x},${y} Q${(x + 770) / 2},${Math.min(y, ty) - 60} 770,${ty}`} fill="none" stroke={ans !== null && goes ? '#d3ef6a' : '#f2f0df'} strokeDasharray="5 7" opacity={0.5} />
          <circle cx={x} cy={y} r={28} fill="#000" opacity={0.01} />
          <Ball x={x} y={y} r={10} />
          <text x={x} y={y - 18} textAnchor="middle" fill="#d3ef6a" fontWeight={800} fontSize={14}>{i + 1}</text>
        </g>;
      })}
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={680} y={230} angle={180} label={surname(ctx.player.name)} />
    </TopPitch>
  </div>;
}

/** Marca personal: seguir al delantero rival con el dedo o el mouse. */
function Mark({ ctx, skill, onDone }: MiniProps) {
  const total = 6.5, speed = tune(skill, 190, 430), wild = tune(skill, 1.35, 0.75);
  const [st, setSt] = useState({ t: 0, rx: 560, ry: 230, ux: 420, uy: 230, close: 0, done: false });
  const [phase] = useState(() => rand() * 6);
  const target = useRef({ x: 420, y: 230 }), reported = useRef(false);
  useRaf(dt => setSt(prev => {
    if (prev.done) return prev;
    const t = prev.t + dt, k = t * wild + phase;
    const rx = 400 + Math.sin(k * 1.1) * 260 + Math.sin(k * 2.7) * 60, ry = 230 + Math.sin(k * 1.6 + 1) * 140 + Math.cos(k * 3.1) * 30;
    const dx = target.current.x - prev.ux, dy = target.current.y - prev.uy, d = Math.hypot(dx, dy), step = Math.min(d, speed * dt);
    const ux = d ? prev.ux + (dx / d) * step : prev.ux, uy = d ? prev.uy + (dy / d) * step : prev.uy;
    return { t, rx, ry, ux, uy, close: prev.close + (Math.hypot(ux - rx, uy - ry) < 62 ? dt : 0), done: t >= total };
  }), !st.done);
  useEffect(() => {
    if (!st.done || reported.current) return;
    reported.current = true;
    const q = Math.round((st.close / total) * 100);
    onDone(fieldResult(ctx, q, `Lo tuviste encima el ${q}% del tiempo`));
  }, [st.done, st.close, ctx, onDone]);
  const move = (e: React.PointerEvent<SVGSVGElement>) => { target.current = svgPoint(e); };
  const near = Math.hypot(st.ux - st.rx, st.uy - st.ry) < 62;
  return <div className={s.engine}>
    <Hud><TimerBar left={total - st.t} total={total} /><span>Encima: {Math.round((st.close / total) * 100)}%</span></Hud>
    <div className={s.swipeLayer}><TopPitch onPointerMove={move} onPointerDown={move}>
      <circle cx={st.rx} cy={st.ry} r={62} fill={near ? '#d3ef6a' : '#ff7a59'} opacity={0.14} />
      <TopPlayer kit={ctx.them.kit} look={ctx.rival.look} x={st.rx} y={st.ry} angle={Math.sin(st.t * 3) * 40} label={`${ctx.rival.number}`} running />
      <Ball x={st.rx + 20} y={st.ry + 8} r={7} />
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={st.ux} y={st.uy} angle={(Math.atan2(st.ry - st.uy, st.rx - st.ux) * 180) / Math.PI} label={surname(ctx.player.name)} running />
    </TopPitch></div>
    <p className={s.note}>Mové el mouse o el dedo por la cancha: tu marcador te sigue a su velocidad.</p>
  </div>;
}

export const DEFENSE: Record<string, (p: MiniProps) => ReactNode> = {
  'atajar-penal': p => <SaveShot {...p} />,
  reflejos: p => <Saves {...p} small={false} />,
  'arco-chico': p => <Saves {...p} small />,
  achicar: p => <Backstop props={p}>{d => <RingDefense {...p} onDone={d} scene="sweeper" />}</Backstop>,
  barrida: p => <Backstop props={p}>{d => <RingDefense {...p} onDone={d} scene="tackle" />}</Backstop>,
  offside: p => <Backstop props={p}>{d => <RingDefense {...p} onDone={d} scene="offside" />}</Backstop>,
  bloqueo: p => <Backstop props={p}>{d => <RingDefense {...p} onDone={d} scene="block" />}</Backstop>,
  cruce: p => <Backstop props={p}>{d => <Cross {...p} onDone={d} />}</Backstop>,
  despejar: p => <Backstop props={p}>{d => <Clear {...p} onDone={d} />}</Backstop>,
  marca: p => <Backstop props={p}>{d => <Mark {...p} onDone={d} />}</Backstop>
};
export { Saves, SaveShot };
