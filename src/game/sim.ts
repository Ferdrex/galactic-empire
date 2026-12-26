import { remember, rippleMemory } from "./civ";
import { BUILDINGS, LOGROS, RESOURCE_META, TRIBUTO } from "./content";
import { edictOf, tickCrisis } from "./edicts";
import { pickEvent } from "./events";
import { clamp } from "./format";
import { genDayanaSystem, genSignalSystem } from "./generator";
import { mulberry32, chance, pick } from "./rng";
import {
  OWNED_KEYS,
  buildingsOf,
  grantEstado,
  planetOwned,
  stripOwnership,
  uniqueOwned,
} from "./sim-core";
import type {
  Accion,
  BuildingId,
  CombatResult,
  Dificultad,
  IaNotice,
  Jugador,
  Planeta,
  ResourceId,
  Sistema,
  UnrestStage,
  VictoriaTipo,
} from "./types";

export { OWNED_KEYS, grantEstado, planetOwned, stripOwnership, buildingsOf };

export function totalPlanetas(j: Jugador): number {
  return uniqueOwned(j).size;
}

export function poderImperial(j: Jugador): number {
  return j.flota * 100 + Math.floor(j.sold / 100) + totalPlanetas(j) * 2000 + j.techs.length * 800 + j.ciencia * 15 + j.influencia * 20 + j.artefactos * 400;
}

export function buildingSlots(radio: number): number {
  if (radio < 20000) return 3;
  if (radio < 50000) return 5;
  if (radio < 70000) return 7;
  return 10;
}

export function ownedResourceGrade(sistemas: Sistema[], id: ResourceId): number {
  let n = 0;
  for (const sys of sistemas) {
    for (const p of sys.planetas) {
      if (!planetOwned(p.estado) || p.estado === "destruido") continue;
      if (p.recursos?.primario?.id === id) n += p.recursos.primario.riqueza;
      if (p.recursos?.secundario?.id === id) n += p.recursos.secundario.riqueza * 0.5;
      if (p.recursos?.oculto?.revelado && p.recursos.oculto.id === id) n += p.recursos.oculto.riqueza;
    }
  }
  return n;
}

export function techCost(j: Jugador, base: number, sistemas: Sistema[] = []): number {
  const academias = Object.values(j.edificios).reduce(
    (n, list) => n + list.filter((b) => b === "academia").length,
    0,
  );
  const exo = ownedResourceGrade(sistemas, "exoticos");
  const energia = ownedResourceGrade(sistemas, "energia");
  let factor = academias > 0 ? 0.8 : 1;
  if (exo >= 4) factor *= 0.85;
  else if (exo >= 2) factor *= 0.92;
  if (energia >= 5) factor *= 0.95;
  const sci = j.ciencia >= 40 ? 0.9 : 1;
  // Each tech already owned raises the price of the next one — without this, a
  // snowballing treasury can clear all 7 techs in a handful of turns with no real
  // empire behind it (verified with src/game/balance-sim.ts: a "ciencia" rush won in
  // ~5-6 turns holding only 2 planets before this curve existed).
  const escalation = 1 + j.techs.length * 0.4;
  const edict = edictOf(j)?.tech ?? 1;
  return Math.max(200, Math.floor(base * factor * sci * escalation * edict));
}

export function canBuild(current: BuildingId[], id: BuildingId): boolean {
  const def = BUILDINGS.find((b) => b.id === id);
  if (!def) return false;
  if (id === "mina") return current.filter((b) => b === "mina").length < 2;
  if (def.unique) return !current.includes(id);
  return true;
}

export function accionesMaxFor(d: Dificultad): number {
  return d === "tirano" ? 2 : 3;
}

