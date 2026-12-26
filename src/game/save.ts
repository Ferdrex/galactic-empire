import { RESOURCE_BY_TYPE } from "./content";
import { lealtadInicial } from "./combat";
import { TYPE_PHYSICS } from "./planet";
import { hashString, mulberry32 } from "./rng";
import { planetOwned } from "./sim-core";
import type {
  Attitude,
  Civilizacion,
  Cultura,
  Dificultad,
  Jugador,
  Planeta,
  PlanetDNA,
  Rasgo,
  RecursoSlot,
  ResourceId,
  SaveFile,
  Settings,
  Sistema,
} from "./types";

export const SAVE_KEY = "galactic-empire-save-v5";
export const SAVE_VERSION = 5;
const LEGACY = ["galactic-empire-save-v4", "galactic-empire-save-v4.bak", "galactic-empire-save-v2", `${SAVE_KEY}.bak`];

/** Multiple independent save slots, so one tester's game doesn't overwrite another's. */
export const SAVE_SLOTS = 3;
const ACTIVE_SLOT_KEY = "galactic-empire-active-slot";
const MIGRATED_KEY = "galactic-empire-slots-migrated";

function slotKey(slot: number): string {
  return `${SAVE_KEY}-slot-${slot}`;
}

export function getActiveSlot(): number {
  if (typeof localStorage === "undefined") return 1;
  const n = Number(localStorage.getItem(ACTIVE_SLOT_KEY));
  return n >= 1 && n <= SAVE_SLOTS ? n : 1;
}

export function setActiveSlot(slot: number) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(ACTIVE_SLOT_KEY, String(slot));
  } catch {
    /* private mode / quota */
  }
}

export function readRawSaveForSlot(slot: number): SaveFile | null {
  if (typeof localStorage === "undefined") return null;
  const keys = [slotKey(slot), `${slotKey(slot)}.bak`];
  for (const k of keys) {
    try {
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as SaveFile;
      if (!parsed?.jugador || !Array.isArray(parsed.sistemas) || !parsed.sistemas.length) continue;
      return parsed;
    } catch {
      /* try next */
    }
  }
  return null;
}

export function hasSaveInSlot(slot: number): boolean {
  try {
    return Boolean(readRawSaveForSlot(slot));
  } catch {
    return false;
  }
}

export function loadSaveFromSlot(slot: number): SaveFile | null {
  const raw = readRawSaveForSlot(slot);
  if (!raw) return null;
  try {
    return migrateSave(raw);
  } catch {
    return null;
  }
}

export function persistToSlot(slot: number, payload: SaveFile) {
  if (typeof localStorage === "undefined") return;
  try {
    const json = JSON.stringify(payload);
    localStorage.setItem(slotKey(slot), json);
    localStorage.setItem(`${slotKey(slot)}.bak`, json);
  } catch {
    /* private mode / quota */
  }
}

export function deleteSlot(slot: number) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(slotKey(slot));
    localStorage.removeItem(`${slotKey(slot)}.bak`);
  } catch {
    /* */
  }
}

export interface SlotSummary {
  slot: number;
  turno: number;
  mundos: number;
  dificultad: Dificultad;
  seedLabel: string;
}

export function listSlotSummaries(): (SlotSummary | null)[] {
  const out: (SlotSummary | null)[] = [];
  for (let slot = 1; slot <= SAVE_SLOTS; slot++) {
    const raw = readRawSaveForSlot(slot);
    if (!raw?.jugador) {
      out.push(null);
      continue;
    }
    const j = raw.jugador;
    const mundos = (j.colonias?.length ?? 0) + (j.anexados?.length ?? 0) + (j.civilizados?.length ?? 0) + 1;
    out.push({
      slot,
      turno: j.turno ?? 0,
      mundos,
      dificultad: j.dificultad ?? "equilibrado",
      seedLabel: j.seedLabel ?? "",
    });
  }
  return out;
}

/**
 * One-time migration: testers already mid-game under the old single-save key would
 * otherwise see an empty slot list and think their save vanished. Copies the legacy
 * save into slot 1 (only if slot 1 is empty) and marks migration done so it never
 * fights a fresh slot-1 save on a later boot.
 */
export function migrateLegacySingleSaveIntoSlots() {
  if (typeof localStorage === "undefined") return;
  try {
    if (localStorage.getItem(MIGRATED_KEY)) return;
    localStorage.setItem(MIGRATED_KEY, "1");
    if (hasSaveInSlot(1)) return;
    const legacy = readRawSave();
    if (!legacy) return;
    persistToSlot(1, legacy);
  } catch {
    /* */
  }
}

function accionesMaxFor(d: Jugador["dificultad"]): number {
  return d === "tirano" ? 2 : 3;
}

