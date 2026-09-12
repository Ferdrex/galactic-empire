/**
 * Headless balance simulator.
 *
 * Plays full games end-to-end using the exact same pure game-logic functions the
 * interactive store (store.ts) uses — combat.calcular, sim.collectTribute/tickLoyalty/
 * tickRebellion/tickIa/tickSiege, events.resolveEvent, generator.genSistema — but driven
 * by a scripted AI "personality" instead of a human clicking overlays. No React, no
 * zustand, no localStorage.
 *
 * Purpose: answer, with numbers instead of intent, whether "invadir todo" quietly
 * dominates diplomacia/ciencia/economia (prompt section 20). Run directly for a report:
 *
 *   node --experimental-strip-types --import ./scripts/ts-bare-register.mjs src/game/balance-sim.ts
 */
import { accionesDisponibles, calcular, estimarAccion, lealtadInicial } from "./combat";
import { BUILDINGS, DIFICULTAD_META, NAVE_OPTS, SOLD_OPTS, TECHS } from "./content";
import { resolveEvent, scanDiscovery } from "./events";
import { applyKnowledge, collectUsedNames, genHomeSystem, genSistema, loyalCiv } from "./generator";
import { canonicalSeed, mix, mulberry32 } from "./rng";
import { blankJugadorFields } from "./save";
import {
  applyActionConsequences,
  applyActionYields,
  buildingSlots,
  canBuild,
  checkLogros,
  checkVictoria,
  collectTribute,
  exploreCost,
  poderImperial,
  techCost,
  tickIa,
  tickLoyalty,
  tickNomadReturn,
  tickRebellion,
  tickSiege,
  tickTurnEvents,
  totalPlanetas,
  turnRng,
} from "./sim";
import { buildingsOf, grantEstado, planetOwned, stripOwnership } from "./sim-core";
import type {
  Accion,
  BuildingId,
  Dificultad,
  Jugador,
  Planeta,
  PendingEvent,
  Sistema,
  TechId,
  VictoriaTipo,
} from "./types";

export type Personality = "agresiva" | "diplomatica" | "cientifica" | "economica" | "mixta";

export const PERSONALITIES: Personality[] = ["agresiva", "diplomatica", "cientifica", "economica", "mixta"];

interface SimState {
  jugador: Jugador;
  sistema: Sistema;
  sistemas: Sistema[];
  /** `${planetId}:${accion}` -> turn last used. Repeatable actions (comerciar, congeniar
   * on primitives) would otherwise trap the greedy AI in a loop of re-picking the single
   * best-scoring pair forever instead of diversifying, which a rational player would not
   * do once the marginal value of "more of the same" drops. */
  recentActions: Map<string, number>;
}

export interface GameOutcome {
  personality: Personality;
  seedLabel: string;
  turns: number;
  outcome: "victoria" | "derrota" | "timeout";
  victoriaTipo: VictoriaTipo;
  poder: number;
  mundos: number;
}

// --- Personality affinities ---------------------------------------------------------

const AFFINITY: Record<Personality, Partial<Record<Accion, number>>> = {
  agresiva: { invadir: 3, controlar: 1.6, anexar: 1.2, colonizar: 1, civilizar: 0.8, estudiar: 1, destruir: 0.4, congeniar: 0.2, comerciar: 0.2, liberar: 0.1 },
  diplomatica: { congeniar: 3, comerciar: 2.4, anexar: 2, liberar: 1.4, civilizar: 1.2, colonizar: 1, estudiar: 1, invadir: 0, destruir: 0, controlar: 0.2 },
  cientifica: { estudiar: 3, civilizar: 1.3, colonizar: 1.3, congeniar: 1.4, comerciar: 1, anexar: 1, invadir: 0.1, destruir: 0, controlar: 0.3, liberar: 0.5 },
  economica: { colonizar: 2.6, civilizar: 2.2, comerciar: 2.4, anexar: 1.4, congeniar: 1.2, estudiar: 1, invadir: 0.1, destruir: 0, controlar: 0.3, liberar: 0.4 },
  mixta: { invadir: 1, controlar: 1, anexar: 1, colonizar: 1, civilizar: 1, estudiar: 1, congeniar: 1, comerciar: 1, liberar: 1, destruir: 0.3 },
};

