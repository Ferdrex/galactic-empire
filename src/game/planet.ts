import { ATMOS_BY_TYPE, BIOMAS, RESOURCE_BY_TYPE, RECURSO_FLAVOR } from "./content";
import { chance, pick, randInt, randRange, type Rng } from "./rng";
import type {
  Atmosfera,
  Dificultad,
  PlanetDNA,
  PlanetTipo,
  Rasgo,
  RecursoSlot,
  ResourceId,
  SuperTipo,
} from "./types";

export const TYPE_PHYSICS: Record<
  PlanetTipo,
  {
    radio: [number, number];
    grav: [number, number];
    temp: [number, number];
    lunas: [number, number];
    hab: [number, number];
    riqueza: [number, number];
    peligro: [number, number];
    rareza: number;
    colonial: [number, number];
    ciencia: [number, number];
    vida: number;
    civGivenLife: number;
  }
> = {
  Oceanico: { radio: [4200, 14000], grav: [0.62, 1.45], temp: [-8, 38], lunas: [0, 3], hab: [48, 92], riqueza: [40, 78], peligro: [8, 40], rareza: 0.08, colonial: [55, 90], ciencia: [30, 70], vida: 0.82, civGivenLife: 0.62 },
  Desertico: { radio: [3200, 11000], grav: [0.38, 1.35], temp: [12, 78], lunas: [0, 2], hab: [18, 55], riqueza: [45, 82], peligro: [22, 62], rareza: 0.06, colonial: [35, 70], ciencia: [20, 55], vida: 0.38, civGivenLife: 0.48 },
  Helado: { radio: [2800, 12000], grav: [0.28, 1.2], temp: [-210, -18], lunas: [0, 8], hab: [4, 38], riqueza: [30, 70], peligro: [30, 72], rareza: 0.1, colonial: [12, 48], ciencia: [35, 75], vida: 0.22, civGivenLife: 0.35 },
  Volcanico: { radio: [3500, 13000], grav: [0.7, 1.8], temp: [180, 620], lunas: [0, 2], hab: [2, 28], riqueza: [62, 95], peligro: [55, 92], rareza: 0.12, colonial: [8, 40], ciencia: [25, 60], vida: 0.18, civGivenLife: 0.3 },
  Selvatico: { radio: [4800, 15000], grav: [0.7, 1.4], temp: [12, 42], lunas: [0, 2], hab: [60, 96], riqueza: [48, 85], peligro: [15, 48], rareza: 0.09, colonial: [60, 92], ciencia: [28, 68], vida: 0.88, civGivenLife: 0.7 },
  Gaseoso: { radio: [38000, 92000], grav: [0.85, 2.8], temp: [-160, 40], lunas: [4, 18], hab: [0, 12], riqueza: [55, 92], peligro: [40, 80], rareza: 0.07, colonial: [5, 28], ciencia: [40, 78], vida: 0.08, civGivenLife: 0.55 },
  Cristalino: { radio: [3600, 16000], grav: [0.45, 1.7], temp: [-80, 60], lunas: [0, 4], hab: [10, 58], riqueza: [50, 96], peligro: [20, 60], rareza: 0.22, colonial: [18, 55], ciencia: [70, 98], vida: 0.35, civGivenLife: 0.55 },
};

const STAR_TEMP: Record<string, number> = {
  "Enana Amarilla": 0,
  "Gigante Roja": 28,
  "Enana Blanca": -18,
  Pulsar: -40,
  "Supergigante Azul": 12,
};

export function clampInt(n: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, Math.round(n)));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function pickType(rng: Rng, orbitIndex: number, starTipo: string): PlanetTipo {
  const inner: { item: PlanetTipo; w: number }[] = [
    { item: "Volcanico", w: 3.2 },
    { item: "Desertico", w: 2.6 },
    { item: "Cristalino", w: 0.6 },
    { item: "Helado", w: 0.3 },
    { item: "Oceanico", w: 0.8 },
  ];
  const mid: { item: PlanetTipo; w: number }[] = [
    { item: "Oceanico", w: 3.1 },
    { item: "Selvatico", w: 2.4 },
    { item: "Desertico", w: 1.6 },
    { item: "Cristalino", w: 0.7 },
    { item: "Helado", w: 0.6 },
    { item: "Volcanico", w: 0.4 },
  ];
  const outer: { item: PlanetTipo; w: number }[] = [
    { item: "Helado", w: 3.2 },
    { item: "Gaseoso", w: 2.8 },
    { item: "Cristalino", w: 0.8 },
    { item: "Oceanico", w: 0.6 },
    { item: "Desertico", w: 0.4 },
  ];
  const table = orbitIndex <= 1 ? inner : orbitIndex <= 3 ? mid : outer;
  if (starTipo === "Gigante Roja") {
    return pick(rng, ["Volcanico", "Desertico", "Helado", "Gaseoso"] as PlanetTipo[]);
  }
  if (starTipo === "Pulsar") {
    return pick(rng, ["Cristalino", "Helado", "Gaseoso", "Desertico"] as PlanetTipo[]);
  }
  let total = 0;
  for (const t of table) total += t.w;
  let r = rng() * total;
  for (const t of table) {
    r -= t.w;
    if (r <= 0) return t.item;
  }
  return table[0]!.item;
}

