"use client";
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GoalScene, Player, TopPitch, TopPlayer } from './art';
import { Possession } from './attack';
import { Banner, Hud, TimerBar, clamp, pick, rand, readSecs, svgPoint, tune, useKeys, useRaf, useTimeout, type MiniProps } from './core';
import { Decision, type Step } from './decision';
import { KITS_DT, refereeKit } from './people';
import s from './juegos.module.css';

function Bench({ ctx, pose = 'point', referee = false }: { ctx: MiniProps['ctx']; pose?: 'point' | 'idle'; referee?: boolean }) {
  return <GoalScene crowdPulse tint={[ctx.us.kit.shirt, ctx.us.kit.second]} label="Banco de suplentes">
    {referee && <Player kit={refereeKit} look={{ skin: '#c98d60', hair: '#2a1a10', style: 'buzz', beard: false }} x={480} y={432} scale={1.55} facing="front" pose="point" />}
    {referee && <rect x={524} y={282} width={18} height={26} rx={2} fill="#ffd23f" transform="rotate(12 533 295)" />}
    <Player kit={KITS_DT} look={{ skin: '#d39a6a', hair: '#8f8f8f', style: 'short', beard: true }} x={300} y={440} scale={1.7} facing="front" pose={pose} />
  </GoalScene>;
}

/** 18 · Saque de arco: decidir salir corto o largo, y jugar esa opción. */
function SaqueArco(p: MiniProps) {
  const [choice, setChoice] = useState<'short' | 'long' | null>(null);
  const later = useTimeout();
  const [note, setNote] = useState('');
  if (choice === 'short') return <Possession props={p} rounds={4} done={(q, n) => { setNote(n); later(() => p.onDone({ score: q, title: q >= 50 ? 'Salida limpia desde el fondo' : 'Te presionaron y la perdiste', detail: `${n}.` }), 800); }} />;
  if (choice === 'long') return <LongBall {...p} />;
  return <div className={s.engine}>
    <div className={s.decision}><h4>Saque de arco. El rival presiona alto con tres delanteros.</h4><p>Corto: un rondo rápido entre tus defensores. Largo: un pelotazo al 9 que tiene que ganar de arriba.</p>
      <div className={s.options}>
        <button className={s.option} onClick={() => setChoice('short')}><b>1</b><span>Salir jugando corto<small>Seis pases rápidos a compañeros sin marca</small></span></button>
        <button className={s.option} onClick={() => setChoice('long')}><b>2</b><span>Reventarla al 9<small>Un pelotazo con barra de fuerza</small></span></button>
      </div></div>
    {note && <Banner text={note} />}
  </div>;
}
function LongBall({ ctx, skill, onDone }: MiniProps) {
  const [k, setK] = useState(0);
  const [bar, setBar] = useState(0);
  const [zone] = useState(() => 0.35 + rand() * 0.4);
  const [shot, setShot] = useState<number | null>(null);
  const t = useRef(0);
  const width = tune(skill, 0.07, 0.17);
  useRaf(dt => { t.current += dt; setBar(0.5 + 0.5 * Math.sin(t.current * tune(skill, 0.95, 0.45) * Math.PI * 2)); }, shot === null);
  useRaf(dt => setK(v => Math.min(1, v + dt * 1.4)), shot !== null && k < 1);
  useEffect(() => { if (shot !== null && k >= 1) { const id = window.setTimeout(() => onDone({ score: shot, title: shot >= 50 ? 'La bajó el 9' : 'Pelotazo regalado' }), 500); return () => window.clearTimeout(id); } }, [k, shot, onDone]);
  function stop() { if (shot === null) setShot(Math.round(clamp(100 - Math.abs(bar - zone) / (width * 2.2) * 100, 0, 100))); }
  useKeys({ Space: stop, Enter: stop }, shot === null);
  return <div className={s.engine}>
    <TopPitch>
      <TopPlayer kit={ctx.us.keeperKit} look={ctx.keeper.look} x={60} y={230} label={`${ctx.keeper.number}`} />
      <TopPlayer kit={ctx.us.kit} look={ctx.mates[3].look} x={560} y={220} label={`${ctx.mates[3].number}`} pulse={shot === null} />
      <TopPlayer kit={ctx.them.kit} look={ctx.rivals[2].look} x={590} y={250} angle={180} label="" />
      <circle cx={60 + 500 * k} cy={230 - Math.sin(Math.PI * k) * 140} r={9 + Math.sin(Math.PI * k) * 6} fill="#fbfbf6" stroke="#5b625b" />
    </TopPitch>
    {shot === null && <><div className={s.meter}><div className={s.meterLabel}><span>Fuerza del pelotazo</span><small>Frená en la franja lima</small></div><div className={s.meterTrack}><i className={s.meterSweet} style={{ left: `${(zone - width / 2) * 100}%`, width: `${width * 100}%` }} /><b className={s.meterCursor} style={{ left: `${bar * 100}%` }} /></div></div><button className={s.action} onPointerDown={stop}>¡Pelotazo!</button></>}
  </div>;
}

