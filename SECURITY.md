# Seguridad

## Cómo reportar una vulnerabilidad

No abras un issue público. Usá **Security → Report a vulnerability** en este repositorio de GitHub para enviar un reporte privado al equipo, con los pasos para reproducirlo y el impacto que observaste.

Respondemos dentro de los 7 días. Es un proyecto académico sin soporte comercial: priorizamos fallas que expongan datos de otros usuarios, permitan alterar resultados o reputación, o comprometan claves.

## Alcance

- Frontend en Vercel y Edge Functions de Supabase (`health`, `careers`, `game`, `narrative`).
- Políticas RLS y funciones `SECURITY DEFINER` de las migraciones.
- Workflows de GitHub Actions.

Quedan fuera los servicios de terceros (Supabase, Vercel, API-Football, Gemini, Sentry): reportalos a sus proveedores.

## Controles automáticos

El CI corre `npm audit`, actionlint y CodeQL, y Dependabot propone actualizaciones semanales.
