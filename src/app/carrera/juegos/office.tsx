"use client";
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Club } from '../../../../supabase/functions/_shared/game/model';
import { Player } from './art';
import { Banner, Hud, TimerBar, clamp, rand, readSecs, shuffled, tune, useKeys, useRaf, useTimeout, type MiniProps } from './core';
import { Decision } from './decision';
import { kitsOf, lookOf, type Kit } from './kits';
import s from './juegos.module.css';

const POS: Record<string, string> = { GK: 'arquero', DEF: 'defensor', MID: 'volante', FWD: 'delantero' };
const sample = <T,>(a: T[], n: number) => shuffled(a).slice(0, n);
const all = (clubs: Club[]) => clubs.flatMap(c => c.players.map(p => ({ ...p, club: c.name })));

interface Q { text: string; options: string[]; answer: number; extra?: { attack: number; defense: number; saves: number; position: string; club: string } }
function makeQuestions(clubs: Club[], set: 'trivia' | 'guess'): Q[] {
  const ALL = all(clubs);
  return Array.from({ length: 5 }, (_, n) => {
    if (set === 'guess') {
      const p = ALL[Math.floor(rand() * ALL.length)], opts = shuffled([p, ...sample(ALL.filter(x => x.position === p.position && x.id !== p.id), 3)]);
      return { text: '¿Quién es este jugador?', options: opts.map(o => o.name), answer: opts.indexOf(p), extra: { attack: p.attack, defense: p.defense, saves: p.saves, position: POS[p.position], club: p.club } };
    }
    if (n % 3 === 0) {
      const p = ALL[Math.floor(rand() * ALL.length)], cs = shuffled([p.club, ...sample(clubs.map(c => c.name).filter(c => c !== p.club), 3)]);
      return { text: `¿En qué club jugó ${p.name} en 2024?`, options: cs, answer: cs.indexOf(p.club) };
    }
    const c = clubs[Math.floor(rand() * clubs.length)];
    if (n % 3 === 1) {
      const best = [...c.players].sort((a, b) => b.attack - a.attack)[0], opts = shuffled([best, ...sample(c.players.filter(x => x.id !== best.id), 3)]);
      return { text: `¿Quién tiene más ataque en ${c.name}?`, options: opts.map(o => o.name), answer: opts.indexOf(best) };
    }
    const gk = c.players.filter(p => p.position === 'GK')[0], opts = shuffled([gk, ...sample(c.players.filter(p => p.position !== 'GK'), 3)]);
    return { text: `¿Cuál de estos jugadores es arquero de ${c.name}?`, options: opts.map(o => o.name), answer: opts.indexOf(gk) };
  });
}

function Quiz({ ctx, skill, onDone, set }: MiniProps & { set: 'trivia' | 'guess' }) {
  const [qs] = useState(() => makeQuestions(ctx.clubs, set));
  const limit = tune(skill, 7, 14);
  const [n, setN] = useState(0);
  const [left, setLeft] = useState(limit);
  const [ans, setAns] = useState<number | null>(null);
  const hits = useRef(0), clock = useRef(limit);
  const later = useTimeout();
  const q = qs[n];
  function answer(i: number) {
    if (ans !== null) return;
    if (i === q.answer) hits.current++;
    setAns(i);
    later(() => {
      if (n + 1 >= qs.length) onDone({ score: hits.current * 20, title: `${hits.current} de ${qs.length} correctas`, detail: 'Datos de la Liga Profesional 2024 del dataset del juego.' });
      else { setN(n + 1); setAns(null); clock.current = limit; setLeft(limit); }
    }, 1200);
  }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) answer(-1); }, ans === null);
  useKeys({ '1': () => answer(0), '2': () => answer(1), '3': () => answer(2), '4': () => answer(3) }, ans === null);
  return <div className={s.engine}>
    <Hud><span>Pregunta {n + 1}/{qs.length}</span><TimerBar left={left} total={limit} /></Hud>
    <div className={s.quiz}>
      <h4>{q.text}</h4>
      {q.extra && <div className={s.statCard}><span>{q.extra.position} · {q.extra.club}</span>
        {(['attack', 'defense', 'saves'] as const).map(k => <div key={k} className={s.statRow}><small>{{ attack: 'Ataque', defense: 'Defensa', saves: 'Atajadas' }[k]}</small><i><b style={{ width: `${q.extra![k]}%` }} /></i><em>{q.extra![k]}</em></div>)}</div>}
      <div className={s.options}>{q.options.map((o, i) => <button key={o + i} className={`${s.option} ${ans === null ? '' : i === q.answer ? s.optGood : i === ans ? s.optBad : s.optFaded}`} onClick={() => answer(i)} disabled={ans !== null}><b>{i + 1}</b><span>{o}</span></button>)}</div>
    </div>
  </div>;
}