/** 39 · Cambio en caliente: sacar al más cansado antes de que se acabe el tiempo. */
function CambioCaliente({ ctx, skill, onDone }: MiniProps) {
  const [rows] = useState(() => {
    const ps = ctx.mates.filter(m => m.position !== 'GK').slice(0, 3);
    const tired = [92, 64, 41].map(v => v - Math.floor(rand() * 8));
    return ps.map((m, i) => ({ m, tired: tired[i] }));
  });
  const steps: Step[] = [{ prompt: 'Minuto 60. Tres jugadores con fatiga. ¿A quién sacás?', timer: 10, art: <Bench ctx={ctx} />,
    options: rows.map(r => ({ label: `${r.m.name} (cansancio ${r.tired}%)`, hint: r.m.position === 'DEF' ? 'Defensor' : r.m.position === 'MID' ? 'Volante' : 'Delantero', q: r.tired > 85 ? 0.95 : r.tired > 55 ? 0.45 : 0.12, good: 'El que entró le dio aire al equipo.', bad: r.tired > 85 ? 'Entró frío y no hizo pie.' : 'El que seguía en cancha no daba más.' })) }];
  return <Decision steps={steps} skill={skill} onDone={onDone} />;
}

/** 40 · Charla del entretiempo: el mejor tono depende del marcador. */
function Charla({ ctx, skill, onDone }: MiniProps) {
  const sc = ctx.score ?? { us: 0, them: 0 }, diff = sc.us - sc.them;
  const tones: Step = { prompt: `Entretiempo · ${ctx.us.name} ${sc.us} - ${sc.them} ${ctx.them.name}. ¿Qué tono usás?`, art: <Bench ctx={ctx} pose="idle" />, options: [
    { label: 'Exigir: "Así no se juega acá"', q: diff < 0 ? 0.85 : diff === 0 ? 0.55 : 0.3, good: 'El equipo salió mordiendo.', bad: 'Algunos bajaron la cabeza.' },
    { label: 'Calmar: "Vamos bien, sigamos así"', q: diff > 0 ? 0.85 : diff === 0 ? 0.5 : 0.25, good: 'Salieron tranquilos y ordenados.', bad: 'Salieron demasiado tranquilos.' },
    { label: 'Motivar: "Este partido lo gana la gente"', q: diff === 0 ? 0.85 : 0.55, good: 'Equipo y tribuna, una sola cosa.', bad: 'Mucha emoción, poca idea.' }
  ] };
  const plan: Step = { prompt: 'Y en lo táctico, ¿qué ajustás?', options: [
    { label: 'Adelantar las líneas diez metros', q: diff < 0 ? 0.8 : 0.4, good: 'Recuperaron más arriba.', bad: 'Quedaron espacios atrás.' },
    { label: 'Cerrar el medio y salir de contra', q: diff > 0 ? 0.8 : 0.45, good: 'El rival no encontró huecos.', bad: 'Les cedieron demasiado la pelota.' },
    { label: 'Mantener el plan', q: 0.5, good: 'El plan funcionó.', bad: 'Pasó lo mismo que en el primer tiempo.' }
  ] };
  return <Decision steps={[tones, plan]} skill={skill} onDone={onDone} />;
}

