import { FlaskConical, Globe2, Map, Pause, Ship, Swords } from "lucide-react";
import { playSfx } from "@/game/audio";
import { ESTADO_COLOR, ESTADO_LABEL, KNOWLEDGE_LABEL, NOMBRES_SUPER } from "@/game/content";
import { fmt } from "@/game/format";
import { exploreCost, poderImperial, totalPlanetas, useGame } from "@/game/store";
import { objetivoTexto } from "@/game/sim";
import { cn } from "@/lib/utils";

export function Hud() {
  const j = useGame((s) => s.jugador);
  const sistema = useGame((s) => s.sistema);
  const sistemas = useGame((s) => s.sistemas);
  const open = useGame((s) => s.openOverlay);
  const nextTurn = useGame((s) => s.nextTurn);
  const explore = useGame((s) => s.explore);
  const overlay = useGame((s) => s.overlay);
  const selected = useGame((s) => s.selectedIndex);
  const selectPlanet = useGame((s) => s.selectPlanet);
  const cost = exploreCost(j, sistemas.length, sistemas);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between">
      <div className="pointer-events-auto border-b border-primary/25 bg-bg/80 backdrop-blur-sm">
        <header className="flex items-start justify-between gap-3 px-3 py-2 sm:px-5">
          <div className="min-w-0">
            <p className="font-display text-[10px] tracking-[0.28em] text-primary">GALACTIC EMPIRE</p>
            <p className="mt-0.5 truncate text-xs text-muted">
              {sistema.nombre} · {sistema.tipo} · Turno {j.turno}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="hidden items-center gap-1 sm:flex" aria-label="Acciones restantes">
              {Array.from({ length: j.accionesMax }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    "size-2 rounded-full",
                    i < j.acciones ? "bg-primary" : "bg-border",
                  )}
                />
              ))}
            </div>
            <button
              type="button"
              className="flex size-11 shrink-0 items-center justify-center rounded-[8px] border border-border text-muted hover:text-fg"
              aria-label="Pausa"
              onClick={() => {
                playSfx("click");
                open(overlay === "pause" ? null : "pause");
              }}
            >
              <Pause className="size-4" />
            </button>
          </div>
        </header>
        <div className="flex flex-wrap gap-x-3 gap-y-1 px-3 pb-1.5 text-[11px] tabular-nums sm:px-5 sm:gap-x-4">
          <span className="text-primary">Flota {j.flota}</span>
          <span>Sold {fmt(j.sold)}</span>
          <span className="text-primary">Rec {fmt(j.rec)}</span>
          <span className="text-accent">Cie {j.ciencia}</span>
          <span className="text-ok">Inf {j.influencia}</span>
          {j.artefactos ? <span className="text-primary">Art {j.artefactos}</span> : null}
          {j.rutas ? <span className="text-ok">Rutas {j.rutas}</span> : null}
          <span className={j.rep < 30 ? "text-danger" : "text-ok"}>Rep {j.rep}%</span>
          <span className="text-accent">Poder {fmt(poderImperial(j))}</span>
          <span className="text-muted">Mundos {totalPlanetas(j)}</span>
          <span className="text-primary sm:hidden">
            Acc {j.acciones}/{j.accionesMax}
          </span>
        </div>
        <p className="px-3 pb-2 text-[10px] leading-snug tracking-wide text-muted sm:px-5">
          {objetivoTexto(j, sistemas)}
          {j.amenazaCapital >= 40 ? ` · Amenaza capital ${Math.round(j.amenazaCapital)}%` : ""}
        </p>
      </div>

      <div>
        <div className="pointer-events-auto mx-2 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:mx-4">
          {sistema.planetas.map((p, i) => {
            const color = p.estado ? ESTADO_COLOR[p.estado] : p.esCapital ? "#d4b45a" : "#8a8374";
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  playSfx("click");
                  selectPlanet(i);
                }}
                className={cn(
                  "flex min-h-11 min-w-[7.5rem] shrink-0 flex-col justify-center rounded-[10px] border px-2.5 py-1.5 text-left",
                  selected === i ? "border-primary/70 bg-primary/15" : "border-border bg-surface/80",
                )}
              >
                <span className="truncate font-display text-[10px] tracking-[0.1em]" style={{ color }}>
                  {p.nombre}
                </span>
                <span className="truncate text-[10px] text-muted">
                  {p.esCapital
                    ? "Capital"
                    : p.conocimiento === "detectado"
                      ? KNOWLEDGE_LABEL[p.conocimiento]
                      : p.superTipo && (p.conocimiento === "explorado" || p.conocimiento === "estudiado" || p.conocimiento === "conocido")
                        ? NOMBRES_SUPER[p.superTipo]
                        : p.estado
                          ? ESTADO_LABEL[p.estado]
                          : p.tipo}
                </span>
              </button>
            );
          })}
        </div>
        <nav className="pointer-events-auto border-t border-primary/25 bg-bg/88 px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-sm">
          <div className="mx-auto grid max-w-4xl grid-cols-3 gap-1.5 sm:grid-cols-6">
            <NavBtn icon={Globe2} label={`Explorar (${fmt(cost)})`} onClick={explore} />
            <NavBtn icon={Map} label="Mapa" onClick={() => open("map")} />
            <NavBtn icon={Ship} label="Astillero" onClick={() => open("shipyard")} />
            <NavBtn icon={FlaskConical} label="Ciencia" onClick={() => open("research")} />
            <NavBtn icon={Swords} label="Imperio" onClick={() => open("empire")} />
            <NavBtn icon={null} label="Avanzar turno" primary onClick={nextTurn} />
          </div>
        </nav>
      </div>
    </div>
  );
}

function NavBtn({
  icon: Icon,
  label,
  onClick,
  primary,
}: {
  icon: typeof Globe2 | null;
  label: string;
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        playSfx("click");
        onClick();
      }}
      className={cn(
        "flex min-h-12 items-center justify-center gap-1.5 rounded-[10px] border px-2 font-display text-[10px] tracking-[0.12em] sm:text-[11px]",
        primary
          ? "border-primary/60 bg-primary/15 text-primary"
          : "border-border bg-elevated/80 text-fg/90 hover:border-primary/40",
      )}
    >
      {Icon ? <Icon className="size-3.5 shrink-0" strokeWidth={1.75} /> : null}
      <span className="truncate">{label}</span>
    </button>
  );
}
