'use client';

import { useEffect, useId, useRef } from 'react';
import styles from './career-entry.module.css';

export default function DeleteCareerDialog({ managerName, busy, error, onCancel, onConfirm }: {
  managerName: string; busy: boolean; error: string; onCancel: () => void; onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);
  return <dialog ref={dialog} className={styles.modal} aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
    onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }}>
    <h2 id={`${id}-title`}>¿Eliminar tu carrera?</h2>
    <p id={`${id}-description`}>Se eliminarán la carrera de <strong>{managerName}</strong>, su progreso, resultados y crónicas. No se puede deshacer. Tu cuenta seguirá disponible para crear otra carrera.</p>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <div className={styles.dialogActions}>
      <button type="button" className="button secondary" disabled={busy} onClick={onCancel} autoFocus>Cancelar</button>
      <button type="button" className={`button ${styles.danger}`} disabled={busy} onClick={onConfirm}>{busy ? 'Eliminando…' : 'Eliminar carrera'}</button>
    </div>
  </dialog>;
}