/** 42 · Leer el partido: estadísticas distintas en cada partido, con una respuesta correcta. */
const READS: { stats: string; right: string; wrong: [string, string] }[] = [
  { stats: 'Posesión 61% · Centros 14 · Rematadores en el área por centro: 0,8', right: 'Falta gente en el área cuando llega el centro', wrong: ['Hay que tener más la pelota', 'La defensa está floja'] },
  { stats: 'Pelotas perdidas en salida: 11 · Goles en contra tras error: 1 · Presión rival alta', right: 'Nos presionan la salida: hay que jugar más largo', wrong: ['Falta gente en el área', 'Hay que cerrar las bandas'] },
  { stats: 'Ataques rivales por la derecha: 9 de 12 · Nuestro lateral izquierdo ganó 1 de 6 duelos', right: 'Nos atacan por nuestra izquierda: hay que doblar la marca', wrong: ['Hay que adelantar las líneas', 'Falta un 9 de área'] },
  { stats: 'Remates nuestros: 9 · Al arco: 1 · Distancia promedio: 28 metros', right: 'Rematamos de muy lejos: hay que pisar el área', wrong: ['La defensa está floja', 'Hay que tener más la pelota'] },
  { stats: 'Faltas recibidas en tres cuartos: 7 · Tiros libres aprovechados: 0', right: 'Hay que trabajar mejor las pelotas paradas', wrong: ['Hay que presionar más arriba', 'Falta gente en el área'] },
  { stats: 'Posesión 38% · Recuperaciones en campo rival: 12 · Contras terminadas: 2', right: 'Recuperamos bien pero definimos mal las contras', wrong: ['Hay que tener más la pelota', 'Hay que meter otro central'] }
];
function LeerPartido({ ctx, skill, onDone }: MiniProps) {
  const [r] = useState(() => pick(READS));
  return <Decision skill={skill} onDone={onDone} steps={[{ prompt: 'Final del primer tiempo. ¿Qué está fallando?', context: r.stats, art: <Bench ctx={ctx} pose="idle" />, options: [
    { label: r.right, q: 0.92, good: 'Lo viste antes que nadie y lo corregiste.', bad: 'Lo viste bien, pero no alcanzó.' },
    { label: r.wrong[0], q: 0.2, good: 'Mejoró un poco, de casualidad.', bad: 'El problema era otro.' },
    { label: r.wrong[1], q: 0.2, good: 'Algo se acomodó.', bad: 'No era eso.' }
  ] }]} />;
}

const RIVAL_READS: { clues: string; right: string; wrong: [string, string] }[] = [
  { clues: 'Juegan con tres centrales · sus laterales suben mucho · su 5 es lento para girar', right: 'Atacar la espalda de los laterales', wrong: ['Juego directo al 9', 'Esperar atrás todo el partido'] },
  { clues: 'Presionan muy alto · su arquero sale poco · sus centrales son lentos', right: 'Pelotazos a la espalda de la defensa', wrong: ['Salir jugando corto siempre', 'Centros llovidos'] },
  { clues: 'Se cierran con dos líneas de cuatro · son peligrosos de contra · ceden la pelota', right: 'Paciencia, amplitud y cuidar la contra', wrong: ['Presión alta con todos', 'Pelotazos al área desde el minuto 1'] },
  { clues: 'Su figura es el 10 · todo pasa por él · le cuesta defender', right: 'Marca personal al 10 y atacar por su zona', wrong: ['Ignorarlo y jugar nuestro partido', 'Adelantar la línea y dejarle espacio'] }
];
function LecturaRival({ ctx, skill, onDone }: MiniProps) {
  const [r] = useState(() => pick(RIVAL_READS));
  return <Decision skill={skill} onDone={onDone} steps={[{ prompt: `¿Cómo le jugás a ${ctx.them.name}?`, context: `Pistas: ${r.clues}`, art: <Bench ctx={ctx} />, options: [
    { label: r.right, q: 0.9, good: 'El plan les hizo un daño enorme.', bad: 'Buena idea, mala ejecución.' },
    { label: r.wrong[0], q: 0.3, good: 'Salió de casualidad.', bad: 'No era por ahí.' },
    { label: r.wrong[1], q: 0.15, good: 'Aguantaron de milagro.', bad: 'Les diste lo que querían.' }
  ] }]} />;
}

