// Opens the saved career from /carrera. A tab that already had it open resumes it on
// reload, so "Cargar mi carrera" only appears on a fresh visit or after signing in.
export async function openCareer(page) {
  const load = page.getByRole('button', { name: 'Cargar mi carrera', exact: true });
  const dashboard = page.getByRole('navigation', { name: 'Modo Carrera' });
  await load.or(dashboard).first().waitFor();
  if (await load.isVisible()) await load.click();
}
