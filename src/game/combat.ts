import { edictOf } from "./edicts";
import { remember } from "./civ";
import { colonizeCostFor } from "./planet";
import { clamp } from "./format";
import { applyKnowledge } from "./generator";
import { mulberry32 } from "./rng";
import { planetOwned } from "./sim-core";
import type { Accion, AccionEstimado, CombatResult, Jugador, Planeta } from "./types";

function exito(
  titulo: string,
  color: CombatResult["color"],
  tipo: CombatResult["tipo"],
  msgs: string[],
  estado: CombatResult["estadoNuevo"],
  extras: Partial<CombatResult> = {},
): CombatResult {
  return {
    exito: true,
    titulo,
    color,
    tipo,
    mensajes: msgs,
    estadoNuevo: estado,
    rep: 0,
    rec: 0,
    flota: 0,
    sold: 0,
    ...extras,
  };
}

function fallo(
  titulo: string,
  color: CombatResult["color"],
  msgs: string[],
  extras: Partial<CombatResult> = {},
): CombatResult {
  return {
    exito: false,
    titulo,
    color,
    tipo: "diplomacia",
    mensajes: msgs,
    estadoNuevo: "",
    rep: 0,
    rec: 0,
    flota: 0,
    sold: 0,
    ...extras,
  };
}

function rngFor(j: Jugador, salt: number) {
  return mulberry32((j.seed ^ Math.imul(j.turno + 1, 7919) ^ Math.imul(j.rngSalt + 3, 1301) ^ salt) >>> 0);
}

function ri(rng: () => number, min: number, max: number): number {
  return Math.floor(rng() * (max - min + 1)) + min;
}

export function poderAtaque(j: Jugador): number {
  let base = j.flota * 2.0 + j.sold / 5000;
  if (j.techs.includes("propulsion")) base *= 1.5;
  if (j.techs.includes("ia_tactica")) base += j.sold / 2500;
  return base * (edictOf(j)?.attack ?? 1);
}

function navesPerdidas(n: number, j: Jugador): number {
  if (j.techs.includes("escudos")) return Math.max(1, Math.floor(n * 0.65));
  return n;
}

function soldPerdidos(n: number, j: Jugador): number {
  if (j.techs.includes("nanobots")) return Math.max(0, Math.floor(n * 0.5));
  return n;
}

function repBonus(j: Jugador): number {
  return (j.rep - 50) / 200;
}

function memoriaBonus(p: Planeta): number {
  return (p.civ?.memoria ?? 0) / 200;
}

function xeno(j: Jugador): boolean {
  return j.techs.includes("xenolinguistica");
}

export function defensaEsperada(p: Planeta): number {
  const civ = p.civ;
  if (!civ) return 0.1 + p.dna.peligrosidad / 200;
  let defn = civ.tech * (1 + civ.militarismo / 100);
  if (p.superTipo === "fortaleza") defn *= 3.2;
  else if (p.superTipo === "mente") defn *= 1.6;
  else if (p.superTipo === "fabrica") defn *= 1.25;
  else if (p.superTipo === "sagrado") defn *= 2;
  else if (p.superTipo === "antiguo") defn *= 5;
  else if (p.superTipo === "nexo") defn *= 1.15;
  if (civ.rasgos.includes("militarista")) defn *= 1.15;
  if (p.edificios.includes("muralla")) defn *= 1.25;
  return defn;
}

function pctLabel(prob: number): AccionEstimado {
  const pct = Math.round(clamp(prob, 0.04, 0.96) * 100);
  return {
    label: `${pct}%`,
    detail: pct >= 65 ? "Favorable" : pct >= 40 ? "Incierto" : "Dificil",
    tone: pct >= 65 ? "green" : pct >= 40 ? "gold" : "orange",
  };
}

function fmtSold(n: number): string {
  if (n >= 1000) return `${Math.round(n / 100) / 10}K`;
  return String(n);
}

