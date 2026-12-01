# Menú Carrera · implementación local

## Calendario mensual · 29/11/2026

La pestaña Calendario usa una grilla mensual de lunes a domingo y seis semanas constantes, con navegación al mes anterior/siguiente. Arranca en el mes del próximo encuentro de la temporada; al terminar, muestra el del último partido. «Ver próximo partido» o «Ver último partido» recupera ese mes después de navegar. Al elegir un día vacío, se indica que no hay encuentro. No muestra título/subtítulo interno ni el aviso de progreso guardado; preserva la cabecera y navbar del modo Carrera y los mensajes de error.

El motor conserva su fixture por jornadas, sin fechas reales. Tomás eligió mantener fechas ficticias de la carrera y después pidió repartirlas entre lunes, viernes y domingo en lugar de usar siempre sábados. `src/lib/career-calendar.ts` usa 2026 para la temporada 1 y años sucesivos para las siguientes; cada ronda ocupa una semana desde el primer lunes de enero. Cada bloque de tres jornadas usa los tres días en un orden barajado de forma estable según temporada y bloque; así un mes no queda accidentalmente concentrado en una sola columna. La fecha resultante se asocia con la celda ISO correspondiente, sin posiciones manuales ni alteración por el estado del encuentro. La proyección usa UTC y no depende del reloj, la recarga o localStorage. No cambia el fixture ni la persistencia del motor. Central utiliza la misma temporada y jornada para mostrar fechas idénticas.

Cada día con partido ofrece un botón con jornada, localía y escudo del rival centrado, de unos 50 px cuando la celda lo permite. El nombre queda en la ficha y la etiqueta accesible; el marcador aparece debajo del escudo únicamente si el partido se disputó, sin texto Por jugar en la celda. El marcador usa tipografía discreta y legible, de menor jerarquía que el escudo, con color y una línea inferior corta y sutil sin recuadro: verde victoria, amarillo empate y rojo derrota. La comparación toma los goles del equipo del usuario, tanto de local como visitante; los pendientes no tienen marcador ni indicador de resultado. El clic sobre el encuentro, su escudo o su nombre actualiza el panel de detalle con los dos clubes, fecha, jornada, localía y estado. Los resultados se toman exclusivamente de `game.results`, asociando identificador, jornada y clubes; un 0–0 también cuenta como finalizado. La grilla muestra primero los goles del usuario y el panel respeta el orden local/visitante. No se inventan horarios, resultados o estadísticas de encuentros históricos.

La interfaz reutiliza `ClubCrest` y la estética del dashboard, con fondo de estadio y acentos lima. Grilla y panel lateral usan el alto disponible del viewport, con filas flexibles. Los eventos no tienen placa, marco o fondo cuadrado adicional alrededor del escudo. En móvil se conservan las siete columnas y el detalle se abre como panel superpuesto con cierre, Escape y foco de teclado contenido; no agrega una segunda sección larga debajo. En ventanas bajas o teléfonos muy angostos, un desplazamiento corto del contenedor encaja el calendario mediante scroll snap y conserva espacio para escudo y marcador. El nombre completo del encuentro permanece disponible en el botón y en la ficha. La cabecera y navbar conservan sus reglas compartidas con Central.

Fecha: 29/10/2026. Issue #9. Rama `design/issue-9-demo`.

El menú real de `/carrera` carga `game` después de recuperar o crear la carrera autenticada. El componente aislado `career-dashboard.tsx` y su CSS Module sustituyen la tarjeta de carrera; registro, portada y estado conservan sus diseños. La maqueta HTML anterior permanece como referencia histórica y no representa esta implementación.

## Estructura

- Navegación superior Central, Equipo, Tabla y Calendario, sin rutas ficticias.
- Próximo encuentro del calendario de la carrera, localía y temporada; acciones Jugar y Simular.
- Tabla resumida de cinco equipos alrededor del propio, más clasificación completa.
- Tres encuentros próximos y calendario completo con marcadores confirmados.
- Plantel, reputación, confianza, objetivo y último resultado derivados del estado activo.
- Inicialización cuando aún no hay partida, continuación de ocasiones y cierre de temporada/ofertas usando comandos existentes.

## Integración

El cliente reutiliza `invokeFunction` y `bestLineup`. `start` utiliza el once recomendado 4-4-2 equilibrado, anunciado en la interfaz: no hay un editor persistido del once en la pantalla anterior. Simular encadena `start` con `auto` solamente si quedan ocasiones. Jugar permite resolver `shoot` desde el menú; no modifica el motor. Las decisiones retienen UUID y expectedVersion ante respuesta incierta. Los errores 4xx liberan la acción y permiten actualizar; los fallos inciertos permiten reintentar la misma decisión. El componente se desmonta al cambiar la sesión.

El contrato no contiene fechas reales. Los escudos oficiales se cargan desde la URL del proveedor que trae el dataset (`docs/dataset.md`); si no hay escudo o la imagen falla, se muestran las iniciales del club. La liga de ocho equipos es la competición de la carrera; el origen de planteles sigue siendo el dataset existente. No se agregaron fechas, clubes, resultados ni clasificaciones estáticas en la aplicación.

## Fondo

Asset: `public/images/career-stadium.png`. Generado con herramienta integrada image_gen, sin CLI ni API propia. Prompt utilizado:

> Create a photorealistic panoramic football stadium interior at night, seen from high in the stands, full wide pitch visible in lower half, grandstands and roof structure, subtle floodlights, cinematic premium sports game atmosphere. Forest green and charcoal palette with soft warm ivory lights, restrained muted lime grass. Background asset for a dark football career game dashboard: low contrast, dark upper area, detailed but quiet, no UI, no text, no logos, no prominent people. Wide 16:9 landscape.