export function genDNA(rng: Rng, tipo: PlanetTipo, superTipo: SuperTipo): PlanetDNA {
  const spec = TYPE_PHYSICS[tipo];
  const t = rng();
  let rareza = clampInt(spec.rareza * 100 + randRange(rng, -8, 18), 1, 100);
  if (tipo === "Cristalino") rareza = Math.max(rareza, 28);
  if (superTipo) rareza = clampInt(70 + rng() * 28, 70, 100);
  const hab = clampInt(lerp(spec.hab[0], spec.hab[1], rng()), 0, 100);
  const riqueza = clampInt(lerp(spec.riqueza[0], spec.riqueza[1], rng()), 5, 100);
  const peligrosidad = clampInt(lerp(spec.peligro[0], spec.peligro[1], rng()), 0, 100);
  const estabilidad = clampInt(100 - peligrosidad * 0.55 + randRange(rng, -10, 10), 5, 100);
  const potencialColonial = clampInt(lerp(spec.colonial[0], spec.colonial[1], rng()) * (hab / 80), 0, 100);
  const potencialCientifico = clampInt(lerp(spec.ciencia[0], spec.ciencia[1], rng()) + (tipo === "Cristalino" ? 12 : 0), 0, 100);
  const valorEstrategico = clampInt((riqueza * 0.45 + (100 - peligrosidad) * 0.2 + (superTipo ? 30 : 0) + t * 20), 5, 100);
  const tendencia: Rasgo[] = ["cientifica", "militarista", "comerciante", "mistica", "pacifista", "nomada", "cibernetica"];
  const calidadVida = clampInt(hab * 0.6 + (100 - peligrosidad) * 0.25 + randRange(rng, -8, 8), 0, 100);
  return {
    habitabilidad: hab,
    riqueza,
    peligrosidad,
    rareza,
    estabilidad,
    potencialColonial,
    potencialCientifico,
    valorEstrategico,
    tendenciaCultural: pick(rng, tendencia),
    calidadVida,
  };
}

export function genPhysics(
  rng: Rng,
  tipo: PlanetTipo,
  orbitIndex: number,
  starTipo: string,
  superTipo: SuperTipo,
): { radio: number; grav: number; temp: number; lunas: number; atmosfera: Atmosfera } {
  const spec = TYPE_PHYSICS[tipo];
  let radio = Math.round(lerp(spec.radio[0], spec.radio[1], rng()));
  if (superTipo && tipo !== "Gaseoso") radio = Math.max(radio, 9000);
  const density = tipo === "Gaseoso" ? randRange(rng, 0.12, 0.35) : tipo === "Cristalino" ? randRange(rng, 0.9, 1.6) : randRange(rng, 0.7, 1.3);
  const rEarth = radio / 6371;
  let grav = Math.round((density * rEarth) * 100) / 100;
  grav = Math.max(spec.grav[0], Math.min(spec.grav[1] + (superTipo ? 0.4 : 0), grav));
  const starShift = STAR_TEMP[starTipo] ?? 0;
  const orbitShift = (3 - orbitIndex) * 14;
  let temp = Math.round(lerp(spec.temp[0], spec.temp[1], rng()) + starShift + orbitShift * 0.35);
  temp = Math.max(spec.temp[0] - 15, Math.min(spec.temp[1] + 20, temp));
  let lunas = randInt(rng, spec.lunas[0], spec.lunas[1]);
  if (tipo === "Gaseoso") lunas = Math.max(lunas, 3);
  const atmosfera = pick(rng, ATMOS_BY_TYPE[tipo]);
  return { radio, grav, temp, lunas, atmosfera };
}

