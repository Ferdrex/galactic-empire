import { genCivilizacion, loyalCiv as makeLoyal } from "./civ";
import { genPlanetNames, genStarName, nameAtKnowledge } from "./names";
import {
  biomeFor,
  colonizeCostFor,
  genDNA,
  genPhysics,
  genResources,
  lifeAndCivChance,
  pickSuper,
  pickType,
  superChance,
} from "./planet";
import { chance, derive, mix, randInt, randRange, type Rng } from "./rng";
import type { Dificultad, Planeta, Sistema, SuperTipo } from "./types";

export { loyalCiv } from "./civ";
export { colonizeCostFor as colonizeCost } from "./planet";
export { nameAtKnowledge };

export interface GenContext {
  used: Set<string>;
  turno: number;
  dificultad: Dificultad;
  worldSeed: number;
}

function emptyCtx(rng: Rng, turno: number, dificultad: Dificultad, worldSeed = 1): GenContext {
  void rng;
  return { used: new Set<string>(), turno, dificultad, worldSeed };
}

export function genPlaneta(
  rng: Rng,
  index: number,
  ctx: GenContext,
  starTipo: string,
  starName: string,
  allowSuper: boolean,
  sysSeed: number,
): Planeta {
  const tipo = pickType(rng, index, starTipo);
  const seed = mix(sysSeed, index * 7919 + 13);
  const dna = genDNA(rng, tipo, "");
  let superTipo: SuperTipo = "";
  if (allowSuper && (dna.rareza > 62 || chance(rng, superChance(ctx.turno, ctx.dificultad, dna.rareza)))) {
    superTipo = pickSuper(rng, tipo, dna);
  }
  const phys = genPhysics(rng, tipo, index, starTipo, superTipo);
  const dna2 = superTipo ? { ...dna, rareza: Math.max(dna.rareza, 72), valorEstrategico: Math.min(100, dna.valorEstrategico + 22) } : dna;
  const recs = genResources(rng, tipo, dna2, superTipo);
  const bioma = biomeFor(rng, tipo);
  const lc = lifeAndCivChance(tipo, dna2, phys.atmosfera, superTipo);
  let vida = chance(rng, lc.vida);
  if (superTipo && superTipo !== "tumba") vida = true;
  if (superTipo === "tumba") vida = chance(rng, 0.08);
  const ruin = superTipo === "tumba" || (!vida && chance(rng, 0.12 + dna2.rareza / 400));
  const names = genPlanetNames(rng, ctx.used, {
    tipo,
    superTipo,
    hasCiv: vida && (superTipo !== "tumba"),
    bioma,
    star: starName,
    ruin,
  });
  let civ = null;
  if (vida && superTipo !== "tumba" && (superTipo || chance(rng, lc.civ))) {
    civ = genCivilizacion(rng, {
      family: names.family,
      tipo,
      superTipo,
      turno: ctx.turno,
      used: ctx.used,
      tendencia: dna2.tendenciaCultural,
    });
    names.epico = `${names.nativo}, ${civ.cultura.nombre}`;
  }
  const anomalia = superTipo === "mente" || superTipo === "antiguo" || (dna2.rareza > 80 && chance(rng, 0.4));
  const senales = Boolean(civ) || anomalia || chance(rng, 0.15);
  return {
    id: `p-${sysSeed.toString(16)}-${index}`,
    nombre: names.catalogo,
    catalogo: names.catalogo,
    nombreNativo: names.nativo,
    nombreEpico: names.epico,
    nameOrigin: names.origin,
    nameFamily: names.family,
    tipo,
    radio: phys.radio,
    temp: phys.temp,
    grav: phys.grav,
    lunas: phys.lunas,
    atmosfera: phys.atmosfera,
    vida,
    bioma,
    recurso: recs.flavor,
    recursos: { primario: recs.primario, secundario: recs.secundario, oculto: recs.oculto },
    civ,
    estado: "",
    edificios: [],
    superTipo,
    esCapital: false,
    orbitRadius: 4.2 + index * 2.55,
    orbitSpeed: 0.06 + rng() * 0.14,
    orbitPhase: rng() * Math.PI * 2,
    spin: 0.16 + rng() * 0.38,
    lealtad: 50,
    unrest: "",
    conocimiento: "detectado",
    dna: dna2,
    seed,
    ruinas: ruin,
    senales,
    anomalia,
  };
}

