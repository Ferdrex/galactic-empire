import { useEffect, useRef, useState } from "react";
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

interface SpriteFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  duration: number;
}

/** Reads Aseprite's own "Export Sprite Sheet" JSON (Array mode) — the file a real Aseprite
 * export produces with no translation needed, so dropping a new `<who>-attack.png` +
 * `<who>-attack.json` pair in public/sprites/battle/ is a straight file swap, no code change.
 * 404/parse failure both resolve to null so the caller falls back to the static PixelSprite. */
async function loadSpriteSheet(who: string): Promise<{ image: string; frames: SpriteFrame[] } | null> {
  try {
    const res = await fetch(`/sprites/battle/${who}-attack.json`);
    if (!res.ok) return null;
    const data = await res.json();
    const rawFrames: unknown[] = Array.isArray(data.frames) ? data.frames : Object.values(data.frames ?? {});
    const frames: SpriteFrame[] = rawFrames.map((f) => {
      const rf = f as { frame: { x: number; y: number; w: number; h: number }; duration?: number };
      return { x: rf.frame.x, y: rf.frame.y, w: rf.frame.w, h: rf.frame.h, duration: rf.duration ?? 100 };
    });
    const image = data.meta?.image as string | undefined;
    if (!image || frames.length === 0) return null;
    return { image, frames };
  } catch {
    return null;
  }
}

/** Frame-by-frame playback of a real sprite-sheet animation on a <canvas> — this is what
 * an actual 2D game animation looks like (crop the right cell, hold for its own duration,
 * advance), as opposed to sliding/fading a single static pose with CSS. Plays through once
 * and calls onDone; the caller keeps showing the static PixelSprite until this is ready and
 * again once it finishes, so there's never a blank gap. */
function SpriteSheetAnimation({
  who,
  facing,
  onDone,
}: {
  who: "imperial" | EnemyTier;
  facing: "right" | "left";
  onDone: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    let cancelled = false;
    let timer: number | null = null;
    loadSpriteSheet(who).then((sheet) => {
      if (cancelled || !sheet) return;
      const img = new Image();
      img.src = `/sprites/battle/${sheet.image}`;
      img.onload = () => {
        if (cancelled) return;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext("2d");
        if (!canvas || !ctx) return;
        ctx.imageSmoothingEnabled = false;
        let i = 0;
        const drawAndSchedule = () => {
          if (cancelled) return;
          const f = sheet.frames[i]!;
          canvas.width = f.w;
          canvas.height = f.h;
          ctx.clearRect(0, 0, f.w, f.h);
          ctx.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h);
          if (i < sheet.frames.length - 1) {
            timer = window.setTimeout(() => {
              i += 1;
              drawAndSchedule();
            }, f.duration);
          } else {
            timer = window.setTimeout(() => onDoneRef.current(), f.duration);
          }
        };
        drawAndSchedule();
      };
    });
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [who]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: 128, height: 192, imageRendering: "pixelated", transform: facing === "left" ? "scaleX(-1)" : undefined }}
    />
  );
}

/** Static pose until the clash beat, then the real frame-by-frame attack animation if one
 * exists for this character — falls back to just staying on the static pose otherwise. */
function CombatFigure({
  who,
  color,
  facing,
  attacking,
}: {
  who: "imperial" | EnemyTier;
  color: string;
  facing: "right" | "left";
  attacking: boolean;
}) {
  const [hasAnim, setHasAnim] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadSpriteSheet(who).then((s) => !cancelled && setHasAnim(!!s));
    return () => {
      cancelled = true;
    };
  }, [who]);
  const [played, setPlayed] = useState(false);

  if (attacking && hasAnim && !played) {
    return <SpriteSheetAnimation who={who} facing={facing} onDone={() => setPlayed(true)} />;
  }
  return <PixelSprite who={who} color={color} facing={facing} />;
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
          <CombatFigure who="imperial" color="#d4b45a" facing="right" attacking={phase !== "advance"} />
        </div>
        {phase !== "advance" ? (
          <div
            className="pointer-events-none absolute left-1/2 top-1/2 size-24 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,244,220,0.9),transparent_70%)]"
            style={{ animation: "battle-flash 0.35s ease-out 1" }}
          />
        ) : null}
        <div style={{ animation: "battle-advance-r 0.6s ease-out both" }}>
          <CombatFigure who={tier} color={tierColor} facing="left" attacking={phase !== "advance"} />
        </div>
      </div>
      <p className="mt-6 text-xs tracking-[0.16em] text-muted">{tierLabel.toUpperCase()}</p>
    </div>
  );
}