export function estimarAccion(accion: Accion, p: Planeta, j: Jugador): AccionEstimado {
  if (p.conocimiento === "detectado" && accion !== "estudiar") {
    if (accion === "invadir" || accion === "congeniar") {
      return { label: "Ciego", detail: "Estudia el mundo antes de jugarte la flota", tone: "grey" };
    }
  }
  if (accion === "estudiar") {
    if (p.conocimiento === "conocido") return { label: "Completo", detail: "Ya no queda mapa que abrir", tone: "grey", disabled: true };
    return { label: "Sonda", detail: "Revela nombres, recursos y sociedad", tone: "cyan" };
  }
  if (accion === "comerciar") {
    if (!p.civ) return { label: "Imposible", detail: "Sin interlocutor", tone: "grey", disabled: true };
    if (!p.civ.rasgos.includes("comerciante") && p.civ.actitud === "hostil") {
      return { label: "Cerrado", detail: "No hay mesa", tone: "grey", disabled: true };
    }
    return { label: "Ruta", detail: "Recursos por memoria", tone: "gold" };
  }
  if (accion === "liberar") {
    if (!planetOwned(p.estado) || p.esCapital) return { label: "Imposible", detail: "", tone: "grey", disabled: true };
    return { label: "Gesto", detail: "Devuelve el mundo, gana memoria", tone: "green" };
  }
  if (accion === "congeniar") {
    if (!p.civ) return { label: "Seguro", detail: "Vida primitiva", tone: "green" };
    const civ = p.civ;
    const pac = civ.rasgos.includes("pacifista");
    const mil = civ.rasgos.includes("militarista");
    let prob = civ.felicidad / 100 - civ.militarismo / 220;
    if (pac) prob += 0.22;
    if (mil) {
      prob -= 0.18;
      if (j.flota >= 12) prob += 0.12;
    }
    if (civ.rasgos.includes("comerciante")) prob += 0.08;
    if (xeno(j)) prob += 0.1;
    if (j.guerraSanta && civ.rasgos.includes("mistica")) prob -= 0.35;
    prob += repBonus(j) + memoriaBonus(p) + 0.08;
    if (civ.actitud === "hostil") prob -= 0.2;
    if (civ.actitud === "amigable" || civ.actitud === "interesado") prob += 0.12;
    return pctLabel(prob);
  }
  if (accion === "invadir") {
    if (!p.civ) return { label: "Sin defensas", detail: "Ocupacion inmediata", tone: "orange" };
    const ratio = poderAtaque(j) / Math.max(defensaEsperada(p), 0.1);
    if (p.superTipo === "fortaleza") {
      return {
        label: ratio > 1.8 ? "Aplastante" : ratio > 1.1 ? "Victorioso" : "Sangriento",
        detail: `Fortaleza · fuerza ${ratio.toFixed(1)}x · satelites`,
        tone: ratio > 1.1 ? "gold" : "red",
      };
    }
    if (ratio > 1.8) return { label: "Aplastante", detail: `Fuerza ${ratio.toFixed(1)}x`, tone: "green" };
    if (ratio > 1.1) return { label: "Victorioso", detail: `Fuerza ${ratio.toFixed(1)}x`, tone: "gold" };
    if (ratio > 0.65) return { label: "Dudoso", detail: `Fuerza ${ratio.toFixed(1)}x`, tone: "orange" };
    return { label: "Suicida", detail: `Fuerza ${ratio.toFixed(1)}x`, tone: "red" };
  }
  if (accion === "controlar") {
    if (!p.civ) return { label: "Imposible", detail: "Sin civilizacion", tone: "grey", disabled: true };
    const com = p.civ.rasgos.includes("comerciante") || p.civ.rasgos.includes("colectivista");
    let prob = ((100 - p.civ.militarismo) / 100) * 0.6;
    if (com) prob += 0.28;
    if (p.civ.rasgos.includes("cibernetica") && j.techs.includes("ia_tactica")) prob += 0.15;
    if (p.estado === "invadido") prob += 0.12;
    if (p.civ.rasgos.includes("democratica")) prob -= 0.12;
    prob -= p.civ.tech * 0.04;
    prob += repBonus(j) * 0.5 + memoriaBonus(p);
    return pctLabel(prob);
  }
  if (accion === "anexar") {
    if (!p.civ && p.estado !== "colonia") {
      return { label: "Imposible", detail: "Sin civilizacion", tone: "grey", disabled: true };
    }
    const bonus = p.estado === "aliado" ? 0.3 : p.estado === "invadido" ? 0.08 : p.estado === "controlado" ? 0.15 : 0;
    const fel = p.civ ? p.civ.felicidad / 100 : 0.6;
    const tech = p.civ ? p.civ.tech : 1;
    const leal = (p.lealtad - 40) / 200;
    let prob = fel * 0.5 + bonus - tech / 30 + repBonus(j) + 0.12 + leal + memoriaBonus(p);
    if (p.civ?.rasgos.includes("democratica") && p.civ.felicidad < 60) prob -= 0.18;
    if (p.civ?.rasgos.includes("individualista")) prob -= 0.08;
    return pctLabel(prob);
  }
  if (accion === "civilizar") {
    if (j.rec < 500 || j.sold < 500) {
      return { label: "Falta rec/sold", detail: "500 rec y 500 soldados", tone: "grey", disabled: true };
    }
    return { label: "Seguro", detail: "Fundar colonia leal", tone: "cyan" };
  }
  if (accion === "colonizar") {
    const cost = colonizeCostFor(p.tipo, p.dna);
    if (j.rec < cost.rec || j.sold < cost.sold) {
      return {
        label: "Falta rec/sold",
        detail: `${cost.rec} rec y ${cost.sold} soldados`,
        tone: "grey",
        disabled: true,
      };
    }
    return { label: "Seguro", detail: `${cost.rec} rec · ${cost.sold} colonos · colonia ${p.dna.potencialColonial}%`, tone: "orange" };
  }
  if (accion === "destruir") {
    if (p.esCapital) return { label: "Prohibido", detail: "El Trono no cae", tone: "grey", disabled: true };
    if (p.superTipo === "sagrado") return { label: "Sacrilegio", detail: "Guerra santa. Reputacion −90", tone: "red" };
    if (p.superTipo === "antiguo") return { label: "Irreversible", detail: "Cierras el misterio para siempre", tone: "red" };
    return { label: "Irreversible", detail: "Reputacion −40. La galaxia recuerda.", tone: "grey" };
  }
  return { label: "", detail: "", tone: "grey" };
}