function mapPos(rng: Rng): { mapX: number; mapY: number } {
  return { mapX: 8 + rng() * 84, mapY: 10 + rng() * 80 };
}

export function genSistema(rng: Rng, turno = 0, dificultad: Dificultad = "equilibrado", worldSeed = 1, used?: Set<string>): Sistema {
  const ctx: GenContext = { used: used ?? new Set(), turno, dificultad, worldSeed };
  const n = randInt(rng, 3, 7);
  const seed = randInt(rng, 1e6, 2e9);
  const starTipo = (() => {
    const r = rng();
    if (r < 0.38) return "Enana Amarilla";
    if (r < 0.58) return "Gigante Roja";
    if (r < 0.72) return "Enana Blanca";
    if (r < 0.86) return "Supergigante Azul";
    return "Pulsar";
  })();
  const star = genStarName(rng, ctx.used, starTipo);
  const planetas: Planeta[] = [];
  let supers = 0;
  for (let i = 0; i < n; i++) {
    const allow = supers < 1 || (turno > 6 && supers < 2 && chance(rng, 0.08));
    const p = genPlaneta(rng, i, ctx, starTipo, star.nombre, allow, seed);
    if (p.superTipo) supers += 1;
    planetas.push(p);
  }
  const pos = mapPos(rng);
  const abandonado = planetas.every((p) => !p.civ) && chance(rng, 0.12);
  return {
    id: `s-${seed.toString(16)}`,
    nombre: star.nombre,
    catalogo: star.catalogo,
    tipo: starTipo,
    edad: randInt(rng, 180, 12000),
    seed,
    planetas,
    discoveredTurn: turno,
    mapX: pos.mapX,
    mapY: pos.mapY,
    conocimiento: "detectado",
    anomalia: planetas.some((p) => p.anomalia),
    abandonado,
  };
}

export function revealSystem(sistema: Sistema, level: Planeta["conocimiento"]) {
  const order: Planeta["conocimiento"][] = ["desconocido", "detectado", "explorado", "estudiado", "conocido"];
  const i = order.indexOf(level);
  sistema.conocimiento = order[Math.max(order.indexOf(sistema.conocimiento), i)] ?? sistema.conocimiento;
  for (const p of sistema.planetas) {
    const pi = order.indexOf(p.conocimiento);
    if (pi < i) {
      p.conocimiento = level;
      p.nombre = nameAtKnowledge(p.catalogo, p.nombreNativo, p.nombreEpico, p.conocimiento, false);
    }
  }
}

