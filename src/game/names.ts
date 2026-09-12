import { FAMILY_TO_ORIGIN, SUPER_FAMILY, TYPE_FAMILY_BIAS } from "./content";
import { chance, pick, randInt, type Rng } from "./rng";
import type { NameFamily, NameOrigin, PlanetTipo, SuperTipo } from "./types";

const V = ["a", "e", "i", "o", "u", "ae", "ei", "au", "ia", "oa"] as const;

const ANCIENT = {
  on: ["v", "th", "s", "l", "n", "m", "r", "k", "t", "h", "y", "z", "sh"],
  nu: ["ae", "e", "i", "a", "o", "u", "ei", "ia", "au"],
  co: ["l", "th", "n", "r", "s", "m", "x", ""],
  mid: ["lith", "sara", "thes", "vael", "orun", "nym", "ser", "keth", "ael", "mir"],
};

const ALIEN = {
  on: ["q", "kh", "x", "zh", "v", "t", "k", "n", "r", "g", "z", "tl"],
  nu: ["e", "a", "u", "o", "y", "ae", "uu"],
  co: ["l", "n", "r", "k", "th", "x", ""],
  apos: true,
};

const TRIBAL = {
  on: ["t", "n", "m", "l", "s", "k", "v", "r", "h", "w", "y"],
  nu: ["a", "e", "i", "o", "u", "ai", "oa"],
  co: ["n", "l", "r", "s", "m", "k", ""],
};

const MIL = {
  on: ["k", "v", "r", "t", "d", "b", "g", "sk", "kr", "th"],
  nu: ["a", "e", "o", "u", "ae"],
  co: ["n", "r", "k", "th", "x", "d"],
};

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function syl(rng: Rng, on: readonly string[], nu: readonly string[], co: readonly string[], pOn = 0.85, pCo = 0.55): string {
  const o = rng() < pOn ? pick(rng, on) : "";
  const n = pick(rng, nu);
  const c = rng() < pCo ? pick(rng, co) : "";
  return o + n + c;
}