function estudiar(p: Planeta, j: Jugador): CombatResult {
  const rng = rngFor(j, p.seed);
  const msgs: string[] = [];
  if (p.conocimiento === "detectado" || p.conocimiento === "desconocido") {
    const jump = j.techs.includes("sensores") ? "estudiado" : "explorado";
    applyKnowledge(p, jump, xeno(j));
    msgs.push(`La sonda confirma un mundo ${p.tipo.toLowerCase()}. Catalogo: ${p.catalogo}.`);
    if (jump === "estudiado") {
      msgs.push(`El nombre nativo aparece en los archivos: ${p.nombreNativo}.`);
      msgs.push(`Bioma: ${p.bioma}. Recurso principal: ${p.recurso}.`);
      if (p.civ) msgs.push(`${p.civ.nombre} llevan ${p.civ.edad} años sobre este suelo.`);
    }
    if (p.superTipo) msgs.push("Las lecturas no cierran. Hay algo mas que un planeta.");
    else if (p.senales) msgs.push("Hay trafico. Alguien — o algo — emite.");
  } else if (p.conocimiento === "explorado") {
    applyKnowledge(p, "estudiado", xeno(j));
    p.nombre = `${p.catalogo} — ${p.nombreNativo}`;
    msgs.push(`El nombre nativo aparece en los archivos: ${p.nombreNativo}.`);
    msgs.push(`Bioma: ${p.bioma}. Recurso principal: ${p.recurso}.`);
    if (p.civ) msgs.push(`${p.civ.nombre} llevan ${p.civ.edad} años sobre este suelo.`);
    if (p.recursos.oculto && !p.recursos.oculto.revelado && rng() < 0.35 + p.dna.potencialCientifico / 250) {
      p.recursos.oculto.revelado = true;
      msgs.push(`Hallazgo: ${p.recursos.oculto.id} oculto bajo la corteza.`);
      if (p.recursos.oculto.id === "artefactos") {
        return exito("ESTUDIO — RELICARIO", "gold", "exploracion", msgs, "", { ciencia: 8, artefactos: 1 });
      }
    }
  } else {
    applyKnowledge(p, "conocido", xeno(j));
    p.nombre = p.nombreEpico || p.nombreNativo;
    msgs.push(`${p.nombre} queda cartografiado. Ya no es un punto: es un lugar.`);
    if (p.civ) msgs.push(p.civ.cultura.filosofia);
    if (p.superTipo === "tumba" && p.recursos.oculto && !p.recursos.oculto.revelado && rng() < 0.55) {
      p.recursos.oculto.revelado = true;
      msgs.push(`Bajo el silencio: ${p.recursos.oculto.id}.`);
      if (p.recursos.oculto.id === "artefactos") {
        return exito("ESTUDIO — RELICARIO", "gold", "exploracion", msgs, "", { ciencia: 10, artefactos: 1, hecho: "estudio" });
      }
    }
  }
  if (p.nombre === "Umbral-0" || p.catalogo === "VEL-0a") {
    j.umbralEstudiado = true;
    msgs.push("La nota del Velo se deja leer. El misterio tiene puerta.");
  }
  const ciencia = 4 + Math.floor(p.dna.potencialCientifico / 20) + (p.superTipo === "antiguo" ? 8 : 0);
  return exito("MUNDO ESTUDIADO", "cyan", "exploracion", msgs, "", { ciencia, hecho: "estudio" });
}

