"use client";
import type { Club } from '../../../../supabase/functions/_shared/game/model';
import { Player, SceneDefs } from './art';
import { kitsOf, lookOf, numberOf, surname } from './kits';
import { PLAYER_STYLES, setPlayerStyle, usePlayerStyle } from './player-style';
import s from './juegos.module.css';

/** Elegir cómo se dibujan los jugadores en los minijuegos. Se guarda en este navegador. */
export default function StylePicker({ club }: { club?: Club }) {
  const current = usePlayerStyle();
  const kits = kitsOf(club?.name);
  const ids = club?.players.map(p => p.id) ?? [];
  const field = club?.players.find(p => p.position === 'FWD') ?? club?.players[0];
  const keeper = club?.players.find(p => p.position === 'GK');
  const look = lookOf(field?.id ?? 'jugador'), keeperLook = lookOf(keeper?.id ?? 'arquero');
  const number = field ? numberOf(field.id, ids) : 9, keeperNumber = keeper ? numberOf(keeper.id, ids) : 1;
  const name = field ? surname(field.name) : 'JUGADOR';
  return <div className={s.stylePicker} role="radiogroup" aria-label="Estilo de los jugadores">
    {PLAYER_STYLES.map(st => <button key={st.id} type="button" role="radio" aria-checked={current === st.id} className={`${s.styleOption} ${current === st.id ? s.styleOn : ''}`} onClick={() => setPlayerStyle(st.id)}>
      <svg viewBox="-125 -150 250 160" aria-hidden="true">
        <SceneDefs />
        <rect x={-125} y={-6} width={250} height={16} fill="#2c5a2a" opacity={0.6} />
        <Player drawStyle={st.id} kit={kits.home} look={look} number={number} facing="front" x={-70} y={0} />
        <Player drawStyle={st.id} kit={kits.home} look={look} number={number} name={name} facing="back" x={0} y={0} />
        <Player drawStyle={st.id} kit={kits.keeper} look={keeperLook} number={keeperNumber} facing="front" keeper pose="ready" x={72} y={0} scale={0.9} />
      </svg>
      <span><b>{st.name}</b>{current === st.id && <em>En uso</em>}</span>
      <small>{st.desc}</small>
    </button>)}
  </div>;
}
