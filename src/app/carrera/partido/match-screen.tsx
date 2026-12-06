'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Command, Selection } from '../../../../supabase/functions/_shared/game/model';
import { readDraft, validSelection } from '@/lib/lineup-draft';
import { GameRequestError, readGame, readSettledGame, sendDecision, simulatedPossession, type Decision, type GameSnapshot } from '@/lib/career-game';
import { getSupabase } from '@/lib/supabase';
import { withReference } from '@/lib/functions';
import MatchFlow from '../match-flow';
import MatchNarrative from '../match-narrative';
import { CareerLoading, useCareerTheme } from '../career-theme';
import ClubCrest from '../club-crest';
import styles from './match-screen.module.css';

type Event = NonNullable<NonNullable<GameSnapshot['game']>['match']>['events'][number];
// Milisegundos reales por minuto de partido: los 90 minutos pasan en unos 10 segundos.
const TICK_MS = 110;

export default function MatchScreen() {
  const { confirmTheme, theme } = useCareerTheme();
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<Decision | null>(null);
  const [preparation, setPreparation] = useState<{ selection: Selection; automatic: boolean; season: number; round: number } | null>(null);
  const [startRetry, setStartRetry] = useState<Decision | null>(null);
  // Reloj visible del partido: avanza hasta la próxima ocasión o hasta el final.
  const [clock, setClock] = useState<number | null>(null);
  const [flowActive, setFlowActive] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(true);
  const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeMatch = useRef<{ fixtureId: string; season: number } | null>(null);
  const game = snapshot?.game;
  const preparing = Boolean(preparation && game?.phase === 'ready' && game.season === preparation.season && game.round === preparation.round);
  const fixture = preparing ? game?.calendar.find(item => item.round === game.round && (item.home === game.clubId || item.away === game.clubId)) : null;
  const match = fixture ? { ...fixture, events: [], homeGoals: 0, awayGoals: 0 } : game?.match ?? game?.lastMatch;
  // Presentation follows the fixture being watched, even if the server already
  // committed its result and eliminated the manager before the visible clock ends.
  const titleMatch = Boolean(match?.stage);
  const home = snapshot?.clubs.find(club => club.id === match?.home);
  const away = snapshot?.clubs.find(club => club.id === match?.away);
  const playerName = useCallback((id: string) => snapshot?.clubs.flatMap(club => club.players).find(player => player.id === id)?.name ?? 'Jugador', [snapshot]);
  const pendingEvent = game?.phase === 'playing' ? game.match?.pendingEvent : null;
  const minute = clock ?? 0;
  const target = preparing ? 0 : game?.phase === 'playing' ? pendingEvent?.minute ?? 90 : 90;
  const chanceReached = Boolean(pendingEvent && minute >= pendingEvent.minute);
  const events: Event[] = (match?.events ?? []).filter(event => event.minute <= minute && !event.penalty);
  const goals = { home: events.filter(event => event.goal && event.clubId === match?.home).length, away: events.filter(event => event.goal && event.clubId === match?.away).length };
  const isFinal = Boolean(!preparing && game && game.phase !== 'playing' && game.lastMatch) && minute >= 90;

  useEffect(() => {
    if (clock === null || flowActive || clock >= target) return;
    const timer = window.setInterval(() => setClock(value => Math.min(target, (value ?? 0) + 1)), TICK_MS);
    return () => window.clearInterval(timer);
  }, [clock, flowActive, target]);

  useEffect(() => {
    mounted.current = true;
    if (exitTimer.current) clearTimeout(exitTimer.current);
    const finishOnExit = () => {
      if (activeMatch.current) void readSettledGame(getSupabase()!, activeMatch.current).catch(() => { /* Recover on the next authenticated load. */ });
    };
    window.addEventListener('pagehide', finishOnExit);
    void readSettledGame(getSupabase()!).then(data => {
      if (!mounted.current) return;
      const params = new URLSearchParams(window.location.search);
      const loadedGame = data.game;
      let visibleStage = loadedGame?.match?.stage ?? loadedGame?.lastMatch?.stage;
      const club = data.clubs.find(item => item.id === loadedGame?.clubId);
      if (params.get('preparar') === '1' && loadedGame?.phase === 'ready' && club &&
          loadedGame.season === Number(params.get('temporada')) && loadedGame.round === Number(params.get('jornada'))) {
        const selection = readDraft(params.get('borrador') ?? '', club);
        if (validSelection(club, selection)) {
          visibleStage = loadedGame.calendar.find(f=>f.round===loadedGame.round && (f.home===loadedGame.clubId || f.away===loadedGame.clubId))?.stage;
          setPreparation({ selection, automatic: params.get('modo') === 'auto', season: loadedGame.season, round: loadedGame.round });
        }
      }
      confirmTheme(Boolean(visibleStage));
      setSnapshot(data);
      // Al volver a un partido en curso el reloj retoma desde la última jugada; uno terminado se muestra completo.
      setClock(loadedGame?.phase === 'playing' ? loadedGame.match?.events.at(-1)?.minute ?? 0 : 90);
    }).catch(error => {
      if (mounted.current) setMessage(error instanceof GameRequestError ? withReference(error.message, error.reference) : 'No pudimos cargar el partido.');
    }).finally(() => { if (mounted.current) setBusy(false); });
    return () => {
      mounted.current = false;
      window.removeEventListener('pagehide', finishOnExit);
      // Let Strict Mode replay cancel cleanup; a real route exit completes auto.
      exitTimer.current = setTimeout(finishOnExit, 0);
    };
  }, [confirmTheme]);

  async function startMatch() {
    if (!snapshot || !game || !preparation || lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage('');
    let decision: Decision = startRetry ?? {
      requestId: crypto.randomUUID(),
      expectedVersion: snapshot.version,
      command: { type: 'start', season: preparation.season, round: preparation.round, ...preparation.selection },
    };
    try {
      let receipt = await sendDecision(getSupabase()!, decision);
      if (!mounted.current) return;
      if (preparation.automatic && decision.command.type === 'start' && receipt.game?.phase === 'playing') {
        decision = {
          requestId: crypto.randomUUID(),
          expectedVersion: receipt.version,
          command: { type: 'auto', season: receipt.game.season, round: receipt.game.round },
        };
        receipt = await sendDecision(getSupabase()!, decision);
      }
      if (!mounted.current) return;
      confirmTheme(Boolean((receipt.game?.match ?? receipt.game?.lastMatch)?.stage));
      setSnapshot({ ...snapshot, ...receipt });
      activeMatch.current = receipt.game?.phase === 'playing' && receipt.game.match ? { fixtureId: receipt.game.match.id, season: receipt.game.season } : null;
      setStartRetry(null);
      setPreparation(null);
      setClock(0);
    } catch (error) {
      if (!mounted.current) return;
      setStartRetry(decision);
      setMessage(error instanceof GameRequestError ? withReference(error.message, error.reference) : 'No pudimos iniciar el partido. Reintentá para recuperar la acción.');
    } finally {
      lock.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  /** Envía la jugada que resolvió un minijuego (remate, defensa o decisión del DT) o la resolución automática. */
  async function send(command?: Command) {
    if (!snapshot || !game || lock.current) return;
    const decision: Decision = pending ?? { requestId: crypto.randomUUID(), expectedVersion: snapshot.version, command: command! };
    lock.current = true; setBusy(true); setMessage('');
    try {
      const receipt = await sendDecision(getSupabase()!, decision);
      if (!mounted.current) return;
      activeMatch.current = receipt.game?.phase === 'playing' && receipt.game.match ? { fixtureId: receipt.game.match.id, season: receipt.game.season } : null;
      confirmTheme(Boolean((receipt.game?.match ?? receipt.game?.lastMatch)?.stage));
      setSnapshot({ ...snapshot, ...receipt }); setPending(null);
    } catch (error) {
      if (!mounted.current) return;
      if (error instanceof GameRequestError && error.status === 409) {
        try {
          const current = await readGame(getSupabase()!);
          if (mounted.current) {
            const command = decision.command;
            const sameEvent = 'eventId' in command && current.game?.match?.pendingEvent?.id === command.eventId;
            activeMatch.current = current.game?.phase === 'playing' && current.game.match
              ? { fixtureId: current.game.match.id, season: current.game.season } : null;
            confirmTheme(Boolean((current.game?.match ?? current.game?.lastMatch)?.stage));
            setSnapshot(current);
            setPending(sameEvent ? { ...decision, requestId: crypto.randomUUID(), expectedVersion: current.version } : null);
            setMessage(sameEvent ? 'La partida cambió. Reintentá la jugada con el estado actualizado.' : 'La partida se actualizó con su estado guardado.');
          }
        } catch {
          if (mounted.current) { setPending(decision); setMessage('No pudimos recuperar la partida. Reintentá la jugada.'); }
        }
        return;
      }
      setPending(decision);
      setMessage(error instanceof GameRequestError ? withReference(error.message, error.reference) : 'No pudimos confirmar la jugada. Reintentá para recuperar su resultado.');
    } finally { lock.current = false; if (mounted.current) setBusy(false); }
  }

  function teamStats(teamId: string | undefined, teamName: string | undefined) {
    const teamEvents = events.filter(event => event.clubId === teamId && event.kind !== 'dt');
    const shots = teamEvents.length + (chanceReached && pendingEvent?.kind !== 'dt' && pendingEvent?.clubId === teamId ? 1 : 0);
    const scored = teamEvents.filter(event => event.goal).length;
    const possession = match && game ? simulatedPossession(game.season, match.id, match.home, events) : { home: 50, away: 50 };
    const share = preparing ? 50 : teamId === match?.home ? possession.home : possession.away;
    return <section className={styles.stats} aria-label={`Estadísticas de ${teamName ?? 'equipo'}`}>
      <h2>{teamName}</h2>
      <div className={styles.stat}><span>Posesión</span><strong>{share}%</strong><small>Posesión simulada</small></div>
      <div className={styles.stat}><span>Tiros</span><strong>{shots}</strong><small>Registrados hasta ahora</small></div>
      <div className={styles.stat}><span>Ocasiones</span><strong>{shots}</strong><small>{scored} convertidas</small></div>
    </section>;
  }

  if (busy && !snapshot) return <CareerLoading/>;
  if (!match) return <main className={`${styles.screen} ${theme === 'title' ? styles.titleTheme : ''}`}><section className={styles.empty}><p className={styles.kicker}>MODO CARRERA</p><h1>{message || 'No hay un partido en curso.'}</h1><Link className="button" href="/carrera">Volver a Carrera</Link></section></main>;

  const displayEvents = [...events].sort((a, b) => a.minute - b.minute);
  const milestone = (at: number, label: string) => (
    <li className={styles.milestone}><time>{at}′</time><span>{label}</span></li>
  );
  const renderEvent = (event: Event) => (
    <li key={event.id} className={event.goal ? styles.goal : undefined}>
      <time>{event.minute}′</time>
      <div className={event.clubId === match.home ? styles.homeEvent : styles.awayEvent}>
        <span aria-hidden="true">{event.kind === 'dt' ? '🧠' : event.goal ? '⚽︎' : '◎'}</span>
        <div><strong>{event.kind === 'dt' ? 'Decisión del DT' : playerName(event.playerId)}</strong><p>{event.kind === 'dt' ? 'Entretiempo' : event.goal ? '¡Gol!' : 'Ocasión fallada'}</p></div>
      </div>
    </li>
  );
  return <main data-career-theme={titleMatch ? "title" : undefined} className={`${styles.screen} ${titleMatch ? styles.titleTheme : ""}`}>
    <header className={styles.scoreboard}>
      <p className={`${styles.kicker} ${styles.competition}`}>{match.stage ? `${match.stage === 'final' ? 'FINAL' : 'SEMIFINAL'} · CANCHA NEUTRAL` : `LIGA DE CARRERA · JORNADA ${match.round}`}</p>
      <div className={styles.team}><ClubCrest club={home} className={styles.crest}/><strong>{home?.name ?? 'Local'}</strong></div>
      <div className={styles.score}><strong>{goals.home}<i>:</i>{goals.away}</strong><span>{preparing ? '00:00 · Por comenzar' : isFinal ? '90:00 · Final' : game?.match?.shootout ? '90:00 · Tanda de penales' : `${minute}′ · ${chanceReached ? 'Ocasión en juego' : 'Encuentro en curso'}`}</span><span className={styles.clockBar} aria-hidden="true"><i style={{ width: `${preparing ? 0 : Math.min(100, minute / 90 * 100)}%` }}/></span></div>
      <div className={`${styles.team} ${styles.away}`}><ClubCrest club={away} className={styles.crest}/><strong>{away?.name ?? 'Visitante'}</strong></div>
    </header>
    {'shootout' in match && match.shootout && <section className={styles.penalties} aria-label='Tanda de penales' aria-live='polite'><strong>Penales: {home?.name} {match.shootout.home} — {match.shootout.away} {away?.name}</strong><p>{match.shootout.winner ? `Ganador: ${snapshot?.clubs.find(c=>c.id===match.shootout!.winner)?.name}` : 'Cinco por equipo · cierre anticipado y muerte súbita'}</p><ol>{match.shootout.attempts.map((a,i)=><li key={a.id}>{Math.floor(i/2)+1}. {snapshot?.clubs.find(c=>c.id===a.clubId)?.name}: {a.goal ? 'Gol' : 'Fallado'}</li>)}</ol></section>}
    <div className={styles.matchBody}>
      {teamStats(match.home, home?.name)}
      <div className={styles.centerColumn}>
      <section className={`${styles.timeline} ${flowActive ? styles.timelinePlaying : ''}`} aria-label="Cronología del partido">
        {!flowActive && <div className={styles.timelineHead}><h1>{isFinal ? 'Final del encuentro' : 'Acontecimientos'}</h1></div>}
        {preparing && <div className={styles.kickoff}>
          <p className={styles.kicker}>TODO LISTO PARA JUGAR</p>
          <h2>El encuentro está por comenzar</h2>
          <p>{preparation?.automatic ? 'Seguí el resultado de la simulación automática.' : 'Intervení en las ocasiones de tu equipo.'}</p>
          <button className="button" disabled={busy} onClick={() => void startMatch()}>{busy ? 'Iniciando…' : startRetry ? 'Reintentar inicio' : 'Empezar partido'}</button>
        </div>}
        {!preparing && game && snapshot && <MatchFlow game={game} clubs={snapshot.clubs} disabled={busy || pending !== null} send={command => send(command)} hold={!chanceReached} onActiveChange={setFlowActive} inline className={styles.flowPanel}/>}
        {message && <p className={styles.message} role="status">{message}{pending && !busy && <> <button className="button secondary" onClick={() => void send()}>Reintentar jugada</button></>}</p>}
        {!preparing && !flowActive && <ol className={styles.events} tabIndex={0} aria-label="Jugadas por minuto">
          {displayEvents.filter(event => event.minute <= 45).map(renderEvent)}
          {(isFinal || minute > 45) && milestone(45, 'Fin del primer tiempo')}
          {displayEvents.filter(event => event.minute > 45).map(renderEvent)}
          {isFinal && milestone(90, 'Fin del encuentro')}
          {!displayEvents.length && <li className={styles.quiet}>El encuentro todavía no registra ocasiones.</li>}
        </ol>}
      </section>
      {isFinal && game && <MatchNarrative key={`${game.season}/${match.id}`} season={game.season} fixtureId={match.id}/>}
      </div>
      {teamStats(match.away, away?.name)}
    </div>
    <footer className={styles.footer}>
      {isFinal && <Link className="button secondary" href="/carrera?volver=partido"><span aria-hidden="true">←</span> Volver a Carrera</Link>}
      {busy && <span role="status">Guardando la jugada…</span>}
    </footer>
  </main>;
}