export function exploreCost(j: Jugador, sistemas: number, galaxy: Sistema[] = []): number {
  let cost = 220 * Math.max(1, sistemas);
  if (j.dificultad === "pacifista") cost = Math.floor(cost * 0.8);
  if (j.dificultad === "tirano") cost = Math.floor(cost * 1.15);
  const balizas = Object.values(j.edificios).reduce(
    (n, list) => n + list.filter((b) => b === "baliza" || b === "academia").length,
    0,
  );
  if (balizas > 0) cost = Math.floor(cost * 0.85);
  if (j.techs.includes("propulsion")) cost = Math.floor(cost * 0.85);
  if (j.techs.includes("sensores")) cost = Math.floor(cost * 0.8);
  const fuel = ownedResourceGrade(galaxy, "combustible");
  if (fuel >= 5) cost = Math.floor(cost * 0.75);
  else if (fuel >= 2) cost = Math.floor(cost * 0.88);
  const nexo = galaxy.some((s) => s.planetas.some((pl) => pl.superTipo === "nexo" && planetOwned(pl.estado)));
  if (nexo) cost = Math.floor(cost * 0.9);
  cost = Math.floor(cost * (edictOf(j)?.explore ?? 1));
  return Math.max(120, cost);
}

export function checkLogros(j: Jugador, sistemas: Sistema[]): string[] {
  const unlocked: string[] = [];
  const buildings = Object.values(j.edificios).reduce((n, l) => n + l.length, 0);
  const mercados = Object.values(j.edificios).reduce((n, l) => n + l.filter((b) => b === "mercado").length, 0);
  const studied = sistemas.flatMap((s) => s.planetas).filter((p) => p.conocimiento === "estudiado" || p.conocimiento === "conocido").length;
  const sacredAlly = sistemas.flatMap((s) => s.planetas).some((p) => p.superTipo === "sagrado" && p.estado === "aliado");
  const cond: Record<string, boolean> = {
    primer_contacto: j.aliados.length >= 1,
    destructor: j.destruidos >= 1,
    legion: j.sold >= 100000,
    explorador: sistemas.length >= 3,
    senor: totalPlanetas(j) >= 5,
    conquistador: totalPlanetas(j) >= 10,
    emperador: totalPlanetas(j) >= 15,
    tecnoc: j.techs.length >= 5,
    pacifista: j.aliados.length >= 5 && j.destruidos === 0,
    constructor: buildings >= 8,
    velo: j.senalDescubierta || sistemas.some((s) => s.nombre === "Borde del Velo"),
    colonizador: j.colonias.length >= 3,
    asedio_roto: j.repelioAsedio,
    cartografo: studied >= 8,
    mercader: mercados >= 3,
    custodio: sacredAlly && j.destruidos === 0,
    despertar: j.artefactos >= 3,
  };
  for (const def of LOGROS) {
    if (!j.logros.includes(def.id) && cond[def.id]) {
      j.logros.push(def.id);
      unlocked.push(def.id);
    }
  }
  return unlocked;
}

export function checkVictoria(j: Jugador, sistemas: Sistema[]): VictoriaTipo {
  if (totalPlanetas(j) >= 15) return "conquista";
  const academias = Object.values(j.edificios).some((l) => l.includes("academia"));
  // No "tall, tiny empire" bypass: academia+laboratorio raise the raw ciencia stat on
  // their own, independent of tech cost, so any alternate low-planet threshold just
  // became the new exploit (verified with src/game/balance-sim.ts: a 4-5 planet "science
  // rush" still won in ~7 turns once the previous ciencia>=80/150 escape hatch existed).
  // Ciencia victory now means what it says: a broad empire that is also advanced.
  if (j.techs.length >= 5 && academias && totalPlanetas(j) >= 8) return "ciencia";
  // "anexar" (formalizing an alliance) is itself a diplomatic act, but grantEstado moves
  // the planet out of j.aliados into j.anexados — so a player who consolidates their
  // alliances was being punished for it, never accumulating enough raw j.aliados to win
  // (verified with src/game/balance-sim.ts: aliados oscillated 0-2 for 12 turns straight
  // while influencia passed 300, because every alliance got "upgraded" the next turn).
  // Diplomatic victory counts aliado + anexado: both require negotiating with an
  // independent civilization you found, not one you seeded yourself. "civilizado" was
  // deliberately left out — founding your own loyal colony (civilizar) is colonization,
  // not diplomacy, and including it let any peaceful builder win "diplomacia" by
  // accident (verified with src/game/balance-sim.ts: economica/cientifica started
  // winning diplomacia every game once civilizados counted, without pursuing it at all).
  // Also now hard-requires zero invasions, matching what the tutorial already promises
  // ("diplomacia: aliados e influencia, sin holocaustos").
  const peacefulPartners = j.aliados.length + j.anexados.length;
  const noHolocaustos = j.destruidos === 0 && j.invasiones.length === 0;
  if (peacefulPartners >= 7 && noHolocaustos && sistemas.length >= 4 && j.influencia >= 25) return "diplomacia";
  if (peacefulPartners >= 5 && noHolocaustos && j.influencia >= 70) return "diplomacia";
  const mercados = Object.values(j.edificios).reduce((n, l) => n + l.filter((b) => b === "mercado").length, 0);
  const buildings = Object.values(j.edificios).reduce((n, l) => n + l.length, 0);
  // Same issue as ciencia above: tribute income snowballs into the tens of thousands
  // within single-digit turns once a couple of buildings are up, so 12000 rec was not a
  // meaningful checkpoint — it was passed before the empire had a real economy.
  if (mercados >= 3 && buildings >= 14 && j.rec >= 45000 && totalPlanetas(j) >= 6) return "economia";
  if (j.senalDescubierta && j.umbralEstudiado && j.artefactos >= 3) return "misterio";
  if (j.artefactos >= 5 && j.ciencia >= 60) return "misterio";
  return "";
}

