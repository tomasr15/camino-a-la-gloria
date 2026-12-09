'use client';
import { useState } from 'react';
import type { Player } from '../../../supabase/functions/_shared/game/model';
import styles from './player-photo.module.css';

export function TrainingBib() {
  return <svg viewBox="0 0 48 56" fill="none" aria-hidden="true" focusable="false">
    <path d="M15 4c0 7 18 7 18 0l8 3c-3 11-2 14 3 20v25H4V27c5-6 6-9 3-20l8-3Z" fill="#4a86bb" stroke="#9dc4e1" strokeWidth="1.5"/>
    <path d="M15 4c0 8 18 8 18 0M11 27v19m26-19v19M9 48h30" stroke="#2d587c" strokeWidth="1.5"/>
  </svg>;
}

function PlayerSilhouette() {
  return <svg viewBox="0 0 120 150" fill="none" aria-hidden="true" focusable="false" data-player-silhouette="">
    <path d="M44 87v15l16 13 16-13V87" fill="#303331"/>
    <path d="M32 49c0-24 12-37 28-37s28 13 28 37v18c0 20-14 34-28 34S32 87 32 67V49Z" fill="#292d2c"/>
    <path d="M31 54c-6-3-7 4-4 14 1 5 4 7 7 6m52-20c6-3 7 4 4 14-1 5-4 7-7 6" fill="#292d2c"/>
    <path d="m41 99-26 13C7 117 3 133 2 150h116c-1-17-5-33-13-38L79 99l-19 10-19-10Z" fill="#1e3042"/>
    <path d="M41 99c3 13 35 19 38 0" stroke="#33475a" strokeWidth="3"/>
  </svg>;
}

/** Decorative portrait beside an existing player label; no game data is changed. */
export default function PlayerPhoto({ player, className, fallback = 'bib' }: { player: Pick<Player, 'id'>; className: string; fallback?: 'bib' | 'silhouette' }) {
  const providerId = /^apf-\d+-(\d+)$/.exec(player.id)?.[1];
  const url = providerId ? `https://media.api-sports.io/football/players/${providerId}.png` : null;
  const [result, setResult] = useState<{ url: string; state: 'loaded' | 'failed' } | null>(null);
  const state = !url ? 'fallback' : result?.url === url ? result.state : 'loading';

  return <span className={`${styles.portrait} ${className}`} data-player-photo={player.id} data-photo-state={state} aria-hidden="true">
    {state !== 'loaded' && (fallback === 'silhouette' ? <PlayerSilhouette/> : <TrainingBib/>)}
    {url && state !== 'failed' && <>
      {/* eslint-disable-next-line @next/next/no-img-element -- Same public media host as club crests; already sized to 150px. */}
      <img key={url} src={url} alt="" width={150} height={150} loading="lazy" decoding="async" referrerPolicy="no-referrer"
        onLoad={() => setResult({ url, state: 'loaded' })} onError={() => setResult({ url, state: 'failed' })}/>
    </>}
  </span>;
}
