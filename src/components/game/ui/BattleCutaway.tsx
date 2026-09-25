import { useEffect, useMemo, useState } from "react";
import { computeBattlePlan, ENEMY_TIER_COLOR, ENEMY_TIER_LABEL, enemyTier } from "@/game/battle-sprites";
import { useGame } from "@/game/store";

/** Short flavor lines cycled during the mid-battle grind — mostly there so a long, evenly
 * matched fight (up to ~2 minutes, see computeBattlePlan) doesn't sit on one static line
 * of text the whole time while the real 3D fight (BattleScene3D) plays out underneath. */
const FLAVOR_LINES = [
  "Fuego cruzado en el perimetro.",
  "La linea de asalto avanza metro a metro.",
  "Impactos confirmados en las defensas.",
  "El estruendo no cede.",
  "Bajas en ambos bandos.",
  "La superficie tiembla bajo el fuego.",
  "Ninguna de las dos lineas retrocede... todavia.",
];

/**
 * The real fight now happens in 3D underneath this (see BattleScene3D in SystemCanvas.tsx,
 * swapped in by AppCanvas whenever a "combat" cinematic is active) — this component is just
 * the text/vignette layer on top of it, with no background of its own so the rigged models
 * show through. Its timing comes from the SAME computeBattlePlan as BattleScene3D and the
 * overall cinematic timeout in Overlays.tsx, all keyed off the same cinematic.fuerzaRatio.
 */
export function BattleCutaway({ planetId, fuerzaRatio }: { planetId?: string; fuerzaRatio: number }) {
  const sistemas = useGame((s) => s.sistemas);
  const reduced = useGame((s) => s.settings.reducedFx);
  const [elapsedMs, setElapsedMs] = useState(0);

  const planet = sistemas.flatMap((s) => s.planetas).find((p) => p.id === planetId);
  const civ = planet?.civ ?? null;
  const tier = enemyTier(civ);
  const tierLabel = civ ? ENEMY_TIER_LABEL[tier] : "Objetivo sin defensores organizados";
  const tierColor = ENEMY_TIER_COLOR[tier];
  const plan = useMemo(() => computeBattlePlan(fuerzaRatio, reduced), [fuerzaRatio, reduced]);

  useEffect(() => {
    setElapsedMs(0);
    const start = performance.now();
    const id = window.setInterval(() => setElapsedMs(performance.now() - start), 350);
    return () => window.clearInterval(id);
  }, [planetId]);

  const engaged = elapsedMs >= plan.advanceMs;
  const broken = plan.routed !== null && elapsedMs >= plan.breakMs;
  const flavor = FLAVOR_LINES[Math.floor(elapsedMs / 3600) % FLAVOR_LINES.length];
  const breakLabel = plan.routed === "defender" ? "LAS DEFENSAS SE QUIEBRAN — RETIRADA ENEMIGA" : "LA LINEA IMPERIAL CEDE — RETIRADA";

  return (
    <div className="absolute inset-0 z-40 flex flex-col items-center justify-between overflow-hidden py-8">
      <style>{`
        @keyframes battle-flash { 0%, 100% { opacity: 0; } 50% { opacity: 1; } }
        @keyframes battle-title-in { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes battle-flavor-in { from { opacity: 0; } to { opacity: 1; } }
      `}</style>
      <p
        className="font-display text-[11px] tracking-[0.32em] text-primary"
        style={{ animation: "battle-title-in 0.4s ease-out both" }}
      >
        CHOQUE EN LA SUPERFICIE
      </p>
      {engaged ? (
        <div
          key="flash"
          className="pointer-events-none absolute left-1/2 top-1/2 size-32 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,244,220,0.85),transparent_70%)]"
          style={{ animation: "battle-flash 0.35s ease-out 1" }}
        />
      ) : null}
      <div className="flex flex-col items-center gap-2">
        {broken ? (
          <p key="break" className="text-xs tracking-[0.14em] text-red-400" style={{ animation: "battle-flavor-in 0.3s ease-out both" }}>
            {breakLabel}
          </p>
        ) : engaged && plan.totalMs > 15000 ? (
          <p key={flavor} className="text-[11px] tracking-[0.1em] text-muted" style={{ animation: "battle-flavor-in 0.4s ease-out both" }}>
            {flavor}
          </p>
        ) : null}
        <p className="text-xs tracking-[0.16em]" style={{ color: tierColor }}>
          {tierLabel.toUpperCase()}
        </p>
        {/* A long, evenly matched fight can run well over a minute — without a moving bar
            and an explicit way out, sitting through it reads as the game having frozen. */}
        <div className="mt-1 h-[3px] w-40 overflow-hidden rounded-full bg-border/60">
          <div
            className="h-full rounded-full bg-primary/70 transition-[width] duration-300 ease-linear"
            style={{ width: `${Math.min(100, (elapsedMs / plan.totalMs) * 100)}%` }}
          />
        </div>
        <p className="text-[10px] tracking-[0.2em] text-muted/70">TOCA PARA OMITIR</p>
      </div>
    </div>
  );
}
