'use client';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import styles from './career-theme.module.css';

type Theme = 'unknown' | 'entry' | 'league' | 'title';
const CareerTheme = createContext<{ theme: Theme; confirmTheme: (title: boolean | null) => void; showEntryTheme: () => void } | null>(null);

/** Lives in the route layout, so loading and navigation retain the last confirmed theme. */
export function CareerThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('unknown');
  const confirmTheme = useCallback((title: boolean | null) => setTheme(title === null ? 'unknown' : title ? 'title' : 'league'), []);
  const showEntryTheme = useCallback(() => setTheme('entry'), []);
  const value = useMemo(() => ({ theme, confirmTheme, showEntryTheme }), [theme, confirmTheme, showEntryTheme]);
  return <CareerTheme.Provider value={value}><div className={styles.shell} data-career-theme={theme}>{children}</div></CareerTheme.Provider>;
}

export function useCareerTheme() {
  const context = useContext(CareerTheme);
  if (!context) throw new Error('CareerThemeProvider is required');
  return context;
}

export function CareerLoading() {
  return <main className={styles.loading} aria-busy="true"><p role="status">Cargando tu carrera…</p></main>;
}
