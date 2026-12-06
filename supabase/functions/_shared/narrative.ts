import { validateNarrative, type Narrative } from "./contracts.ts";

export const HUMOR_THEMES = ["barra", "apagon", "arbitro_comprado", "intoxicacion", "apuestas", "hinchada"] as const;
export type HumorTheme = typeof HUMOR_THEMES[number];

/** Built on the server from a persisted result after ownership verification.
 * `confirmed` is a precondition, not proof of persistence or authorization.
 * matchId must identify the result across careers and seasons.
 */
export interface NarrativeContext {
  readonly version: 1;
  readonly confirmed: true;
  readonly matchId: string;
  readonly home: Readonly<{ id: string; name: string; goals: number }>;
  readonly away: Readonly<{ id: string; name: string; goals: number }>;
  readonly humor: Readonly<{ mode: "fictional"; theme: HumorTheme }>;
  readonly playoff?: Readonly<{ stage: "semifinal" | "final"; winner: string; homePenalties: number | null; awayPenalties: number | null }>;
}

function record(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).sort().join(",") !== [...keys].sort().join(",")) {
    throw new Error("INVALID_NARRATIVE_CONTEXT");
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, max: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > max ||
      /[\u0000-\u001f\u007f<>]/.test(value)) throw new Error("INVALID_NARRATIVE_CONTEXT");
  return value.trim();
}

function team(value: unknown): NarrativeContext["home"] {
  const x = record(value, ["id", "name", "goals"]);
  if (typeof x.goals !== "number" || !Number.isSafeInteger(x.goals) || x.goals < 0) {
    throw new Error("INVALID_NARRATIVE_CONTEXT");
  }
  return Object.freeze({ id: text(x.id, 120), name: text(x.name, 100), goals: x.goals });
}

/** Strict allowlist keeps private fields and invented sporting events out. */
export function parseNarrativeContext(input: unknown): NarrativeContext {
  const hasPlayoff = Boolean(input && typeof input === "object" && "playoff" in input);
  const x = record(input, ["version", "confirmed", "matchId", "home", "away", "humor", ...(hasPlayoff ? ["playoff"] : [])]);
  const humor = record(x.humor, ["mode", "theme"]);
  if (x.version !== 1 || x.confirmed !== true || humor.mode !== "fictional" ||
      !HUMOR_THEMES.includes(humor.theme as HumorTheme)) throw new Error("INVALID_NARRATIVE_CONTEXT");
  const home = team(x.home), away = team(x.away);
  if (home.id === away.id) throw new Error("INVALID_NARRATIVE_CONTEXT");
  let playoff: NarrativeContext["playoff"];
  if (hasPlayoff) {
    const p = record(x.playoff, ["stage", "winner", "homePenalties", "awayPenalties"]);
    if (!["semifinal", "final"].includes(String(p.stage)) || ![home.id, away.id].includes(String(p.winner))) throw new Error("INVALID_NARRATIVE_CONTEXT");
    const tied = home.goals === away.goals;
    const h = p.homePenalties, a = p.awayPenalties;
    if (tied ? typeof h !== "number" || !Number.isSafeInteger(h) || h < 0 || typeof a !== "number" || !Number.isSafeInteger(a) || a < 0 || h === a || p.winner !== (h > a ? home.id : away.id)
      : h !== null || a !== null || p.winner !== (home.goals > away.goals ? home.id : away.id)) throw new Error("INVALID_NARRATIVE_CONTEXT");
    playoff = Object.freeze({ stage: p.stage as "semifinal" | "final", winner: p.winner as string, homePenalties: h as number | null, awayPenalties: a as number | null });
  }
  return Object.freeze({
    version: 1, confirmed: true, matchId: text(x.matchId, 160), home, away,
    humor: Object.freeze({ mode: "fictional", theme: humor.theme as HumorTheme }),
    ...(playoff ? { playoff } : {}),
  });
}

