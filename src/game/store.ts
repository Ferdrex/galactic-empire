import { create } from "zustand";
import { calcular, lealtadInicial, planetOwned } from "./combat";
import { BUILDINGS, DIFICULTAD_META, LOGROS, TECHS } from "./content";
import { applyEdictCost, canEnactEdict } from "./edicts";
import { resolveEvent, scanDiscovery } from "./events";
import { clamp } from "./format";
import { applyKnowledge, collectUsedNames, genHomeSystem, genSistema, loyalCiv } from "./generator";
import { canonicalSeed, mix, mulberry32 } from "./rng";
import {
  blankJugadorFields,
  defaultSettings,
  getActiveSlot,
  hasSave as hasPersistedSave,
  loadSaveFromSlot,
  persistToSlot,
  SAVE_VERSION,
  setActiveSlot,
} from "./save";
import {
  accionesMaxFor,
  applyActionConsequences,
  applyActionYields,
  buildingSlots,
  canBuild,
  checkLogros,
  checkVictoria,
  collectTribute,
  exploreCost,
  grantEstado,
  techCost,
  tickIa,
  tickLoyalty,
  tickRebellion,
  tickSiege,
  tickTurnEvents,
  tickNomadReturn,
  totalPlanetas,
  turnRng,
  poderImperial,
} from "./sim";
import { buildingsOf, planetById, stripOwnership } from "./sim-core";
import type {
  Accion,
  BuildingId,
  CombatResult,
  Dificultad,
  DisplayMode,
  DiscoveryBeat,
  EdictId,
  Jugador,
  Overlay,
  Planeta,
  SaveFile,
  Settings,
  Sistema,
  TechId,
  TurnReport,
} from "./types";

export { buildingSlots, exploreCost, poderImperial, techCost, totalPlanetas, hasPersistedSave as hasSave };

function clone<T>(v: T): T {
  return structuredClone(v);
}

function blankJugador(d: Dificultad = "equilibrado"): Jugador {
  const meta = DIFICULTAD_META[d];
  return {
    ...blankJugadorFields(d),
    rec: meta.rec,
    flota: meta.flota,
    sold: meta.sold,
    acciones: meta.acciones,
    accionesMax: meta.acciones,
    logEventos: ["El Trono de Nebulae jura lealtad. El Imperio despierta."],
  };
}

function persist(state: { jugador: Jugador; sistemas: Sistema[]; sistema: Sistema; settings: Settings; activeSlot: number }) {
  const payload: SaveFile = {
    version: SAVE_VERSION,
    jugador: state.jugador,
    sistemas: state.sistemas.map((s) => (s.id === state.sistema.id ? state.sistema : s)),
    sistemaId: state.sistema.id,
    settings: state.settings,
  };
  persistToSlot(state.activeSlot, payload);
}

type Cinematic =
  | null
  | { kind: "destroy"; planetId: string }
  | { kind: "combat"; planetId: string; fuerzaRatio: number }
  | { kind: "warp" };

