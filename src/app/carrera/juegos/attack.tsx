"use client";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Ball, GoalScene, Player, TopPitch, TopPlayer } from './art';
import { Banner, DirectionPicker, Hud, Meter, TIME, TimerBar, clamp, precisionFromError, rand, secs, shuffled, svgPoint, tune, useKeys, useRaf, useTimeout, type Direction, type MiniProps, type Person } from './core';
import { surname } from './kits';
import s from './juegos.module.css';

const DX: Record<Direction, number> = { left: -95, center: 0, right: 95 };
const randomZone = () => 0.3 + Math.random() * 0.5;
const randomDir = (): Direction => (['left', 'center', 'right'] as Direction[])[Math.floor(Math.random() * 3)];

/** Arco con el arquero rival y nuestro jugador de espaldas: base de los juegos de remate. */
function ShotView({ ctx, children, shake = 0, pose = 'idle', shooterX = 370, showShooter = true, crowd = false }: { ctx: MiniProps['ctx']; children?: ReactNode; shake?: number; pose?: 'idle' | 'run' | 'kick'; shooterX?: number; showShooter?: boolean; crowd?: boolean }) {
  return <GoalScene shake={shake} crowdPulse={crowd} tint={[ctx.us.kit.shirt, ctx.us.kit.second]}>
    <Player kit={ctx.them.keeperKit} look={ctx.rivalKeeper.look} number={ctx.rivalKeeper.number} pose="ready" x={400} y={266} scale={1.15} facing="front" keeper />
    {children}
    {showShooter && <Player kit={ctx.us.kit} look={ctx.player.look} number={ctx.player.number} name={surname(ctx.player.name)} pose={pose} x={shooterX} y={455} scale={1.4} facing="back" />}
  </GoalScene>;
}

/** Envuelve un armado: primero el juego, después la definición. */
function BuildUp({ props, title, children }: { props: MiniProps; title: string; children: (done: (quality: number, note: string) => void) => ReactNode }) {
  const [quality, setQuality] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const later = useTimeout();
  if (quality !== null) return <AimShot {...props} quality={quality} title={title} />;
  return <>{children((q, n) => { setNote(n); later(() => setQuality(q), 900); })}{note && <Banner text={note} tone={note.startsWith('¡') ? 'good' : 'bad'} />}</>;
}

// --- Timing: anillo que se cierra (timing, volea, cabeza, pase filtrado, caño, pared) ---------------
/**
 * Anillo de timing. `active` en falso lo congela (por ejemplo, mientras se elige palo) y
 * `lead` deja unos segundos el anillo quieto con "¡Preparate!" para que nadie se lo pierda.
 */
export function useRing(skill: number, beats = 1, onBeat?: (precision: number, ok: boolean, beat: number) => void, active = true, lead = 0) {
  const duration = secs(skill, 0.95, 1.7), tol = tune(skill, 0.055, 0.15);
  const start = -lead / duration;
  const [p, setP] = useState(start);
  const [beat, setBeat] = useState(0);
  const [status, setStatus] = useState<'run' | 'hit' | 'early' | 'late'>('run');
  const pRef = useRef(start), locked = useRef(false);
  const later = useTimeout();
  function register(at: number, st: 'hit' | 'early' | 'late') {
    if (locked.current) return;
    locked.current = true;
    setStatus(st);
    const precision = st === 'hit' ? precisionFromError(at - 1, tol * 2.2) : 0;
    onBeat?.(precision, st === 'hit', beat);
    if (st === 'hit' && beat + 1 < beats) later(() => { pRef.current = 0; setP(0); setBeat(b => b + 1); setStatus('run'); locked.current = false; }, 600);
  }
  useRaf(dt => {
    if (locked.current) return;
    pRef.current = Math.min(1.45, pRef.current + dt / duration);
    setP(pRef.current);
    if (pRef.current >= 1.45) register(1.45, 'late');
  }, status === 'run' && active);
  function tap() {
    if (!active || status !== 'run' || locked.current) return;
    const at = pRef.current;
    // Tocar durante el "¡Preparate!" no cuenta como intento.
    if (at < 0) return;
    register(at, at < 1 - tol * 2.2 ? 'early' : at > 1 + tol * 2.2 ? 'late' : 'hit');
  }
  const waiting = p < 0;
  const ring = (cx: number, cy: number, base = 22) => status === 'run' && <g transform={`translate(${cx},${cy})`} pointerEvents="none">
    <circle r={base} fill="#d3ef6a" opacity={0.1} />
    <circle r={base} fill="none" stroke="#f2f0df" strokeWidth={3} strokeDasharray="5 4" opacity={0.95} />
    <circle r={Math.max(2, base * (2.9 - 1.9 * clamp(p, 0, 1.45)))} fill="none" stroke={Math.abs(p - 1) < tol ? '#d3ef6a' : '#ffb24a'} strokeWidth={Math.max(4, base / 5)} />
    {waiting && <text y={-base * 3.1} textAnchor="middle" fontSize={22} fontWeight={900} fill="#f2f0df" stroke="#0b120e" strokeWidth={4} paintOrder="stroke">¡Preparate!</text>}
  </g>;
  return { p: Math.max(0, p), beat, status, tap, ring, waiting };
}

/** Puntos del arco (coordenadas de la escena) a los que apunta cada palo. */
export const AIM: Record<Direction, { x: number; y: number }> = { left: { x: 302, y: 182 }, center: { x: 400, y: 166 }, right: { x: 498, y: 182 } };

/** Zonas del arco que se pueden tocar para elegir palo. */
function GoalZones({ onPick, picked }: { onPick: (d: Direction) => void; picked: Direction | null }) {
  const X: Record<Direction, number> = { left: 252, center: 352, right: 452 };
  return <>{(['left', 'center', 'right'] as Direction[]).map(d => <g key={d} onPointerDown={e => { e.stopPropagation(); onPick(d); }} style={{ cursor: 'pointer' }}>
    <rect x={X[d]} y={136} width={96} height={122} rx={4} fill="#d3ef6a" opacity={picked === d ? 0.28 : 0.07} stroke="#d3ef6a" strokeOpacity={0.45} strokeDasharray="6 6" />
    <text x={X[d] + 48} y={204} textAnchor="middle" fontSize={26} fontWeight={900} fill="#f2f0df" opacity={0.75}>{d === 'left' ? '←' : d === 'right' ? '→' : '↑'}</text>
  </g>)}</>;
}

/**
 * Remate con precisión: elegís palo y le pegás cuando el anillo se cierra sobre ese palo.
 * Si viene de un armado, la calidad de la jugada agranda la ventana y suma a la precisión.
 */
