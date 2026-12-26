import { chance, type Rng } from "./rng";
import { planetOwned } from "./sim-core";
import type { Crisis, EdictId, IaNotice, Jugador, Planeta, Sistema } from "./types";

export const EDICTOS: Record<
  EdictId,
  {
    nombre: string;
    blurb: string;
    efecto: string;
    tribute: number;
    loyalty: number;
    attack: number;
    explore: number;
    tech: number;
    ia: number;
    pirates: number;
  }
> = {
  pax: {
    nombre: "Pax Imperial",
    blurb: "La corona se llama paz. Las calles respiran; el tesoro adelgaza.",
    efecto: "Lealtad +, tributo -, IA menos agresiva, calma crisis.",
    tribute: 0.86,
    loyalty: 1.8,
    attack: 0.92,
    explore: 1,
    tech: 1,
    ia: 0.72,
    pirates: 0.7,
  },
  hierro: {
    nombre: "Tributo de Hierro",
    blurb: "El Imperio cobra. Las naves se llenan. Las paredes recuerdan.",
    efecto: "Tributo +, lealtad -, motines mas rapidos.",
    tribute: 1.28,
    loyalty: -2.2,
    attack: 1,
    explore: 1,
    tech: 1,
    ia: 1.12,
    pirates: 1,
  },
  ciencias: {
    nombre: "Edicto de las Ciencias",
    blurb: "Primero comprender. Las academias mandan; las tropas esperan.",
    efecto: "Tecnologia mas barata, ciencia extra, combate -.",
    tribute: 0.94,
    loyalty: 0.4,
    attack: 0.88,
    explore: 0.92,
    tech: 0.88,
    ia: 0.9,
    pirates: 0.9,
  },
  cruzada: {
    nombre: "Cruzada Estelar",
    blurb: "Toda orbita es un altar. Los misticos no perdonan.",
    efecto: "Invasiones mas fuertes, misticos hostiles, cisma mas probable.",
    tribute: 1.06,
    loyalty: -1.1,
    attack: 1.22,
    explore: 1,
    tech: 1,
    ia: 1.22,
    pirates: 0.85,
  },
  frontera: {
    nombre: "Frontera Abierta",
    blurb: "Mas alla hay mundos. Explorar es barato. Los lobos tambien lo saben.",
    efecto: "Explorar -, colonias rinden mas, piratas y la Armada crecen.",
    tribute: 1.05,
    loyalty: 0.3,
    attack: 1,
    explore: 0.78,
    tech: 1,
    ia: 1.05,
    pirates: 1.7,
  },
};

export const EDICT_IDS = Object.keys(EDICTOS) as EdictId[];
export const EDICT_COOLDOWN = 3;

export function edictOf(j: Jugador) {
  return j.edicto ? EDICTOS[j.edicto] : null;
}

export function edictCooldownLeft(j: Jugador): number {
  if (!j.edicto) return 0;
  return Math.max(0, EDICT_COOLDOWN - (j.turno - j.edictoTurno));
}

export function canEnactEdict(j: Jugador, id: EdictId): { ok: boolean; reason: string; costLabel: string } {
  if (j.edicto === id) return { ok: false, reason: "Ya es la doctrina vigente.", costLabel: "" };
  const cd = edictCooldownLeft(j);
  if (cd > 0) return { ok: false, reason: `La corte necesita ${cd} ciclo${cd === 1 ? "" : "s"} para otra doctrina.`, costLabel: "" };
  if (!j.edicto) return { ok: true, reason: "", costLabel: "Primera doctrina: sin costo" };
  if (j.influencia >= 10) return { ok: true, reason: "", costLabel: "10 influencia" };
  if (j.rec >= 900) return { ok: true, reason: "", costLabel: "900 rec" };
  return { ok: false, reason: "Hace falta 10 influencia o 900 rec para cambiar la doctrina.", costLabel: "10 inf o 900 rec" };
}

export function applyEdictCost(j: Jugador, first: boolean) {
  if (first) return;
  if (j.influencia >= 10) j.influencia -= 10;
  else j.rec = Math.max(0, j.rec - 900);
}

export function crisisLabel(c: Crisis | null): string {
  if (!c) return "";
  return `${c.nombre} - ${Math.round(c.intensidad)}%`;
}

