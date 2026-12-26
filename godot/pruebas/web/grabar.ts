/**
 * Juega partidas al azar en la versión web y guarda cada decisión con la huella
 * del estado resultante. godot/pruebas/comprobar_reglas.gd las repite en Godot.
 *
 * Desde la raíz del repositorio (con las dependencias web instaladas):
 *   node --experimental-strip-types --import ./scripts/ts-bare-register.mjs \
 *     godot/pruebas/web/grabar.ts godot/pruebas/partidas/partidas.json [partidas] [pasos] [primera]
 *
 * Con DETALLE=partida:paso imprime el estado completo de ese paso, sin grabar.
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { buildChronicle } from "../../../src/game/chronicle.ts";
import { accionesDisponibles, estimarAccion } from "../../../src/game/combat.ts";
import { BUILDINGS, NAVE_OPTS, SOLD_OPTS, TECHS } from "../../../src/game/content.ts";
import { EDICT_IDS } from "../../../src/game/edicts.ts";
import { mulberry32 } from "../../../src/game/rng.ts";
import { planetOwned } from "../../../src/game/sim-core.ts";
import { exploreCost, objetivoTexto, poderImperial, techCost } from "../../../src/game/sim.ts";
import { useGame } from "../../../src/game/store.ts";
import type { Accion, Dificultad, EdictId } from "../../../src/game/types.ts";

type Orden = [string, ...(string | number)[]];

const DIFICULTADES: Dificultad[] = ["pacifista", "equilibrado", "tirano"];
const ACCIONES: Accion[] = [
  "estudiar", "congeniar", "invadir", "controlar", "destruir", "anexar", "civilizar", "colonizar", "comerciar", "liberar",
];
const VENTAJAS: Orden[] = [
  ["dar", "rec", 60000], ["dar", "rec", 60000], ["dar", "flota", 60], ["dar", "sold", 200000], ["dar", "influencia", 80],
  ["dar", "ciencia", 70], ["dar", "rep", 95], ["dar", "rep", 5], ["dar", "artefactos", 5], ["dar", "guerraSanta", 1],
];
/** Datos que solo usa la interfaz web. */
const OMITIR = new Set(["modoRendimiento", "civId"]);

/** Texto único para cada estado; comprobar_reglas.gd lo construye igual. */
function canonico(v: unknown): string {
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : `~${Math.floor(v * 1e6 + 0.5)}`;
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "boolean") return v ? "si" : "no";
  if (Array.isArray(v)) return `[${v.map(canonico).join(",")}]`;
  if (v === null || v === undefined) return "nada";
  const o = v as Record<string, unknown>;
  const claves = Object.keys(o).filter((k) => !OMITIR.has(k) && o[k] !== null && o[k] !== undefined);
  return `{${claves.sort().map((k) => `${k}:${canonico(o[k])}`).join(",")}}`;
}

function estado() {
  const s = useGame.getState();
  const j = s.jugador;
  const cronica = buildChronicle(j);
  return {
    jugador: j,
    sistemas: s.sistemas,
    sistema: s.sistema.id,
    seleccion: s.selectedIndex,
    resultado: s.lastResult,
    informe: s.turnReport,
    mundos: s.sistema.planetas.map((p) => ({
      disponibles: accionesDisponibles(p),
      pronosticos: ACCIONES.map((a) => ({ disabled: false, ...estimarAccion(a, p, j) })),
    })),
    explorar: exploreCost(j, s.sistemas.length, s.sistemas),
    tecnologias: TECHS.map((t) => techCost(j, t.costo, s.sistemas)),
    poder: poderImperial(j),
    objetivo: objetivoTexto(j, s.sistemas),
    cronica: {
      ...cronica,
      cifras: cronica.cifras.map((c) => [c.label, c.value]),
      logros: cronica.logros.map((l) => l.nombre),
    },
  };
}

function ejecutar([orden, a, b]: Orden) {
  const s = useGame.getState();
  switch (orden) {
    case "elegir": s.selectPlanet(a as number); break;
    case "explorar": s.explore(); break;
    case "viajar": s.travel(a as string); break;
    case "actuar": s.doAction(a as Accion); break;
    case "naves": s.buyShips(...(NAVE_OPTS[a as number] as [number, number])); break;
    case "soldados": s.buySoldiers(...(SOLD_OPTS[a as number] as [number, number])); break;
    case "investigar": s.research(a as never); break;
    case "promulgar": s.enactEdict(a as EdictId); break;
    case "construir": s.build(a as never); break;
    case "turno": s.nextTurn(); break;
    case "resolver": s.resolveEvent(a as string); break;
    case "cerrar_hallazgo": s.dismissDiscovery(); break;
    case "seguir": {
      const j = s.jugador;
      const vistas = j.victoriasVistas.includes(j.victoriaTipo) ? j.victoriasVistas : [...j.victoriasVistas, j.victoriaTipo];
      useGame.setState({ jugador: { ...j, victoria: false, victoriasVistas: vistas } });
      break;
    }
    // Ventaja de prueba, para llegar a situaciones que el azar no alcanza.
    case "dar": useGame.setState({ jugador: { ...s.jugador, [a as string]: b } }); break;
  }
  if (useGame.getState().cinematic) useGame.getState().finishCinematic();
}