function AimShot({ ctx, skill, onDone, quality, title }: MiniProps & { quality?: number; title?: string }) {
  const [dir, setDir] = useState<Direction | null>(null);
  const [shot, setShot] = useState<{ precision: number; ok: boolean } | null>(null);
  const later = useTimeout();
  const eased = quality === undefined ? skill : clamp(skill + (quality - 50) / 160, 0, 1);
  const r = useRing(eased, 1, (precision, ok) => {
    const timing = ok ? precision : 12;
    const final = quality === undefined ? timing : Math.round(timing * 0.65 + quality * 0.35);
    setShot({ precision: final, ok });
    later(() => onDone({
      score: final, direction: dir ?? 'center', precision: final,
      title: title ?? (ok ? 'Le pegaste justo' : 'Le pegaste mal'),
      detail: ok ? `Precisión ${final}/100.` : 'El timing no acompañó: le pegaste antes o después del momento justo.'
    }), 1000);
  }, dir !== null, 0.9);
  useKeys({ Space: r.tap, Enter: r.tap }, dir !== null && !shot);
  const target = dir ? AIM[dir] : null;
  return <div className={s.engine}>
    <Hud><span>{!dir ? '1 · Elegí a qué palo patear' : shot ? (shot.ok ? `¡Le pegaste! Precisión ${shot.precision}/100` : 'Le pegaste mal') : '2 · Tocá cuando el anillo naranja se ponga lima sobre el círculo'}</span>{quality !== undefined && <span>Jugada {quality}/100</span>}</Hud>
    <div className={s.tapLayer} onPointerDown={e => { if (!dir) return; e.preventDefault(); r.tap(); }}>
      <ShotView ctx={ctx} pose={shot ? 'kick' : dir && !r.waiting ? 'run' : 'idle'} shooterX={dir && !shot ? 340 + 30 * clamp(r.p, 0, 1) : 370}>
        {!dir && <GoalZones onPick={setDir} picked={dir} />}
        {target && !shot && <path d={`M400,410 L${target.x},${target.y}`} stroke="#f2f0df" strokeWidth={2} strokeDasharray="4 8" opacity={0.35} />}
        <Ball x={shot ? target!.x : 400} y={shot ? target!.y + (shot.ok ? 0 : -60) : 412} r={shot ? 6 : 9.5} spin={!!shot} />
        {target && r.ring(target.x, target.y, 34)}
      </ShotView>
    </div>
    {!dir ? <DirectionPicker onPick={setDir} /> : !shot && <button className={s.action} onPointerDown={e => { e.stopPropagation(); r.tap(); }}>¡Patear!</button>}
  </div>;
}

function RingShot({ ctx, skill, onDone, scene }: MiniProps & { scene: 'strike' | 'volley' | 'header' }) {
  const [ringDir] = useState<Direction>(randomDir);
  const r = useRing(skill, 1, (precision, ok) => {
    // Se deja ver el golpe un instante antes de pasar al remate.
    window.setTimeout(() => onDone({ score: precision, direction: ringDir, precision: ok ? precision : 12, title: ok ? (scene === 'header' ? 'Cabezazo bien conectado' : 'Volea limpia') : 'Le pegaste mal', detail: ok ? `Timing con ${precision}/100.` : 'El timing no acompañó.' }), 800);
  }, scene !== 'strike', 0.9);
  useKeys({ Space: r.tap, Enter: r.tap }, scene !== 'strike');
  if (scene === 'strike') return <AimShot ctx={ctx} skill={skill} config={{}} onDone={onDone} />;
  const ax = 400 + DX[ringDir], ay = scene === 'header' ? 300 : 380;
  const q = clamp(r.p, 0, 1);
  const incoming = scene === 'volley' ? { x: ax - 200 * (1 - q), y: ay - 220 * Math.sin((1 - q) * Math.PI * 0.6) } : { x: 40 + (ax - 40) * q, y: ay - 140 * Math.sin(q * Math.PI) };
  return <div className={s.engine}>
    <Hud><span>{r.status === 'hit' ? '¡Bien conectada!' : r.status === 'run' ? 'Tocá cuando el anillo naranja se ponga lima sobre el círculo' : 'Le pegaste mal'}</span></Hud>
    <div className={s.tapLayer} onPointerDown={e => { e.preventDefault(); r.tap(); }}>
      <ShotView ctx={ctx} showShooter={false}>
        <Player kit={ctx.us.kit} look={ctx.player.look} number={ctx.player.number} name={surname(ctx.player.name)} pose={r.status === 'run' ? 'run' : scene === 'header' ? 'header' : 'kick'} x={ax - (scene === 'volley' ? 16 : 0)} y={scene === 'header' ? 405 : 455} scale={scene === 'header' ? 1.2 : 1.4} facing="back" />
        <Ball x={incoming.x} y={incoming.y} r={8.5} />
        {r.ring(ax, ay, 30)}
      </ShotView>
    </div>
    <button className={s.action} onPointerDown={e => { e.stopPropagation(); r.tap(); }}>¡Ahora!</button>
  </div>;
}

// --- Barra (tiro libre, penal decisivo, clásico, pateador, cambio de frente) ----------------------
function useMeter(skill: number, opts: { hard?: boolean; pressure?: boolean; power?: boolean } = {}) {
  const [zone, setZone] = useState(randomZone);
  const [bar, setBar] = useState(0);
  const t = useRef(0);
  const width = tune(skill, 0.055, 0.16) * (opts.hard ? 0.72 : 1) * (opts.power ? 0.78 : 1);
  const speed = tune(skill, 1.6, 0.68) / TIME * (opts.hard ? 1.2 : 1) * (opts.power ? 1.3 : 1);
  const tremble = (opts.pressure ? tune(skill, 0.07, 0.012) : 0) + (opts.hard ? 0.02 : 0);
  const [running, setRunning] = useState(true);
  useRaf(dt => {
    t.current += dt;
    setBar(clamp(0.5 + 0.5 * Math.sin(t.current * speed * Math.PI * 2) + Math.sin(t.current * 17) * tremble, 0, 1));
  }, running);
  return {
    zone, bar, width, running,
    stop: () => { setRunning(false); return precisionFromError(bar - zone, width * 2.2); },
    reset: () => { setZone(randomZone()); setRunning(true); }
  };
}