export function genResources(rng: Rng, tipo: PlanetTipo, dna: PlanetDNA, superTipo: SuperTipo): {
  primario: RecursoSlot;
  secundario: RecursoSlot;
  oculto: RecursoSlot | null;
  flavor: string;
} {
  const table = RESOURCE_BY_TYPE[tipo];
  const primarioId = pick(rng, table.primario);
  let secundarioId = pick(rng, table.secundario);
  if (secundarioId === primarioId) secundarioId = table.secundario.find((r) => r !== primarioId) ?? pick(rng, table.secundario);
  const rico = dna.riqueza > 70 ? 1 : 0;
  const primario: RecursoSlot = {
    id: primarioId,
    riqueza: clampInt(2 + dna.riqueza / 28 + rico + rng() * 1.2, 1, 5),
    revelado: true,
  };
  const secundario: RecursoSlot = {
    id: secundarioId,
    riqueza: clampInt(1 + dna.riqueza / 40 + rng(), 1, 4),
    revelado: true,
  };
  const hideChance = 0.28 + dna.rareza / 250 + (superTipo ? 0.35 : 0);
  let oculto: RecursoSlot | null = null;
  if (chance(rng, hideChance)) {
    const oid: ResourceId = superTipo === "antiguo" || superTipo === "tumba" ? "artefactos" : pick(rng, table.oculto);
    oculto = { id: oid, riqueza: clampInt(2 + dna.rareza / 30, 2, 5), revelado: false };
  }
  const flavor = pick(rng, RECURSO_FLAVOR[primarioId]);
  return { primario, secundario, oculto, flavor };
}

export function superChance(turno: number, dificultad: Dificultad, dnaRareza: number): number {
  const base = dificultad === "tirano" ? 0.055 : dificultad === "pacifista" ? 0.03 : 0.042;
  return Math.min(0.14, base + turno * 0.003 + dnaRareza / 900);
}

export function pickSuper(rng: Rng, tipo: PlanetTipo, dna: PlanetDNA): SuperTipo {
  const pool: { item: SuperTipo; w: number }[] = [
    { item: "fortaleza", w: tipo === "Volcanico" || tipo === "Desertico" ? 3 : 1 },
    { item: "mente", w: tipo === "Cristalino" || tipo === "Oceanico" ? 3 : 1 },
    { item: "fabrica", w: tipo === "Volcanico" || tipo === "Gaseoso" ? 3 : 1.2 },
    { item: "sagrado", w: tipo === "Selvatico" || tipo === "Cristalino" || tipo === "Oceanico" ? 2.4 : 1 },
    { item: "antiguo", w: tipo === "Cristalino" || tipo === "Helado" ? 3.2 : 1.1 },
    { item: "nexo", w: tipo === "Gaseoso" || tipo === "Desertico" ? 2.2 : 1 },
    { item: "tumba", w: tipo === "Helado" || tipo === "Desertico" || dna.habitabilidad < 20 ? 2.6 : 0.8 },
  ];
  let total = 0;
  for (const p of pool) total += p.w;
  let r = rng() * total;
  for (const p of pool) {
    r -= p.w;
    if (r <= 0) return p.item;
  }
  return "antiguo";
}

export function biomeFor(rng: Rng, tipo: PlanetTipo): string {
  return pick(rng, BIOMAS[tipo]);
}

export function lifeAndCivChance(tipo: PlanetTipo, dna: PlanetDNA, atmosfera: Atmosfera, superTipo: SuperTipo): { vida: number; civ: number } {
  if (superTipo === "tumba") return { vida: 0.05, civ: 0 };
  if (superTipo === "antiguo") return { vida: 0.95, civ: 1 };
  if (superTipo === "mente" || superTipo === "fortaleza" || superTipo === "fabrica" || superTipo === "sagrado" || superTipo === "nexo") {
    return { vida: 0.95, civ: 0.92 };
  }
  let vida = TYPE_PHYSICS[tipo].vida * (0.45 + dna.habitabilidad / 140);
  if (atmosfera === "respirable" || atmosfera === "densa") vida += 0.12;
  if (atmosfera === "ninguna" || atmosfera === "corrosiva") vida -= 0.25;
  const civ = TYPE_PHYSICS[tipo].civGivenLife * (0.5 + dna.calidadVida / 160);
  return { vida: Math.max(0.02, Math.min(0.95, vida)), civ: Math.max(0.08, Math.min(0.9, civ)) };
}

export function colonizeCostFor(tipo: PlanetTipo, dna: PlanetDNA): { rec: number; sold: number } {
  const base =
    tipo === "Gaseoso" ? { rec: 1800, sold: 480 } :
    tipo === "Volcanico" ? { rec: 1250, sold: 340 } :
    tipo === "Helado" ? { rec: 1100, sold: 300 } :
    tipo === "Cristalino" ? { rec: 1400, sold: 280 } :
    { rec: 800, sold: 200 };
  const hard = dna.potencialColonial < 30 ? 1.25 : dna.potencialColonial > 70 ? 0.85 : 1;
  return { rec: Math.round(base.rec * hard), sold: Math.round(base.sold * hard) };
}
