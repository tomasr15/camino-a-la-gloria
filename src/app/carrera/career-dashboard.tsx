"use client";
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Club, Command, Selection } from '../../../supabase/functions/_shared/game/model';
import { careerOverview, GameRequestError, readSettledGame, sendDecision, type Decision, type GameSnapshot } from '@/lib/career-game';
import { getSupabase } from '@/lib/supabase';
import { withReference } from '@/lib/functions';
import styles from './career-dashboard.module.css';
import { draftKey, readDraft, saveDraft, validSelection, withoutInjured } from '@/lib/lineup-draft';
import TeamEditor from './team-editor';
import Previa from './previa';
import StylePicker from './juegos/style-picker';
import ClubCrest from './club-crest';
import CareerCalendar from './career-calendar';
import PlayoffBracket from './playoff-bracket';
import ChampionCelebration from './champion-celebration';
import { CareerLoading, useCareerTheme } from './career-theme';
import { calendarDateLabel, fixtureDate } from '@/lib/career-calendar';
import { TRAINED_PER_ROUND } from '../../../supabase/functions/_shared/game/minigames';
import CareerActionIcon from './career-action-icon';
import CareerTutorial from './career-tutorial';

function ClubMark({ club }: { club?: Club }) {
  return <ClubCrest club={club} className={styles.clubMark} label={`Distintivo de ${club?.name ?? 'club'}`}/>;
}

