/** Small, decorative icons using the dashboard's existing colors. */
export default function CareerActionIcon({ kind }: { kind: 'training' | 'office' | 'settings' }) {
  return <svg viewBox="0 0 72 72" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {kind === 'training' ? <>
      <circle cx="28" cy="32" r="23"/>
      <path d="m28 21 11 8-4 13H21l-4-13 11-8Zm0-12v12M8 22l9 7m-7 17 11-4m18-13 10-6M35 42l7 9M21 42l-6 10M17 12l11-3 12 4M5 33l5 13 5 6m27-1 8-13"/>
      <path d="m50 31-11 30h23L52 31Z" fill="var(--surface, #18261e)"/>
      <path d="M45 46h12M42 54h17M36 61h29v6H36Z"/>
    </> : kind === 'office' ? <>
      <rect x="9" y="22" width="54" height="39" rx="4"/>
      <path d="M26 22v-8a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v8M9 36h54m-32 0v7h10v-7"/>
    </> : <>
      <path d="m30 7 12 0 2 9 6 3 8-4 8 10-6 7v8l6 7-8 10-8-4-6 3-2 9H30l-2-9-6-3-8 4-8-10 6-7v-8l-6-7 8-10 8 4 6-3 2-9Z"/>
      <circle cx="36" cy="36" r="12"/>
    </>}
  </svg>;
}
