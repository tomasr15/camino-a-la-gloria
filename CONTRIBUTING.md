# Cómo contribuir

Camino a la Gloria es un proyecto académico de la UTN. Estas reglas valen para los tres integrantes del equipo.

## Flujo de trabajo

1. Partí de `main` actualizado y creá una rama por tarea: `feat/…`, `fix/…`, `docs/…` o `chore/…`.
2. Hacé commits chicos con mensajes en español con formato convencional, por ejemplo `feat(carrera): …` o `fix(game): …`.
3. Abrí una PR contra `main` con la plantilla del repositorio: problema y resultado, validación, riesgos y pendientes.
4. Toda PR necesita la aprobación de **otro** integrante antes del merge. Nadie aprueba su propia PR.
5. El CI tiene que estar en verde: aplicación, base de datos, navegador y seguridad.

## Antes de pedir revisión

```bash
npm run check
```

`check` corre lint, tipos, pruebas con umbral de cobertura y build. Si tocás la base o las funciones, levantá Supabase local y corré `npm run db:test` y las integraciones que correspondan (`docs/motor-api.md`, `docs/narrativa.md`). Si tocás pantallas de Carrera, corré los recorridos de navegador del job `browser` de `.github/workflows/ci.yml`.

## Uso de IA

Cada bloque de código o diseño generado con asistencia de IA lleva una entrada en `AI-DECISIONS.md` con problema, herramienta, decisiones, validación y límites. La línea **Validación/corrección humana** la completa otro integrante, no quien hizo el cambio.

## Migraciones y despliegue

Las migraciones son aditivas: no se editan las que ya se aplicaron. El backend se despliega con el workflow «Desplegar backend» desde `main`; el frontend lo despliega Vercel al mergear. Detalles en `docs/infraestructura.md`.

## Secretos

Ninguna clave va al repositorio. Los valores locales viven en `.env`, `.env.local` y `supabase/.env.local`, todos ignorados por Git.
