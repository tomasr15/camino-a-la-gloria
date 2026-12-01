"use client";
import { useEffect, useRef, useState } from 'react';
import { Ball, GoalScene, Player, type Pose } from './art';
import { useRaf, type Direction, type MiniCtx } from './core';
import { surname } from './kits';
import s from './juegos.module.css';

type Kind = 'attack' | 'defense';
type Shape = 'goal' | 'saved' | 'wide' | 'over' | 'post';
const TX: Record<Direction, number> = { left: 300, center: 400, right: 500 };
const other = (d: Direction): Direction => (d === 'left' ? 'right' : d === 'right' ? 'left' : 'left');

/**
 * Forma del desenlace a partir de lo que confirmó el servidor. El arquero siempre es
 * coherente: si fue gol se tira al otro lado; si no, se tira al lado de la pelota.
 */
export function outcomeShape(kind: Kind, goal: boolean, direction: Direction, precision: number): { shape: Shape; ball: Direction; keeper: Direction } {
  if (kind === 'defense') return goal ? { shape: 'goal', ball: other(direction), keeper: direction } : { shape: 'saved', ball: direction, keeper: direction };
  if (goal) return { shape: 'goal', ball: direction, keeper: other(direction) };
  if (precision < 22) return { shape: direction === 'center' ? 'over' : 'wide', ball: direction, keeper: other(direction) };
  if (precision < 32) return { shape: 'post', ball: direction, keeper: direction };
  return { shape: 'saved', ball: direction, keeper: direction };
}

function endPoint(d: Direction, shape: Shape, precision: number) {
  const high = Math.min(1, precision / 100);
  if (shape === 'wide') return { x: d === 'right' ? 625 : 175, y: 215 };
  if (shape === 'over') return { x: TX[d], y: 82 };
  if (shape === 'post') return d === 'center' ? { x: 400, y: 124 } : { x: d === 'left' ? 236 : 564, y: 190 };
  if (shape === 'saved') return { x: TX[d] + (d === 'left' ? 24 : d === 'right' ? -24 : 0), y: 205 };
  return { x: TX[d] + (d === 'left' ? -40 : d === 'right' ? 40 : 0) * Math.max(0.4, high), y: 236 - 84 * Math.max(0.3, high) };
}

export const OUTCOME_TEXT: Record<Shape, string> = { goal: '¡GOOOL!', saved: '¡ATAJÓ!', wide: 'Afuera', over: 'Por arriba', post: '¡Palo!' };

/** Remate final animado con el resultado confirmado por el motor. */
export function Outcome({ ctx, kind, goal, direction, precision, onFinished }: {
  ctx: MiniCtx; kind: Kind; goal: boolean; direction: Direction; precision: number; onFinished?: () => void;
}) {
  const plan = outcomeShape(kind, goal, direction, precision);
  const shooter = kind === 'attack' ? ctx.player : ctx.rival;
  const keeper = kind === 'attack' ? ctx.rivalKeeper : ctx.keeper;
  const shooterKit = kind === 'attack' ? ctx.us.kit : ctx.them.kit;
  const keeperKit = kind === 'attack' ? ctx.them.keeperKit : ctx.us.keeperKit;
  const [t, setT] = useState(0);
  const done = useRef(false);
  const RUN = 0.38, FLY = 0.62, AFTER = 0.6;
  useRaf(dt => setT(v => v + dt), t < RUN + FLY + AFTER + 0.9);
  useEffect(() => {
    if (t >= RUN + FLY + AFTER + 0.9 && !done.current) { done.current = true; onFinished?.(); }
  }, [t, onFinished]);
  const start = { x: 400, y: 410, r: 9.5 }, end = endPoint(plan.ball, plan.shape, precision);
  let ball = start, shooterPose: Pose = 'run', shooterX = 330 + 40 * Math.min(1, t / RUN), keeperPose: Pose = 'ready';
  const dive: Pose = plan.keeper === 'left' ? 'diveLeft' : plan.keeper === 'right' ? 'diveRight' : 'jump';
  if (t >= RUN) {
    const k = Math.min(1, (t - RUN) / FLY), e = 1 - Math.pow(1 - k, 2);
    shooterPose = 'kick'; shooterX = 370;
    keeperPose = k > 0.15 ? dive : 'ready';
    const arc = Math.sin(Math.PI * k) * (plan.shape === 'over' ? 70 : 40);
    ball = { x: start.x + (end.x - start.x) * e, y: start.y + (end.y - start.y) * e - arc, r: start.r - 3.6 * e };
    if (k >= 1) {
      const a = Math.min(1, (t - RUN - FLY) / AFTER), ea = 1 - Math.pow(1 - a, 3);
      const bounce = plan.shape === 'goal' ? { x: end.x, y: end.y + 16 } : plan.shape === 'saved' ? { x: end.x + (plan.ball === 'right' ? 95 : -95), y: 300 } : plan.shape === 'post' ? { x: end.x + (plan.ball === 'left' ? 70 : -70), y: 330 } : { x: end.x + (plan.ball === 'left' ? -30 : 30), y: end.y - 20 };
      ball = { x: end.x + (bounce.x - end.x) * ea, y: end.y + (bounce.y - end.y) * ea, r: 5.9 };
      // El que patea festeja solo si fue gol; si se la atajaron, se lamenta (sea nuestro o del rival).
      shooterPose = goal ? 'celebrate' : 'sad';
    }
  }
  const landed = t >= RUN + FLY;
  const good = kind === 'attack' ? goal : !goal;
  return <div className={s.outcome}>
    <GoalScene crowdPulse={landed && good} tint={[ctx.us.kit.shirt, ctx.us.kit.second]} label="Desenlace de la jugada">
      <Player kit={keeperKit} look={keeper.look} number={keeper.number} pose={keeperPose} x={400} y={266} scale={1.15} facing="front" keeper />
      {landed && plan.shape === 'goal' && <path d="M244,132 L556,132 L548,262 L252,262 Z" fill="#fff" className={s.netFlash} />}
      <Player kit={shooterKit} look={shooter.look} number={shooter.number} name={surname(shooter.name)} pose={shooterPose} x={shooterX} y={455} scale={1.4} facing="back" />
      <Ball x={ball.x} y={ball.y} r={ball.r} spin={!landed} />
    </GoalScene>
    {landed && <div className={`${s.outcomeText} ${good ? '' : s.outcomeBad}`}>{kind === 'defense' ? (goal ? 'Gol del rival' : plan.shape === 'saved' ? '¡ATAJADÓN!' : 'La sacaste') : OUTCOME_TEXT[plan.shape]}</div>}
  </div>;
}