type ShotType = 'placed' | 'power' | 'chip';
function MeterShot({ ctx, skill, onDone, freeKick = false, pressure = false, hard = false, chooseType = false, timer = 0, kicker }: MiniProps & { freeKick?: boolean; pressure?: boolean; hard?: boolean; chooseType?: boolean; timer?: number; kicker?: Person }) {
  const [type, setType] = useState<ShotType | null>(chooseType ? null : 'placed');
  const [dir, setDir] = useState<Direction | null>(null);
  const [step, setStep] = useState(0);
  const first = useRef(0), sent = useRef(false);
  const [fired, setFired] = useState(false);
  const m = useMeter(skill, { hard, pressure, power: type === 'power' });
  const [left, setLeft] = useState(timer);
  const clock = useRef(timer);
  function send(direction: Direction, precision: number, late = false) {
    if (sent.current) return;
    sent.current = true; setFired(true);
    const bonus = type === 'power' ? 10 : type === 'chip' ? 4 : 0;
    const p = Math.round(clamp(precision + (precision > 30 ? bonus : 0), 0, 100));
    onDone({ score: p, direction, precision: p, title: late ? 'Remate apurado' : freeKick ? 'Tiro libre' : 'Remate', detail: late ? 'Se te acabó el tiempo.' : `${type === 'chip' ? 'Picada' : type === 'power' ? 'Fuerte' : 'Colocada'} con ${p}/100 de precisión.` });
  }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) send(dir ?? randomDir(), 15, true); }, timer > 0 && !fired);
  function stop() {
    if (!dir || !type) return;
    const p = m.stop();
    if (freeKick && step === 0) { first.current = p; setStep(1); m.reset(); return; }
    send(dir, freeKick ? (first.current + p) / 2 : p);
  }
  useKeys({ Space: stop, Enter: stop }, !!dir && !!type);
  const shooter = kicker ?? ctx.player;
  return <div className={s.engine}>
    <Hud>
      <span>{kicker ? `Patea ${kicker.name}` : pressure ? 'La tribuna no respira' : 'Remate'}</span>
      {timer > 0 && <TimerBar left={left} total={timer} />}
    </Hud>
    <GoalScene shake={pressure && dir ? tune(skill, 5, 1.2) : 0} crowdPulse={pressure} tint={[ctx.us.kit.shirt, ctx.us.kit.second]}>
      <Player kit={ctx.them.keeperKit} look={ctx.rivalKeeper.look} number={ctx.rivalKeeper.number} pose="ready" x={400} y={266} scale={1.15} facing="front" keeper />
      {freeKick && ctx.rivals.slice(0, 4).map((r, i) => <Player key={r.id} kit={ctx.them.kit} look={r.look} number={r.number} pose="idle" x={448 + i * 26} y={330} scale={0.78} facing="front" />)}
      <Player kit={ctx.us.kit} look={shooter.look} number={shooter.number} name={surname(shooter.name)} pose="idle" x={370} y={455} scale={1.4} facing="back" />
      <Ball x={400} y={412} r={9.5} spin={false} />
    </GoalScene>
    {!type && <div className={s.choiceRow}>{([['placed', 'Colocada', 'Equilibrada'], ['power', 'Fuerte', 'Zona chica, más precisión si acertás'], ['chip', 'Picada', 'Zona normal, un toque de magia']] as const).map(([id, l, h]) => <button key={id} className={s.choice} onClick={() => setType(id)}><span>{l}</span>{h}</button>)}</div>}
    {type && !dir && <DirectionPicker onPick={setDir} />}
    {type && dir && <>
      <Meter value={m.bar} zone={m.zone} width={m.width} label={freeKick ? (step === 0 ? '1/2 · Altura sobre la barrera' : '2/2 · Efecto') : 'Potencia y colocación'} hint="Frená en la franja lima (Espacio o botón)" />
      <button className={s.action} onPointerDown={stop}>{freeKick && step === 0 ? 'Fijar altura' : '¡Patear!'}</button>
    </>}
  </div>;
}

function Pateador(props: MiniProps) {
  const options = [props.ctx.player, ...props.ctx.mates.filter(m => m.id !== props.ctx.player.id && m.position !== 'GK')].slice(0, 3);
  const [chosen, setChosen] = useState<number | null>(null);
  const temple = (id: string) => 40 + (id.length * 37 + id.charCodeAt(id.length - 1)) % 55;
  if (chosen === null) return <div className={s.engine}>
    <div className={s.decision}><h4>Penal a favor. ¿Quién patea?</h4><p>El temple pesa tanto como el remate.</p>
      <div className={s.options}>{options.map((p, i) => <button key={p.id} className={s.option} onClick={() => setChosen(i)}><b>{i + 1}</b><span>{p.name}<small>Temple {temple(p.id)}</small></span></button>)}</div></div>
  </div>;
  const k = options[chosen];
  return <MeterShot {...props} skill={clamp(props.skill * 0.6 + (temple(k.id) - 30) / 65 * 0.4, 0, 1)} pressure={temple(k.id) < 60} kicker={k} />;
}

function LeerArquero({ ctx, skill, onDone }: MiniProps) {
  const [phase, setPhase] = useState<'feint' | 'aim'>('feint');
  const [side] = useState<Direction>(() => (rand() < 0.5 ? 'left' : 'right'));
  const [pos, setPos] = useState({ x: 400, y: 200 });
  const [lean, setLean] = useState(0);
  const [seed] = useState(() => rand() * 10);
  const t = useRef(0), f = useRef(0), sent = useRef(false);
  const [fired, setFired] = useState(false);
  const feintTime = secs(skill, 0.5, 1.4), tremble = tune(skill, 15, 3), tolerance = tune(skill, 55, 105);
  const CORNERS = [[262, 148], [538, 148], [262, 246], [538, 246]];
  useRaf(dt => {
    t.current += dt * tune(skill, 0.75, 0.35);
    if (phase === 'feint') {
      f.current += dt;
      setLean(Math.sin(Math.min(1, f.current / feintTime) * Math.PI) * 34 * (side === 'left' ? -1 : 1));
      if (f.current >= feintTime + 0.15) { setLean(0); setPhase('aim'); }
    }
    const k = t.current + seed;
    setPos({ x: 400 + Math.sin(k * 1.3) * 120 + Math.sin(k * 2.9 + 1) * 40 + (rand() - 0.5) * tremble, y: 198 + Math.sin(k * 1.7 + 2) * 42 + Math.cos(k * 3.3) * 14 + (rand() - 0.5) * tremble });
  }, !fired);
  function fire() {
    if (phase !== 'aim' || sent.current) return;
    sent.current = true; setFired(true);
    const dist = Math.min(...CORNERS.map(([cx, cy]) => Math.hypot(pos.x - cx, pos.y - cy)));
    const direction: Direction = pos.x < 345 ? 'left' : pos.x > 455 ? 'right' : 'center';
    const precision = Math.min(100, precisionFromError(dist, tolerance) + (direction !== side && direction !== 'center' ? 12 : 0));
    onDone({ score: precision, direction, precision, title: direction !== side ? 'Lo leíste: al otro palo' : 'Fuiste al lado del amague', detail: `El arquero amagó a la ${side === 'left' ? 'izquierda' : 'derecha'}.` });
  }
  useKeys({ Space: fire, Enter: fire }, phase === 'aim');
  return <div className={s.engine}>
    <Hud><span>{phase === 'feint' ? '¡Mirá para dónde amaga el arquero!' : 'Disparo cuando la mira pase por un ángulo'}</span></Hud>
    <div className={s.tapLayer} onPointerDown={e => { e.preventDefault(); fire(); }}>
      <GoalScene tint={[ctx.us.kit.shirt, ctx.us.kit.second]}>
        <Player kit={ctx.them.keeperKit} look={ctx.rivalKeeper.look} number={ctx.rivalKeeper.number} pose="ready" x={400 + lean} y={266} scale={1.15} facing="front" keeper />
        <Player kit={ctx.us.kit} look={ctx.player.look} number={ctx.player.number} name={surname(ctx.player.name)} x={370} y={455} scale={1.4} facing="back" />
        <Ball x={400} y={412} r={9.5} spin={false} />
        {CORNERS.map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={tolerance * 0.32} fill="#d3ef6a" opacity={0.12} />)}
        {phase === 'aim' && <g transform={`translate(${pos.x},${pos.y})`} className={s.crosshair}><circle r={18} fill="none" stroke="#d3ef6a" strokeWidth={3} /><circle r={3} fill="#d3ef6a" /><path d="M-28,0 L-12,0 M12,0 L28,0 M0,-28 L0,-12 M0,12 L0,28" stroke="#d3ef6a" strokeWidth={3} strokeLinecap="round" /></g>}
      </GoalScene>
    </div>
    {phase === 'aim' ? <button className={s.action} onPointerDown={fire}>¡Disparar!</button> : <Banner tone="info" text="El arquero se está por mover…" />}
  </div>;
}