function Forecast({ ctx, onDone }: MiniProps) {
  const [matches] = useState(() => { const c = shuffled(ctx.clubs); return [[c[0], c[1]], [c[2], c[3]], [c[4], c[5]]]; });
  const [picks, setPicks] = useState<(number | null)[]>([null, null, null]);
  const [results, setResults] = useState<number[][] | null>(null);
  const later = useTimeout();
  const strength = (c: Club) => c.players.reduce((a, p) => a + p.attack + p.defense, 0) / c.players.length / 2;
  function play() {
    const goals = (str: number) => { const lambda = clamp(str / 45, 0.4, 2.4), u = rand(); let g = 0, p = Math.exp(-lambda), sum = p; while (u > sum && g < 6) { g++; p *= lambda / g; sum += p; } return g; };
    const res = matches.map(([h, a]) => [goals(strength(h) + 4), goals(strength(a))]);
    setResults(res);
    const hits = res.filter(([h, a], i) => (h > a ? 0 : h === a ? 1 : 2) === picks[i]).length;
    later(() => onDone({ score: Math.round((hits / 3) * 100), title: `Acertaste ${hits} de 3 pronósticos`, detail: res.map(([h, a], i) => `${matches[i][0].name} ${h}-${a} ${matches[i][1].name}`).join(' · ') }), 2400);
  }
  return <div className={s.engine}>
    <Hud><span>Pronosticá la fecha</span><span>Local · Empate · Visitante</span></Hud>
    <div className={s.forecast}>{matches.map(([h, a], i) => <div key={h.id} className={s.fixture}>
      <span>{h.name}</span>
      <div>{['L', 'E', 'V'].map((l, k) => <button key={l} className={picks[i] === k ? s.picked : undefined} onClick={() => !results && setPicks(p => p.map((x, j) => (j === i ? k : x)))}>{l}</button>)}</div>
      <span>{a.name}</span>
      {results && <strong className={s.popIn}>{results[i][0]} - {results[i][1]}</strong>}
    </div>)}</div>
    {!results && <button className={s.action} disabled={picks.some(p => p === null)} onClick={play}>Jugar la fecha</button>}
  </div>;
}

function Shirt({ kit }: { kit: Kit }) {
  return <svg viewBox="0 0 60 60" aria-hidden="true">
    <path d="M18,8 L24,5 Q30,10 36,5 L42,8 L54,18 L48,27 L44,24 L44,55 L16,55 L16,24 L12,27 L6,18 Z" fill={kit.shirt} stroke="#0008" strokeWidth={1.5} />
    {kit.pattern === 'vstripes' && [20, 28, 36].map(x => <rect key={x} x={x} y={8} width={4} height={47} fill={kit.second} />)}
    {kit.pattern === 'hband' && <rect x={16} y={26} width={28} height={9} fill={kit.second} />}
    {kit.pattern === 'sash' && <path d="M40,8 L44,12 L20,55 L16,55 L16,50 Z" fill={kit.second} />}
    {kit.pattern === 'chevron' && <path d="M16,18 L30,32 L44,18 L44,24 L30,38 L16,24 Z" fill={kit.second} />}
    <path d="M24,5 Q30,10 36,5" fill="none" stroke={kit.trim} strokeWidth={3} />
  </svg>;
}

