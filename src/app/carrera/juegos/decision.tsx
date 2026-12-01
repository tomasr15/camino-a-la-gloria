"use client";
import { useRef, useState, type ReactNode } from 'react';
import { Banner, TimerBar, clamp, rand, readSecs, shuffled, useKeys, useRaf, useTimeout, type MiniResult } from './core';
import s from './juegos.module.css';

export interface Option { label: string; hint?: string; q: number; good: string; bad: string }
export interface Step { prompt: string; context?: string; timer?: number; options: Option[]; art?: ReactNode }

/**
 * Decisiones encadenadas. La calidad de la opción pesa más que la stat del DT,
 * pero un DT con mejores stats convierte más seguido una buena idea en un buen resultado.
 */
export function Decision({ steps, skill, onDone, finalTitle }: { steps: Step[]; skill: number; onDone: (r: MiniResult) => void; finalTitle?: (avg: number) => string }) {
  const [i, setI] = useState(0);
  const [order] = useState(() => steps.map(st => shuffled(st.options.map((_, k) => k))));
  const [picked, setPicked] = useState<null | { o: Option; ok: boolean }>(null);
  const step = steps[i];
  const limitOf = (n: number) => (steps[n].timer ? steps[n].timer! * readSecs(skill, 0.6, 1.25) : 0);
  const [left, setLeft] = useState(limitOf(0));
  const clock = useRef(limitOf(0)), scores = useRef<number[]>([]), lines = useRef<string[]>([]);
  const later = useTimeout();
  function advance() {
    if (i + 1 >= steps.length) {
      const avg = Math.round(scores.current.reduce((a, b) => a + b, 0) / scores.current.length);
      onDone({ score: avg, title: finalTitle?.(avg) ?? (avg >= 70 ? 'Decisión de DT de primera' : avg >= 45 ? 'Decisión discutible' : 'La tribuna no entendió nada'), detail: lines.current.join(' ') });
      return;
    }
    setI(i + 1); setPicked(null); clock.current = limitOf(i + 1); setLeft(clock.current);
  }
  function choose(o: Option | null) {
    if (picked) return;
    if (!o) {
      const worst = [...step.options].sort((a, b) => a.q - b.q)[0];
      scores.current.push(5); lines.current.push('Te quedaste sin tiempo y el equipo improvisó.');
      setPicked({ o: { ...worst, bad: 'Te quedaste mudo: el equipo improvisó y salió mal.' }, ok: false });
      later(advance, 1500); return;
    }
    const ok = rand() < clamp(o.q * 0.8 + skill * 0.25 - 0.05, 0.05, 0.97);
    scores.current.push(ok ? Math.round(55 + o.q * 45) : Math.round(o.q * 40));
    lines.current.push(ok ? o.good : o.bad);
    setPicked({ o, ok }); later(advance, 1700);
  }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) choose(null); }, !!step?.timer && !picked);
  useKeys(Object.fromEntries((order[i] ?? []).map((k, idx) => [String(idx + 1), () => choose(step.options[k])])), !picked);
  if (!step) return null;
  return <div className={s.engine}>
    {step.art && <div className={s.sceneWrap}>{step.art}</div>}
    <div className={s.decision}>
      {steps.length > 1 && <small>Decisión {i + 1} de {steps.length}</small>}
      <h4>{step.prompt}</h4>
      {step.context && <p>{step.context}</p>}
      {!!step.timer && !picked && <TimerBar left={left} total={limitOf(i)} />}
      <div className={s.options}>{order[i].map((k, idx) => {
        const o = step.options[k];
        const state = picked ? (picked.o.label === o.label ? (picked.ok ? s.optGood : s.optBad) : s.optFaded) : '';
        return <button key={o.label} className={`${s.option} ${state}`} onClick={() => choose(o)} disabled={!!picked}><b>{idx + 1}</b><span>{o.label}{o.hint && <small>{o.hint}</small>}</span></button>;
      })}</div>
    </div>
    {picked && <Banner text={picked.ok ? picked.o.good : picked.o.bad} tone={picked.ok ? 'good' : 'bad'} />}
  </div>;
}