Se aplica oscurecimiento en CSS manteniendo los tokens verde/crema/lima. La imagen es decorativa, no representa el estadio de un club concreto.

## Verificación y límites

- Pruebas unitarias nuevas: fixture actual, ventana de tabla, temporada terminada y conservación del cuerpo de decisión en reintento.
- Navegador Edge headless: render desktop; tabla de ocho clubes; calendario de 14 jornadas; simulación con pérdida de respuesta después de commit y reintento sin duplicados; disparo manual; recarga; cuatro pestañas a 390 px sin desbordamiento ni excepciones.
- Evidencia: `docs/evidencias/career-dashboard-browser.json` y capturas desktop/móvil.
- La prueba de navegador intercepta HTTP, usa sesión de prueba y el motor real. No demuestra aislamiento RLS ni conectividad cloud. No se configuraron credenciales, ejecutaron migraciones ni desplegó.
- Pendientes del issue amplio: edición de once, narrativa integrada, ensayo cloud con dos cuentas, carga/resiliencia y revisión humana.

Next.js generó AGENTS.md/CLAUDE.md al ejecutar el servidor de desarrollo. No son cambios funcionales de esta pantalla.

## Ampliación 30/10/2026

Equipo ahora permite editar formación, táctica y titulares, con validación por posición antes de Jugar/Simular. El borrador se conserva por carrera/dataset/temporada/club en este navegador y se confirma al iniciar el encuentro. Un partido en curso bloquea su edición. La cancha del mano a mano representa un tiro únicamente tras recibir su evento confirmado; trayectoria visual ilustrativa, sin revelar decisiones privadas del arquero. Respeta reduced-motion. La crónica solicita narrative para el último partido confirmado, valida su identidad carrera/temporada/fixture y renderiza texto plano; fallo o demora deja resultado visible sin bloquear avance. Editor y crónica se separaron en componentes. GPT-6 Luna verifica navegador por pedido de Tomás. Verificación cloud y revisión humana siguen pendientes.

Verificación real local del 30/10: db:test aprobó 30 comprobaciones SQL. test:game-integration aprobó inicialización, idempotencia, aislamiento, 14 jornadas/56 encuentros, cambio de temporada y concurrencia. test:narrative-http aprobó fallback persistido, rechazo de suplantación y aislamiento, sin llamadas al proveedor. El script de narrativa se corrigió para contemplar que start puede cerrar una jornada sin ocasiones controlables. npm run check aprobó lint/tipos/194 pruebas/build; cuatro pruebas adicionales de borrador también aprobaron. La evidencia de narrativa está en docs/evidencias/narrative-http.json.

## Estado de la interfaz al 03/11/2026

El menú Central usa dos filas y muestra la tabla completa de ocho clubes. Durante la carga inicial se presenta un estado sobre el estadio hasta disponer del juego, evitando el cambio de medidas del encabezado.

Jugar y Simular abren la preparación en `/carrera/partido` con el borrador elegido. El botón «Empezar partido» envía `start`; Simular encadena `auto` cuando corresponde. Las ocasiones manuales abren el minijuego al aceptar «Patear». El resultado transitorio del remate desaparece a los 1400 ms, incluido el último remate. La cronología separa local/visitante y tiene scroll interno oscuro. El regreso con `?volver=partido` carga automáticamente la carrera.

Los bloques de vestuario y crónica se retiraron de la interfaz por pedido del usuario. El servicio de narrativa sigue disponible, pero estos recorridos ya no lo invocan. Posesión, expulsiones y comentarios originales por jugada no existen en el contrato. Se muestran los eventos y resultados confirmados; el reloj avanza entre bloques devueltos por el motor, sin simulación temporal continua.

Las pruebas de navegador versionadas se actualizaron para el flujo actual. La API se intercepta y el motor es real. Estas comprobaciones verifican navegación, decisiones y presentación; la evidencia cloud anterior corresponde al frontend que existía cuando se produjo.

### Crónica final del partido · 28/11/2026

La vista de partido vuelve a usar el componente existente `MatchNarrative`, exclusivamente después de confirmar el encuentro. Solicita `careers` para validar la identidad del relato y llama a `narrative` con la temporada y el fixture finalizados. El servidor recupera su entrada persistida o usa la reserva de generación existente; no se introduce otro proveedor ni otro almacenamiento. El panel muestra párrafos bajo la cronología, carga discreta o indisponibilidad sin bloquear el regreso a Carrera. La presentación no muestra el origen del texto. Las pruebas de navegador interceptan HTTP y verifican identidad, errores, recarga y viewport en escritorio/móvil.

Actualización de distribución: la cronología mantiene su altura durante la simulación y al finalizar. La crónica se agrega debajo con el mismo ancho y sin comprimir acontecimientos. El documento permite scroll vertical y el relato crece naturalmente, reemplazando el requisito anterior de encajar el final en un viewport.

Actualización de retorno y abandono: Carrera muestra el estadio durante la recuperación de sesión/carrera para evitar el formulario intermedio. Se retiran enlaces de salida del prepartido y de la simulación; el final mantiene «Volver a Carrera». La posesión es una estimación visual determinista, etiquetada como simulada, cuyos porcentajes suman 100. `readSettledGame` resuelve encuentros interrumpidos mediante `auto`, conservando los controles de versión y limitando solicitudes de salida a su fixture/temporada. Si una pestaña se cierra sin conexión, la próxima carga completa el encuentro antes de permitir interacciones. Salir del prepartido no inicia el motor.