/** Memotest compacto con las camisetas de los clubes de la liga. */
function Memotest({ ctx, skill, onDone }: MiniProps) {
  const [cards] = useState(() => shuffled(ctx.clubs.flatMap(c => [c.name, c.name])));
  const peek = tune(skill, 500, 2600);
  const [phase, setPhase] = useState<'peek' | 'play'>('peek');
  const [open, setOpen] = useState<number[]>([]);
  const [found, setFound] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const later = useTimeout();
  useEffect(() => { const id = window.setTimeout(() => setPhase('play'), peek); return () => window.clearTimeout(id); }, [peek]);
  function flip(i: number) {
    if (phase !== 'play' || open.length === 2 || open.includes(i) || found.includes(cards[i])) return;
    const next = [...open, i];
    setOpen(next);
    if (next.length < 2) return;
    const m = moves + 1, match = cards[next[0]] === cards[next[1]];
    setMoves(m);
    later(() => {
      setOpen([]);
      if (!match) return;
      const f = [...found, cards[i]];
      setFound(f);
      if (f.length === ctx.clubs.length) later(() => onDone({ score: Math.round(clamp(100 - (m - 8) * 6, 10, 100)), title: `Memotest completo en ${m} intentos` }), 400);
    }, match ? 300 : 700);
  }
  return <div className={s.engine}>
    <Hud><span>{phase === 'peek' ? 'Memorizá las camisetas…' : `Intentos: ${moves}`}</span><span>Parejas: {found.length}/{ctx.clubs.length}</span></Hud>
    <div className={s.memory}>{cards.map((c, i) => {
      const up = phase === 'peek' || open.includes(i) || found.includes(c);
      return <button key={i} className={`${s.card} ${up ? s.cardUp : ''} ${found.includes(c) ? s.cardFound : ''}`} onClick={() => flip(i)} aria-label={up ? c : 'Carta boca abajo'}>
        <span className={s.cardBack}>CG</span><span className={s.cardFront}><Shirt kit={kitsOf(c).home} /><small>{c}</small></span>
      </button>;
    })}</div>
  </div>;
}

function Conferencia({ skill, onDone }: MiniProps) {
  return <Decision skill={skill} onDone={onDone} steps={[
    { prompt: '"¿Cómo llega el equipo a esta fecha?"', options: [
      { label: '"Confío en este grupo y en el trabajo"', q: 0.8, good: 'Titular: "El DT banca al plantel".', bad: 'Sonó a frase hecha.' },
      { label: '"Ese tema no lo voy a hablar"', q: 0.45, good: 'Cortaste la polémica.', bad: 'Titular: "El DT esquiva".' },
      { label: '"Algunos no están rindiendo"', q: 0.1, good: 'Algunos se picaron y reaccionaron.', bad: 'Vestuario partido.' }] },
    { prompt: '"¿Qué opinás del arbitraje de la fecha pasada?"', options: [
      { label: '"Primero tenemos que mejorar nosotros"', q: 0.85, good: 'Te ganaste el respeto de la liga.', bad: 'Nadie levantó la frase.' },
      { label: '"Analícenlo ustedes"', q: 0.5, good: 'Picante pero prolijo.', bad: 'Lo tomaron como chicana.' },
      { label: '"Fue un robo"', q: 0.15, good: 'La hinchada te amó.', bad: 'Multa del tribunal de disciplina.' }] },
    { prompt: '"¿Qué le decís al hincha?"', options: [
      { label: '"Que vamos a dejar todo"', q: 0.8, good: 'Aplausos en la sala.', bad: 'Ya lo escucharon antes.' },
      { label: '"Que tenga paciencia"', q: 0.55, good: 'Mensaje maduro.', bad: 'La paciencia se agotó hace rato.' },
      { label: '"Que no venga si va a insultar"', q: 0.05, good: 'Silencio incómodo.', bad: 'Explotaron las redes.' }] }
  ]} finalTitle={a => (a >= 70 ? 'Conferencia impecable' : a >= 45 ? 'Conferencia tibia' : 'Se te fue la conferencia')} />;
}

