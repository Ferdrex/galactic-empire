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

/** Accent color for the tier label text in the battle cutaway — the 3D fighters (see
 * BattleScene3D) carry their own authored materials, so this is text-only now. */
export const ENEMY_TIER_COLOR: Record<EnemyTier, string> = {
  primitivo: "#8a8578",
  industrial: "#d4843a",
  avanzado: "#4ecdc4",
  elite: "#9a6cff",
};

/**
 * How long the battle cutaway runs and how it resolves — both driven by the SAME
 * attack/defense ratio invadir() already used to decide the real outcome (see
 * CombatResult.fuerzaRatio), so the show always matches the substance: a curb-stomp
 * reads as a curb-stomp (~10s, the losing side breaks and flees) and an evenly matched
 * fight drags out toward two minutes, exactly as asked for — duration tracks how CLOSE
 * the fight is, not just who wins.
 */
export interface BattlePlan {
  totalMs: number;
  /** How long fighters take to march from off-screen into formation. */
  advanceMs: number;
  /** When a routed side visibly breaks and flees — equals totalMs when nobody routs. */
  breakMs: number;
  /** Fraction (0..1) of each side's rendered units that fall in this fight. */
  attackerLossShare: number;
  defenderLossShare: number;
  attackerWins: boolean;
  /** Which side breaks early and flees rather than fighting to the last unit, if any. */
  routed: "attacker" | "defender" | null;
}

const BATTLE_MIN_MS = 9000;
const BATTLE_MAX_MS = 60000;

export function computeBattlePlan(fuerzaRatio: number | undefined, reduced: boolean): BattlePlan {
  const ratio = Number.isFinite(fuerzaRatio) ? (fuerzaRatio as number) : 1;
  const attackerWins = ratio > 1.1;
  let attackerLossShare: number;
  let defenderLossShare: number;
  if (ratio >= 90) {
    attackerLossShare = 0.02;
    defenderLossShare = 0.95;
  } else if (ratio > 1.8) {
    attackerLossShare = 0.08;
    defenderLossShare = 0.85;
  } else if (ratio > 1.1) {
    attackerLossShare = 0.3;
    defenderLossShare = 0.55;
  } else if (ratio > 0.65) {
    attackerLossShare = 0.55;
    defenderLossShare = 0.3;
  } else {
    attackerLossShare = 0.85;
    defenderLossShare = 0.08;
  }

  // 1 at ratio===1 (perfectly matched), falling off fast the more lopsided it gets —
  // this is what actually sets the pace, independent of which side is winning.
  const closeness = 1 / (1 + Math.abs(Math.min(ratio, 6) - 1) * 1.6);
  let totalMs = BATTLE_MIN_MS + closeness ** 2.2 * (BATTLE_MAX_MS - BATTLE_MIN_MS);

  const routed = defenderLossShare >= 0.8 ? "defender" : attackerLossShare >= 0.8 ? "attacker" : null;
  if (routed) totalMs = Math.min(totalMs, reduced ? 5000 : 11000);
  if (reduced) totalMs = Math.min(totalMs, 6500);

  const advanceMs = Math.min(1400, totalMs * 0.18);
  const breakMs = routed ? advanceMs + (totalMs - advanceMs) * 0.55 : totalMs;

  return { totalMs, advanceMs, breakMs, attackerLossShare, defenderLossShare, attackerWins, routed };
}
