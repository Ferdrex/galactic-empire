import { useEffect, useState } from "react";
import { accionesDisponibles, estimarAccion, planetOwned } from "@/game/combat";
import {
  BUILDINGS,
  ESTADO_LABEL,
  GOV_LABEL,
  KNOWLEDGE_LABEL,
  NOMBRES_SUPER,
  ORIGIN_LABEL,
  RESOURCE_META,
  SUPER_BLURB,
} from "@/game/content";
import { fmt } from "@/game/format";
import {
  actitudTexto,
  civHeadline,
  felicidadTexto,
  habTexto,
  knowledgeAtLeast,
  lealtadTexto,
  militarismoTexto,
  peligroTexto,
  resourceLine,
  techTexto,
  unrestLabel,
  wantsTexto,
  whyImportant,
} from "@/game/interpret";
import { buildingSlots, useGame } from "@/game/store";
import { buildingsOf } from "@/game/sim-core";
import { useIsMobileLayout } from "@/lib/use-display-mode";
import { cn } from "@/lib/utils";
import { Backdrop, Card, ImperialButton, ImperialWindow, Meter, Stat } from "./chrome";
import { CivEmblem } from "./CivEmblem";

export function PlanetPanel() {
  const isMobile = useIsMobileLayout();
  const sistema = useGame((s) => s.sistema);
  const index = useGame((s) => s.selectedIndex);
  const close = useGame((s) => s.closeOverlay);
  const doAction = useGame((s) => s.doAction);
  const open = useGame((s) => s.openOverlay);
  const jugador = useGame((s) => s.jugador);
  const [confirmKill, setConfirmKill] = useState(false);
  const p = sistema.planetas[index];

  useEffect(() => {
    setConfirmKill(false);
  }, [index, p?.id]);

  if (!p) return null;
  const acc = accionesDisponibles(p);
  const owned = planetOwned(p.estado);
  const eds = buildingsOf(jugador, p);
  const normal = acc.filter((a) => a.id !== "destruir");
  const kill = acc.find((a) => a.id === "destruir");
  const noAcciones = jugador.acciones < 1;
  const known = knowledgeAtLeast(p, "estudiado");
  const scanned = knowledgeAtLeast(p, "explorado");
  const mapped = knowledgeAtLeast(p, "conocido");
  const showCiv = Boolean(p.civ) && scanned;
  const showSuper = Boolean(p.superTipo) && scanned;

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 z-30 flex justify-center p-3 pt-16 pb-24",
        isMobile ? "items-end" : "items-stretch justify-end p-4 pt-16 pb-24",
      )}
    >
      <ImperialWindow
        title={p.nombre}
        subtitle={`${p.tipo}${p.esCapital ? " · capital" : ""}`}
        onClose={close}
        className={cn(
          "w-full animate-in fade-in-0 duration-[var(--motion-fast)]",
          isMobile
            ? "h-auto max-h-[calc(100dvh-10rem)] slide-in-from-bottom-6"
            : "h-full max-h-full slide-in-from-right-6",
        )}
      >
        <div className="flex flex-col gap-3">
          <Card title="Identidad">
            <Stat label="Catalogo" value={p.catalogo} tone="cyan" />
            {known ? <Stat label="Origen del nombre" value={ORIGIN_LABEL[p.nameOrigin]} /> : null}
            <Stat label="Conocimiento" value={KNOWLEDGE_LABEL[p.conocimiento]} tone="gold" />
            {known ? <Stat label="Rareza" value={`${p.dna.rareza}`} tone={p.dna.rareza >= 70 ? "gold" : "fg"} /> : null}
            {p.esCapital ? <p className="mt-2 font-display text-[11px] tracking-[0.14em] text-primary">CAPITAL IMPERIAL</p> : null}
            {showSuper && p.superTipo ? (
              <p className="mt-2 font-display text-[11px] tracking-[0.12em] text-primary">
                {NOMBRES_SUPER[p.superTipo]}
                <span className="mt-1 block font-sans text-[11px] tracking-normal text-muted">{SUPER_BLURB[p.superTipo]}</span>
              </p>
            ) : p.anomalia && !scanned ? (
              <p className="mt-2 text-[11px] text-accent">Las sondas no cierran. Hay una lectura anomala.</p>
            ) : null}
            {scanned ? <p className="mt-2 text-[11px] leading-relaxed text-muted">{whyImportant(p)}</p> : (
              <p className="mt-2 text-[11px] text-muted">Estudia el mundo para saber que es y por que importa.</p>
            )}
          </Card>

          <Card title="Entorno">
            {scanned ? (
              <>
                <Stat label="Temperatura" value={`${p.temp} C`} />
                <Stat label="Gravedad" value={`${p.grav} g`} />
                <Stat label="Atmosfera" value={p.atmosfera} />
                <Stat label="Radio" value={`${fmt(p.radio)} km`} />
                <Stat label="Lunas" value={String(p.lunas)} />
                <Stat label="Bioma" value={p.bioma} tone="cyan" />
                {known ? (
                  <>
                    <Stat label="Habitabilidad" value={`${p.dna.habitabilidad}%`} tone="green" />
                    <p className="mt-1 text-[11px] text-muted">{habTexto(p.dna.habitabilidad)}</p>
                    <Stat label="Peligro" value={`${p.dna.peligrosidad}%`} tone={p.dna.peligrosidad >= 60 ? "red" : "fg"} />
                    <p className="mt-1 text-[11px] text-muted">{peligroTexto(p.dna.peligrosidad)}</p>
                  </>
                ) : null}
              </>
            ) : (
              <p className="text-sm text-muted">
                Cuerpo planetario detectado. Temperatura y bioma pendientes de sonda.
                {p.senales ? " Hay senales." : " Sin trafico evidente."}
              </p>
            )}
          </Card>

          <Card title="Recursos">
            {known ? (
              <>
                <Stat label="Principal" value={`${RESOURCE_META[p.recursos.primario.id].nombre} · ${p.recursos.primario.riqueza}/5`} tone="gold" />
                <Stat label="Secundario" value={`${RESOURCE_META[p.recursos.secundario.id].nombre} · ${p.recursos.secundario.riqueza}/5`} />
                {p.recursos.oculto?.revelado ? (
                  <Stat label="Oculto" value={`${RESOURCE_META[p.recursos.oculto.id].nombre} · ${p.recursos.oculto.riqueza}/5`} tone="cyan" />
                ) : p.recursos.oculto ? (
                  <p className="mt-1 text-[11px] text-accent">Lecturas residuales: un recurso no identificado.</p>
                ) : null}
                <p className="mt-2 text-[11px] leading-relaxed text-muted">{resourceLine(p, true)}</p>
              </>
            ) : scanned ? (
              <p className="text-sm text-muted">Hay explotacion posible ({p.recurso}). Una sonda larga revelara la veta.</p>
            ) : (
              <p className="text-sm text-muted">Inventario planetario desconocido.</p>
            )}
          </Card>

          {showCiv && p.civ ? (
            <Card title="Civilizacion">
              <div className="mb-1 flex items-center gap-2.5">
                {known ? <CivEmblem civ={p.civ} size={34} /> : null}
                <p className="font-display text-sm text-primary">{mapped || known ? civHeadline(p.civ) : p.civ.nombre}</p>
              </div>
              <p className="mb-2 text-[11px] leading-relaxed text-muted">{wantsTexto(p.civ)}</p>
              <Stat label="Poblacion" value={fmt(p.civ.poblacion)} />
              {known ? (
                <>
                  <Stat label="Gobierno" value={GOV_LABEL[p.civ.cultura.gobierno]} />
                  <Stat label="Actitud" value={p.civ.actitud} tone={p.civ.actitud === "hostil" ? "red" : p.civ.actitud === "amigable" ? "green" : "fg"} />
                  <p className="mt-1 text-[11px] text-muted">{actitudTexto(p.civ.actitud)}</p>
                  <Stat label="Tecnologia" value={String(p.civ.tech)} tone="cyan" />
                  <p className="mt-1 text-[11px] text-muted">{techTexto(p.civ.tech)}</p>
                  <Stat label="Felicidad" value={`${p.civ.felicidad}%`} tone={p.civ.felicidad >= 50 ? "green" : "red"} />
                  <p className="mt-1 text-[11px] text-muted">{felicidadTexto(p.civ.felicidad)}</p>
                  <Stat label="Militarismo" value={`${p.civ.militarismo}%`} tone={p.civ.militarismo >= 70 ? "red" : "fg"} />
                  <p className="mt-1 text-[11px] text-muted">{militarismoTexto(p.civ.militarismo)}</p>
                  <p className="mt-2 text-[11px] text-muted">{p.civ.rasgos.join(" · ")}</p>
                  <p className="mt-1 text-[11px] italic text-muted">{p.civ.cultura.filosofia}</p>
                  {p.civ.memoria !== 0 ? (
                    <Stat label="Memoria del Imperio" value={`${p.civ.memoria > 0 ? "+" : ""}${p.civ.memoria}`} tone={p.civ.memoria < 0 ? "red" : "green"} />
                  ) : null}
                </>
              ) : (
                <p className="text-[11px] text-muted">Sociedad detectada. Estudia para leer su gobierno y su memoria.</p>
              )}
            </Card>
          ) : scanned ? (
            <Card title="Biosfera">
              <p className={p.vida ? "text-sm text-ok" : "text-sm text-muted"}>
                {p.vida ? "Vida detectada. Sin interlocutor diplomatico... todavia." : "Sin senales de vida."}
              </p>
            </Card>
          ) : null}

          {mapped && p.civ?.cronica?.length ? (
            <Card title="Historia">
              <ul className="space-y-1.5 text-[12px] leading-relaxed text-fg">
                {p.civ.cronica.slice(0, 6).map((e) => (
                  <li key={`${e.anno}-${e.causa}`}>
                    <span className="text-primary">Año {e.anno}.</span> {e.texto}
                  </li>
                ))}
              </ul>
            </Card>
          ) : known && p.civ?.historia?.length ? (
            <Card title="Historia">
              <p className="text-[12px] leading-relaxed text-muted">{p.civ.historia[0]}</p>
            </Card>
          ) : null}

          {owned && !p.esCapital ? (
            <Card title="Situacion imperial">
              <Stat label="Lealtad" value={`${Math.round(p.lealtad)}%`} tone={p.lealtad < 30 ? "red" : "green"} />
              <Meter value={p.lealtad} tone={p.lealtad < 30 ? "red" : p.lealtad < 55 ? "gold" : "green"} />
              <p className="mt-1.5 text-[11px] text-muted">{lealtadTexto(p.lealtad, p.unrest)}</p>
              <Stat label="Estabilidad" value={unrestLabel(p.unrest)} tone={p.unrest ? "red" : "green"} />
              {p.estado ? <Stat label="Estatuto" value={ESTADO_LABEL[p.estado]} tone="gold" /> : null}
              <p className="mt-2 text-[11px] text-muted">
                Ranuras {eds.length}/{buildingSlots(p.radio)}
                {eds.length ? ` · ${eds.map((e) => BUILDINGS.find((b) => b.id === e)?.nombre).filter(Boolean).join(", ")}` : ""}
              </p>
              <div className="mt-2">
                <ImperialButton tone="cyan" onClick={() => open("buildings")}>
                  Edificios
                </ImperialButton>
              </div>
            </Card>
          ) : p.esCapital ? (
            <p className="text-xs text-muted">El Trono se gobierna desde Edificios, Ciencia y el Astillero.</p>
          ) : p.estado ? (
            <p className="text-xs tracking-[0.14em] text-ok">ESTADO: {ESTADO_LABEL[p.estado]}</p>
          ) : null}

          {noAcciones && normal.length ? (
            <p className="text-xs text-danger">Sin acciones este turno. Avanza el turno para reponerlas.</p>
          ) : null}

          {normal.length ? (
            <Card title="Acciones">
              <div className="flex flex-col gap-2">
                {normal.map((a) => {
                  const est = estimarAccion(a.id, p, jugador);
                  return (
                    <ImperialButton
                      key={a.id}
                      tone={a.tone === "green" ? "green" : a.tone === "red" ? "red" : a.tone === "cyan" ? "cyan" : "gold"}
                      disabled={est.disabled || noAcciones}
                      onClick={() => doAction(a.id)}
                    >
                      <span className="block">{a.label}</span>
                      <span className="mt-0.5 block text-[10px] tracking-normal opacity-70">
                        {est.label} · {est.detail} · 1 accion
                      </span>
                    </ImperialButton>
                  );
                })}
              </div>
            </Card>
          ) : null}

          {kill ? (
            <Card title="Protocolo de exterminio" danger>
              {confirmKill ? (
                <div className="flex flex-col gap-2">
                  <p className="text-xs text-danger">Irreversible. {estimarAccion("destruir", p, jugador).detail}.</p>
                  <ImperialButton danger disabled={noAcciones} onClick={() => doAction("destruir")}>
                    Confirmar aniquilacion
                  </ImperialButton>
                  <ImperialButton tone="muted" onClick={() => setConfirmKill(false)}>
                    Abortar
                  </ImperialButton>
                </div>
              ) : (
                <ImperialButton danger disabled={noAcciones} onClick={() => setConfirmKill(true)}>
                  Destruir el planeta
                </ImperialButton>
              )}
            </Card>
          ) : null}
        </div>
      </ImperialWindow>
    </div>
  );
}