export function collectTribute(j: Jugador, sistemas: Sistema[], rng: () => number): { ingresos: number; notas: string[] } {
  const notas: string[] = [];
  let ingresos = 0;
  const mult = (j.techs.includes("economia") ? 1.5 : 1) * (edictOf(j)?.tribute ?? 1);
  const bio = ownedResourceGrade(sistemas, "biologicos");
  for (const sys of sistemas) {
    const factoryOwned = sys.planetas.some((p) => p.superTipo === "fabrica" && planetOwned(p.estado));
    const nexoOwned = sys.planetas.some((p) => p.superTipo === "nexo" && planetOwned(p.estado));
    for (const p of sys.planetas) {
      if (!planetOwned(p.estado) || p.estado === "destruido") continue;
      if (p.unrest === "huelgas" || p.unrest === "guerra_civil") {
        notas.push(`${p.nombre}: produccion detenida (${p.unrest})`);
        continue;
      }
      const base = TRIBUTO[p.estado as keyof typeof TRIBUTO] ?? 800;
      let extra = Math.floor((p.dna?.riqueza ?? 40) * 4);
      extra += (p.recursos?.primario?.riqueza ?? 0) * 40;
      extra += (p.recursos?.secundario?.riqueza ?? 0) * 18;
      if (p.recursos?.oculto?.revelado) extra += p.recursos.oculto.riqueza * 50;
      if (p.tipo === "Cristalino") extra += 80;
      if (p.tipo === "Gaseoso") extra += 140;
      if (p.tipo === "Volcanico") extra += 70;
      if (factoryOwned) extra = Math.floor(extra * 1.15);
      if (nexoOwned) extra = Math.floor(extra * 1.12);
      if (p.unrest === "protestas") extra = Math.floor(extra * 0.7);
      if (p.unrest === "sabotaje") extra = Math.floor(extra * 0.55);
      if (p.estado === "aliado" && p.civ?.rasgos.includes("comerciante")) extra += 180;
      if (p.superTipo === "nexo" && planetOwned(p.estado)) extra += 220;
      const tribute = Math.floor((base + extra) * mult);
      ingresos += tribute;
      if (p.recursos?.primario?.id === "conocimiento" && (p.conocimiento === "estudiado" || p.conocimiento === "conocido")) {
        j.ciencia += 1 + (p.superTipo === "antiguo" ? 2 : 0);
      }
    }
  }
  j.rec += ingresos;

  for (const sys of sistemas) {
    for (const p of sys.planetas) {
      if (!planetOwned(p.estado) || p.estado === "destruido") continue;
      const eds = buildingsOf(j, p);
      for (const e of eds) {
        if (e === "mina") {
          const bonus = p.recursos?.primario?.id === "minerales" || p.tipo === "Volcanico" ? 280 : 0;
          const n = 500 + bonus;
          j.rec += n;
          notas.push(`${p.nombre}: mina +${n}`);
        } else if (e === "cuartel") {
          const bonus = p.tipo === "Selvatico" || p.superTipo === "fortaleza" ? 1200 : 0;
          const n = 2000 + bonus;
          j.sold += n;
          notas.push(`${p.nombre}: cuartel +${n / 1000}K soldados`);
        } else if (e === "astillero") {
          const extra = (p.tipo === "Gaseoso" || p.superTipo === "fabrica") && chance(rng, 0.5) ? 1 : 0;
          const naves = 1 + extra + (p.superTipo === "fabrica" ? 1 : 0);
          j.flota += naves;
          notas.push(`${p.nombre}: astillero +${naves} nave${naves > 1 ? "s" : ""}`);
        } else if (e === "academia") {
          const n = 3 + (ownedResourceGrade(sistemas, "energia") >= 4 ? 2 : 0);
          j.ciencia += n;
          notas.push(`${p.nombre}: academia +${n} ciencia`);
        } else if (e === "laboratorio") {
          j.ciencia += 5;
          if (p.recursos?.oculto && !p.recursos.oculto.revelado && chance(rng, 0.28)) {
            p.recursos.oculto.revelado = true;
            notas.push(`${p.nombre}: laboratorio revela ${RESOURCE_META[p.recursos.oculto.id].nombre}`);
            if (p.recursos.oculto.id === "artefactos") j.artefactos += 1;
          }
        } else if (e === "mercado") {
          const n = 350 + (p.superTipo === "nexo" ? 400 : 0) + (j.techs.includes("economia") ? 200 : 0);
          j.rec += n;
          j.influencia += 1;
          notas.push(`${p.nombre}: mercado +${n}`);
        } else if (e === "templo") {
          j.influencia += p.superTipo === "sagrado" ? 3 : 1;
        } else if (e === "baliza") {
          const order: Planeta["conocimiento"][] = ["desconocido", "detectado", "explorado", "estudiado", "conocido"];
          if (order.indexOf(sys.conocimiento) < order.indexOf("explorado")) sys.conocimiento = "explorado";
        }
      }
      if (p.superTipo === "fabrica" && planetOwned(p.estado) && !eds.includes("astillero") && chance(rng, 0.35)) {
        j.flota += 1;
        notas.push(`${p.nombre}: la forja escupe una quilla extra`);
      }
    }
  }
  if (bio >= 4) j.influencia += 1;
  if (j.rutas > 0) {
    const n = j.rutas * (j.techs.includes("economia") ? 260 : 180);
    j.rec += n;
    ingresos += n;
    notas.push(`Rutas abiertas (${j.rutas}): +${n}`);
  }
  return { ingresos, notas };
}

