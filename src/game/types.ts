export type PlanetTipo =
  | "Oceanico"
  | "Desertico"
  | "Helado"
  | "Volcanico"
  | "Selvatico"
  | "Gaseoso"
  | "Cristalino";

export type SuperTipo =
  | ""
  | "fortaleza"
  | "mente"
  | "fabrica"
  | "sagrado"
  | "antiguo"
  | "nexo"
  | "tumba";

export type Estado =
  | ""
  | "aliado"
  | "controlado"
  | "anexado"
  | "invadido"
  | "civilizado"
  | "colonia"
  | "destruido";

export type Accion =
  | "congeniar"
  | "invadir"
  | "controlar"
  | "destruir"
  | "anexar"
  | "civilizar"
  | "colonizar"
  | "estudiar"
  | "comerciar"
  | "liberar";

export type Overlay =
  | null
  | "planet"
  | "result"
  | "map"
  | "shipyard"
  | "research"
  | "empire"
  | "buildings"
  | "pause"
  | "settings"
  | "cheats"
  | "turn"
  | "tutorial"
  | "victory"
  | "defeat"
  | "how"
  | "event"
  | "discovery"
  | "fleet"
  | "chronicle";

export type AudioMood =
  | "menu"
  | "imperio"
  | "viaje"
  | "exploracion"
  | "diplomacia"
  | "combate"
  | "destruccion"
  | "victoria"
  | "derrota";

export type BuildingId =
  | "mina"
  | "cuartel"
  | "astillero"
  | "centro_control"
  | "academia"
  | "muralla"
  | "mercado"
  | "templo"
  | "laboratorio"
  | "baliza";

export type TechId =
  | "propulsion"
  | "ia_tactica"
  | "escudos"
  | "nanobots"
  | "economia"
  | "sensores"
  | "xenolinguistica";

export type Dificultad = "pacifista" | "equilibrado" | "tirano";

export type VictoriaTipo = "" | "conquista" | "diplomacia" | "ciencia" | "economia" | "misterio";

export type Knowledge = "desconocido" | "detectado" | "explorado" | "estudiado" | "conocido";

export type NameOrigin =
  | "astronomical"
  | "colonial"
  | "native"
  | "religious"
  | "military"
  | "scientific"
  | "ancient"
  | "generated"
  | "descriptive"
  | "commercial"
  | "cyber";

export type NameFamily =
  | "scientific"
  | "ancient"
  | "colonial"
  | "alien"
  | "religious"
  | "military"
  | "commercial"
  | "tribal"
  | "cyber"
  | "inherited"
  | "astronomical"
  | "descriptive";

export type ResourceId =
  | "energia"
  | "minerales"
  | "alimentos"
  | "combustible"
  | "biologicos"
  | "exoticos"
  | "conocimiento"
  | "artefactos";

export type Atmosfera =
  | "ninguna"
  | "tenue"
  | "respirable"
  | "densa"
  | "toxica"
  | "corrosiva"
  | "helada"
  | "metalica";

export type UnrestStage =
  | ""
  | "protestas"
  | "sabotaje"
  | "huelgas"
  | "secesion"
  | "guerra_civil"
  | "independencia";

export type GovForm =
  | "liga_mercantil"
  | "teocracia"
  | "junta_militar"
  | "democracia"
  | "colectivo"
  | "monarquia"
  | "red_neural"
  | "consejo_anciano"
  | "corporacion"
  | "enjambre";

export type Attitude = "hostil" | "desconfiado" | "neutral" | "interesado" | "amigable" | "devoto" | "temeroso";

export type Rasgo =
  | "colectivista"
  | "individualista"
  | "pacifista"
  | "militarista"
  | "artistica"
  | "cientifica"
  | "mistica"
  | "comerciante"
  | "nomada"
  | "cibernetica"
  | "democratica";