function Arbitro({ ctx, skill, onDone }: MiniProps) {
  return <Decision skill={skill} onDone={onDone} steps={[{ prompt: 'Te cobran una falta dudosa en tu contra. El árbitro se acerca.', timer: 6, art: <Bench ctx={ctx} referee />, options: [
    { label: 'Protestar fuerte', q: 0.15, good: 'Se asustó y fue a revisar.', bad: 'Amarilla para vos y la falta sigue.' },
    { label: 'Pedir que revise con calma', q: 0.75, good: 'Lo revisó y lo anuló.', bad: 'La confirmó, pero quedó buena relación.' },
    { label: 'Callarte y arengar al equipo', q: 0.6, good: 'El equipo se agrandó.', bad: 'El rival aprovechó el envión.' }
  ] }]} />;
}

/** 43 · Cambio de esquema: arrastrar fichas de 4-4-2 a 4-3-3. */
const FROM = [[220, 90], [220, 180], [220, 280], [220, 370], [360, 90], [360, 180], [360, 280], [360, 370], [500, 170], [500, 290]];
const TO = [[220, 90], [220, 180], [220, 280], [220, 370], [360, 180], [360, 280], [300, 230], [500, 100], [500, 230], [500, 360]];
function Esquema({ ctx, skill, onDone }: MiniProps) {
  const limit = readSecs(skill, 8, 15), snap = tune(skill, 30, 62);
  const [pos, setPos] = useState(FROM.map(([x, y]) => ({ x, y })));
  const [drag, setDrag] = useState<number | null>(null);
  const [left, setLeft] = useState(limit);
  const [over, setOver] = useState(false);
  const clock = useRef(limit);
  const filled = TO.filter(([x, y]) => pos.some(p => p.x === x && p.y === y)).length;
  function end(won: boolean) { if (over) return; setOver(true); onDone({ score: won ? Math.round(60 + 40 * (clock.current / limit)) : Math.round((filled / TO.length) * 50), title: won ? '¡4-3-3 armado a tiempo!' : 'No llegaste a acomodar a todos' }); }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) end(false); }, !over);
  function down(e: React.PointerEvent<SVGSVGElement>) { if (over) return; const p = svgPoint(e); const i = pos.findIndex(q => Math.hypot(q.x - p.x, q.y - p.y) < 30); if (i >= 0) { setDrag(i); e.currentTarget.setPointerCapture(e.pointerId); } }
  function move(e: React.PointerEvent<SVGSVGElement>) { if (drag === null) return; const p = svgPoint(e); setPos(ps => ps.map((q, i) => (i === drag ? p : q))); }
  function up() {
    if (drag === null) return;
    const p = pos[drag];
    const near = TO.filter(([x, y]) => !pos.some((q, i) => i !== drag && q.x === x && q.y === y)).map(([x, y]) => ({ x, y, d: Math.hypot(x - p.x, y - p.y) })).sort((a, b) => a.d - b.d)[0];
    const np = pos.map((q, i) => (i === drag ? (near && near.d < snap ? { x: near.x, y: near.y } : { x: FROM[drag][0], y: FROM[drag][1] }) : q));
    setPos(np); setDrag(null);
    if (TO.every(([x, y]) => np.some(q => q.x === x && q.y === y))) end(true);
  }
  return <div className={s.engine}>
    <Hud><TimerBar left={left} total={limit} /><span>De 4-4-2 a 4-3-3 · {filled}/{TO.length}</span></Hud>
    <div className={s.swipeLayer}><TopPitch onPointerDown={down} onPointerMove={move} onPointerUp={up} className={s.grab}>
      {TO.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={20} fill="none" stroke="#d3ef6a" strokeWidth={2} strokeDasharray="5 5" opacity={0.7} />)}
      <TopPlayer kit={ctx.us.keeperKit} look={ctx.keeper.look} x={90} y={230} r={14} label={`${ctx.keeper.number}`} />
      {pos.map((p, i) => { const m = ctx.mates[i % ctx.mates.length]; return <TopPlayer key={i} kit={ctx.us.kit} look={m.look} x={p.x} y={p.y} r={14} label={`${m.number}`} active={drag === i} />; })}
    </TopPitch></div>
    <p className={s.note}>Arrastrá las fichas a los círculos punteados.</p>
  </div>;
}

