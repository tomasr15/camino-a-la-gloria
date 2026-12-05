"use client";
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Ball, Player, SceneDefs, TopPlayer } from './art';
import { RingShot } from './attack';
import { Saves } from './defense';
import { Banner, Hud, TimerBar, clamp, rand, tune, useKeys, useRaf, type MiniProps, type MiniResult } from './core';
import { surname } from './kits';
import s from './juegos.module.css';

/** Esquivar patadas, versión frenética: la velocidad sube sin parar y llegan barridas dobles. */
function Esquivar({ ctx, skill, onDone }: MiniProps) {
  const total = 14, base = tune(skill, 470, 330), gap = tune(skill, 0.5, 0.75);
  const [st, setSt] = useState({ t: 0, lane: 1, obs: [] as { id: number; lane: number; y: number }[], hit: false, next: 0.4, id: 0, dodged: 0 });
  const reported = useRef(false);
  useRaf(dt => setSt(p => {
    if (p.hit || p.t >= total) return p;
    const t = p.t + dt, speed = base * (1 + t / 9);
    let obs = p.obs.map(o => ({ ...o, y: o.y + speed * dt }));
    let dodged = p.dodged + obs.filter(o => o.y > 480).length;
    obs = obs.filter(o => o.y <= 480);
    let next = p.next, id = p.id;
    if (t >= next) {
      const lane = Math.floor(rand() * 5);
      obs = [...obs, { id: id++, lane, y: -30 }];
      if (rand() < 0.3 + t / 40) obs.push({ id: id++, lane: (lane + 1 + Math.floor(rand() * 3)) % 5, y: -30 - rand() * 40 });
      next = t + gap * (0.7 + rand() * 0.5) / (1 + t / 18);
    }
    const hit = obs.some(o => o.lane === p.lane && Math.abs(o.y - 390) < 30);
    if (hit) dodged = p.dodged;
    return { ...p, t, obs, next, id, hit, dodged };
  }), !st.hit && st.t < total);
  const over = st.hit || st.t >= total;
  useEffect(() => {
    if (!over || reported.current) return;
    reported.current = true;
    onDone({ score: Math.round((st.t / total) * 100), title: st.hit ? `Te bajaron a los ${st.t.toFixed(1)} s` : '¡Terminaste sin que te toquen!', detail: `Esquivaste ${st.dodged} barridas.` });
  }, [over, st.hit, st.t, st.dodged, onDone]);
  const move = (d: number) => setSt(p => ({ ...p, lane: clamp(p.lane + d, 0, 4) }));
  useKeys({ ArrowLeft: () => move(-1), ArrowRight: () => move(1), a: () => move(-1), d: () => move(1) }, !over);
  const lx = (l: number) => 200 + l * 100, offset = (st.t * base * (1 + st.t / 9)) % 92;
  return <div className={s.engine}>
    <Hud><TimerBar left={Math.max(0, total - st.t)} total={total} /><span>Esquivadas: {st.dodged}</span></Hud>
    <svg viewBox="0 0 800 460" className={s.scene} role="img" aria-label="Conducción entre barridas" onPointerDown={e => { const r = e.currentTarget.getBoundingClientRect(); move(e.clientX - r.left < r.width / 2 ? -1 : 1); }}>
      <SceneDefs />
      <rect width={800} height={460} fill="#2f6a2d" />
      {Array.from({ length: 7 }, (_, i) => <rect key={i} x={0} y={i * 92 - 92 + offset} width={800} height={46} fill="#000" opacity={0.07} />)}
      <rect x={150} y={-10} width={500} height={480} fill="none" stroke="#f2f0df" strokeOpacity={0.35} strokeWidth={2} />
      {st.obs.map(o => <TopPlayer key={o.id} kit={ctx.them.kit} look={ctx.rivals[o.id % ctx.rivals.length].look} x={lx(o.lane)} y={o.y} angle={90 + Math.sin(o.id) * 30} label="" />)}
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={lx(st.lane)} y={390} angle={-90} label={surname(ctx.player.name)} running={!over} />
      <Ball x={lx(st.lane)} y={360} r={8} />
      {st.hit && <text x={lx(st.lane)} y={340} textAnchor="middle" fontSize={40} className={s.popIn}>💥</text>}
    </svg>
    <div className={s.choiceRow}><button className={s.choice} onPointerDown={() => move(-1)}><span>←</span>Izquierda</button><button className={s.choice} onPointerDown={() => move(1)}><span>→</span>Derecha</button></div>
  </div>;
}