interface GameStore {
  screen: "menu" | "game";
  /** Which of the SAVE_SLOTS this session reads/writes — set by newGame/continueGame, not player-editable mid-game. */
  activeSlot: number;
  overlay: Overlay;
  jugador: Jugador;
  sistema: Sistema;
  sistemas: Sistema[];
  selectedIndex: number;
  lastResult: CombatResult | null;
  turnReport: TurnReport | null;
  settings: Settings;
  cinematic: Cinematic;
  toast: string | null;
  /** Which panel the "fleet" overlay's Salon de la Flota shows — pure UI navigation, not persisted. */
  fleetHallTab: "flota" | "soldados" | "poder";
  setFleetHallTab: (t: "flota" | "soldados" | "poder") => void;
  newGame: (slot: number, d?: Dificultad, seedInput?: string) => void;
  continueGame: (slot: number) => boolean;
  explore: () => void;
  travel: (id: string) => void;
  selectPlanet: (index: number) => void;
  openOverlay: (o: Overlay) => void;
  closeOverlay: () => void;
  doAction: (accion: Accion) => void;
  finishCinematic: () => void;
  buyShips: (n: number, cost: number) => boolean;
  buySoldiers: (n: number, cost: number) => boolean;
  research: (id: TechId) => boolean;
  enactEdict: (id: EdictId) => boolean;
  build: (id: BuildingId) => boolean;
  nextTurn: () => void;
  resolveEvent: (optionId: string) => void;
  dismissDiscovery: () => void;
  setVolume: (v: number) => void;
  setMusicVolume: (v: number) => void;
  setMuted: (v: boolean) => void;
  setReducedFx: (v: boolean) => void;
  setDisplayMode: (v: DisplayMode) => void;
  dismissTutorial: () => void;
  saveNow: () => void;
  toastAck: () => void;
  cheat: (kind: "rec" | "flota" | "sold" | "rep" | "tech" | "acciones") => void;
}

const emptySystem: Sistema = {
  id: "void",
  nombre: "",
  catalogo: "",
  tipo: "Enana Amarilla",
  edad: 0,
  seed: 0,
  planetas: [],
  discoveredTurn: 0,
  mapX: 50,
  mapY: 50,
  conocimiento: "desconocido",
  anomalia: false,
  abandonado: false,
};

function toastFor(_s: GameStore, msg: string) {
  return { toast: msg };
}

function nextOverlayAfterTurn(j: Jugador): Overlay {
  if (j.derrota) return "defeat";
  if (j.victoria) return "victory";
  return "turn";
}

function usedSet(sistemas: Sistema[]): Set<string> {
  return collectUsedNames(sistemas);
}

function sensorSweep(j: Jugador, dest: Sistema) {
  if (!j.techs.includes("sensores")) return;
  const target = dest.planetas.find((p) => p.conocimiento === "detectado" || p.conocimiento === "explorado" || p.conocimiento === "desconocido");
  if (!target) return;
  applyKnowledge(target, "estudiado", j.techs.includes("xenolinguistica"));
  dest.conocimiento = dest.conocimiento === "detectado" || dest.conocimiento === "desconocido" ? "explorado" : dest.conocimiento;
}