/** Recibir al plantel: ordenar a tus jugadores del que más ataca al que menos. */
function Plantel({ ctx, skill, onDone }: MiniProps) {
  const [players] = useState(() => sample(ctx.mates, 5));
  const club = ctx.clubs.find(c => c.name === ctx.us.name)!;
  const attack = (id: string) => club.players.find(p => p.id === id)?.attack ?? 0;
  const sorted = [...players].sort((a, b) => attack(b.id) - attack(a.id) || a.name.localeCompare(b.name));
  const limit = readSecs(skill, 6, 12);
  const [left, setLeft] = useState(limit);
  const [chosen, setChosen] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const clock = useRef(limit);
  function end(won: boolean, n: number) { if (over) return; setOver(true); onDone({ score: won ? Math.round(60 + 40 * (clock.current / limit)) : n * 12, title: won ? 'Conocés a tu plantel' : 'Se te mezcló el plantel', detail: sorted.map(p => `${p.name} (${attack(p.id)})`).join(', ') }); }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) end(false, chosen.length); }, !over);
  function tap(id: string) {
    if (over || chosen.includes(id)) return;
    if (attack(sorted[chosen.length].id) !== attack(id)) return end(false, chosen.length);
    const next = [...chosen, id]; setChosen(next);
    if (next.length === players.length) end(true, next.length);
  }
  return <div className={s.engine}>
    <Hud><TimerBar left={left} total={limit} /><span>{ctx.us.name}</span></Hud>
    <p className={s.note}>Tocalos del que más ataca al que menos.</p>
    <div className={s.options}>{players.map(p => { const i = chosen.indexOf(p.id); return <button key={p.id} className={`${s.option} ${i >= 0 ? s.optGood : ''}`} onClick={() => tap(p.id)}><b>{i >= 0 ? i + 1 : '·'}</b><span>{p.name}<small>{POS[p.position ?? 'MID']} · ataque {attack(p.id)}</small></span></button>; })}</div>
  </div>;
}