export function genHomeSystem(rng: Rng, worldSeed = 1): Sistema {
  const ctx = emptyCtx(rng, 0, "equilibrado", worldSeed);
  const sistema = genSistema(rng, 0, "equilibrado", worldSeed, ctx.used);
  sistema.nombre = "Sistema Imperial";
  sistema.catalogo = "IMP-0";
  sistema.tipo = "Enana Amarilla";
  sistema.mapX = 50;
  sistema.mapY = 52;
  sistema.conocimiento = "conocido";
  sistema.abandonado = false;
  sistema.anomalia = false;

  const capital = sistema.planetas[0]!;
  capital.nombre = "Trono de Nebulae";
  capital.catalogo = "IMP-0a";
  capital.nombreNativo = "Trono de Nebulae";
  capital.nombreEpico = "Trono de Nebulae, Cuna de la Corona";
  capital.nameOrigin = "colonial";
  capital.nameFamily = "colonial";
  capital.tipo = "Oceanico";
  capital.radio = 6371;
  capital.temp = 18;
  capital.grav = 1;
  capital.lunas = 1;
  capital.atmosfera = "respirable";
  capital.vida = true;
  capital.bioma = "Arrecifes de cristal";
  capital.recurso = "Mareas energeticas";
  capital.recursos = {
    primario: { id: "energia", riqueza: 4, revelado: true },
    secundario: { id: "alimentos", riqueza: 3, revelado: true },
    oculto: { id: "conocimiento", riqueza: 3, revelado: false },
  };
  capital.civ = null;
  capital.estado = "colonia";
  capital.edificios = ["mina"];
  capital.superTipo = "";
  capital.esCapital = true;
  capital.orbitRadius = 5.2;
  capital.lealtad = 100;
  capital.unrest = "";
  capital.conocimiento = "conocido";
  capital.dna = {
    habitabilidad: 86,
    riqueza: 62,
    peligrosidad: 12,
    rareza: 40,
    estabilidad: 88,
    potencialColonial: 95,
    potencialCientifico: 55,
    valorEstrategico: 100,
    tendenciaCultural: "pacifista",
    calidadVida: 84,
  };
  capital.ruinas = false;
  capital.senales = false;
  capital.anomalia = false;
  sistema.planetas[0] = capital;

  if (sistema.planetas[1]) {
    const d = sistema.planetas[1];
    d.tipo = "Desertico";
    d.vida = false;
    d.civ = null;
    d.superTipo = "";
    d.estado = "";
    d.bioma = biomeFor(rng, "Desertico");
    d.atmosfera = "tenue";
    d.conocimiento = "conocido";
    d.nombre = nameAtKnowledge(d.catalogo, d.nombreNativo, d.nombreEpico, "conocido", false);
    d.lealtad = 50;
  }

  if (sistema.planetas[2]) {
    const p = sistema.planetas[2];
    const weak = genCivilizacion(rng, {
      family: "tribal",
      tipo: p.tipo,
      superTipo: "",
      used: ctx.used,
      tendencia: "pacifista",
    });
    weak.tech = 2;
    weak.militarismo = 16;
    weak.felicidad = 74;
    weak.rasgos = ["pacifista", "comerciante"];
    weak.actitud = "interesado";
    p.vida = true;
    p.civ = weak;
    p.superTipo = "";
    p.estado = "";
    p.conocimiento = "conocido";
    p.nombre = nameAtKnowledge(p.catalogo, p.nombreNativo, p.nombreEpico, "conocido", false);
    p.lealtad = 50;
  }

  for (let i = 3; i < sistema.planetas.length; i++) {
    const p = sistema.planetas[i]!;
    p.conocimiento = "explorado";
    p.nombre = p.catalogo;
    if (p.superTipo) {
      p.superTipo = "";
      if (p.civ && p.civ.tech > 6) p.civ.tech = 5;
    }
  }
  return sistema;
}

export function genSignalSystem(rng: Rng, turno: number, used?: Set<string>): Sistema {
  const ctx: GenContext = { used: used ?? new Set(), turno, dificultad: "equilibrado", worldSeed: 1 };
  const sistema = genSistema(rng, turno, "equilibrado", 1, ctx.used);
  sistema.nombre = "Borde del Velo";
  sistema.catalogo = "VEL-0";
  sistema.tipo = "Pulsar";
  sistema.mapX = 88;
  sistema.mapY = 14;
  sistema.conocimiento = "detectado";
  sistema.anomalia = true;
  sistema.abandonado = false;
  const relic = sistema.planetas[0]!;
  relic.nombre = "Umbral-0";
  relic.catalogo = "VEL-0a";
  relic.nombreNativo = "Umbral-0";
  relic.nombreEpico = "Umbral-0, la nota abierta";
  relic.nameOrigin = "ancient";
  relic.nameFamily = "ancient";
  relic.tipo = "Cristalino";
  relic.superTipo = "antiguo";
  relic.vida = true;
  relic.radio = 14000;
  relic.bioma = "Cavernas resonantes";
  relic.recurso = "Silicio cuantico";
  relic.atmosfera = "tenue";
  relic.recursos = {
    primario: { id: "conocimiento", riqueza: 5, revelado: false },
    secundario: { id: "exoticos", riqueza: 4, revelado: false },
    oculto: { id: "artefactos", riqueza: 5, revelado: false },
  };
  relic.civ = genCivilizacion(rng, { family: "inherited", tipo: "Cristalino", superTipo: "antiguo", used: ctx.used });
  relic.civ.nombre = "Los que ya entendieron";
  relic.civ.tech = 15;
  relic.civ.felicidad = 100;
  relic.civ.militarismo = 38;
  relic.civ.historia = [
    "Año 0: dejaron una nota. Ya entendimos.",
    "Año del Velo: la senal sigue abierta para quien se atreva.",
  ];
  relic.civ.cronica = [
    { anno: 0, texto: "Dejaron una nota. Ya entendimos.", causa: "origen" },
    { anno: 1, texto: "La senal sigue abierta para quien se atreva.", causa: "velo" },
  ];
  relic.lealtad = 50;
  relic.conocimiento = "detectado";
  relic.anomalia = true;
  relic.ruinas = true;
  relic.senales = true;
  relic.dna.rareza = 100;
  relic.dna.potencialCientifico = 100;
  sistema.planetas[0] = relic;
  return sistema;
}