/** 54 · Simon táctico, con tiempo límite para cada toque. */
const PADS = [{ label: 'Presionar', color: '#d3ef6a' }, { label: 'Aguantar', color: '#6ec6ff' }, { label: 'Por izquierda', color: '#ffb24a' }, { label: 'Por derecha', color: '#ff7aa8' }];
function Simon({ skill, onDone }: MiniProps) {
  const [seq, setSeq] = useState<number[]>(() => Array.from({ length: 3 }, () => Math.floor(rand() * 4)));
  const [show, setShow] = useState(0);
  const [lit, setLit] = useState<number | null>(null);
  const [input, setInput] = useState<number[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const step = readSecs(skill, 420, 780), perPress = readSecs(skill, 1.1, 2.2);
  const [left, setLeft] = useState(perPress);
  const clock = useRef(perPress);
  const later = useTimeout();
  useEffect(() => {
    if (show >= seq.length) return;
    const on = window.setTimeout(() => setLit(seq[show]), 260), off = window.setTimeout(() => { setLit(null); setShow(v => v + 1); }, 260 + step);
    return () => { window.clearTimeout(on); window.clearTimeout(off); };
  }, [show, seq, step]);
  const listening = show >= seq.length && msg === null;
  function fail(text: string) { setMsg(text); later(() => onDone({ score: Math.round(((seq.length - 3) / 3) * 100), title: `Memoria hasta ${seq.length - 1} indicaciones`, detail: text }), 900); }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) fail('Te quedaste sin tiempo para la indicación'); }, listening);
  function tap(p: number) {
    if (!listening) return;
    setLit(p); later(() => setLit(null), 150);
    const next = [...input, p];
    if (seq[next.length - 1] !== p) return fail('Se desordenó el equipo');
    clock.current = perPress; setLeft(perPress);
    setInput(next);
    if (next.length === seq.length) {
      if (seq.length >= 6) { setMsg('¡Equipo perfecto!'); later(() => onDone({ score: 100, title: 'Repetiste las 6 indicaciones' }), 800); return; }
      setMsg('¡Bien! Una más');
      later(() => { setSeq(sq => [...sq, Math.floor(rand() * 4)]); setInput([]); setShow(0); setMsg(null); clock.current = perPress; setLeft(perPress); }, 750);
    }
  }
  useKeys({ '1': () => tap(0), '2': () => tap(1), '3': () => tap(2), '4': () => tap(3) }, listening);
  return <div className={s.engine}>
    <Hud><span>Secuencia de {seq.length}</span>{listening ? <TimerBar left={left} total={perPress} /> : <span>Mirá las indicaciones…</span>}</Hud>
    <div className={s.simon}>{PADS.map((p, i) => <button key={p.label} className={s.simonPad} style={{ background: p.color, opacity: lit === i ? 1 : 0.32, transform: lit === i ? 'scale(1.04)' : undefined }} onPointerDown={() => tap(i)}><b>{i + 1}</b>{p.label}</button>)}</div>
    {msg && <Banner text={msg} tone={msg.startsWith('¡') ? 'good' : 'bad'} />}
  </div>;
}

