"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { errorStatus, invokeFunction, withReference } from "@/lib/functions";
import { getSupabase } from "@/lib/supabase";
import CareerDashboard from './career-dashboard';
import { CareerLoading, useCareerTheme } from './career-theme';
import DeleteCareerDialog from './delete-career-dialog';
import styles from './career-entry.module.css';

type Career = { id: string; manager_name: string; reputation: number; created_at: string };
// Marks (per tab) that this user had the career open, so F5 resumes it instead of
// asking to load it again. A new login or a new tab still loads manually (AI-035).
const OPEN_CAREER_KEY = 'cg:career-open';
const openCareerOwner = () => { try { return sessionStorage.getItem(OPEN_CAREER_KEY); } catch { return null; } };
const rememberOpenCareer = (userId: string | null) => { try { if (userId) sessionStorage.setItem(OPEN_CAREER_KEY, userId); else sessionStorage.removeItem(OPEN_CAREER_KEY); } catch { /* storage unavailable: manual load */ } };
export default function CareerPage() {
  const { confirmTheme, showEntryTheme } = useCareerTheme();
  const [session, setSession] = useState<Session | null>(null);
  const sessionIdentity = useRef<string | null>(null);
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY && !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.startsWith("replace-"));
  const [ready, setReady] = useState(!configured);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [careers, setCareers] = useState<Career[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [returning, setReturning] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Career | null>(null);
  const [deleteError, setDeleteError] = useState('');
  useEffect(() => {
    const client = getSupabase();
    if (!client) return;
    client.auth.getSession().then(({ data }) => {
      sessionIdentity.current = data.session?.user.id ?? null;
      setSession(data.session);
      const fromMatch = Boolean(data.session && (new URLSearchParams(window.location.search).get('volver') === 'partido' || openCareerOwner() === data.session.user.id));
      setReturning(fromMatch);
      if (!fromMatch) showEntryTheme();
      setReady(true);
    });
    const { data } = client.auth.onAuthStateChange((event, value) => {
      sessionIdentity.current = value?.user.id ?? null;
      setSession(value);
      if (event === 'SIGNED_OUT') { rememberOpenCareer(null); showEntryTheme(); setCareers([]); setLoaded(false); setReturning(false); setDeleteTarget(null); setDeleteError(''); setBusy(false); setMessage(''); }
    });
    return () => data.subscription.unsubscribe();
  }, [showEntryTheme]);

  useEffect(() => {
    // Only an already-authenticated return from a match, or a reload of a tab that
    // had the career open, may resume automatically.
    // Signing in on an old return URL still requires "Cargar mi carrera".
    if (!returning || !session?.user.id) return;
    let cancelled = false;
    void invokeFunction<{ careers: Career[] }>(getSupabase()!, "careers", { method: "GET" }).then(result => {
      if (cancelled) return;
      if (result.error || !result.data) {
        setMessage(withReference("No pudimos cargar tu carrera. Usá Cargar mi carrera para reintentar.", result.requestId));
        return;
      }
      setCareers(result.data.careers);
      setLoaded(true);
    }).catch(() => {
      if (!cancelled) setMessage("No pudimos cargar tu carrera. Usá Cargar mi carrera para reintentar.");
    });
    return () => { cancelled = true; };
  }, [returning, session?.user.id]);

  const openUserId = session && careers[0] ? session.user.id : null;
  useEffect(() => { if (openUserId) rememberOpenCareer(openUserId); }, [openUserId]);

  async function loadCareers() {
    confirmTheme(null);
    setBusy(true); setMessage("");
    let requestId: string | null = null;
    try {
      const result = await invokeFunction<{ careers: Career[] }>(getSupabase()!, "careers", { method: "GET" });
      requestId = result.requestId;
      if (result.error || !result.data) throw result.error;
      if (!result.data.careers.length) showEntryTheme();
      setCareers(result.data.careers); setLoaded(true);
    } catch { showEntryTheme(); setMessage(withReference("No pudimos cargar tu carrera. Revisá tu conexión y volvé a intentar.", requestId)); }
    finally { setBusy(false); }
  }
  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const form = new FormData(event.currentTarget);
    const credentials = { email: String(form.get("email")), password: String(form.get("password")) };
    try {
      const result = mode === "login" ? await getSupabase()!.auth.signInWithPassword(credentials) : await getSupabase()!.auth.signUp(credentials);
      if (result.error) throw result.error;
      if (mode === "signup" && !result.data.session) setMessage("Revisá tu correo para confirmar la cuenta y después iniciá sesión.");
    } catch { setMessage(mode === "login" ? "No pudimos iniciar sesión. Verificá tus datos y la confirmación de tu correo." : "No pudimos completar el registro. Probá nuevamente en unos minutos."); }
    finally { setBusy(false); }
  }
  async function prepareDeletion() {
    const userId = sessionIdentity.current;
    if (!userId || busy) return;
    setBusy(true); setMessage(''); setDeleteError('');
    let requestId: string | null = null;
    try {
      // Inspect the saved career without opening the dashboard.
      const result = await invokeFunction<{ careers: Career[] }>(getSupabase()!, 'careers', { method: 'GET' });
      if (sessionIdentity.current !== userId) return;
      requestId = result.requestId;
      if (result.error || !result.data) throw result.error;
      const target = result.data.careers[0];
      if (target) setDeleteTarget(target);
      else { setLoaded(true); setMessage('No tenés una carrera guardada. Podés crear la primera.'); }
    } catch {
      if (sessionIdentity.current === userId) setMessage(withReference('No pudimos consultar tu carrera. Volvé a intentar.', requestId));
    } finally { if (sessionIdentity.current === userId) setBusy(false); }
  }
  async function deleteCareer() {
    const userId = sessionIdentity.current, target = deleteTarget;
    if (!userId || !target || busy) return;
    setBusy(true); setDeleteError('');
    let requestId: string | null = null;
    try {
      const result = await invokeFunction<{ deleted: boolean }>(getSupabase()!, 'careers', { method: 'DELETE', body: { careerId: target.id } });
      if (sessionIdentity.current !== userId) return;
      requestId = result.requestId;
      // A retry of an already-deleted ID must never target a replacement career.
      if (result.error ? errorStatus(result.error) !== 404 : !result.data?.deleted) throw result.error;
      setDeleteTarget(null); setCareers([]); setLoaded(true); setReturning(false); rememberOpenCareer(null); showEntryTheme();
      setMessage('Tu carrera fue eliminada. Podés crear una nueva con esta misma cuenta.');
    } catch {
      if (sessionIdentity.current === userId) setDeleteError(withReference('No pudimos confirmar la eliminación. Reintentá.', requestId));
    } finally { if (sessionIdentity.current === userId) setBusy(false); }
  }
  async function createCareer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage("");
    const managerName = String(new FormData(event.currentTarget).get("managerName")).trim();
    let requestId: string | null = null;
    try {
      const result = await invokeFunction<{ career: Career }>(getSupabase()!, "careers", { body: { managerName } });
      requestId = result.requestId;
      if (result.error) {
        if (errorStatus(result.error) === 409) { setMessage("Ya tenés una carrera. Usá «Cargar mi carrera» para verla."); return; }
        throw result.error;
      }
      if (!result.data) throw new Error("EMPTY_RESPONSE");
      setCareers([result.data.career]); setLoaded(true); setMessage("Tu carrera quedó guardada. Este es el primer paso de tu historia.");
    } catch { setMessage(withReference("No pudimos guardar tu carrera. Volvé a intentar; si ya se guardó, podés recuperarla con «Cargar mi carrera».", requestId)); }
    finally { setBusy(false); }
  }

  if (session && careers[0]) return <CareerDashboard key={`${session.user.id}:${careers[0].id}`} careerId={careers[0].id} managerName={careers[0].manager_name} onSignOut={async () => { const { error } = await getSupabase()!.auth.signOut(); if (error) throw error; }}/>;

  if (!ready || (configured && returning && !loaded && !message)) return <CareerLoading/>;

  return <main className="wrap workspace"><p className="eyebrow">TU HISTORIA</p><h1>Todo empieza<br />con tu nombre.</h1><p className="lead">Creá tu perfil de director técnico y guardá tu primera carrera.</p>
    {!ready ? <p role="status">Cargando sesión…</p> : !configured ? <section className="panel"><h2>Estamos preparando el vestuario.</h2><p>El registro todavía no está habilitado en este entorno. Volvé cuando el servicio esté conectado.</p><Link href="/estado">Consultar el estado del servicio →</Link></section> : !session ? <section className="panel"><div className="tabs"><button className={mode === "login" ? "selected" : ""} onClick={() => { setMode("login"); setMessage(""); }}>Iniciar sesión</button><button className={mode === "signup" ? "selected" : ""} onClick={() => { setMode("signup"); setMessage(""); }}>Crear cuenta</button></div><form onSubmit={authenticate}><label htmlFor="email">Correo electrónico</label><input id="email" name="email" type="email" autoComplete="email" required maxLength={254}/><label htmlFor="password">Contraseña</label><input id="password" name="password" type="password" minLength={8} maxLength={128} autoComplete={mode === "login" ? "current-password" : "new-password"} required/><p className="fine">Usá al menos 8 caracteres.</p><button className="button" disabled={busy}>{busy ? "Un momento…" : mode === "login" ? "Entrar" : "Crear mi cuenta"}</button></form></section> : <section className="panel"><div className="session-line"><span>Sesión iniciada</span><button className="text-button" disabled={busy} onClick={async () => { const { error } = await getSupabase()!.auth.signOut(); setMessage(error ? "No pudimos cerrar la sesión. Volvé a intentar." : ""); }}>Cerrar sesión</button></div><div className={styles.actions}><button className="button secondary" disabled={busy} onClick={loadCareers}>{busy ? "Cargando…" : "Cargar mi carrera"}</button><button type="button" className={styles.trash} aria-label="Eliminar carrera" title="Eliminar carrera" disabled={busy || (loaded && !careers.length)} onClick={() => void prepareDeletion()}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg></button></div>{careers.length ? careers.map(career => <article className="career-card" key={career.id}><p className="eyebrow">DIRECTOR TÉCNICO</p><h2>{career.manager_name}</h2><p>Reputación inicial <strong>{career.reputation}</strong></p><p className="fine">Carrera guardada.</p></article>) : <><p>{loaded ? "Todavía no creaste una carrera." : "Cargá tu carrera existente o creá la primera."}</p><form onSubmit={createCareer}><label htmlFor="managerName">Nombre del director técnico</label><input id="managerName" name="managerName" minLength={2} maxLength={60} required placeholder="¿Cómo te llama la hinchada?"/><button className="button" disabled={busy}>Guardar mi primera carrera ↗</button></form></>}<p className="fine">Una carrera por cuenta. Podés eliminarla para empezar otra con esta misma cuenta.</p></section>}
    {deleteTarget && <DeleteCareerDialog managerName={deleteTarget.manager_name} busy={busy} error={deleteError} onCancel={() => setDeleteTarget(null)} onConfirm={() => void deleteCareer()}/>}
    <p className="feedback" role="status" aria-live="polite">{message}</p>
  </main>;
}
