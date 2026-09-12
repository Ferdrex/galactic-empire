import { LOGROS } from "./content";
import { poderImperial, totalPlanetas } from "./sim";
import type { Jugador, VictoriaTipo } from "./types";

const VICTORY_LINE: Record<Exclude<VictoriaTipo, "">, string> = {
  conquista: "Quince mundos juraron tu corona por la fuerza de las armas.",
  diplomacia: "Una red de alianzas te corono sin una sola orbita en llamas.",
  ciencia: "El Imperio comprendio antes de conquistar, y eso basto.",
  economia: "Los peajes sostuvieron la corona; nadie disparo, todos pagaron.",
  misterio: "Leiste la nota. El Velo dejo de ser un rumor.",
};

export interface Chronicle {
  titulo: string;
  resumen: string;
  cifras: { label: string; value: string }[];
  hitos: string[];
  logros: { nombre: string; desc: string }[];
}

/**
 * Pulls the whole chronicle from data the game already tracks — logEventos, logros,
 * ownership lists — nothing new to maintain. "Hitos" dedupes and caps at 6 so the export
 * reads as highlights, not a raw event dump.
 */
export function buildChronicle(j: Jugador): Chronicle {
  const estado = j.victoria ? "victoria" : j.derrota ? "derrota" : "en_marcha";
  const titulo =
    estado === "victoria" ? "Cronica de un Emperador" : estado === "derrota" ? "Cronica de una Caida" : "Cronica en marcha";

  const resumen =
    estado === "victoria" && j.victoriaTipo
      ? VICTORY_LINE[j.victoriaTipo as Exclude<VictoriaTipo, "">]
      : estado === "derrota"
        ? "El Trono se apago. Sin corona, sin temor, sin mapa."
        : `Turno ${j.turno}. El Imperio aun escribe su propia historia.`;

  const cifras = [
    { label: "Turno", value: String(j.turno) },
    { label: "Mundos", value: String(totalPlanetas(j)) },
    { label: "Poder", value: String(Math.round(poderImperial(j))) },
    { label: "Aliados", value: String(j.aliados.length) },
    { label: "Anexados", value: String(j.anexados.length) },
    { label: "Invasiones", value: String(j.invasiones.length) },
    { label: "Mundos destruidos", value: String(j.destruidos) },
    { label: "Tecnologias", value: String(j.techs.length) },
  ];

  const hitos = Array.from(new Set(j.logEventos)).slice(0, 6);

  const logros = LOGROS.filter((l) => j.logros.includes(l.id)).map((l) => ({ nombre: l.nombre, desc: l.desc }));

  return { titulo, resumen, cifras, hitos, logros };
}
