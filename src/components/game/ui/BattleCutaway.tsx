import { useEffect, useState } from "react";
import { battleSpritePath, type EnemyTier, ENEMY_TIER_COLOR, ENEMY_TIER_LABEL, enemyTier } from "@/game/battle-sprites";
import { useGame } from "@/game/store";

/**
 * Blocky placeholder silhouette — deliberately "pixel-ish" (crisp edges, flat color blocks,
 * no curves) so it reads as a stand-in, not a finished sprite, until real Aseprite art
 * replaces it. Swapping in real art needs no code change: drop a PNG at the path
 * battleSpritePath() names and <PixelSprite> picks it up automatically (see below).
 */
function PlaceholderFigure({ color, facing }: { color: string; facing: "right" | "left" }) {
  const flip = facing === "left" ? "scaleX(-1)" : undefined;
  return (
    <svg viewBox="0 0 24 32" width="72" height="96" shapeRendering="crispEdges" style={{ transform: flip }}>
      <rect x="9" y="2" width="6" height="6" fill={color} />
      <rect x="7" y="9" width="10" height="10" fill={color} />
      <rect x="5" y="11" width="2" height="7" fill={color} />
      <rect x="17" y="10" width="2" height="9" fill={color} />
      <rect x="17" y="6" width="6" height="2" fill={color} />
      <rect x="8" y="19" width="4" height="9" fill={color} />
      <rect x="13" y="19" width="4" height="9" fill={color} />
    </svg>
  );
}

/** Tries the real Aseprite export first; falls back to the placeholder silhouette on 404
 * so the scene works today and upgrades itself the moment art lands at that path. */
function PixelSprite({ who, color, facing }: { who: "imperial" | EnemyTier; color: string; facing: "right" | "left" }) {
  const [missing, setMissing] = useState(false);
  if (missing) return <PlaceholderFigure color={color} facing={facing} />;
  return (
    <img
      src={battleSpritePath(who)}
      alt=""
      draggable={false}
      onError={() => setMissing(true)}
      style={{ imageRendering: "pixelated", width: 128, height: 192, transform: facing === "left" ? "scaleX(-1)" : undefined }}
    />
  );
}

export function BattleCutaway({ planetId }: { planetId?: string }) {
  const sistemas = useGame((s) => s.sistemas);
  const [phase, setPhase] = useState<"advance" | "clash" | "hold">("advance");

  const planet = sistemas.flatMap((s) => s.planetas).find((p) => p.id === planetId);
  const civ = planet?.civ ?? null;
  const tier = enemyTier(civ);
  const tierLabel = civ ? ENEMY_TIER_LABEL[tier] : "Objetivo sin defensores organizados";
  const tierColor = ENEMY_TIER_COLOR[tier];

  useEffect(() => {
    const t1 = window.setTimeout(() => setPhase("clash"), 650);
    const t2 = window.setTimeout(() => setPhase("hold"), 900);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-center overflow-hidden bg-bg">
      <style>{`
        @keyframes battle-advance-l { from { transform: translateX(-140px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes battle-advance-r { from { transform: translateX(140px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes battle-flash { 0%, 100% { opacity: 0; } 50% { opacity: 1; } }
      `}</style>
      <p className="mb-6 font-display text-[11px] tracking-[0.32em] text-primary">CHOQUE EN LA SUPERFICIE</p>
      <div className="relative flex w-full max-w-md items-center justify-between px-10 sm:px-16">
        <div style={{ animation: "battle-advance-l 0.6s ease-out both" }}>
          <PixelSprite who="imperial" color="#d4b45a" facing="right" />
        </div>
        {phase !== "advance" ? (
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,244,220,0.9),transparent_70%)]"
            style={{ animation: "battle-flash 0.35s ease-out 1" }}
          />
        ) : null}
        <div style={{ animation: "battle-advance-r 0.6s ease-out both" }}>
          <PixelSprite who={tier} color={tierColor} facing="left" />
        </div>
      </div>
      <p className="mt-6 text-xs tracking-[0.16em] text-muted">{tierLabel.toUpperCase()}</p>
    </div>
  );
}
