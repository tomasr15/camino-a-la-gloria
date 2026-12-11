"use client";

import { useId, useState } from 'react';
import type { Club, Formation, Player, Position, Selection, Tactic } from '../../../supabase/functions/_shared/game/model';
import { bestLineup } from '../../../supabase/functions/_shared/game/data';
import { fitFormation, formationCounts, positionLabels, validSelection } from '@/lib/lineup-draft';
import styles from './team-editor.module.css';
import PlayerPhoto from './player-photo';
import ClubCrest from './club-crest';

const positions: Position[] = ['GK', 'DEF', 'MID', 'FWD'];
const pitchPositions: Position[] = ['FWD', 'MID', 'DEF', 'GK'];
const shortPosition = { GK: 'ARQ', DEF: 'DEF', MID: 'MED', FWD: 'DEL' };
const singularPosition = { GK: 'Arquero', DEF: 'Defensor', MID: 'Mediocampista', FWD: 'Delantero' };
const cardAttributes = [
  { key: 'attack', short: 'ATA', label: 'Ataque' },
  { key: 'defense', short: 'DEF', label: 'Defensa' },
  { key: 'saves', short: 'ARQ', label: 'Atajadas' },
] as const;

function PlayerCard({ player, club, active, starter, injured = false, detailsId, onSelect }: {
  player: Player; club: Club; active: boolean; starter: boolean; injured?: boolean; detailsId: string; onSelect: () => void;
}) {
  return <button type="button" className={styles.playerCard} aria-pressed={active} aria-controls={detailsId}
    aria-label={`${player.name}, ${singularPosition[player.position]}, ${starter ? 'titular' : 'suplente'}${injured ? ', lesionado esta fecha' : ''}. ${cardAttributes.map(attribute => `${attribute.label} ${player[attribute.key]}`).join(', ')}`}
    title={player.name} onClick={onSelect} data-player-id={player.id}>
    <span className={styles.cardFace}>
      <PlayerPhoto player={player} className={styles.cardPhoto} fallback="silhouette"/>
      <span className={styles.cardPosition}>{shortPosition[player.position]}</span>
      <ClubCrest club={club} className={styles.cardCrest}/>
      <span className={styles.playerName}>{injured ? '🩹 ' : ''}{player.name}</span>
      <span className={styles.cardAttributes} aria-hidden="true">{cardAttributes.map(attribute => <span key={attribute.key} data-card-stat={attribute.key}>
        <strong>{player[attribute.key]}</strong><small>{attribute.short}</small>
      </span>)}</span>
    </span>
  </button>;
}

function PitchLines() {
  return <svg className={styles.pitchLines} viewBox="0 0 1000 720" preserveAspectRatio="none" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="team-grass" x2="0" y2="1"><stop stopColor="#234029" stopOpacity=".85"/><stop offset="1" stopColor="#233d20" stopOpacity=".98"/></linearGradient>
      <pattern id="team-stripes" width="1000" height="144" patternUnits="userSpaceOnUse"><rect width="1000" height="72" fill="#c2d6a7" opacity=".045"/></pattern>
    </defs>
    <path d="M210 38H790L980 692H20Z" fill="url(#team-grass)" stroke="none"/>
    <path d="M210 38H790L980 692H20Z" fill="url(#team-stripes)" stroke="none"/>
    <g stroke="currentColor" strokeWidth="1.8">
      <path d="M225 52H775L958 676H42Z"/>
      <path d="M149 312H851"/>
      <ellipse cx="500" cy="312" rx="109" ry="59"/>
      <path d="m366 52-22 99h312l-22-99M440 52l-7 38h134l-7-38"/>
      <path d="m282 676 38-169h360l38 169M403 676l13-67h168l13 67"/>
      <path d="M437 151q63 49 126 0M422 507q78-70 156 0"/>
      <path d="M225 52h11q-2 10-14 10M775 52h-11q2 10 14 10M42 676l4-12q17 0 20 12M958 676l-4-12q-17 0-20 12"/>
    </g>
    <g fill="currentColor"><circle cx="500" cy="312" r="3"/><circle cx="500" cy="120" r="2"/><circle cx="500" cy="558" r="3"/></g>
  </svg>;
}