function unrestFromLoyalty(lealtad: number): UnrestStage {
  if (lealtad >= 42) return "";
  if (lealtad >= 30) return "protestas";
  if (lealtad >= 20) return "sabotaje";
  if (lealtad >= 12) return "huelgas";
  if (lealtad >= 7) return "secesion";
  return "guerra_civil";
}

export function tickLoyalty(j: Jugador, sistemas: Sistema[]): string[] {
  const notes: string[] = [];
  const food = ownedResourceGrade(sistemas, "alimentos");
  const edictLoyalty = edictOf(j)?.loyalty ?? 0;
  for (const sys of sistemas) {
    const mente = sys.planetas.find((p) => p.superTipo === "mente" && !planetOwned(p.estado) && p.estado !== "destruido");
    for (const p of sys.planetas) {
      if (!planetOwned(p.estado) || p.esCapital || p.estado === "destruido") continue;
      let d = 0;
      if (p.estado === "invadido") d -= 5 + Math.max(0, (45 - j.rep) / 12);
      else if (p.estado === "controlado") d -= 2;
      else if (p.estado === "aliado") d += (j.rep - 40) / 25 + (p.civ?.memoria ?? 0) / 40;
      else if (p.estado === "anexado") d += 0.6;
      else if (p.estado === "civilizado" || p.estado === "colonia") d += 1.2;
      const eds = buildingsOf(j, p);
      if (eds.includes("centro_control")) d += 3;
      if (eds.includes("muralla")) d += 1.5;
      if (eds.includes("templo")) d += 2.2;
      if (p.civ?.rasgos.includes("individualista") && p.estado === "invadido") d -= 1.5;
      if (p.civ?.rasgos.includes("militarista") && p.estado === "invadido") d -= 2;
      if (p.dna?.calidadVida < 30) d -= 0.8;
      if (p.recursos?.primario?.id === "alimentos") d += 0.6;
      if (food >= 6) d += 0.4;
      if (j.dificultad === "tirano") d -= 1.2;
      if (j.dificultad === "pacifista") d += 0.8;
      if (mente && p.superTipo !== "mente") d -= 1.4;
      if (j.guerraSanta && p.civ?.rasgos.includes("mistica")) d -= 2.5;
      if (p.civ && p.civ.memoria < -30) d -= 1.2;
      d += edictLoyalty;
      p.lealtad = clamp(p.lealtad + d, 0, 100);
      const next = unrestFromLoyalty(p.lealtad);
      if (next !== p.unrest && next) notes.push(`${p.nombre}: ${next}`);
      p.unrest = next;
    }
  }
  return notes;
}