function congeniar(p: Planeta, j: Jugador): CombatResult {
  const rng = rngFor(j, 11);
  const civ = p.civ;
  applyKnowledge(p, "estudiado", xeno(j));
  if (!civ) {
    return exito(
      "CONTACTO PRIMITIVO",
      "green",
      "diplomacia",
      [
        `Tus sondas descienden hacia ${p.nombre}...`,
        "La vida primitiva observa tus drones con curiosidad.",
        "Nace una alianza humilde. El universo es un poco menos solitario.",
      ],
      "aliado",
      { rep: 8, rec: ri(rng, 50, 199), influencia: 4, hecho: "alianza" },
    );
  }
  const pac = civ.rasgos.includes("pacifista");
  const mil = civ.rasgos.includes("militarista");
  let prob = civ.felicidad / 100 - civ.militarismo / 220;
  if (pac) prob += 0.22;
  if (mil) {
    prob -= 0.18;
    if (j.flota >= 12) prob += 0.12;
  }
  if (civ.rasgos.includes("comerciante")) prob += 0.08;
  if (xeno(j)) prob += 0.1;
  if (j.guerraSanta && civ.rasgos.includes("mistica")) prob -= 0.35;
  prob += repBonus(j) + memoriaBonus(p);
  if (civ.actitud === "hostil") prob -= 0.2;
  if (civ.actitud === "amigable" || civ.actitud === "interesado") prob += 0.12;
  if (rng() < prob + 0.1) {
    remember(civ, 16, "alianza");
    applyKnowledge(p, "conocido", xeno(j));
    p.nombre = p.nombreEpico || p.nombreNativo;
    const extra = civ.rasgos.includes("comerciante") ? ri(rng, 400, 900) : ri(rng, 200, 699);
    const ciencia = civ.rasgos.includes("cientifica") ? 6 : 0;
    return exito(
      "ALIANZA ESTABLECIDA",
      "green",
      "diplomacia",
      [
        `Tus emisarios llegan a ${civ.nombre}...`,
        civ.rasgos.includes("militarista")
          ? "Ven tu flota y deciden que el tratado es cordura."
          : "Propones un tratado de no agresion y comercio.",
        `${civ.nombre} pasan a ser aliados del Imperio.`,
        civ.cultura.filosofia,
      ],
      "aliado",
      { rep: 12, rec: extra, influencia: 8, ciencia, hecho: "alianza" },
    );
  }
  remember(civ, -6, "traicion");
  return fallo("RECHAZO DIPLOMATICO", "orange", [
    `${civ.nombre} no firman. ${civ.actitud === "hostil" ? "Ya te tenian por amenaza." : "Aun no confian."}`,
    "La mision diplomatica fracasa.",
  ], { rep: -4 });
}