/** Once recomendado sin los lesionados de la fecha. */
function recommended(club: Club, formation: Formation, injured: string[]) {
  return bestLineup({ ...club, players: club.players.filter(player => !injured.includes(player.id)) }, formation);
}

export default function TeamEditor({ club, selection, disabled, persisted, onChange, injured = [] }: {
  club: Club; selection: Selection; disabled: boolean; persisted: boolean; onChange: (value: Selection) => void; injured?: string[];
}) {
  const titleId = useId();
  const detailsId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replacementId, setReplacementId] = useState('');
  const counts = formationCounts(selection.formation);
  const starters = club.players.filter(player => selection.lineup.includes(player.id));
  const substitutes = club.players.filter(player => !selection.lineup.includes(player.id));
  const selected = club.players.find(player => player.id === selectedId)
    ?? starters.find(player => player.position === 'FWD') ?? starters[0] ?? club.players[0];
  const isStarter = Boolean(selected && selection.lineup.includes(selected.id));
  const samePosition = selected ? starters.filter(player => player.position === selected.position) : [];
  const hasVacancy = selected && samePosition.length < counts[selected.position];
  const replacement = samePosition.find(player => player.id === replacementId) ?? samePosition[0];
  const extras = positions.flatMap(position => starters.filter(player => player.position === position).slice(counts[position]));
  const injuredStarter = selection.lineup.some(id => injured.includes(id));
  const valid = validSelection(club, selection) && !injuredStarter;
  const selectedInjured = Boolean(selected && injured.includes(selected.id));
  const rowClass = { FWD: styles.forwards, MID: styles.midfielders, DEF: styles.defenders, GK: styles.goalkeeper };

  function selectPlayer(player: Player) {
    setSelectedId(player.id);
    setReplacementId('');
  }

  function changeStarter() {
    if (disabled || !selected || (selectedInjured && !isStarter)) return;
    if (isStarter) {
      onChange({ ...selection, lineup: selection.lineup.filter(id => id !== selected.id) });
    } else if (hasVacancy) {
      onChange({ ...selection, lineup: [...selection.lineup, selected.id] });
    } else if (replacement) {
      onChange({ ...selection, lineup: selection.lineup.map(id => id === replacement.id ? selected.id : id) });
    }
  }

  return <section className={styles.editor} aria-labelledby={titleId}>
    <aside className={`${styles.panel} ${styles.controls}`}>
      <div className={styles.controlsHeading}><p className={styles.eyebrow}>TU ONCE. TU IDEA.</p><h1 id={titleId}>Equipo</h1></div>
      <label>Formación<select aria-label="Formación" value={selection.formation} disabled={disabled} onChange={event => onChange(fitFormation(club, selection, event.target.value as Formation))}>
        <option>4-4-2</option><option>4-3-3</option>
      </select></label>
      <label>Táctica<select aria-label="Táctica" value={selection.tactic} disabled={disabled} onChange={event => onChange({ ...selection, tactic: event.target.value as Tactic })}>
        <option value="defensive">Defensiva</option><option value="balanced">Equilibrada</option><option value="offensive">Ofensiva</option>
      </select></label>
      <button type="button" className={styles.recommend} disabled={disabled} onClick={() => onChange({ ...selection, lineup: recommended(club, selection.formation, injured) })}>Once recomendado</button>
      <p className={styles.instructions}>Elegí un jugador para ver sus atributos o cambiar tu once titular.</p>
      <p className={styles.positionLegend}>ARQ · DEF · MED · DEL</p>
    </aside>

    <div className={styles.pitch} role="group" aria-label={`Once titular en formación ${selection.formation}`}>
      <PitchLines/>
      {pitchPositions.map(position => {
        const players = starters.filter(player => player.position === position);
        return <div className={`${styles.pitchRow} ${rowClass[position]}`} key={position}>
          {Array.from({ length: counts[position] }, (_, index) => <div className={styles.slot} key={index}>
            {players[index] ? <PlayerCard player={players[index]} club={club} active={selected?.id === players[index].id} starter injured={injured.includes(players[index].id)} detailsId={detailsId} onSelect={() => selectPlayer(players[index])}/>
              : <span className={styles.emptySlot} aria-label={`Puesto vacante: ${singularPosition[position]}`}><span>{shortPosition[position]}</span><span className={styles.vacancyMark}>+</span><small>Vacante</small></span>}
          </div>)}
        </div>;
      })}
    </div>

    <aside className={`${styles.panel} ${styles.details}`}>
      <div className={styles.lineupSummary}>
        <h2>Tu once</h2>
        <p className={styles.lineupStatus} role="status" aria-live="polite"><strong>{selection.lineup.length} / 11 titulares</strong><span className={valid ? styles.valid : styles.incomplete}>{valid ? 'Once válido' : injuredStarter ? 'Sacá al lesionado del once' : 'Completá los puestos indicados antes de jugar'}</span></p>
        <dl className={styles.positionCounts}>{positions.map(position => <div key={position}><dt>{positionLabels[position]}</dt><dd>{starters.filter(player => player.position === position).length} / {counts[position]}</dd></div>)}</dl>
        {extras.length > 0 && <div className={styles.extras}><p>Revisá estos titulares que exceden el cupo:</p>{extras.map(player => <button type="button" key={player.id} onClick={() => selectPlayer(player)}>{player.name}</button>)}</div>}
      </div>
      {selected && <section className={styles.playerDetails} id={detailsId} aria-label="Detalle del jugador">
        <div className={styles.detailsIdentity} aria-live="polite"><PlayerPhoto player={selected} className={styles.detailsPhoto} fallback="silhouette"/><div><p className={styles.eyebrow}>JUGADOR SELECCIONADO</p><h3>{selected.name}</h3><p className={styles.playerRole}>{singularPosition[selected.position]} · {isStarter ? 'Titular' : 'Suplente'}{selectedInjured ? ' · Lesionado esta fecha' : ''}</p></div></div>
        <dl className={styles.attributes}>
          {cardAttributes.map(attribute => <div key={attribute.key}>
            <dt>{attribute.label}</dt><dd><meter min={0} max={100} value={selected[attribute.key]} aria-label={`${attribute.label} de ${selected.name}`}/><span>{selected[attribute.key]}</span></dd>
          </div>)}
        </dl>
        {!isStarter && !hasVacancy && replacement && <label className={styles.replacement}>Reemplazar a<select aria-label="Reemplazar a" value={replacement.id} disabled={disabled} onChange={event => setReplacementId(event.target.value)}>{samePosition.map(player => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label>}
        <button type="button" className={styles.selectionAction} disabled={disabled || (selectedInjured && !isStarter)} onClick={changeStarter}>{isStarter ? 'Quitar del once' : hasVacancy ? 'Agregar al once' : 'Cambiar titular'}</button>
      </section>}
    </aside>

    <section className={`${styles.panel} ${styles.bench}`} aria-label="Suplentes">
      <h2>Suplentes</h2>
      <div className={styles.benchRail} tabIndex={0} role="group" aria-label="Jugadores suplentes; desplazá para ver el plantel">
        {substitutes.map(player => <PlayerCard key={player.id} player={player} club={club} active={selected?.id === player.id} starter={false} injured={injured.includes(player.id)} detailsId={detailsId} onSelect={() => selectPlayer(player)}/>)}
        {substitutes.length === 0 && <p className={styles.benchEmpty}>Todos los jugadores están en el once.</p>}
      </div>
    </section>
    <p className={styles.draftNote}>{disabled ? 'La selección está bloqueada mientras el partido o una acción estén en curso.' : persisted ? 'Borrador guardado en este navegador. Se confirma con el partido al jugar o simular.' : 'Borrador disponible en esta sesión. El navegador no permitió guardarlo localmente.'}</p>
  </section>;
}
