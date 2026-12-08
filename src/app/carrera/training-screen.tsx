"use client";
import { useState } from 'react';
import type { View } from '../../../supabase/functions/_shared/game/handler';
import type { Club, Player, Position } from '../../../supabase/functions/_shared/game/model';
import { protectedKeeper, TRAINED_PER_ROUND, TRAINING_DRILLS } from '../../../supabase/functions/_shared/game/minigames';
import CareerActionIcon from './career-action-icon';
import s from './training-screen.module.css';

const POS: Record<Position, string> = { GK: 'ARQ', DEF: 'DEF', MID: 'MED', FWD: 'DEL' };
const STATUS = { fit: 'En forma', normal: 'Entrenamiento normal', injured: 'Lesionado: se pierde esta fecha' };

function Bib() {
  return <svg viewBox="0 0 48 56" fill="none" aria-hidden="true" focusable="false">
    <path d="M15 4c0 7 18 7 18 0l8 3c-3 11-2 14 3 20v25H4V27c5-6 6-9 3-20l8-3Z" fill="#4a86bb" stroke="#9dc4e1" strokeWidth="1.5"/>
    <path d="M15 4c0 8 18 8 18 0M11 27v19m26-19v19M9 48h30" stroke="#2d587c" strokeWidth="1.5"/>
  </svg>;
}

function PlayerStats({ player }: { player: Player }) {
  return <>ATA {player.attack} · DEF {player.defense}{player.position === 'GK' && <> · ARQ {player.saves}</>}</>;
}

function OutcomeIcon({ kind }: { kind: 'fit' | 'normal' | 'injured' }) {
  return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" focusable="false">
    <circle cx="16" cy="16" r="13"/>
    {kind === 'fit' ? <path d="m9 16 5 5 9-10"/> : kind === 'normal' ? <path d="M16 8v11m0 4v1"/> : <path d="M9 16h14M16 9v14"/>}
  </svg>;
}

/** Select up to two players for one shared set of drills, saved together by Previa. */
export default function TrainingScreen({ game, club, disabled, onStart }: { game: View; club: Club; disabled: boolean; onStart: (playerIds: string[]) => void }) {
  const [filter, setFilter] = useState<Position | 'all'>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const trained = game.training ?? {};
  const count = Object.keys(trained).length;
  const selected = club.players.filter(player => selectedIds.includes(player.id) && !trained[player.id]);
  const unavailable = (player: Player) => disabled || Boolean(trained[player.id]) || protectedKeeper(club, trained, player.id, selectedIds.filter(id => id !== player.id)) || count >= TRAINED_PER_ROUND || game.phase !== 'ready';
  const completed = club.players.filter(player => trained[player.id]);
  const previewPlayers = [...completed, ...selected];
  const canStart = selected.length > 0 && count + selected.length <= TRAINED_PER_ROUND && selected.every(player => !unavailable(player));
  const next = game.calendar.find(f => f.round === game.round && (f.home === game.clubId || f.away === game.clubId));
  const label = next?.stage ? `PREVIA · ${next.stage === 'final' ? 'FINAL' : 'SEMIFINAL'}` : game.round === 1 ? 'PRETEMPORADA · JORNADA 1' : `PREVIA · JORNADA ${game.round}`;

  return <section className={s.screen} aria-label="Entrenamiento">
    <div className={s.layout}>
      <section className={s.roster} aria-label="Selección de jugadores">
        <header className={s.rosterHeader}>
          <p className={s.eyebrow}>{label}</p>
          <h1>Entrenamiento prepartido</h1>
          <p>{count >= TRAINED_PER_ROUND ? 'Completaste los entrenamientos de esta fecha.' : <>Elegí hasta {TRAINED_PER_ROUND - count} {TRAINED_PER_ROUND - count === 1 ? 'jugador' : 'jugadores'} para una sola sesión.</>}</p>
        </header>
        <div className={s.filters} role="group" aria-label="Filtrar jugadores por posición">
          {(['all', 'GK', 'DEF', 'MID', 'FWD'] as const).map(position => <button key={position} type="button" aria-pressed={filter === position} onClick={() => setFilter(position)}>{position === 'all' ? 'Todos' : POS[position]}</button>)}
        </div>
        <ul className={s.players} aria-label="Plantel" tabIndex={0}>
          {club.players.filter(player => filter === 'all' || player.position === filter).map(player => {
            const status = trained[player.id];
            const reserved = protectedKeeper(club, trained, player.id, selectedIds.filter(id => id !== player.id));
            const checked = selected.some(p => p.id === player.id);
            return <li key={player.id}><button type="button" className={`${s.player} ${checked ? s.selected : ''}`} aria-pressed={checked} disabled={unavailable(player) || (!checked && count + selected.length >= TRAINED_PER_ROUND)} onClick={() => setSelectedIds(ids => checked ? ids.filter(id => id !== player.id) : [...ids.filter(id => !trained[id]), player.id])}>
              <span className={s.position}>{POS[player.position]}</span>
              <span className={s.playerInfo}><strong>{player.name}</strong><small>{status ? STATUS[status] : reserved ? 'Reservado para el partido' : <PlayerStats player={player}/>}</small></span>
              <span className={s.selectionMark} aria-hidden="true">{checked || status ? '✓' : ''}</span>
            </button></li>;
          })}
        </ul>
      </section>

      <section className={s.preview} aria-label="Sesión de entrenamiento">
        <p className={s.counter} aria-live="polite"><svg viewBox="0 0 28 22" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="4"/><circle cx="21" cy="6" r="3"/><path d="M1 21v-5c0-7 16-7 16 0v5H1Zm18 0v-5a11 11 0 0 0-2-6c7-2 10 1 10 6v5h-8Z"/></svg><span>{count >= TRAINED_PER_ROUND ? <><b>{count}/{TRAINED_PER_ROUND}</b> entrenados</> : <><b>{selected.length}/{TRAINED_PER_ROUND - count}</b> seleccionados</>}</span></p>
        <div className={s.previewContent}>
        <div className={s.heroHeading}><CareerActionIcon kind="training"/><div><h2>Sesión de<br/> entrenamiento</h2><p>{TRAINING_DRILLS.length} ejercicios · una sola sesión</p></div></div>
        <div className={s.previewSelection} aria-live="polite">
          {previewPlayers.length ? previewPlayers.map(player => <div className={s.selectedPlayer} key={player.id}>
            <Bib/><div><strong>{player.name}</strong><p>{POS[player.position]} · <PlayerStats player={player}/></p>{trained[player.id] && <small>{STATUS[trained[player.id]]}</small>}</div>
          </div>) : <div className={s.emptySelection}><Bib/><p>Seleccioná uno o dos jugadores del plantel.</p></div>}
        </div>
        <button className={s.start} type="button" disabled={!canStart} onClick={() => { if (canStart) onStart(selected.map(player => player.id)); }}>Iniciar entrenamiento <span aria-hidden="true">›</span></button>
        </div>
      </section>
    </div>

    <footer className={s.legend} aria-label="Resultados del entrenamiento">
      <span className={s.fit}><OutcomeIcon kind="fit"/><span>0–1 fallos: <b>En forma</b></span></span>
      <span className={s.normal}><OutcomeIcon kind="normal"/><span>2 fallos: <b><span className={s.longLabel}>Entrenamiento </span>normal</b></span></span>
      <span className={s.injured}><OutcomeIcon kind="injured"/><span>3 o más fallos: <b>Lesión</b></span></span>
      <p>El último arquero disponible queda reservado para el partido.</p>
    </footer>
  </section>;
}
