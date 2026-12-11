"use client";
import { useCallback, useState } from 'react';
import type { View } from '../../../supabase/functions/_shared/game/handler';
import type { Club, Command } from '../../../supabase/functions/_shared/game/model';
import { DRILL_PASS, PREP_GAMES, TRAINED_PER_ROUND, TRAINING_DRILLS, protectedKeeper } from '../../../supabase/functions/_shared/game/minigames';
import type { MiniResult } from './juegos/core';
import { buildCtx } from './juegos/people';
import { GAMES } from './juegos/registry';
import Stage from './juegos/stage';
import Overlay from './juegos/overlay';
import styles from './career-dashboard.module.css';
import j from './juegos/juegos.module.css';
import TrainingScreen from './training-screen';
import OfficeScreen from './office-screen';

const STATUS = { fit: 'En forma: +6 de ataque en el partido', normal: 'Entrenó normal', injured: 'Lesionado: se pierde esta fecha' } as const;
const POS: Record<string, string> = { GK: 'ARQ', DEF: 'DEF', MID: 'MED', FWD: 'DEL' };

/** Tres actividades de oficina por fecha, estables para la misma fecha. */
function offered(season: number, round: number) {
  const start = (season * 7 + round * 3) % PREP_GAMES.length;
  return [0, 1, 2].map(i => PREP_GAMES[(start + i * 4) % PREP_GAMES.length]);
}

