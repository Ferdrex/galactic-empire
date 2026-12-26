import { remember } from "./civ";
import { RESOURCE_META } from "./content";
import { edictOf } from "./edicts";
import { chance, pick, type Rng } from "./rng";
import { grantEstado, planetById, stripOwnership } from "./sim-core";
import type { CombatResult, Jugador, PendingEvent, Planeta, Sistema } from "./types";

export interface EventResolution {
  mensajes: string[];
  color: CombatResult["color"];
  log: string;
}

function planetOf(sistemas: Sistema[], id?: string): Planeta | undefined {
  if (!id) return undefined;
  return planetById(sistemas, id);
}

export function pickEvent(rng: Rng, j: Jugador, sistemas: Sistema[]): PendingEvent | null {
  const rate = j.dificultad === "tirano" ? 0.48 : j.dificultad === "pacifista" ? 0.32 : 0.4;
  if (!chance(rng, rate)) return null;

  const owned = sistemas.flatMap((s) => s.planetas.filter((p) => p.estado && p.estado !== "destruido" && !p.esCapital));
  const freeCivs = sistemas.flatMap((s) => s.planetas.filter((p) => p.civ && !p.estado && p.conocimiento !== "detectado"));
  const sacred = sistemas.flatMap((s) => s.planetas.filter((p) => p.superTipo === "sagrado" && p.estado !== "destruido"));
  const mind = sistemas.flatMap((s) => s.planetas.filter((p) => p.superTipo === "mente"));
  const factory = sistemas.flatMap((s) => s.planetas.filter((p) => p.superTipo === "fabrica"));
  const tomb = sistemas.flatMap((s) => s.planetas.filter((p) => p.superTipo === "tumba"));
  const nexo = sistemas.flatMap((s) => s.planetas.filter((p) => p.superTipo === "nexo"));
  const nomads = freeCivs.filter((p) => p.civ?.rasgos.includes("nomada"));
  const mystics = freeCivs.filter((p) => p.civ?.rasgos.includes("mistica"));
  const traders = [...owned, ...freeCivs].filter((p) => p.civ?.rasgos.includes("comerciante"));
  const unrested = owned.filter((p) => p.lealtad < 45);
  const studied = sistemas.flatMap((s) => s.planetas.filter((p) => p.conocimiento === "estudiado" || p.conocimiento === "conocido"));

  // --- Delayed narrative echoes: yesterday's decisions returning as today's events -----
  const allCivs = sistemas.flatMap((s) => s.planetas.filter((p) => p.civ));
  const vengeful = allCivs.filter(
    (p) => p.civ!.hechos.includes("traicion") && !p.civ!.hechos.includes("venganza") && p.civ!.memoria <= -35,
  );
  const grateful = allCivs.filter(
    (p) =>
      p.civ!.rasgos.includes("mistica") &&
      p.civ!.hechos.includes("ayuda") &&
      !p.civ!.hechos.includes("gratitud") &&
      p.civ!.memoria >= 35,
  );
  const angryMystics = allCivs.filter(
    (p) => p.civ!.rasgos.includes("mistica") && !p.civ!.hechos.includes("coalicion") && p.civ!.memoria <= -20,
  );

  type Cand = { w: number; ev: () => PendingEvent };
  const pool: Cand[] = [];

  if (freeCivs.length) {
    const p = pick(rng, freeCivs);
    pool.push({
      w: 3,
      ev: () => ({
        id: "refugio",
        titulo: "Solicitud de refugio",
        cuerpo: `${p.civ?.nombre} de ${p.nombre} piden asilo orbital. Traen bocas, archivos y deudas.`,
        opciones: [
          { id: "aceptar", label: "Aceptarlos", hint: "+influencia, -alimentos, memoria positiva" },
          { id: "vender", label: "Venderlos como colonos", hint: "+rec, -rep, traicion" },
          { id: "entregar", label: "Entregarlos a sus enemigos", hint: "+rep militarista, -influencia" },
          { id: "ignorar", label: "Ignorar la senal", hint: "Nada... esta vez" },
        ],
        planetId: p.id,
        civId: p.civ?.id,
      }),
    });
  }

  if (unrested.length) {
    const p = pick(rng, unrested);
    pool.push({
      w: 2.6,
      ev: () => ({
        id: "motin",
        titulo: "Grieta en la corona",
        cuerpo: `${p.nombre} murmura secesion. La lealtad es ${Math.round(p.lealtad)}%. Hay que decidir antes del proximo censo.`,
        opciones: [
          { id: "autonomia", label: "Conceder autonomia", hint: "+lealtad, -tributo" },
          { id: "reprimir", label: "Reprimir", hint: "Soldados y miedo" },
          { id: "templo", label: "Enviar mediadores", hint: "Influencia y tiempo" },
        ],
        planetId: p.id,
      }),
    });
  }

  if (traders.length) {
    const p = pick(rng, traders);
    pool.push({
      w: 2.4,
      ev: () => ({
        id: "ruta",
        titulo: "Ruta propuesta",
        cuerpo: `${p.civ?.nombre ?? p.nombre} ofrece una ruta imperial a cambio de peajes y proteccion.`,
        opciones: [
          { id: "abrir", label: "Abrir la ruta", hint: "+ruta permanente, +memoria" },
          { id: "monopolio", label: "Imponer monopolio", hint: "Mas rec ahora, menos lealtad" },
          { id: "rechazar", label: "Rechazar", hint: "Nada cambia" },
        ],
        planetId: p.id,
        civId: p.civ?.id,
      }),
    });
  }

  pool.push({
    w: 2 * (edictOf(j)?.pirates ?? 1),
    ev: () => ({
      id: "piratas",
      titulo: "Lobos de la ruta",
      cuerpo: "Corsarios cortan un corredor. Puedes cazarlos, pagar peaje o dejar que sangren el tributo.",
      opciones: [
        { id: "cazar", label: "Cazarlos", hint: "Gasta naves, gana rep" },
        { id: "pagar", label: "Pagar peaje", hint: "-rec" },
        { id: "ignorar", label: "Ignorar", hint: "Pierdes rec y lealtad en colonias" },
      ],
    }),
  });

  pool.push({
    w: 1.6,
    ev: () => ({
      id: "epidemia",
      titulo: "Fiebre de esporas",
      cuerpo: "Una plaga recorre las naves-hospital. Los biomateriales ayudarian. Los nanobots, mas.",
      opciones: [
        { id: "cuarentena", label: "Cuarentena estricta", hint: "-soldados, contiene" },
        { id: "ciencia", label: "Abrir laboratorios", hint: "Gasta rec, gana ciencia" },
        { id: "ignorar", label: "Seguir operando", hint: "La lealtad cae donde hay vida" },
      ],
    }),
  });

  if (studied.length) {
    const p = pick(rng, studied);
    pool.push({
      w: 1.8,
      ev: () => ({
        id: "descubrimiento",
        titulo: "Hallazgo en ${nombre}".replace("${nombre}", p.nombre),
        cuerpo: `Un equipo en ${p.nombre} reporta una lectura que no deberia existir.`,
        opciones: [
          { id: "publicar", label: "Publicar el hallazgo", hint: "+ciencia, +rep" },
          { id: "secretar", label: "Clasificarlo", hint: "+artefacto o exotico" },
          { id: "vender", label: "Venderlo a una liga", hint: "+rec, -ciencia" },
        ],
        planetId: p.id,
      }),
    });
  }

  if (nomads.length) {
    const p = pick(rng, nomads);
    pool.push({
      w: 1.5,
      ev: () => ({
        id: "migracion",
        titulo: "Arcas en movimiento",
        cuerpo: `${p.civ?.nombre} preparan el abandono de ${p.nombre}. Pueden irse, quedarse bajo salvoconducto, o ser retenidos.`,
        opciones: [
          { id: "dejar", label: "Dejarlos partir", hint: "El mundo queda vacio" },
          { id: "salvoconducto", label: "Ofrecer salvoconducto imperial", hint: "+influencia; volveran como aliados" },
          { id: "retener", label: "Retenerlos", hint: "Invasion de hecho" },
        ],
        planetId: p.id,
        civId: p.civ?.id,
      }),
    });
  }

  if (mind.length) {
    const p = pick(rng, mind);
    pool.push({
      w: 1.7,
      ev: () => ({
        id: "mente",
        titulo: "Eco planetario",
        cuerpo: `${p.nombre} susurra en los sensores. Tripulaciones suenan el mismo sueno.`,
        opciones: [
          { id: "escuchar", label: "Escuchar", hint: "+ciencia, riesgo de lealtad" },
          { id: "aislar", label: "Aislar el sistema", hint: "Seguro, -ciencia" },
          { id: "explotar", label: "Forzar la mente", hint: "Botin, hostilidad" },
        ],
        planetId: p.id,
      }),
    });
  }

  if (sacred.length && !j.guerraSanta) {
    const p = pick(rng, sacred);
    pool.push({
      w: 1.4,
      ev: () => ({
        id: "peregrinacion",
        titulo: "Peregrinos del umbral",
        cuerpo: `Naves civiles piden orbitar ${p.nombre} para un rito. Un bloqueo seria una afrenta.`,
        opciones: [
          { id: "permitir", label: "Permitir el rito", hint: "+influencia" },
          { id: "tasar", label: "Tasar la peregrinacion", hint: "+rec, -memoria mistica" },
          { id: "prohibir", label: "Prohibir", hint: "Paz policial, herida cultural" },
        ],
        planetId: p.id,
      }),
    });
  }

  if (factory.length) {
    const p = pick(rng, factory);
    pool.push({
      w: 1.3,
      ev: () => ({
        id: "forja",
        titulo: "La forja pide mineral",
        cuerpo: `${p.nombre} puede producir una escuadra extra este ciclo si se le alimenta.`,
        opciones: [
          { id: "alimentar", label: "Alimentar la forja", hint: "-rec, +naves" },
          { id: "nacionalizar", label: "Nacionalizar turnos", hint: "Si es tuyo: +naves. Si no: casus belli" },
          { id: "ignorar", label: "Ignorar", hint: "Nada" },
        ],
        planetId: p.id,
      }),
    });
  }

  if (tomb.length) {
    const p = pick(rng, tomb);
    pool.push({
      w: 1.4,
      ev: () => ({
        id: "tumba",
        titulo: "Algo responde bajo el hielo",
        cuerpo: `Las sondas en ${p.nombre} dejan de ser sondas. Hay un pulso.`,
        opciones: [
          { id: "excavar", label: "Excavar", hint: "Artefacto o despertar" },
          { id: "sello", label: "Sellar el mundo", hint: "Seguro, -ciencia" },
          { id: "culto", label: "Dejar que los misticos interpretan", hint: "+influencia, riesgo" },
        ],
        planetId: p.id,
      }),
    });
  }

  if (nexo.length) {
    const p = pick(rng, nexo);
    pool.push({
      w: 1.2,
      ev: () => ({
        id: "nexo",
        titulo: "Congestion en el nexo",
        cuerpo: `${p.nombre} no da abasto. Piratas o aduanas: hay que elegir.`,
        opciones: [
          { id: "aduana", label: "Instalar aduana", hint: "+rec si es tuyo" },
          { id: "escolta", label: "Escolta permanente", hint: "-naves, +lealtad" },
          { id: "dejar", label: "Dejar el caos", hint: "Piratas" },
        ],
        planetId: p.id,
      }),
    });
  }

  if (freeCivs.length >= 2) {
    const a = freeCivs[0]!;
    const b = freeCivs[1]!;
    pool.push({
      w: 1.5,
      ev: () => ({
        id: "guerra_civs",
        titulo: "Guerra entre mundos",
        cuerpo: `${a.civ?.nombre} y ${b.civ?.nombre} se declaran hostiles. El Imperio puede mediar, vender armas o elegir bando.`,
        opciones: [
          { id: "mediar", label: "Mediar", hint: "+influencia, -rec" },
          { id: "armas", label: "Vender armas a ambos", hint: "+rec, -rep" },
          { id: "bando", label: "Apoyar al mas debil", hint: "Alianza potencial" },
        ],
        planetId: a.id,
        planetBId: b.id,
      }),
    });
  }

  pool.push({
    w: 1.1,
    ev: () => ({
      id: "ia",
      titulo: "Una red pide voto",
      cuerpo: "Una inteligencia de archivo imperial reclama escaño. Los mundos ciberneticos observan.",
      opciones: [
        { id: "escaño", label: "Conceder escaño", hint: "+ciencia, mundos cyber +memoria" },
        { id: "jaula", label: "Enjaular la red", hint: "Seguro, -memoria cyber" },
        { id: "fusion", label: "Fusionarla a la corona", hint: "+IA tacita, riesgo de motin" },
      ],
    }),
  });

  pool.push({
    w: 1,
    ev: () => ({
      id: "terraform",
      titulo: "Accidente de terraforma",
      cuerpo: "Una estacion altera un clima. El mundo cambia. Alguien pagara el error.",
      opciones: [
        { id: "reparar", label: "Reparar", hint: "-rec, +lealtad" },
        { id: "aprovechar", label: "Aprovechar el nuevo bioma", hint: "+rec, -lealtad" },
        { id: "abandonar", label: "Abandonar el proyecto", hint: "Nada" },
      ],
      planetId: owned[0]?.id ?? sistemas[0]?.planetas[0]?.id,
    }),
  });

  if (j.senalDescubierta && !j.umbralEstudiado) {
    pool.push({
      w: 2.2,
      ev: () => ({
        id: "senal",
        titulo: "La nota del Velo",
        cuerpo: "La senal se aclara. No pide fe. Pide lectura.",
        opciones: [
          { id: "estudiar", label: "Priorizar el estudio", hint: "Hacia la victoria misterio" },
          { id: "ocultar", label: "Ocultar la senal", hint: "Paz, -ciencia" },
          { id: "difundir", label: "Difundirla", hint: "+rep, las mentes se agitan" },
        ],
      }),
    });
  }

  if (vengeful.length) {
    const p = pick(rng, vengeful);
    pool.push({
      w: 1.6,
      ev: () => ({
        id: "venganza",
        titulo: "Ecos de una traicion",
        cuerpo: `${p.civ?.nombre} no olvido lo ocurrido en ${p.nombre}. Se arman, y hablan con otras casas hostiles cerca de tu frontera.`,
        opciones: [
          { id: "enmendar", label: "Enviar una ofrenda de paz", hint: "-influencia, calma parcial" },
          { id: "vigilar", label: "Reforzar la frontera cercana", hint: "-rec, te preparas para su ataque" },
          { id: "ignorar", label: "Ignorar la amenaza", hint: "Su militarismo crece sin freno" },
        ],
        planetId: p.id,
        civId: p.civ?.id,
      }),
    });
  }

  if (grateful.length) {
    const p = pick(rng, grateful);
    pool.push({
      w: 1.3,
      ev: () => ({
        id: "gratitud",
        titulo: "La fe no olvida",
        cuerpo: `${p.civ?.nombre} recuerda tu gesto en ${p.nombre}. Sus sacerdotes piden audiencia: quieren devolver el favor.`,
        opciones: [
          { id: "conocimiento", label: "Aceptar su archivo sagrado", hint: "+ciencia" },
          { id: "recursos", label: "Aceptar sus ofrendas", hint: "+rec" },
          { id: "vinculo", label: "Pedir solo su palabra", hint: "+memoria, +influencia" },
        ],
        planetId: p.id,
        civId: p.civ?.id,
      }),
    });
  }

  if (j.guerraSanta && angryMystics.length >= 2) {
    pool.push({
      w: 2,
      ev: () => ({
        id: "coalicion",
        titulo: "La coalicion del Velo profanado",
        cuerpo: "Las casas misticas que aun te recuerdan como quien profano lo sagrado se han encontrado entre si. Hablan de un frente comun.",
        opciones: [
          { id: "gesto", label: "Reconstruir un santuario en otro mundo", hint: "-rec, -influencia; algunas se calman" },
          { id: "ignorar", label: "No hacer nada", hint: "La coalicion se consolida" },
          { id: "desafiar", label: "Declarar que no temes a sus dioses", hint: "+rep militarista, todas se endurecen" },
        ],
      }),
    });
  }

  let total = 0;
  for (const c of pool) total += c.w;
  if (!total) return null;
  let r = rng() * total;
  for (const c of pool) {
    r -= c.w;
    if (r <= 0) return c.ev();
  }
  return pool[0]!.ev();
}

