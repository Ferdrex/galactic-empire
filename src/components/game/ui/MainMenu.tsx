import { useEffect, useState } from "react";
import { playMood, playSfx, setSfxVolume, setMuted, setMusicVolume, unlockAudio } from "@/game/audio";
import { DIFICULTAD_META } from "@/game/content";
import { deleteSlot, listSlotSummaries, migrateLegacySingleSaveIntoSlots, SAVE_SLOTS, type SlotSummary } from "@/game/save";
import { useGame } from "@/game/store";
import type { Dificultad } from "@/game/types";
import { ImperialButton, ImperialWindow } from "./chrome";

export function MainMenu() {
  const newGame = useGame((s) => s.newGame);
  const continueGame = useGame((s) => s.continueGame);
  const volume = useGame((s) => s.settings.volume);
  const setVolume = useGame((s) => s.setVolume);
  const musicVolume = useGame((s) => s.settings.musicVolume);
  const setMusicVolumeStore = useGame((s) => s.setMusicVolume);
  const muted = useGame((s) => s.settings.muted);
  const setMutedStore = useGame((s) => s.setMuted);
  const [slots, setSlots] = useState<(SlotSummary | null)[]>([]);
  const [slotPicker, setSlotPicker] = useState(false);
  const [pendingSlot, setPendingSlot] = useState(1);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const [options, setOptions] = useState(false);
  const [how, setHow] = useState(false);
  const [cinematic, setCinematic] = useState(false);
  const [diff, setDiff] = useState(false);
  const [picked, setPicked] = useState<Dificultad>("equilibrado");
  const [seed, setSeed] = useState("");

  const refreshSlots = () => setSlots(listSlotSummaries());

  useEffect(() => {
    migrateLegacySingleSaveIntoSlots();
    refreshSlots();
    unlockAudio();
    playMood("menu");
  }, []);

  return (
    <>
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,rgba(5,4,10,0.55)_70%,rgba(5,4,10,0.92)_100%)]" />
      <div className="relative z-10 flex h-full flex-col items-center justify-between px-5 py-8 sm:py-12">
        <div className="pointer-events-none mt-[7vh] text-center">
          <p className="font-display text-[11px] tracking-[0.42em] text-primary/80">FERDREX GAMES STUDIOS</p>
          <h1 className="mt-4 font-display text-[clamp(2.4rem,8vw,5.4rem)] leading-[0.92] tracking-[0.18em] text-primary">
            GALACTIC
            <br />
            EMPIRE
          </h1>
          <p className="mt-4 text-sm tracking-[0.22em] text-muted">CADA MUNDO ES UN LUGAR QUE PODRIAS RECORDAR</p>
        </div>

        <div className="pointer-events-auto flex w-full max-w-3xl flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
          <ImperialButton
            onClick={() => {
              unlockAudio();
              playSfx("ok");
              refreshSlots();
              setConfirmDelete(null);
              setSlotPicker(true);
            }}
          >
            Partidas
          </ImperialButton>
          <ImperialButton tone="muted" onClick={() => setHow(true)}>
            Como se juega
          </ImperialButton>
          <ImperialButton
            tone="muted"
            onClick={() => {
              playSfx("ok");
              setCinematic(true);
            }}
          >
            Ver cinematica
          </ImperialButton>
          <ImperialButton tone="muted" onClick={() => setOptions(true)}>
            Opciones
          </ImperialButton>
        </div>
      </div>

      {slotPicker ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-bg/60 p-4 animate-in fade-in-0 duration-[var(--motion-fast)]">
          <ImperialWindow title="Partidas" subtitle="Cada ranura es independiente — empezar una no borra las demas" onClose={() => setSlotPicker(false)}>
            <div className="flex flex-col gap-2">
              {Array.from({ length: SAVE_SLOTS }, (_, i) => i + 1).map((slotNum) => {
                const s = slots[slotNum - 1] ?? null;
                if (!s) {
                  return (
                    <button
                      key={slotNum}
                      type="button"
                      onClick={() => {
                        unlockAudio();
                        playSfx("ok");
                        setPendingSlot(slotNum);
                        setSlotPicker(false);
                        setDiff(true);
                      }}
                      className="min-h-11 rounded-[10px] border border-border bg-elevated/70 px-3 py-3 text-left hover:border-primary/40"
                    >
                      <p className="font-display text-sm tracking-[0.1em] text-primary">Ranura {slotNum}</p>
                      <p className="mt-1 text-xs text-muted">Vacia — nueva partida</p>
                    </button>
                  );
                }
                return (
                  <div key={slotNum} className="rounded-[10px] border border-border bg-elevated/70 px-3 py-3">
                    <p className="font-display text-sm tracking-[0.1em] text-primary">Ranura {slotNum}</p>
                    <p className="mt-1 text-xs text-muted">
                      Turno {s.turno} · {s.mundos} mundos · {DIFICULTAD_META[s.dificultad].nombre}
                      {s.seedLabel ? ` · ${s.seedLabel}` : ""}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <ImperialButton
                        className="flex-1"
                        onClick={() => {
                          unlockAudio();
                          playMood("exploracion");
                          continueGame(slotNum);
                        }}
                      >
                        Continuar
                      </ImperialButton>
                      {confirmDelete === slotNum ? (
                        <ImperialButton
                          danger
                          className="flex-1"
                          onClick={() => {
                            deleteSlot(slotNum);
                            setConfirmDelete(null);
                            refreshSlots();
                          }}
                        >
                          Confirmar borrado
                        </ImperialButton>
                      ) : (
                        <ImperialButton tone="muted" className="flex-1" onClick={() => setConfirmDelete(slotNum)}>
                          Borrar
                        </ImperialButton>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </ImperialWindow>
        </div>
      ) : null}

      {diff ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-bg/60 p-4 animate-in fade-in-0 duration-[var(--motion-fast)]">
          <ImperialWindow title="Dificultad" onClose={() => setDiff(false)}>
            <div className="flex flex-col gap-2">
              {(Object.keys(DIFICULTAD_META) as Dificultad[]).map((id) => {
                const m = DIFICULTAD_META[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPicked(id)}
                    className={`rounded-[10px] border px-3 py-3 text-left ${
                      picked === id ? "border-primary/70 bg-primary/10" : "border-border bg-elevated/70"
                    }`}
                  >
                    <p className="font-display text-sm tracking-[0.12em] text-primary">{m.nombre}</p>
                    <p className="mt-1 text-xs text-muted">{m.blurb}</p>
                  </button>
                );
              })}
            </div>
            <label className="mt-4 block text-xs tracking-[0.14em] text-accent">SEMILLA DEL UNIVERSO</label>
            <input
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              placeholder="Vacio = universo nuevo"
              className="mt-2 min-h-11 w-full rounded-[8px] border border-border bg-elevated px-3 text-sm text-fg outline-none focus:border-primary/60"
            />
            <p className="mt-1 text-[11px] text-muted">La misma semilla reproduce la misma galaxia.</p>
            <div className="mt-4">
              <ImperialButton
                onClick={() => {
                  unlockAudio();
                  playSfx("ok");
                  playMood("exploracion");
                  newGame(pendingSlot, picked, seed.trim() || undefined);
                  setDiff(false);
                }}
              >
                Despertar el Imperio
              </ImperialButton>
            </div>
          </ImperialWindow>
        </div>
      ) : null}

      {how ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-bg/60 p-4 animate-in fade-in-0 duration-[var(--motion-fast)]">
          <ImperialWindow title="Como se juega" onClose={() => setHow(false)}>
            <ul className="space-y-3 text-sm leading-relaxed text-fg">
              <li>Explorar detecta un sistema; estudiarlo revela nombres, recursos y sociedades. Nada se entrega entero al primer vistazo.</li>
              <li>Cada turno tienes acciones. Diplomacia, invasion, explorar, viajar y estudiar gastan una. Construir e investigar no.</li>
              <li>Las civilizaciones recuerdan. Invadir, ayudar, comerciar o destruir cambia su memoria y la de sus vecinos.</li>
              <li>Cinco sendas: conquista, diplomacia, ciencia, economia o el misterio del Velo.</li>
              <li>Los mundos invadidos pierden lealtad. Protestas, sabotaje y secesion llegan antes que la rebelion.</li>
              <li>Si dejas enemigos militaristas en el Sistema Imperial, asediaran el Trono.</li>
            </ul>
            <div className="mt-4">
              <ImperialButton onClick={() => setHow(false)}>Entendido</ImperialButton>
            </div>
          </ImperialWindow>
        </div>
      ) : null}

      {cinematic ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-bg/85 p-4 animate-in fade-in-0 duration-[var(--motion-fast)]">
          <div className="w-full max-w-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-display text-sm tracking-[0.14em] text-primary">CHOQUE EN EL BORDE IMPERIAL</p>
              <button
                type="button"
                aria-label="Cerrar"
                className="flex size-11 shrink-0 items-center justify-center rounded-[8px] border border-border text-muted hover:bg-elevated hover:text-fg"
                onClick={() => setCinematic(false)}
              >
                ✕
              </button>
            </div>
            <video
              src="/video/cinematica-batalla.mp4"
              controls
              autoPlay
              className="w-full rounded-[14px] border border-primary/30"
            />
          </div>
        </div>
      ) : null}

      {options ? (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-bg/60 p-4 animate-in fade-in-0 duration-[var(--motion-fast)]">
          <ImperialWindow title="Opciones" onClose={() => setOptions(false)}>
            <label className="flex min-h-11 items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={muted}
                onChange={(e) => {
                  setMutedStore(e.target.checked);
                  setMuted(e.target.checked);
                }}
              />
              Silenciar todo
            </label>
            <label className="mt-2 block text-sm text-primary">Volumen de efectos</label>
            <p className="mt-0.5 mb-2 text-[11px] text-muted">Clicks, alertas y avisos — independiente de la musica.</p>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                setVolume(v);
                setSfxVolume(v);
              }}
              className="mt-2 mb-4 w-full accent-primary"
            />
            <label className="block text-sm text-primary">Volumen de musica</label>
            <p className="mt-0.5 mb-2 text-[11px] text-muted">Ambiente y temas, sin tocar los efectos.</p>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(musicVolume * 100)}
              onChange={(e) => {
                const v = Number(e.target.value) / 100;
                setMusicVolumeStore(v);
                setMusicVolume(v);
              }}
              className="mt-2 w-full accent-primary"
            />
            <p className="mt-4 text-xs leading-relaxed text-muted">
              Audio sintetizado a partir de las pistas originales: tronos, velos y overtures. La partida se
              guarda sola en este dispositivo.
            </p>
            <div className="mt-5">
              <ImperialButton onClick={() => setOptions(false)}>Cerrar</ImperialButton>
            </div>
          </ImperialWindow>
        </div>
      ) : null}
    </>
  );
}