/** 61 · Canto de la hinchada, estilo Guitar Hero: cuatro carriles, notas que bajan y tocar de más resta. */
const LANE_KEYS = ['d', 'f', 'j', 'k'];
const LANE_COLORS = ['#d3ef6a', '#6ec6ff', '#ffb24a', '#ff7aa8'];
function Canto({ skill, onDone }: MiniProps) {
  const [notes] = useState(() => {
    const bpm = 92, spb = 60 / bpm, list: { lane: number; at: number }[] = [];
    let beat = 4;
    while (list.length < 26) { list.push({ lane: Math.floor(rand() * 4), at: beat * spb }); if (rand() < 0.25 && list.length < 26) list.push({ lane: Math.floor(rand() * 4), at: beat * spb + spb / 2 }); beat++; }
    return list;
  });
  const window_ = tune(skill, 0.1, 0.18), fall = 2.4;
  const [t, setT] = useState(0);
  const [hit, setHit] = useState<Set<number>>(() => new Set());
  const [combo, setCombo] = useState(0);
  const [misses, setMisses] = useState(0);
  const [flash, setFlash] = useState<number | null>(null);
  const reported = useRef(false), tRef = useRef(0);
  const end = notes[notes.length - 1].at + 1.2;
  useRaf(dt => { tRef.current += dt; setT(tRef.current); }, t < end);
  useEffect(() => {
    if (t < end || reported.current) return;
    reported.current = true;
    const ok = hit.size, accuracy = ok / (notes.length + misses * 0.5);
    onDone({ score: Math.round(clamp(accuracy, 0, 1) * 100), title: `${ok} de ${notes.length} bombos a tiempo`, detail: `${misses} toques de más o fuera de tiempo. Margen de ±${Math.round(window_ * 1000)} ms.` });
  }, [t, end, hit, misses, notes.length, window_, onDone]);
  function press(lane: number) {
    setFlash(lane); window.setTimeout(() => setFlash(f => (f === lane ? null : f)), 110);
    const now = tRef.current;
    const idx = notes.findIndex((n, i) => n.lane === lane && !hit.has(i) && Math.abs(n.at - now) <= window_);
    if (idx < 0) { setMisses(m => m + 1); setCombo(0); return; }
    setHit(prev => new Set(prev).add(idx)); setCombo(c => c + 1);
  }
  useKeys(Object.fromEntries(LANE_KEYS.map((k, i) => [k, () => press(i)])), t < end);
  const H = 340, hitY = H - 49;
  return <div className={s.engine}>
    <Hud><span>Tocá cada nota cuando llega al aro de su carril (teclas D F J K o tocando el carril)</span><span>Errores: {misses}</span></Hud>
    <div className={s.lanes}>
      {[0, 1, 2, 3].map(l => <div key={l} className={s.lane} onPointerDown={e => { e.preventDefault(); press(l); }}>
        <div className={`${s.laneHit} ${flash === l ? s.laneFlash : ''}`} />
        {notes.map((n, i) => {
          if (n.lane !== l || hit.has(i)) return null;
          const y = hitY - ((n.at - t) / fall) * hitY;
          if (y < -30 || y > H + 10) return null;
          return <div key={i} className={s.gnote} style={{ top: y - 11, background: LANE_COLORS[l], color: LANE_COLORS[l], opacity: n.at < t - window_ ? 0.35 : 1 }} />;
        })}
        <span>{LANE_KEYS[l].toUpperCase()}</span>
      </div>)}
      {combo > 2 && <div className={s.combo}>×{combo}</div>}
    </div>
  </div>;
}