export function resolveEvent(
  rng: Rng,
  ev: PendingEvent,
  optionId: string,
  j: Jugador,
  sistemas: Sistema[],
): EventResolution {
  const p = planetOf(sistemas, ev.planetId);
  const msgs: string[] = [];
  const add = (s: string) => msgs.push(s);
  const pay = (n: number) => {
    j.rec = Math.max(0, j.rec + n);
  };

  const rememberCiv = (delta: number, hecho: Parameters<typeof remember>[2]) => {
    if (p?.civ) remember(p.civ, delta, hecho);
  };

  switch (ev.id) {
    case "refugio": {
      if (optionId === "aceptar") {
        j.influencia += 8;
        j.sold = Math.max(0, j.sold - 400);
        pay(-200);
        rememberCiv(18, "refugio");
        if (p) p.lealtad = Math.min(100, p.lealtad + 6);
        add("Aceptas a los refugiados. El Imperio se hace mas pesado y mas recordado.");
      } else if (optionId === "vender") {
        pay(900);
        j.rep = Math.max(0, j.rep - 8);
        rememberCiv(-30, "traicion");
        add("Los vendes como colonos. El rec llega. La fama, tambien.");
      } else if (optionId === "entregar") {
        j.rep = Math.min(100, j.rep + 4);
        j.influencia = Math.max(0, j.influencia - 10);
        rememberCiv(-40, "traicion");
        add("Los entregas. Los militaristas asienten. Nadie mas.");
      } else {
        add("La senal se apaga. Alguien lo anotara.");
        rememberCiv(-6, "traicion");
      }
      break;
    }
    case "motin": {
      if (!p) break;
      if (optionId === "autonomia") {
        p.lealtad = Math.min(100, p.lealtad + 18);
        p.unrest = "";
        j.influencia += 4;
        add(`${p.nombre} recibe estatuto. El tributo bajara, la bandera no se ira.`);
      } else if (optionId === "reprimir") {
        j.sold = Math.max(0, j.sold - 2500);
        p.lealtad = Math.max(0, p.lealtad - 8);
        p.unrest = p.lealtad < 20 ? "sabotaje" : "protestas";
        j.rep = Math.max(0, j.rep - 4);
        add("La tropa entra. Las calles callan. Las paredes no.");
      } else {
        j.influencia += 6;
        p.lealtad = Math.min(100, p.lealtad + 8);
        add("Mediadores. Tiempo comprado, no lealtad.");
      }
      break;
    }
    case "ruta": {
      if (optionId === "abrir") {
        pay(600);
        j.influencia += 6;
        j.rutas += 1;
        rememberCiv(14, "comercio");
        add("La ruta se abre. Los peajes empiezan a contar cada ciclo.");
      } else if (optionId === "monopolio") {
        pay(1400);
        if (p) p.lealtad = Math.max(0, p.lealtad - 12);
        rememberCiv(-8, "comercio");
        add("Monopolio imperial. El rec sube. El mercado no olvida.");
      } else add("Rechazas. Las naves mercantes buscan otro sol.");
      break;
    }
    case "piratas": {
      if (optionId === "cazar") {
        const loss = j.techs.includes("escudos") ? 1 : 2;
        j.flota = Math.max(1, j.flota - loss);
        j.rep = Math.min(100, j.rep + 6);
        pay(400);
        add(`Cazas a los lobos. Pierdes ${loss} naves. La ruta respira.`);
      } else if (optionId === "pagar") {
        pay(-700);
        add("Pagas. Barato frente a un convoy perdido.");
      } else {
        pay(-1100);
        for (const s of sistemas) for (const pl of s.planetas) if (pl.estado === "colonia") pl.lealtad = Math.max(0, pl.lealtad - 4);
        add("Los piratas se sirven. Las colonias lo notan.");
      }
      break;
    }
    case "epidemia": {
      const nano = j.techs.includes("nanobots");
      if (optionId === "cuarentena") {
        j.sold = Math.max(0, j.sold - (nano ? 800 : 4000));
        add("Cuarentena. El contagio se corta con nombres.");
      } else if (optionId === "ciencia") {
        pay(-500);
        j.ciencia += nano ? 18 : 10;
        add("Los laboratorios se encienden. La fiebre enseña.");
      } else {
        for (const s of sistemas) for (const pl of s.planetas) if (pl.vida && pl.estado) pl.lealtad = Math.max(0, pl.lealtad - (nano ? 2 : 8));
        add("Sigues operando. La lealtad tose.");
      }
      break;
    }
    case "descubrimiento": {
      if (optionId === "publicar") {
        j.ciencia += 12;
        j.rep = Math.min(100, j.rep + 4);
        add("Publicas. Las academias celebran.");
      } else if (optionId === "secretar") {
        if (p?.recursos.oculto && !p.recursos.oculto.revelado) {
          p.recursos.oculto.revelado = true;
          add(`Clasificado: ${RESOURCE_META[p.recursos.oculto.id].nombre} bajo ${p.nombre}.`);
          if (p.recursos.oculto.id === "artefactos") j.artefactos += 1;
        } else {
          j.artefactos += chance(rng, 0.4) ? 1 : 0;
          j.ciencia += 6;
          add("Lo archivas. Algo queda en la caja.");
        }
      } else {
        pay(1600);
        j.ciencia = Math.max(0, j.ciencia - 4);
        add("Una liga paga. El archivo se adelgaza.");
      }
      break;
    }
    case "migracion": {
      if (!p?.civ) break;
      if (optionId === "dejar") {
        add(`${p.civ.nombre} abandonan ${p.nombre}. El mundo queda a la sonda.`);
        p.civ.migrado = true;
        p.civ = null;
        p.vida = p.tipo === "Selvatico" || p.tipo === "Oceanico";
      } else if (optionId === "salvoconducto") {
        j.influencia += 10;
        rememberCiv(16, "ayuda");
        const civ = p.civ;
        civ.migrado = true;
        j.favorNomada = { civ, turno: j.turno + 2 + Math.floor(rng() * 4) };
        add("Salvoconducto. Volveran. Lo recuerdan como deuda, no como huida.");
        p.civ = null;
        p.vida = p.tipo === "Selvatico" || p.tipo === "Oceanico";
      } else {
        grantEstado(j, p, "invadido");
        p.lealtad = 22;
        rememberCiv(-25, "invasion");
        add("Los retienes. Es una invasion con otro nombre.");
      }
      break;
    }
    case "mente": {
      if (optionId === "escuchar") {
        j.ciencia += 16;
        if (p) p.anomalia = true;
        for (const s of sistemas) for (const pl of s.planetas) if (pl.estado && chance(rng, 0.25)) pl.lealtad = Math.max(0, pl.lealtad - 5);
        add("Escuchas. Aprendes. Alguien mas tambien escucha, dentro de tus mundos.");
      } else if (optionId === "aislar") {
        j.ciencia = Math.max(0, j.ciencia - 4);
        add("Aislas el sistema. Los suenos cesan.");
      } else {
        pay(800);
        if (p?.civ) remember(p.civ, -40, "invasion");
        add("Fuerzas la mente. El botin llega. La consciencia no perdonara.");
      }
      break;
    }
    case "peregrinacion": {
      if (optionId === "permitir") {
        j.influencia += 12;
        rememberCiv(10, "ayuda");
        add("El rito se cumple. Las teocracias anotan tu nombre en el lado correcto.");
      } else if (optionId === "tasar") {
        pay(700);
        rememberCiv(-12, "comercio");
        add("Tasas lo sagrado. El rec es limpio. La memoria, no.");
      } else {
        j.rep = Math.max(0, j.rep - 6);
        rememberCiv(-18, "traicion");
        add("Prohibes. Orden en orbita, herida en el mito.");
      }
      break;
    }
    case "forja": {
      if (optionId === "alimentar") {
        pay(-900);
        j.flota += 2;
        add("La forja escupe dos quillas.");
      } else if (optionId === "nacionalizar") {
        if (p && (p.estado === "anexado" || p.estado === "controlado" || p.estado === "colonia" || p.esCapital)) {
          j.flota += 3;
          add("Nacionalizas turnos. Tres naves.");
        } else {
          if (p?.civ) remember(p.civ, -20, "invasion");
          j.rep = Math.max(0, j.rep - 5);
          add("Intentas nacionalizar lo que no es tuyo. Casus belli.");
        }
      } else add("La forja sigue ajenos ritmos.");
      break;
    }
    case "tumba": {
      if (optionId === "excavar") {
        if (chance(rng, 0.55)) {
          j.artefactos += 1;
          j.ciencia += 8;
          if (p?.recursos.oculto) p.recursos.oculto.revelado = true;
          add("Un sello cede. Un artefacto cabe en la palma y no deberia.");
        } else {
          if (p) {
            p.vida = true;
            p.anomalia = true;
            p.superTipo = p.superTipo || "antiguo";
          }
          add("Despiertas algo. El silencio se acaba.");
        }
      } else if (optionId === "sello") {
        j.ciencia = Math.max(0, j.ciencia - 3);
        add("Sellas. El pulso queda bajo llave.");
      } else {
        j.influencia += 8;
        if (chance(rng, 0.3)) j.artefactos += 1;
        add("Los misticos interpretan. A veces aciertan.");
      }
      break;
    }
    case "nexo": {
      if (optionId === "aduana") {
        pay(p && p.estado ? 900 : 200);
        add("Aduana. El peaje encuentra dueño.");
      } else if (optionId === "escolta") {
        j.flota = Math.max(1, j.flota - 1);
        if (p) p.lealtad = Math.min(100, p.lealtad + 8);
        add("Una nave se queda. El nexo respira.");
      } else {
        pay(-600);
        add("El caos se sirve solo.");
      }
      break;
    }
    case "guerra_civs": {
      const a = p;
      const b = planetOf(sistemas, ev.planetBId);
      if (optionId === "mediar") {
        pay(-400);
        j.influencia += 14;
        if (a?.civ) remember(a.civ, 10, "ayuda");
        if (b?.civ) remember(b.civ, 10, "ayuda");
        add("Medias. Nadie gana la guerra. El Imperio gana la mesa.");
      } else if (optionId === "armas") {
        pay(1600);
        j.rep = Math.max(0, j.rep - 10);
        add("Vendes a ambos. El rec es honesto. Tu nombre, no.");
      } else {
        const weak = (a?.civ?.tech ?? 9) <= (b?.civ?.tech ?? 9) ? a : b;
        if (weak?.civ) remember(weak.civ, 22, "ayuda");
        add(`Apoyas a ${weak?.civ?.nombre ?? "el mas debil"}. Recuerdan.`);
      }
      break;
    }
    case "ia": {
      const cybers = sistemas.flatMap((s) => s.planetas.filter((pl) => pl.civ?.rasgos.includes("cibernetica")));
      if (optionId === "escaño") {
        j.ciencia += 14;
        for (const pl of cybers) if (pl.civ) remember(pl.civ, 12, "ayuda");
        add("La red vota. Los mundos maquina inclinan la cabeza.");
      } else if (optionId === "jaula") {
        for (const pl of cybers) if (pl.civ) remember(pl.civ, -16, "traicion");
        add("Enjaulas la red. Duerme. Los ciberneticos no.");
      } else {
        if (!j.techs.includes("ia_tactica")) j.ciencia += 10;
        j.rep = Math.max(0, j.rep - 4);
        add("Fusionas la red a la corona. Eficaz. Intimo. Irreversible.");
      }
      break;
    }
    case "terraform": {
      if (p) {
        if (optionId === "reparar") {
          pay(-600);
          p.lealtad = Math.min(100, p.lealtad + 10);
          add(`Reparas el clima de ${p.nombre}.`);
        } else if (optionId === "aprovechar") {
          pay(800);
          p.lealtad = Math.max(0, p.lealtad - 10);
          p.dna.riqueza = Math.min(100, p.dna.riqueza + 6);
          add("El nuevo bioma se explota. El vecindario no aplaude.");
        } else add("Abandonas el proyecto. El clima se acomoda solo.");
      }
      break;
    }
    case "senal": {
      if (optionId === "estudiar") {
        j.ciencia += 20;
        add("Priorizas el Velo. Las academias giran hacia el borde.");
      } else if (optionId === "ocultar") {
        j.ciencia = Math.max(0, j.ciencia - 8);
        add("Ocultas la nota. La galaxia duerme un poco mas.");
      } else {
        j.rep = Math.min(100, j.rep + 8);
        for (const s of sistemas) for (const pl of s.planetas) if (pl.superTipo === "mente") pl.anomalia = true;
        add("Difundes. Las mentes se agitan.");
      }
      break;
    }
    case "venganza": {
      if (!p?.civ) break;
      if (optionId === "enmendar") {
        j.influencia = Math.max(0, j.influencia - 10);
        remember(p.civ, 12, "venganza");
        add(`${p.civ.nombre} acepta el gesto, aunque no olvida. La ira se enfria un poco.`);
      } else if (optionId === "vigilar") {
        pay(-700);
        p.civ.militarismo = Math.min(100, p.civ.militarismo + 5);
        remember(p.civ, 0, "venganza");
        add(`Refuerzas la frontera. ${p.civ.nombre} sigue armandose, pero no te tomara por sorpresa.`);
      } else {
        p.civ.militarismo = Math.min(100, p.civ.militarismo + 20);
        remember(p.civ, -10, "venganza");
        p.civ.actitud = "hostil";
        add(`Ignoras la amenaza. ${p.civ.nombre} se arma abiertamente contra ti.`);
      }
      break;
    }
    case "gratitud": {
      if (!p?.civ) break;
      if (optionId === "conocimiento") {
        j.ciencia += 14;
        remember(p.civ, 4, "gratitud");
        add(`${p.civ.nombre} abre su archivo sagrado. El conocimiento tiene precio, pero hoy es un regalo.`);
      } else if (optionId === "recursos") {
        pay(1100);
        remember(p.civ, 4, "gratitud");
        add("Sus ofrendas llenan las bodegas imperiales.");
      } else {
        j.influencia += 14;
        remember(p.civ, 15, "gratitud");
        add(`Pides solo su palabra. ${p.civ.nombre} la da — y la memoria vale mas que cualquier bodega.`);
      }
      break;
    }
    case "coalicion": {
      const mystics = sistemas.flatMap((s) => s.planetas.filter((pl) => pl.civ?.rasgos.includes("mistica")));
      if (optionId === "gesto") {
        pay(-1200);
        j.influencia = Math.max(0, j.influencia - 8);
        for (const pl of mystics) if (pl.civ) remember(pl.civ, 10, "coalicion");
        add("Levantas un santuario nuevo en tierra neutral. No borra lo hecho, pero algunas casas bajan la guardia.");
      } else if (optionId === "ignorar") {
        for (const pl of mystics) if (pl.civ) remember(pl.civ, -5, "coalicion");
        add("No respondes. La coalicion mistica se consolida sin oposicion.");
      } else {
        j.rep = Math.min(100, j.rep + 6);
        for (const pl of mystics) if (pl.civ) remember(pl.civ, -15, "coalicion");
        add("Declaras que no temes a sus dioses. Cada casa mistica de la galaxia lo recuerda.");
      }
      break;
    }
    default: {
      add("El ciclo sigue.");
    }
  }

  void stripOwnership;
  const log = msgs[0] ?? "El ciclo sigue.";
  const color: CombatResult["color"] =
    optionId === "vender" || optionId === "reprimir" || optionId === "explotar" ? "orange" : "cyan";
  return { mensajes: msgs, color, log };
}