export function tickRebellion(j: Jugador, sistemas: Sistema[], rng: () => number): IaNotice[] {
  const notices: IaNotice[] = [];
  const agg = j.dificultad === "tirano" ? 1.35 : j.dificultad === "pacifista" ? 0.7 : 1;
  for (const sys of sistemas) {
    for (const p of sys.planetas) {
      if (!planetOwned(p.estado) || p.esCapital || p.estado === "destruido") continue;
      const eds = buildingsOf(j, p);
      if (p.unrest === "sabotaje" && chance(rng, 0.35)) {
        if (p.edificios.length) {
          const lost = p.edificios.pop();
          j.edificios[p.id] = p.edificios;
          notices.push({ tipo: "unrest", mensaje: `Sabotaje en ${p.nombre}: se pierde ${lost}.`, turno: j.turno });
        }
      }
      if (p.unrest !== "guerra_civil" && p.unrest !== "secesion" && p.lealtad > 12) continue;
      let rebChance = 0.2 * agg;
      if (p.unrest === "guerra_civil") rebChance = 0.55 * agg;
      if (p.unrest === "secesion") rebChance = 0.32 * agg;
      if (eds.includes("centro_control")) rebChance *= 0.45;
      if (eds.includes("muralla")) rebChance *= 0.7;
      if (eds.includes("templo")) rebChance *= 0.8;
      if (p.estado === "invadido") rebChance += 0.1;
      if (p.civ?.rasgos.includes("militarista")) rebChance += 0.08;
      if (!chance(rng, rebChance)) continue;
      stripOwnership(j, p);
      p.estado = "";
      p.lealtad = 40;
      p.unrest = "independencia";
      j.rep = Math.max(0, j.rep - 6);
      j.rec = Math.max(0, j.rec - 400);
      if (p.civ) remember(p.civ, -8, "liberacion");
      notices.push({
        tipo: "rebelion",
        mensaje: `${p.nombre} se declara independiente. La corona pierde un mundo.`,
        turno: j.turno,
      });
    }
  }
  return notices;
}

function iaAttack(j: Jugador, sistema: Sistema, enemy: Planeta, rng: () => number): IaNotice | null {
  const objetivos = sistema.planetas.filter(
    (p) =>
      !p.esCapital &&
      (p.estado === "controlado" || p.estado === "colonia" || p.estado === "anexado" || p.estado === "invadido"),
  );
  if (!objetivos.length) return null;
  const objetivo = pick(rng, objetivos);
  const tech = enemy.civ?.tech ?? 1;
  const agg = j.dificultad === "tirano" ? 1.35 : j.dificultad === "pacifista" ? 0.75 : 1;
  let poderAtq = tech * (50 + Math.floor(rng() * 101)) * agg;
  if (enemy.superTipo === "fortaleza") poderAtq *= 1.4;
  if (enemy.superTipo === "fabrica") poderAtq *= 1.2;
  if (j.guerraSanta && enemy.civ?.rasgos.includes("mistica")) poderAtq *= 1.35;
  let poderDef = j.flota * 120 + j.sold / 80;
  if (j.techs.includes("escudos")) poderDef *= 1.5;
  const eds = buildingsOf(j, objetivo);
  if (eds.includes("muralla")) poderDef *= 1.4;
  const control = eds.includes("centro_control");
  if (poderAtq > poderDef * 0.7) {
    if (control && chance(rng, 0.55)) {
      j.sold = Math.max(0, j.sold - 1500);
      return {
        tipo: "ataque_repelido",
        mensaje: `${enemy.nombre} asalto ${objetivo.nombre}, pero el Centro de Control sostuvo la linea.`,
        turno: j.turno,
      };
    }
    stripOwnership(j, objetivo);
    objetivo.estado = "";
    objetivo.lealtad = 35;
    j.rep = Math.max(0, j.rep - 5);
    j.rec = Math.max(0, j.rec - 300);
    return {
      tipo: "ataque_exitoso",
      mensaje: `${objetivo.nombre} ha sido reconquistado por ${enemy.nombre}.`,
      turno: j.turno,
    };
  }
  return {
    tipo: "ataque_repelido",
    mensaje: `${enemy.nombre} ataco ${objetivo.nombre} — repelido por tu flota.`,
    turno: j.turno,
  };
}