const EXPLORE_WEIGHT: Record<Personality, number> = {
  agresiva: 1.6,
  diplomatica: 1.0,
  cientifica: 1.3,
  economica: 1.1,
  mixta: 1.3,
};

const BUILD_PRIORITY: Record<Personality, BuildingId[]> = {
  agresiva: ["cuartel", "astillero", "muralla", "centro_control", "mina"],
  diplomatica: ["templo", "mercado", "centro_control", "academia", "baliza"],
  cientifica: ["academia", "laboratorio", "baliza", "centro_control", "mercado"],
  economica: ["mercado", "mina", "centro_control", "astillero", "templo"],
  mixta: ["mina", "mercado", "academia", "centro_control", "cuartel"],
};

const TECH_PRIORITY: Record<Personality, TechId[]> = {
  agresiva: ["propulsion", "ia_tactica", "escudos", "nanobots", "economia", "sensores", "xenolinguistica"],
  diplomatica: ["xenolinguistica", "economia", "sensores", "escudos", "nanobots", "propulsion", "ia_tactica"],
  cientifica: ["sensores", "economia", "xenolinguistica", "escudos", "nanobots", "propulsion", "ia_tactica"],
  economica: ["economia", "sensores", "xenolinguistica", "escudos", "nanobots", "propulsion", "ia_tactica"],
  mixta: ["sensores", "propulsion", "economia", "escudos", "nanobots", "xenolinguistica", "ia_tactica"],
};

function toneScore(tone: string): number {
  switch (tone) {
    case "green": return 3;
    case "gold": return 2.4;
    case "cyan": return 2.2;
    case "blue": return 2;
    case "purple": return 1.6;
    case "orange": return 1.2;
    case "red": return 0.4;
    case "grey": return 0;
    default: return 1;
  }
}

// --- Event-option picking ------------------------------------------------------------

function pickEventOption(personality: Personality, ev: PendingEvent, rng: () => number): string {
  const coopIds = /aceptar|autonomia|mediar|permitir|salvoconducto|publicar|ciencia|escuchar|reparar|abrir|cazar|escaño|escolta/i;
  const aggroIds = /reprimir|entregar|retener|explotar|nacionalizar|armas|jaula|prohibir/i;
  const econIds = /vender|monopolio|tasar|aprovechar|secretar|aduana/i;
  const sciIds = /ciencia|publicar|estudiar|escuchar|excavar/i;

  let best = ev.opciones[0]!;
  let bestScore = -Infinity;
  for (const o of ev.opciones) {
    let s = 1;
    if (personality === "diplomatica") s += coopIds.test(o.id) ? 2.4 : aggroIds.test(o.id) ? -2 : 0.6;
    else if (personality === "agresiva") s += aggroIds.test(o.id) ? 2.2 : coopIds.test(o.id) ? 0.2 : 0.9;
    else if (personality === "cientifica") s += sciIds.test(o.id) ? 2.4 : coopIds.test(o.id) ? 1 : 0.6;
    else if (personality === "economica") s += econIds.test(o.id) ? 2.2 : coopIds.test(o.id) ? 1 : 0.8;
    s += rng() * 0.3;
    if (s > bestScore) {
      bestScore = s;
      best = o;
    }
  }
  return best.id;
}

// --- Planet / explore / travel candidate scoring --------------------------------------

/** Discount for an action just repeated on the same planet — otherwise a repeatable
 * action like "comerciar" out-scores growth forever once it's the single best option. */
function recencyMultiplier(state: SimState, planetId: string, accion: Accion): number {
  const key = `${planetId}:${accion}`;
  const lastTurn = state.recentActions.get(key);
  if (lastTurn === undefined) return 1;
  const gap = state.jugador.turno - lastTurn;
  if (gap >= 4) return 1;
  return 0.12 + gap * 0.18;
}