function invadir(p: Planeta, j: Jugador): CombatResult {
  const rng = rngFor(j, 23);
  const civ = p.civ;
  applyKnowledge(p, "explorado", xeno(j));
  if (!civ) {
    return exito(
      "CONQUISTA SIN RESISTENCIA",
      "orange",
      "combate",
      [
        `Tu flota orbita ${p.nombre}... No hay defensas.`,
        "Tus tropas descienden sin oposicion.",
        `${p.nombre} es territorio imperial. Lealtad baja: vigila rebeliones.`,
      ],
      "invadido",
      { rep: -8, rec: ri(rng, 300, 799), hecho: "invasion", fuerzaRatio: 99 },
    );
  }
  const atq = poderAtaque(j);
  let defn = defensaEsperada(p) * (0.82 + rng() * 0.36);
  const ratio = atq / Math.max(defn, 0.1);
  const bonus = p.superTipo ? 3500 : 0;
  let sat = 0;
  if (p.superTipo === "fortaleza") sat = navesPerdidas(ri(rng, 1, 3), j);
  if (p.superTipo === "mente") {
    /* mind tax applied on failure / costly victory */
  }
  remember(civ, -22, "invasion");
  if (ratio > 1.8) {
    const msgs = [
      "La flota imperial llega en formacion de asalto...",
      `Fuerza ${ratio.toFixed(1)}x. Las defensas de ${civ.nombre} colapsan en minutos.`,
      "Rendicion total. El mundo queda invadido — su lealtad es fragil.",
    ];
    if (sat) msgs.push(`Satelites de la fortaleza derriban ${sat} naves al caer.`);
    return exito("VICTORIA APLASTANTE", "orange", "combate", msgs, "invadido", {
      rep: -16,
      rec: ri(rng, 500, 1199) + bonus,
      flota: -sat,
      hecho: "invasion",
      fuerzaRatio: ratio,
    });
  }
  if (ratio > 1.1) {
    let nv = navesPerdidas(ri(rng, 1, 3), j) + sat;
    let sv = soldPerdidos(ri(rng, 500, 2999), j);
    if (p.superTipo === "mente") {
      nv += 2;
      sv += 4000;
    }
    return exito(
      "VICTORIA COSTOSA",
      "gold",
      "combate",
      [
        `${civ.nombre} opone resistencia feroz. Tech Nv.${civ.tech} · fuerza ${ratio.toFixed(1)}x.`,
        `Pierdes ${nv} naves y ${fmtSold(sv)} soldados.`,
        `${p.nombre} conquistado. Pacificalo antes de que se rebele.`,
      ],
      "invadido",
      { rep: -22, rec: ri(rng, 200, 699) + bonus, flota: -nv, sold: -sv, hecho: "invasion", fuerzaRatio: ratio },
    );
  }
  if (ratio > 0.65) {
    let nv = navesPerdidas(ri(rng, 2, 4), j) + sat;
    let sv = soldPerdidos(ri(rng, 2000, 7999), j);
    if (p.superTipo === "mente") {
      nv += 3;
      sv += 5000;
    }
    return fallo("DERROTA TACTICA", "red", [
      `Tech ${civ.tech} de ${civ.nombre} supera tus estimaciones (fuerza ${ratio.toFixed(1)}x).`,
      `Pierdes ${nv} naves y ${fmtSold(sv)} soldados. Retirada.`,
    ], { rep: -12, flota: -nv, sold: -sv, fuerzaRatio: ratio });
  }
  let nv = navesPerdidas(ri(rng, 3, 7), j) + sat;
  let sv = soldPerdidos(ri(rng, 5000, 19999), j);
  if (p.superTipo === "mente") {
    nv += 5;
    sv += 10000;
  }
  return fallo("DERROTA CATASTROFICA", "red", [
    `${civ.nombre} tendia una trampa. Tech ${civ.tech}. Fuerza ${ratio.toFixed(1)}x.`,
    `Pierdes ${nv} naves y ${fmtSold(sv)} soldados.`,
    "Mensaje: No vuelvas.",
  ], { rep: -28, flota: -nv, sold: -sv, fuerzaRatio: ratio });
}

