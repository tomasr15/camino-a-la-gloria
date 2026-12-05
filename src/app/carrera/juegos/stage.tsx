"use client";
import { useCallback, useState } from 'react';
import type { Player as DataPlayer } from '../../../../supabase/functions/_shared/game/model';
import { Player } from './art';
import { skillOf, type MiniCtx, type MiniResult } from './core';
import { GAMES, STAT_LABEL, type GameGroup, type StatSource } from './registry';
import { KITS_DT } from './people';
import { PLAYER_STYLES, setPlayerStyle, usePlayerStyle } from './player-style';
import s from './juegos.module.css';

export function statValue(stat: StatSource, player: DataPlayer | undefined, manager: MiniCtx['manager']) {
  if (stat === 'lectura' || stat === 'temple' || stat === 'liderazgo') return manager[stat];
  if (!player) return 50;
  if (stat === 'fisico') return Math.round((player.attack + player.defense) / 2);
  return player[stat];
}

/**
 * Presenta un minijuego: tutorial corto, quién juega y con qué stat; después lo juega
 * y devuelve el resultado. No manda nada al servidor: eso lo decide quien lo usa.
 */
export default function Stage({ group, id, ctx, player, kicker, onResult, autoStart = false }: {
  group: GameGroup; id: string; ctx: MiniCtx; player?: DataPlayer; kicker?: string; onResult: (r: MiniResult) => void; autoStart?: boolean;
}) {
  const info = GAMES[group][id];
  const drawn = usePlayerStyle();
  const [playing, setPlaying] = useState(autoStart);
  const [done, setDone] = useState(false);
  // Cada minijuego llama a onDone una sola vez (tienen su propia guarda).
  const onDone = useCallback((r: MiniResult) => {
    setDone(true);
    onResult({ ...r, score: Math.max(0, Math.min(100, Math.round(r.score))) });
  }, [onResult]);
  if (!info) return <div className={s.stage}><p className={s.note}>Minijuego no disponible.</p></div>;
  const value = statValue(info.stat, player, ctx.manager), skill = skillOf(value);
  const dt = info.stat === 'lectura' || info.stat === 'temple' || info.stat === 'liderazgo';
  const who = dt ? 'El DT' : ctx.player.name;
  return <section className={s.stage} aria-label={info.name}>
    {!playing ? <div className={s.intro}>
      <div>
        {kicker && <span className={s.kicker}>{kicker}</span>}
        <h3>{info.name}</h3>
        <p>{info.desc}</p>
        <ol className={s.steps}>{info.steps.map(step => <li key={step}>{step}</li>)}</ol>
        <button className={s.action} onClick={() => setPlaying(true)} autoFocus>Empezar ▸</button>
      </div>
      <div className={s.who}>
        <svg viewBox="-34 -138 68 142" width={48} height={98} aria-hidden="true"><Player keeper={info.stat === 'saves'} kit={dt ? KITS_DT : info.stat === 'saves' ? ctx.us.keeperKit : ctx.player.kit} look={dt ? { skin: '#d39a6a', hair: '#8f8f8f', style: 'short', beard: true } : ctx.player.look} number={dt ? 0 : ctx.player.number} facing="front" pose="idle" /></svg>
        <div><b>{who}</b><small>Juega con {STAT_LABEL[info.stat]} {value}</small>
          <span className={s.statLine}><small>{STAT_LABEL[info.stat]}</small><i><b style={{ width: `${value}%` }} /></i><em>{value}</em></span>
          <small>{skill > 0.6 ? 'Zonas amplias y más tiempo.' : skill > 0.3 ? 'Dificultad media.' : 'Ventanas cortas: va a costar.'}</small>
          <span className={s.styleChips} role="radiogroup" aria-label="Estilo de los jugadores">{PLAYER_STYLES.map(st => <button key={st.id} type="button" role="radio" aria-checked={drawn === st.id} className={drawn === st.id ? s.chipOn : undefined} onClick={() => setPlayerStyle(st.id)}>{st.name.split(' ')[0]}</button>)}</span></div>
      </div>
    </div> : <div aria-busy={done}>{info.render({ ctx, skill, config: {}, onDone })}</div>}
  </section>;
}