export function ResultPanel() {
  const res = useGame((s) => s.lastResult);
  const close = useGame((s) => s.closeOverlay);
  const victoria = useGame((s) => s.jugador.victoria);
  const open = useGame((s) => s.openOverlay);
  if (!res) return null;
  const tone =
    res.color === "red" ? "red" : res.color === "green" ? "green" : res.color === "cyan" ? "cyan" : "gold";
  return (
    <Backdrop onClose={close}>
      <ImperialWindow title={res.titulo} tone={tone === "red" ? "red" : tone === "cyan" ? "cyan" : "gold"}>
        <div className="space-y-3">
          {res.mensajes.map((m, i) => (
            <p key={`${i}-${m}`} className="text-sm leading-relaxed text-fg">
              {m}
            </p>
          ))}
          <div className="space-y-1 border-t border-border pt-3 text-sm">
            {res.rep ? (
              <p className={res.rep > 0 ? "text-ok" : "text-danger"}>
                Reputacion: {res.rep > 0 ? "+" : ""}
                {res.rep}%
              </p>
            ) : null}
            {res.flota ? (
              <p className={res.flota > 0 ? "text-ok" : "text-danger"}>
                Flota: {res.flota > 0 ? "+" : ""}
                {res.flota} naves
              </p>
            ) : null}
            {res.sold ? (
              <p className={res.sold > 0 ? "text-ok" : "text-danger"}>
                Soldados: {res.sold > 0 ? "+" : ""}
                {fmt(res.sold)}
              </p>
            ) : null}
            {res.rec ? (
              <p className="text-primary">
                Recursos: {res.rec > 0 ? "+" : ""}
                {fmt(res.rec)}
              </p>
            ) : null}
            {res.ciencia ? <p className="text-accent">Ciencia: {res.ciencia > 0 ? "+" : ""}{res.ciencia}</p> : null}
            {res.influencia ? <p className="text-ok">Influencia: {res.influencia > 0 ? "+" : ""}{res.influencia}</p> : null}
            {res.artefactos ? <p className="text-primary">Artefactos: +{res.artefactos}</p> : null}
          </div>
          <ImperialButton
            onClick={() => {
              if (victoria) open("victory");
              else close();
            }}
          >
            Continuar
          </ImperialButton>
        </div>
      </ImperialWindow>
    </Backdrop>
  );
}