function PrimerPalo({ ctx, skill, onDone }: MiniProps) {
  const [lit] = useState<Direction>(randomDir);
  const [reveal, setReveal] = useState(0);
  const offs = (['left', 'center', 'right'] as Direction[]).filter(d => d !== lit);
  const limit = secs(skill, 0.75, 1.6);
  const [left, setLeft] = useState(limit);
  const clock = useRef(limit), sent = useRef(false);
  const [picked, setPicked] = useState(false);
  useEffect(() => { if (reveal >= 2) return; const id = window.setTimeout(() => setReveal(v => v + 1), secs(skill, 330, 520)); return () => window.clearTimeout(id); }, [reveal, skill]);
  function choose(d: Direction) {
    if (reveal < 2 || sent.current) return;
    sent.current = true; setPicked(true);
    const ok = d === lit, precision = ok ? Math.round(65 + 35 * (clock.current / limit)) : 25;
    onDone({ score: precision, direction: d, precision, title: ok ? 'Al arco encendido' : 'Al arco equivocado', detail: ok ? `Reaccionaste con ${(limit - clock.current).toFixed(2)} s.` : 'Ese arco ya se había apagado.' });
  }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) choose(offs[0]); }, reveal >= 2 && !picked);
  const X: Record<Direction, number> = { left: 250, center: 352, right: 454 };
  return <div className={s.engine}>
    <Hud>{reveal >= 2 ? <TimerBar left={left} total={limit} /> : <span>Mirá cuál queda encendido…</span>}</Hud>
    <ShotView ctx={ctx}>
      {(['left', 'center', 'right'] as Direction[]).map(d => {
        const on = !offs.slice(0, reveal).includes(d);
        return <rect key={d} x={X[d]} y={136} width={96} height={122} rx={4} fill="#d3ef6a" opacity={on ? 0.45 : 0.05} className={on && reveal >= 2 ? s.glow : undefined} onPointerDown={e => { e.stopPropagation(); choose(d); }} style={{ cursor: 'pointer' }} />;
      })}
      <Ball x={400} y={412} r={9.5} spin={false} />
    </ShotView>
    <DirectionPicker onPick={choose} disabled={reveal < 2} />
  </div>;
}

// --- Armados cenitales ---------------------------------------------------------------------
function Through({ props, done }: { props: MiniProps; done: (q: number, n: string) => void }) {
  const { ctx, skill } = props;
  const r = useRing(skill, 1, (p, ok) => done(ok ? Math.max(55, p) : 15, ok ? '¡Pase entre líneas!' : 'La cortaron'), true, 0.7);
  useKeys({ Space: r.tap, Enter: r.tap });
  const q = Math.min(r.p, 1), gap = 30 + Math.max(0, 1 - Math.abs(q - 1) * 2.6) * 80, hit = r.status === 'hit';
  return <div className={s.engine}>
    <Hud><span>Soltá el pase cuando el hueco esté más abierto</span></Hud>
    <div className={s.tapLayer} onPointerDown={e => { e.preventDefault(); r.tap(); }}><TopPitch>
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={220} y={240} label={surname(ctx.player.name)} />
      <TopPlayer kit={ctx.them.kit} look={ctx.rivals[0].look} x={470} y={240 - gap} angle={180} label={`${ctx.rivals[0].number}`} />
      <TopPlayer kit={ctx.them.kit} look={ctx.rivals[1].look} x={470} y={240 + gap} angle={180} label={`${ctx.rivals[1].number}`} />
      <TopPlayer kit={ctx.us.kit} look={ctx.mates[0].look} x={hit ? 640 : 560} y={235} label={`${ctx.mates[0].number}`} pulse={r.status === 'run'} running={hit} />
      <Ball x={hit ? 625 : r.status === 'run' ? 245 : 455} y={240} r={8} />
      {r.ring(470, 240)}
    </TopPitch></div>
    <button className={s.action} onPointerDown={r.tap}>¡Pase!</button>
  </div>;
}

function OneTwo({ props, done }: { props: MiniProps; done: (q: number, n: string) => void }) {
  const { ctx, skill } = props;
  const precs = useRef<number[]>([]);
  const r = useRing(skill, 2, (p, ok, beat) => {
    precs.current.push(p);
    if (!ok) done(15, 'Se cortó la pared');
    else if (beat === 1) done(Math.round((precs.current[0] + p) / 2), '¡Pared perfecta!');
  }, true, 0.7);
  useKeys({ Space: r.tap, Enter: r.tap });
  const hit = r.status === 'hit';
  return <div className={s.engine}>
    <Hud><span>Toque {r.beat + 1} de 2: {r.beat === 0 ? 'dar' : 'recibir'}</span></Hud>
    <div className={s.tapLayer} onPointerDown={e => { e.preventDefault(); r.tap(); }}><TopPitch>
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={r.beat === 0 ? 260 : 420} y={r.beat === 0 ? 260 : 220} label={surname(ctx.player.name)} running={r.beat === 1} />
      <TopPlayer kit={ctx.us.kit} look={ctx.mates[1].look} x={400} y={340} angle={-60} label={`${ctx.mates[1].number}`} />
      <TopPlayer kit={ctx.them.kit} look={ctx.rivals[0].look} x={380} y={240} angle={180} label={`${ctx.rivals[0].number}`} />
      <Ball x={r.beat === 0 ? (hit ? 395 : 282) : hit ? 520 : 400} y={r.beat === 0 ? (hit ? 320 : 262) : hit ? 200 : 320} r={8} />
      {r.ring(r.beat === 0 ? 280 : 420, r.beat === 0 ? 262 : 222)}
    </TopPitch></div>
    <button className={s.action} onPointerDown={r.tap}>¡Toco!</button>
  </div>;
}