function bestPlanetAction(personality: Personality, state: SimState): { p: Planeta; accion: Accion; score: number } | null {
  const { sistema, jugador } = state;
  let best: { p: Planeta; accion: Accion; score: number } | null = null;
  for (const p of sistema.planetas) {
    if (p.estado === "destruido") continue;
    for (const c of accionesDisponibles(p)) {
      const affinity = AFFINITY[personality][c.id] ?? 0.5;
      if (affinity <= 0) continue;
      const est = estimarAccion(c.id, p, jugador);
      if (est.disabled) continue;
      const score = affinity * toneScore(est.tone) * recencyMultiplier(state, p.id, c.id);
      if (!best || score > best.score) best = { p, accion: c.id, score };
    }
  }
  return best;
}

function computeExploreScore(personality: Personality, state: SimState, localBestScore: number): number {
  const { jugador, sistemas } = state;
  const cost = exploreCost(jugador, sistemas.length, sistemas);
  if (jugador.rec < cost) return 0;
  const base = EXPLORE_WEIGHT[personality] * 2.0;
  return Math.max(0.3, base - localBestScore * 0.5);
}

function computeBestTravelTarget(personality: Personality, state: SimState): { sistema: Sistema; score: number } | null {
  const { sistemas, sistema, jugador } = state;
  let best: { sistema: Sistema; score: number } | null = null;
  for (const s of sistemas) {
    if (s.id === sistema.id) continue;
    let score = 0;
    for (const p of s.planetas) {
      if (p.estado === "destruido") continue;
      if (!p.estado && p.civ) score += AFFINITY[personality].congeniar ?? 0.5;
      if (!p.estado && !p.civ && !p.vida) score += (AFFINITY[personality].colonizar ?? 0.5) * 0.6;
      if (planetOwned(p.estado)) {
        const eds = buildingsOf(jugador, p);
        if (eds.length < buildingSlots(p.radio)) score += 0.3;
      }
    }
    score *= 0.35;
    if (!best || score > best.score) best = { sistema: s, score };
  }
  return best;
}

// --- Free (non-action-cost) upkeep: build / research / purchase ----------------------

// Building and research cost no action points in the real game (see TUTORIAL_STEPS in
// content.ts: "Construir, investigar y reclutar no gastan acciones, solo recursos") — a
// diligent human player builds/researches everything they can afford every turn, not one
// item total. The AI must do the same or it misrepresents personalities whose whole
// identity is infrastructure (economica) rather than action-point spenders (agresiva).
function maybeBuild(personality: Personality, state: SimState) {
  const { jugador, sistema } = state;
  for (const p of sistema.planetas) {
    if (!planetOwned(p.estado)) continue;
    let current = buildingsOf(jugador, p);
    for (const bId of BUILD_PRIORITY[personality]) {
      if (current.length >= buildingSlots(p.radio)) break;
      const def = BUILDINGS.find((b) => b.id === bId)!;
      if (jugador.rec < def.costo) continue;
      if (!canBuild(current, bId)) continue;
      jugador.rec -= def.costo;
      current = [...current, bId];
      jugador.edificios[p.id] = current;
      p.edificios = current;
    }
  }
}

function maybeResearch(personality: Personality, state: SimState) {
  const { jugador, sistemas } = state;
  for (const id of TECH_PRIORITY[personality]) {
    if (jugador.techs.includes(id)) continue;
    const def = TECHS.find((t) => t.id === id)!;
    const cost = techCost(jugador, def.costo, sistemas);
    if (jugador.rec < cost) continue;
    jugador.rec -= cost;
    jugador.techs = [...jugador.techs, id];
  }
}

function maybePurchase(personality: Personality, state: SimState) {
  const { jugador } = state;
  if (personality === "agresiva") {
    for (const [n, c] of [...NAVE_OPTS].reverse()) {
      if (jugador.rec >= c * 1.2) {
        jugador.rec -= c;
        jugador.flota += n;
        return;
      }
    }
  }
  if (jugador.sold < 6000 && jugador.rec >= 600) {
    const [n, c] = SOLD_OPTS[0]!;
    jugador.rec -= c;
    jugador.sold += n;
  }
}

// --- Action execution (mirrors store.ts's doAction/explore/travel, headless) ----------

