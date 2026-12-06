"use client";
import { useCallback, useEffect, useState } from 'react';
import type { View } from '../../../supabase/functions/_shared/game/handler';
import type { Club, Command, Direction } from '../../../supabase/functions/_shared/game/model';
import type { MiniCtx, MiniResult } from './juegos/core';
import { Outcome } from './juegos/outcome';
import { buildCtx } from './juegos/people';
import { GAMES } from './juegos/registry';
import Stage from './juegos/stage';
import Overlay from './juegos/overlay';
import styles from './career-dashboard.module.css';
import j from './juegos/juegos.module.css';

type Match = NonNullable<View['match']>;
type Pending = NonNullable<Match['pendingEvent']>;
interface Resolved { id: string; kind: Pending['kind']; ctx: MiniCtx; result: MiniResult; name: string }

const KIND_LABEL = { attack: 'OCASIÓN DE GOL', defense: 'ATAQUE RIVAL', dt: 'MOMENTO DEL DT' } as const;

export function eventContext(game: View, clubs: Club[], match: Match, event: Pending): MiniCtx {
  const ourHome = match.home === game.clubId, rivalId = ourHome ? match.away : match.home;
  const lineup = (ourHome ? match.homeSelection : match.awaySelection).lineup, rivalLineup = (ourHome ? match.awaySelection : match.homeSelection).lineup;
  const our = clubs.find(c => c.id === game.clubId)!;
  const defenders = our.players.filter(p => lineup.includes(p.id) && p.position === 'DEF').sort((a, b) => b.defense - a.defense);
  const keeper = our.players.find(p => lineup.includes(p.id) && p.position === 'GK');
  const info = event.kind === 'defense' ? GAMES.defense[event.minigame ?? ''] : undefined;
  const protagonistId = event.kind === 'attack' ? event.playerId : info?.stat === 'saves' ? keeper?.id : defenders[0]?.id;
  return buildCtx({
    clubs, ourId: game.clubId, rivalId, homeId: match.home, lineup, rivalLineup, protagonistId,
    rivalShooterId: event.kind === 'defense' ? event.playerId : undefined, manager: game.manager, minute: event.minute,
    hint: event.hint ?? null, score: { us: ourHome ? match.homeGoals : match.awayGoals, them: ourHome ? match.awayGoals : match.homeGoals }
  });
}

/**
 * Juega las ocasiones del partido una por una y muestra el desenlace confirmado por el motor.
 * Con `hold` la próxima ocasión espera (el reloj del partido todavía no llegó a su minuto);
 * `onActiveChange` avisa cuándo hay un minijuego o un desenlace en pantalla para pausar el reloj.
 */