export function tickIa(j: Jugador, sistemas: Sistema[], rng: () => number): IaNotice[] {
  const notices: IaNotice[] = [];
  const turno = j.turno;
  const milThresh = j.dificultad === "tirano" ? 48 : 58;
  let attackP = j.dificultad === "tirano" ? 0.28 : j.dificultad === "pacifista" ? 0.12 : 0.18;
  if (j.guerraSanta) attackP += 0.12;
  attackP *= edictOf(j)?.ia ?? 1;
  for (const sistema of sistemas) {
    for (const p of sistema.planetas) {
      if (!p.civ || planetOwned(p.estado) || p.estado === "destruido") continue;
      if (turno % 3 === 0) {
        const grow = p.civ.rasgos.includes("cientifica") ? (chance(rng, 0.7) ? 1 : 2) : chance(rng, 0.5) ? 1 : 0;
        p.civ.tech = Math.min(p.civ.tech + grow, p.superTipo === "antiguo" ? 15 : 10);
        const aggressive = p.civ.militarismo > milThresh || (p.civ.actitud === "hostil" && p.civ.rasgos.includes("militarista"));
        if (aggressive && chance(rng, attackP + (p.civ.memoria < -20 ? 0.1 : 0))) {
          const notice = iaAttack(j, sistema, p, rng);
          if (notice) notices.push(notice);
        }
      }
      if (p.civ.rasgos.includes("nomada") && !planetOwned(p.estado) && turno > 4 && chance(rng, 0.06)) {
        p.civ.migrado = true;
        const dest = pick(rng, sistema.planetas.filter((o) => o.id !== p.id && !o.civ && o.estado === ""));
        if (dest) {
          dest.civ = p.civ;
          dest.vida = true;
          dest.senales = true;
          p.civ = null;
          notices.push({
            tipo: "migracion",
            mensaje: `Una nacion nomada abandona ${p.nombre} y aparece en ${dest.nombre}.`,
            turno,
          });
        }
      }
      if (p.superTipo && turno > 8 && turno % 5 === 0 && chance(rng, j.dificultad === "tirano" ? 0.38 : 0.22)) {
        const target = sistema.planetas.find((o) => o.id !== p.id && planetOwned(o.estado) && !o.esCapital);
        if (target) {
          stripOwnership(j, target);
          target.estado = "";
          target.lealtad = 30;
          j.rep = Math.max(0, j.rep - 4);
          notices.push({
            tipo: "expansion_super",
            mensaje: `${p.nombre} expande su influencia y arranca ${target.nombre} de tu corona.`,
            turno,
          });
        }
      }
    }
  }
  return notices;
}