function Nutmeg({ props, done }: { props: MiniProps; done: (q: number, n: string) => void }) {
  const { ctx, skill } = props;
  const r = useRing(skill, 1, (p, ok) => done(ok ? Math.max(60, p) : 15, ok ? '¡Caño!' : 'Cerró las piernas'), true, 0.7);
  useKeys({ Space: r.tap, Enter: r.tap });
  const q = Math.min(r.p, 1), open = Math.max(0, 1 - Math.abs(q - 1) * 3.2), hit = r.status === 'hit';
  return <div className={s.engine}>
    <Hud><span>Tirá el caño cuando el defensor abra las piernas</span></Hud>
    <div className={s.tapLayer} onPointerDown={e => { e.preventDefault(); r.tap(); }}><GoalScene tint={[ctx.us.kit.shirt, ctx.us.kit.second]}>
      <Player kit={ctx.them.keeperKit} look={ctx.rivalKeeper.look} pose="ready" x={400} y={266} scale={1.1} facing="front" keeper />
      {/* Abre solo las piernas (no ensancha al jugador): el ángulo sale de --spread. */}
      <g className={s.spread} style={{ '--spread': `${8 + open * 30}deg` } as CSSProperties}><Player kit={ctx.them.kit} look={ctx.rivals[0].look} number={ctx.rivals[0].number} pose="idle" x={440} y={392} scale={1.35} facing="front" /></g>
      <Player kit={ctx.us.kit} look={ctx.player.look} number={ctx.player.number} name={surname(ctx.player.name)} pose={hit ? 'run' : 'idle'} x={hit ? 500 : 330} y={458} scale={1.4} facing="back" />
      <Ball x={hit ? 440 : 372} y={hit ? 330 : 430} r={9} />
      {r.ring(440, 372, 26)}
    </GoalScene></div>
    <button className={s.action} onPointerDown={r.tap}>¡Caño!</button>
  </div>;
}

const ARROWS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'] as const;
const ICON: Record<string, string> = { ArrowUp: '↑', ArrowRight: '→', ArrowDown: '↓', ArrowLeft: '←' };
function Dribble({ props, done }: { props: MiniProps; done: (q: number, n: string) => void }) {
  const { ctx, skill } = props;
  const [seq] = useState(() => Array.from({ length: 5 }, () => ARROWS[Math.floor(Math.random() * 4)]));
  const total = secs(skill, 3.1, 6.4);
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(total);
  const [over, setOver] = useState(false);
  const clock = useRef(total);
  function end(won: boolean, n: number) {
    if (over) return;
    setOver(true);
    done(won ? Math.round(65 + 35 * (clock.current / total)) : n * 10, won ? '¡Los dejaste a todos en el camino!' : 'Te la sacaron');
  }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) end(false, i); }, !over);
  function press(k: string) { if (over) return; if (k === seq[i]) { if (i + 1 >= seq.length) { setI(i + 1); end(true, i + 1); } else setI(i + 1); } else end(false, i); }
  useKeys(Object.fromEntries(ARROWS.map(a => [a, () => press(a)])), !over);
  const x = 140 + i * 110;
  return <div className={s.engine}>
    <Hud><TimerBar left={left} total={total} /><span>Amague {Math.min(i + 1, seq.length)}/{seq.length}</span></Hud>
    <TopPitch>
      {ctx.rivals.slice(0, 4).map((r, k) => <TopPlayer key={r.id} kit={ctx.them.kit} look={r.look} x={270 + k * 110} y={230 + (k % 2 ? -26 : 26) * (i > k ? 1.6 : 0.4)} angle={180} label={`${r.number}`} dim={i > k} />)}
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={x} y={230 + (i % 2 ? -18 : 18)} label={surname(ctx.player.name)} active={!over} running />
      <Ball x={x + 24} y={236 + (i % 2 ? -18 : 18)} r={8} />
    </TopPitch>
    <div className={s.seqRow}>{seq.map((a, k) => <span key={k} className={k < i ? s.seqDone : k === i ? s.seqNow : undefined}>{ICON[a]}</span>)}</div>
    <div className={s.padRow}>{ARROWS.map(a => <button key={a} className={s.pad} onPointerDown={() => press(a)}>{ICON[a]}</button>)}</div>
  </div>;
}

function Triangle({ props, done }: { props: MiniProps; done: (q: number, n: string) => void }) {
  const { ctx, skill } = props;
  const [spots] = useState(() => [[230, 120], [420, 340], [560, 140], [690, 300]].map(([x, y]) => ({ x: x + rand() * 40 - 20, y: y + rand() * 40 - 20 })));
  const [order] = useState(() => shuffled([0, 1, 2, 3]));
  const [hidden, setHidden] = useState(false);
  const [got, setGot] = useState<number[]>([]);
  const [over, setOver] = useState(false);
  const total = secs(skill, 3.2, 6);
  const [left, setLeft] = useState(total);
  const clock = useRef(total);
  useEffect(() => { const id = window.setTimeout(() => setHidden(true), secs(skill, 900, 2200)); return () => window.clearTimeout(id); }, [skill]);
  function end(won: boolean, n: number) { if (over) return; setOver(true); done(won ? Math.round(60 + 40 * (clock.current / total)) : n * 12, won ? '¡Triangulación perfecta!' : 'Cortaron la jugada'); }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) end(false, got.length); }, hidden && !over);
  function tap(i: number) { if (over || !hidden) return; if (i !== order[got.length]) return end(false, got.length); const n = [...got, i]; setGot(n); if (n.length === 4) end(true, 4); }
  const ball = got.length ? spots[got[got.length - 1]] : { x: 110, y: 230 };
  return <div className={s.engine}>
    <Hud>{hidden ? <TimerBar left={left} total={total} /> : <span>Memorizá el orden de los pases…</span>}<span>Pases {got.length}/4</span></Hud>
    <TopPitch>
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={110} y={230} label={surname(ctx.player.name)} />
      {spots.map((p, i) => <TopPlayer key={i} kit={ctx.us.kit} look={ctx.mates[i % ctx.mates.length].look} x={p.x} y={p.y} label={!hidden || got.includes(i) ? `${order.indexOf(i) + 1}°` : '?'} onClick={() => tap(i)} active={got.includes(i)} />)}
      <TopPlayer kit={ctx.them.kit} look={ctx.rivals[0].look} x={110 + (1 - left / total) * (ball.x - 140)} y={260 + (1 - left / total) * (ball.y - 230)} angle={-30} label="" running />
      <Ball x={ball.x + 18} y={ball.y + 6} r={8} />
    </TopPitch>
  </div>;
}