export default function MatchFlow({ game, clubs, disabled, send, hold = false, onActiveChange, inline = false, className }: { game: View; clubs: Club[]; disabled: boolean; send: (command: Command) => Promise<void>; hold?: boolean; onActiveChange?: (active: boolean) => void; inline?: boolean; className?: string }) {
  const [result, setResolved] = useState<Resolved | null>(null);
  const [animDone, setAnimDone] = useState(false);
  const match = game.match;
  // Un motor viejo (sin reiniciar functions:serve) no manda el tipo: se toma como remate.
  const raw = match?.pendingEvent ?? null;
  const event = raw ? { ...raw, kind: raw.kind ?? 'attack' as const } : null;
  const resolved = result && (event?.id === result.id || [...(game.match?.events ?? []), ...(game.lastMatch?.events ?? [])].some(item => item.id === result.id)) ? result : null;
  const name = (id: string) => clubs.find(c => c.id === id)?.name ?? 'Club';
  const shown = match ?? game.lastMatch;
  const onResult = useCallback((r: MiniResult, ev: Pending, ctx: MiniCtx) => {
    const base = { season: game.season, round: game.round, eventId: ev.id };
    const command: Command = ev.kind === 'dt' ? { type: 'decide', ...base, quality: r.score }
      : { type: ev.kind === 'defense' ? 'defend' : 'shoot', ...base, direction: (r.direction ?? 'center') as Direction, precision: Math.round(r.precision ?? r.score) };
    setResolved({ id: ev.id, kind: ev.kind, ctx, result: r, name: GAMES[ev.kind === 'dt' ? 'dt' : ev.kind][ev.minigame ?? '']?.name ?? 'Jugada' });
    setAnimDone(false);
    void send(command);
  }, [game.season, game.round, send]);
  const finished = useCallback(() => setAnimDone(true), []);
  const active = Boolean(resolved) || Boolean(event && !hold);
  useEffect(() => { onActiveChange?.(active); }, [active, onActiveChange]);
  // Si el flujo se desmonta con algo en pantalla, el reloj no debe quedar pausado.
  useEffect(() => () => onActiveChange?.(false), [onActiveChange]);

  if (!shown || (!event && !resolved) || (!resolved && hold)) return null;
  const confirmed = resolved ? [...(game.match?.events ?? []), ...(game.lastMatch?.events ?? [])].find(e => e.id === resolved.id) : undefined;
  const scoreLine = `${name(shown.home)} ${shown.homeGoals} — ${shown.awayGoals} ${name(shown.away)}`;
  const label = shown.shootout ? `TANDA DE PENALES · ${name(shown.home)} ${shown.shootout.home} — ${shown.shootout.away} ${name(shown.away)}` : resolved ? `${KIND_LABEL[resolved.kind]} · ${resolved.name}` : event ? `${KIND_LABEL[event.kind]} · ${event.minute}′` : 'PARTIDO';
  // Dentro de la pantalla del partido la cronología ya está a la vista: no se repite.
  const timeline = !inline && match && <ol className={styles.timeline} aria-label="Jugadas del partido">{match.events.filter(e => e.goal || e.kind).map(e => <li key={e.id} className={e.goal ? (e.clubId === game.clubId ? styles.tlGoal : styles.tlAgainst) : undefined}>{e.minute}′ {e.kind === 'dt' ? '🧠' : e.goal ? '⚽' : e.kind === 'defense' ? '🧤' : '·'}</li>)}</ol>;
  if (resolved) return <Overlay inline={inline} className={className} title={scoreLine} subtitle={label} footer={(confirmed && (resolved.kind === 'dt' || animDone)) ? <>
      <p>{resolved.result.title}{resolved.result.detail ? ` · ${resolved.result.detail}` : ''}</p>
      <button className="button" disabled={disabled} onClick={() => setResolved(null)} autoFocus>Seguir el partido ▸</button>
    </> : undefined}>
    {resolved.kind === 'dt' && confirmed
      ? <div className={j.intro}><div><h3>{resolved.name}: {resolved.result.score}/100</h3><p>{resolved.result.title}.</p><p>Esto ajusta la probabilidad de las ocasiones que quedan.</p></div></div>
      : confirmed && typeof confirmed.goal === 'boolean'
        ? <Outcome ctx={resolved.ctx} kind={resolved.kind === 'defense' ? 'defense' : 'attack'} goal={confirmed.goal} direction={(resolved.result.direction ?? 'center') as Direction} precision={resolved.result.precision ?? resolved.result.score} onFinished={finished} />
        : <p className="fine" role="status">Confirmando la jugada con el motor…</p>}
    {timeline}
  </Overlay>;
  return <Overlay inline={inline} className={className} title={scoreLine} subtitle={label} footer={<>
      {timeline}
      <button className="text-button" disabled={disabled} onClick={() => void send({ type: 'auto', season: game.season, round: game.round })}>Resolver el resto automáticamente</button>
    </>}>
    <Stage key={event!.id} group={event!.kind === 'dt' ? 'dt' : event!.kind} id={event!.minigame ?? (event!.kind === 'attack' ? 'timing' : event!.kind === 'defense' ? 'atajar-penal' : 'charla')}
      ctx={eventContext(game, clubs, match!, event!)} player={playerFor(game, clubs, match!, event!)}
      kicker={`${shown.shootout ? 'Penal ' + ((shown.shootout.attempts.length / 2 | 0) + 1) : event!.minute + '′'} · ${event!.kind === 'attack' ? 'Remata ' + (clubs.flatMap(c => c.players).find(p => p.id === event!.playerId)?.name ?? '') : event!.kind === 'defense' ? 'Ataca ' + name(event!.clubId) : 'Entretiempo'}`}
      onResult={r => onResult(r, event!, eventContext(game, clubs, match!, event!))} />
  </Overlay>;
}

function playerFor(game: View, clubs: Club[], match: Match, event: Pending) {
  const our = clubs.find(c => c.id === game.clubId)!;
  const lineup = (match.home === game.clubId ? match.homeSelection : match.awaySelection).lineup;
  if (event.kind === 'attack') return our.players.find(p => p.id === event.playerId);
  if (event.kind === 'defense') {
    const stat = GAMES.defense[event.minigame ?? '']?.stat;
    return stat === 'saves' ? our.players.find(p => lineup.includes(p.id) && p.position === 'GK') : our.players.filter(p => lineup.includes(p.id) && p.position === 'DEF').sort((a, b) => b.defense - a.defense)[0];
  }
  return undefined;
}
