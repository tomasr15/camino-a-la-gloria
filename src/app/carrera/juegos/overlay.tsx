"use client";
import { useEffect, type ReactNode } from 'react';
import s from './juegos.module.css';

/**
 * Recuadro de juego. Por defecto tapa la pantalla mientras se juega un minijuego; con
 * `inline` se muestra dentro del recuadro donde se lo coloca (por ejemplo la cronología
 * del partido), sin tapar nada.
 */
export default function Overlay({ title, subtitle, children, footer, inline = false, className }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; inline?: boolean; className?: string }) {
  useEffect(() => {
    if (inline) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [inline]);
  if (inline) return <section className={[s.inlinePanel, className].filter(Boolean).join(' ')} aria-label={title}>
    <header className={s.overlayHead}><strong>{title}</strong>{subtitle && <span>{subtitle}</span>}</header>
    {children}
    {footer && <footer className={s.overlayFoot}>{footer}</footer>}
  </section>;
  return <div className={s.overlay} role="dialog" aria-modal="true" aria-label={title}>
    <div className={s.overlayPanel}>
      <header className={s.overlayHead}><strong>{title}</strong>{subtitle && <span>{subtitle}</span>}</header>
      {children}
      {footer && <footer className={s.overlayFoot}>{footer}</footer>}
    </div>
  </div>;
}
