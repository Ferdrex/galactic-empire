import { hashString, mulberry32 } from "./rng";
import type { Civilizacion, GovForm, Rasgo } from "./types";

export type EmblemShape =
  | "sunburst"
  | "blade"
  | "star"
  | "hexagon"
  | "rings"
  | "crown"
  | "network"
  | "concentric"
  | "lattice"
  | "swarm";

export interface EmblemSpec {
  shape: EmblemShape;
  color: string;
  ring: string;
  seed: number;
  points: number;
}

const GOV_SHAPE: Record<GovForm, EmblemShape> = {
  teocracia: "sunburst",
  junta_militar: "blade",
  democracia: "star",
  liga_mercantil: "hexagon",
  colectivo: "rings",
  monarquia: "crown",
  red_neural: "network",
  consejo_anciano: "concentric",
  corporacion: "lattice",
  enjambre: "swarm",
};

/** Dominant trait sets the identity color — the same language as BIOME_COLORS/SUPER_GLOW: a fixed hex per category, not a random hue. */
const RASGO_COLOR: Record<Rasgo, string> = {
  colectivista: "#6aa8ff",
  individualista: "#e0685c",
  pacifista: "#7dba7a",
  militarista: "#c4453c",
  artistica: "#ff6cc4",
  cientifica: "#4ecdc4",
  mistica: "#a48cff",
  comerciante: "#d4b45a",
  nomada: "#e8a83a",
  cibernetica: "#3ad6ff",
  democratica: "#8ecae6",
};

/**
 * A civilization's emblem is generated, not drawn — the same instinct as the planet
 * shaders and gen.ts's procedural worlds. Shape reads its government (how it organizes
 * power), color reads its dominant trait (what it values), and everything else is a
 * deterministic function of its id, so the same civilization always renders the same
 * emblem and two different civilizations essentially never collide.
 */
export function civEmblem(civ: Civilizacion): EmblemSpec {
  const seed = hashString(civ.id);
  const rng = mulberry32(seed);
  const shape = GOV_SHAPE[civ.cultura.gobierno];
  const color = RASGO_COLOR[civ.rasgos[0] ?? "colectivista"];
  const ring = RASGO_COLOR[civ.rasgos[1] ?? civ.rasgos[0] ?? "colectivista"];
  const points = 5 + Math.floor(rng() * 3);
  return { shape, color, ring, seed, points };
}