export default function CareerDashboard({ careerId, managerName, onSignOut }: { careerId: string; managerName: string; onSignOut: () => Promise<void> }) {
  const router = useRouter();
  const { confirmTheme, theme } = useCareerTheme();
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<Decision | null>(null);
  const pendingRef = useRef<Decision | null>(null);
  pendingRef.current = pending;
  const [tab, setTab] = useState('Central');
  const [draft, setDraft] = useState<{ key: string; value: Selection; persisted: boolean } | null>(null);
  const lock = useRef(false);
  // A command that arrives during a refresh waits for it and uses the snapshot it read.
  const refreshing = useRef<Promise<void> | null>(null);
  const snapshotRef = useRef<GameSnapshot | null>(null);
  const alive = useRef(true);
  const autoAfterStart = useRef(false);
  const routeAfterSimulation = useRef(false);
  const [refreshes, setRefreshes] = useState(0);
  const [tutorial, setTutorial] = useState(false);
  const game = snapshot?.game;
  const titleTheme = game ? game.playoffTheme : theme === 'title';
  const club = snapshot?.clubs.find(c => c.id === game?.clubId);
  const clubById = (id: string) => snapshot?.clubs.find(c => c.id === id);
  const name = (id: string) => clubById(id)?.name ?? 'Club no disponible';
  const injured = Object.entries(game?.training ?? {}).filter(([, v]) => v === 'injured').map(([id]) => id);
  const lineupValid = Boolean(club && draft && validSelection(club, draft.value) && !draft.value.lineup.some(id => injured.includes(id)));

  function acceptSnapshot(data: GameSnapshot) {
    confirmTheme(data.game?.playoffTheme ?? false);
    snapshotRef.current = data;
    setSnapshot(data);
    if (!data.game) { setDraft(null); return; }
    const g = data.game, c = data.clubs.find(item => item.id === g.clubId);
    if (!c) { setDraft(null); return; }
    const key = draftKey(careerId, g.datasetCode, g.season, c.id);
    const ownMatch = g.match ?? g.lastMatch;
    const confirmed = ownMatch ? ownMatch.home === c.id ? ownMatch.homeSelection : ownMatch.awaySelection : undefined;
    const current = (previous: typeof draft) => previous?.key === key ? previous : { key, value: g.phase === 'playing' && confirmed ? confirmed : readDraft(key, c, confirmed), persisted: true };
    // A player injured in training leaves the lineup on his own; otherwise play stays blocked.
    const hurt = Object.entries(g.training ?? {}).filter(([, v]) => v === 'injured').map(([id]) => id);
    setDraft(previous => {
      const base = current(previous);
      if (g.phase !== 'ready') return base;
      const healed = withoutInjured(c, base.value, hurt);
      return healed === base.value ? base : { key, value: healed, persisted: saveDraft(key, healed) };
    });
  }

  function editSelection(value: Selection) {
    if (!draft || busy || pending || game?.phase !== 'ready') return;
    setDraft({ key: draft.key, value, persisted: saveDraft(draft.key, value) });
  }

  useEffect(() => {
    alive.current = true;
    let cancelled = false;
    readSettledGame(getSupabase()!).then(data => { if (!cancelled) acceptSnapshot(data); }).catch(error => { if (!cancelled) setMessage(error instanceof Error ? error.message : 'No pudimos cargar la carrera.'); }).finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; alive.current = false; };
    // The dashboard is keyed by career/user. Load once for that mounted identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (game?.phase === 'playing' && !pending && !busy) router.replace('/carrera/partido');
  }, [game?.phase, pending, busy, router]);

  function refresh() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessage('');
    refreshing.current = (async () => {
      try { const data = await readSettledGame(getSupabase()!); if (alive.current) { acceptSnapshot(data); setRefreshes(count => count + 1); } }
      catch (error) { if (alive.current) setMessage(error instanceof Error ? error.message : 'No pudimos actualizar.'); }
      finally { lock.current = false; refreshing.current = null; if (alive.current) setBusy(false); }
    })();
  }

  // Without a manual refresh button, coming back to the tab rereads the saved career.
  const refreshOnReturn = useRef(refresh);
  refreshOnReturn.current = refresh;
  useEffect(() => {
    const onReturn = () => { if (document.visibilityState === 'visible' && !pendingRef.current) refreshOnReturn.current(); };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => { window.removeEventListener('focus', onReturn); document.removeEventListener('visibilitychange', onReturn); };
  }, []);

  async function act(command?: Command, simulate = false) {
    while (refreshing.current) await refreshing.current;
    const current = snapshotRef.current;
    if (!current || lock.current || !alive.current) return;
    lock.current = true; setBusy(true); setMessage('');
    let decision = pending ?? { requestId: crypto.randomUUID(), expectedVersion: current.version, command: command! };
    if (!pending) autoAfterStart.current = simulate;
    try {
      for (;;) {
        setPending(decision);
        const receipt = await sendDecision(getSupabase()!, decision);
        if (!alive.current) return;
        acceptSnapshot({ ...current, ...receipt }); setPending(null);
        if (autoAfterStart.current && receipt.game?.phase === 'playing') {
          autoAfterStart.current = false;
          decision = { requestId: crypto.randomUUID(), expectedVersion: receipt.version, command: { type: 'auto', season: receipt.game.season, round: receipt.game.round } };
          continue;
        }
        autoAfterStart.current = false;
        if (decision.command.type === 'initialize') setTutorial(true);
        setMessage(receipt.game?.phase === 'playing' ? 'El partido está en curso.' : 'Tu progreso quedó guardado.');
        if (decision.command.type === 'start' || (decision.command.type === 'shoot' && receipt.game?.phase === 'playing')) router.push('/carrera/partido');
        if (routeAfterSimulation.current && decision.command.type === 'auto' && receipt.game?.phase !== 'playing') { routeAfterSimulation.current = false; router.push('/carrera/partido'); }
        break;
      }
    } catch (error) {
      if (!alive.current) return;
      if (error instanceof GameRequestError && error.status !== undefined && error.status >= 400 && error.status < 500) {
        setPending(null); autoAfterStart.current = false;
      }
      setMessage(error instanceof GameRequestError ? withReference(error.message, error.reference) : 'No pudimos confirmar la acción. Reintentá para recuperar su resultado.');
    } finally { lock.current = false; if (alive.current) setBusy(false); }
  }

  function play(simulate: boolean) {
    if (!game || !club) return;
    if (game.phase === 'playing') {
      if (simulate) { routeAfterSimulation.current = true; void act({ type: 'auto', season: game.season, round: game.round }); }
      else router.push('/carrera/partido');
      return;
    }
    if (!draft || !validSelection(club, draft.value)) { setMessage('Completá un once válido antes de jugar.'); setTab('Equipo'); return; }
    if (draft.value.lineup.some(id => injured.includes(id))) { setMessage('Tenés un lesionado en el once: cambialo en Equipo.'); setTab('Equipo'); return; }
    if (!saveDraft(draft.key, draft.value)) {
      setMessage('No pudimos preparar la alineación en este navegador. Habilitá el almacenamiento local y reintentá.');
      return;
    }
    const params = new URLSearchParams({
      preparar: '1',
      borrador: draft.key,
      temporada: String(game.season),
      jornada: String(game.round),
      modo: simulate ? 'auto' : 'manual',
    });
    router.push(`/carrera/partido?${params}`);
  }
  const overview = game ? careerOverview(game) : null;
  const next = overview?.next;
  const disabled = busy || pending !== null;
  const statusMessage = tab === 'Calendario'
    ? busy || message === 'Tu progreso quedó guardado.' ? '' : message
    : busy ? 'Conectando con tu carrera…' : message;
  if ((!snapshot && busy) || (game?.phase === 'playing' && !pending)) {
    return <CareerLoading/>;
  }
  const standings = (compact = false) => <>
    <div className={styles.tableWrap}>
      <table>
        <caption className={styles.srOnly}>Clasificación de la temporada</caption>
        <thead><tr><th scope="col">Pos.</th><th scope="col">Club</th><th scope="col">PJ</th><th scope="col">DG</th><th scope="col">Pts</th></tr></thead>
        <tbody>{game?.table.slice(0, compact ? 6 : undefined).map(row => (
          <tr key={row.clubId} className={[row.rank <= 4 ? styles.cupZone : '', row.clubId === game.clubId ? styles.own : ''].filter(Boolean).join(' ')}>
            <td>{row.rank}</td>
            <th scope="row"><span className={styles.standingClub}>
              <ClubCrest club={clubById(row.clubId)} className={styles.standingCrest}/>
              <span>{name(row.clubId)}{row.clubId === game.clubId && <span className={styles.srOnly}> · Tu equipo</span>}</span>
            </span></th>
            <td>{row.played}</td><td>{row.for - row.against}</td><td><strong>{row.points}</strong></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
    {compact ? <div className={styles.tableCardFooter}>
      <p className={styles.cupLegend}><span aria-hidden="true"/>Zona de clasificación a la copa</p>
      <button className={styles.more} onClick={() => setTab('Tabla')}>Ver tabla completa ↗</button>
    </div> : <p className={styles.cupLegend}><span aria-hidden="true"/>Zona de clasificación a la copa</p>}
  </>;
  const upcomingFixtures = () => <ol className={styles.fixtures}>{overview?.fixtures.filter(f => f.round >= (game?.round ?? 1)).slice(0, 3).map(f => { const result = game?.results.find(r => r.id === f.id); return <li key={f.id}><span className={styles.round}>{f.stage === 'final' ? 'F' : f.stage ? 'SF' : `J${f.round}`}</span><ClubMark club={clubById(f.home === game?.clubId ? f.away : f.home)}/><div><strong>{name(f.home === game?.clubId ? f.away : f.home)}</strong><small>{f.neutral ? 'Cancha neutral' : f.home === game?.clubId ? 'Local' : 'Visitante'} · {calendarDateLabel(fixtureDate(game!.season, f.round))}</small></div><span>{result ? `${result.homeGoals} — ${result.awayGoals}` : 'Por jugar'}</span></li>; })}</ol>;

  return <main aria-busy={busy} data-refreshes={refreshes} data-career-theme={titleTheme ? "title" : undefined} className={`${styles.dashboard} ${titleTheme ? styles.titleTheme : ""} ${tab === 'Calendario' ? styles.calendarScreen : ''} ${tab === 'Tabla' ? styles.standingsScreen : ''} ${tab === 'Entrenamiento' ? styles.trainingScreen : ''} ${tab === 'Oficina del DT' ? styles.officeScreen : ''} ${tab === 'Central' && game && game.phase !== 'playing' ? styles.singleScreen : ''}`}>
    {game?.playoffs?.celebrationPending && <ChampionCelebration club={club} season={game.season} disabled={disabled} message={message} onContinue={()=>void act({type:"celebrate",season:game.season})}/>}
    <div className={styles.content}><header className={styles.header}><div className={styles.manager}><ClubMark club={club}/><div><p className={styles.kicker}>CAMINO A LA GLORIA</p><strong>{managerName}</strong><p>{club?.name ?? 'Tu próxima oportunidad'}</p></div></div><div className={styles.summary}>{game && <><span>Temporada <b>{game.season}</b></span><span>Reputación <b>{game.reputation}</b></span><span>Posición <b>{overview?.standing?.rank ?? '—'}°</b></span></>}<button className="text-button" disabled={busy} onClick={() => { void onSignOut().catch(() => setMessage("No pudimos cerrar la sesión. Volvé a intentar.")); }}>Cerrar sesión</button></div></header>
    <nav className={styles.nav} aria-label="Modo Carrera">{['Central', 'Equipo', 'Tabla', 'Calendario', 'Ajustes'].map(item => <button key={item} onClick={() => setTab(item)} aria-current={tab === item ? 'page' : undefined}>{item}</button>)}<span className={styles.saveState} aria-hidden="true">{pending ? 'Acción sin confirmar' : busy ? 'Guardando…' : '✓ Tu progreso quedó guardado'}</span></nav>
    <div role="status" aria-live="polite" className={styles.feedback}>{statusMessage}{pending && !busy && <button className="button secondary" onClick={() => void act()}>Reintentar acción</button>}</div>
    {!snapshot && !busy && <article className={styles.card}><h1>La carrera te espera.</h1><p>No pudimos recuperar el estado del juego.</p><button className="button" onClick={refresh}>Volver a intentar</button></article>}
    {snapshot && !game && <article className={styles.card}><p className={styles.kicker}>EL PRIMER PASO</p><h1>Elegí tu club.</h1><p>Tu carrera comienza con uno de estos equipos.</p><div className={styles.clubChoices}>{snapshot.clubs.filter(c => c.tier === 'low').map(c => <button key={c.id} className="button secondary" disabled={disabled} onClick={() => void act({ type: 'initialize', clubId: c.id })}><ClubMark club={c}/>{c.name}</button>)}</div></article>}
    {game && tab === 'Central' && <>
      <div className={styles.board}>
        <section className={`${styles.card} ${styles.nextMatch}`}><p className={styles.kicker}>{game.phase === 'finished' ? 'TEMPORADA COMPLETA' : game.playoffs ? `${game.round === 15 ? 'SEMIFINALES' : 'FINAL'} · PLAYOFFS DEL TORNEO` : `JORNADA ${game.round} · LIGA DE CARRERA`}</p><h1>{game.phase === 'finished' ? 'El próximo capítulo.' : game.phase === 'playing' ? 'El partido sigue.' : 'Próximo partido'}</h1>{next ? <><div className={styles.versus}><div><ClubMark club={clubById(next.home)}/><strong>{name(next.home)}</strong></div><span>VS</span><div><ClubMark club={clubById(next.away)}/><strong>{name(next.away)}</strong></div></div><p>{next.neutral ? 'Cancha neutral · Partido único' : next.home === game.clubId ? 'Jugás de local' : 'Jugás de visitante'} · Temporada {game.season}</p><small>Fecha de carrera · {calendarDateLabel(fixtureDate(game.season, next.round))}</small></> : <p>{game.playoffs?.champion ? `${name(game.playoffs.champion)} es el campeón del torneo. Elegí dónde continuar tu carrera.` : 'Terminaste la temporada. Elegí dónde continuar tu carrera.'}</p>}</section>
        <section className={styles.actions} aria-label="Acciones del partido"><button className={styles.play} disabled={disabled || game.phase === 'finished' || (game.phase === 'ready' && !lineupValid)} onClick={() => play(false)}><span aria-hidden="true">▶</span><strong>{game.phase === 'playing' ? 'Continuar partido' : 'Jugar partido'}</strong><small>Resolvé las ocasiones</small></button><button className={styles.simulate} disabled={disabled || game.phase === 'finished' || (game.phase === 'ready' && !lineupValid)} onClick={() => play(true)}><span aria-hidden="true">▶▶</span><strong>Simular partido</strong><small>Resolución automática</small></button>{game.phase === 'ready' && !lineupValid && !disabled && <p className={styles.blockedHint} role="note">{draft?.value.lineup.some(id => injured.includes(id)) ? 'Tenés un lesionado en el once.' : 'Tu once está incompleto.'} <button type="button" className={styles.more} onClick={() => setTab('Equipo')}>Arreglarlo en Equipo ↗</button></p>}</section>
        <section className={`${styles.card} ${styles.tableCard}`}><div className={styles.cardHeading}><h2>Tabla de posiciones</h2></div>{standings(true)}</section>
        <section className={`${styles.card} ${styles.calendarCard}`}><div className={styles.cardHeading}><h2>{game.playoffs ? 'La fase decisiva' : 'Próximos encuentros'}</h2><span>{game.playoffs ? 'PLAYOFFS' : 'CALENDARIO'}</span></div>{game.playoffs ? <PlayoffBracket playoffs={game.playoffs} clubs={snapshot!.clubs} clubId={game.clubId}/> : upcomingFixtures()}{!game.playoffs && <>{game.phase === 'finished' && <p>Calendario de esta temporada completado.</p>}<button className={styles.more} onClick={() => setTab('Calendario')}>Ver temporada completa ↗</button></>}</section>
        <section className={`${styles.card} ${styles.progressCard}`}><p className={styles.kicker}>EL PULSO DEL CLUB</p><h2>{Math.round((game.confidence[game.clubId] ?? 0) * 100)}% <small>confianza</small></h2><meter className={styles.confidenceMeter} min={0} max={100} value={Math.round((game.confidence[game.clubId] ?? 0) * 100)} aria-label="Confianza del club"/><p>Objetivo: primeros {club?.target}</p>{game.lastMatch ? <p>Último resultado: {name(game.lastMatch.home)} {game.lastMatch.homeGoals} — {game.lastMatch.awayGoals} {name(game.lastMatch.away)}{game.lastMatch.shootout && ` (penales ${game.lastMatch.shootout.home} — ${game.lastMatch.shootout.away})`}</p> : <p>Una temporada por construir.</p>}</section>
      <div className={styles.quickActions}>
        <button type="button" className={`${styles.card} ${styles.quickAction}`} disabled={game.phase !== 'ready'} onClick={() => setTab('Entrenamiento')}>
          <span className={styles.quickIcon}><CareerActionIcon kind="training"/></span>
          <span className={styles.quickText}><strong>Entrenamiento</strong><span>{Object.keys(game.training ?? {}).length}/{TRAINED_PER_ROUND} jugadores</span></span>
        </button>
        <button type="button" className={`${styles.card} ${styles.quickAction}`} disabled={game.phase !== 'ready'} onClick={() => setTab('Oficina del DT')}>
          <span className={`${styles.quickIcon} ${styles.officeIcon}`}><CareerActionIcon kind="office"/></span>
          <span className={styles.quickText}><strong>Oficina del DT</strong><span>{game.phase === 'ready' && !game.preparation ? '1 actividad disponible' : '0 actividades disponibles'}</span><span className={styles.quickStats}><span>Lectura <b>{game.manager.lectura}</b></span><span>Temple <b>{game.manager.temple}</b></span><span>Liderazgo <b>{game.manager.liderazgo}</b></span></span></span>
        </button>
        <button type="button" className={`${styles.card} ${styles.quickAction} ${styles.settingsAction}`} onClick={() => setTab('Ajustes')}>
          <span className={styles.quickIcon}><CareerActionIcon kind="settings"/></span>
          <span className={styles.quickText}><strong>Ajustes</strong><span>Configuración general</span></span>
        </button>
      </div>
      </div>
      {game.phase === 'finished' && <section className={`${styles.card} ${styles.encounter}`}><h2>Tu próxima temporada</h2><div className={styles.clubChoices}><button className="button" disabled={disabled} onClick={() => void act({ type: 'nextSeason', season: game.season, offerClubId: null })}>Seguir en {club?.name}</button>{game.offers.map(id => <button className="button secondary" key={id} disabled={disabled} onClick={() => void act({ type: 'nextSeason', season: game.season, offerClubId: id })}>Aceptar oferta de {name(id)}</button>)}</div></section>}
    </>}
    {game?.phase === 'ready' && (tab === 'Entrenamiento' || tab === 'Oficina del DT') && <div className={tab === 'Entrenamiento' ? styles.trainingView : styles.officeView}>
      <button type="button" className={styles.backToCentral} onClick={() => setTab('Central')}>← Volver a Central</button>
      <Previa key={`${game.season}-${game.round}-${tab}`} section={tab === 'Entrenamiento' ? 'training' : 'office'} game={game} clubs={snapshot!.clubs} disabled={disabled} send={command => act(command)} saveError={pending?.command.type === 'train' ? message : undefined} retrySave={pending?.command.type === 'train' && !busy ? () => void act() : undefined} saving={busy} onReturnToCentral={() => setTab('Central')}/>
    </div>}
    {game && tab === 'Tabla' && <section className={`${styles.card} ${styles.standingsPanel}`}><h1>La clasificación.</h1>{standings()}<p className="fine">Desempate: puntos, diferencia de gol, goles a favor, victorias y sorteo persistido del motor.</p></section>}
    {game && snapshot && tab === 'Calendario' && <CareerCalendar key={`${game.season}:${game.clubId}`} game={game} clubs={snapshot.clubs}/>}
    {game && club && draft && tab === 'Equipo' && <TeamEditor club={club} injured={injured} selection={draft.value} disabled={disabled || game.phase !== 'ready'} persisted={draft.persisted} onChange={editSelection}/>}
    {tab === 'Ajustes' && <section className={styles.card}><p className={styles.kicker}>AJUSTES</p><h1>Así se ven tus jugadores.</h1><p>Elegí cómo se dibujan los jugadores en los minijuegos. Se guarda en este navegador y podés cambiarlo cuando quieras.</p><StylePicker club={club}/><p>¿Querés repasar cómo se juega?</p><button type="button" className="button secondary" onClick={() => setTutorial(true)}>Ver tutorial</button></section>}
    {tutorial && <CareerTutorial onClose={() => setTutorial(false)}/>}
    </div>
  </main>;
}