function noRepeat(raw: string): string {
  return raw.replace(/(.)\1{2,}/g, "$1$1").replace(/-{2,}/g, "-").replace(/'{2,}/g, "'");
}

function uniquePush(used: Set<string>, name: string): string {
  const base = name.trim().replace(/\s+/g, " ");
  if (!used.has(base.toLowerCase())) {
    used.add(base.toLowerCase());
    return base;
  }
  const roman = ["II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
  for (const r of roman) {
    const n = `${base} ${r}`;
    if (!used.has(n.toLowerCase())) {
      used.add(n.toLowerCase());
      return n;
    }
  }
  const n = `${base}-${used.size % 997}`;
  used.add(n.toLowerCase());
  return n;
}

function ancientWord(rng: Rng): string {
  if (chance(rng, 0.35)) {
    const a = pick(rng, ANCIENT.mid);
    const b = syl(rng, ANCIENT.on, ANCIENT.nu, ANCIENT.co, 0.7, 0.4);
    return cap(noRepeat(a + b));
  }
  const n = randInt(rng, 2, 3);
  let s = "";
  for (let i = 0; i < n; i++) s += syl(rng, ANCIENT.on, ANCIENT.nu, ANCIENT.co, i === 0 ? 0.9 : 0.55, i === n - 1 ? 0.7 : 0.35);
  return cap(noRepeat(s));
}

function alienWord(rng: Rng): string {
  const a = syl(rng, ALIEN.on, ALIEN.nu, ALIEN.co, 0.95, 0.7);
  if (chance(rng, 0.45)) {
    const b = syl(rng, ALIEN.on, ALIEN.nu, ALIEN.co, 0.9, 0.5);
    return cap(a) + "'" + cap(b);
  }
  if (chance(rng, 0.3)) return cap(a + "-" + syl(rng, ALIEN.on, ALIEN.nu, ["n", "k", "r", ""], 0.8, 0.4));
  return cap(noRepeat(a + syl(rng, ALIEN.on, ALIEN.nu, ALIEN.co, 0.4, 0.6)));
}

function tribalWord(rng: Rng): string {
  const n = randInt(rng, 2, 3);
  let s = "";
  for (let i = 0; i < n; i++) s += syl(rng, TRIBAL.on, TRIBAL.nu, TRIBAL.co, 0.85, i === n - 1 ? 0.5 : 0.3);
  const w = cap(noRepeat(s));
  if (chance(rng, 0.18)) return `${w}-${cap(syl(rng, TRIBAL.on, ["ai", "a", "u"], ["n", ""], 0.9, 0.4))}`;
  return w;
}

function militaryWord(rng: Rng): string {
  const core = cap(syl(rng, MIL.on, MIL.nu, MIL.co) + syl(rng, MIL.on, MIL.nu, ["n", "r", "k", ""], 0.4, 0.6));
  const tag = pick(rng, ["Bastion", "Reducto", "Atalaya", "Ciudadela", "Puesto", "Faro"]);
  if (chance(rng, 0.5)) return `${tag} ${core}`;
  return `${core} ${pick(rng, ["IX", "IV", "Prime", "Norte", "Alto"])}`;
}

function scientificName(rng: Rng): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const a = letters[randInt(rng, 0, letters.length - 1)]!;
  const b = letters[randInt(rng, 0, letters.length - 1)]!;
  return `${a}${b}-${randInt(rng, 12, 980)}`;
}

function astronomicalName(rng: Rng, starHint?: string): string {
  const cat = pick(rng, ["HR", "VX", "IC", "NG", "KSI", "OR"]);
  const n = randInt(rng, 18, 8900);
  const letter = pick(rng, ["b", "c", "d", "e", "f"]);
  if (starHint && chance(rng, 0.4)) return `${starHint} ${letter.toUpperCase()}`;
  return `${cat}-${n}${letter}`;
}

function colonialName(rng: Rng): string {
  const core = chance(rng, 0.5) ? ancientWord(rng) : tribalWord(rng);
  const form = pick(rng, [
    `Nuevo ${core}`,
    `${core} Reach`,
    `Puerto ${core}`,
    `${core} Major`,
    `Colonia ${core}`,
    `${core} del Sur`,
  ]);
  return form;
}

function religiousName(rng: Rng): string {
  const core = ancientWord(rng);
  return pick(rng, [
    `El Umbral de ${core}`,
    `Santuario ${core}`,
    `Velo de ${core}`,
    `Altar ${core}`,
    `${core} Sagrada`,
    `Los Cantos de ${core}`,
  ]);
}

function commercialName(rng: Rng): string {
  const core = chance(rng, 0.5) ? tribalWord(rng) : ancientWord(rng);
  return pick(rng, [
    `Emporio ${core}`,
    `Ruta de ${core}`,
    `Puerto ${core}`,
    `${core} Exchange`,
    `Muelle ${core}`,
    `Aduana ${core}`,
  ]);
}

function cyberName(rng: Rng): string {
  const core = cap(syl(rng, ["h", "n", "k", "v", "s", "r"], ["a", "e", "i", "o"], ["x", "n", "l", ""], 0.9, 0.6));
  return pick(rng, [
    `IX-${randInt(rng, 11, 99)}`,
    `Nodo ${core}`,
    `Core ${core}-${randInt(rng, 2, 9)}`,
    `${core.toUpperCase()}-${randInt(rng, 10, 70)}`,
    `Red ${core}`,
  ]);
}

function inheritedName(rng: Rng): string {
  const core = ancientWord(rng);
  return pick(rng, [
    `${core} Residual`,
    `Eco de ${core}`,
    `${core}-que-fue`,
    `Los de ${core}`,
    `Memoria ${core}`,
  ]);
}

function descriptiveName(rng: Rng, tipo: PlanetTipo, bioma?: string): string {
  const byTipo: Record<PlanetTipo, string[]> = {
    Oceanico: ["Marea", "Abismo", "Atolon", "Deriva", "Sombra Azul"],
    Desertico: ["Erg", "Sal", "Vidrio", "Ceniza", "Horizonte"],
    Helado: ["Serac", "Noche Polar", "Crio", "Espejo Blanco", "Fisura"],
    Volcanico: ["Caldera", "Rift", "Obsidiana", "Brasa", "Columna"],
    Selvatico: ["Dosel", "Raiz", "Espora", "Canopy", "Verdor"],
    Gaseoso: ["Ojo", "Banda", "Tormenta", "Corona", "Giro"],
    Cristalino: ["Prisma", "Geoda", "Resonancia", "Facetas", "Umbral"],
  };
  const head = pick(rng, byTipo[tipo]);
  const tail = bioma ? pick(rng, bioma.split(" ").slice(-1).concat(ancientWord(rng))) : ancientWord(rng);
  return chance(rng, 0.45) ? `${head} de ${cap(String(tail))}` : `${head} ${cap(String(tail))}`;
}

export function wordForFamily(rng: Rng, family: NameFamily, ctx?: { tipo?: PlanetTipo; bioma?: string; star?: string }): string {
  switch (family) {
    case "ancient":
      return ancientWord(rng);
    case "alien":
      return alienWord(rng);
    case "tribal":
      return tribalWord(rng);
    case "military":
      return militaryWord(rng);
    case "scientific":
      return scientificName(rng);
    case "astronomical":
      return astronomicalName(rng, ctx?.star);
    case "colonial":
      return colonialName(rng);
    case "religious":
      return religiousName(rng);
    case "commercial":
      return commercialName(rng);
    case "cyber":
      return cyberName(rng);
    case "inherited":
      return inheritedName(rng);
    case "descriptive":
      return descriptiveName(rng, ctx?.tipo ?? "Oceanico", ctx?.bioma);
    default:
      return ancientWord(rng);
  }
}

export function pickFamily(rng: Rng, tipo: PlanetTipo, superTipo: SuperTipo, hasCiv: boolean, isRuin: boolean): NameFamily {
  if (superTipo) return SUPER_FAMILY[superTipo];
  if (isRuin && chance(rng, 0.6)) return pick(rng, ["inherited", "astronomical", "scientific"]);
  if (!hasCiv && chance(rng, 0.55)) return pick(rng, ["astronomical", "scientific", "descriptive", "colonial"]);
  const bias = TYPE_FAMILY_BIAS[tipo];
  if (chance(rng, 0.72)) return pick(rng, bias);
  return pick(rng, [
    "ancient",
    "alien",
    "tribal",
    "colonial",
    "scientific",
    "descriptive",
    "religious",
    "military",
  ]);
}

export interface NameBundle {
  catalogo: string;
  nativo: string;
  epico: string;
  display: string;
  family: NameFamily;
  origin: NameOrigin;
}

export function epicFrom(nativo: string, tipo: PlanetTipo, civName?: string): string {
  const epithets: Record<PlanetTipo, string[]> = {
    Oceanico: ["Mundo de las Mareas", "Cuna de los Nacientes", "Mar Interior"],
    Desertico: ["Umbral Seco", "Corona de Sal", "Camino de Vidrio"],
    Helado: ["Velo Blanco", "Noche Larga", "Corazon de Hielo"],
    Volcanico: ["Yunque de Fuego", "Trono de Magma", "Herida Roja"],
    Selvatico: ["Jardin Profundo", "Raiz Primera", "Dosel Eterno"],
    Gaseoso: ["Ojo Eterno", "Tormenta Mayor", "Giro Soberano"],
    Cristalino: ["Resonancia", "Espejo Primero", "Catedral Viva"],
  };
  const epi = epithets[tipo][nativo.length % epithets[tipo].length]!;
  if (civName) return `${nativo}, ${epi}`;
  return `${nativo}, ${epi}`;
}

export function genPlanetNames(
  rng: Rng,
  used: Set<string>,
  opts: { tipo: PlanetTipo; superTipo: SuperTipo; hasCiv: boolean; bioma: string; star?: string; ruin?: boolean },
): NameBundle {
  const family = pickFamily(rng, opts.tipo, opts.superTipo, opts.hasCiv, Boolean(opts.ruin));
  const catalogo = uniquePush(used, astronomicalName(rng, opts.star));
  const nativoRaw = wordForFamily(rng, family === "astronomical" || family === "scientific" ? pick(rng, ["ancient", "tribal", "alien"]) : family, {
    tipo: opts.tipo,
    bioma: opts.bioma,
    star: opts.star,
  });
  const nativo = uniquePush(used, nativoRaw);
  const epico = uniquePush(used, epicFrom(nativo, opts.tipo));
  return {
    catalogo,
    nativo,
    epico,
    display: catalogo,
    family,
    origin: FAMILY_TO_ORIGIN[family],
  };
}

export function genStarName(rng: Rng, used: Set<string>, tipo: string): { nombre: string; catalogo: string; family: NameFamily } {
  const family: NameFamily = chance(rng, 0.4)
    ? "astronomical"
    : chance(rng, 0.5)
      ? "ancient"
      : pick(rng, ["colonial", "alien", "scientific"]);
  const catalogo = uniquePush(used, astronomicalName(rng));
  let nombre: string;
  if (family === "astronomical" || family === "scientific") {
    const greek = pick(rng, ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Prime"]);
    nombre = uniquePush(used, `${catalogo.split("-")[0]} ${greek}`);
  } else if (family === "colonial") {
    nombre = uniquePush(used, `${wordForFamily(rng, "ancient")} ${pick(rng, ["I", "II", "III", "Reach", "Marca"])}`);
  } else {
    nombre = uniquePush(used, wordForFamily(rng, family));
  }
  void tipo;
  return { nombre, catalogo, family };
}

export function genCivName(rng: Rng, family: NameFamily, used: Set<string>): string {
  const core = wordForFamily(rng, family === "scientific" || family === "astronomical" ? "alien" : family === "colonial" ? "ancient" : family);
  const forms: Record<string, string[]> = {
    tribal: [`Los ${core}`, `Pueblo ${core}`, `Nacion ${core}`],
    ancient: [`Casa ${core}`, `Los ${core}i`, `Linaje ${core}`],
    alien: [`Los ${core}`, `${core} Collective`, `Enjambre ${core}`],
    religious: [`Orden de ${core}`, `Los Cantores de ${core}`, `Fe ${core}`],
    military: [`Legion ${core}`, `Alto Mando ${core}`, `Falange ${core}`],
    commercial: [`Liga ${core}`, `Sindicato ${core}`, `Casa Mercantil ${core}`],
    cyber: [`Red ${core}`, `Nodos ${core}`, `Sincronia ${core}`],
    inherited: [`Los que recuerdan a ${core}`, `Eco-${core}`, `Restos de ${core}`],
    default: [`Los ${core}`, `Alianza ${core}`, `Pueblo ${core}`],
  };
  const pool = forms[family] ?? forms.default!;
  return uniquePush(used, pick(rng, pool));
}

export function genCultureName(rng: Rng, family: NameFamily): string {
  const core = wordForFamily(rng, family === "cyber" ? "alien" : family === "scientific" ? "ancient" : family);
  return pick(rng, [`Cultura ${core}`, `${core}a`, `Via ${core}`, `Rito ${core}`]);
}

export function nameAtKnowledge(
  catalogo: string,
  nativo: string,
  epico: string,
  conocimiento: "desconocido" | "detectado" | "explorado" | "estudiado" | "conocido",
  xenolinguistica: boolean,
): string {
  if (conocimiento === "desconocido" || conocimiento === "detectado") return catalogo;
  if (conocimiento === "explorado") return xenolinguistica ? `${catalogo} — ${nativo}` : catalogo;
  if (conocimiento === "estudiado") return nativo && nativo !== catalogo ? `${catalogo} — ${nativo}` : catalogo;
  return epico || nativo || catalogo;
}
