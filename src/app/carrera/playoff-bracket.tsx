import type { Club, Playoffs } from '../../../supabase/functions/_shared/game/model';
import ClubCrest from './club-crest';
import styles from './playoffs.module.css';

export default function PlayoffBracket({ playoffs, clubs, clubId }: { playoffs: Playoffs; clubs: Club[]; clubId: string }) {
  const semifinals = playoffs.fixtures.filter(f => f.stage === 'semifinal');
  const results = semifinals.map(f => playoffs.results.find(r => r.id === f.id));
  const final = playoffs.fixtures.find(f => f.stage === 'final');
  const finalResult = playoffs.results.find(r => r.id === final?.id);
  const finalists = [results[0]?.winner ?? final?.home, results[1]?.winner ?? final?.away];
  const champion = clubs.find(c => c.id === playoffs.champion);
  const name = (id?: string) => clubs.find(c => c.id === id)?.name ?? 'Por definir';

  function team(id: string | undefined, side: number, slot: number, finalist = false) {
    const result = finalist ? finalResult : results[side];
    const won = Boolean(id && result?.winner === id);
    const eliminated = Boolean(id && result && !won);
    const score = result && id ? id === result.home ? result.homeGoals : result.awayGoals : undefined;
    const penalties = result?.homePenalties !== undefined && id ? id === result.home ? result.homePenalties : result.awayPenalties : undefined;
    return <div key={`${side}-${slot}`} className={`${styles.team} ${finalist ? styles.finalist : styles.seed}`}
      data-side={side === 0 ? 'left' : 'right'} data-slot={slot} data-eliminated={eliminated} data-winner={won} data-own={id === clubId}
      aria-label={`${finalist ? 'Finalista' : 'Semifinalista'}: ${name(id)}${score !== undefined ? `, ${score} goles${penalties !== undefined ? `, ${penalties} penales` : ''}` : ''}${eliminated ? ', eliminado' : won ? ', ganador' : ''}`}>
      <div className={styles.badge} title={name(id)}>
        {id ? <ClubCrest club={clubs.find(c => c.id === id)} className={styles.bracketCrest}/> : <span className={styles.emptyCrest} aria-hidden="true">?</span>}
        {score !== undefined && <span className={styles.score}><strong>{score}</strong>{penalties !== undefined && <small title="Penales">({penalties})</small>}</span>}
      </div>
      <span className={styles.teamName}>{name(id)}</span>
    </div>;
  }

  return <section className={styles.bracket} aria-label="Cuadro de playoffs">
    <div className={styles.tree}>
      <span className={`${styles.roundLabel} ${styles.leftLabel}`}>SEMIFINAL</span>
      <span className={`${styles.roundLabel} ${styles.rightLabel}`}>SEMIFINAL</span>
      <svg className={styles.connectors} viewBox="0 0 600 240" preserveAspectRatio="none" aria-hidden="true">
        {[0, 1].flatMap(side => [0, 1].map(slot => {
          const id = slot === 0 ? semifinals[side]?.home : semifinals[side]?.away;
          const x = side === 0 ? [88, 145, 181] : [512, 455, 419];
          return <path key={`${side}-${slot}`} d={`M${x[0]} ${slot === 0 ? 60 : 180} H${x[1]} V120 H${x[2]}`}
            data-active={Boolean(id && results[side]?.winner === id)} data-muted={Boolean(results[side] && results[side]?.winner !== id)}/>;
        }))}
        <path d="M227 120 H269" data-active={Boolean(champion && finalists[0] === champion.id)}/>
        <path d="M373 120 H331" data-active={Boolean(champion && finalists[1] === champion.id)}/>
      </svg>
      {semifinals.map((f, side) => [team(f.home, side, 0), team(f.away, side, 1)])}
      {finalists.map((id, side) => team(id, side, 0, true))}
      <div className={styles.finalCenter} data-champion={Boolean(champion)}>
        <svg className={styles.bracketTrophy} viewBox="0 0 120 140" aria-hidden="true"><path d="M32 12h56v39c0 23-12 35-28 35S32 74 32 51Z" fill="currentColor"/><path d="M32 22H12v16c0 20 10 29 27 29M88 22h20v16c0 20-10 29-27 29" fill="none" stroke="currentColor" strokeWidth="7"/><path d="M55 82h10v33H55zM36 115h48v10H36zM28 125h64v8H28z" fill="currentColor"/></svg>
        <strong className={styles.finalLabel}>FINAL</strong>
        {champion && <div className={styles.winningClub} aria-label={`Campeón del torneo: ${champion.name}`}>
          <ClubCrest club={champion} className={styles.championCrest}/><span>CAMPEÓN</span><strong>{champion.name}</strong>
        </div>}
      </div>
      <span className={styles.venue}>PARTIDO ÚNICO · CANCHA NEUTRAL</span>
    </div>
  </section>;
}
