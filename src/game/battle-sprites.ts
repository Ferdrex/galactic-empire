import type { Civilizacion } from "./types";

/** Visual tier for the battle cutaway's enemy sprite — sourced from the civ's actual
 * tech/militarismo, using the same bands techTexto/militarismoTexto already use in
 * interpret.ts, so "how advanced does the enemy look" matches "how advanced the game
 * already tells you they are" instead of being a second, disconnected number. */
export type EnemyTier = "primitivo" | "industrial" | "avanzado" | "elite";

export function enemyTier(civ: Civilizacion | null): EnemyTier {
  if (!civ) return "primitivo";
  const score = civ.tech / 12 + civ.militarismo / 100;
  if (score >= 1.3) return "elite";
  if (score >= 0.85) return "avanzado";
  if (score >= 0.45) return "industrial";
  return "primitivo";
}

export const ENEMY_TIER_LABEL: Record<EnemyTier, string> = {
  primitivo: "Milicia primitiva",
  industrial: "Defensa industrial",
  avanzado: "Fuerzas avanzadas",
  elite: "Guardia de elite",
};

/** Placeholder-sprite tint until real Aseprite art lands in each of these slots — the
 * actual art file, once it exists at this path, is tried first (see BattleCutaway). */
export const ENEMY_TIER_COLOR: Record<EnemyTier, string> = {
  primitivo: "#8a8578",
  industrial: "#d4843a",
  avanzado: "#4ecdc4",
  elite: "#9a6cff",
};

/**
 * Sprite file naming contract for when real Aseprite exports land in public/sprites/battle/.
 * Each is tried as a PNG; BattleCutaway falls back to a procedural pixel-block placeholder
 * on 404 so the scene never breaks waiting on art. Export each frame pair as a single PNG
 * strip (idle | attack side by side, same cell width) so both sides animate from one file.
 */
export function battleSpritePath(who: "imperial" | EnemyTier): string {
  return `/sprites/battle/${who}.png`;
}
