'use client';
import { useEffect, useRef } from 'react';
import type { Club } from '../../../supabase/functions/_shared/game/model';
import ClubCrest from './club-crest';
import styles from './playoffs.module.css';

export default function ChampionCelebration({ club, season, disabled, message, onContinue }: { club?: Club; season: number; disabled: boolean; message: string; onContinue: () => void }) {
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{ const node=dialog.current;node?.showModal();return ()=>node?.close(); },[]);
  return <dialog ref={dialog} className={styles.celebration} aria-labelledby="champion-title" aria-describedby="champion-prize" onCancel={e=>e.preventDefault()}>
    <p className={styles.eyebrow}>CAMINO A LA GLORIA · TEMPORADA {season}</p>
    <svg className={styles.trophy} viewBox="0 0 120 140" aria-hidden="true"><path d="M32 12h56v39c0 23-12 35-28 35S32 74 32 51Z" fill="currentColor"/><path d="M32 22H12v16c0 20 10 29 27 29M88 22h20v16c0 20-10 29-27 29" fill="none" stroke="currentColor" strokeWidth="8"/><path d="M55 82h10v33H55zM36 115h48v10H36zM28 125h64v8H28z" fill="currentColor"/></svg>
    <h1 id="champion-title">La gloria es tuya.</h1>
    <ClubCrest club={club} className={styles.celebrationCrest}/>
    <h2>{club?.name}</h2><p>Campeón del torneo</p>
    <p id="champion-prize">+5 de reputación por el título · máximo 100</p>
    {message && <p role="status">{message}</p>}
    <button autoFocus className="button" disabled={disabled} onClick={onContinue}>{disabled ? 'Guardando…' : 'Continuar'}</button>
  </dialog>;
}
