import { useEffect, useState } from "react";
import { playCue, playMood, playSfx, setSfxVolume, setMuted, setMusicVolume } from "@/game/audio";
import { computeBattlePlan } from "@/game/battle-sprites";
import { planetOwned } from "@/game/combat";
import {
  BUILDINGS,
  KNOWLEDGE_LABEL,
  LOGROS,
  NAVE_OPTS,
  NOMBRES_SUPER,
  SOLD_OPTS,
  STAR_COLOR,
  TECHS,
  TUTORIAL_STEPS,
} from "@/game/content";
import { canEnactEdict, crisisLabel, EDICT_IDS, edictCooldownLeft, EDICTOS } from "@/game/edicts";
import { fmt } from "@/game/format";
import { canBuild } from "@/game/sim";
import { buildingsOf, planetById } from "@/game/sim-core";
import { buildingSlots, poderImperial, techCost, totalPlanetas, useGame } from "@/game/store";
import type { DiscoveryBeat, DisplayMode, Sistema } from "@/game/types";
import { cn } from "@/lib/utils";
import { Backdrop, Card, ImperialButton, ImperialWindow, Meter, Stat } from "./chrome";
import { BattleCutaway } from "./BattleCutaway";
import { CivEmblem } from "./CivEmblem";

export function GalaxyMap() {
  const sistemas = useGame((s) => s.sistemas);
  const actual = useGame((s) => s.sistema);
  const travel = useGame((s) => s.travel);
  const close = useGame((s) => s.closeOverlay);
  const j = useGame((s) => s.jugador);
  const [hover, setHover] = useState<string | null>(null);
  return (
    <Backdrop onClose={close}>
      <ImperialWindow title="Mapa galactico" subtitle={`${sistemas.length} sistemas explorados`} tone="green" wide onClose={close}>
        <div className="relative mb-4 h-52 overflow-hidden rounded-[12px] border border-border bg-bg sm:h-64">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_40%,rgba(212,180,90,0.08),transparent_50%),radial-gradient(ellipse_at_80%_20%,rgba(78,205,196,0.08),transparent_45%)]" />
          <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" aria-hidden>
            {sistemas.length > 1
              ? sistemas.slice(1).map((s, i) => {
                  const prev = sistemas[i]!;
                  return (
                    <line
                      key={`l-${s.id}`}
                      x1={prev.mapX}
                      y1={prev.mapY}
                      x2={s.mapX}
                      y2={s.mapY}
                      stroke="#3a3424"
                      strokeWidth="0.35"
                    />
                  );
                })
              : null}
          </svg>
          {sistemas.map((s) => {
            const owned = s.planetas.filter((p) => planetOwned(p.estado)).length;
            const here = s.id === actual.id;
            const color = owned ? "#d4b45a" : (STAR_COLOR[s.tipo] ?? "#4ecdc4");
            const revealed = s.conocimiento !== "detectado" && s.conocimiento !== "desconocido";
            const superHere = revealed && s.planetas.some((p) => p.superTipo);
            return (
              <button
                key={s.id}
                type="button"
                title={s.conocimiento === "detectado" ? s.catalogo : s.nombre}
                onMouseEnter={() => setHover(s.id)}
                onMouseLeave={() => setHover(null)}
                onClick={() => {
                  if (here) return;
                  playSfx("warp");
                  playMood("viaje");
                  travel(s.id);
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={{
                  left: `${s.mapX}%`,
                  top: `${s.mapY}%`,
                  width: here ? 14 : superHere ? 12 : 8,
                  height: here ? 14 : superHere ? 12 : 8,
                  background: color,
                  boxShadow: here ? "0 0 0 2px #d4b45a, 0 0 12px #d4b45a" : `0 0 8px ${color}`,
                }}
              />
            );
          })}
          {hover ? (
            <p className="pointer-events-none absolute bottom-2 left-2 font-display text-[10px] tracking-[0.14em] text-primary">
              {(() => {
                const h = sistemas.find((s) => s.id === hover);
                if (!h) return "";
                return h.conocimiento === "detectado" ? h.catalogo : h.nombre;
              })()}
            </p>
          ) : null}
        </div>
        <p className="mb-3 text-[11px] text-muted">
          Viajar gasta 1 accion{j.techs.includes("propulsion") ? " — propulsion: viaje libre" : ""}.
        </p>
        <div className="space-y-3">
          {sistemas.map((s) => {
            const actualHere = s.id === actual.id;
            const supers = s.planetas
              .map((p) =>
                p.superTipo && (p.conocimiento === "explorado" || p.conocimiento === "estudiado" || p.conocimiento === "conocido")
                  ? NOMBRES_SUPER[p.superTipo]
                  : "",
              )
              .filter(Boolean);
            const owned = s.planetas.filter((p) => planetOwned(p.estado)).length;
            return (
              <Card key={s.id} title={(s.conocimiento === "detectado" ? s.catalogo : s.nombre) + (actualHere ? " · actual" : "")}>
                <Stat label="Estrella" value={s.tipo} />
                <Stat label="Planetas" value={String(s.planetas.length)} />
                <Stat label="Dominio" value={`${owned} mundos`} tone="cyan" />
                <Stat label="Saber" value={KNOWLEDGE_LABEL[s.conocimiento]} />
                {s.abandonado ? <p className="mt-1 text-[11px] text-muted">Sistema silencioso.</p> : null}
                {s.anomalia ? <p className="mt-1 text-[11px] text-accent">Anomalia detectada.</p> : null}
                {supers.length ? <p className="mt-1 text-[11px] text-primary">{supers.join(" · ")}</p> : null}
                {!actualHere ? (
                  <div className="mt-2">
                    <ImperialButton
                      tone="cyan"
                      disabled={!j.techs.includes("propulsion") && j.acciones < 1}
                      onClick={() => {
                        playSfx("warp");
                        playMood("viaje");
                        travel(s.id);
                      }}
                    >
                      Viajar
                    </ImperialButton>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] text-muted">Reputacion {j.rep}% · los mundos enemigos recuerdan tus actos.</p>
      </ImperialWindow>
    </Backdrop>
  );
}

export function Shipyard() {
  const j = useGame((s) => s.jugador);
  const buyShips = useGame((s) => s.buyShips);
  const buySoldiers = useGame((s) => s.buySoldiers);
  const close = useGame((s) => s.closeOverlay);
  const open = useGame((s) => s.openOverlay);
  return (
    <Backdrop onClose={close}>
      <ImperialWindow title="Astillero imperial" subtitle={`Recursos: ${fmt(j.rec)} · Flota ${j.flota}`} onClose={close}>
        <Card title="Construccion de naves">
          <div className="flex flex-col gap-2">
            {NAVE_OPTS.map(([n, c]) => (
              <ImperialButton key={n} tone="cyan" disabled={j.rec < c} onClick={() => buyShips(n, c)}>
                +{n} naves ({fmt(c)} rec)
              </ImperialButton>
            ))}
          </div>
        </Card>
        <div className="h-3" />
        <Card title="Reclutamiento">
          <p className="mb-2 text-xs text-muted">Tropas actuales: {fmt(j.sold)}</p>
          <div className="flex flex-col gap-2">
            {SOLD_OPTS.map(([n, c]) => (
              <ImperialButton key={n} tone="green" disabled={j.rec < c} onClick={() => buySoldiers(n, c)}>
                +{fmt(n)} soldados ({fmt(c)} rec)
              </ImperialButton>
            ))}
          </div>
        </Card>
        <div className="h-3" />
        <ImperialButton tone="gold" onClick={() => open("fleet")}>
          Ver la flota
        </ImperialButton>
      </ImperialWindow>
    </Backdrop>
  );
}

/** 2D chrome for the "fleet" overlay — deliberately NOT a Backdrop+ImperialWindow modal, since
 * the persistent 3D canvas renders the actual hangar behind this (see FleetHallScene in
 * SystemCanvas.tsx); a full opaque modal would hide the thing the player opened this to see. */
const PODER_BREAKDOWN: { label: string; value: (j: import("@/game/types").Jugador) => number }[] = [
  { label: "Flota (x100)", value: (j) => j.flota * 100 },
  { label: "Soldados (/100)", value: (j) => Math.floor(j.sold / 100) },
  { label: "Tecnologias (x800)", value: (j) => j.techs.length * 800 },
  { label: "Ciencia (x15)", value: (j) => j.ciencia * 15 },
  { label: "Influencia (x20)", value: (j) => j.influencia * 20 },
  { label: "Artefactos (x400)", value: (j) => j.artefactos * 400 },
];

export function FleetHall() {
  const j = useGame((s) => s.jugador);
  const close = useGame((s) => s.closeOverlay);
  const tab = useGame((s) => s.fleetHallTab);
  const setTab = useGame((s) => s.setFleetHallTab);
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col justify-between">
      <header className="pointer-events-auto flex items-start justify-between gap-3 border-b border-primary/25 bg-bg/70 px-4 py-3 backdrop-blur-sm sm:px-6">
        <div>
          <p className="font-display text-[10px] tracking-[0.28em] text-primary">SALON DE LA FLOTA</p>
          <p className="mt-0.5 text-xs text-muted">
            {tab === "soldados" ? "Cada soldado real, en formacion" : "Arrastra para orbitar · rueda para acercarte"}
          </p>
        </div>
        <button
          type="button"
          aria-label="Cerrar"
          className="flex size-11 shrink-0 items-center justify-center rounded-[8px] border border-border text-muted hover:bg-elevated hover:text-fg"
          onClick={() => {
            playSfx("click");
            close();
          }}
        >
          ✕
        </button>
      </header>

      {tab === "poder" ? (
        <div className="pointer-events-auto mx-auto mb-3 w-full max-w-sm rounded-[14px] border border-accent/30 bg-bg/85 px-5 py-4 backdrop-blur-sm">
          <p className="mb-2 font-display text-[11px] tracking-[0.16em] text-accent">DESGLOSE DE PODER</p>
          <div className="space-y-1">
            {PODER_BREAKDOWN.map((row) => (
              <div key={row.label} className="flex items-baseline justify-between text-sm">
                <span className="text-muted">{row.label}</span>
                <span className="font-display tabular-nums text-fg">{fmt(row.value(j))}</span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-baseline justify-between border-t border-border pt-2 text-sm">
            <span className="text-primary">Total</span>
            <span className="font-display tabular-nums text-accent">{fmt(poderImperial(j))}</span>
          </div>
        </div>
      ) : null}

      <div className="pointer-events-auto mx-auto mb-4 flex w-full max-w-md flex-col items-center gap-2">
        <div className="grid w-full grid-cols-3 gap-1.5 rounded-[14px] border border-primary/25 bg-bg/75 p-1.5 backdrop-blur-sm">
          <button
            type="button"
            onClick={() => {
              playSfx("click");
              setTab("flota");
            }}
            className={cn(
              "flex min-h-11 flex-col items-center justify-center rounded-[10px] text-sm transition-colors",
              tab === "flota" ? "bg-primary/15 text-primary" : "text-muted hover:text-fg",
            )}
          >
            <span className="text-[10px] uppercase tracking-[0.1em]">Flota</span>
            <span className="font-display tabular-nums">{fmt(j.flota)}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playSfx("click");
              setTab("soldados");
            }}
            className={cn(
              "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-[10px] text-sm transition-colors",
              tab === "soldados" ? "bg-ok/15 text-ok" : "text-muted hover:text-fg",
            )}
          >
            <span className="flex items-center gap-1.5">
              <img src="/images/soldados.webp" alt="" className="size-5 rounded-full border border-ok/40 object-cover object-top" />
              <span className="text-[10px] uppercase tracking-[0.1em]">Soldados</span>
            </span>
            <span className="font-display tabular-nums">{fmt(j.sold)}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playSfx("click");
              setTab("poder");
            }}
            className={cn(
              "flex min-h-11 flex-col items-center justify-center rounded-[10px] text-sm transition-colors",
              tab === "poder" ? "bg-accent/15 text-accent" : "text-muted hover:text-fg",
            )}
          >
            <span className="text-[10px] uppercase tracking-[0.1em]">✊ Poder</span>
            <span className="font-display tabular-nums">{fmt(poderImperial(j))}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function Research() {
  const j = useGame((s) => s.jugador);
  const sistemas = useGame((s) => s.sistemas);
  const research = useGame((s) => s.research);
  const close = useGame((s) => s.closeOverlay);
  return (
    <Backdrop onClose={close}>
      <ImperialWindow title="Centro de investigacion" subtitle={`Recursos: ${fmt(j.rec)} · Ciencia ${j.ciencia}`} tone="cyan" onClose={close}>
        <div className="space-y-3">
          {TECHS.map((t) => {
            const have = j.techs.includes(t.id);
            const cost = techCost(j, t.costo, sistemas);
            return (
              <Card key={t.id} title={t.nombre}>
                <p className="mb-2 text-xs text-muted">{t.desc}</p>
                <ImperialButton
                  disabled={have || j.rec < cost}
                  onClick={() => {
                    if (research(t.id)) playSfx("tech");
                  }}
                >
                  {have ? "Ya investigada" : `Investigar (${fmt(cost)} rec)`}
                </ImperialButton>
              </Card>
            );
          })}
        </div>
      </ImperialWindow>
    </Backdrop>
  );
}

function labelIds(ids: string[], sistemas: Sistema[]): string[] {
  return ids.map((id) => planetById(sistemas, id)?.nombre ?? id);
}

export function Empire() {
  const j = useGame((s) => s.jugador);
  const sistemas = useGame((s) => s.sistemas);
  const close = useGame((s) => s.closeOverlay);
  const enactEdict = useGame((s) => s.enactEdict);
  const mundos = totalPlanetas(j);
  const mercados = Object.values(j.edificios).reduce((n, l) => n + l.filter((b) => b === "mercado").length, 0);
  return (
    <Backdrop onClose={close}>
      <ImperialWindow
        title="Imperio galactico"
        subtitle={`Poder ${fmt(poderImperial(j))} · ${mundos} mundos`}
        tone="purple"
        onClose={close}
      >
        <Card title="Caminos a la corona">
          <p className="mb-1 text-[11px] text-muted">Conquista · 15 mundos</p>
          <Meter value={mundos} max={15} />
          <p className="mt-2 mb-1 text-[11px] text-muted">Diplomacia · aliados e influencia, 0 holocaustos</p>
          <Meter value={j.aliados.length} max={7} tone="green" />
          <p className="mt-2 mb-1 text-[11px] text-muted">Ciencia · 5 tec + academia</p>
          <Meter value={j.techs.length} max={5} tone="cyan" />
          <p className="mt-2 mb-1 text-[11px] text-muted">Economia · mercados y tesoro</p>
          <Meter value={Math.min(3, mercados)} max={3} tone="gold" />
          <p className="mt-2 mb-1 text-[11px] text-muted">Misterio · senal, umbral, artefactos</p>
          <Meter value={j.artefactos} max={3} tone="cyan" />
        </Card>
        <Card title="Doctrina imperial">
          <p className="text-[12px] text-muted">
            {j.edicto ? `${EDICTOS[j.edicto].nombre}: ${EDICTOS[j.edicto].efecto}` : "Sin doctrina. La primera es gratis."}
            {edictCooldownLeft(j) > 0 ? ` (cambio posible en ${edictCooldownLeft(j)} ciclos)` : ""}
          </p>
          {j.crisis ? <p className="mt-1 text-[12px] text-danger">Crisis: {crisisLabel(j.crisis)}</p> : null}
          <div className="mt-2 flex flex-col gap-2">
            {EDICT_IDS.map((id) => {
              const check = canEnactEdict(j, id);
              return (
                <ImperialButton
                  key={id}
                  tone={j.edicto === id ? "gold" : "muted"}
                  disabled={!check.ok}
                  onClick={() => {
                    if (enactEdict(id)) playSfx("ok");
                  }}
                >
                  {EDICTOS[id].nombre}
                  {check.ok ? ` · ${check.costLabel}` : ""}
                </ImperialButton>
              );
            })}
          </div>
        </Card>
        <p className="mt-2 text-[11px] text-muted">
          Universo {j.seedLabel} · Ciencia {j.ciencia} · Influencia {j.influencia} · Artefactos {j.artefactos}
          {j.rutas ? ` · Rutas ${j.rutas}` : ""}
        </p>
        {j.guerraSanta ? <p className="mt-2 text-sm text-danger">Guerra santa: las teocracias no perdonan.</p> : null}
        <div className="h-3" />
        <DiplomacyLedger sistemas={sistemas} />
        <Section title="Aliados" items={labelIds(j.aliados, sistemas)} />
        <Section title="Controlados" items={labelIds(j.controlados, sistemas)} />
        <Section title="Anexados" items={labelIds(j.anexados, sistemas)} />
        <Section title="Invadidos" items={labelIds(j.invasiones, sistemas)} />
        <Section title="Civilizados" items={labelIds(j.civilizados, sistemas)} />
        <Section title="Colonias" items={labelIds(j.colonias, sistemas)} />
        <p className="mt-3 text-sm text-danger">Planetas destruidos: {j.destruidos}</p>
        {j.amenazaCapital > 0 ? (
          <p className="mt-2 text-sm text-primary">Amenaza sobre el Trono: {Math.round(j.amenazaCapital)}%</p>
        ) : null}
        {j.logros.length ? (
          <Card title="Logros">
            <ul className="space-y-1 text-sm">
              {LOGROS.filter((l) => j.logros.includes(l.id)).map((l) => (
                <li key={l.id} className="text-primary">
                  {l.nombre}
                  <span className="block text-[11px] text-muted">{l.desc}</span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
        {j.logEventos.length ? (
          <div className="mt-3">
            <Card title="Cronica">
              <ul className="space-y-1 text-[12px] text-muted">
                {j.logEventos.slice(0, 8).map((e, i) => (
                  <li key={`${e}-${i}`}>{e}</li>
                ))}
              </ul>
            </Card>
          </div>
        ) : null}
        <p className="mt-3 text-[11px] text-muted">{sistemas.length} sistemas cartografiados.</p>
      </ImperialWindow>
    </Backdrop>
  );
}

function DiplomacyLedger({ sistemas }: { sistemas: Sistema[] }) {
  const rows = sistemas
    .flatMap((s) => s.planetas)
    .filter((p) => p.civ && (p.civ.memoria !== 0 || p.civ.actitud === "hostil" || p.civ.actitud === "devoto"))
    .sort((a, b) => Math.abs(b.civ!.memoria) - Math.abs(a.civ!.memoria))
    .slice(0, 8);
  if (!rows.length) return null;
  return (
    <Card title="Memoria galactica">
      <ul className="space-y-2">
        {rows.map((p) => (
          <li key={p.id} className="flex items-center gap-2 text-[12px]">
            <CivEmblem civ={p.civ!} size={22} />
            <span className={p.civ!.memoria < 0 ? "text-danger" : "text-ok"}>
              {p.civ!.nombre}: {p.civ!.actitud} ({p.civ!.memoria > 0 ? "+" : ""}
              {p.civ!.memoria})
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="mb-3">
      <p className="font-display text-[11px] tracking-[0.14em] text-accent">
        {title.toUpperCase()} ({items.length})
      </p>
      <p className="mt-1 text-sm text-fg">{items.length ? items.join(" · ") : "(ninguno)"}</p>
    </div>
  );
}

export function Buildings() {
  const selectedIndex = useGame((s) => s.selectedIndex);
  const sistema = useGame((s) => s.sistema);
  const jugador = useGame((s) => s.jugador);
  const build = useGame((s) => s.build);
  const close = useGame((s) => s.closeOverlay);
  const open = useGame((s) => s.openOverlay);
  const p = sistema.planetas[selectedIndex];
  if (!p) return null;
  const eds = buildingsOf(jugador, p);
  const slots = buildingSlots(p.radio);
  return (
    <Backdrop onClose={close}>
      <ImperialWindow title={`Edificios — ${p.nombre}`} subtitle={`Ranuras ${eds.length}/${slots}`} onClose={() => open("planet")}>
        {eds.length ? (
          <Card title="Construidos">
            {eds.map((e, i) => {
              const def = BUILDINGS.find((b) => b.id === e);
              return (
                <p key={`${e}-${i}`} className="text-sm">
                  {def?.nombre} — {def?.efecto}
                </p>
              );
            })}
          </Card>
        ) : null}
        <div className="mt-3 space-y-3">
          {eds.length >= slots ? (
            <p className="text-sm text-danger">Sin ranuras. El radio del mundo limita la obra.</p>
          ) : (
            BUILDINGS.map((b) => {
              const blocked = !canBuild(eds, b.id);
              return (
                <Card key={b.id} title={b.nombre}>
                  <p className="mb-2 text-xs text-muted">{b.efecto}</p>
                  <ImperialButton disabled={blocked || jugador.rec < b.costo} onClick={() => build(b.id)}>
                    {blocked ? "Ya construido" : `Construir (${fmt(b.costo)} rec)`}
                  </ImperialButton>
                </Card>
              );
            })
          )}
        </div>
      </ImperialWindow>
    </Backdrop>
  );
}

export function PauseMenu() {
  const close = useGame((s) => s.closeOverlay);
  const open = useGame((s) => s.openOverlay);
  const saveNow = useGame((s) => s.saveNow);
  const seed = useGame((s) => s.jugador.seedLabel);
  const [confirm, setConfirm] = useState(false);
  return (
    <Backdrop onClose={close}>
      <ImperialWindow title="Pausa" onClose={close}>
        <p className="mb-3 text-[11px] text-muted">Universo {seed}</p>
        <div className="flex flex-col gap-2">
          <ImperialButton onClick={close}>Reanudar</ImperialButton>
          <ImperialButton
            onClick={() => {
              saveNow();
              close();
            }}
          >
            Guardar partida
          </ImperialButton>
          <ImperialButton tone="cyan" onClick={() => open("settings")}>
            Configuracion
          </ImperialButton>
          <ImperialButton tone="cyan" onClick={() => open("chronicle")}>
            Cronica del Imperio
          </ImperialButton>
          <ImperialButton tone="muted" onClick={() => setConfirm(true)}>
            Volver al menu
          </ImperialButton>
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-muted">
          Atajos: Esc pausa · 1-9 planeta · E explorar · M mapa · T turno · B astillero · C ciencia · I imperio
        </p>
        {confirm ? (
          <div className="mt-4">
            <p className="mb-2 text-sm text-muted">La partida ya esta guardada. Salir al menu?</p>
            <ImperialButton
              danger
              onClick={() => {
                saveNow();
                useGame.setState({ screen: "menu", overlay: null });
                playMood("menu");
              }}
            >
              Confirmar
            </ImperialButton>
          </div>
        ) : null}
      </ImperialWindow>
    </Backdrop>
  );
}

const DISPLAY_MODE_OPTIONS: { id: DisplayMode; label: string }[] = [
  { id: "auto", label: "Automatico" },
  { id: "desktop", label: "PC" },
  { id: "mobile", label: "Celular" },
];

export function SettingsPanel() {
  const settings = useGame((s) => s.settings);
  const setVolume = useGame((s) => s.setVolume);
  const setMusicVolumeStore = useGame((s) => s.setMusicVolume);
  const setMutedStore = useGame((s) => s.setMuted);
  const setReducedFx = useGame((s) => s.setReducedFx);
  const setDisplayMode = useGame((s) => s.setDisplayMode);
  const open = useGame((s) => s.openOverlay);
  const [taps, setTaps] = useState(0);
  return (
    <Backdrop onClose={() => open("pause")}>
      <ImperialWindow title="Configuracion" tone="cyan" onClose={() => open("pause")}>
        <button
          type="button"
          className="mb-3 text-left font-display text-xs tracking-[0.2em] text-primary"
          onClick={() => {
            const n = taps + 1;
            setTaps(n);
            if (n >= 7) open("cheats");
          }}
        >
          PROTOCOLO IMPERIAL
        </button>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={settings.muted}
            onChange={(e) => {
              setMutedStore(e.target.checked);
              setMuted(e.target.checked);
            }}
          />
          Silenciar todo
        </label>
        <label className="mt-2 text-sm text-primary">Volumen de efectos</label>
        <p className="mt-0.5 mb-2 text-[11px] text-muted">Clicks, alertas y avisos — independiente de la musica.</p>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(settings.volume * 100)}
          onChange={(e) => {
            const v = Number(e.target.value) / 100;
            setVolume(v);
            setSfxVolume(v);
          }}
          className="mt-2 mb-4 w-full accent-primary"
        />
        <label className="text-sm text-primary">Volumen de musica</label>
        <p className="mt-0.5 mb-2 text-[11px] text-muted">Ambiente y temas, sin tocar los efectos (clicks, alertas).</p>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(settings.musicVolume * 100)}
          onChange={(e) => {
            const v = Number(e.target.value) / 100;
            setMusicVolumeStore(v);
            setMusicVolume(v);
          }}
          className="mt-2 mb-4 w-full accent-primary"
        />
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={settings.reducedFx}
            onChange={(e) => setReducedFx(e.target.checked)}
          />
          Modo rendimiento (menos estrellas)
        </label>
        <div className="mt-4">
          <label className="text-sm text-primary">En que jugas</label>
          <p className="mt-0.5 mb-2 text-[11px] text-muted">Ajusta la interfaz a PC o celular sin depender del tamano de pantalla.</p>
          <div className="grid grid-cols-3 gap-1.5">
            {DISPLAY_MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  playSfx("click");
                  setDisplayMode(opt.id);
                }}
                className={cn(
                  "min-h-11 rounded-[8px] border px-2 font-display text-[11px] tracking-[0.1em] transition-colors duration-[var(--motion-quick)]",
                  settings.displayMode === opt.id
                    ? "border-accent/50 bg-accent/15 text-accent"
                    : "border-border text-muted hover:border-accent/30",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4">
          <ImperialButton onClick={() => open("pause")}>Volver</ImperialButton>
        </div>
      </ImperialWindow>
    </Backdrop>
  );
}

export function Cheats() {
  const cheat = useGame((s) => s.cheat);
  const close = useGame((s) => s.closeOverlay);
  const j = useGame((s) => s.jugador);
  return (
    <Backdrop onClose={close}>
      <ImperialWindow title="Panel de pruebas" tone="red" onClose={close}>
        <p className="mb-3 text-xs text-muted">
          Rec {fmt(j.rec)} · Flota {j.flota} · Sold {fmt(j.sold)}
        </p>
        <div className="flex flex-col gap-2">
          <ImperialButton danger onClick={() => cheat("rec")}>
            +100K recursos
          </ImperialButton>
          <ImperialButton danger onClick={() => cheat("flota")}>
            +100 naves
          </ImperialButton>
          <ImperialButton danger onClick={() => cheat("sold")}>
            +1M soldados
          </ImperialButton>
          <ImperialButton danger onClick={() => cheat("rep")}>
            Reputacion 100%
          </ImperialButton>
          <ImperialButton danger onClick={() => cheat("acciones")}>
            Reponer acciones
          </ImperialButton>
          <ImperialButton danger onClick={() => cheat("tech")}>
            Desbloquear tecnologias
          </ImperialButton>
        </div>
      </ImperialWindow>
    </Backdrop>
  );
}

export function TurnReport() {
  const report = useGame((s) => s.turnReport);
  const close = useGame((s) => s.closeOverlay);
  const pending = useGame((s) => s.jugador.pendingEvent);

  useEffect(() => {
    if (!report) return;
    // A lost world always outweighs a rising threat — play the graver cue when both land the same turn.
    if (report.ia.some((n) => n.tipo === "rebelion" || n.tipo === "ataque_exitoso")) playSfx("rebellion");
    else if (report.ia.some((n) => n.tipo === "asedio")) playSfx("siege");
  }, [report]);

  if (!report) return null;
  const hostile = report.ia.some((n) => n.tipo === "ataque_exitoso" || n.tipo === "rebelion" || n.tipo === "asedio");
  return (
    <Backdrop onClose={close}>
      <ImperialWindow title={`Informe — turno ${report.turno}`} tone={hostile ? "red" : "cyan"} onClose={close}>
        <Stat label="Tributo" value={`+${fmt(report.ingresos)} rec`} tone="gold" />
        {report.edificios.length ? (
          <ul className="mt-2 space-y-1 text-xs text-muted">
            {report.edificios.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : null}
        {report.evento ? (
          <p className="mt-3 text-sm text-fg">{report.evento.mensaje}</p>
        ) : (
          <p className="mt-3 text-sm text-muted">La galaxia permanece en calma relativa.</p>
        )}
        {pending ? (
          <p className="mt-2 text-xs text-primary">Hay una decision pendiente al cerrar este informe.</p>
        ) : null}
        {report.ia.map((n, i) => (
          <p
            key={i}
            className={`mt-2 text-sm ${
              n.tipo === "ataque_exitoso" || n.tipo === "rebelion"
                ? "text-danger"
                : n.tipo === "ataque_repelido"
                  ? "text-ok"
                  : "text-accent"
            }`}
          >
            {n.mensaje}
          </p>
        ))}
        {report.lealtad?.length ? (
          <p className="mt-2 text-xs text-danger">{report.lealtad.join(" · ")}</p>
        ) : null}
        {report.logros.length ? (
          <p className="mt-3 text-sm text-primary">
            Logros: {LOGROS.filter((l) => report.logros.includes(l.id)).map((l) => l.nombre).join(", ")}
          </p>
        ) : null}
        <div className="mt-4">
          <ImperialButton onClick={close}>Entendido</ImperialButton>
        </div>
      </ImperialWindow>
    </Backdrop>
  );
}

export function Tutorial() {
  const dismiss = useGame((s) => s.dismissTutorial);
  const [step, setStep] = useState(0);
  const cur = TUTORIAL_STEPS[step]!;
  return (
    <Backdrop>
      <ImperialWindow title={cur.title} subtitle={`${step + 1} / ${TUTORIAL_STEPS.length}`}>
        <p className="text-sm leading-relaxed text-fg">{cur.body}</p>
        <div className="mt-4 flex gap-2">
          {step < TUTORIAL_STEPS.length - 1 ? (
            <ImperialButton onClick={() => setStep(step + 1)}>Siguiente</ImperialButton>
          ) : (
            <ImperialButton onClick={dismiss}>Comenzar</ImperialButton>
          )}
        </div>
      </ImperialWindow>
    </Backdrop>
  );
}

export function EndScreen({ kind }: { kind: "victory" | "defeat" }) {
  const j = useGame((s) => s.jugador);
  useEffect(() => {
    playCue(kind === "victory" ? "victoria" : "derrota");
  }, [kind]);
  const winText =
    j.victoriaTipo === "diplomacia"
      ? "Mundos firman sin una sola orbita en llamas. La corona se llama paz."
      : j.victoriaTipo === "ciencia"
        ? "La red academica ilumina la galaxia. El Imperio comprende antes de conquistar."
        : j.victoriaTipo === "economia"
          ? "Los peajes sostienen la corona. Nadie dispara: todos pagan."
          : j.victoriaTipo === "misterio"
            ? "Leiste la nota. El Velo ya no es un rumor: es un archivo."
            : "Quince mundos juran tu corona. La galaxia aprende un nombre nuevo.";
  return (
    <Backdrop>
      <ImperialWindow
        title={kind === "victory" ? "Emperador galactico" : "El imperio cae"}
        tone={kind === "victory" ? "gold" : "red"}
      >
        <p className="text-sm leading-relaxed">
          {kind === "victory" ? winText : "El Trono se apaga. Sin corona, sin temor, sin mapa."}
        </p>
        <div className="mt-3 space-y-1 text-sm">
          <Stat label="Turno" value={String(j.turno)} />
          <Stat label="Mundos" value={String(totalPlanetas(j))} tone="gold" />
          <Stat label="Poder" value={fmt(poderImperial(j))} tone="cyan" />
          {j.victoriaTipo ? <Stat label="Senda" value={j.victoriaTipo} tone="gold" /> : null}
        </div>
        <div className="mt-4 flex flex-col gap-2">
          {kind === "victory" ? (
            <ImperialButton
              onClick={() => {
                const vistas = j.victoriasVistas.includes(j.victoriaTipo)
                  ? j.victoriasVistas
                  : [...j.victoriasVistas, j.victoriaTipo];
                useGame.setState({ overlay: null, jugador: { ...j, victoria: false, victoriasVistas: vistas } });
              }}
            >
              Seguir gobernando
            </ImperialButton>
          ) : null}
          <ImperialButton tone="cyan" onClick={() => useGame.setState({ overlay: "chronicle" })}>
            Ver cronica del imperio
          </ImperialButton>
          <ImperialButton
            tone="muted"
            onClick={() => {
              playMood("menu");
              useGame.setState({ screen: "menu", overlay: null });
            }}
          >
            Volver al menu
          </ImperialButton>
        </div>
      </ImperialWindow>
    </Backdrop>
  );
}

export function Cinematic() {
  const cinematic = useGame((s) => s.cinematic);
  const finish = useGame((s) => s.finishCinematic);
  const reduced = useGame((s) => s.settings.reducedFx);
  // A battle can run up to a minute — this grace window is just long enough that a click
  // already in flight when the cutaway opens (e.g. the "Invadir" click itself) can't
  // double as an instant skip, without making a deliberate skip feel unresponsive.
  const [skippable, setSkippable] = useState(false);

  useEffect(() => {
    if (!cinematic) {
      setSkippable(false);
      return;
    }
    setSkippable(false);
    const skipTimer = window.setTimeout(() => setSkippable(true), 280);
    if (cinematic.kind === "destroy") {
      playMood("destruccion");
      playSfx("boom");
    }
    if (cinematic.kind === "combat") playMood("combate");
    if (cinematic.kind === "warp") {
      playSfx("warp");
      playMood("viaje");
    }
    const ms =
      cinematic.kind === "destroy"
        ? reduced
          ? 700
          : 2000
        : cinematic.kind === "warp"
          ? reduced
            ? 700
            : 900
          : cinematic.kind === "combat"
            ? computeBattlePlan(cinematic.fuerzaRatio, reduced).totalMs
            : 700;
    const t = window.setTimeout(finish, ms);
    return () => {
      window.clearTimeout(skipTimer);
      window.clearTimeout(t);
    };
  }, [cinematic, finish, reduced]);

  if (!cinematic) return null;

  if (cinematic.kind === "combat") {
    return (
      <button
        type="button"
        className="contents"
        onClick={skippable ? finish : undefined}
        aria-label="Omitir"
      >
        <BattleCutaway planetId={cinematic.planetId} fuerzaRatio={cinematic.fuerzaRatio} />
      </button>
    );
  }

  const label = cinematic.kind === "destroy" ? "IMPACTO CONFIRMADO" : "SALTO HIPERLUMINICO";

  return (
    <button
      type="button"
      className="absolute inset-0 z-40 flex items-center justify-center bg-bg/30"
      onClick={finish}
    >
      <div
        className={
          cinematic.kind === "destroy"
            ? "absolute inset-0 animate-pulse bg-[radial-gradient(circle,rgba(196,69,60,0.35),transparent_60%)]"
            : "absolute inset-0 bg-[radial-gradient(ellipse,rgba(212,180,90,0.2),transparent_55%)]"
        }
      />
      <p className="relative font-display text-sm tracking-[0.35em] text-primary">{label}</p>
    </button>
  );
}

export function ToastBar() {
  const toast = useGame((s) => s.toast);
  const ack = useGame((s) => s.toastAck);
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(ack, 1800);
    return () => window.clearTimeout(t);
  }, [toast, ack]);
  if (!toast) return null;
  return (
    <div className="pointer-events-none absolute top-20 left-1/2 z-50 -translate-x-1/2 rounded-[10px] border border-ok/40 bg-surface px-4 py-2 text-sm text-ok">
      {toast}
    </div>
  );
}

export function EventPanel() {
  const ev = useGame((s) => s.jugador.pendingEvent);
  const resolve = useGame((s) => s.resolveEvent);
  if (!ev) return null;
  return (
    <Backdrop>
      <ImperialWindow title={ev.titulo} tone="gold">
        <p className="mb-4 text-sm leading-relaxed text-fg">{ev.cuerpo}</p>
        <div className="flex flex-col gap-2">
          {ev.opciones.map((o) => (
            <ImperialButton
              key={o.id}
              tone={o.id === "vender" || o.id === "reprimir" || o.id === "explotar" ? "red" : "gold"}
              onClick={() => {
                playSfx("ok");
                resolve(o.id);
              }}
            >
              <span className="block">{o.label}</span>
              <span className="mt-0.5 block text-[10px] tracking-normal text-muted">{o.hint}</span>
            </ImperialButton>
          ))}
        </div>
      </ImperialWindow>
    </Backdrop>
  );
}

const DISCOVERY_META: Record<
  DiscoveryBeat["kind"],
  { tone: "gold" | "cyan" | "red" | "green" | "purple"; eyebrow: string }
> = {
  raro: { tone: "gold", eyebrow: "MUNDO RARO" },
  civilizacion: { tone: "green", eyebrow: "PRIMER CONTACTO" },
  super: { tone: "purple", eyebrow: "LECTURA IMPOSIBLE" },
  recurso: { tone: "cyan", eyebrow: "HALLAZGO EN LA CORTEZA" },
  anomalia: { tone: "purple", eyebrow: "ANOMALIA" },
  ruina: { tone: "red", eyebrow: "ECOS DE UNA ERA ANTERIOR" },
  antigua: { tone: "gold", eyebrow: "ANTES DE ESTE UNIVERSO" },
};

export function DiscoveryPanel() {
  const beat = useGame((s) => s.jugador.discovery);
  const dismiss = useGame((s) => s.dismissDiscovery);
  useEffect(() => {
    if (beat) playSfx("discover");
  }, [beat]);
  if (!beat) return null;
  const meta = DISCOVERY_META[beat.kind] ?? DISCOVERY_META.raro;
  return (
    <Backdrop onClose={dismiss}>
      <ImperialWindow title={beat.titulo} tone={meta.tone} onClose={dismiss}>
        <p className="text-[11px] tracking-[0.18em] text-accent">{meta.eyebrow}</p>
        <p className="mt-2 text-sm leading-relaxed text-fg">{beat.cuerpo}</p>
        <div className="mt-4">
          <ImperialButton tone={meta.tone === "purple" || meta.tone === "red" ? "gold" : meta.tone} onClick={dismiss}>
            Anotar en el archivo
          </ImperialButton>
        </div>
      </ImperialWindow>
    </Backdrop>
  );
}