export function tickSiege(j: Jugador, sistemas: Sistema[], rng: () => number): IaNotice[] {
  const home = sistemas.find((s) => s.nombre === "Sistema Imperial");
  const notices: IaNotice[] = [];
  if (!home) return notices;
  const hostiles = home.planetas.filter(
    (p) => p.civ && !planetOwned(p.estado) && p.estado !== "destruido" && (p.civ.militarismo >= 50 || p.civ.actitud === "hostil"),
  );
  if (!hostiles.length) {
    j.amenazaCapital = Math.max(0, j.amenazaCapital - 8);
    return notices;
  }
  const strongest = hostiles.reduce((a, b) => ((a.civ?.tech ?? 0) > (b.civ?.tech ?? 0) ? a : b));
  const tech = strongest.civ?.tech ?? 4;
  let rise = 6 + tech + (j.dificultad === "tirano" ? 4 : 0);
  const capital = home.planetas.find((p) => p.esCapital);
  const eds = capital ? buildingsOf(j, capital) : [];
  if (eds.includes("muralla")) rise -= 4;
  if (j.flota >= 12) rise -= 3;
  if (j.techs.includes("escudos")) rise -= 2;
  j.amenazaCapital = clamp(j.amenazaCapital + rise, 0, 110);

  if (j.amenazaCapital < 100) {
    if (j.amenazaCapital >= 70) {
      notices.push({
        tipo: "asedio",
        mensaje: `${strongest.nombre} concentra flotas cerca del Trono. Amenaza ${Math.round(j.amenazaCapital)}%.`,
        turno: j.turno,
      });
    }
    return notices;
  }

  let poderDef = j.flota * 120 + j.sold / 80;
  if (j.techs.includes("escudos")) poderDef *= 1.5;
  if (eds.includes("muralla")) poderDef *= 1.4;
  const poderAtq = tech * (70 + Math.floor(rng() * 90)) * (j.dificultad === "tirano" ? 1.4 : 1);
  j.amenazaCapital = 55;
  if (poderAtq > poderDef) {
    j.derrota = true;
    notices.push({
      tipo: "asedio",
      mensaje: `${strongest.nombre} rompe el cerco. El Trono de Nebulae cae.`,
      turno: j.turno,
    });
    return notices;
  }
  const nv = Math.max(1, Math.floor(2 + tech / 3));
  const sv = 1500 + tech * 400;
  j.flota = Math.max(1, j.flota - nv);
  j.sold = Math.max(0, j.sold - sv);
  if (!j.logros.includes("asedio_roto")) j.repelioAsedio = true;
  notices.push({
    tipo: "ataque_repelido",
    mensaje: `Asedio al Trono repelido. Pierdes ${nv} naves y tropas, pero la corona permanece.`,
    turno: j.turno,
  });
  return notices;
}

export function maybeSignal(j: Jugador, sistemas: Sistema[], rng: () => number, force = false) {
  if (j.senalDescubierta) return null;
  if (!force && !chance(rng, 0.08 + j.ciencia / 400)) return null;
  j.senalDescubierta = true;
  const signal = genSignalSystem(mulberry32((j.seed ^ (j.turno + 99) * 7919) >>> 0), j.turno);
  sistemas.push(signal);
  return {
    color: "cyan" as CombatResult["color"],
    mensaje: `Una senal extrana llega del borde del universo. El mapa marca un sistema nuevo: ${signal.nombre}.`,
    id: "senal",
  };
}

/** Independent of maybeSignal/Velo on purpose — Dayana isn't part of the misterio victory
 * chain, so it can't shift that path's timing. Chance grows with reputation, not ciencia:
 * a devoted garden world reveals itself to a ruler the galaxy already respects. */
export function maybeDayana(j: Jugador, sistemas: Sistema[], rng: () => number, force = false) {
  if (j.dayanaDescubierta) return null;
  if (!force && !chance(rng, 0.06 + j.rep / 600)) return null;
  j.dayanaDescubierta = true;
  const dayana = genDayanaSystem(mulberry32((j.seed ^ (j.turno + 41) * 104173) >>> 0), j.turno);
  sistemas.push(dayana);
  return {
    color: "cyan" as CombatResult["color"],
    mensaje: `Los astronomos marcan un jardin imposible bajo una estrella moribunda: ${dayana.nombre}.`,
    id: "dayana",
  };
}

export function tickNomadReturn(j: Jugador, sistemas: Sistema[]): IaNotice | null {
  const fav = j.favorNomada;
  if (!fav || j.turno < fav.turno) return null;
  const dests = sistemas.flatMap((s) =>
    s.planetas.filter((p) => !p.civ && p.estado === "" && !p.esCapital && p.tipo !== "Gaseoso"),
  );
  if (!dests.length) return null;
  const dest = dests[Math.abs(j.turno * 17) % dests.length]!;
  const civ = fav.civ;
  civ.migrado = false;
  civ.memoria = Math.min(100, civ.memoria + 18);
  civ.actitud = "amigable";
  dest.civ = civ;
  dest.vida = true;
  dest.senales = true;
  dest.conocimiento = dest.conocimiento === "detectado" ? "explorado" : dest.conocimiento;
  j.favorNomada = null;
  if (j.influencia >= 18) {
    grantEstado(j, dest, "aliado");
    dest.lealtad = 72;
    return {
      tipo: "migracion",
      mensaje: `${civ.nombre} reaparecen en ${dest.nombre} y juran la corona. El salvoconducto se cobra.`,
      turno: j.turno,
    };
  }
  return {
    tipo: "migracion",
    mensaje: `${civ.nombre} reaparecen en ${dest.nombre}. Recuerdan el salvoconducto.`,
    turno: j.turno,
  };
}