function decidir(azar: () => number, ventajas: boolean): Orden {
  const s = useGame.getState();
  const j = s.jugador;
  const uno = <T>(lista: readonly T[]): T => lista[Math.floor(azar() * lista.length)]!;
  if (j.victoria && azar() < 0.5) return ["seguir"];
  if (j.pendingEvent && azar() < 0.85) return ["resolver", uno(j.pendingEvent.opciones).id];
  if (j.discovery && azar() < 0.5) return ["cerrar_hallazgo"];
  if (ventajas && j.acciones < 1 && azar() < 0.5) return ["dar", "acciones", 9];
  if (ventajas && azar() < 0.08) return uno(VENTAJAS);
  const r = azar();
  if (r < 0.2) return ["turno"];
  if (r < 0.27) return ["explorar"];
  if (r < 0.31) return ["viajar", uno(s.sistemas).id];
  if (r < 0.35) return ["naves", Math.floor(azar() * 3)];
  if (r < 0.38) return ["soldados", Math.floor(azar() * 3)];
  if (r < 0.42) return ["investigar", uno(TECHS).id];
  if (r < 0.44) return ["promulgar", uno(EDICT_IDS)];
  if (r < 0.5) return ["construir", uno(BUILDINGS).id];
  if (r < 0.7 || s.selectedIndex < 0) return ["elegir", Math.floor(azar() * (s.sistema.planetas.length + 0.2))];
  const p = s.sistema.planetas[s.selectedIndex]!;
  const ofrecidas = accionesDisponibles(p).filter((x) => x.id !== "destruir" || azar() < 0.15);
  if (azar() < 0.08 || !ofrecidas.length) return ["actuar", uno(ACCIONES)];
  return ["actuar", uno(ofrecidas).id];
}

/** Partida que se expande y construye sin parar, para llegar a las victorias que el azar no alcanza. */
function expandirse(azar: () => number): Orden {
  const s = useGame.getState();
  const j = s.jugador;
  const uno = <T>(lista: readonly T[]): T => lista[Math.floor(azar() * lista.length)]!;
  if (j.pendingEvent) return ["resolver", uno(j.pendingEvent.opciones).id];
  if (j.victoria) return ["seguir"];
  if (azar() < 0.08) return ["turno"];
  if (j.acciones < 1) return ["dar", "acciones", 9];
  if (j.flota < 60) return ["dar", "flota", 120];
  if (j.sold < 5000) return ["dar", "sold", 200000];
  if (j.rec < 15000) return ["dar", "rec", 60000];
  const p = s.sistema.planetas[s.selectedIndex];
  if (p && planetOwned(p.estado) && azar() < 0.7) return ["construir", azar() < 0.4 ? "mercado" : uno(BUILDINGS).id];
  if (p && !p.estado) return ["actuar", p.conocimiento === "detectado" ? "estudiar" : p.vida ? "invadir" : "colonizar"];
  const libre = s.sistema.planetas.findIndex((x) => !x.estado);
  return libre >= 0 ? ["elegir", libre] : ["explorar"];
}

const [salida, cantidad = "24", pasos = "200", primera = "0"] = process.argv.slice(2);
const [verPartida, verPaso] = (process.env.DETALLE ?? "-1:-1").split(":").map(Number);
const partidas = [];
const vistos: Record<string, number> = {};
const contar = (clave: string) => (vistos[clave] = (vistos[clave] ?? 0) + 1);

for (let n = Number(primera); n < Number(primera) + Number(cantidad); n++) {
  const dificultad = DIFICULTADES[Math.floor(n / 2) % 3]!;
  const codigo = n % 4 === 3 ? String(n * 7654321) : `PRUEBA-${n}`;
  const azar = mulberry32(5000 + n);
  useGame.getState().newGame(1, dificultad, codigo);
  const ordenes: Orden[] = [];
  const huellas: string[] = [];
  for (let paso = 0; paso <= Number(pasos); paso++) {
    if (paso > 0) {
      const orden = n % 6 === 5 ? expandirse(azar) : decidir(azar, n % 2 === 1);
      const suceso = useGame.getState().jugador.pendingEvent?.id;
      ejecutar(orden);
      ordenes.push(orden);
      contar(orden[0] === "resolver" ? `suceso ${suceso} ${orden[1]}` : orden[0]);
      const j = useGame.getState().jugador;
      if (orden[0] === "actuar") contar(`resultado ${useGame.getState().lastResult?.titulo}`);
      if (j.victoria) contar(`victoria ${j.victoriaTipo}`);
      if (j.derrota) contar("derrota");
      if (orden[0] === "turno") for (const a of j.notificaciones) contar(`aviso ${a.tipo}`);
    }
    const texto = canonico(estado());
    huellas.push(createHash("md5").update(texto).digest("hex").slice(0, 10));
    if (n === verPartida && paso === verPaso) {
      console.log(texto);
      process.exit(0);
    }
  }
  partidas.push({ dificultad, codigo, ordenes, huellas });
}
if (process.env.RESUMEN) console.error(Object.entries(vistos).sort().map(([k, v]) => `${k}: ${v}`).join("\n"));
writeFileSync(salida!, `[\n${partidas.map((p) => JSON.stringify(p)).join(",\n")}\n]\n`);
