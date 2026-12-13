# Contrato del motor CP2

## Carga y eliminación de la carrera

Después de iniciar sesión se requiere pulsar «Cargar mi carrera», incluso si la dirección conserva `?volver=partido`. El regreso desde un partido con una sesión que ya estaba abierta mantiene su retorno directo a Central.

`DELETE /functions/v1/careers` requiere el JWT y un cuerpo JSON `{ "careerId": "<uuid>" }`. La pantalla de acceso consulta la carrera al pulsar la papelera y pide confirmar el borrado por nombre antes de enviar el DELETE. Responde `200 { "deleted": true, "requestId": "…" }`, `404 CAREER_NOT_FOUND` si ese ID ya no existe o no pertenece al usuario, y `503 STORAGE_UNAVAILABLE` si no se pudo completar. Un reintento siempre conserva el ID confirmado para que no pueda eliminar una carrera nueva.

La RPC `public.delete_career(uuid)` comprueba el propietario del JWT, bloquea la fila de carrera y elimina sus crónicas, recibos, sesión, resultados y carrera en una transacción. Conserva la cuenta de Auth, los datasets y el consumo global de narrativa. Los clientes siguen sin permiso para borrar directamente tablas públicas o privadas. La migración aditiva `20261213000100_delete_career.sql` y el redespliegue de `careers` deben aplicarse junto al frontend antes de habilitarlo en producción. Sigue existiendo el límite de una carrera simultánea por cuenta; después de eliminarla se puede crear otra.

Validación local: `npm run db:test`, `npm run test:career-delete` y `npm run test:career-delete-browser`. La integración HTTP utiliza exclusivamente cuentas descartables recién creadas en Supabase local; comprueba aislamiento, limpieza del progreso, conservación de Auth y creación de otra carrera. El recorrido de navegador comprueba confirmación, cancelación, errores y reintentos.

## Estado y comandos del motor

La función Edge `game` requiere JWT del usuario y una carrera creada mediante `careers`. `GET /functions/v1/game` devuelve `{ version, game, clubs, isSynthetic }`; antes de iniciar, `game` es `null`. Los clubes y jugadores son reales (Liga Profesional Argentina 2024, dataset `cp2-real-v1`); sus atributos son parámetros del juego derivados de estadísticas, descritos en `docs/dataset.md`.

`POST /functions/v1/game` recibe `{ requestId, expectedVersion, command }`. `requestId` es un UUID nuevo para cada decisión. Si se reintenta la misma solicitud, devuelve la respuesta original con `replayed: true`. Una decisión distinta con versión antigua responde `STALE_VERSION` (HTTP 409); el cliente debe consultar de nuevo.

Si una partida guardada tiene un `engineVersion` o `datasetCode` incompatible, `GET /functions/v1/game` y las nuevas transiciones responden `UNSUPPORTED_GAME_VERSION` (HTTP 409). La comprobación ocurre antes de construir la vista pública, incluso cuando la partida no tiene resultados; las partidas de `cp2-synthetic-v1` no se proyectan con los clubes reales.

Comandos:

```json
{ "type": "initialize", "clubId": "club-0" }
{ "type": "start", "season": 1, "round": 1, "formation": "4-4-2", "tactic": "balanced", "lineup": ["11 identificadores de jugadores"] }
{ "type": "shoot", "season": 1, "round": 1, "eventId": "identificador devuelto en game.match.pendingEvent", "direction": "left", "precision": 50 }
{ "type": "auto", "season": 1, "round": 1 }
{ "type": "nextSeason", "season": 1, "offerClubId": null }
```

`initialize` admite un club de nivel bajo. `start` acepta un once propio válido y una táctica `defensive`, `balanced` u `offensive`. La respuesta incluye el próximo `pendingEvent` cuando hay una ocasión controlable. `shoot` resuelve esa ocasión; `auto` resuelve todas las restantes de la jornada. Se guardan los cuatro resultados y la reputación cuando termina la jornada. `nextSeason` admite una oferta recibida o `null` para quedarse.

La respuesta `game` incluye `calendar`, `results`, `table`, `reputation`, `confidence`, `match`, `lastMatch`, `offers` e `history`. `match` es el partido del usuario en curso y vale `null` cuando la jornada está cerrada. `lastMatch` es el último partido terminado del usuario, con marcador final y todos sus eventos; se completa al cerrar cada jornada, incluso si `start` la cierra de inmediato porque el club no tuvo ocasiones controlables, y vuelve a `null` al empezar otra temporada. El servidor oculta la semilla, la elección del arquero, el azar futuro y los eventos aún no vistos. La interfaz visual del mano a mano corresponde al issue #9. La precisión declarada por el cliente sirve para la demo, pero no verifica habilidad frente a un cliente manipulado.

## Minijuegos, previa y entrenamiento

Cada partido del usuario tiene hasta dos ocasiones de ataque, hasta dos ocasiones de defensa y un momento del DT (minuto 45). `pendingEvent` informa `kind` (`attack`, `defense` o `dt`), el `minigame` asignado por el servidor y, en defensa, una `hint` de lectura que dice la verdad con más frecuencia cuanto mejor es el arquero propio. El catálogo de minijuegos está en `supabase/functions/_shared/game/minigames.ts`.

```json
{ "type": "shoot", "season": 1, "round": 1, "eventId": "…", "direction": "left", "precision": 70 }
{ "type": "defend", "season": 1, "round": 1, "eventId": "…", "direction": "right", "precision": 60 }
{ "type": "decide", "season": 1, "round": 1, "eventId": "…", "quality": 80 }
{ "type": "train", "season": 1, "round": 1, "playerId": "…", "scores": [80, 40, 65, 90, 30] }
{ "type": "prepare", "season": 1, "round": 1, "activity": "trivia", "quality": 70 }
```

`shoot` solo resuelve ataques y `defend` solo defensas (`WRONG_EVENT_KIND`). En defensa, la dirección es la lectura del usuario y la precisión es la calidad del minijuego: leer bien y jugar bien bajan la conversión rival. `decide` suma al `bonus` del partido (`±0,06` como máximo por decisión, tope total `±0,12`), que modifica las ocasiones controladas siguientes. `prepare` (una actividad de oficina por fecha) arranca el partido con un bonus de hasta `±0,04`.

`train` registra cinco ejercicios de un jugador (dos jugadores por fecha). Tres ejercicios con menos de 50 lo lesionan para esa fecha: `start` responde `PLAYER_INJURED` si está en el once. Uno o ninguno fallado lo deja en forma: sus ocasiones tienen +6 de ataque. La vista expone `training`, `preparation` y `manager` (lectura, temple y liderazgo del DT, derivadas de la reputación). Todos los campos nuevos son opcionales: las partidas guardadas en `cp2-v1` siguen siendo válidas y no hay migración.

## Desarrollo local

Con Docker activo: `npm run db:start`, `node scripts/game-local-setup.mjs` y `npm run functions:serve` en otra terminal. El script genera una clave aleatoria para la base local y `supabase/.env.local`, archivo ignorado por Git. Después ejecutar `npm run db:test` y `npm run test:game-integration`. La integración crea usuarios y carreras de prueba solo en Supabase local.

## Despliegue

Antes de servir `game` en otro entorno hay que generar una clave aleatoria de al menos 64 caracteres, guardarla como secreto `GAME_SIGNING_KEY` de la Edge Function y provisionar exactamente el mismo valor en `game_private.signing_key` de esa base. Configurar `ALLOWED_ORIGINS`. No guardar la clave en Git. Aplicar la migración antes de desplegar la función; sin clave la función responde `GAME_NOT_CONFIGURED`.