function executeAction(state: SimState, p: Planeta, accion: Accion) {
  const { jugador, sistema, sistemas } = state;
  state.recentActions.set(`${p.id}:${accion}`, jugador.turno);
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
    const used = collectUsedNames(sistemas);
    const idx = sistema.planetas.indexOf(p);
    if (result.estadoNuevo === "civilizado" && !p.civ) {
      p.civ = loyalCiv(mulberry32(mix(jugador.seed, jugador.turno * 1337 + idx)), used, false);
      p.vida = true;
    }
    if (result.estadoNuevo === "aliado" && !p.civ) {
      p.civ = loyalCiv(mulberry32(mix(jugador.seed, jugador.turno * 1337 + idx + 9)), used, true);
      p.vida = true;
    }
  }
  applyActionConsequences(jugador, sistemas, p, accion, result);
  checkLogros(jugador, sistemas);
  const win = checkVictoria(jugador, sistemas);
  if (win) {
    jugador.victoria = true;
    jugador.victoriaTipo = win;
  }
}

function executeExplore(state: SimState) {
  const { jugador, sistemas } = state;
  const cost = exploreCost(jugador, sistemas.length, sistemas);
  if (jugador.acciones < 1 || jugador.rec < cost) return;
  const rng = mulberry32(mix(jugador.seed, Math.imul(jugador.turno + 3, 7919) ^ Math.imul(sistemas.length + 1, 1301) ^ jugador.rngSalt));
  const nuevo = genSistema(rng, jugador.turno, jugador.dificultad, jugador.seed, collectUsedNames(sistemas));
  if (jugador.techs.includes("sensores")) {
    nuevo.conocimiento = "explorado";
    for (const p of nuevo.planetas) {
      if (p.conocimiento === "detectado") applyKnowledge(p, "explorado", jugador.techs.includes("xenolinguistica"));
    }
  }
  sistemas.push(nuevo);
  jugador.rec -= cost;
  jugador.acciones -= 1;
  jugador.rngSalt += 1;
  jugador.discovery = scanDiscovery(nuevo);
  state.sistema = nuevo;
  checkLogros(jugador, sistemas);
}

function sensorSweepHeadless(j: Jugador, dest: Sistema) {
  if (!j.techs.includes("sensores")) return;
  const target = dest.planetas.find((p) => p.conocimiento === "detectado" || p.conocimiento === "explorado" || p.conocimiento === "desconocido");
  if (!target) return;
  applyKnowledge(target, "estudiado", j.techs.includes("xenolinguistica"));
  dest.conocimiento = dest.conocimiento === "detectado" || dest.conocimiento === "desconocido" ? "explorado" : dest.conocimiento;
}

function executeTravel(state: SimState, targetId: string) {
  const { jugador, sistemas } = state;
  const dest = sistemas.find((s) => s.id === targetId);
  if (!dest) return;
  const free = jugador.techs.includes("propulsion");
  if (!free && jugador.acciones < 1) return;
  if (!free) jugador.acciones -= 1;
  sensorSweepHeadless(jugador, dest);
  state.sistema = dest;
}

function resolvePendingEventHeadless(personality: Personality, state: SimState) {
  const ev = state.jugador.pendingEvent;
  if (!ev) return;
  const rng = turnRng(state.jugador);
  const optionId = pickEventOption(personality, ev, rng);
  resolveEvent(rng, ev, optionId, state.jugador, state.sistemas);
  state.jugador.pendingEvent = null;
  state.jugador.rngSalt += 1;
  checkLogros(state.jugador, state.sistemas);
  const win = checkVictoria(state.jugador, state.sistemas);
  if (win) {
    state.jugador.victoria = true;
    state.jugador.victoriaTipo = win;
  }
}

function advanceTurnHeadless(state: SimState) {
  const { jugador, sistemas } = state;
  jugador.turno += 1;
  jugador.acciones = jugador.accionesMax;
  const rng = turnRng(jugador);
  collectTribute(jugador, sistemas, rng);
  tickLoyalty(jugador, sistemas);
  tickTurnEvents(jugador, sistemas, rng);
  tickNomadReturn(jugador, sistemas);
  tickRebellion(jugador, sistemas, rng);
  tickIa(jugador, sistemas, rng);
  tickSiege(jugador, sistemas, rng);
  checkLogros(jugador, sistemas);
  const win = checkVictoria(jugador, sistemas);
  if (win) {
    jugador.victoria = true;
    jugador.victoriaTipo = win;
  }
  if (!jugador.derrota && jugador.turno >= 12 && totalPlanetas(jugador) === 0) {
    jugador.derrota = true;
  }
}

