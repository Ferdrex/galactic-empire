import { hashString, mulberry32 } from "./rng";

export type ShipFaction = "imperial" | "rebelde" | "corporativo" | "alienigena" | "pirata" | "civil";

export interface ShipPalette {
  hull: string;
  /** Secondary hull tone — the model's "panel" material region, and (new) a two-tone split within the hull region itself. */
  panel: string;
  accent: string;
  /** Emissive engine-glow color, applied to the engine material itself. */
  engine: string;
  /** Tint for the ship's own pointLight (running/nav lights) — deliberately distinct from the engine's own emissive color, the way a real craft's beacon lights differ from its drive glow. */
  light: string;
}

/**
 * Six hand-picked variants per faction, not random hues — the same "hull / panel /
 * accent / engine / light" language the model's own material regions speak (see
 * classifyAndColor in SystemCanvas.tsx). Only "imperial" is wired to anything today
 * (the player's own fleet in the Fleet Hall); the rest exist so a future rival fleet,
 * pirate raid, or first-contact civ ship has somewhere to plug in without inventing a
 * new system.
 */
export const SHIP_PALETTES: Record<ShipFaction, ShipPalette[]> = {
  imperial: [
    { hull: "#4a4f58", panel: "#6d7480", accent: "#c4453c", engine: "#4ecdc4", light: "#ffe9a8" },
    { hull: "#3c4047", panel: "#5a616b", accent: "#d4b45a", engine: "#4ecdc4", light: "#c4453c" },
    { hull: "#565c66", panel: "#7d848f", accent: "#8a6cff", engine: "#6cf0d0", light: "#8a6cff" },
    { hull: "#2e3136", panel: "#484e57", accent: "#e0685c", engine: "#6cf0d0", light: "#ffffff" },
    { hull: "#5c626c", panel: "#3a3e45", accent: "#d4b45a", engine: "#4ecdc4", light: "#4ecdc4" },
    { hull: "#454a53", panel: "#8c93a0", accent: "#c4453c", engine: "#8a6cff", light: "#e8c060" },
  ],
  rebelde: [
    { hull: "#d8d3c4", panel: "#8a8578", accent: "#e0685c", engine: "#4ecdc4", light: "#e0685c" },
    { hull: "#c9c2ae", panel: "#75705f", accent: "#d4843a", engine: "#6cf0d0", light: "#ffffff" },
    { hull: "#e2ddd0", panel: "#96917f", accent: "#c4453c", engine: "#4ecdc4", light: "#4ecdc4" },
    { hull: "#b8b0a0", panel: "#4a4640", accent: "#7dba7a", engine: "#4ecdc4", light: "#7dba7a" },
    { hull: "#cfc8b8", panel: "#8a7860", accent: "#d4b45a", engine: "#6cf0d0", light: "#d4843a" },
    { hull: "#e8e2d4", panel: "#5c5850", accent: "#c4453c", engine: "#8ecae6", light: "#ffffff" },
  ],
  corporativo: [
    { hull: "#7a828c", panel: "#28324a", accent: "#e8c060", engine: "#4ecdc4", light: "#e8c060" },
    { hull: "#8c93a0", panel: "#1e2740", accent: "#d4b45a", engine: "#6cf0d0", light: "#4ecdc4" },
    { hull: "#6b7280", panel: "#2f3a56", accent: "#f0a83a", engine: "#4ecdc4", light: "#f0a83a" },
    { hull: "#9aa0aa", panel: "#182038", accent: "#4ecdc4", engine: "#4ecdc4", light: "#ffffff" },
    { hull: "#5e6470", panel: "#3a4562", accent: "#e8c060", engine: "#8ecae6", light: "#e8c060" },
    { hull: "#828a96", panel: "#222c48", accent: "#d4b45a", engine: "#6cf0d0", light: "#d4b45a" },
  ],
  alienigena: [
    { hull: "#2a1840", panel: "#4a2a70", accent: "#9a6cff", engine: "#6cf0d0", light: "#9a6cff" },
    { hull: "#0e3830", panel: "#1a5e4c", accent: "#4ecdc4", engine: "#a48cff", light: "#4ecdc4" },
    { hull: "#3a1428", panel: "#601e40", accent: "#ff6cc4", engine: "#6cf0d0", light: "#ff6cc4" },
    { hull: "#1c2c48", panel: "#345088", accent: "#6cf0d0", engine: "#9a6cff", light: "#6cf0d0" },
    { hull: "#301040", panel: "#5a1858", accent: "#ff6cc4", engine: "#4ecdc4", light: "#a48cff" },
    { hull: "#0a2c28", panel: "#186050", accent: "#9a6cff", engine: "#6cf0d0", light: "#ff6cc4" },
  ],
  pirata: [
    { hull: "#3a2c1e", panel: "#5c4630", accent: "#c4453c", engine: "#e8a83a", light: "#c4453c" },
    { hull: "#2e2620", panel: "#4a3e34", accent: "#8a8578", engine: "#c4453c", light: "#e8a83a" },
    { hull: "#41301f", panel: "#6b5138", accent: "#d4b45a", engine: "#e8a83a", light: "#ffffff" },
    { hull: "#261e18", panel: "#4a3020", accent: "#e0685c", engine: "#d4b45a", light: "#e0685c" },
    { hull: "#362a1c", panel: "#5c3e28", accent: "#8a8578", engine: "#c4453c", light: "#d4b45a" },
    { hull: "#2c2016", panel: "#584634", accent: "#c4453c", engine: "#e8a83a", light: "#8a8578" },
  ],
  civil: [
    { hull: "#c8cdd4", panel: "#7d848f", accent: "#4ecdc4", engine: "#8ecae6", light: "#4ecdc4" },
    { hull: "#d4dce0", panel: "#6a95a8", accent: "#7dba7a", engine: "#4ecdc4", light: "#ffffff" },
    { hull: "#b8c4cc", panel: "#8a7860", accent: "#e8a83a", engine: "#8ecae6", light: "#e8a83a" },
    { hull: "#e0e4e6", panel: "#4a5860", accent: "#4ecdc4", engine: "#7dba7a", light: "#7dba7a" },
    { hull: "#a8b4bc", panel: "#7d848f", accent: "#e8a83a", engine: "#8ecae6", light: "#4ecdc4" },
    { hull: "#ccd4d8", panel: "#5a6870", accent: "#7dba7a", engine: "#4ecdc4", light: "#e8a83a" },
  ],
};

/** Same civ-emblem trick: hash a stable string into a seed, pick deterministically — same input, same palette, forever. */
export function pickShipPalette(faction: ShipFaction, seedKey: string): ShipPalette {
  const variants = SHIP_PALETTES[faction];
  const rng = mulberry32(hashString(seedKey));
  return variants[Math.floor(rng() * variants.length)]!;
}

/** Deterministic 0..1 "how weathered is this hull" — same seed forever, no two sister ships identical. */
export function pickShipWear(seedKey: string): number {
  const rng = mulberry32(hashString(`${seedKey}-wear`));
  return rng();
}