export function composeCourtBriefing(j: Jugador, sistemas: Sistema[], ingresos = 0): string {
  const lines: string[] = [];
  const ed = edictOf(j);
  if (ed) lines.push(`Doctrina ${ed.nombre}. ${ed.blurb}`);
  else lines.push("La corte no ha firmado doctrina. Sin ley, cada mundo improvisa.");

  if (j.crisis) {
    const verb = j.crisis.id === "armada" ? "saquea las rutas" : "parte credos y coronas";
    lines.push(`${j.crisis.nombre} ${verb} (${Math.round(j.crisis.intensidad)}%).`);
  }

  const owned = sistemas.flatMap((s) => s.planetas.filter((p) => planetOwned(p.estado) && !p.esCapital && p.estado !== "destruido"));
  const worst = owned.slice().sort((a, b) => a.lealtad - b.lealtad)[0];
  if (worst && worst.lealtad < 40) {
    lines.push(`${worst.nombre} murmura (${Math.round(worst.lealtad)}% lealtad).`);
  } else if (j.amenazaCapital >= 50) {
    lines.push(`El Trono siente el cerco: amenaza ${Math.round(j.amenazaCapital)}%.`);
  } else if (ingresos > 0) {
    lines.push(`El tributo llega. El ciclo no pide sangre... todavia.`);
  }

  return lines.slice(0, 3).join(" ");
}

export function weakestOwned(sistemas: Sistema[]): Planeta | undefined {
  const owned = sistemas.flatMap((s) => s.planetas.filter((p) => planetOwned(p.estado) && !p.esCapital && p.estado !== "destruido"));
  return owned.sort((a, b) => a.lealtad - b.lealtad)[0];
}

const CRISIS_SPAWN_BASE = 0.05;
const CRISIS_GROWTH_MIN = 8;
const CRISIS_GROWTH_MAX = 16;
const CRISIS_BREAK_AT = 100;

/**
 * Ambient systemic pressure, ticked once per turn alongside the rest of nextTurn.
 * With no active crisis there's a small chance one ignites — which kind, and how
 * likely, is steered by the current edict's own pirates/ia multipliers (Frontera
 * Abierta's pirates:1.7 courts an Armada; Cruzada Estelar's ia:1.22 courts a Cisma) so
 * the doctrine you picked for its OTHER effects also quietly shapes what breaks. Once
 * live it grows every turn and bleeds the empire in character (Armada: treasury via
 * raided routes; Cisma: reputation and the shakiest owned world's loyalty) until it
 * crosses CRISIS_BREAK_AT, at which point it resolves itself with one larger blow.
 */
export function tickCrisis(j: Jugador, sistemas: Sistema[], rng: Rng): IaNotice | null {
  const ed = edictOf(j);
  if (!j.crisis) {
    const armadaChance = CRISIS_SPAWN_BASE * (ed?.pirates ?? 1);
    const cismaChance = CRISIS_SPAWN_BASE * (ed?.ia ?? 1);
    if (chance(rng, armadaChance)) {
      j.crisis = { id: "armada", nombre: "Armada corsaria", intensidad: CRISIS_GROWTH_MIN, turnoInicio: j.turno };
      return { tipo: "crisis", mensaje: "Una armada corsaria se organiza en el borde. Las rutas ya lo sienten.", turno: j.turno };
    }
    if (chance(rng, cismaChance)) {
      j.crisis = { id: "cisma", nombre: "Cisma de fe", intensidad: CRISIS_GROWTH_MIN, turnoInicio: j.turno };
      return { tipo: "crisis", mensaje: "Predicadores discuten la legitimidad del Trono. Un cisma se abre.", turno: j.turno };
    }
    return null;
  }

  const crisis = j.crisis;
  crisis.intensidad = Math.min(CRISIS_BREAK_AT, crisis.intensidad + CRISIS_GROWTH_MIN + rng() * (CRISIS_GROWTH_MAX - CRISIS_GROWTH_MIN));
  const scale = crisis.intensidad / 100;

  if (crisis.id === "armada") {
    const loss = Math.floor(200 + scale * 900);
    j.rec = Math.max(0, j.rec - loss);
  } else {
    j.rep = Math.max(0, j.rep - Math.floor(1 + scale * 5));
    const target = weakestOwned(sistemas);
    if (target) target.lealtad = Math.max(0, target.lealtad - Math.floor(1 + scale * 4));
  }

  if (crisis.intensidad >= CRISIS_BREAK_AT) {
    j.crisis = null;
    if (crisis.id === "armada") {
      const shipLoss = Math.max(1, Math.floor(j.flota * 0.08));
      j.flota = Math.max(1, j.flota - shipLoss);
      return {
        tipo: "crisis",
        mensaje: `La Armada corsaria golpea a fondo antes de dispersarse: pierdes ${shipLoss} naves.`,
        turno: j.turno,
      };
    }
    j.rep = Math.max(0, j.rep - 6);
    return { tipo: "crisis", mensaje: "El Cisma se resuelve. La corte queda marcada, pero entera.", turno: j.turno };
  }

  return null;
}
