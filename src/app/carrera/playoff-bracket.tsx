import type { Club, Playoffs } from '../../../supabase/functions/_shared/game/model';
import ClubCrest from './club-crest';
import styles from './playoffs.module.css';

export default function PlayoffBracket({ playoffs, clubs, clubId }: { playoffs: Playoffs; clubs: Club[]; clubId: string }) {
  return <section className={styles.bracket} aria-label="Cuadro de playoffs">
    <p className={styles.eyebrow}>{playoffs.champion ? 'EL TORNEO TIENE DUEÑO' : 'CUATRO EQUIPOS · UN TÍTULO'}</p>
    <h2>{playoffs.champion ? 'Campeón del torneo' : 'La gloria está cerca.'}</h2>
    {playoffs.champion && <p className={styles.champion}><ClubCrest club={clubs.find(c=>c.id===playoffs.champion)} className={styles.crest}/><strong>{clubs.find(c=>c.id===playoffs.champion)?.name}</strong></p>}
    <ol className={styles.fixtures}>{playoffs.fixtures.map(f=>{
      const result=playoffs.results.find(r=>r.id===f.id);
      return <li key={f.id}><small>{f.stage === 'final' ? 'FINAL' : 'SEMIFINAL'} · CANCHA NEUTRAL</small>
        {[f.home,f.away].map(id=><div key={id} data-own={id===clubId} data-winner={result?.winner===id}>
          <ClubCrest club={clubs.find(c=>c.id===id)} className={styles.smallCrest}/><span>{clubs.find(c=>c.id===id)?.name}</span>
          <strong>{result ? id===f.home ? result.homeGoals : result.awayGoals : '—'}</strong>
        </div>)}
        {result?.homePenalties !== undefined && <p>Penales: {result.homePenalties} — {result.awayPenalties}</p>}
      </li>;
    })}{!playoffs.fixtures.some(f=>f.stage==='final') && <li className={styles.finalPlaceholder}><small>FINAL · CANCHA NEUTRAL</small><p>Ganador de cada semifinal</p></li>}</ol>
  </section>;
}