/** 66 · Calma los nervios: mantener la aguja en la zona de calma. */
function Calma({ skill, onDone }: MiniProps) {
  const total = 8, drift = tune(skill, 1.7, 0.55), band = tune(skill, 13, 22);
  const [st, setSt] = useState({ t: 0, a: 0, v: 0, inside: 0, done: false });
  const push = useRef(0), reported = useRef(false);
  useRaf(dt => setSt(prev => {
    if (prev.done) return prev;
    const noise = (Math.sin(prev.t * 2.3) + Math.sin(prev.t * 5.1 + 1) * 0.6) * drift * 60;
    const v = clamp(prev.v + (noise + push.current * 170 - prev.a * 0.4) * dt, -120, 120) * 0.985, a = clamp(prev.a + v * dt, -80, 80), t = prev.t + dt;
    return { t, a, v, inside: prev.inside + (Math.abs(a) < band ? dt : 0), done: t >= total };
  }), !st.done);
  useEffect(() => { if (!st.done || reported.current) return; reported.current = true; const q = Math.round((st.inside / total) * 100); onDone({ score: q, title: `Pulso firme el ${q}% del tiempo` }); }, [st.done, st.inside, onDone]);
  useEffect(() => {
    const d = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') push.current = -1; if (e.key === 'ArrowRight') push.current = 1; };
    const u = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') push.current = 0; };
    window.addEventListener('keydown', d); window.addEventListener('keyup', u);
    return () => { window.removeEventListener('keydown', d); window.removeEventListener('keyup', u); };
  }, []);
  function setPush(d: number) { push.current = d; }
  const ok = Math.abs(st.a) < band, rad = (d: number) => (d * Math.PI) / 180;
  return <div className={s.engine}>
    <Hud><TimerBar left={total - st.t} total={total} /><span>Calma: {Math.round((st.inside / total) * 100)}%</span></Hud>
    <svg viewBox="0 0 800 400" className={s.scene} role="img" aria-label="Medidor de nervios">
      <rect width="800" height="400" fill="#0f1a14" />
      <circle cx={400} cy={330} r={250} fill="none" stroke="#344138" strokeWidth={40} strokeDasharray="785 2000" transform="rotate(180 400 330)" />
      <path d={`M${400 + Math.sin(-rad(band)) * 250},${330 - Math.cos(rad(band)) * 250} A250,250 0 0,1 ${400 + Math.sin(rad(band)) * 250},${330 - Math.cos(rad(band)) * 250}`} fill="none" stroke="#d3ef6a" strokeWidth={40} opacity={0.75} />
      <g transform={`rotate(${st.a} 400 330)`}><path d="M396,330 L400,95 L404,330 Z" fill={ok ? '#f2f0df' : '#ff7a59'} /><circle cx={400} cy={330} r={16} fill="#f2f0df" /></g>
      <text x={400} y={385} textAnchor="middle" fontSize={16} fill={ok ? '#d3ef6a' : '#ff7a59'} fontWeight={700}>{ok ? 'Respirá… venís bien' : '¡Se te va!'}</text>
    </svg>
    <div className={s.choiceRow}>
      <button className={s.choice} onPointerDown={() => setPush(-1)} onPointerUp={() => setPush(0)} onPointerLeave={() => setPush(0)}><span>←</span>Mantener para corregir</button>
      <button className={s.choice} onPointerDown={() => setPush(1)} onPointerUp={() => setPush(0)} onPointerLeave={() => setPush(0)}><span>→</span>Mantener para corregir</button>
    </div>
  </div>;
}

export const MANAGER: Record<string, (p: MiniProps) => ReactNode> = {
  'saque-arco': p => <SaqueArco {...p} />,
  'cambio-caliente': p => <CambioCaliente {...p} />,
  charla: p => <Charla {...p} />,
  'leer-partido': p => <LeerPartido {...p} />,
  esquema: p => <Esquema {...p} />,
  arbitro: p => <Arbitro {...p} />,
  'lectura-rival': p => <LecturaRival {...p} />,
  simon: p => <Simon {...p} />,
  canto: p => <Canto {...p} />,
  calma: p => <Calma {...p} />
};
export { Bench };
