'use client';
import { useEffect, useRef, useState } from 'react';
import type { SavedNarrative } from '../../../supabase/functions/_shared/narrative/service';
import { validateNarrative } from '../../../supabase/functions/_shared/contracts';
import { invokeFunction } from '@/lib/functions';
import { getSupabase } from '@/lib/supabase';
import styles from './match-narrative.module.css';

export default function MatchNarrative({ season, fixtureId }: { season: number; fixtureId: string }) {
  const [entry, setEntry] = useState<SavedNarrative | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  // Share the in-flight request across effect replays, without caching across users.
  const request = useRef<{ key: string; promise: Promise<SavedNarrative> } | null>(null);
  useEffect(() => {
    let cancelled = false;
    const key = `${season}/${fixtureId}`;
    if (request.current?.key !== key) {
      request.current = { key, promise: (async () => {
        const client = getSupabase()!;
        const careers = await invokeFunction<{ careers: { id: string }[] }>(client, 'careers', { method: 'GET' });
        const careerId = careers.data?.careers[0]?.id;
        if (careers.error || !careerId) throw new Error('CAREER_UNAVAILABLE');
        const response = await invokeFunction<SavedNarrative>(client, 'narrative', { body: { season, fixtureId } });
        if (response.error || !response.data || !['gemini', 'fallback'].includes(response.data.source)) throw new Error('NARRATIVE_UNAVAILABLE');
        return { ...response.data, narrative: validateNarrative(response.data.narrative, `${careerId}/${season}/${fixtureId}`) };
      })() };
    }
    const timeout = setTimeout(() => { if (!cancelled) setStatus('failed'); }, 12000);
    void request.current.promise.then(value => {
      if (!cancelled) { setEntry(value); setStatus('ready'); }
    }).catch(() => { if (!cancelled) setStatus('failed'); }).finally(() => clearTimeout(timeout));
    return () => { cancelled = true; clearTimeout(timeout); };
  }, [season, fixtureId]);
  return <section className={styles.panel} aria-labelledby="match-chronicle-title" aria-busy={status === 'loading'}>
    <h2 id="match-chronicle-title">Crónica del partido</h2>
    <div className={styles.body} tabIndex={entry ? 0 : undefined}>
      {entry ? entry.narrative.body.split(/\n\s*\n/).filter(text => text.trim()).map((text, index) => <p key={index}>{text}</p>) :
        <p className={styles.status} role="status">{status === 'loading' ? 'Preparando la crónica…' : 'La crónica no está disponible. El resultado y tu progreso están guardados.'}</p>}
    </div>
  </section>;
}
