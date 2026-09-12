import { GOV_LABEL, KNOWLEDGE_LABEL, ORIGIN_LABEL, RESOURCE_META } from "./content";
import type { Attitude, Civilizacion, Knowledge, Planeta, UnrestStage } from "./types";

const K_ORDER: Knowledge[] = ["desconocido", "detectado", "explorado", "estudiado", "conocido"];

export function knowledgeAtLeast(p: Planeta, level: Knowledge): boolean {
  return K_ORDER.indexOf(p.conocimiento) >= K_ORDER.indexOf(level);
}

export function fogName(p: Planeta): string {
  return p.nombre || p.catalogo;
}


export function whyImportant(p: Planeta): string {
  if (p.esCapital) return "Corona del Imperio. Si cae, todo lo demas es rumor.";
  if (p.superTipo === "fortaleza") return "Nudo militar del sistema. Quien lo posee dispara primero.";
  if (p.superTipo === "mente") return "Distorsiona sensores y puede doblar la lealtad de mundos vecinos.";
  if (p.superTipo === "fabrica") return "Forja flotas. Convertirlo en hub cambia la economia regional.";
  if (p.superTipo === "sagrado") return "Santuario. Destruirlo no es una batalla: es una herejia galactica.";
  if (p.superTipo === "antiguo") return "No cabe en las reglas. Estudiarlo abre el misterio del Velo.";
  if (p.superTipo === "nexo") return "Cruce de rutas. Protegido rinde; abandonado atrae piratas.";
  if (p.superTipo === "tumba") return "Mundo muerto. El silencio esconde artefactos o un despertar.";
  if (p.dna.rareza >= 70) return "Mundo raro: su rareza no es cosmética, cambia eventos y botin.";
  if (p.dna.valorEstrategico >= 75) return "Posicion o riqueza que altera el tablero del sistema.";
  if (p.civ?.rasgos.includes("comerciante") && p.dna.riqueza >= 60) return "Posible centro comercial si se pacta, no si se saquea.";
  if (p.dna.potencialCientifico >= 70) return "Laboratorio natural. La ciencia cambia la partida aqui.";
  if (p.dna.potencialColonial >= 75) return "Frontera fertil: colonizarlo vale la inversion.";
  if (p.dna.peligrosidad >= 70) return "Peligroso. La ocupacion sangra lealtad y naves.";
  return "Un mundo mas... hasta que deje de serlo.";
}

export function militarismoTexto(n: number): string {
  if (n >= 80) return "Sociedad altamente militarizada. La diplomacia sera dificil y cualquier ocupacion prolongada puede provocar resistencia armada.";
  if (n >= 55) return "Cultura de milicia. Respetan la fuerza y desprecian la debilidad.";
  if (n >= 30) return "Defensa profesional, no expansionista. Se puede negociar si no se les humilla.";
  return "Poco militarizados. Una invasion es facil; una alianza, mas barata todavia.";
}

export function felicidadTexto(n: number): string {
  if (n >= 75) return "Prosperos. Aceptan tratados y resisten peor las ocupaciones brutales.";
  if (n >= 45) return "Estables. El animo depende de lo que haga el Imperio manana.";
  return "Descontentos. Cualquier tributo extra o epidemia enciende protestas.";
}

export function techTexto(n: number): string {
  if (n >= 12) return "Tecnologia anterior a este universo. Las reglas normales no aplican.";
  if (n >= 8) return "Civilizacion orbital madura. Invadir duele. Comerciar ciencia puede valer mas que una flota.";
  if (n >= 5) return "Industrial. Ni indefensos ni hegemonicos.";
  return "Primitivos o emergentes. Civilizarlos o colonizarlos es viable.";
}

export function lealtadTexto(n: number, unrest: UnrestStage): string {
  if (unrest === "independencia" || unrest === "guerra_civil") return "El mundo ya no es tuyo en los hechos. Solo falta el decreto.";
  if (unrest === "secesion") return "Hablan de bandera propia. Un centro de control puede retrasarlo; no comprarlo.";
  if (unrest === "huelgas") return "La produccion esta parada. El tributo no llega.";
  if (unrest === "sabotaje") return "Celdas hostiles dañan edificios y rutas.";
  if (unrest === "protestas") return "Calles llenas, tributo menguante. Aun se puede revertir.";
  if (n >= 70) return "Integrados. El tiempo juega a favor de la corona.";
  if (n >= 40) return "Obedecen. No aman.";
  if (n >= 20) return "Grieta visible. Bajo 12, la secesion deja de ser metafora.";
  return "Al borde. Una chispa basta.";
}