/** Jueguitos: tocar cuando la pelota baja al aro del pie. */
function Jueguitos({ ctx, skill, onDone }: MiniProps) {
  const goal = 12, zone = tune(skill, 26, 58), footY = 380;
  const [st, setSt] = useState({ y: 180, v: 0, x: 400, vx: 0, touches: 0, drop: false, kick: 0 });
  const reported = useRef(false);
  useRaf(dt => setSt(p => {
    if (p.drop || p.touches >= goal) return p;
    const v = p.v + (820 + p.touches * 40) * dt, y = p.y + v * dt;
    return { ...p, v, y, x: clamp(p.x + p.vx * dt, 340, 460), drop: y > 420 };
  }), !st.drop && st.touches < goal);
  const over = st.drop || st.touches >= goal;
  useEffect(() => {
    if (!over || reported.current) return;
    reported.current = true;
    onDone({ score: Math.round((st.touches / goal) * 100), title: st.touches >= goal ? `¡${goal} jueguitos!` : `${st.touches} jueguitos` });
  }, [over, st.touches, onDone]);
  function tap() {
    setSt(p => (p.drop || p.touches >= goal ? p : p.v > 0 && Math.abs(p.y - footY) < zone ? { ...p, v: -560 - rand() * 60, vx: (rand() - 0.5) * 80, touches: p.touches + 1, kick: p.kick + 1 } : { ...p, v: Math.max(p.v, 200) }));
  }
  useKeys({ Space: tap, Enter: tap }, !over);
  const inZone = st.v > 0 && Math.abs(st.y - footY) < zone;
  return <div className={s.engine}>
    <Hud><span>Jueguitos: {st.touches}/{goal}</span><span>Tocá cuando la pelota entra en el aro lima</span></Hud>
    <div className={s.tapLayer} onPointerDown={e => { e.preventDefault(); tap(); }}>
      <svg viewBox="0 0 800 460" className={s.scene} role="img" aria-label="Jugador haciendo jueguitos">
        <SceneDefs />
        <rect width={800} height={460} fill="url(#sky)" />
        <rect x={0} y={60} width={800} height={110} fill="url(#crowd)" opacity={0.6} />
        <rect x={0} y={400} width={800} height={60} fill="url(#grass)" />
        <g key={st.kick}><Player kit={ctx.us.kit} look={ctx.player.look} number={ctx.player.number} x={400} y={448} scale={2.05} facing="front" pose={st.kick ? 'kick' : 'idle'} /></g>
        <ellipse cx={st.x} cy={footY} rx={zone} ry={zone * 0.35} fill="none" stroke={inZone ? '#d3ef6a' : '#f2f0df'} strokeOpacity={inZone ? 0.95 : 0.3} strokeWidth={3} />
        <Ball x={st.x} y={Math.min(st.y, 430)} r={13} />
        <text x={680} y={120} textAnchor="middle" fontSize={64} fontWeight={800} fill="#d3ef6a">{st.touches}</text>
      </svg>
    </div>
    {st.drop && <Banner text="Se te cayó" tone="bad" />}
  </div>;
}

/** Recuperar el aire: mantener apretado mientras el círculo crece y soltar mientras se achica. */
function Aire({ skill, onDone }: MiniProps) {
  const period = tune(skill, 2.6, 4.2), total = period * 3;
  const [st, setSt] = useState({ t: 0, sync: 0 });
  const held = useRef(false), reported = useRef(false);
  useRaf(dt => setSt(p => ({ t: p.t + dt, sync: p.sync + (held.current === ((p.t + dt) % period < period / 2) ? dt : 0) })), st.t < total);
  useEffect(() => {
    if (st.t < total || reported.current) return;
    reported.current = true;
    const q = Math.round((st.sync / total) * 100);
    onDone({ score: q, title: `Respiración sincronizada al ${q}%` });
  }, [st.t, st.sync, total, onDone]);
  useEffect(() => {
    const d = (e: KeyboardEvent) => { if (e.key === ' ') { e.preventDefault(); held.current = true; } };
    const u = (e: KeyboardEvent) => { if (e.key === ' ') held.current = false; };
    window.addEventListener('keydown', d); window.addEventListener('keyup', u);
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); };
  }, []);
  function hold(v: boolean) { held.current = v; }
  const ph = (st.t % period) / period, inhale = ph < 0.5, size = inhale ? ph * 2 : 2 - ph * 2;
  return <div className={s.engine}>
    <Hud><TimerBar left={Math.max(0, total - st.t)} total={total} /><span>En ritmo: {Math.round((st.sync / Math.max(0.1, st.t)) * 100)}%</span></Hud>
    <div className={s.breath} onPointerDown={() => hold(true)} onPointerUp={() => hold(false)} onPointerLeave={() => hold(false)}>
      <div className={s.lung} style={{ transform: `scale(${0.45 + size * 0.55})` }} />
      <strong>{inhale ? 'Inhalá · mantené apretado' : 'Exhalá · soltá'}</strong>
      <small>Mantené presionado (o la barra espaciadora) mientras el círculo crece.</small>
    </div>
  </div>;
}

/** Tanda: tres penales (o tres atajadas si el entrenado es arquero). */
function Tanda(p: MiniProps) {
  const keeper = p.ctx.player.position === 'GK';
  const [n, setN] = useState(0);
  const scores = useRef<number[]>([]);
  if (keeper) return <Saves {...p} small onDone={r => p.onDone({ ...r, title: `Práctica de arquero: ${r.title}` })} />;
  const next = (r: MiniResult) => {
    scores.current.push(r.score);
    if (scores.current.length >= 3) { const avg = Math.round(scores.current.reduce((a, b) => a + b, 0) / 3); p.onDone({ score: avg, title: `Tanda de práctica: ${avg} de promedio` }); }
    else setN(v => v + 1);
  };
  return <div className={s.engine}><p className={s.note}><b>Penal {n + 1} de 3</b></p><RingShot key={n} {...p} scene="strike" onDone={next} /></div>;
}

export const TRAINING: Record<string, (p: MiniProps) => ReactNode> = {
  definicion: p => <RingShot {...p} scene="strike" />,
  jueguitos: p => <Jueguitos {...p} />,
  aire: p => <Aire {...p} />,
  esquivar: p => <Esquivar {...p} />,
  tanda: p => <Tanda {...p} />
};