/** A second hand-authored discoverable super world, independent of the Velo mystery
 * chain (own flag, own trigger — see maybeDayana in sim.ts) so it never touches the
 * misterio victory timing. A "sagrado" garden world orbiting a dying red giant: eternal
 * red twilight, a devoted people, a legend about the guardian it's named for. */
export function genDayanaSystem(rng: Rng, turno: number, used?: Set<string>): Sistema {
  const ctx: GenContext = { used: used ?? new Set(), turno, dificultad: "equilibrado", worldSeed: 1 };
  const sistema = genSistema(rng, turno, "equilibrado", 1, ctx.used);
  sistema.nombre = "Jardin de Dayana";
  sistema.catalogo = "DAY-0";
  sistema.tipo = "Gigante Roja";
  sistema.mapX = 14;
  sistema.mapY = 82;
  sistema.conocimiento = "detectado";
  sistema.anomalia = true;
  sistema.abandonado = false;
  const garden = sistema.planetas[0]!;
  garden.nombre = "Dayana";
  garden.catalogo = "DAY-0a";
  garden.nombreNativo = "Dayana";
  garden.nombreEpico = "Dayana, el Jardin que no se Marchita";
  garden.nameOrigin = "religious";
  garden.nameFamily = "religious";
  garden.tipo = "Selvatico";
  garden.superTipo = "sagrado";
  garden.vida = true;
  garden.radio = 9800;
  garden.bioma = "Selva eterna bajo luz roja";
  garden.recurso = "Frutos de dosel";
  garden.atmosfera = "respirable";
  garden.recursos = {
    primario: { id: "biologicos", riqueza: 5, revelado: false },
    secundario: { id: "conocimiento", riqueza: 3, revelado: false },
    oculto: { id: "artefactos", riqueza: 4, revelado: false },
  };
  garden.civ = genCivilizacion(rng, { family: "religious", tipo: "Selvatico", superTipo: "sagrado", used: ctx.used });
  garden.civ.nombre = "Los Guardianes de Dayana";
  garden.civ.tech = 8;
  garden.civ.felicidad = 95;
  garden.civ.militarismo = 12;
  garden.civ.historia = [
    "Año 0: Dayana entrego su aliento al ultimo arbol.",
    "Año de la Savia: el jardin no volvio a marchitarse.",
  ];
  garden.civ.cronica = [
    { anno: 0, texto: "Dayana entrego su aliento al ultimo arbol.", causa: "origen" },
    { anno: 1, texto: "El jardin no volvio a marchitarse.", causa: "jardin" },
  ];
  garden.lealtad = 50;
  garden.conocimiento = "detectado";
  garden.anomalia = true;
  garden.ruinas = false;
  garden.senales = false;
  garden.dna.rareza = 92;
  garden.dna.potencialCientifico = 55;
  sistema.planetas[0] = garden;
  return sistema;
}

export function applyKnowledge(p: Planeta, level: Planeta["conocimiento"], xeno: boolean) {
  const order: Planeta["conocimiento"][] = ["desconocido", "detectado", "explorado", "estudiado", "conocido"];
  if (order.indexOf(level) > order.indexOf(p.conocimiento)) p.conocimiento = level;
  p.nombre = nameAtKnowledge(p.catalogo, p.nombreNativo, p.nombreEpico, p.conocimiento, xeno);
}

export { makeLoyal, colonizeCostFor, derive, randRange };

export function collectUsedNames(sistemas: Sistema[]): Set<string> {
  const used = new Set<string>();
  const add = (s?: string) => {
    if (!s) return;
    used.add(s.toLowerCase());
  };
  for (const sys of sistemas) {
    add(sys.nombre);
    add(sys.catalogo);
    for (const p of sys.planetas) {
      add(p.nombre);
      add(p.catalogo);
      add(p.nombreNativo);
      add(p.nombreEpico);
      add(p.civ?.nombre);
      add(p.civ?.cultura.nombre);
    }
  }
  return used;
}