function controlar(p: Planeta, j: Jugador): CombatResult {
  const rng = rngFor(j, 41);
  const civ = p.civ;
  if (!civ) return fallo("IMPOSIBLE", "grey", ["No hay civilizacion que controlar."]);
  const com = civ.rasgos.includes("comerciante") || civ.rasgos.includes("colectivista");
  let prob = ((100 - civ.militarismo) / 100) * 0.6;
  if (com) prob += 0.28;
  if (civ.rasgos.includes("cibernetica") && j.techs.includes("ia_tactica")) prob += 0.15;
  if (p.estado === "invadido") prob += 0.12;
  if (civ.rasgos.includes("democratica")) prob -= 0.12;
  prob -= civ.tech * 0.04;
  prob += repBonus(j) * 0.5 + memoriaBonus(p);
  if (rng() < prob) {
    remember(civ, p.estado === "invadido" ? 4 : -8, "anexion");
    return exito(
      "CONTROL EN LAS SOMBRAS",
      "purple",
      "diplomacia",
      [
        "Tus agentes llevan meses en posicion...",
        civ.rasgos.includes("cibernetica") ? "La red cree que las ordenes nacen dentro." : "Sus lideres toman decisiones que creen propias.",
        "El control perfecto es el que no se percibe.",
      ],
      "controlado",
      { rep: p.estado === "invadido" ? 4 : -5, rec: ri(rng, 400, 999), hecho: "anexion" },
    );
  }
  remember(civ, -18, "traicion");
  return fallo("OPERACION COMPROMETIDA", "red", ["Tus agentes son descubiertos.", "La galaxia entera se entera del intento."], { rep: -18 });
}

function destruir(p: Planeta, j: Jugador): CombatResult {
  const rng = rngFor(j, 73);
  if (p.esCapital) return fallo("EL TRONO NO CAE", "grey", ["Ningun emperador destruye su propia corona."]);
  const civ = p.civ;
  const base = [
    "El arma orbital se carga lentamente...",
    "Coordenadas confirmadas. No hay marcha atras.",
    "--- IMPACTO CONFIRMADO ---",
    `${p.nombre} se fragmenta en miles de pedazos.`,
  ];
  if (p.superTipo === "sagrado") {
    if (civ) remember(civ, -80, "sacrilegio");
    return exito("SACRILEGIO COSMICO", "red", "destruccion", [...base, "Has destruido un Mundo Sagrado.", "Todas las teocracias lo recordaran."], "destruido", {
      rep: -90,
      hecho: "sacrilegio",
    });
  }
  if (p.superTipo === "antiguo") {
    return exito("ARCHIVO QUEMADO", "red", "destruccion", [...base, "El misterio se cierra. Nadie volvera a leer esa nota."], "destruido", {
      rep: -55,
      ciencia: -20,
      hecho: "destruccion",
    });
  }
  if (civ && civ.tech >= 9 && rng() < 0.35) {
    const nv = navesPerdidas(ri(rng, 2, 4), j);
    if (civ) remember(civ, -50, "destruccion");
    return exito("VICTORIA PIRRICA", "red", "destruccion", [...base, `ALERTA: ${civ.nombre} contraataca. Pierdes ${nv} naves.`], "destruido", {
      rep: -50,
      flota: -nv,
      hecho: "destruccion",
    });
  }
  if (civ) remember(civ, -40, "destruccion");
  return exito("PLANETA ANIQUILADO", "red", "destruccion", base, "destruido", { rep: -40, hecho: "destruccion" });
}

function anexar(p: Planeta, j: Jugador): CombatResult {
  const rng = rngFor(j, 57);
  const civ = p.civ;
  if (!civ && p.estado !== "colonia") return fallo("IMPOSIBLE", "grey", ["No hay civilizacion con quien negociar."]);
  const bonus = p.estado === "aliado" ? 0.3 : p.estado === "invadido" ? 0.08 : p.estado === "controlado" ? 0.15 : 0;
  const fel = civ ? civ.felicidad / 100 : 0.6;
  const tech = civ ? civ.tech : 1;
  const leal = (p.lealtad - 40) / 200;
  let prob = fel * 0.5 + bonus - tech / 30 + repBonus(j) + leal + memoriaBonus(p);
  if (civ?.rasgos.includes("democratica") && civ.felicidad < 60) prob -= 0.18;
  if (rng() < prob + 0.15) {
    if (civ) remember(civ, 10, "anexion");
    applyKnowledge(p, "conocido", xeno(j));
    p.nombre = p.nombreEpico || p.nombreNativo || p.nombre;
    const who = civ?.nombre ?? p.nombre;
    return exito(
      "ANEXION COMPLETADA",
      "blue",
      "diplomacia",
      [`Propones a ${who} la union formal...`, "Sus lideres firman el tratado. La corona se agranda.", `${p.nombre} es parte del Imperio. Lealtad estabilizada.`],
      "anexado",
      { rep: 8, rec: ri(rng, 300, 899), influencia: 5, hecho: "anexion" },
    );
  }
  if (civ) remember(civ, -6, "traicion");
  return fallo("ANEXION RECHAZADA", "orange", [`${civ?.nombre ?? p.nombre} rechaza la propuesta.`], { rep: -6 });
}

