import { GOV_LABEL } from "./content";
import { genCivName, genCultureName } from "./names";
import { chance, pick, randInt, shuffle, type Rng } from "./rng";
import type {
  Attitude,
  Civilizacion,
  Cultura,
  GovForm,
  HistoriaEvento,
  NameFamily,
  PlanetTipo,
  Rasgo,
  SuperTipo,
} from "./types";

const VALORES: Record<Rasgo, string[]> = {
  cientifica: ["verificacion", "archivo", "curiosidad"],
  militarista: ["honor", "disciplina", "frontera"],
  comerciante: ["trueque", "deuda sagrada", "ruta abierta"],
  mistica: ["augurio", "silencio", "ciclo"],
  pacifista: ["hospitalidad", "medida", "memoria"],
  nomada: ["partida", "cielo abierto", "no-raiz"],
  cibernetica: ["sincronia", "latencia cero", "copia"],
  democratica: ["consenso", "voto", "plaza"],
  colectivista: ["nido", "aporte", "nosotros"],
  individualista: ["nombre propio", "contrato", "fuga"],
  artistica: ["forma", "eco", "belleza util"],
};

function govFrom(rasgos: Rasgo[], rng: Rng): GovForm {
  if (rasgos.includes("cibernetica")) return pick(rng, ["red_neural", "colectivo"]);
  if (rasgos.includes("militarista")) return pick(rng, ["junta_militar", "monarquia"]);
  if (rasgos.includes("comerciante")) return pick(rng, ["liga_mercantil", "corporacion"]);
  if (rasgos.includes("mistica")) return pick(rng, ["teocracia", "consejo_anciano"]);
  if (rasgos.includes("democratica") || rasgos.includes("cientifica")) return pick(rng, ["democracia", "colectivo"]);
  if (rasgos.includes("nomada")) return pick(rng, ["consejo_anciano", "enjambre"]);
  if (rasgos.includes("colectivista")) return pick(rng, ["colectivo", "enjambre"]);
  return pick(rng, ["monarquia", "democracia", "consejo_anciano"]);
}

function culturaDe(rng: Rng, family: NameFamily, rasgos: Rasgo[], gov: GovForm): Cultura {
  const primary = rasgos[0] ?? "pacifista";
  const valores = shuffle(rng, [...(VALORES[primary] ?? ["medida"]), ...(VALORES[rasgos[1] ?? primary] ?? [])]).slice(0, 3);
  const filosofia = pick(rng, [
    "El cielo no es un techo, es un archivo.",
    "Quien no nombra, no posee.",
    "La deuda se paga en orbitas.",
    "Toda raiz es un acuerdo temporal.",
    "La guerra es un lenguaje; prefieren no hablarlo.",
    "La maquina recita la plegaria antigua.",
    "El consenso es mas lento que la nave, y mas duradero.",
    "Lo sagrado no se extrae; se visita.",
  ]);
  const estiloEconomico = rasgos.includes("comerciante")
    ? "Rutas y peajes"
    : rasgos.includes("cientifica")
      ? "Patrocinio academico"
      : rasgos.includes("colectivista")
        ? "Aporte comun"
        : rasgos.includes("militarista")
          ? "Botin y racion"
          : "Trueque mixto";
  const posturaMilitar = rasgos.includes("militarista")
    ? "Disuasion armada"
    : rasgos.includes("pacifista")
      ? "Defensa simbolica"
      : rasgos.includes("nomada")
        ? "Huir para volver"
        : "Guarnicion limitada";
  const relacionTech = rasgos.includes("cibernetica")
    ? "Simbiosis maquina-cuerpo"
    : rasgos.includes("mistica")
      ? "Tecnologia como rito"
      : rasgos.includes("cientifica")
        ? "Metodo y archivo"
        : "Herramienta, no altar";
  return {
    nombre: genCultureName(rng, family),
    valores: valores.map((v) => v.trim()),
    gobierno: gov,
    filosofia,
    estiloEconomico,
    posturaMilitar,
    relacionTech,
  };
}

