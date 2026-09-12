import type { Estado, Jugador, Planeta, Sistema } from "./types";

export const OWNED_KEYS = [
  "aliados",
  "controlados",
  "anexados",
  "invasiones",
  "civilizados",
  "colonias",
] as const;

export function planetOwned(estado: Planeta["estado"]): boolean {
  return ["aliado", "controlado", "anexado", "invadido", "civilizado", "colonia"].includes(estado);
}

export function planetById(sistemas: Sistema[], id: string): Planeta | undefined {
  for (const s of sistemas) {
    const p = s.planetas.find((x) => x.id === id);
    if (p) return p;
  }
  return undefined;
}

export function planetName(p: Planeta): string {
  return p.nombre || p.nombreNativo || p.catalogo;
}

export function keyFor(p: Planeta): string {
  return p.id;
}

export function stripOwnership(j: Jugador, planeta: Planeta) {
  const id = planeta.id;
  const nombre = planeta.nombre;
  for (const k of OWNED_KEYS) {
    j[k] = j[k].filter((n) => n !== id && n !== nombre);
  }
}

export function grantEstado(j: Jugador, planeta: Planeta, estado: Estado) {
  stripOwnership(j, planeta);
  planeta.estado = estado;
  const id = planeta.id;
  if (estado === "aliado") j.aliados.push(id);
  else if (estado === "controlado") j.controlados.push(id);
  else if (estado === "anexado") j.anexados.push(id);
  else if (estado === "invadido") j.invasiones.push(id);
  else if (estado === "civilizado") j.civilizados.push(id);
  else if (estado === "colonia") j.colonias.push(id);
  else if (estado === "destruido") {
    j.destruidos += 1;
    delete j.edificios[planeta.id];
    delete j.edificios[planeta.nombre];
    planeta.edificios = [];
    planeta.civ = null;
    planeta.vida = false;
    planeta.lealtad = 0;
    planeta.unrest = "";
  }
}

export function buildingsOf(j: Jugador, p: Planeta) {
  return j.edificios[p.id] ?? j.edificios[p.nombre] ?? p.edificios;
}

export function uniqueOwned(j: Jugador): Set<string> {
  const names = new Set<string>();
  for (const k of OWNED_KEYS) for (const n of j[k]) names.add(n);
  return names;
}