/** Elegí el pase: tres compañeros con marcas a distancias bien distintas; gana el más libre. */
function ChoosePass({ props, done }: { props: MiniProps; done: (q: number, n: string) => void }) {
  const { ctx, skill } = props;
  const rounds = 3, limit = secs(skill, 1.5, 3);
  const make = () => {
    const free = shuffled([0, 1, 2]);
    return [0, 1, 2].map(i => ({ x: 470 + (i % 2) * 90, y: 90 + i * 140, gap: [110, 58, 26][free.indexOf(i)] }));
  };
  const [round, setRound] = useState(make);
  const [n, setN] = useState(0);
  const [ans, setAns] = useState<number | null>(null);
  const [left, setLeft] = useState(limit);
  const clock = useRef(limit), hits = useRef(0), speed = useRef(0);
  const later = useTimeout();
  const best = round.reduce((b, o, i) => (o.gap > round[b].gap ? i : b), 0);
  function choose(i: number) {
    if (ans !== null) return;
    setAns(i);
    if (i === best) { hits.current++; speed.current += clock.current / limit; }
    later(() => {
      if (n + 1 >= rounds) { const q = Math.round((hits.current / rounds) * 75 + (hits.current ? (speed.current / hits.current) * 25 : 0)); done(q, q >= 50 ? '¡Pases limpios!' : 'Te anticiparon el pase'); return; }
      setN(n + 1); setRound(make()); setAns(null); clock.current = limit; setLeft(limit);
    }, 800);
  }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) choose(-1); }, ans === null);
  useKeys({ '1': () => choose(0), '2': () => choose(1), '3': () => choose(2) }, ans === null);
  return <div className={s.engine}>
    <Hud><span>Pase {n + 1}/{rounds}: tocá al compañero más libre</span><TimerBar left={left} total={limit} /></Hud>
    <TopPitch>
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={170} y={240} label={surname(ctx.player.name)} />
      <Ball x={ans !== null && ans >= 0 ? round[ans].x - 22 : 196} y={ans !== null && ans >= 0 ? round[ans].y : 246} r={8} />
      {round.map((o, i) => <g key={i}>
        <circle cx={o.x} cy={o.y} r={o.gap} fill={ans === null ? '#ffffff' : i === best ? '#d3ef6a' : '#ff7a59'} opacity={ans === null ? 0.05 : 0.18} stroke="#f2f0df" strokeOpacity={0.25} strokeDasharray="6 6" />
        <TopPlayer kit={ctx.them.kit} look={ctx.rivals[i].look} x={o.x + o.gap * 0.7} y={o.y - o.gap * 0.7} angle={135} r={13} label="" />
        <TopPlayer kit={ctx.us.kit} look={ctx.mates[i].look} x={o.x} y={o.y} angle={180} label={`${i + 1}`} onClick={() => choose(i)} active={ans !== null && i === best} />
      </g>)}
    </TopPitch>
  </div>;
}

/** Posesión bajo presión (con tutorial en la intro): tocar siempre a un compañero sin marca. */
function Possession({ props, done, rounds = 6 }: { props: MiniProps; done: (q: number, n: string) => void; rounds?: number }) {
  const { ctx, skill } = props;
  const spots = [{ x: 260, y: 130 }, { x: 540, y: 130 }, { x: 540, y: 330 }, { x: 260, y: 330 }];
  const limit = secs(skill, 0.85, 1.7);
  const make = (hold: number) => { const others = [0, 1, 2, 3].filter(i => i !== hold); const marked = shuffled(others).slice(0, 2); return { hold, marked }; };
  const [st, setSt] = useState(() => make(0));
  const [n, setN] = useState(0);
  const [left, setLeft] = useState(limit);
  const [msg, setMsg] = useState<string | null>(null);
  const clock = useRef(limit), hits = useRef(0), over = useRef(false);
  function choose(i: number) {
    if (over.current || i === st.hold) return;
    const ok = i >= 0 && !st.marked.includes(i);
    if (ok) hits.current++;
    if (!ok || n + 1 >= rounds) {
      over.current = true;
      setMsg(ok ? '¡Rondo completo!' : i < 0 ? 'Te comieron los tiempos' : 'Pase al marcado: la perdiste');
      done(Math.round((hits.current / rounds) * 100), ok ? '¡Salieron jugando!' : 'Perdieron la pelota');
      return;
    }
    setN(n + 1); setSt(make(i)); clock.current = limit; setLeft(limit);
  }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) choose(-1); }, !msg);
  return <div className={s.engine}>
    <Hud><span>Pase {n + 1}/{rounds}</span><TimerBar left={left} total={limit} /></Hud>
    <TopPitch>
      {spots.map((p, i) => <TopPlayer key={i} kit={ctx.us.kit} look={ctx.mates[i].look} x={p.x} y={p.y} label={i === st.hold ? 'Tiene la pelota' : `${ctx.mates[i].number}`} onClick={() => choose(i)} active={i === st.hold} />)}
      {st.marked.map(i => <TopPlayer key={i} kit={ctx.them.kit} look={ctx.rivals[i].look} x={spots[i].x + (spots[i].x < 400 ? 36 : -36)} y={spots[i].y + (spots[i].y < 230 ? 28 : -28)} angle={0} r={13} label="" running />)}
      <Ball x={spots[st.hold].x + 20} y={spots[st.hold].y + 8} r={8} />
    </TopPitch>
    <p className={s.note}>Tocá a un compañero <b>sin rival encima</b>. Pasarle al marcado pierde la pelota.</p>
  </div>;
}