/** Escenas de la tribuna que ganó. `{lado}` es la hinchada ganadora y `{otro}` la que perdió. */
const winScenes: Record<HumorTheme, readonly string[]> = {
  barra: [
    "La barra {lado} desplegó un trapo gigante que decía «Gracias por existir» y por primera vez en el año nadie lo leyó con ironía. El jefe se subió al paravalanchas: «¡Hoy no se apreta a nadie, hoy se abraza! ¡Y un aplauso para el utilero, que también se lo merece!».",
    "En la popular {lado} los muchachos de la barra lloraban como chicos. «Media vida yendo a la cancha para ver esto, hermano. ¡Que me entierren con esta camiseta!», decía uno abrazado a un desconocido. Desde la tribuna {otro} alguien gritó que era suerte; le contestaron con una canción inventada en el momento que ya es himno.",
  ],
  apagon: [
    "Se cortó la luz en pleno festejo de la tribuna {lado} y no importó nada: prendieron los celulares y armaron un cielo de estrellas. «¡Ni la luz nos para, la puta madre!», gritaba una abuela bailando arriba de un escalón. En la tribuna {otro} aprovecharon la oscuridad para irse sin que nadie los viera.",
    "Cuando volvió la luz, la hinchada {lado} seguía cantando exactamente donde la había dejado. «¡Que se corte de nuevo, así esto no termina nunca!», pidió uno. El electricista salió en andas: dicen que ya es cábala y que le ofrecieron el carnet de socio vitalicio.",
  ],
  arbitro_comprado: [
    "En la tribuna {otro} gritaban «¡Árbitro comprado!» y en la tribuna {lado} contestaban: «¡Si está comprado, que lo devuelvan, que los nuestros juegan solos igual!». Al final un hincha le mandó un beso al juez: «Hoy te perdono todo, pelado. Hasta lo del clásico».",
    "Por una vez nadie se acordó del árbitro en la tribuna {lado}. «¿Quién dirigió? Ni idea, hermano, yo miraba a los nuestros», decía un pibe con la cara pintada. Del otro lado buscaban culpables con lupa; en la tribuna {lado} buscaban dónde seguir la fiesta.",
  ],
  intoxicacion: [
    "Medio sector {lado} pasó por el puesto de choripán de dudosa procedencia y nadie se arrepiente: «Me duele la panza, pero de tanto gritar», juraba uno. El chorivendedor anunció que la próxima fecha invita la casa, porque «con este equipo hasta la morcilla sale rica».",
    "La única intoxicación del día fue de alegría: un señor de la platea {lado} se tomó tres cafés de la emoción y terminó dirigiendo a la hinchada con un paraguas. «¡Este equipo me baja la presión!», le dijo al médico, que también estaba cantando.",
  ],
  apuestas: [
    "En la tribuna {lado} un tío confesó que apostó el asado familiar a favor de los suyos: «Mi suegra no me habla hace meses, pero hoy la invito yo». En la tribuna {otro} un vecino rompió su boleta en mil pedacitos y la tiró como papelito: «Al menos que sirva para el recibimiento de la próxima».",
    "«Le jugué a los míos como todos los domingos y por fin cobro», lloraba un hincha de la tribuna {lado} mostrando la boleta como si fuera una reliquia. Ya anunció que con la plata se compra la camiseta nueva y una bandera para el abuelo.",
  ],
  hinchada: [
    "La hinchada {lado} no se quería ir: cantaron hasta que apagaron las luces y siguieron en la vereda. «¡Esto es lo que vinimos a ver, la puta madre! ¡Que me renueven el abono de por vida!», gritaba uno colgado del alambrado. Un nene preguntó si siempre era así. «No, pibe. Disfrutalo».",
    "En la tribuna {lado} se armó un abrazo de desconocidos que duró más que el segundo tiempo. Una abuela repartía caramelos: «Cábala de mi marido, que en paz descanse; hoy se los gané yo». La tribuna {otro} se fue en silencio, masticando bronca y prometiendo volver.",
  ],
};