export function tickTurnEvents(j: Jugador, sistemas: Sistema[], rng: () => number) {
  const pending = pickEvent(rng, j, sistemas);
  if (pending) j.pendingEvent = pending;
  const signal = maybeSignal(j, sistemas, rng, pending?.id === "senal");
  const dayana = maybeDayana(j, sistemas, rng);
  const crisis = tickCrisis(j, sistemas, rng);
  return { pending, signal, dayana, crisis };
}

export function objetivoTexto(j: Jugador, sistemas: Sistema[]): string {
  const mundos = totalPlanetas(j);
  const dip = `${j.aliados.length}/7 aliados`;
  const tec = `${j.techs.length}/5 tec`;
  return `Conquista ${mundos}/15 · Diplomacia ${dip} · Ciencia ${tec} · Eco ${j.rec} · Misterio ${j.artefactos}/3 · ${sistemas.length} sistemas`;
}

export function turnRng(j: Jugador): () => number {
  return mulberry32((j.seed ^ Math.imul(j.turno + 1, 9973) ^ Math.imul(j.rngSalt + 1, 2243)) >>> 0);
}

/**
 * Applies a CombatResult's numeric deltas to the player. Shared by the interactive
 * store (doAction) and the headless balance simulator so both paths stay identical.
 */
export function applyActionYields(j: Jugador, result: CombatResult) {
  j.rep = clamp(j.rep + result.rep, 0, 100);
  j.flota = Math.max(1, j.flota + result.flota);
  j.sold = Math.max(0, j.sold + result.sold);
  j.rec = Math.max(0, j.rec + result.rec);
  if (result.ciencia) j.ciencia = Math.max(0, j.ciencia + result.ciencia);
  if (result.influencia) j.influencia = Math.max(0, j.influencia + result.influencia);
  if (result.artefactos) j.artefactos = Math.max(0, j.artefactos + result.artefactos);
}

/**
 * Applies the galaxy-wide diplomatic ripple of an action (sacrilege, destruction,
 * invasion, alliance, liberation, trade) beyond the single planet involved.
 * Shared by the interactive store (doAction) and the headless balance simulator.
 */
export function applyActionConsequences(j: Jugador, sistemas: Sistema[], p: Planeta, accion: Accion, result: CombatResult) {
  if (result.hecho === "sacrilegio" || (accion === "destruir" && result.exito && p.superTipo === "sagrado")) {
    j.guerraSanta = true;
    rippleMemory(sistemas, p.id, -40, "sacrilegio", (c) => c.rasgos.includes("mistica"));
    rippleMemory(sistemas, p.id, -18, "destruccion");
  } else if (accion === "destruir" && result.exito) {
    rippleMemory(sistemas, p.id, -16, "destruccion");
    rippleMemory(sistemas, p.id, -8, "destruccion", (c) => c.rasgos.includes("pacifista"));
  } else if (accion === "invadir" && result.exito) {
    rippleMemory(sistemas, p.id, -8, "invasion", (c) => c.rasgos.includes("pacifista"));
    rippleMemory(sistemas, p.id, 6, "invasion", (c) => c.rasgos.includes("militarista"));
  } else if (accion === "congeniar" && result.exito) {
    rippleMemory(sistemas, p.id, 4, "alianza", (c) => c.rasgos.includes("comerciante") || c.rasgos.includes("pacifista"));
  } else if (accion === "liberar" && result.exito) {
    rippleMemory(sistemas, p.id, 10, "liberacion");
  } else if (accion === "comerciar" && result.exito) {
    const first = (p.civ?.hechos.filter((h) => h === "comercio").length ?? 0) <= 1;
    if (first) j.rutas += 1;
  }
}