function civilizar(p: Planeta, j: Jugador): CombatResult {
  if (j.rec < 500 || j.sold < 500) {
    return fallo("RECURSOS INSUFICIENTES", "grey", ["Necesitas 500 rec y 500 soldados como colonos."]);
  }
  return exito(
    "CIVILIZACION FUNDADA",
    "cyan",
    "diplomacia",
    [`Tus 500 colonos descienden hacia ${p.nombre}...`, "Nace una casa leal al Imperio.", "Tech baja. Felicidad alta. Recuerdan quien los fundo."],
    "civilizado",
    { rep: 5, rec: -500, sold: -500, influencia: 3 },
  );
}

function colonizar(p: Planeta, j: Jugador): CombatResult {
  const cost = colonizeCostFor(p.tipo, p.dna);
  if (j.rec < cost.rec || j.sold < cost.sold) {
    return fallo("RECURSOS INSUFICIENTES", "grey", [`Necesitas ${cost.rec} rec y ${cost.sold} soldados.`]);
  }
  applyKnowledge(p, "estudiado", xeno(j));
  return exito(
    "COLONIA ESTABLECIDA",
    "orange",
    "diplomacia",
    [
      `Tus ingenieros aterrizan en ${p.nombre}...`,
      `Recurso principal: ${p.recurso}. Potencial colonial ${p.dna.potencialColonial}%.`,
      p.tipo === "Gaseoso" ? "Ciudades flotantes. Caro, pero el combustible fluye." : "Generara tributo por turno al Imperio.",
    ],
    "colonia",
    { rep: 3, rec: -cost.rec, sold: -cost.sold },
  );
}

function comerciar(p: Planeta, j: Jugador): CombatResult {
  const rng = rngFor(j, 91);
  const civ = p.civ;
  if (!civ) return fallo("IMPOSIBLE", "grey", ["No hay mesa de comercio."]);
  if (civ.actitud === "hostil" && !civ.rasgos.includes("comerciante")) {
    return fallo("PUERTO CERRADO", "orange", ["No comercian con quien consideran invasor."]);
  }
  remember(civ, 10, "comercio");
  applyKnowledge(p, "estudiado", xeno(j));
  const rec = 350 + p.dna.riqueza * 8 + (civ.rasgos.includes("comerciante") ? 400 : 0);
  const ciencia = civ.rasgos.includes("cientifica") ? 5 : 0;
  return exito(
    "RUTA ABIERTA",
    "gold",
    "diplomacia",
    [
      `${civ.nombre} aceptan el trueque.`,
      civ.cultura.estiloEconomico + ".",
      "El peaje no es vasallaje. Todavia.",
    ],
    "",
    { rec, ciencia, influencia: 3, hecho: "comercio" },
  );
}

function liberar(p: Planeta, j: Jugador): CombatResult {
  if (!planetOwned(p.estado) || p.esCapital) return fallo("IMPOSIBLE", "grey", ["No puedes liberar esto."]);
  if (p.civ) remember(p.civ, 28, "liberacion");
  return exito(
    "MUNDO LIBERADO",
    "green",
    "diplomacia",
    [
      `Retiras la corona de ${p.nombre}.`,
      "La galaxia lo lee como gesto... o como debilidad, segun quien mire.",
    ],
    "",
    { rep: 10, influencia: 12, hecho: "liberacion", estadoNuevo: "" },
  );
}