// --- One action-point worth of decision-making ----------------------------------------

function takeOneActionStep(personality: Personality, state: SimState): boolean {
  const local = bestPlanetAction(personality, state);
  const localScore = local?.score ?? 0;
  const exploreScore = computeExploreScore(personality, state, localScore);
  const travel = computeBestTravelTarget(personality, state);

  type Option = { kind: "accion" | "explore" | "travel"; score: number };
  const options: Option[] = [];
  if (local) options.push({ kind: "accion", score: local.score });
  options.push({ kind: "explore", score: exploreScore });
  if (travel) options.push({ kind: "travel", score: travel.score });

  options.sort((a, b) => b.score - a.score);
  const top = options[0];
  if (!top || top.score <= 0.05) return false;

  if (top.kind === "accion" && local) executeAction(state, local.p, local.accion);
  else if (top.kind === "explore") executeExplore(state);
  else if (top.kind === "travel" && travel) executeTravel(state, travel.sistema.id);
  else return false;
  return true;
}

function playTurn(personality: Personality, state: SimState) {
  if (state.jugador.pendingEvent) resolvePendingEventHeadless(personality, state);
  // In the real UI, winning mid-turn locks the screen to the victory overlay — nextTurn()
  // can't run again until the player dismisses it. Mirror that here: stop the instant
  // victory/defeat lands instead of grinding through remaining actions plus a full
  // tick cycle (tribute/rebellion/IA), which was silently eroding the world count used
  // to measure "how big was the empire that actually won" (verified: a game reported
  // winning economia — needs >=6 worlds — while holding only 5, because a rebellion in
  // that same turn's post-victory tick knocked one loose after the win was already true).
  if (state.jugador.victoria || state.jugador.derrota) return;
  maybeBuild(personality, state);
  maybeResearch(personality, state);
  maybePurchase(personality, state);

  let guard = 0;
  while (state.jugador.acciones > 0 && guard < 10) {
    guard += 1;
    if (!takeOneActionStep(personality, state)) break;
    if (state.jugador.victoria || state.jugador.derrota) return;
  }
  advanceTurnHeadless(state);
}

function makeJugador(dificultad: Dificultad, seed: number, seedLabel: string): Jugador {
  const meta = DIFICULTAD_META[dificultad];
  const j = blankJugadorFields(dificultad);
  j.rec = meta.rec;
  j.flota = meta.flota;
  j.sold = meta.sold;
  j.acciones = meta.acciones;
  j.accionesMax = meta.acciones;
  j.seed = seed;
  j.seedLabel = seedLabel;
  return j;
}

export function playGame(seedLabel: string, personality: Personality, maxTurns: number, dificultad: Dificultad = "equilibrado"): GameOutcome {
  const { seed } = canonicalSeed(seedLabel);
  const home = genHomeSystem(mulberry32(seed), seed);
  const jugador = makeJugador(dificultad, seed, seedLabel);
  const capital = home.planetas.find((p) => p.esCapital) ?? home.planetas[0]!;
  jugador.colonias = [capital.id];
  jugador.edificios = { [capital.id]: [...capital.edificios] };
  const state: SimState = { jugador, sistema: home, sistemas: [home], recentActions: new Map() };

  const trace = typeof process !== "undefined" && process.env.DEBUG_TRACE === "1";
  while (state.jugador.turno < maxTurns && !state.jugador.victoria && !state.jugador.derrota) {
    playTurn(personality, state);
    if (trace) {
      const j = state.jugador;
      const academias = Object.values(j.edificios).some((l) => l.includes("academia"));
      console.log(
        `t${j.turno} rec=${Math.round(j.rec)} ciencia=${j.ciencia} techs=${j.techs.length}[${j.techs.join(",")}] academia=${academias} planetas=${totalPlanetas(j)} aliados=${j.aliados.length} influencia=${j.influencia} rep=${Math.round(j.rep)} sistemas=${state.sistemas.length} artefactos=${j.artefactos} senal=${j.senalDescubierta} umbral=${j.umbralEstudiado} victoria=${j.victoria}(${j.victoriaTipo}) derrota=${j.derrota}`,
      );
    }
  }

  return {
    personality,
    seedLabel,
    turns: state.jugador.turno,
    outcome: state.jugador.victoria ? "victoria" : state.jugador.derrota ? "derrota" : "timeout",
    victoriaTipo: state.jugador.victoriaTipo,
    poder: poderImperial(state.jugador),
    mundos: totalPlanetas(state.jugador),
  };
}