function defaultDNA(tipo: Planeta["tipo"]): PlanetDNA {
  const spec = TYPE_PHYSICS[tipo] ?? TYPE_PHYSICS.Oceanico;
  return {
    habitabilidad: Math.round((spec.hab[0] + spec.hab[1]) / 2),
    riqueza: Math.round((spec.riqueza[0] + spec.riqueza[1]) / 2),
    peligrosidad: Math.round((spec.peligro[0] + spec.peligro[1]) / 2),
    rareza: Math.round(spec.rareza * 100),
    estabilidad: 55,
    potencialColonial: Math.round((spec.colonial[0] + spec.colonial[1]) / 2),
    potencialCientifico: Math.round((spec.ciencia[0] + spec.ciencia[1]) / 2),
    valorEstrategico: 40,
    tendenciaCultural: "pacifista",
    calidadVida: 50,
  };
}

function defaultResources(tipo: Planeta["tipo"]): Planeta["recursos"] {
  const table = RESOURCE_BY_TYPE[tipo] ?? RESOURCE_BY_TYPE.Oceanico;
  const primario: RecursoSlot = { id: table.primario[0] ?? "minerales", riqueza: 3, revelado: true };
  const secundario: RecursoSlot = { id: table.secundario[0] ?? "energia", riqueza: 2, revelado: true };
  return { primario, secundario, oculto: null };
}

function defaultCultura(nombre: string): Cultura {
  return {
    nombre: `Via ${nombre}`,
    valores: ["medida", "archivo"],
    gobierno: "consejo_anciano",
    filosofia: "Quien no nombra, no posee.",
    estiloEconomico: "Trueque mixto",
    posturaMilitar: "Guarnicion limitada",
    relacionTech: "Herramienta, no altar",
  };
}

export function hydrateCiv(raw: Partial<Civilizacion> | null | undefined): Civilizacion | null {
  if (!raw || typeof raw !== "object") return null;
  const rasgos: Rasgo[] = Array.isArray(raw.rasgos) ? raw.rasgos : (["pacifista"] as Rasgo[]);
  const nombre = raw.nombre || "Nacion sin nombre";
  const cronica = Array.isArray(raw.cronica) && raw.cronica.length
    ? raw.cronica
    : (raw.historia ?? []).map((t, i) => ({ anno: (i + 1) * 400, texto: String(t).replace(/^Año \d+:\s*/i, ""), causa: "archivo" }));
  const historia = Array.isArray(raw.historia) && raw.historia.length
    ? raw.historia
    : cronica.map((e) => `Año ${e.anno}: ${e.texto}`);
  const actitud: Attitude = raw.actitud ?? "neutral";
  return {
    id: raw.id || `c-${hashString(nombre).toString(16)}`,
    nombre,
    edad: Number.isFinite(raw.edad) ? raw.edad! : 1200,
    poblacion: Number.isFinite(raw.poblacion) ? raw.poblacion! : 1_000_000,
    rasgos,
    historia,
    cronica,
    tech: Number.isFinite(raw.tech) ? raw.tech! : 3,
    felicidad: Number.isFinite(raw.felicidad) ? raw.felicidad! : 50,
    militarismo: Number.isFinite(raw.militarismo) ? raw.militarismo! : 40,
    cultura: raw.cultura ?? defaultCultura(nombre),
    actitud,
    memoria: Number.isFinite(raw.memoria) ? raw.memoria! : 0,
    hechos: Array.isArray(raw.hechos) ? raw.hechos : [],
    migrado: Boolean(raw.migrado),
  };
}

function finite(n: unknown, fallback: number): number {
  return typeof n === "number" && Number.isFinite(n) ? n : fallback;
}