/** Escenas del empate: la tribuna no sabe si festejar o putear. */
const drawScenes: Record<HumorTheme, readonly string[]> = {
  barra: [
    "La barra cayó a apretar al plantel: «¡Dos pases seguidos, la concha de su madre! ¡Cobran como profesionales y se tropiezan con la raya de cal!». El capitán pidió bancar el proyecto. «¿Qué proyecto, hermano? ¡Están haciendo mierda el club en cómodas cuotas!».",
    "La barra no sabía si apretar o aplaudir. «¿Esto es un punto ganado o dos perdidos?», preguntó el jefe. Hubo asamblea en el paravalanchas y se votó por mayoría seguir cantando, pero con cara de pocos amigos.",
  ],
  apagon: [
    "Se cortó la luz y la popular se vino abajo: «¡No la prendas, la puta que te parió, que por fin dejamos de ver esta mierda!». Cuando apareció el electricista, lo silbaron más que al plantel. «¡El único que nos da una alegría y lo quieren arreglar!».",
    "Se cortó la luz justo al final y media cancha lo tomó como una señal. «Ni el estadio se anima a decidir», dijo uno. Cuando volvió, las dos hinchadas seguían discutiendo exactamente lo mismo que antes.",
  ],
  arbitro_comprado: [
    "«¡Árbitro comprado, ladrón de mierda!», gritó uno pegado al alambrado. El de al lado ni se levantó: «Dejá de llorar por el árbitro, boludo. A estos les pagan para jugar y tampoco cumplen el contrato».",
    "Las dos hinchadas coincidieron por primera vez en la historia: el culpable era el árbitro. «¡Nos robó a los dos, este tipo es un artista!», gritaba uno. El juez se fue saludando a ambas tribunas, que lo puteaban en perfecta armonía.",
  ],
  intoxicacion: [
    "Del vestuario salió la versión de una intoxicación en la concentración. «¡Dejen de echarle la culpa al pollo, manga de muertos!», contestó la platea. «¡Yo me intoxico todos los domingos viendo esta mierda y el lunes voy a laburar igual!».",
    "El choripán del puesto de la esquina repartió justicia: a las dos hinchadas les cayó igual de pesado. «Por lo menos en algo quedamos parejos de verdad», dijo uno desde la fila del baño.",
  ],
  apuestas: [
    "«¡Estos hijos de puta juegan por las apuestas!», explotó uno de la popular. «¡Entonces que apuesten a dar dos pases seguidos, a ver si se llenan de guita de una vez!», le contestaron. Otro pidió que investigaran al representante: «Ese sí que hizo negocio vendiéndonos estos paquetes».",
    "El único que festejó fue un señor que le había jugado a que nadie ganaba: «¡Toda la vida leyendo este deporte!», gritó, mientras las dos tribunas lo miraban como a un traidor.",
  ],
  hinchada: [
    "«¡Los van a rajar a todos, manga de perros! ¡No pueden ser tan hijos de puta con la pelota!», bajó de la tribuna. Un socio se tapó los ojos: «Pagué la cuota, me peleé con mi mujer y me comí dos bondis para ver esta mierda. ¡El boludo soy yo, que encima vuelvo la semana que viene!».",
    "«Ni fu ni fa», resumió un socio vitalicio, y la frase se volvió canción en las dos tribunas. Hubo aplausos tibios, algún silbido y la promesa de siempre: «La que viene es nuestra».",
  ],
};

const WIN_TITLES = ["la tribuna {lado} no se quiere ir", "fiesta en la tribuna {lado}", "la tribuna tiene su propio análisis"] as const;
const DRAW_TITLES = ["la tribuna tiene su propio análisis", "nadie sabe si festejar"] as const;

/** Variante estable por partido (otros bits que los del tema, que elige el servidor). */
function variant(matchId: string, count: number) {
  const hash = Array.from(matchId).reduce((n, c) => (Math.imul(n, 33) ^ c.charCodeAt(0)) >>> 0, 5381);
  return (hash >>> 4) % count;
}

/** Pure, versioned fallback: no clock, random source, network or state writes.
 * Fiction is explicitly labelled and never used as engine events.
 */
export function buildFallbackNarrative(input: NarrativeContext): Narrative {
  const context = parseNarrativeContext(input);
  const { home, away } = context;
  const homeWon = context.playoff ? context.playoff.winner === home.id : home.goals > away.goals;
  const draw = home.goals === away.goals && !context.playoff;
  const outcome = draw ? "Empate" : homeWon ? "Victoria local" : "Victoria visitante";
  // Cuando hay ganador, la escena celebra con su hinchada (y le deja algo a la otra).
  const lado = homeWon ? "local" : "visitante", otro = lado === "local" ? "visitante" : "local";
  const pool = draw ? drawScenes[context.humor.theme] : winScenes[context.humor.theme];
  const titles = draw ? DRAW_TITLES : WIN_TITLES;
  const fill = (text: string) => text.replaceAll("{lado}", lado).replaceAll("{otro}", otro);
  const p = context.playoff;
  const winner = homeWon ? home.name : away.name;
  const summary = p
    ? `${p.stage === "final" ? "Final" : "Semifinal"} en cancha neutral. Resultado confirmado a los 90 minutos: ${home.name} ${home.goals} - ${away.goals} ${away.name}.${p.homePenalties !== null ? ` Penales: ${p.homePenalties} - ${p.awayPenalties}.` : ""} ${winner} ${p.stage === "final" ? "es campeón del torneo" : "avanza a la final"}.`
    : `Resultado confirmado: ${home.name} (local) ${home.goals} - ${away.goals} ${away.name} (visitante). ${outcome}.`;
  return validateNarrative({
    matchId: context.matchId,
    title: `${outcome}: ${fill(titles[variant(context.matchId + "#t", titles.length)])}`,
    body: `${summary}\n\nFolclore de tribuna (ficción): ${fill(pool[variant(context.matchId, pool.length)])}`,
  }, context.matchId);
}