function causalHistory(rng: Rng, nombre: string, rasgos: Rasgo[], tipo: PlanetTipo, edad: number, tech: number): HistoriaEvento[] {
  const events: HistoriaEvento[] = [];
  let year = Math.max(40, Math.floor(edad * 0.08));
  const push = (texto: string, causa: string, gap = randInt(rng, 80, 420)) => {
    year = Math.min(edad - 10, year + gap);
    events.push({ anno: year, texto, causa });
  };

  const origin = tipo === "Oceanico"
    ? "aprendieron a leer las mareas y salieron de los atolones"
    : tipo === "Volcanico"
      ? "domaron la caldera y forjaron el primer metal"
      : tipo === "Helado"
        ? "excavaron ciudades bajo el hielo para no morir de noche"
        : tipo === "Selvatico"
          ? "pactaron con el dosel y dejaron de quemar el bosque"
          : tipo === "Cristalino"
            ? "oyeron el planeta cantar y copiaron su frecuencia"
            : tipo === "Gaseoso"
              ? "alzaron ciudades-globo sobre el ojo de la tormenta"
              : "siguieron los oasis y unieron las tribus del polvo";
  push(`${nombre} ${origin}.`, "origen");

  if (rasgos.includes("cientifica") || tech >= 6) {
    push(`Descubrieron un principio de fusion y reescribieron su calendario.`, "ciencia");
    if (chance(rng, 0.7)) {
      push(`Una crisis energetica dividio academias y casas.`, "cisma");
      if (rasgos.includes("militarista") || chance(rng, 0.45)) {
        push(`Surgio una faccion armada que prometia racionar el fuego.`, "facción");
        push(`La faccion fue derrotada; el archivo volvio a las plazas.`, "resolucion");
      }
    }
  } else if (rasgos.includes("comerciante")) {
    push(`Fundaron una liga para tasar las orbitas interiores.`, "liga");
    push(`Una guerra de recursos corto las rutas durante una generacion.`, "guerra");
    push(`Reabrieron el comercio con un tratado de peajes sagrados.`, "paz");
  } else if (rasgos.includes("militarista")) {
    push(`Una junta unifico los clanes bajo una sola orbita de guerra.`, "unificacion");
    if (chance(rng, 0.5)) push(`Fracaso una campana contra un mundo vecino y nacio la doctrina de la espera.`, "derrota");
    else push(`Tomaron un satelite y lo convirtieron en atalaya permanente.`, "conquista");
  } else if (rasgos.includes("mistica")) {
    push(`Un eclipse fue leido como pacto y nacio el rito del umbral.`, "rito");
    push(`Los sacerdotes prohibieron una maquina; los tecnicos la escondieron.`, "tabu");
  } else if (rasgos.includes("nomada")) {
    push(`Abandonaron las ciudades de la costa cuando el clima giro.`, "exodo");
    push(`Aprendieron a vivir en naves-arca entre dos cosechas.`, "arca");
  } else if (rasgos.includes("cibernetica")) {
    push(`Una mente de archivo reclamo voto en el consejo.`, "ia");
    push(`Pactaron limites: la red sueña, el cuerpo decide.`, "pacto");
  } else {
    push(`Una hambruna corto la era y reordeno las casas.`, "crisis");
    push(`Se restablecio un gobierno ${GOV_LABEL[govFrom(rasgos, rng)].toLowerCase()}.`, "orden");
  }

  if (tech >= 8) push(`Alcanzaron el viaje orbital y dejaron ofrendas en la luna mas fria.`, "orbita");
  if (events.length < 3) push(`Una generacion de paz les enseño a temer el silencio mas que la guerra.`, "pausa");
  return events.slice(0, 6);
}

export function actitudInicial(rng: Rng, rasgos: Rasgo[], superTipo: SuperTipo, memoria: number): Attitude {
  if (superTipo === "sagrado") return pick(rng, ["desconfiado", "devoto", "neutral"]);
  if (superTipo === "fortaleza" || rasgos.includes("militarista")) return pick(rng, ["desconfiado", "hostil", "neutral"]);
  if (rasgos.includes("pacifista") || rasgos.includes("comerciante")) return pick(rng, ["neutral", "interesado", "amigable"]);
  if (memoria < -20) return "hostil";
  if (memoria > 25) return "amigable";
  return pick(rng, ["neutral", "desconfiado", "interesado"]);
}