export default function Previa({ game, clubs, disabled, send, saveError, retrySave, saving, section, onReturnToCentral }: { game: View; clubs: Club[]; disabled: boolean; send: (command: Command) => Promise<void>; saveError?: string; retrySave?: () => void; saving?: boolean; section?: 'training' | 'office'; onReturnToCentral: () => void }) {
  const club = clubs.find(c => c.id === game.clubId)!;
  const next = game.calendar.find(f => f.round === game.round && (f.home === game.clubId || f.away === game.clubId));
  const rivalId = next ? (next.home === game.clubId ? next.away : next.home) : club.id;
  const trained = game.training ?? {};
  const [trainees, setTrainees] = useState<string[]>([]);
  const trainee = trainees[0];
  const [scores, setScores] = useState<number[]>([]);
  const [activity, setActivity] = useState<string | null>(null);
  const [prepResult, setPrepResult] = useState<MiniResult | null>(null);
  const preseason = game.round === 1;
  const ctx = (protagonistId?: string) => buildCtx({ clubs, ourId: club.id, rivalId, homeId: next?.home ?? club.id, protagonistId, manager: game.manager, training: !!protagonistId });

  const onDrill = useCallback((r: MiniResult) => {
    const all = [...scores, r.score];
    setScores(all);
    if (all.length === TRAINING_DRILLS.length && trainee) void send({ type: 'train', season: game.season, round: game.round, playerIds: trainees, scores: all });
  }, [scores, trainee, trainees, send, game.season, game.round]);
  const onPrep = useCallback((r: MiniResult) => {
    setPrepResult(r);
    if (activity) void send({ type: 'prepare', season: game.season, round: game.round, activity, quality: r.score });
  }, [activity, send, game.season, game.round]);

  const count = Object.keys(trained).length;
  const drill = trainee && scores.length < TRAINING_DRILLS.length ? TRAINING_DRILLS[scores.length] : null;
  const traineePlayer = club.players.find(p => p.id === trainee);
  const traineePlayers = trainees.map(id => club.players.find(p => p.id === id)!);
  const trainingSaved = trainees.length > 0 && trainees.every(id => Boolean(trained[id]));
  const trainingOverlay = trainee && traineePlayer && <Overlay title={trainees.length > 1 ? 'Entrenamiento compartido' : `Entrenamiento · ${traineePlayer.name}`} subtitle={drill ? `Ejercicio ${scores.length + 1} de ${TRAINING_DRILLS.length}` : 'Resultado'}
      footer={drill ? undefined : <>
        {trainingSaved ? traineePlayers.map(player => <p key={player.id}>{player.name}: {STATUS[trained[player.id]]}.</p>) : <p>Guardando el entrenamiento…</p>}
        {saveError && <p role="alert">{saveError}</p>}
        {retrySave && <button className="button" disabled={saving} onClick={retrySave}>Reintentar entrenamiento</button>}
        <button className="button" disabled={disabled || !trainingSaved} onClick={() => { setTrainees([]); setScores([]); }} autoFocus>Volver al panel ▸</button>
      </>}>
      <div className={j.drills}>{TRAINING_DRILLS.map((d, i) => <span key={d} className={i < scores.length ? (scores[i] >= DRILL_PASS ? j.drillOk : j.drillBad) : i === scores.length ? j.drillNow : undefined}>{GAMES.training[d].name}<br />{i < scores.length ? `${scores[i]}` : ''}</span>)}</div>
      {drill && <Stage key={`${trainees.join('-')}-${drill}`} group="training" id={drill} ctx={ctx(trainee)} player={traineePlayer} kicker={trainees.length > 1 ? traineePlayers.map(player => player.name).join(' · ') : undefined} onResult={onDrill} />}
    </Overlay>;

  if (section === 'training') return <>
    <TrainingScreen game={game} club={club} disabled={disabled} onStart={playerIds => { setTrainees(playerIds); setScores([]); }}/>
    {trainingOverlay}
  </>;

  if (section === 'office') return <>
    <OfficeScreen game={game} activities={offered(game.season, game.round)} disabled={disabled} activity={activity} saving={Boolean(prepResult)}
      onSelect={value => { setActivity(value); setPrepResult(null); }} onReturnToCentral={onReturnToCentral}/>
    {!game.preparation && activity && !prepResult && <Overlay title="Oficina del DT" subtitle={GAMES.prep[activity].name}>
      <Stage key={activity} group="prep" id={activity} ctx={ctx()} onResult={onPrep}/>
    </Overlay>}
  </>;

  return <section className={`${styles.card} ${styles.encounter}`} aria-label={section === 'office' ? 'Oficina del DT' : 'Previa de la fecha'}>
    <p className={styles.kicker}>{preseason ? 'PRETEMPORADA' : next?.stage ? `PREVIA · ${next.stage === 'final' ? 'FINAL' : 'SEMIFINAL'}` : `PREVIA · JORNADA ${game.round}`}</p>
    <h2>{section === 'office' ? 'Oficina del DT' : preseason ? 'Arranca la temporada: poné a punto al plantel.' : 'Antes del partido.'}</h2>
    <div className={styles.dtStats}>{(['lectura', 'temple', 'liderazgo'] as const).map(k => <span key={k}>{k === 'lectura' ? 'Lectura' : k === 'temple' ? 'Temple' : 'Liderazgo'} <b>{game.manager[k]}</b></span>)}<small>Stats del DT: suben con tu reputación.</small></div>

    {section !== 'office' && <>
    <h3 className={styles.previaTitle}>Entrenamiento · {count}/{TRAINED_PER_ROUND} jugadores</h3>
    <p className="fine">Cada jugador hace {TRAINING_DRILLS.length} ejercicios. Si falla 3 se lesiona y se pierde la fecha; si falla 1 o ninguno llega en forma.</p>
    <p className="fine">El último arquero disponible queda reservado para el partido y no puede entrenar esta fecha.</p>
    {trainingOverlay}
    <div className={styles.trainList}>{club.players.map(p => {
      const st = trained[p.id];
      return <button key={p.id} className={`${styles.trainee} ${st ? styles['st_' + st] : ''}`} disabled={disabled || !!st || protectedKeeper(club, trained, p.id) || count >= TRAINED_PER_ROUND || game.phase !== 'ready'} onClick={() => { setTrainees([p.id]); setScores([]); }}>
        <b>{POS[p.position]}</b><span>{p.name}<small>{st ? STATUS[st] : `ATA ${p.attack} · DEF ${p.defense}${p.position === 'GK' ? ` · ARQ ${p.saves}` : ''}`}</small></span>
      </button>;
    })}</div>

    </>}
    <>
    <h3 className={styles.previaTitle}>Oficina del DT · una actividad por fecha</h3>
    {game.preparation ? <p>Hecho: {GAMES.prep[game.preparation.activity]?.name ?? game.preparation.activity} con {game.preparation.quality}/100. {game.preparation.quality >= 50 ? 'El equipo arranca el partido con un pequeño plus.' : 'No sumó: el equipo arranca con un pequeño minus.'}</p>
      : activity ? <>
        <p role="status">{prepResult ? 'Guardando la actividad…' : `Jugando: ${GAMES.prep[activity].name}`}</p>
        {!prepResult && <Overlay title="Oficina del DT" subtitle={GAMES.prep[activity].name}><Stage key={activity} group="prep" id={activity} ctx={ctx()} onResult={onPrep} /></Overlay>}
      </>
      : <div className={styles.prepChoices}>{offered(game.season, game.round).map(a => <button key={a} className="button secondary" disabled={disabled} onClick={() => { setActivity(a); setPrepResult(null); }}>{GAMES.prep[a].name}<small>{GAMES.prep[a].desc}</small></button>)}</div>}
    </>
  </section>;
}
