'use client';

import { useId } from 'react';
import type { View } from '../../../supabase/functions/_shared/game/handler';
import type { PREP_GAMES } from '../../../supabase/functions/_shared/game/minigames';
import { GAMES, STAT_LABEL } from './juegos/registry';
import styles from './office-screen.module.css';
import OfficeResult from './office-result';

type Activity = typeof PREP_GAMES[number];
const photos: Record<Activity, string> = {
  trivia: '/images/office/trivia.webp',
  memotest: '/images/office/memotest.webp',
  adivina: '/images/office/adivina.webp',
  conferencia: '/images/office/conferencia.webp',
  plantel: '/images/office/plantel.webp',
  pronostico: '/images/office/pronostico.webp',
  sopa: '/images/office/sopa.webp',
  ojeo: '/images/office/ojeo.webp',
  fichaje: '/images/office/fichaje.webp',
};
const attributes = [
  { key: 'lectura', label: 'Lectura' },
  { key: 'temple', label: 'Temple' },
  { key: 'liderazgo', label: 'Liderazgo' },
] as const;

/** Presentation only: Previa retains the offered activities and result handling. */
export default function OfficeScreen({ game, activities, disabled, activity, saving, onSelect, onReturnToCentral }: {
  game: View; activities: readonly Activity[]; disabled: boolean; activity: string | null;
  saving: boolean; onSelect: (activity: Activity) => void; onReturnToCentral: () => void;
}) {
  const id = useId();
  const next = game.calendar.find(f => f.round === game.round && (f.home === game.clubId || f.away === game.clubId));
  const context = game.round === 1 ? 'PRETEMPORADA' : next?.stage ? `PREVIA · ${next.stage === 'final' ? 'FINAL' : 'SEMIFINAL'}` : `PREVIA · JORNADA ${game.round}`;

  return <section className={styles.screen} aria-label="Oficina del DT">
    <header className={styles.header}>
      <div className={styles.heading}>
        <p className={styles.eyebrow}>{context}</p>
        <h1>Oficina del DT</h1>
        <p>Elegí una actividad para preparar el próximo partido.</p>
      </div>
      <dl className={styles.attributes} aria-label="Atributos del entrenador">
        {attributes.map(({ key, label }) => <div key={key} data-manager-stat={key}>
          <dt>{label}</dt><dd>{game.manager[key]}</dd>
        </div>)}
      </dl>
    </header>

      <div className={styles.activities}>
        {activities.map(key => {
          const info = GAMES.prep[key];
          return <article key={key} className={styles.activity} data-office-activity={key} aria-labelledby={`${id}-${key}-title`}>
            <span className={styles.photo} aria-hidden="true">
              {/* eslint-disable-next-line @next/next/no-img-element -- Local optimized decorative card images with fixed dimensions. */}
              <img src={photos[key]} alt="" width={900} height={600} loading="lazy" decoding="async"/>
            </span>
            <div className={styles.content}>
              <p className={styles.skill}>{STAT_LABEL[info.stat].replace(' (DT)', '')}</p>
              <h2 className={styles.title} id={`${id}-${key}-title`}>{info.name}</h2>
              <p className={styles.description} id={`${id}-${key}`}>{info.desc}</p>
              <button type="button" className={styles.choose} aria-label={`Iniciar actividad: ${info.name}`} aria-describedby={`${id}-${key}`}
                disabled={disabled || Boolean(activity) || Boolean(game.preparation)} onClick={() => onSelect(key)}>Iniciar actividad</button>
            </div>
          </article>;
        })}
      </div>
      {activity && !game.preparation && <p className={styles.status} role="status">{saving ? 'Guardando la actividad…' : `Jugando: ${GAMES.prep[activity].name}`}</p>}
    <p className={styles.note}>Las opciones cambian en cada fecha. Podés completar una sola actividad.</p>
    {game.preparation && <OfficeResult preparation={game.preparation} onContinue={onReturnToCentral}/>}
  </section>;
}
