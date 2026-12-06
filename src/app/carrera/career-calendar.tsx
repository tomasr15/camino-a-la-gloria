"use client";

import { useEffect, useId, useRef, useState } from 'react';
import type { Club } from '../../../supabase/functions/_shared/game/model';
import type { GameSnapshot } from '@/lib/career-game';
import { calendarDateLabel, calendarFixtures, fixtureDate, monthDays, monthLabel, resultOutcome, shiftMonth, type CalendarFixture } from '@/lib/career-calendar';
import ClubCrest from './club-crest';
import styles from './career-calendar.module.css';

const weekdays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const outcomeLabels = { win: 'Victoria', draw: 'Empate', loss: 'Derrota' };

export default function CareerCalendar({ game, clubs }: { game: NonNullable<GameSnapshot['game']>; clubs: Club[] }) {
  const monthId = useId();
  const detailsId = useId();
  const details = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const fixtures = calendarFixtures(game);
  const upcoming = fixtures.find(fixture => fixture.round >= game.round && !fixture.result);
  const focus = upcoming ?? fixtures.at(-1);
  const [month, setMonth] = useState(() => (focus?.date ?? fixtureDate(game.season, 1)).slice(0, 7));
  const [selectedDate, setSelectedDate] = useState<string | null>(focus?.date ?? null);
  const [selectedFixtureId, setSelectedFixtureId] = useState<string | null>(focus?.id ?? null);
  const selected = fixtures.find(fixture => fixture.id === selectedFixtureId && fixture.date === selectedDate);
  const days = monthDays(month);
  const club = (id: string) => clubs.find(item => item.id === id);
  const name = (id: string) => club(id)?.name ?? 'Club no disponible';

  useEffect(() => {
    const media = window.matchMedia('(max-width: 650px)');
    const closeOnWideScreen = () => { if (!media.matches) setDetailOpen(false); };
    media.addEventListener('change', closeOnWideScreen);
    return () => media.removeEventListener('change', closeOnWideScreen);
  }, []);

  useEffect(() => {
    if (!detailOpen) return;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDetailOpen(false);
        trigger.current?.focus({ preventScroll: true });
      }
      if (event.key === 'Tab') {
        const buttons = details.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)');
        if (!buttons?.length) return;
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === details.current)) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || document.activeElement === details.current)) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', keydown);
    return () => document.removeEventListener('keydown', keydown);
  }, [detailOpen]);

  function revealDetails() {
    if (!window.matchMedia('(max-width: 650px)').matches) return;
    trigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDetailOpen(true);
    requestAnimationFrame(() => {
      details.current?.focus({ preventScroll: true });
    });
  }

  function closeDetails() {
    setDetailOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function selectDay(date: string) {
    setMonth(date.slice(0, 7));
    setSelectedDate(date);
    setSelectedFixtureId(fixtures.find(fixture => fixture.date === date)?.id ?? null);
    revealDetails();
  }

  function selectFixture(fixture: CalendarFixture, reveal = true) {
    setMonth(fixture.date.slice(0, 7));
    setSelectedDate(fixture.date);
    setSelectedFixtureId(fixture.id);
    if (reveal) revealDetails();
  }

  function navigate(offset: number) {
    const nextMonth = shiftMonth(month, offset);
    const firstFixture = fixtures.find(fixture => fixture.date.startsWith(nextMonth));
    setMonth(nextMonth);
    setSelectedDate(firstFixture?.date ?? `${nextMonth}-01`);
    setSelectedFixtureId(firstFixture?.id ?? null);
  }

  return <section className={styles.calendar} aria-label="Calendario">
    <div className={styles.layout}>
      <div className={styles.monthPanel}>
        <div className={styles.toolbar}>
          <div className={styles.monthNavigation}>
            <button type="button" aria-label="Mes anterior" onClick={() => navigate(-1)}>‹</button>
            <h2 id={monthId} aria-live="polite">{monthLabel(month)}</h2>
            <button type="button" aria-label="Mes siguiente" onClick={() => navigate(1)}>›</button>
          </div>
          {focus && <button type="button" className={styles.returnButton} aria-label={upcoming ? 'Ver próximo partido' : 'Ver último partido'} title={upcoming ? 'Ver próximo partido' : 'Ver último partido'} onClick={() => selectFixture(focus, false)}>{upcoming ? 'Ver próximo partido' : 'Ver último partido'} <span aria-hidden="true">↗</span></button>}
        </div>

        <table className={styles.monthGrid} aria-labelledby={monthId}>
          <thead><tr>{weekdays.map(day => <th scope="col" key={day}><abbr title={day}>{day.slice(0, 3)}</abbr></th>)}</tr></thead>
          <tbody>{Array.from({ length: 6 }, (_, week) => <tr key={week}>
            {days.slice(week * 7, week * 7 + 7).map(day => <td key={day.date} className={`${styles.day} ${!day.inMonth ? styles.outside : ''} ${selectedDate === day.date ? styles.selectedDay : ''}`} data-date={day.date}>
              <button type="button" className={styles.dayNumber} aria-label={`Ver ${calendarDateLabel(day.date)}`} aria-pressed={selectedDate === day.date} onClick={() => selectDay(day.date)}>{day.day}</button>
              {fixtures.filter(fixture => fixture.date === day.date).map(fixture => {
                const home = fixture.home === game.clubId;
                const opponent = home ? fixture.away : fixture.home;
                const ownGoals = home ? fixture.result?.homeGoals : fixture.result?.awayGoals;
                const rivalGoals = home ? fixture.result?.awayGoals : fixture.result?.homeGoals;
                const outcome = resultOutcome(fixture.result, game.clubId);
                return <button type="button" key={fixture.id} className={`${styles.matchButton} ${fixture.result ? styles.played : ''}`}
                  data-outcome={outcome ?? undefined}
                  aria-label={`Ver encuentro: ${name(fixture.home)} contra ${name(fixture.away)}, jornada ${fixture.round}${fixture.result ? `, resultado final ${fixture.result.homeGoals} a ${fixture.result.awayGoals}` : ', por jugar'}`}
                  aria-controls={detailsId} aria-pressed={selectedFixtureId === fixture.id} onClick={() => selectFixture(fixture)}>
                  <span className={styles.matchMeta}>{fixture.stage === 'final' ? 'Final' : fixture.stage ? 'Semi' : `J${fixture.round}`} <span>· {fixture.neutral ? 'N' : home ? 'L' : 'V'}</span></span>
                  <span className={styles.opponent}><ClubCrest club={club(opponent)} className={styles.cellCrest}/></span>
                  {fixture.result && <span className={styles.cellScore} aria-label={`${outcome ? outcomeLabels[outcome] : 'Resultado final'}: ${ownGoals} a ${rivalGoals}`} title={`${outcome ? outcomeLabels[outcome] : 'Resultado final'} · los goles de tu equipo van primero`}><span>{ownGoals}</span><span className={styles.scoreDivider} aria-hidden="true">–</span><span>{rivalGoals}</span></span>}
                </button>;
              })}
            </td>)}
          </tr>)}</tbody>
        </table>
        <footer className={styles.legend}><span><i className={styles.winDot}/>Victoria</span><span><i className={styles.drawDot}/>Empate</span><span><i className={styles.lossDot}/>Derrota</span><span>L · Local</span><span>V · Visitante</span>{game.playoffs && <span>N · Neutral</span>}</footer>
      </div>

      <button type="button" className={styles.detailToggle} onClick={revealDetails} aria-controls={detailsId}>Detalle del encuentro <span aria-hidden="true">↗</span></button>
      <button type="button" className={styles.backdrop} hidden={!detailOpen} aria-label="Cerrar detalle del encuentro" onClick={closeDetails}/>
      <aside className={styles.details} id={detailsId} ref={details} tabIndex={-1} data-open={detailOpen} role={detailOpen ? 'dialog' : 'complementary'} aria-modal={detailOpen || undefined} aria-label="Detalle del encuentro" aria-live="polite">
        <button type="button" className={styles.detailsClose} onClick={closeDetails} aria-label="Cerrar detalle">×</button>
        <h2>Detalle del encuentro</h2>
        {selectedDate && <p className={styles.selectedDate}>{calendarDateLabel(selectedDate)}</p>}
        {selected ? <>
          <span className={`${styles.status} ${selected.result ? styles.finished : ''}`}>{selected.result ? 'Finalizado' : selected.id === upcoming?.id ? 'Próximo encuentro' : 'Por jugar'}</span>
          <div className={styles.scoreboard}>
            <div className={styles.contender}><span className={styles.homeAway}>{selected.neutral ? 'NEUTRAL' : 'LOCAL'}</span><ClubCrest club={club(selected.home)} className={styles.detailCrest}/><h3>{name(selected.home)}</h3></div>
            <strong className={styles.result} aria-label={selected.result ? `Resultado final: ${selected.result.homeGoals} a ${selected.result.awayGoals}` : 'Partido pendiente'}>{selected.result ? `${selected.result.homeGoals} — ${selected.result.awayGoals}` : 'VS'}</strong>
            <div className={styles.contender}><span className={styles.homeAway}>{selected.neutral ? 'NEUTRAL' : 'VISITANTE'}</span><ClubCrest club={club(selected.away)} className={styles.detailCrest}/><h3>{name(selected.away)}</h3></div>
          </div>
          <dl className={styles.matchFacts}><div><dt>Competencia</dt><dd>{selected.stage ? 'Playoffs del torneo' : 'Liga de carrera'}</dd></div><div><dt>{selected.stage ? 'Fase' : 'Jornada'}</dt><dd>{selected.stage === 'final' ? 'Final' : selected.stage ? 'Semifinal' : selected.round}</dd></div><div><dt>Tu equipo juega</dt><dd>{selected.neutral ? 'En cancha neutral' : selected.home === game.clubId ? 'De local' : 'De visitante'}</dd></div><div><dt>Estado</dt><dd>{selected.result ? 'Resultado final' : 'Por jugar'}</dd></div></dl>
          {selected.result && 'homePenalties' in selected.result && selected.result.homePenalties !== undefined && <p>Penales: {selected.result.homePenalties} — {selected.result.awayPenalties}</p>}
          <p className={styles.detailHint}>{selected.result ? 'Marcador final del encuentro disputado.' : 'El resultado aparecerá cuando se dispute el encuentro.'}</p>
        </> : <div className={styles.emptyDay}><span aria-hidden="true">—</span><h3>Sin partido</h3><p>No hay encuentros de tu equipo en esta fecha. Elegí un partido del calendario para ver su detalle.</p></div>}
      </aside>
    </div>
  </section>;
}