export function hydratePlanet(raw: Partial<Planeta> & { nombre?: string }): Planeta {
  const tipo = raw.tipo && TYPE_PHYSICS[raw.tipo] ? raw.tipo : "Oceanico";
  const catalogo = raw.catalogo || raw.nombre || "VX-0";
  const nativo = raw.nombreNativo || raw.nombre || catalogo;
  const owned = planetOwned(raw.estado ?? "");
  const p: Planeta = {
    id: raw.id || `p-${hashString(catalogo).toString(16)}`,
    nombre: raw.nombre || catalogo,
    catalogo,
    nombreNativo: nativo,
    nombreEpico: raw.nombreEpico || nativo,
    nameOrigin: raw.nameOrigin ?? "generated",
    nameFamily: raw.nameFamily ?? "colonial",
    tipo,
    radio: finite(raw.radio, 6371),
    temp: finite(raw.temp, 12),
    grav: finite(raw.grav, 1),
    lunas: finite(raw.lunas, 0),
    atmosfera: raw.atmosfera ?? "respirable",
    vida: Boolean(raw.vida),
    bioma: raw.bioma || "Terreno indocumentado",
    recurso: raw.recurso || "Recurso desconocido",
    recursos: raw.recursos?.primario ? raw.recursos : defaultResources(tipo),
    civ: hydrateCiv(raw.civ ?? null),
    estado: raw.estado ?? "",
    edificios: Array.isArray(raw.edificios) ? raw.edificios : [],
    superTipo: raw.superTipo ?? "",
    esCapital: Boolean(raw.esCapital),
    orbitRadius: finite(raw.orbitRadius, 6),
    orbitSpeed: finite(raw.orbitSpeed, 0.1),
    orbitPhase: finite(raw.orbitPhase, 0),
    spin: finite(raw.spin, 0.2),
    lealtad: finite(raw.lealtad, raw.esCapital ? 100 : owned ? lealtadInicial(raw.estado ?? "") : 50),
    unrest: raw.unrest ?? "",
    conocimiento: raw.conocimiento ?? (raw.esCapital || owned ? "conocido" : "explorado"),
    dna: raw.dna ?? defaultDNA(tipo),
    seed: finite(raw.seed, hashString(raw.id || catalogo)),
    ruinas: Boolean(raw.ruinas),
    senales: Boolean(raw.senales) || Boolean(raw.civ),
    anomalia: Boolean(raw.anomalia) || raw.superTipo === "mente" || raw.superTipo === "antiguo",
  };
  if (!Number.isFinite(p.radio) || p.radio <= 0) p.radio = 6371;
  if (!Number.isFinite(p.grav)) p.grav = 1;
  if (!Number.isFinite(p.temp)) p.temp = 0;
  if (!Number.isFinite(p.lealtad)) p.lealtad = 50;
  if (p.recursos.primario && typeof p.recursos.primario.riqueza !== "number") p.recursos.primario.riqueza = 2;
  return p;
}

function withMap(s: Pick<Sistema, "id" | "nombre" | "seed"> & Partial<Sistema>): { mapX: number; mapY: number } {
  if (Number.isFinite(s.mapX) && Number.isFinite(s.mapY)) return { mapX: s.mapX!, mapY: s.mapY! };
  const rng = mulberry32(s.seed || hashString(s.id || s.nombre));
  if (s.nombre === "Sistema Imperial") return { mapX: 50, mapY: 52 };
  return { mapX: 6 + rng() * 88, mapY: 8 + rng() * 84 };
}

export function hydrateSystem(raw: Partial<Sistema> & { nombre?: string; planetas?: Partial<Planeta>[] }): Sistema {
  const planetas = (raw.planetas ?? []).map((p) => hydratePlanet(p));
  const pos = withMap(raw as Sistema);
  return {
    id: raw.id || `s-${hashString(raw.nombre || "sys").toString(16)}`,
    nombre: raw.nombre || "Sistema",
    catalogo: raw.catalogo || raw.nombre || "SYS-0",
    tipo: raw.tipo || "Enana Amarilla",
    edad: finite(raw.edad, 2000),
    seed: finite(raw.seed, hashString(raw.id || raw.nombre || "sys")),
    planetas,
    discoveredTurn: finite(raw.discoveredTurn, 0),
    mapX: pos.mapX,
    mapY: pos.mapY,
    conocimiento: raw.conocimiento ?? "explorado",
    anomalia: Boolean(raw.anomalia) || planetas.some((p) => p.anomalia),
    abandonado: Boolean(raw.abandonado),
  };
}

export function blankJugadorFields(d: Jugador["dificultad"] = "equilibrado"): Jugador {
  return {
    seed: 1,
    seedLabel: "IMP-0001",
    rep: 50,
    flota: 5,
    sold: 10000,
    rec: 1500,
    ciencia: 0,
    influencia: 0,
    artefactos: 0,
    turno: 0,
    aliados: [],
    controlados: [],
    anexados: [],
    invasiones: [],
    civilizados: [],
    colonias: [],
    destruidos: 0,
    techs: [],
    logros: [],
    edificios: {},
    notificaciones: [],
    logEventos: [],
    modoRendimiento: false,
    tutorialDone: false,
    victoria: false,
    derrota: false,
    senalDescubierta: false,
    umbralEstudiado: false,
    dayanaDescubierta: false,
    edicto: null,
    edictoTurno: 0,
    crisis: null,
    dificultad: d,
    acciones: accionesMaxFor(d),
    accionesMax: accionesMaxFor(d),
    victoriaTipo: "",
    victoriasVistas: [],
    amenazaCapital: 0,
    repelioAsedio: false,
    guerraSanta: false,
    pendingEvent: null,
    discovery: null,
    rngSalt: 0,
    rutas: 0,
    favorNomada: null,
  };
}

