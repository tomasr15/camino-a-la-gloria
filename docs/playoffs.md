# Playoffs del torneo

Al cerrar la jornada 14, los cuatro primeros de la tabla juegan semifinales
1.º–4.º y 2.º–3.º. Los ganadores juegan la final. Los tres partidos son únicos,
en cancha neutral y con penales directos si empatan a los 90 minutos.

## Estado y compatibilidad

`GameState.playoffs` guarda los clasificados, cruces, resultados, campeón y
celebración pendiente. Las eliminatorias usan los turnos 15 y 16 dentro del
motor; la interfaz los presenta como semifinal y final. La liga conserva sus
56 resultados, puntos y desempates. Los resultados de playoffs se archivan
por separado al pasar a la siguiente temporada.

Las partidas anteriores con liga en curso entran en playoffs cuando finaliza
la jornada 14. Las temporadas ya terminadas sin `playoffs` mantienen el cierre
anterior y su historial.

Si el DT no clasifica o pierde, el motor simula los partidos restantes y
registra al campeón. El balance habitual de liga y las ofertas se calculan al
terminar el torneo. El campeón del DT recibe +5 adicionales, con máximo 100.

## Tanda y recuperación

Cada equipo dispone de cinco intentos iniciales, con cierre anticipado cuando
el rival ya no puede alcanzar el marcador. En muerte súbita se completa la
pareja antes de decidir al ganador. Se sortea de forma determinista quién
comienza; los pateadores recorren el once, ordenados por ataque, antes de repetir.

Al jugar, se alternan los minijuegos de remate y atajada. El servidor genera y
confirma cada intento. Se guardan el marcador y los penales confirmados en la
misma sesión privada. La recuperación automática de partidos abandonados de
liga se conserva; las eliminatorias se retoman desde la jugada pendiente.

Los controles conservan el envío con requestId y expectedVersion: una respuesta
perdida puede recuperarse con el mismo requestId, mientras que dos solicitudes
con la misma versión no generan dos intentos. Un eventId antiguo no consume
el siguiente penal. Los valores aleatorios y las decisiones futuras del
arquero no forman parte de la proyección pública.

## Identidad visual

El tema negro y dorado deriva del estado guardado y acompaña al DT clasificado
en todas las pantallas de Carrera. Al ser eliminado vuelve al verde. Si gana,
se mantiene durante la celebración con trofeo, escudo y nombre del campeón.
«Continuar» confirma su cierre en el servidor; recargar después no la repite.

## Validación local

- `npm run check`: lint, tipos, 234 pruebas y build aprobados.
- `npm run db:test`: 30 pruebas SQL aprobadas.
- `npm run test:game-integration`: API real de Supabase local, temporada de
  14 jornadas, playoffs, archivo y siguiente temporada aprobados.
- `npm run test:playoffs-integration`: HTTP y PostgreSQL reales; persistencia
  de un penal, solicitudes simultáneas, replay, recarga y rechazo de un intento
  antiguo aprobados. Crea un usuario de prueba y carga su fixture únicamente
  en la base local; no modifica carreras existentes.
- `npm run test:career-browser`, `npm run test:career-resilience` y
  `npm run test:career-minigames`: regresiones de Carrera y minijuegos aprobadas.
- `npm run test:career-playoffs`: navegador con API interceptada y motor real;
  navegación, inicio neutral, remate y atajada jugables, recuperación al recargar,
  celebración, «Continuar», siguiente temporada y campeón para un DT fuera de
  playoffs. Comprueba escritorio y móvil, sin desbordamiento horizontal.

El script de navegador admite `CAREER_BASE_URL`, `NEXT_PUBLIC_SUPABASE_URL` y
`EDGE_EXECUTABLE`; genera capturas en `tmp/playoffs`. En CI se agrega al job
de navegador, con Chromium y las mismas variables de API que los demás scripts.
La calibración de penales tiene pruebas de calidad y dirección en ambos roles;
su ajuste fino de dificultad puede revisarse tras pruebas de jugadores.

## Entrega

La implementación está en una rama separada a partir del merge de la PR #29.
La entrega requiere desplegar juntos el frontend y las funciones que importan
el motor compartido. El despliegue del backend se inicia manualmente con el workflow
existente; verificar su resultado antes de probar en la web.

La migración 20261205000100_playoff_narratives.sql permite registrar también
los resultados confirmados de playoffs en match_results, con turnos 15–16.
La crónica existente necesita ese registro y mantiene su control de propiedad
y su reserva de cuota. La migración recupera además los resultados de playoffs
ya guardados en sesiones e historiales. Los puntos y la tabla de liga siguen
usando exclusivamente GameState.results, sin sumar las eliminatorias.

El tema vive en el layout compartido de Carrera para conservarlo al navegar
y durante las pantallas de carga. Se confirma con cada estado del servidor,
sin guardar una preferencia visual que pueda sobrevivir a un cambio de usuario.
Durante Partido, el tema corresponde al encuentro mostrado: una eliminación
confirmada por el último minijuego no cambia su presentación antes de los
90 minutos. Central aplica después el estado de competencia. La pantalla de
inicio de sesión conserva el estadio original, con una carga neutral al consultar
la carrera para evitar destellos de verde en cuentas clasificadas.
La crónica aparece también en semifinales y final e incluye el ganador por
penales. Gemini requiere su configuración y cuota; sin ella se presenta la
crónica automática persistida, sin solicitar generación al proveedor.