export type HechoDiplomatico =
  | "destruccion"
  | "invasion"
  | "alianza"
  | "ayuda"
  | "traicion"
  | "comercio"
  | "liberacion"
  | "sacrilegio"
  | "estudio"
  | "anexion"
  | "refugio"
  // Idempotency markers for delayed narrative echoes (events.ts): once a civ carries one
  // of these, the corresponding chained event won't fire for it again.
  | "venganza"
  | "gratitud"
  | "coalicion";

export interface PlanetDNA {
  habitabilidad: number;
  riqueza: number;
  peligrosidad: number;
  rareza: number;
  estabilidad: number;
  potencialColonial: number;
  potencialCientifico: number;
  valorEstrategico: number;
  tendenciaCultural: Rasgo;
  calidadVida: number;
}

export interface RecursoSlot {
  id: ResourceId;
  riqueza: number;
  revelado: boolean;
}

export interface Cultura {
  nombre: string;
  valores: string[];
  gobierno: GovForm;
  filosofia: string;
  estiloEconomico: string;
  posturaMilitar: string;
  relacionTech: string;
}

export interface HistoriaEvento {
  anno: number;
  texto: string;
  causa: string;
}

export interface Civilizacion {
  id: string;
  nombre: string;
  edad: number;
  poblacion: number;
  rasgos: Rasgo[];
  historia: string[];
  cronica: HistoriaEvento[];
  tech: number;
  felicidad: number;
  militarismo: number;
  cultura: Cultura;
  actitud: Attitude;
  memoria: number;
  hechos: HechoDiplomatico[];
  migrado: boolean;
}

export interface Planeta {
  id: string;
  nombre: string;
  catalogo: string;
  nombreNativo: string;
  nombreEpico: string;
  nameOrigin: NameOrigin;
  nameFamily: NameFamily;
  tipo: PlanetTipo;
  radio: number;
  temp: number;
  grav: number;
  lunas: number;
  atmosfera: Atmosfera;
  vida: boolean;
  bioma: string;
  recurso: string;
  recursos: {
    primario: RecursoSlot;
    secundario: RecursoSlot;
    oculto: RecursoSlot | null;
  };
  civ: Civilizacion | null;
  estado: Estado;
  edificios: BuildingId[];
  superTipo: SuperTipo;
  esCapital: boolean;
  orbitRadius: number;
  orbitSpeed: number;
  orbitPhase: number;
  spin: number;
  lealtad: number;
  unrest: UnrestStage;
  conocimiento: Knowledge;
  dna: PlanetDNA;
  seed: number;
  ruinas: boolean;
  senales: boolean;
  anomalia: boolean;
}

export interface Sistema {
  id: string;
  nombre: string;
  catalogo: string;
  tipo: string;
  edad: number;
  seed: number;
  planetas: Planeta[];
  discoveredTurn: number;
  mapX: number;
  mapY: number;
  conocimiento: Knowledge;
  anomalia: boolean;
  abandonado: boolean;
}

export interface IaNotice {
  tipo: "ataque_exitoso" | "ataque_repelido" | "expansion_super" | "evento" | "rebelion" | "asedio" | "unrest" | "migracion" | "crisis";
  mensaje: string;
  turno: number;
}

/** A doctrine the throne can enact — see EDICTOS in game/edicts.ts for the actual
 * multipliers each one applies (tribute/loyalty/attack/explore/tech/ia/pirates). */
export type EdictId = "pax" | "hierro" | "ciencias" | "cruzada" | "frontera";

/** An ambient systemic threat that grows turn over turn until it breaks (see tickCrisis
 * in game/edicts.ts) — "armada" bleeds treasury via raided trade routes, "cisma" bleeds
 * reputation and loyalty via religious/political fracture. Which one is more likely to
 * spawn is itself steered by the active edict's own pirates/ia multipliers. */
export interface Crisis {
  id: "armada" | "cisma";
  nombre: string;
  intensidad: number;
  turnoInicio: number;
}

export interface EventOption {
  id: string;
  label: string;
  hint: string;
}