const plain = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z]/g, '');
function Sopa({ ctx, skill, onDone }: MiniProps) {
  const size = 10;
  const [{ grid, words }] = useState(() => {
    for (let attempt = 0; attempt < 30; attempt++) {
      const pool = shuffled([...new Set(ctx.mates.map(p => plain(p.name.split(' ').slice(-1)[0])).filter(w => w.length >= 4 && w.length <= 9))]).slice(0, 5);
      const g: string[][] = Array.from({ length: size }, () => Array(size).fill(''));
      const placed: { w: string; cells: number[] }[] = [];
      for (const w of pool) {
        for (let tries = 0; tries < 80; tries++) {
          const h = rand() < 0.5, r = Math.floor(rand() * (h ? size : size - w.length + 1)), col = Math.floor(rand() * (h ? size - w.length + 1 : size));
          const cells = [...w].map((_, k) => (h ? r * size + col + k : (r + k) * size + col));
          if (cells.every((cell, k) => !g[Math.floor(cell / size)][cell % size] || g[Math.floor(cell / size)][cell % size] === w[k])) { cells.forEach((cell, k) => { g[Math.floor(cell / size)][cell % size] = w[k]; }); placed.push({ w, cells }); break; }
        }
      }
      if (placed.length < 4) continue;
      const abc = 'ABCDEFGHIJLMNOPRSTUVZ';
      return { grid: g.map(row => row.map(ch => ch || abc[Math.floor(rand() * abc.length)])), words: placed };
    }
    return { grid: [] as string[][], words: [] as { w: string; cells: number[] }[] };
  });
  const limit = tune(skill, 55, 110), hints = skill > 0.5;
  const [left, setLeft] = useState(limit);
  const [start, setStart] = useState<number | null>(null);
  const [found, setFound] = useState<string[]>([]);
  const [ended, setEnded] = useState(false);
  const clock = useRef(limit);
  function end(n: number) { if (ended) return; setEnded(true); onDone({ score: Math.round((n / Math.max(1, words.length)) * 100), title: `Encontraste ${n} de ${words.length} apellidos` }); }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) end(found.length); }, !ended);
  function tap(cell: number) {
    if (ended) return;
    if (start === null) return setStart(cell);
    const hit = words.find(w => !found.includes(w.w) && ((w.cells[0] === start && w.cells[w.cells.length - 1] === cell) || (w.cells[0] === cell && w.cells[w.cells.length - 1] === start)));
    setStart(null);
    if (hit) { const f = [...found, hit.w]; setFound(f); if (f.length === words.length) end(f.length); }
  }
  const foundCells = new Set(words.filter(w => found.includes(w.w)).flatMap(w => w.cells));
  const hintCells = new Set(hints ? words.filter(w => !found.includes(w.w)).map(w => w.cells[0]) : []);
  return <div className={s.engine}>
    <Hud><TimerBar left={left} total={limit} /><span>Apellidos de {ctx.us.name}</span></Hud>
    <div className={s.wordWrap}>
      <div className={s.wordGrid} style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>{grid.flatMap((row, r) => row.map((ch, c) => { const cell = r * size + c; return <button key={cell} onClick={() => tap(cell)} className={`${foundCells.has(cell) ? s.wordFound : ''} ${start === cell ? s.wordStart : ''} ${hintCells.has(cell) ? s.wordHint : ''}`}>{ch}</button>; }))}</div>
      <ul className={s.wordList}>{words.map(w => <li key={w.w} className={found.includes(w.w) ? s.wordDone : undefined}>{w.w}</li>)}<li className={s.wordTip}>Tocá la primera y la última letra de cada apellido.</li></ul>
    </div>
  </div>;
}

const KIDS = ['Thiago Benítez', 'Valentín Ojeda', 'Santino Ruiz', 'Benjamín Sosa', 'Ian Maidana', 'Bautista Quiroga'];
function Ojeo({ ctx, skill, onDone }: MiniProps) {
  const noise = tune(skill, 20, 4);
  const [kids] = useState(() => shuffled(KIDS).slice(0, 3).map(name => { const pot = 50 + Math.round(rand() * 45); return { name, pot, seen: Math.round(clamp(pot + (rand() * 2 - 1) * noise, 30, 99)), pos: ['Volante', 'Extremo', 'Central', 'Enganche'][Math.floor(rand() * 4)] }; }));
  const [chosen, setChosen] = useState<number | null>(null);
  function choose(i: number) {
    if (chosen !== null) return;
    setChosen(i);
    const pots = kids.map(k => k.pot), mx = Math.max(...pots), mn = Math.min(...pots);
    window.setTimeout(() => onDone({ score: mx === mn ? 100 : Math.round(((kids[i].pot - mn) / (mx - mn)) * 100), title: kids[i].pot === mx ? `¡${kids[i].name} es una joya!` : `${kids[i].name} no era el mejor`, detail: `Potencial real: ${kids.map(k => `${k.name} ${k.pot}`).join(' · ')}.` }), 1500);
  }
  return <div className={s.engine}>
    <Hud><span>Elegí al juvenil con más potencial</span><span>Tu ojo erra ±{Math.round(noise)}</span></Hud>
    <div className={s.options}>{kids.map((k, i) => <button key={k.name} className={`${s.option} ${chosen === i ? s.optGood : ''}`} onClick={() => choose(i)} disabled={chosen !== null}>
      <svg viewBox="-34 -138 68 142" width={34} height={70} aria-hidden="true"><Player kit={kitsOf(ctx.us.name).home} look={lookOf(k.name)} facing="front" number={[14, 20, 33][i]} /></svg>
      <span>{k.name}<small>{k.pos} · 17 años</small>
        <span className={s.statLine}><small>Lo que viste</small><i><b style={{ width: `${k.seen}%` }} /></i><em>{k.seen}</em></span>
        {chosen !== null && <span className={s.statLine}><small>Real</small><i><b style={{ width: `${k.pot}%`, background: '#ffb24a' }} /></i><em>{k.pot}</em></span>}
      </span>
    </button>)}</div>
  </div>;
}