export const useGame = create<GameStore>((set, get) => ({
  screen: "menu",
  activeSlot: getActiveSlot(),
  overlay: null,
  jugador: blankJugador(),
  sistema: emptySystem,
  sistemas: [],
  selectedIndex: -1,
  lastResult: null,
  turnReport: null,
  settings: defaultSettings(),
  cinematic: null,
  toast: null,
  fleetHallTab: "flota",
  setFleetHallTab: (t) => set({ fleetHallTab: t }),

  newGame: (slot, d = "equilibrado", seedInput) => {
    setActiveSlot(slot);
    const { seed, label } = canonicalSeed(seedInput);
    const rng = mulberry32(seed);
    const sistema = genHomeSystem(rng, seed);
    const jugador = blankJugador(d);
    jugador.seed = seed;
    jugador.seedLabel = label;
    const capital = sistema.planetas.find((p) => p.esCapital) ?? sistema.planetas[0]!;
    jugador.colonias = [capital.id];
    jugador.edificios = { [capital.id]: [...capital.edificios] };
    const settings = { ...get().settings };
    const next = {
      screen: "game" as const,
      activeSlot: slot,
      overlay: jugador.tutorialDone ? null : ("tutorial" as Overlay),
      jugador,
      sistema,
      sistemas: [sistema],
      selectedIndex: -1,
      lastResult: null,
      turnReport: null,
      settings,
      cinematic: null,
      toast: null,
    };
    persist(next);
    set(next);
  },

  continueGame: (slot) => {
    const save = loadSaveFromSlot(slot);
    if (!save) return false;
    setActiveSlot(slot);
    const sistema = save.sistemas.find((s) => s.id === save.sistemaId) ?? save.sistemas[0];
    if (!sistema) return false;
    set({
      screen: "game",
      activeSlot: slot,
      overlay: save.jugador.pendingEvent ? "event" : save.jugador.discovery ? "discovery" : null,
      jugador: save.jugador,
      sistema,
      sistemas: save.sistemas,
      selectedIndex: -1,
      lastResult: null,
      turnReport: null,
      settings: { ...defaultSettings(), ...save.settings },
      cinematic: null,
      toast: null,
    });
    return true;
  },

  explore: () => {
    const s = get();
    if (s.cinematic) return;
    if (s.jugador.pendingEvent) {
      set({ overlay: "event", toast: "Hay una decision pendiente" });
      return;
    }
    const cost = exploreCost(s.jugador, s.sistemas.length, s.sistemas);
    if (s.jugador.acciones < 1) {
      set(toastFor(s, "Sin acciones este turno"));
      return;
    }
    if (s.jugador.rec < cost) {
      set(toastFor(s, `Explorar cuesta ${cost} rec`));
      return;
    }
    const sistemas = s.sistemas.map((sys) => (sys.id === s.sistema.id ? s.sistema : sys));
    const rng = mulberry32(mix(s.jugador.seed, Math.imul(s.jugador.turno + 3, 7919) ^ Math.imul(sistemas.length + 1, 1301) ^ s.jugador.rngSalt));
    const nuevo = genSistema(rng, s.jugador.turno, s.jugador.dificultad, s.jugador.seed, usedSet(sistemas));
    if (s.jugador.techs.includes("sensores")) {
      nuevo.conocimiento = "explorado";
      for (const p of nuevo.planetas) {
        if (p.conocimiento === "detectado") applyKnowledge(p, "explorado", s.jugador.techs.includes("xenolinguistica"));
      }
    }
    sistemas.push(nuevo);
    const jugador = {
      ...s.jugador,
      rec: s.jugador.rec - cost,
      acciones: s.jugador.acciones - 1,
      rngSalt: s.jugador.rngSalt + 1,
    };
    const beat = scanDiscovery(nuevo);
    jugador.discovery = beat;
    jugador.logEventos = [`Exploracion: ${nuevo.nombre}${nuevo.abandonado ? " (silencio)" : ""}.`, ...jugador.logEventos].slice(0, 40);
    const logros = checkLogros(jugador, sistemas);
    const next = {
      ...s,
      jugador,
      sistema: nuevo,
      sistemas,
      selectedIndex: -1,
      overlay: null as Overlay,
      cinematic: { kind: "warp" as const },
      toast: logros.length ? "Logro desbloqueado" : beat ? "Lectura anomala" : null,
    };
    persist(next);
    set(next);
  },

  travel: (id) => {
    const s = get();
    if (s.cinematic) return;
    const sistemas = s.sistemas.map((sys) => (sys.id === s.sistema.id ? s.sistema : sys));
    const dest = sistemas.find((sys) => sys.id === id);
    if (!dest) return;
    const free = s.jugador.techs.includes("propulsion");
    if (!free && s.jugador.acciones < 1) {
      set(toastFor(s, "Sin acciones este turno"));
      return;
    }
    const jugador = clone(s.jugador);
    if (!free) jugador.acciones -= 1;
    sensorSweep(jugador, dest);
    const next = {
      ...s,
      jugador,
      sistemas,
      sistema: dest,
      selectedIndex: -1,
      overlay: null as Overlay,
      cinematic: { kind: "warp" as const },
      toast: null,
    };
    persist(next);
    set(next);
  },

  selectPlanet: (index) => {
    const p = get().sistema.planetas[index];
    if (!p) return;
    set({ selectedIndex: index, overlay: "planet" });
  },

  openOverlay: (o) => set(o === "fleet" ? { overlay: o, fleetHallTab: "flota" } : { overlay: o }),

  closeOverlay: () => {
    const s = get();
    if (s.overlay === "turn" && s.jugador.pendingEvent) {
      set({ overlay: "event", selectedIndex: -1 });
      return;
    }
    if (s.overlay === "turn" && s.jugador.discovery) {
      set({ overlay: "discovery", selectedIndex: -1 });
      return;
    }
    if (s.overlay === "event" && s.jugador.pendingEvent) {
      return;
    }
    if (s.overlay === "result" && s.jugador.discovery) {
      set({ overlay: "discovery", selectedIndex: -1 });
      return;
    }
    set({ overlay: null, selectedIndex: -1 });
  },

  doAction: (accion) => {
    const s = get();
    const planeta = s.sistema.planetas[s.selectedIndex];
    if (!planeta) return;
    if (s.jugador.pendingEvent) {
      set({ overlay: "event", toast: "Hay una decision pendiente" });
      return;
    }
    if (s.jugador.acciones < 1) {
      set(toastFor(s, "Sin acciones este turno"));
      return;
    }
    const jugador = clone(s.jugador);
    const sistema = clone(s.sistema);
    const p = sistema.planetas[s.selectedIndex]!;
    const result = calcular(accion, p, jugador);
    jugador.acciones -= 1;
    applyActionYields(jugador, result);
    if (accion === "liberar" && result.exito) {
      stripOwnership(jugador, p);
      p.estado = "";
      p.lealtad = 55;
      p.unrest = "";
    } else if (result.estadoNuevo) {
      grantEstado(jugador, p, result.estadoNuevo);
      p.lealtad = lealtadInicial(result.estadoNuevo);
      const used = usedSet(s.sistemas);
      if (result.estadoNuevo === "civilizado" && !p.civ) {
        p.civ = loyalCiv(mulberry32(mix(jugador.seed, jugador.turno * 1337 + s.selectedIndex)), used, false);
        p.vida = true;
      }
      if (result.estadoNuevo === "aliado" && !p.civ) {
        p.civ = loyalCiv(mulberry32(mix(jugador.seed, jugador.turno * 1337 + s.selectedIndex + 9)), used, true);
        p.vida = true;
      }
    }
    const sistemas = s.sistemas.map((sys) => (sys.id === sistema.id ? sistema : sys));
    applyActionConsequences(jugador, sistemas, p, accion, result);
    let beat: DiscoveryBeat | null = jugador.discovery;
    if (accion === "estudiar" && result.exito) {
      if (p.superTipo && p.conocimiento !== "detectado") {
        beat = {
          kind: p.superTipo === "antiguo" || p.superTipo === "tumba" ? "antigua" : "super",
          titulo: p.superTipo === "antiguo" ? "Una era anterior" : "Mundo especial",
          cuerpo: `${p.nombre} no es un mundo mas. Las reglas locales son otras.`,
          planetId: p.id,
          systemId: sistema.id,
        };
      } else if (p.recursos.oculto?.revelado) {
        beat = {
          kind: "recurso",
          titulo: "Hallazgo bajo la corteza",
          cuerpo: `${p.nombre} escondia ${p.recursos.oculto.id}. El inventario imperial cambia.`,
          planetId: p.id,
          systemId: sistema.id,
        };
      }
    }
    if (beat) jugador.discovery = beat;
    const logros = checkLogros(jugador, sistemas);
    if (logros.length) {
      const names = LOGROS.filter((l) => logros.includes(l.id)).map((l) => l.nombre);
      jugador.logEventos = [`Logro: ${names.join(", ")}`, ...jugador.logEventos].slice(0, 40);
    }
    const win = checkVictoria(jugador, sistemas);
    if (win && !jugador.victoriasVistas.includes(win)) {
      jugador.victoria = true;
      jugador.victoriaTipo = win;
    }
    const cinematic: Cinematic =
      accion === "destruir" && result.exito
        ? { kind: "destroy", planetId: p.id }
        : accion === "invadir"
          ? { kind: "combat", planetId: p.id, fuerzaRatio: result.fuerzaRatio ?? 1 }
          : null;
    const next = {
      ...s,
      jugador,
      sistema,
      sistemas,
      lastResult: result,
      // A cinematic takes the whole screen — leaving overlay as "planet" here used to let
      // PlanetPanel keep rendering underneath it (fighting it for stacking/clicks) until
      // finishCinematic() below hands off to "result". Clear it instead so the cinematic
      // owns the screen alone, same as it visually should.
      overlay: cinematic ? null : ("result" as Overlay),
      cinematic,
      toast: logros.length ? "Logro desbloqueado" : s.toast,
    };
    persist(next);
    set(next);
  },

  finishCinematic: () => {
    const s = get();
    if (s.cinematic?.kind === "warp") {
      if (s.jugador.discovery) set({ cinematic: null, overlay: "discovery" });
      else set({ cinematic: null });
      return;
    }
    if (s.jugador.victoria && s.overlay !== "victory") {
      set({ cinematic: null, overlay: "victory" });
      return;
    }
    if (s.lastResult) set({ cinematic: null, overlay: "result" });
    else set({ cinematic: null });
  },

  buyShips: (n, cost) => {
    const s = get();
    if (s.jugador.rec < cost) return false;
    const jugador = { ...s.jugador, rec: s.jugador.rec - cost, flota: s.jugador.flota + n };
    persist({ ...s, jugador });
    set({ jugador });
    return true;
  },

  buySoldiers: (n, cost) => {
    const s = get();
    if (s.jugador.rec < cost) return false;
    const jugador = { ...s.jugador, rec: s.jugador.rec - cost, sold: s.jugador.sold + n };
    persist({ ...s, jugador });
    set({ jugador });
    return true;
  },

  research: (id) => {
    const s = get();
    if (s.jugador.techs.includes(id)) return false;
    const def = TECHS.find((t) => t.id === id);
    if (!def) return false;
    const costo = techCost(s.jugador, def.costo, s.sistemas);
    if (s.jugador.rec < costo) return false;
    const jugador = clone(s.jugador);
    jugador.rec -= costo;
    jugador.techs = [...jugador.techs, id];
    checkLogros(jugador, s.sistemas);
    const win = checkVictoria(jugador, s.sistemas);
    const newWin = win && !jugador.victoriasVistas.includes(win) ? win : null;
    if (newWin) {
      jugador.victoria = true;
      jugador.victoriaTipo = newWin;
    }
    persist({ ...s, jugador });
    set({ jugador, overlay: newWin ? "victory" : s.overlay, toast: "Tecnologia investigada" });
    return true;
  },

  enactEdict: (id) => {
    const s = get();
    if (!canEnactEdict(s.jugador, id).ok) return false;
    const jugador = clone(s.jugador);
    applyEdictCost(jugador, !jugador.edicto);
    jugador.edicto = id;
    jugador.edictoTurno = jugador.turno;
    persist({ ...s, jugador });
    set({ jugador, toast: "Doctrina promulgada" });
    return true;
  },

  build: (id) => {
    const s = get();
    const p = s.sistema.planetas[s.selectedIndex];
    if (!p || !planetOwned(p.estado)) return false;
    const def = BUILDINGS.find((b) => b.id === id);
    if (!def) return false;
    if (s.jugador.rec < def.costo) return false;
    const current = buildingsOf(s.jugador, p);
    if (current.length >= buildingSlots(p.radio)) return false;
    if (!canBuild(current, id)) return false;
    const jugador = clone(s.jugador);
    const sistema = clone(s.sistema);
    const planet = sistema.planetas[s.selectedIndex]!;
    jugador.rec -= def.costo;
    const list = [...current, id];
    jugador.edificios[p.id] = list;
    planet.edificios = list;
    const sistemas = s.sistemas.map((sys) => (sys.id === sistema.id ? sistema : sys));
    checkLogros(jugador, sistemas);
    persist({ ...s, jugador, sistema, sistemas });
    set({ jugador, sistema, sistemas, toast: `${def.nombre} construida` });
    return true;
  },

  nextTurn: () => {
    const s = get();
    if (s.jugador.pendingEvent) {
      set({ overlay: "event", toast: "Resuelve el suceso antes de avanzar el ciclo" });
      return;
    }
    const jugador = clone(s.jugador);
    const sistemas = s.sistemas.map((sys) => (sys.id === s.sistema.id ? clone(s.sistema) : clone(sys)));
    jugador.turno += 1;
    jugador.acciones = jugador.accionesMax;
    const rng = turnRng(jugador);
    const { ingresos, notas } = collectTribute(jugador, sistemas, rng);
    const loyaltyNotes = tickLoyalty(jugador, sistemas);
    const { pending, signal, dayana, crisis } = tickTurnEvents(jugador, sistemas, rng);
    const nomad = tickNomadReturn(jugador, sistemas);
    const ia = [...tickRebellion(jugador, sistemas, rng), ...tickIa(jugador, sistemas, rng), ...tickSiege(jugador, sistemas, rng)];
    if (nomad) ia.push(nomad);
    if (crisis) ia.push(crisis);
    jugador.notificaciones = ia;
    if (signal) {
      jugador.logEventos = [signal.mensaje, ...jugador.logEventos].slice(0, 40);
      jugador.discovery = {
        kind: "anomalia",
        titulo: "La senal del Velo",
        cuerpo: signal.mensaje,
        systemId: sistemas.find((sys) => sys.nombre === "Borde del Velo")?.id,
      };
    } else if (dayana) {
      jugador.logEventos = [dayana.mensaje, ...jugador.logEventos].slice(0, 40);
      jugador.discovery = {
        kind: "super",
        titulo: "El jardin imposible",
        cuerpo: dayana.mensaje,
        systemId: sistemas.find((sys) => sys.nombre === "Jardin de Dayana")?.id,
      };
    }
    if (pending) jugador.logEventos = [`Suceso: ${pending.titulo}`, ...jugador.logEventos].slice(0, 40);
    for (const ntc of ia) jugador.logEventos = [ntc.mensaje, ...jugador.logEventos].slice(0, 40);
    const logros = checkLogros(jugador, sistemas);
    const win = checkVictoria(jugador, sistemas);
    if (win && !jugador.victoriasVistas.includes(win)) {
      jugador.victoria = true;
      jugador.victoriaTipo = win;
    }
    if (!jugador.derrota && jugador.turno >= 12 && totalPlanetas(jugador) === 0) {
      jugador.derrota = true;
    }
    const sistema = sistemas.find((sys) => sys.id === s.sistema.id) ?? s.sistema;
    const report: TurnReport = {
      turno: jugador.turno,
      ingresos,
      edificios: notas.slice(0, 8),
      evento: signal
        ? { color: signal.color, mensaje: signal.mensaje }
        : dayana
          ? { color: dayana.color, mensaje: dayana.mensaje }
          : pending
            ? { color: "gold", mensaje: pending.titulo }
            : null,
      ia,
      logros,
      lealtad: [
        ...loyaltyNotes,
        ...sistemas
          .flatMap((sys) => sys.planetas)
          .filter((p) => planetOwned(p.estado) && !p.esCapital && p.lealtad < 25)
          .map((p) => `${p.nombre} lealtad ${Math.round(p.lealtad)}%`),
      ],
    };
    const overlay: Overlay = nextOverlayAfterTurn(jugador);
    const next = {
      ...s,
      jugador,
      sistemas,
      sistema,
      turnReport: report,
      overlay,
      selectedIndex: -1,
    };
    persist(next);
    set(next);
  },

  resolveEvent: (optionId) => {
    const s = get();
    const ev = s.jugador.pendingEvent;
    if (!ev) {
      set({ overlay: null });
      return;
    }
    const jugador = clone(s.jugador);
    const sistemas = s.sistemas.map((sys) => (sys.id === s.sistema.id ? clone(s.sistema) : clone(sys)));
    const rng = turnRng(jugador);
    const res = resolveEvent(rng, ev, optionId, jugador, sistemas);
    jugador.pendingEvent = null;
    jugador.rngSalt += 1;
    jugador.logEventos = [res.log, ...jugador.logEventos].slice(0, 40);
    const logros = checkLogros(jugador, sistemas);
    const win = checkVictoria(jugador, sistemas);
    const newWin = win && !jugador.victoriasVistas.includes(win) ? win : null;
    if (newWin) {
      jugador.victoria = true;
      jugador.victoriaTipo = newWin;
    }
    const sistema = sistemas.find((sys) => sys.id === s.sistema.id) ?? s.sistema;
    const lastResult: CombatResult = {
      exito: true,
      titulo: ev.titulo,
      color: res.color,
      tipo: "diplomacia",
      mensajes: res.mensajes,
      estadoNuevo: "",
      rep: 0,
      rec: 0,
      flota: 0,
      sold: 0,
    };
    const overlay: Overlay = newWin ? "victory" : jugador.derrota ? "defeat" : "result";
    const next = { ...s, jugador, sistemas, sistema, lastResult, overlay, toast: logros.length ? "Logro desbloqueado" : null };
    persist(next);
    set(next);
  },

  dismissDiscovery: () => {
    const s = get();
    const beat = s.jugador.discovery;
    const jugador = { ...s.jugador, discovery: null };
    let selectedIndex = s.selectedIndex;
    let overlay: Overlay = null;
    if (beat?.planetId) {
      const idx = s.sistema.planetas.findIndex((p) => p.id === beat.planetId);
      if (idx >= 0) {
        selectedIndex = idx;
        overlay = "planet";
      }
    }
    persist({ ...s, jugador });
    set({ jugador, overlay, selectedIndex });
  },

  setVolume: (v) => {
    const settings = { ...get().settings, volume: clamp(v, 0, 1) };
    set({ settings });
    persist({ ...get(), settings });
  },
  setMusicVolume: (v) => {
    const settings = { ...get().settings, musicVolume: clamp(v, 0, 1) };
    set({ settings });
    persist({ ...get(), settings });
  },
  setMuted: (v) => {
    const settings = { ...get().settings, muted: v };
    set({ settings });
    persist({ ...get(), settings });
  },
  setReducedFx: (v) => {
    const settings = { ...get().settings, reducedFx: v };
    const jugador = { ...get().jugador, modoRendimiento: v };
    set({ settings, jugador });
    persist({ ...get(), settings, jugador });
  },
  setDisplayMode: (v) => {
    const settings = { ...get().settings, displayMode: v };
    set({ settings });
    persist({ ...get(), settings });
  },
  dismissTutorial: () => {
    const jugador = { ...get().jugador, tutorialDone: true };
    set({ jugador, overlay: null });
    persist({ ...get(), jugador });
  },
  saveNow: () => {
    persist(get());
    set({ toast: "Partida guardada" });
  },
  toastAck: () => set({ toast: null }),
  cheat: (kind) => {
    const jugador = clone(get().jugador);
    if (kind === "rec") jugador.rec += 100000;
    if (kind === "flota") jugador.flota += 100;
    if (kind === "sold") jugador.sold += 1_000_000;
    if (kind === "rep") jugador.rep = 100;
    if (kind === "acciones") jugador.acciones = jugador.accionesMax;
    if (kind === "tech") {
      for (const t of TECHS) if (!jugador.techs.includes(t.id)) jugador.techs.push(t.id);
    }
    persist({ ...get(), jugador });
    set({ jugador });
  },
}));

if (typeof window !== "undefined") {
  window.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      const s = useGame.getState();
      if (s.screen === "game") persist(s);
    }
  });
}