function Race({ props, done }: { props: MiniProps; done: (q: number, n: string) => void }) {
  const { ctx, skill } = props;
  const stride = tune(skill, 13.5, 24);
  const [st, setSt] = useState({ us: 150, them: 250, t: 0, end: null as null | 'won' | 'lost', taps: 0, started: false });
  const reported = useRef(false);
  useRaf(dt => setSt(p => (p.end || !p.started ? p : { ...p, them: p.them + 108 * dt, t: p.t + dt, end: p.them + 108 * dt >= 600 ? 'lost' : null })), !st.end && st.started);
  useEffect(() => {
    if (!st.end || reported.current) return;
    reported.current = true;
    done(st.end === 'won' ? Math.round(clamp(110 - st.t * 12, 60, 100)) : Math.round(((st.us - 150) / 450) * 40), st.end === 'won' ? '¡Ganaste el pique!' : 'Llegó primero el defensor');
  }, [st.end, st.t, st.us, done]);
  function tap() { setSt(p => (p.end ? p : { ...p, started: true, taps: p.taps + 1, us: p.us + stride, end: p.us + stride >= 600 ? 'won' : null })); }
  useKeys({ Space: tap, Enter: tap }, !st.end);
  return <div className={s.engine}>
    <Hud><span>{st.started ? `${st.taps} toques` : 'El primer toque larga la carrera'}</span></Hud>
    <div className={s.tapLayer} onPointerDown={e => { e.preventDefault(); tap(); }}><TopPitch>
      <path d="M600,40 L600,420" stroke="#d3ef6a" strokeDasharray="6 8" opacity={0.5} />
      <Ball x={612} y={230} r={10} />
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={Math.min(st.us, 600)} y={200} label={surname(ctx.player.name)} running={st.started && !st.end} />
      <TopPlayer kit={ctx.them.kit} look={ctx.rivals[0].look} x={Math.min(st.them, 600)} y={265} label={`${ctx.rivals[0].number}`} running={st.started && !st.end} />
    </TopPitch></div>
    <button className={s.action} onPointerDown={tap}>¡Toco! (Espacio)</button>
  </div>;
}

/** Control orientado: tocá el espacio libre del césped hacia donde acomodar la pelota. */
function Control({ props, done }: { props: MiniProps; done: (q: number, n: string) => void }) {
  const { ctx, skill } = props;
  const rounds = 3, limit = secs(skill, 0.9, 1.9);
  const ZONES = [{ x: 400, y: 120 }, { x: 540, y: 240 }, { x: 400, y: 360 }];
  const [free, setFree] = useState(() => Math.floor(rand() * 3));
  const [n, setN] = useState(0);
  const [ans, setAns] = useState<number | null>(null);
  const [left, setLeft] = useState(limit);
  const clock = useRef(limit), hits = useRef(0);
  const later = useTimeout();
  function choose(i: number) {
    if (ans !== null) return;
    setAns(i);
    if (i === free) hits.current++;
    later(() => {
      if (n + 1 >= rounds) { const q = Math.round((hits.current / rounds) * 100); done(q, q >= 67 ? '¡Control y adelante!' : 'Te encimaron'); return; }
      setN(n + 1); setFree(Math.floor(rand() * 3)); setAns(null); clock.current = limit; setLeft(limit);
    }, 700);
  }
  useRaf(dt => { clock.current = Math.max(0, clock.current - dt); setLeft(clock.current); if (clock.current === 0) choose(-1); }, ans === null);
  const target = ans !== null && ans >= 0 ? ZONES[ans] : null;
  return <div className={s.engine}>
    <Hud><span>Control {n + 1}/{rounds}: tocá el espacio libre</span><TimerBar left={left} total={limit} /></Hud>
    <TopPitch half>
      {ZONES.map((z, i) => <ellipse key={i} cx={z.x} cy={z.y} rx={70} ry={50} fill={i === free ? '#d3ef6a' : '#ff7a59'} opacity={ans === null ? 0.14 : i === free ? 0.35 : 0.08} className={s.zone} onPointerDown={() => choose(i)} />)}
      {ZONES.map((z, i) => i !== free && <TopPlayer key={i} kit={ctx.them.kit} look={ctx.rivals[i].look} x={z.x + (i === 1 ? 30 : 0)} y={z.y + (i === 0 ? -20 : i === 2 ? 20 : 0)} angle={[90, 180, -90][i]} label="" running />)}
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={400} y={240} label={surname(ctx.player.name)} active={ans === null} />
      <Ball x={target ? target.x : 330} y={target ? target.y : 240} r={8} />
    </TopPitch>
  </div>;
}

function Duel({ props, done }: { props: MiniProps; done: (q: number, n: string) => void }) {
  const { ctx, skill } = props;
  const [phase, setPhase] = useState<'wait' | 'go' | 'res'>('wait');
  const [won, setWon] = useState(false);
  const goAt = useRef(0);
  const later = useTimeout();
  useEffect(() => { const id = window.setTimeout(() => { goAt.current = performance.now(); setPhase('go'); }, 1200 + Math.random() * 1600); return () => window.clearTimeout(id); }, []);
  function tap() {
    if (phase === 'res') return;
    if (phase === 'wait') { setPhase('res'); setWon(false); later(() => done(10, '¡Te adelantaste!'), 700); return; }
    const ms = performance.now() - goAt.current, ok = Math.max(90, ms - tune(skill, 0, 120)) < 250 + Math.random() * 90;
    setPhase('res'); setWon(ok);
    later(() => done(ok ? Math.round(clamp(110 - ms / 6, 55, 100)) : 25, ok ? `¡Ganaste el mano a mano! (${Math.round(ms)} ms)` : `Llegó primero el rival (${Math.round(ms)} ms)`), 700);
  }
  useKeys({ Space: tap, Enter: tap });
  return <div className={s.engine}>
    <Hud><span>Esperá el ¡YA! y tocá. Si te adelantás, perdés.</span></Hud>
    <div className={s.tapLayer} onPointerDown={e => { e.preventDefault(); tap(); }}><TopPitch>
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={phase === 'res' && won ? 390 : 300} y={230} label={surname(ctx.player.name)} />
      <TopPlayer kit={ctx.them.kit} look={ctx.rivals[0].look} x={phase === 'res' && !won ? 410 : 500} y={230} angle={180} label={`${ctx.rivals[0].number}`} />
      <Ball x={phase === 'res' ? (won ? 330 : 470) : 400} y={232} r={10} />
      <text x={400} y={120} textAnchor="middle" fontSize={phase === 'go' ? 72 : 30} fontWeight={800} fill={phase === 'go' ? '#d3ef6a' : '#f2f0df'} className={phase === 'go' ? s.popIn : undefined}>{phase === 'go' ? '¡YA!' : phase === 'wait' ? 'Preparados…' : ''}</text>
    </TopPitch></div>
  </div>;
}

