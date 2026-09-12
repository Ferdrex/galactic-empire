import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import {
  playMood,
  playSfx,
  playSiegeAmbient,
  setSfxVolume,
  setMuted,
  setMusicVolume,
  setTension,
  stopSiegeAmbient,
  unlockAudio,
} from "@/game/audio";
import { planetOwned } from "@/game/combat";
import { useGame } from "@/game/store";
import { ChroniclePanel } from "./ui/Chronicle";
import { Hud } from "./ui/Hud";
import { MainMenu } from "./ui/MainMenu";
import {
  Buildings,
  Cheats,
  Cinematic,
  DiscoveryPanel,
  EndScreen,
  Empire,
  EventPanel,
  FleetHall,
  GalaxyMap,
  PauseMenu,
  Research,
  SettingsPanel,
  Shipyard,
  ToastBar,
  TurnReport,
  Tutorial,
} from "./ui/Overlays";
import { PlanetPanel, ResultPanel } from "./ui/PlanetPanel";

const AppCanvas = lazy(() => import("./canvas/SystemCanvas").then((m) => ({ default: m.AppCanvas })));

/**
 * @react-three/fiber's Canvas needs a real DOM + WebGL context — it cannot render on the
 * server at all. TanStack Start's SSR streams Suspense boundaries, and a boundary that
 * unconditionally wraps a client-only Canvas (rather than one nested behind a screen-state
 * conditional, as this used to be) can be left as a hidden, never-revealed `<div
 * id="S:n" style="display:none">` streaming placeholder — the canvas mounts inside it,
 * measures a zero-size container, and never recovers even after hydration. Gating on a
 * post-mount flag keeps the canvas out of SSR entirely, which is what it needs.
 */
function ClientOnly({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? children : fallback;
}

export function GameApp() {
  const screen = useGame((s) => s.screen);
  const overlay = useGame((s) => s.overlay);
  const cinematic = useGame((s) => s.cinematic);
  const volume = useGame((s) => s.settings.volume);
  const musicVolume = useGame((s) => s.settings.musicVolume);
  const muted = useGame((s) => s.settings.muted);
  const logroCount = useGame((s) => s.jugador.logros.length);
  const amenazaCapital = useGame((s) => s.jugador.amenazaCapital);
  const sistemas = useGame((s) => s.sistemas);
  const open = useGame((s) => s.openOverlay);
  const close = useGame((s) => s.closeOverlay);

  useEffect(() => {
    setSfxVolume(volume);
  }, [volume]);

  useEffect(() => {
    setMusicVolume(musicVolume);
  }, [musicVolume]);

  useEffect(() => {
    setMuted(muted);
  }, [muted]);

  // Achievements unlock from many separate store actions (doAction, explore, nextTurn,
  // build, research) — watching the count here catches all of them from one place instead
  // of repeating the same "did logros grow?" check at every call site. Guarded on
  // "already in game" so loading a save that already has achievements (continueGame) syncs
  // the counter silently instead of firing the sting for every past achievement at once.
  const prevLogros = useRef(logroCount);
  const prevScreen = useRef(screen);
  useEffect(() => {
    const enteringGame = prevScreen.current !== "game" && screen === "game";
    if (screen === "game" && !enteringGame && logroCount > prevLogros.current) {
      playSfx("achievement");
    }
    prevLogros.current = logroCount;
    prevScreen.current = screen;
  }, [logroCount, screen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useGame.getState();
      if (s.screen !== "game") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (s.cinematic) {
        if (e.key === "Escape" || e.key === " " || e.key === "Enter") s.finishCinematic();
        return;
      }
      if (e.key === "Escape") {
        if (s.overlay) close();
        else open("pause");
        return;
      }
      if (s.overlay && s.overlay !== "planet") return;
      if (e.key === "e" || e.key === "E") s.explore();
      else if (e.key === "m" || e.key === "M") open("map");
      else if (e.key === "t" || e.key === "T") s.nextTurn();
      else if (e.key === "b" || e.key === "B") open("shipyard");
      else if (e.key === "c" || e.key === "C") open("research");
      else if (e.key === "i" || e.key === "I") open("empire");
      else if (/^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        if (s.sistema.planetas[idx]) s.selectPlanet(idx);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, open]);

  useEffect(() => {
    if (screen === "game" && !cinematic) playMood("exploracion");
  }, [screen, cinematic]);

  // The ambient drone sours in real time with how badly the empire is doing — average
  // loyalty across owned worlds, and the threat bearing down on the capital — instead of
  // staying a fixed clean patch. No new sound assets, just live detune/noise on the voice
  // already playing (see audio.ts's setTension).
  useEffect(() => {
    if (screen !== "game") {
      setTension(0);
      return;
    }
    if (cinematic) return;
    const owned = sistemas.flatMap((sys) => sys.planetas).filter((p) => planetOwned(p.estado));
    const avgLoyalty = owned.length ? owned.reduce((sum, p) => sum + p.lealtad, 0) / owned.length : 100;
    const loyaltyTension = Math.max(0, (60 - avgLoyalty) / 60);
    const threatTension = amenazaCapital / 100;
    setTension(Math.max(loyaltyTension, threatTension));
  }, [screen, cinematic, sistemas, amenazaCapital]);

  // Same threshold the HUD uses to surface "Amenaza capital" — loops a named siege track
  // (public/audio/asedio-capital.mp3) over the ambient pad when one exists; a no-op today
  // since tension already sours the synth side of this.
  useEffect(() => {
    if (screen === "game" && !cinematic && amenazaCapital >= 40) playSiegeAmbient();
    else stopSiegeAmbient();
  }, [screen, cinematic, amenazaCapital]);

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-bg text-fg" onPointerDown={() => unlockAudio()}>
      <div className="absolute inset-0" style={{ touchAction: screen === "menu" ? "auto" : "none" }}>
        <ClientOnly fallback={<div className="h-full w-full bg-bg" />}>
          <Suspense fallback={<div className="h-full w-full bg-bg" />}>
            <AppCanvas />
          </Suspense>
        </ClientOnly>
      </div>
      {screen === "menu" ? (
        <MainMenu />
      ) : (
        <>
          {overlay !== "fleet" ? <Hud /> : null}
          {overlay === "fleet" ? <FleetHall /> : null}
          {overlay === "planet" ? <PlanetPanel /> : null}
          {overlay === "result" ? <ResultPanel /> : null}
          {overlay === "map" ? <GalaxyMap /> : null}
          {overlay === "shipyard" ? <Shipyard /> : null}
          {overlay === "research" ? <Research /> : null}
          {overlay === "empire" ? <Empire /> : null}
          {overlay === "buildings" ? <Buildings /> : null}
          {overlay === "pause" ? <PauseMenu /> : null}
          {overlay === "settings" ? <SettingsPanel /> : null}
          {overlay === "cheats" ? <Cheats /> : null}
          {overlay === "turn" ? <TurnReport /> : null}
          {overlay === "event" ? <EventPanel /> : null}
          {overlay === "discovery" ? <DiscoveryPanel /> : null}
          {overlay === "tutorial" ? <Tutorial /> : null}
          {overlay === "victory" ? <EndScreen kind="victory" /> : null}
          {overlay === "defeat" ? <EndScreen kind="defeat" /> : null}
          {overlay === "chronicle" ? <ChroniclePanel /> : null}
          <Cinematic />
          <ToastBar />
        </>
      )}
    </div>
  );
}