export interface PendingEvent {
  id: string;
  titulo: string;
  cuerpo: string;
  opciones: EventOption[];
  planetId?: string;
  systemId?: string;
  civId?: string;
  planetBId?: string;
}

export interface DiscoveryBeat {
  kind: "raro" | "civilizacion" | "super" | "recurso" | "anomalia" | "ruina" | "antigua";
  titulo: string;
  cuerpo: string;
  planetId?: string;
  systemId?: string;
}

export interface FavorNomada {
  civ: Civilizacion;
  turno: number;
}

export interface Jugador {
  seed: number;
  seedLabel: string;
  rep: number;
  flota: number;
  sold: number;
  rec: number;
  ciencia: number;
  influencia: number;
  artefactos: number;
  turno: number;
  aliados: string[];
  controlados: string[];
  anexados: string[];
  invasiones: string[];
  civilizados: string[];
  colonias: string[];
  destruidos: number;
  techs: TechId[];
  logros: string[];
  edificios: Record<string, BuildingId[]>;
  notificaciones: IaNotice[];
  logEventos: string[];
  modoRendimiento: boolean;
  tutorialDone: boolean;
  victoria: boolean;
  derrota: boolean;
  senalDescubierta: boolean;
  umbralEstudiado: boolean;
  dayanaDescubierta: boolean;
  /** Currently enacted doctrine, and the turn it was enacted — edictCooldownLeft in
   * game/edicts.ts reads both to gate how soon the throne can change course again. */
  edicto: EdictId | null;
  edictoTurno: number;
  crisis: Crisis | null;
  dificultad: Dificultad;
  acciones: number;
  accionesMax: number;
  victoriaTipo: VictoriaTipo;
  /** Victory types already shown and dismissed via "Seguir gobernando" — checkVictoria re-fires every turn/action, so this stops an already-acknowledged win from reopening the end screen. */
  victoriasVistas: VictoriaTipo[];
  amenazaCapital: number;
  repelioAsedio: boolean;
  guerraSanta: boolean;
  pendingEvent: PendingEvent | null;
  discovery: DiscoveryBeat | null;
  rngSalt: number;
  rutas: number;
  favorNomada: FavorNomada | null;
}

export interface CombatResult {
  exito: boolean;
  titulo: string;
  color: "gold" | "green" | "red" | "cyan" | "purple" | "orange" | "blue" | "grey" | "white";
  tipo: AudioMood;
  mensajes: string[];
  estadoNuevo: Estado | "";
  rep: number;
  rec: number;
  flota: number;
  sold: number;
  ciencia?: number;
  influencia?: number;
  artefactos?: number;
  hecho?: HechoDiplomatico;
  /** Attack/defense ratio from invadir() — how lopsided this fight was. Drives the 3D
   * battle cinematic's duration and casualties (see game/battle.ts); absent for every
   * action that isn't an invasion. 99 is the sentinel for "no organized defense at all". */
  fuerzaRatio?: number;
}

export interface AccionEstimado {
  label: string;
  detail: string;
  tone: CombatResult["color"];
  disabled?: boolean;
}

export interface TurnReport {
  turno: number;
  ingresos: number;
  edificios: string[];
  evento: { color: CombatResult["color"]; mensaje: string } | null;
  ia: IaNotice[];
  logros: string[];
  lealtad: string[];
}

/** "auto" reads the real viewport width; "desktop"/"mobile" force that layout regardless of screen size. */
export type DisplayMode = "auto" | "desktop" | "mobile";

export interface Settings {
  volume: number;
  /** Independent multiplier layered on top of `volume`, affecting only music/ambient tracks (not SFX). */
  musicVolume: number;
  muted: boolean;
  reducedFx: boolean;
  displayMode: DisplayMode;
}

export interface SaveFile {
  version: number;
  jugador: Jugador;
  sistemas: Sistema[];
  sistemaId: string;
  settings: Settings;
}
