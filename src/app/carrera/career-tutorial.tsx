'use client';

import { useEffect, useId, useRef, useState } from 'react';
import styles from './career-tutorial.module.css';

const STEPS = [
  { kicker: 'BIENVENIDO', title: 'Tu camino arranca acá.', text: 'Dirigís un club chico de la Liga Profesional 2024. Jugás una fecha por vez, sumás reputación con los resultados y, si te va bien, otros clubes te van a buscar.' },
  { kicker: 'CENTRAL', title: 'Todo pasa desde Central.', text: 'Ahí ves el próximo partido, la tabla y tus accesos. «Jugar partido» te deja resolver las jugadas importantes; «Simular partido» lo resuelve solo.' },
  { kicker: 'EQUIPO', title: 'Armá tu once.', text: 'En Equipo elegís formación, táctica y los once titulares. Si no querés pensar, «Once recomendado» arma el mejor equipo con los datos de cada jugador.' },
  { kicker: 'EL PARTIDO', title: 'Las jugadas las definís vos.', text: 'En cada partido tenés ocasiones de ataque y de defensa, y un momento del DT en el entretiempo. Cada una es un minijuego: cuanto mejor lo jugás, más chances tiene tu equipo.' },
  { kicker: 'ANTES DE CADA FECHA', title: 'Entrenamiento y Oficina del DT.', text: 'Antes de jugar podés entrenar a dos jugadores (si fallan mucho, se lesionan esa fecha) y hacer una actividad en la Oficina, que le da un pequeño empujón al equipo.' },
  { kicker: 'LA TEMPORADA', title: 'Llegá a los playoffs.', text: 'Después de 14 fechas, los cuatro primeros juegan semifinales y final, con penales si hay empate. Al terminar la temporada podés seguir en tu club o aceptar una oferta.' },
] as const;

/** Shown once when a career starts; can be skipped and reopened from Ajustes. */
export default function CareerTutorial({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;
  const { kicker, title, text } = STEPS[step];

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return <dialog ref={dialog} className={styles.tutorial} aria-labelledby={`${id}-title`} aria-describedby={`${id}-text`}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <p className={styles.kicker}>{kicker} · {step + 1} de {STEPS.length}</p>
    <h2 id={`${id}-title`}>{title}</h2>
    <p id={`${id}-text`}>{text}</p>
    <ol className={styles.dots} aria-hidden="true">{STEPS.map((_, index) => <li key={index} data-active={index === step ? '' : undefined}/>)}</ol>
    <div className={styles.actions}>
      <button type="button" className={styles.skip} onClick={onClose}>Saltar tutorial</button>
      <span>
        {step > 0 && <button type="button" className="button secondary" onClick={() => setStep(step - 1)}>Anterior</button>}
        <button type="button" className="button" autoFocus onClick={() => last ? onClose() : setStep(step + 1)}>{last ? 'Empezar a jugar' : 'Siguiente'}</button>
      </span>
    </div>
  </dialog>;
}
