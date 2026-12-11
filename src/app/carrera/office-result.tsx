'use client';

import { useEffect, useId, useRef } from 'react';
import type { View } from '../../../supabase/functions/_shared/game/handler';
import { GAMES } from './juegos/registry';
import styles from './office-result.module.css';

/** Read-only receipt: rendered only after the existing prepare command is saved. */
export default function OfficeResult({ preparation, onContinue }: {
  preparation: NonNullable<View['preparation']>; onContinue: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const { activity, quality } = preparation;
  const message = quality > 50 ? 'El equipo llega mejor preparado al próximo partido.'
    : quality < 50 ? 'El equipo llega con una pequeña desventaja al próximo partido.'
    : 'Esta actividad no cambia la preparación del próximo partido.';

  useEffect(() => {
    const node = dialog.current;
    const overflow = document.body.style.overflow;
    node?.showModal();
    document.body.style.overflow = 'hidden';
    return () => { node?.close(); document.body.style.overflow = overflow; };
  }, []);

  return <dialog ref={dialog} className={styles.modal} aria-labelledby={`${id}-title`} aria-describedby={`${id}-effect`}
    onCancel={event => { event.preventDefault(); onContinue(); }}>
    <header className={styles.header}>
      <svg className={styles.check} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <circle cx="24" cy="24" r="21" stroke="currentColor" strokeWidth="1.8"/>
        <path d="m14 24 7 7 14-15" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
      </svg>
      <div><h2 id={`${id}-title`}>Actividad completada</h2><p>{GAMES.prep[activity]?.name ?? activity}</p></div>
    </header>
    <div className={styles.body}>
      <div className={styles.score}>
        <p aria-label={`Puntaje: ${quality} de 100`}><strong data-office-score="">{quality}</strong><span>/100</span></p>
        <small>Resultado de la actividad</small>
      </div>
      <p className={styles.effect} id={`${id}-effect`}>{message}</p>
    </div>
    <footer className={styles.footer}>
      <button type="button" className={styles.action} autoFocus onClick={onContinue}>Volver a Central</button>
    </footer>
  </dialog>;
}