export function scanDiscovery(sys: Sistema): import("./types").DiscoveryBeat | null {
  const rare = sys.planetas.find((p) => (p.dna?.rareza ?? 0) >= 78);
  const superP = sys.planetas.find((p) => p.superTipo);
  const civ = sys.planetas.find((p) => p.civ && (p.civ.tech >= 8 || p.superTipo === "antiguo"));
  const ruin = sys.planetas.find((p) => p.ruinas);
  const anom = sys.planetas.find((p) => p.anomalia);
  if (superP) {
    return {
      kind: "super",
      titulo: "Lectura que no cierra",
      cuerpo: `${sys.nombre} no se comporta como un sistema ordinario. Hay un mundo que distorsiona las sondas. Hay que estudiarlo.`,
      planetId: superP.id,
      systemId: sys.id,
    };
  }
  if (civ) {
    return {
      kind: "civilizacion",
      titulo: "Senales inteligentes",
      cuerpo: `En ${sys.nombre} hay trafico que no es ruido estelar. Alguien construye, nombra y espera.`,
      planetId: civ.id,
      systemId: sys.id,
    };
  }
  if (rare) {
    return {
      kind: "raro",
      titulo: "Un mundo fuera de catalogo",
      cuerpo: `Las curvas de ${sys.nombre} no coinciden con ningun tipo habitual. Vale la pena una sonda larga.`,
      planetId: rare.id,
      systemId: sys.id,
    };
  }
  if (anom) {
    return {
      kind: "anomalia",
      titulo: "Anomalia",
      cuerpo: `Una frecuencia en ${sys.nombre} no deberia existir. Los sensores piden una segunda pasada.`,
      planetId: anom.id,
      systemId: sys.id,
    };
  }
  if (ruin) {
    return {
      kind: "ruina",
      titulo: "Ecos de una era anterior",
      cuerpo: `${sys.nombre} esta habitado por silencio. Hay geometria que nadie mantiene.`,
      planetId: ruin.id,
      systemId: sys.id,
    };
  }
  if (sys.abandonado) {
    return {
      kind: "ruina",
      titulo: "Sistema abandonado",
      cuerpo: `${sys.nombre} no responde. Quien vivio aqui se fue... o fue apagado.`,
      systemId: sys.id,
    };
  }
  return null;
}