function lookupPlanet(sistemas: Sistema[], token: string): Planeta | undefined {
  for (const s of sistemas) {
    for (const p of s.planetas) {
      if (p.id === token || p.nombre === token || p.catalogo === token || p.nombreNativo === token) return p;
    }
  }
  return undefined;
}

export function migrateOwnership(j: Jugador, sistemas: Sistema[]) {
  const keys = ["aliados", "controlados", "anexados", "invasiones", "civilizados", "colonias"] as const;
  for (const k of keys) {
    const next: string[] = [];
    const seen = new Set<string>();
    for (const token of j[k]) {
      const p = lookupPlanet(sistemas, token);
      const id = p?.id ?? token;
      if (!seen.has(id)) {
        seen.add(id);
        next.push(id);
      }
    }
    j[k] = next;
  }
  const buildings: Record<string, Jugador["edificios"][string]> = {};
  for (const [k, v] of Object.entries(j.edificios ?? {})) {
    const p = lookupPlanet(sistemas, k);
    buildings[p?.id ?? k] = v;
  }
  j.edificios = buildings;
}

export function hydrateJugador(raw: Partial<Jugador>, sistemas: Sistema[]): Jugador {
  const d = raw.dificultad ?? "equilibrado";
  const j: Jugador = { ...blankJugadorFields(d), ...raw };
  j.dificultad = d;
  if (!j.accionesMax) j.accionesMax = accionesMaxFor(d);
  if (!Number.isFinite(j.acciones)) j.acciones = j.accionesMax;
  if (!Number.isFinite(j.ciencia)) j.ciencia = 0;
  if (!Number.isFinite(j.influencia)) j.influencia = 0;
  if (!Number.isFinite(j.artefactos)) j.artefactos = 0;
  if (!Number.isFinite(j.seed)) j.seed = 1;
  if (!j.seedLabel) j.seedLabel = "IMP-0001";
  if (!Array.isArray(j.techs)) j.techs = [];
  if (!Array.isArray(j.logros)) j.logros = [];
  if (!j.edificios) j.edificios = {};
  if (!Array.isArray(j.notificaciones)) j.notificaciones = [];
  if (!Array.isArray(j.logEventos)) j.logEventos = [];
  if (!Array.isArray(j.victoriasVistas)) j.victoriasVistas = [];
  j.pendingEvent = raw.pendingEvent ?? null;
  j.discovery = raw.discovery ?? null;
  j.guerraSanta = Boolean(raw.guerraSanta);
  j.umbralEstudiado = Boolean(raw.umbralEstudiado);
  j.rngSalt = finite(raw.rngSalt, 0);
  j.rutas = finite(raw.rutas, 0);
  j.favorNomada = raw.favorNomada?.civ
    ? { civ: hydrateCiv(raw.favorNomada.civ)!, turno: finite(raw.favorNomada.turno, 0) }
    : null;
  migrateOwnership(j, sistemas);
  return j;
}

export function defaultSettings(): Settings {
  return { volume: 0.7, musicVolume: 1, muted: false, reducedFx: false, displayMode: "auto" };
}

export function readRawSave(): SaveFile | null {
  if (typeof localStorage === "undefined") return null;
  const keys = [SAVE_KEY, `${SAVE_KEY}.bak`, ...LEGACY];
  for (const k of keys) {
    try {
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as SaveFile;
      if (!parsed?.jugador || !Array.isArray(parsed.sistemas) || !parsed.sistemas.length) continue;
      return parsed;
    } catch {
      /* try next */
    }
  }
  return null;
}

export function migrateSave(raw: SaveFile): SaveFile {
  const sistemas = (raw.sistemas ?? []).map((s) => hydrateSystem(s));
  const jugador = hydrateJugador(raw.jugador ?? {}, sistemas);
  return {
    version: SAVE_VERSION,
    jugador,
    sistemas,
    sistemaId: raw.sistemaId || sistemas[0]?.id || "",
    settings: { ...defaultSettings(), ...(raw.settings ?? {}) },
  };
}

export function hasSave(): boolean {
  try {
    return Boolean(readRawSave());
  } catch {
    return false;
  }
}

export function loadSave(): SaveFile | null {
  const raw = readRawSave();
  if (!raw) return null;
  try {
    return migrateSave(raw);
  } catch {
    return null;
  }
}

export function validResourceId(id: string): id is ResourceId {
  return ["energia", "minerales", "alimentos", "combustible", "biologicos", "exoticos", "conocimiento", "artefactos"].includes(id);
}