export function habTexto(n: number): string {
  if (n >= 75) return "Habitable con holgura. La colonia arraiga.";
  if (n >= 40) return "Habitable con apoyo. Requiere inversion.";
  if (n >= 15) return "Hostil. Colonizar es un acto politico, no agricola.";
  return "Casi inhabitable. Solo vale por lo que esconde.";
}

export function peligroTexto(n: number): string {
  if (n >= 70) return "Ambiente letal o sociedad armada. Cada turno de ocupacion cobra.";
  if (n >= 40) return "Riesgo serio. No es un mundo de recreo.";
  return "Relativamente calmo.";
}

export function actitudTexto(a: Attitude): string {
  switch (a) {
    case "hostil":
      return "Nos consideran una amenaza. La diplomacia exige fuerza o un milagro.";
    case "desconfiado":
      return "No cierran la puerta, pero cuentan las naves.";
    case "temeroso":
      return "Ceden por miedo. El tributo llega; la lealtad no.";
    case "neutral":
      return "Esperan a ver que clase de Imperio somos.";
    case "interesado":
      return "Quieren algo: ruta, archivo o proteccion.";
    case "amigable":
      return "Dispuestos a firmar. No confundir con sumision.";
    case "devoto":
      return "Leen al Imperio como presagio. Un sacrilegio los volvera cruzados.";
    default:
      return "";
  }
}

export function wantsTexto(civ: Civilizacion | null): string {
  if (!civ) return "Sin interlocutor. El mundo responde a sondas, no a tratados.";
  if (civ.rasgos.includes("comerciante")) return "Quieren acceso a una ruta imperial y peajes justos.";
  if (civ.rasgos.includes("cientifica")) return "Quieren archivo, intercambio y que no se les robe el cielo.";
  if (civ.rasgos.includes("militarista")) return "Quieren que demuestres fuerza... o que te vayas.";
  if (civ.rasgos.includes("mistica")) return "Quieren que se respete lo sagrado y se interprete la anomalia, no que se extraiga.";
  if (civ.rasgos.includes("nomada")) return "Quieren derecho de paso. Encerrarlos es perderlos.";
  if (civ.rasgos.includes("cibernetica")) return "Quieren protocolos, no sermones. Una IA imperial los atrae o los espanta.";
  if (civ.rasgos.includes("pacifista")) return "Quieren un tratado de no agresion y no ver orbitas en llamas.";
  return "Quieren no ser una estadistica.";
}

export function resourceLine(p: Planeta, known: boolean): string {
  if (!known) return "Lecturas incompletas. Hay que estudiar el mundo.";
  const a = RESOURCE_META[p.recursos.primario.id];
  const b = RESOURCE_META[p.recursos.secundario.id];
  const hid = p.recursos.oculto;
  const extra =
    hid && hid.revelado
      ? ` Oculto revelado: ${RESOURCE_META[hid.id].nombre}.`
      : hid && !hid.revelado
        ? " Hay lecturas residuales: un recurso no identificado."
        : "";
  return `${a.nombre} (principal) · ${b.nombre} (secundario). ${a.funcion}${extra}`;
}

export function civHeadline(civ: Civilizacion): string {
  return `${civ.nombre} · ${GOV_LABEL[civ.cultura.gobierno]} · ${civ.cultura.nombre}`;
}

export function knowledgeHint(p: Planeta): string {
  return `${KNOWLEDGE_LABEL[p.conocimiento]} · ${ORIGIN_LABEL[p.nameOrigin]}`;
}

export function unrestLabel(u: UnrestStage): string {
  switch (u) {
    case "protestas":
      return "Protestas";
    case "sabotaje":
      return "Sabotaje";
    case "huelgas":
      return "Huelgas";
    case "secesion":
      return "Secesion";
    case "guerra_civil":
      return "Guerra civil";
    case "independencia":
      return "Independencia";
    default:
      return "Estable";
  }
}
