import type { ReactNode } from 'react';
import { CareerThemeProvider } from './career-theme';

export default function CareerLayout({ children }: { children: ReactNode }) {
  return <CareerThemeProvider>{children}</CareerThemeProvider>;
}