export function calcular(accion: Accion, planeta: Planeta, jugador: Jugador): CombatResult {
  switch (accion) {
    case "estudiar":
      return estudiar(planeta, jugador);
    case "congeniar":
      return congeniar(planeta, jugador);
    case "invadir":
      return invadir(planeta, jugador);
    case "controlar":
      return controlar(planeta, jugador);
    case "destruir":
      return destruir(planeta, jugador);
    case "anexar":
      return anexar(planeta, jugador);
    case "civilizar":
      return civilizar(planeta, jugador);
    case "colonizar":
      return colonizar(planeta, jugador);
    case "comerciar":
      return comerciar(planeta, jugador);
    case "liberar":
      return liberar(planeta, jugador);
    default:
      return fallo("ERROR", "grey", ["Accion desconocida."]);
  }
}

export function accionesDisponibles(p: Planeta): { id: Accion; label: string; tone: CombatResult["color"] }[] {
  const acc: { id: Accion; label: string; tone: CombatResult["color"] }[] = [];
  if (p.estado === "destruido") return acc;
  if (p.esCapital) {
    if (p.conocimiento !== "conocido") acc.push({ id: "estudiar", label: "Estudiar el Trono", tone: "cyan" });
    return acc;
  }
  if (p.conocimiento !== "conocido") acc.push({ id: "estudiar", label: "Estudiar el mundo", tone: "cyan" });
  if (planetOwned(p.estado)) {
    if (p.estado === "aliado") acc.push({ id: "anexar", label: "Proponer anexion", tone: "blue" });
    if (p.estado === "invadido") {
      acc.push({ id: "anexar", label: "Pacificar y anexar", tone: "blue" });
      if (p.civ) acc.push({ id: "controlar", label: "Pasar a control encubierto", tone: "purple" });
    }
    if (p.estado === "controlado") acc.push({ id: "anexar", label: "Formalizar anexion", tone: "blue" });
    if (p.estado === "civilizado") acc.push({ id: "anexar", label: "Integrar al Imperio", tone: "blue" });
    if (p.estado === "colonia" && !p.civ) acc.push({ id: "civilizar", label: "Fundar civilizacion leal", tone: "cyan" });
    if (p.civ && (p.civ.rasgos.includes("comerciante") || p.estado === "aliado")) {
      acc.push({ id: "comerciar", label: "Renovar ruta comercial", tone: "gold" });
    }
    acc.push({ id: "liberar", label: "Liberar el mundo", tone: "green" });
    acc.push({ id: "destruir", label: "Destruir el planeta", tone: "grey" });
    return acc;
  }
  if (!p.vida && p.conocimiento !== "detectado") {
    acc.push({ id: "colonizar", label: "Establecer colonia", tone: "orange" });
    acc.push({ id: "destruir", label: "Destruir el planeta", tone: "grey" });
    return acc;
  }
  if (p.conocimiento === "detectado") {
    acc.push({ id: "invadir", label: "Invadir a ciegas", tone: "red" });
    acc.push({ id: "destruir", label: "Destruir el planeta", tone: "grey" });
    return acc;
  }
  acc.push({ id: "congeniar", label: "Congeniar / Diplomacia", tone: "green" });
  acc.push({ id: "invadir", label: "Invadir el planeta", tone: "red" });
  if (p.civ) {
    acc.push({ id: "comerciar", label: "Abrir comercio", tone: "gold" });
    acc.push({ id: "controlar", label: "Control en las sombras", tone: "purple" });
    acc.push({ id: "anexar", label: "Proponer anexion", tone: "blue" });
  } else if (p.vida) {
    acc.push({ id: "civilizar", label: "Civilizar el planeta", tone: "cyan" });
  } else {
    acc.push({ id: "colonizar", label: "Establecer colonia", tone: "orange" });
  }
  acc.push({ id: "destruir", label: "Destruir el planeta", tone: "grey" });
  return acc;
}

export { planetOwned };

export function lealtadInicial(estado: Planeta["estado"]): number {
  switch (estado) {
    case "aliado":
      return 75;
    case "anexado":
      return 62;
    case "controlado":
      return 48;
    case "invadido":
      return 28;
    case "civilizado":
      return 88;
    case "colonia":
      return 80;
    default:
      return 50;
  }
}