function Rebote({ ctx, skill, onDone }: MiniProps) {
  const [spot] = useState(() => ({ x: 300 + rand() * 200, y: 300 + rand() * 50 }));
  const [state, setState] = useState<'shot' | 'loose' | 'done'>('shot');
  const [k, setK] = useState(0);
  const t = useRef(0), sent = useRef(false);
  const window_ = secs(skill, 0.45, 0.95);
  useEffect(() => { const id = window.setTimeout(() => setState('loose'), 700 + Math.random() * 800); return () => window.clearTimeout(id); }, []);
  function finish(ok: boolean) {
    if (sent.current) return;
    sent.current = true; setState('done');
    const direction: Direction = spot.x < 400 ? 'right' : 'left';
    onDone(ok ? { score: 85, direction, precision: Math.round(70 + 30 * (1 - t.current / window_)), title: '¡Llegaste al rebote!', detail: 'Arco libre del otro lado.' } : { score: 10, direction: 'center', precision: 10, title: 'Te ganó el defensor el rebote' });
  }
  useRaf(dt => { t.current += dt; setK(Math.min(1, t.current / window_)); if (t.current >= window_) finish(false); }, state === 'loose');
  return <div className={s.engine}>
    <Hud><span>El arquero da rebote: tocá la pelota antes que el defensor</span></Hud>
    <GoalScene tint={[ctx.us.kit.shirt, ctx.us.kit.second]}>
      <Player kit={ctx.them.keeperKit} look={ctx.rivalKeeper.look} x={400} y={266} scale={1.15} facing="front" keeper pose={state === 'shot' ? 'ready' : spot.x < 400 ? 'diveLeft' : 'diveRight'} />
      <Player kit={ctx.them.kit} look={ctx.rivals[0].look} number={ctx.rivals[0].number} x={620 - 200 * k} y={400} scale={1.2} facing="front" pose={state === 'loose' ? 'run' : 'idle'} />
      <Player kit={ctx.us.kit} look={ctx.player.look} number={ctx.player.number} name={surname(ctx.player.name)} x={250} y={445} scale={1.35} facing="back" />
      {state !== 'shot' && <g onPointerDown={e => { e.preventDefault(); finish(true); }} className={s.clickable}>
        <circle cx={spot.x} cy={spot.y} r={36} fill="#000" opacity={0.01} />
        {state === 'loose' && <circle cx={spot.x} cy={spot.y} r={30 - 18 * k} fill="none" stroke="#ffb24a" strokeWidth={3} />}
        <Ball x={spot.x} y={spot.y} r={9} />
      </g>}
    </GoalScene>
  </div>;
}

function CambioFrente({ ctx, skill, onDone }: MiniProps) {
  const m = useMeter(skill);
  const [done, setDone] = useState<null | number>(null);
  const [k, setK] = useState(0);
  useRaf(dt => setK(v => Math.min(1, v + dt * 1.6)), done !== null && k < 1);
  function stop() { if (done === null) setDone(m.stop()); }
  useKeys({ Space: stop, Enter: stop }, done === null);
  if (done !== null && k >= 1) {
    return <AimShot ctx={ctx} skill={skill} config={{}} onDone={onDone} quality={done >= 50 ? done : Math.round(done / 2)} title={done >= 50 ? 'Cambio de frente y remate' : 'Cambio de frente cortado'} />;
  }
  const ok = done !== null && done >= 50;
  return <div className={s.engine}>
    <Hud><span>Pelotazo cruzado al extremo</span></Hud>
    <TopPitch>
      <TopPlayer kit={ctx.us.kit} look={ctx.player.look} x={120} y={340} angle={-20} label={surname(ctx.player.name)} />
      <TopPlayer kit={ctx.us.kit} look={ctx.mates[2].look} x={660} y={120} angle={180} label={`${ctx.mates[2].number}`} pulse={done === null} />
      <TopPlayer kit={ctx.them.kit} look={ctx.rivals[0].look} x={done !== null && !ok ? 640 - 40 * k : 600} y={done !== null && !ok ? 160 - 30 * k : 190} label="" />
      <path d="M130,330 Q400,80 650,130" fill="none" stroke="#d3ef6a" strokeDasharray="6 8" strokeOpacity={0.5} />
      <Ball x={130 + k * 520} y={330 - Math.sin(Math.PI * k) * 120 - k * 200} r={9 + Math.sin(Math.PI * k) * 6} spin={done !== null} />
    </TopPitch>
    {done === null && <><Meter value={m.bar} zone={m.zone} width={m.width} label="Fuerza del cambio de frente" hint="Espacio o botón" /><button className={s.action} onPointerDown={stop}>Pegarle</button></>}
  </div>;
}

/** Registro de minijuegos de ataque (id del servidor → componente). */
export const ATTACK: Record<string, (p: MiniProps) => ReactNode> = {
  timing: p => <RingShot {...p} scene="strike" />,
  volea: p => <RingShot {...p} scene="volley" />,
  cabeza: p => <RingShot {...p} scene="header" />,
  picada: p => <MeterShot {...p} chooseType />,
  'leer-arquero': p => <LeerArquero {...p} />,
  'primer-palo': p => <PrimerPalo {...p} />,
  'contra-reloj': p => <MeterShot {...p} timer={5} />,
  'tiro-libre': p => <MeterShot {...p} freeKick />,
  'penal-decisivo': p => <MeterShot {...p} pressure />,
  clasico: p => <MeterShot {...p} pressure hard chooseType />,
  pateador: p => <Pateador {...p} />,
  'pase-filtrado': p => <BuildUp props={p} title="Pase filtrado y definición">{d => <Through props={p} done={d} />}</BuildUp>,
  triangulacion: p => <BuildUp props={p} title="Triangulación y definición">{d => <Triangle props={p} done={d} />}</BuildUp>,
  'elegi-pase': p => <BuildUp props={p} title="Pases y definición">{d => <ChoosePass props={p} done={d} />}</BuildUp>,
  'cambio-frente': p => <CambioFrente {...p} />,
  gambeta: p => <BuildUp props={p} title="Gambeta y definición">{d => <Dribble props={p} done={d} />}</BuildUp>,
  cano: p => <BuildUp props={p} title="Caño y definición">{d => <Nutmeg props={p} done={d} />}</BuildUp>,
  pared: p => <BuildUp props={p} title="Pared y definición">{d => <OneTwo props={p} done={d} />}</BuildUp>,
  posesion: p => <BuildUp props={p} title="Posesión y definición">{d => <Possession props={p} done={d} />}</BuildUp>,
  carrera: p => <BuildUp props={p} title="Pique y definición">{d => <Race props={p} done={d} />}</BuildUp>,
  control: p => <BuildUp props={p} title="Control orientado y definición">{d => <Control props={p} done={d} />}</BuildUp>,
  rebote: p => <Rebote {...p} />,
  duelo: p => <BuildUp props={p} title="Duelo y definición">{d => <Duel props={p} done={d} />}</BuildUp>
};
export { Possession };
// Reexportados para los otros módulos (entrenamiento usa el anillo y la barra).
export { AimShot, MeterShot, RingShot, ShotView, svgPoint };