export function genCivilizacion(
  rng: Rng,
  opts: {
    family: NameFamily;
    tipo: PlanetTipo;
    superTipo: SuperTipo;
    turno?: number;
    used: Set<string>;
    tendencia?: Rasgo;
  },
): Civilizacion {
  const turno = opts.turno ?? 0;
  const rasgos = shuffle(rng, [
    opts.tendencia ?? pick(rng, ["cientifica", "militarista", "comerciante", "mistica", "pacifista"]),
    ...shuffle(rng, ["colectivista", "individualista", "artistica", "nomada", "cibernetica", "democratica", "pacifista", "militarista"] as Rasgo[]),
  ]).filter((v, i, a) => a.indexOf(v) === i).slice(0, randInt(rng, 2, 3)) as Rasgo[];
  if (opts.superTipo === "fortaleza" && !rasgos.includes("militarista")) rasgos[0] = "militarista";
  if (opts.superTipo === "mente" && !rasgos.includes("cientifica")) rasgos[0] = "cientifica";
  if (opts.superTipo === "fabrica" && !rasgos.includes("cibernetica")) rasgos.push("cibernetica");
  if (opts.superTipo === "sagrado" && !rasgos.includes("mistica")) rasgos[0] = "mistica";
  if (opts.superTipo === "nexo" && !rasgos.includes("comerciante")) rasgos[0] = "comerciante";

  const nombre = genCivName(rng, opts.family, opts.used);
  const edad = randInt(rng, 420, 28000);
  const techBoost = Math.min(3, Math.floor(turno / 10));
  let tech = Math.min(10, randInt(rng, 2, 8) + techBoost + (rasgos.includes("cientifica") ? 2 : 0));
  let felicidad = randInt(rng, 28, 88) + (rasgos.includes("pacifista") ? 8 : 0);
  let militarismo = randInt(rng, 8, 82) + (rasgos.includes("militarista") ? 18 : 0) - (rasgos.includes("pacifista") ? 16 : 0);
  if (opts.superTipo === "antiguo") {
    tech = 15;
    felicidad = 92;
    militarismo = randInt(rng, 18, 48);
  } else if (opts.superTipo === "fortaleza") {
    militarismo = Math.max(militarismo, 86);
    tech = Math.max(tech, 8);
  } else if (opts.superTipo === "mente") {
    tech = Math.max(tech, 10);
    militarismo = Math.max(militarismo, 55);
  }
  tech = Math.min(opts.superTipo === "antiguo" ? 15 : 10, tech);
  felicidad = Math.max(5, Math.min(99, felicidad));
  militarismo = Math.max(0, Math.min(100, militarismo));
  const gov = govFrom(rasgos, rng);
  const cultura = culturaDe(rng, opts.family, rasgos, gov);
  const cronica = causalHistory(rng, nombre, rasgos, opts.tipo, edad, tech);
  const historia = cronica.map((e) => `Año ${e.anno}: ${e.texto}`);
  const id = `c-${randInt(rng, 1e6, 9e8).toString(16)}`;
  const memoria = 0;
  return {
    id,
    nombre,
    edad,
    poblacion: randInt(rng, 2, 80) * 10 ** randInt(rng, 6, 10),
    rasgos,
    historia,
    cronica,
    tech,
    felicidad,
    militarismo,
    cultura,
    actitud: actitudInicial(rng, rasgos, opts.superTipo, memoria),
    memoria,
    hechos: [],
    migrado: false,
  };
}

export function loyalCiv(rng: Rng, used: Set<string>, primitive = false): Civilizacion {
  const c = genCivilizacion(rng, {
    family: primitive ? "tribal" : "colonial",
    tipo: "Oceanico",
    superTipo: "",
    used,
    tendencia: primitive ? "mistica" : "pacifista",
  });
  c.nombre = primitive ? `${c.nombre} (Despertados)` : `${c.nombre} (Leales al Imperio)`;
  c.tech = primitive ? 1 : 2;
  c.felicidad = primitive ? 70 : 90;
  c.militarismo = primitive ? 10 : 14;
  c.rasgos = primitive ? ["pacifista", "mistica"] : ["pacifista", "colectivista"];
  c.actitud = "amigable";
  c.memoria = 30;
  return c;
}

export function refreshAttitude(civ: Civilizacion): Attitude {
  const m = civ.memoria;
  if (m <= -50) return "hostil";
  if (m <= -18) return "desconfiado";
  if (m >= 55 && civ.rasgos.includes("mistica")) return "devoto";
  if (m >= 40) return "amigable";
  if (m >= 15) return "interesado";
  if (civ.rasgos.includes("militarista") && m < 10) return "desconfiado";
  if (m <= -5) return "temeroso";
  return "neutral";
}

export function remember(civ: Civilizacion, delta: number, hecho: Civilizacion["hechos"][number]) {
  civ.memoria = Math.max(-100, Math.min(100, civ.memoria + delta));
  if (!civ.hechos.includes(hecho)) civ.hechos.push(hecho);
  civ.actitud = refreshAttitude(civ);
}

export function rippleMemory(
  sistemas: { planetas: { id: string; civ: Civilizacion | null }[] }[],
  originId: string | null,
  delta: number,
  hecho: Civilizacion["hechos"][number],
  pred?: (civ: Civilizacion) => boolean,
) {
  for (const s of sistemas) {
    for (const p of s.planetas) {
      if (!p.civ) continue;
      if (originId && p.id === originId) continue;
      if (pred && !pred(p.civ)) continue;
      remember(p.civ, delta, hecho);
    }
  }
}