function Fichaje({ skill, onDone }: MiniProps) {
  const [price] = useState(() => Math.round((5.5 + rand() * 3.5) * 10) / 10);
  const spread = tune(skill, 3.6, 1.1);
  const [rumor] = useState(() => { const lo = clamp(price - rand() * spread, 2, 10); return [Math.round(lo * 10) / 10, Math.round(clamp(lo + spread, 2, 10) * 10) / 10]; });
  const [offer, setOffer] = useState(4);
  const [log, setLog] = useState<string[]>([]);
  const [patience, setPatience] = useState(4);
  const [over, setOver] = useState(false);
  function send() {
    if (over) return;
    if (offer >= price) {
      setOver(true); setLog(l => [...l, `US$ ${offer} M → ¡Aceptado!`]);
      window.setTimeout(() => onDone({ score: Math.round(100 - ((offer - price) / (10 - price || 1)) * 60), title: `Cerraste el refuerzo por US$ ${offer} M`, detail: `El club lo largaba desde US$ ${price} M.` }), 900);
      return;
    }
    const insult = offer < price * 0.6, p = patience - (insult ? 2 : 1), counter = Math.round((price + (10 - price) * (0.15 + rand() * 0.35)) * 10) / 10;
    setPatience(p);
    setLog(l => [...l, `US$ ${offer} M → ${insult ? '"Es una falta de respeto"' : '"Así no"'}. Contraoferta: US$ ${counter} M`]);
    if (p <= 0) { setOver(true); window.setTimeout(() => onDone({ score: 10, title: 'Se levantaron de la mesa', detail: `Lo vendían desde US$ ${price} M.` }), 900); }
  }
  return <div className={s.engine}>
    <div className={s.negotiate}>
      <div className={s.statCard}><span>Refuerzo · Lautaro Cáceres, 9 de 23 años</span><p>Presupuesto: US$ 10 M · Rumor: lo venden entre US$ {rumor[0]} M y US$ {rumor[1]} M</p>
        <div className={s.patience}>Paciencia del otro club: {Array.from({ length: 4 }, (_, i) => <b key={i} className={i < patience ? s.dotGood : s.dotBad} />)}</div></div>
      <label className={s.slider}>Tu oferta: <strong>US$ {offer.toFixed(1)} M</strong><input type="range" min={2} max={10} step={0.1} value={offer} onChange={e => setOffer(Number(e.target.value))} disabled={over} /></label>
      <button className={s.action} onClick={send} disabled={over}>Mandar oferta</button>
      <ul className={s.log}>{log.map((l, i) => <li key={i}>{l}</li>)}</ul>
    </div>
    {over && <Banner text={log[log.length - 1]?.includes('Aceptado') ? 'Trato hecho' : 'Sin acuerdo'} tone={log[log.length - 1]?.includes('Aceptado') ? 'good' : 'bad'} />}
  </div>;
}

export const OFFICE: Record<string, (p: MiniProps) => ReactNode> = {
  trivia: p => <Quiz {...p} set="trivia" />,
  adivina: p => <Quiz {...p} set="guess" />,
  pronostico: p => <Forecast {...p} />,
  memotest: p => <Memotest {...p} />,
  conferencia: p => <Conferencia {...p} />,
  plantel: p => <Plantel {...p} />,
  sopa: p => <Sopa {...p} />,
  ojeo: p => <Ojeo {...p} />,
  fichaje: p => <Fichaje {...p} />
};
