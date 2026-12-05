import type { ReactNode } from 'react';
import { ATTACK } from './attack';
import type { MiniProps } from './core';
import { DEFENSE } from './defense';
import { MANAGER } from './manager';
import { OFFICE } from './office';
import { TRAINING } from './training';

/** De dónde sale la habilidad con la que se juega: stat del jugador o stat del DT. */
export type StatSource = 'attack' | 'defense' | 'saves' | 'fisico' | 'lectura' | 'temple' | 'liderazgo';
export interface GameInfo { name: string; desc: string; steps: string[]; stat: StatSource; render: (p: MiniProps) => ReactNode }

const G = (name: string, stat: StatSource, desc: string, steps: string[]) => ({ name, stat, desc, steps });

const ATTACK_INFO: Record<string, Omit<GameInfo, 'render'>> = {
  timing: G('Timing de pegada', 'attack', 'Elegí palo y pegale cuando el anillo se cierra sobre ese palo.', ['Elegí a qué palo patear (flecha o tocando el arco).', 'Aparece un anillo sobre ese palo: tocá cuando el anillo naranja se pone lima sobre el círculo blanco.', 'Cuanto más justo, más precisión.']),
  volea: G('Volea en el aire', 'attack', 'La pelota cae de un centro y hay que pegarle en el punto justo.', ['Mirá caer la pelota.', 'Tocá cuando el anillo coincide con el círculo.', 'El palo lo decide de dónde viene el centro.']),
  cabeza: G('Remate de cabeza', 'attack', 'Llega el centro: elegí el momento de saltar.', ['El centro viene desde la izquierda.', 'Tocá para saltar cuando llega al anillo.', 'Temprano o tarde, el cabezazo sale débil.']),
  picada: G('Picada o fuerte', 'attack', 'Elegí el tipo de remate y frená la barra.', ['Colocada, fuerte (zona chica, más premio) o picada.', 'Elegí palo.', 'Frená el cursor en la franja lima.']),
  'leer-arquero': G('Leer al arquero', 'attack', 'El arquero amaga antes del remate: patealo al otro lado.', ['Mirá para dónde amaga el arquero.', 'Disparale cuando la mira pase por un ángulo del lado contrario.']),
  'primer-palo': G('Primer palo, segundo palo', 'attack', 'Tres arcos se apagan de a uno: pateá al que queda encendido.', ['Mirá cuál queda encendido.', 'Tocalo (o la flecha) antes de que se acabe el tiempo.']),
  'contra-reloj': G('Contra el reloj', 'attack', 'Contragolpe: tres segundos para elegir palo y patear.', ['Elegí palo rápido.', 'Frená la barra antes de que se acaben los 3 segundos.']),
  'tiro-libre': G('Tiro libre con barrera', 'attack', 'Altura para pasar la barrera y efecto para meterla.', ['Elegí palo.', 'Primera barra: altura. Segunda barra: efecto.', 'La precisión es el promedio de las dos.']),
  'penal-decisivo': G('Penal decisivo', 'attack', 'Penal con la tribuna encima: tiembla la cámara y la barra.', ['Elegí palo.', 'Frená la barra aunque tiemble: con más temple tiembla menos.']),
  clasico: G('Clásico especial', 'attack', 'Penal en el clásico: más presión y arquero más difícil.', ['Elegí tipo de remate y palo.', 'La barra es más chica y más rápida que en un partido común.']),
  pateador: G('Elegir al pateador', 'attack', 'Penal a favor: elegí quién patea según su temple.', ['Elegí al pateador.', 'Pateás con sus stats: los nerviosos patean con temblor.']),
  'pase-filtrado': G('Pase filtrado', 'attack', 'Soltá el pase cuando se abre el hueco entre dos defensores.', ['Los defensores se abren y se cierran.', 'Tocá cuando el anillo coincide (hueco más abierto).', 'Después definís eligiendo palo.', 'Al final definís: elegí palo y pegale con el anillo (la jugada te agranda la ventana).']),
  triangulacion: G('Triangulación', 'attack', 'Memorizá el orden de los pases y tocalo antes que llegue el defensor.', ['Se muestran los números 1° a 4°.', 'Se esconden: tocá a los compañeros en ese orden.', 'Después definís.', 'Al final definís: elegí palo y pegale con el anillo (la jugada te agranda la ventana).']),
  'elegi-pase': G('Elegí el pase', 'attack', 'Tres compañeros, distinta marca: pasásela al más libre.', ['El círculo punteado muestra cuánto espacio tiene cada uno.', 'Tocá al que tiene el rival más lejos, tres veces.', 'Después definís.', 'Al final definís: elegí palo y pegale con el anillo (la jugada te agranda la ventana).']),
  'cambio-frente': G('Cambio de frente', 'attack', 'Pelotazo cruzado al extremo del otro lado.', ['Frená la barra de fuerza en la franja lima.', 'Si el extremo la baja, definís: elegí palo y pegale con el anillo.']),
  gambeta: G('Gambeta', 'attack', 'Repetí las flechas para dejar atrás a los defensores.', ['Aparecen cinco flechas.', 'Apretalas en orden (teclado o botones) antes del tiempo.', 'Después definís.', 'Al final definís: elegí palo y pegale con el anillo (la jugada te agranda la ventana).']),
  cano: G('Caño', 'attack', 'Tirá el caño cuando el defensor abre las piernas.', ['El defensor abre y cierra las piernas.', 'Tocá cuando el anillo coincide.', 'Después definís.', 'Al final definís: elegí palo y pegale con el anillo (la jugada te agranda la ventana).']),
  pared: G('Pared', 'attack', 'Dar y recibir, cada toque con su anillo.', ['Primer anillo: das el pase.', 'Segundo anillo: la recibís en carrera.', 'Después definís.', 'Al final definís: elegí palo y pegale con el anillo (la jugada te agranda la ventana).']),
  posesion: G('Posesión bajo presión', 'attack', 'Rondo rápido: siempre al compañero sin marca.', ['El que tiene la pelota está resaltado.', 'Tocá a un compañero SIN rival encima.', 'Si pasás al marcado o se acaba el tiempo, la perdés.', 'Al final definís: elegí palo y pegale con el anillo (la jugada te agranda la ventana).']),
  carrera: G('Carrera al balón', 'fisico', 'Tocá lo más rápido que puedas para ganarle el pique al defensor.', ['El primer toque larga la carrera.', 'Cada toque avanza más cuanto mejor físico.', 'Al final definís: elegí palo y pegale con el anillo (la jugada te agranda la ventana).']),
  control: G('Control orientado', 'attack', 'Acomodala hacia el espacio libre del césped.', ['Mirá dónde no hay rival.', 'Tocá la zona verde libre, tres veces.', 'Después definís.', 'Al final definís: elegí palo y pegale con el anillo (la jugada te agranda la ventana).']),
  rebote: G('Rebote en el área', 'attack', 'El arquero da rebote: llegá antes que el defensor.', ['Esperá la atajada.', 'Tocá la pelota suelta antes de que se cierre el anillo.']),
  duelo: G('Duelo de mirada', 'attack', 'Mano a mano de reflejos: tocá apenas aparece la señal.', ['Esperá el ¡YA!', 'Si tocás antes, perdés.', 'Al final definís: elegí palo y pegale con el anillo (la jugada te agranda la ventana).'])
};
const DEFENSE_INFO: Record<string, Omit<GameInfo, 'render'>> = {
  'atajar-penal': G('Atajar el penal', 'saves', 'Sos el arquero: leé la carrera del pateador y tirate.', ['El pateador se perfila hacia un lado (no siempre dice la verdad).', 'Elegí a qué lado tirarte antes del remate.', 'Sale el remate: tocá cuando el anillo sobre el guante se pone lima para estirarte.']),
  reflejos: G('Reflejos de arquero', 'saves', 'Tocá cada pelota que viene al arco antes de que entre.', ['Las pelotas crecen mientras se acercan.', 'Tocá cada una antes de que se cierre su anillo.']),
  'arco-chico': G('Arquero en el arco chico', 'saves', 'Diez remates rápidos en un arco chico.', ['Igual que reflejos, pero más rápido.']),
  achicar: G('Achicar el mano a mano', 'saves', 'Salí a cerrarle el ángulo al 9 en el momento justo.', ['El 9 encara solo.', 'Tocá cuando llega al anillo: temprano te pica, tarde te pasa.', 'Si te pasan, queda mano a mano: elegí lado y estirate con el anillo.']),
  barrida: G('Barrida justa', 'defense', 'Tirate a los pies cuando el anillo se cierra.', ['Temprano es falta, tarde se te va.', 'Si te pasan, queda mano a mano: elegí lado y estirate con el anillo.']),
  offside: G('Línea del offside', 'defense', 'Adelantá la línea justo cuando sale el pase.', ['Tocá cuando el anillo sobre el 10 coincide.', 'Bien hecho: bandera arriba.', 'Si te pasan, queda mano a mano: elegí lado y estirate con el anillo.']),
  bloqueo: G('Bloqueo en el área', 'defense', 'Poné el cuerpo ante el remate.', ['Tocá cuando el remate llega al anillo.', 'Si te pasan, queda mano a mano: elegí lado y estirate con el anillo.']),
  cruce: G('Cruce del central', 'defense', 'Leé el cuerpo del 9 y cerrá su carril.', ['El 9 se perfila hacia un carril (pista del rival).', 'Tocá el carril antes de que se acabe el tiempo.', 'Si te pasan, queda mano a mano: elegí lado y estirate con el anillo.']),
  despejar: G('Despejar el centro', 'defense', 'Tres centros: tocá el que va a tu arco.', ['Seguí las líneas punteadas.', 'Tocá la pelota cuya línea termina en tu arco.', 'Si te pasan, queda mano a mano: elegí lado y estirate con el anillo.']),
  marca: G('Marca personal', 'defense', 'Seguí al delantero rival sin perderlo.', ['Mové el mouse o el dedo por la cancha.', 'Tu marcador te sigue a su velocidad: tenelo dentro del círculo.', 'Si te pasan, queda mano a mano: elegí lado y estirate con el anillo.'])
};
const MANAGER_INFO: Record<string, Omit<GameInfo, 'render'>> = {
  'saque-arco': G('Saque de arco', 'liderazgo', 'Decidí salir corto o largo y jugá esa salida.', ['Elegí: corto o reventarla.', 'Corto: rondo de 4 pases. Siempre al compañero SIN rival encima; el que tiene la pelota está resaltado.', 'Largo: frená la barra de fuerza en la franja lima.']),
  'cambio-caliente': G('Cambio en caliente', 'liderazgo', 'Minuto 60: sacá al más cansado antes de que se acabe el tiempo.', ['Mirá el cansancio de cada uno.', 'Elegí antes de que termine la barra.']),
  charla: G('Charla del entretiempo', 'liderazgo', 'El mejor tono depende de cómo va el partido.', ['Elegí el tono según el marcador.', 'Después elegí el ajuste táctico.']),
  'leer-partido': G('Leer el partido', 'lectura', 'Mirá las estadísticas del primer tiempo y encontrá el problema.', ['Leé los números.', 'Elegí la explicación que encaja.', 'Cada partido trae estadísticas distintas.']),
  esquema: G('Cambio de esquema', 'lectura', 'Pasá de 4-4-2 a 4-3-3 arrastrando fichas.', ['Arrastrá cada ficha a un círculo punteado libre.', 'Llenalos todos antes del tiempo.']),
  arbitro: G('Discutir con el árbitro', 'temple', 'Fallo dudoso: decidí cómo reaccionar.', ['Elegí rápido: protestar, pedir revisión o arengar.']),
  'lectura-rival': G('Lectura del rival', 'lectura', 'Con las pistas del rival, elegí la táctica que lo contrarresta.', ['Leé las tres pistas.', 'Elegí el plan que las aprovecha.']),
  simon: G('Simon dice táctico', 'lectura', 'Repetí la secuencia de indicaciones antes del tiempo de cada toque.', ['Mirá cómo se encienden las indicaciones.', 'Repetilas en orden; cada toque tiene su tiempo límite.']),
  canto: G('Canto de la hinchada', 'liderazgo', 'Al ritmo del bombo, estilo Guitar Hero.', ['Las notas bajan por cuatro carriles.', 'Tocá el carril (o D F J K) cuando la nota llega al aro.', 'Tocar de más o fuera de tiempo resta.']),
  calma: G('Calma los nervios', 'temple', 'Mantené la aguja en la zona de calma.', ['La aguja se desvía sola.', 'Mantené ← o → para corregirla.'])
};
const OFFICE_INFO: Record<string, Omit<GameInfo, 'render'>> = {
  trivia: G('Trivia de la liga', 'lectura', 'Cinco preguntas con el dataset real de la Liga Profesional.', ['Respondé antes de que se acabe el tiempo de cada pregunta.']),
  adivina: G('Adiviná el jugador', 'lectura', 'Mirá las estadísticas y adiviná quién es.', ['Ataque, defensa y atajadas son pistas.', 'Elegí entre cuatro jugadores del mismo puesto.']),
  pronostico: G('Pronóstico', 'lectura', 'Pronosticá tres partidos y jugá la fecha.', ['Elegí L, E o V en cada partido.', 'Tocá "Jugar la fecha".']),
  memotest: G('Memotest de camisetas', 'lectura', 'Encontrá las parejas de camisetas de la liga.', ['Al principio se ven todas: memorizalas.', 'Encontrá las 8 parejas con la menor cantidad de intentos.']),
  conferencia: G('Conferencia de prensa', 'temple', 'Tres preguntas de los periodistas: elegí el tono.', ['Cada respuesta suma o resta con la prensa y el plantel.']),
  plantel: G('Recibir al plantel', 'lectura', 'Ordená a tus jugadores del que más ataca al que menos.', ['Tocalos en orden antes del tiempo.']),
  sopa: G('Sopa de letras', 'lectura', 'Encontrá apellidos de tu plantel.', ['Tocá la primera y la última letra de cada apellido.']),
  ojeo: G('Ojeo de juveniles', 'lectura', 'Elegí al juvenil con más potencial según lo que viste.', ['Lo que viste tiene margen de error: más lectura, menos error.']),
  fichaje: G('Negociar un fichaje', 'temple', 'Mandá ofertas sin pasarte ni agotar la paciencia del club.', ['Mové el deslizador y mandá la oferta.', 'Pagar de más resta; agotar la paciencia corta la negociación.'])
};
const TRAINING_INFO: Record<string, Omit<GameInfo, 'render'>> = {
  definicion: G('Definición', 'attack', 'Elegí palo y pegale con el anillo justo.', ['Elegí palo.', 'Tocá cuando el anillo sobre ese palo se pone lima.']),
  jueguitos: G('Jueguitos', 'fisico', 'Doce jueguitos sin que se caiga.', ['Tocá cuando la pelota baja al aro lima del pie.']),
  aire: G('Recuperar el aire', 'fisico', 'Respiración al ritmo del círculo.', ['Mantené apretado mientras crece, soltá mientras se achica.']),
  esquivar: G('Esquivar patadas', 'fisico', 'Conducción frenética entre barridas que aceleran.', ['Cambiá de carril con ← → o tocando cada mitad.', 'Cada vez más rápido y con barridas dobles.']),
  tanda: G('Tanda de práctica', 'attack', 'Tres penales (o atajadas si es arquero).', ['Pateá tres penales con el anillo de timing.'])
};

const build = (info: Record<string, Omit<GameInfo, 'render'>>, renders: Record<string, (p: MiniProps) => ReactNode>) =>
  Object.fromEntries(Object.entries(info).map(([id, i]) => [id, { ...i, render: renders[id] }])) as Record<string, GameInfo>;

export const GAMES = {
  attack: build(ATTACK_INFO, ATTACK),
  defense: build(DEFENSE_INFO, DEFENSE),
  dt: build(MANAGER_INFO, MANAGER),
  prep: build(OFFICE_INFO, OFFICE),
  training: build(TRAINING_INFO, TRAINING)
};
export type GameGroup = keyof typeof GAMES;
export const STAT_LABEL: Record<StatSource, string> = { attack: 'Ataque', defense: 'Defensa', saves: 'Atajadas', fisico: 'Físico', lectura: 'Lectura (DT)', temple: 'Temple (DT)', liderazgo: 'Liderazgo (DT)' };