export interface PersonalityStats {
  personality: Personality;
  games: number;
  wins: number;
  winRate: number;
  avgTurnsToWin: number;
  defeats: number;
  defeatRate: number;
  timeouts: number;
  avgPoder: number;
  victoryTypeCounts: Partial<Record<VictoriaTipo, number>>;
}

export function runBalanceMatrix(seedLabels: string[], personalities: Personality[], maxTurns: number, dificultad: Dificultad = "equilibrado"): { outcomes: GameOutcome[]; stats: PersonalityStats[] } {
  const outcomes: GameOutcome[] = [];
  for (const personality of personalities) {
    for (const seedLabel of seedLabels) {
      outcomes.push(playGame(seedLabel, personality, maxTurns, dificultad));
    }
  }
  const stats: PersonalityStats[] = personalities.map((personality) => {
    const rows = outcomes.filter((o) => o.personality === personality);
    const wins = rows.filter((o) => o.outcome === "victoria");
    const defeats = rows.filter((o) => o.outcome === "derrota");
    const timeouts = rows.filter((o) => o.outcome === "timeout");
    const victoryTypeCounts: Partial<Record<VictoriaTipo, number>> = {};
    for (const w of wins) {
      if (!w.victoriaTipo) continue;
      victoryTypeCounts[w.victoriaTipo] = (victoryTypeCounts[w.victoriaTipo] ?? 0) + 1;
    }
    return {
      personality,
      games: rows.length,
      wins: wins.length,
      winRate: rows.length ? wins.length / rows.length : 0,
      avgTurnsToWin: wins.length ? wins.reduce((n, o) => n + o.turns, 0) / wins.length : 0,
      defeats: defeats.length,
      defeatRate: rows.length ? defeats.length / rows.length : 0,
      timeouts: timeouts.length,
      avgPoder: rows.length ? rows.reduce((n, o) => n + o.poder, 0) / rows.length : 0,
      victoryTypeCounts,
    };
  });
  return { outcomes, stats };
}

function fmtPct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

function printReport(stats: PersonalityStats[]) {
  console.log("\nBalance report — headless AI personalities\n");
  const header = ["personalidad", "partidas", "victorias", "win%", "turnos~victoria", "derrotas%", "poder~"];
  console.log(header.join("\t"));
  for (const s of stats) {
    console.log(
      [
        s.personality,
        s.games,
        s.wins,
        fmtPct(s.winRate),
        s.avgTurnsToWin ? s.avgTurnsToWin.toFixed(1) : "-",
        fmtPct(s.defeatRate),
        Math.round(s.avgPoder),
      ].join("\t"),
    );
  }
  console.log("\nVictorias por tipo:");
  for (const s of stats) {
    const parts = Object.entries(s.victoryTypeCounts).map(([k, v]) => `${k}:${v}`);
    console.log(`  ${s.personality}: ${parts.join(", ") || "(ninguna)"}`);
  }
}

const isMain = typeof process !== "undefined" && process.argv[1] && process.argv[1].endsWith("balance-sim.ts");
if (isMain) {
  if (process.env.DEBUG_TRACE === "1" && process.env.TRACE_PERSONALITY) {
    const seedLabel = process.env.TRACE_SEED ?? "BAL-0";
    console.log(`--- trace: ${process.env.TRACE_PERSONALITY} / seed ${seedLabel} ---`);
    const out = playGame(seedLabel, process.env.TRACE_PERSONALITY as Personality, 70, "equilibrado");
    console.log(out);
  } else {
    const seeds = Array.from({ length: 16 }, (_, i) => `BAL-${i}`);
    const { stats } = runBalanceMatrix(seeds, PERSONALITIES, 70, "equilibrado");
    printReport(stats);
  }
}
