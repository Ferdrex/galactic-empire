import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { accionesDisponibles, calcular, estimarAccion } from "./combat.ts";
import { genCivilizacion } from "./civ.ts";
import { ATMOS_BY_TYPE, GOV_LABEL, ORIGIN_LABEL, RASGOS, TIPOS } from "./content.ts";
import { pickEvent, resolveEvent } from "./events.ts";
import { collectUsedNames, genHomeSystem, genPlaneta, genSistema } from "./generator.ts";
import { TYPE_PHYSICS } from "./planet.ts";
import { canonicalSeed, mulberry32 } from "./rng.ts";
import { blankJugadorFields, hydratePlanet, migrateSave, validResourceId } from "./save.ts";
import { checkVictoria, tickLoyalty, tickRebellion, totalPlanetas } from "./sim.ts";
import { grantEstado } from "./sim-core.ts";
import type { Accion, Jugador, Planeta, SaveFile, Sistema } from "./types.ts";

function snapshot(p: Planeta) {
  return {
    catalogo: p.catalogo,
    nativo: p.nombreNativo,
    tipo: p.tipo,
    radio: p.radio,
    temp: p.temp,
    grav: p.grav,
    superTipo: p.superTipo,
    civ: p.civ?.nombre ?? null,
    rec: p.recursos.primario.id,
  };
}

const SUPER_TIPOS = new Set(["", "fortaleza", "mente", "fabrica", "sagrado", "antiguo", "nexo", "tumba"]);
const ATTITUDES = new Set(["hostil", "desconfiado", "neutral", "interesado", "amigable", "devoto", "temeroso"]);
const KNOWLEDGE_LEVELS = new Set(["desconocido", "detectado", "explorado", "estudiado", "conocido"]);

function assertFiniteNumberFields(obj: Record<string, unknown>, keys: string[], label: string) {
  for (const k of keys) {
    const v = obj[k];
    assert.equal(typeof v, "number", `${label}.${k} should be a number, got ${typeof v}`);
    assert.ok(Number.isFinite(v as number), `${label}.${k} should be finite, got ${v}`);
  }
}

describe("canonical seed", () => {
  it("same label yields same numeric seed", () => {
    const a = canonicalSeed("VEL-4242");
    const b = canonicalSeed("vel-4242");
    assert.equal(a.seed, b.seed);
    assert.equal(a.label, "VEL-4242");
  });
});

describe("deterministic generation", () => {
  it("same seed reproduces home system and first explored system", () => {
    const { seed } = canonicalSeed("IMP-TEST");
    const homeA = genHomeSystem(mulberry32(seed), seed);
    const homeB = genHomeSystem(mulberry32(seed), seed);
    assert.deepEqual(
      homeA.planetas.map(snapshot),
      homeB.planetas.map(snapshot),
    );
    const used = collectUsedNames([homeA]);
    const sysA = genSistema(mulberry32(seed ^ 99), 1, "equilibrado", seed, new Set(used));
    const sysB = genSistema(mulberry32(seed ^ 99), 1, "equilibrado", seed, new Set(used));
    assert.deepEqual(sysA.planetas.map(snapshot), sysB.planetas.map(snapshot));
    assert.equal(sysA.nombre, sysB.nombre);
  });

  it("different seeds diverge into distinct universes", () => {
    const a = genHomeSystem(mulberry32(canonicalSeed("IMP-ALPHA").seed), canonicalSeed("IMP-ALPHA").seed);
    const b = genHomeSystem(mulberry32(canonicalSeed("IMP-BETA").seed), canonicalSeed("IMP-BETA").seed);
    const usedA = collectUsedNames([a]);
    const usedB = collectUsedNames([b]);
    const sysA = genSistema(mulberry32(canonicalSeed("IMP-ALPHA").seed ^ 77), 1, "equilibrado", canonicalSeed("IMP-ALPHA").seed, usedA);
    const sysB = genSistema(mulberry32(canonicalSeed("IMP-BETA").seed ^ 77), 1, "equilibrado", canonicalSeed("IMP-BETA").seed, usedB);
    assert.notEqual(sysA.nombre, sysB.nombre);
    assert.notDeepEqual(sysA.planetas.map(snapshot), sysB.planetas.map(snapshot));
  });
});

describe("mass generation coherence", () => {
  it("generates 10,000 coherent, unique, in-range planets", () => {
    const used = new Set<string>();
    const civNames = new Set<string>();
    const names = new Set<string>();
    let count = 0;
    let supers = 0;
    let civs = 0;
    let withHistory = 0;
    let hidden = 0;
    const target = 10_000;
    let sys = 0;
    while (count < target) {
      const rng = mulberry32((0x9e3779b9 ^ Math.imul(sys + 1, 7919)) >>> 0);
      const sistema = genSistema(rng, sys % 20, "equilibrado", sys + 1, used);
      for (const p of sistema.planetas) {
        count += 1;
        const key = p.catalogo.toLowerCase();
        assert.equal(names.has(key), false, `duplicate catalog ${p.catalogo}`);
        names.add(key);
        if (p.nombreNativo) names.add(p.nombreNativo.toLowerCase());

        // --- structural / range sanity -------------------------------------------------
        assert.ok(TIPOS.includes(p.tipo), `unknown planet type ${p.tipo}`);
        assert.ok(SUPER_TIPOS.has(p.superTipo), `unknown superTipo ${p.superTipo}`);
        assert.ok(ATMOS_BY_TYPE[p.tipo].includes(p.atmosfera), `${p.tipo} got impossible atmosfera ${p.atmosfera}`);
        assert.ok(p.nameOrigin in ORIGIN_LABEL, `unknown nameOrigin ${p.nameOrigin}`);
        assert.ok(KNOWLEDGE_LEVELS.has(p.conocimiento), `unknown conocimiento ${p.conocimiento}`);
        assertFiniteNumberFields(
          p as unknown as Record<string, unknown>,
          ["radio", "temp", "grav", "lunas", "orbitRadius", "orbitSpeed", "orbitPhase", "spin", "lealtad", "seed"],
          `planet ${p.catalogo}`,
        );
        const spec = TYPE_PHYSICS[p.tipo];
        assert.ok(p.radio >= spec.radio[0] * 0.7, `${p.tipo} radio ${p.radio}`);
        assert.ok(p.radio <= spec.radio[1] * 1.35, `${p.tipo} radio ${p.radio}`);
        assert.ok(p.grav > 0);
        assert.ok(p.lunas >= 0);
        assert.ok(p.catalogo.length >= 2);
        assert.ok(p.nombreNativo.length >= 2);

        // --- Planet DNA: every axis finite and within [0,100] ---------------------------
        assertFiniteNumberFields(
          p.dna as unknown as Record<string, unknown>,
          ["habitabilidad", "riqueza", "peligrosidad", "rareza", "estabilidad", "potencialColonial", "potencialCientifico", "valorEstrategico", "calidadVida"],
          `planet ${p.catalogo}.dna`,
        );
        for (const [k, v] of Object.entries(p.dna)) {
          if (typeof v !== "number") continue;
          assert.ok(v >= 0 && v <= 100, `dna.${k}=${v} out of range on ${p.catalogo}`);
        }
        assert.ok(RASGOS.includes(p.dna.tendenciaCultural), `unknown tendenciaCultural ${p.dna.tendenciaCultural}`);

        // --- Resources: valid ids, in-range richness, hidden slot is optional ----------
        assert.ok(validResourceId(p.recursos.primario.id));
        assert.ok(validResourceId(p.recursos.secundario.id));
        assert.ok(p.recursos.primario.riqueza >= 1 && p.recursos.primario.riqueza <= 5);
        assert.ok(p.recursos.secundario.riqueza >= 1 && p.recursos.secundario.riqueza <= 4);
        if (p.recursos.oculto) {
          assert.ok(validResourceId(p.recursos.oculto.id));
          assert.ok(p.recursos.oculto.riqueza >= 1 && p.recursos.oculto.riqueza <= 5);
          hidden += 1;
        }

        if (p.superTipo) supers += 1;
        if (p.civ) {
          civs += 1;
          const c = p.civ;
          assert.ok(c.nombre.length >= 2);
          civNames.add(c.nombre.toLowerCase());
          assert.ok(c.rasgos.length >= 1);
          for (const r of c.rasgos) assert.ok(RASGOS.includes(r), `unknown rasgo ${r} on ${c.nombre}`);
          assert.ok(ATTITUDES.has(c.actitud), `unknown actitud ${c.actitud} on ${c.nombre}`);
          assert.ok(c.cultura.gobierno in GOV_LABEL, `unknown gobierno ${c.cultura.gobierno} on ${c.nombre}`);
          assertFiniteNumberFields(
            c as unknown as Record<string, unknown>,
            ["edad", "poblacion", "tech", "felicidad", "militarismo", "memoria"],
            `civ ${c.nombre}`,
          );
          assert.ok(c.tech >= 0 && c.tech <= 15, `tech ${c.tech} out of range`);
          assert.ok(c.felicidad >= 0 && c.felicidad <= 100);
          assert.ok(c.militarismo >= 0 && c.militarismo <= 100);
          assert.ok(c.cronica.length >= 2, `civ ${c.nombre} has too little history`);
          let last = -1;
          for (const e of c.cronica) {
            assert.ok(e.anno >= last);
            last = e.anno;
            assert.ok(e.texto.length > 8);
            assert.ok(e.causa.length > 0);
          }
          withHistory += 1;
        }
      }
      sys += 1;
    }
    assert.ok(count >= target);
    assert.ok(supers >= 30, `supers ${supers}`);
    assert.ok(civs >= 300, `civs ${civs}`);
    assert.ok(withHistory === civs);
    assert.ok(hidden >= 100, `hidden resources ${hidden}`);
    // Variety: civilization names should not collapse into a handful of repeats across 300+ civs.
    assert.ok(civNames.size >= Math.floor(civs * 0.6), `civ name variety too low: ${civNames.size}/${civs}`);
  });
});

describe("planet DNA causality", () => {
  it("tomb worlds almost never spawn a living civ", () => {
    const used = new Set<string>();
    const rng = mulberry32(42);
    let tombs = 0;
    let livingTombs = 0;
    for (let i = 0; i < 400; i++) {
      const p = genPlaneta(rng, i % 6, { used, turno: 8, dificultad: "equilibrado", worldSeed: 42 }, "Pulsar", "VX", true, 1000 + i);
      if (p.superTipo === "tumba") {
        tombs += 1;
        if (p.civ) livingTombs += 1;
      }
    }
    assert.ok(tombs >= 1, "need tombs in sample");
    assert.equal(livingTombs, 0);
  });

  it("civilization history is causal and named", () => {
    const used = new Set<string>();
    const civ = genCivilizacion(mulberry32(7), {
      family: "ancient",
      tipo: "Oceanico",
      superTipo: "",
      used,
      tendencia: "cientifica",
    });
    assert.ok(civ.cronica.length >= 2);
    assert.match(civ.cronica[0]!.causa, /origen/);
    assert.ok(civ.nombre.toLowerCase() !== civ.cultura.nombre.toLowerCase() || civ.nombre.length > 4);
  });
});

describe("save migration", () => {
  it("hydrates legacy planets missing DNA and knowledge", () => {
    const raw: Partial<Planeta> = {
      nombre: "Viejo Mundo",
      tipo: "Oceanico",
      radio: 6000,
      civ: { nombre: "Casa Antigua", rasgos: ["mistica"], historia: ["Año 100: nacio el rito."] } as Planeta["civ"],
    };
    const p = hydratePlanet(raw);
    assert.ok(p.dna.habitabilidad > 0);
    assert.ok(p.recursos.primario.id);
    assert.ok(p.conocimiento);
    assert.ok(p.civ);
    assert.ok(p.civ.cronica.length >= 1);
    assert.equal(p.catalogo, "Viejo Mundo");
  });

  it("migrates v4-shaped saves into v5", () => {
    const payload = {
      version: 4,
      jugador: {
        rec: 2000,
        flota: 6,
        sold: 9000,
        turno: 3,
        aliados: ["Viejo Mundo"],
        colonias: [],
        controlados: [],
        anexados: [],
        invasiones: [],
        civilizados: [],
        techs: [],
        logros: [],
        edificios: {},
      },
      sistemas: [
        {
          nombre: "Sistema Imperial",
          tipo: "Enana Amarilla",
          planetas: [
            { nombre: "Trono de Nebulae", tipo: "Oceanico", esCapital: true, estado: "colonia" },
            { nombre: "Viejo Mundo", tipo: "Selvatico", civ: { nombre: "Los Verdes" } },
          ],
        },
      ],
      sistemaId: "",
      settings: { volume: 0.5, reducedFx: false },
    } as unknown as SaveFile;
    const migrated = migrateSave(payload);
    assert.equal(migrated.version, 5);
    assert.ok(migrated.jugador.rutas === 0);
    assert.equal(migrated.jugador.favorNomada, null);
    assert.ok(migrated.sistemas[0]!.planetas[0]!.dna);
    const ally = migrated.sistemas[0]!.planetas[1]!;
    assert.ok(migrated.jugador.aliados.includes(ally.id));
  });

  it("round-trips a played session through JSON without drift or NaN", () => {
    const { seed } = canonicalSeed("IMP-ROUNDTRIP");
    const home = genHomeSystem(mulberry32(seed), seed);
    const used = collectUsedNames([home]);
    const extra = genSistema(mulberry32(seed ^ 55), 2, "equilibrado", seed, used);
    const capital = home.planetas.find((p) => p.esCapital)!;
    const jugador = blankJugadorFields("equilibrado");
    jugador.seed = seed;
    jugador.seedLabel = "IMP-ROUNDTRIP";
    jugador.turno = 5;
    jugador.rec = 4321;
    jugador.techs = ["propulsion", "sensores"];
    jugador.colonias = [capital.id];
    jugador.edificios = { [capital.id]: ["mina", "academia"] };
    const target = extra.planetas.find((p) => p.civ);
    if (target) grantEstado(jugador, target, "aliado");

    const saveFile: SaveFile = {
      version: 5,
      jugador,
      sistemas: [home, extra],
      sistemaId: home.id,
      settings: { volume: 0.6, musicVolume: 1, muted: false, reducedFx: false, displayMode: "auto" },
    };
    const roundTripped = JSON.parse(JSON.stringify(saveFile)) as SaveFile;
    const migrated = migrateSave(roundTripped);

    assert.equal(migrated.jugador.turno, 5);
    assert.equal(migrated.jugador.rec, 4321);
    assert.deepEqual([...migrated.jugador.techs].sort(), ["propulsion", "sensores"]);
    assert.ok(migrated.jugador.colonias.includes(capital.id));
    if (target) assert.ok(migrated.jugador.aliados.includes(target.id));
    for (const sys of migrated.sistemas) {
      for (const p of sys.planetas) {
        assertFiniteNumberFields(
          p as unknown as Record<string, unknown>,
          ["radio", "temp", "grav", "lunas", "lealtad", "seed"],
          `round-tripped planet ${p.catalogo}`,
        );
      }
    }
  });
});

describe("home system", () => {
  it("always has a capital throne", () => {
    const home = genHomeSystem(mulberry32(1), 1);
    const cap = home.planetas.find((p) => p.esCapital);
    assert.ok(cap);
    assert.equal(cap!.nombre, "Trono de Nebulae");
    assert.equal(cap!.estado, "colonia");
    assert.equal(home.conocimiento, "conocido");
  });
});

describe("victory conditions", () => {
  const sistemas: Sistema[] = [];

  it("returns no victory for a fresh empire", () => {
    const j = blankJugadorFields("equilibrado");
    assert.equal(checkVictoria(j, sistemas), "");
  });

  it("conquista triggers at 15 owned worlds", () => {
    const j = blankJugadorFields("equilibrado");
    j.colonias = Array.from({ length: 15 }, (_, i) => `p-${i}`);
    assert.equal(totalPlanetas(j), 15);
    assert.equal(checkVictoria(j, sistemas), "conquista");
  });

  it("ciencia requires 5 techs, an academia, AND a real 8-world empire — no tiny-empire bypass", () => {
    const j = blankJugadorFields("equilibrado");
    j.techs = ["propulsion", "ia_tactica", "escudos", "nanobots", "economia"];
    j.edificios = { "p-0": ["academia"] };
    // A prior version let raw ciencia alone substitute for territory (ciencia>=80 with as
    // few as 2 planets) — src/game/balance-sim.ts showed that let a "science rush" win in
    // ~6 turns holding almost nothing. Confirm that bypass is gone: high ciencia, no
    // planets, must NOT win.
    j.ciencia = 500;
    assert.equal(checkVictoria(j, sistemas), "", "raw ciencia alone must not substitute for a real empire");
    j.colonias = Array.from({ length: 8 }, (_, i) => `p-${i}`);
    assert.equal(checkVictoria(j, sistemas), "ciencia");
  });

  it("diplomacia counts aliado AND anexado, so consolidating an alliance can't un-count it", () => {
    const j = blankJugadorFields("equilibrado");
    // Regression: grantEstado moves a planet OUT of j.aliados when it's formalized via
    // "anexar" — an earlier version of checkVictoria counted only j.aliados, so a player
    // who kept integrating their alliances (a diplomatic act) could never accumulate
    // enough to win. src/game/balance-sim.ts showed aliados oscillating 0-2 for 12 turns
    // straight while influencia passed 300, for exactly this reason.
    j.aliados = Array.from({ length: 2 }, (_, i) => `a-${i}`);
    j.anexados = Array.from({ length: 3 }, (_, i) => `x-${i}`);
    j.influencia = 75;
    j.destruidos = 0;
    j.invasiones = [];
    assert.equal(checkVictoria(j, sistemas), "diplomacia");
  });

  it("diplomacia is truly 'sin holocaustos': any invasion blocks it, not just outright destruction", () => {
    const j = blankJugadorFields("equilibrado");
    j.aliados = Array.from({ length: 5 }, (_, i) => `a-${i}`);
    j.influencia = 75;
    j.destruidos = 0;
    j.invasiones = ["p-invaded"];
    assert.notEqual(checkVictoria(j, sistemas), "diplomacia");
  });

  it("civilizado (a colony you founded yourself) does not count toward diplomacia — that's colonization, not diplomacy", () => {
    const j = blankJugadorFields("equilibrado");
    j.civilizados = Array.from({ length: 7 }, (_, i) => `c-${i}`);
    j.aliados = [];
    j.anexados = [];
    j.influencia = 75;
    assert.notEqual(checkVictoria(j, sistemas), "diplomacia");
  });

  it("economia requires markets, a real building base, treasury proportional to what tribute actually yields, and a real footprint", () => {
    const j = blankJugadorFields("equilibrado");
    j.edificios = {
      "p-0": ["mercado", "mina", "astillero", "muralla"],
      "p-1": ["mercado", "academia", "centro_control", "laboratorio"],
      "p-2": ["mercado", "cuartel", "templo", "laboratorio", "baliza", "mina"],
    };
    // Previously 12000 rec was the bar — src/game/balance-sim.ts showed tribute snowballs
    // into the tens of thousands within single-digit turns once a few buildings exist, so
    // that checkpoint was cleared before the empire had a real economy behind it.
    j.rec = 45000;
    j.colonias = Array.from({ length: 6 }, (_, i) => `c-${i}`);
    assert.equal(checkVictoria(j, sistemas), "economia");
    j.rec = 20000;
    assert.notEqual(checkVictoria(j, sistemas), "economia");
  });

  it("misterio needs the signal, the studied umbral and enough artefacts", () => {
    const j = blankJugadorFields("equilibrado");
    j.senalDescubierta = true;
    j.umbralEstudiado = true;
    j.artefactos = 3;
    assert.equal(checkVictoria(j, sistemas), "misterio");
  });
});

describe("loyalty and rebellion", () => {
  it("loyalty stays clamped to [0,100] and unrest only appears when loyalty is actually low", () => {
    const { seed } = canonicalSeed("IMP-UNREST");
    const home = genHomeSystem(mulberry32(seed), seed);
    const used = collectUsedNames([home]);
    const sys = genSistema(mulberry32(seed ^ 3), 3, "tirano", seed, used);
    const target = sys.planetas.find((p) => p.civ) ?? sys.planetas[0]!;
    const j = blankJugadorFields("tirano");
    j.seed = seed;
    j.rep = 10;
    grantEstado(j, target, "invadido");
    target.lealtad = 40;
    for (let i = 0; i < 40; i++) {
      tickLoyalty(j, [sys]);
      assert.ok(target.lealtad >= 0 && target.lealtad <= 100, `lealtad out of range: ${target.lealtad}`);
      if (target.lealtad >= 42) assert.equal(target.unrest, "");
      else assert.ok(target.unrest.length > 0, `expected unrest below 42% loyalty, got lealtad=${target.lealtad}`);
    }
  });

  it("a planet stuck at guerra_civil eventually breaks free without corrupting player state", () => {
    const { seed } = canonicalSeed("IMP-REBEL");
    const home = genHomeSystem(mulberry32(seed), seed);
    const used = collectUsedNames([home]);
    const sys = genSistema(mulberry32(seed ^ 11), 5, "tirano", seed, used);
    const target = sys.planetas[0]!;
    const j = blankJugadorFields("tirano");
    j.seed = seed;
    j.rep = 20;
    grantEstado(j, target, "invadido");
    target.lealtad = 5;
    target.unrest = "guerra_civil";
    let freed = false;
    for (let i = 0; i < 60 && !freed; i++) {
      const rng = mulberry32((seed ^ Math.imul(i + 1, 7919)) >>> 0);
      tickRebellion(j, [sys], rng);
      assertFiniteNumberFields(j as unknown as Record<string, unknown>, ["rep", "rec"], "jugador after rebellion tick");
      if (target.estado === "") freed = true;
    }
    assert.ok(freed, "expected the planet to eventually rebel free under guerra_civil");
  });
});

describe("actions never crash or produce NaN across a broad planet sample", () => {
  it("estimarAccion and calcular stay well-formed for every generated planet and action", () => {
    const used = new Set<string>();
    const accionIds: Accion[] = [
      "congeniar",
      "invadir",
      "controlar",
      "destruir",
      "anexar",
      "civilizar",
      "colonizar",
      "estudiar",
      "comerciar",
      "liberar",
    ];
    let checked = 0;
    for (let sysIdx = 0; sysIdx < 60; sysIdx++) {
      const rng = mulberry32((0x1234567 ^ Math.imul(sysIdx + 1, 6151)) >>> 0);
      const sistema = genSistema(rng, sysIdx % 10, "equilibrado", sysIdx + 1, used);
      for (const p of sistema.planetas) {
        for (const accion of accionIds) {
          const est = estimarAccion(accion, p, baseJugador());
          assert.equal(typeof est.label, "string");
          assert.equal(typeof est.detail, "string");
        }
        const disponibles = new Set(accionesDisponibles(p).map((a) => a.id));
        for (const accion of disponibles) {
          const jClone = baseJugador();
          const pClone: Planeta = structuredClone(p);
          const result = calcular(accion, pClone, jClone);
          assertFiniteNumberFields(
            result as unknown as Record<string, unknown>,
            ["rep", "rec", "flota", "sold"],
            `calcular(${accion}) on ${p.catalogo}`,
          );
          for (const k of ["ciencia", "influencia", "artefactos"] as const) {
            const v = result[k];
            if (v !== undefined) assert.ok(Number.isFinite(v), `${accion}.${k} not finite`);
          }
          assert.equal(typeof result.titulo, "string");
          assert.ok(result.mensajes.length > 0);
        }
        checked += 1;
      }
    }
    assert.ok(checked > 200, `sampled too few planets: ${checked}`);
  });
});

/** Not every seed's system happens to roll a civilization — search a few until one does. */
function genSistemaWithCiv(baseSeed: number, used: Set<string>): { sistema: Sistema; host: Planeta } {
  for (let i = 0; i < 20; i++) {
    const s = genSistema(mulberry32(baseSeed + i), 1, "equilibrado", baseSeed + i, used);
    const host = s.planetas.find((p) => p.civ);
    if (host) return { sistema: s, host };
  }
  throw new Error(`no civilization found near seed ${baseSeed} after 20 tries`);
}

describe("narrative echo chains", () => {
  it("venganza: a betrayed civ's rage surfaces as an event, then never repeats for that civ", () => {
    const used = new Set<string>();
    const { sistema: full, host } = genSistemaWithCiv(1, used);
    host.civ!.hechos = ["traicion"];
    host.civ!.memoria = -40;
    const sistema: Sistema = { ...full, planetas: [host] };
    const j = blankJugadorFields("equilibrado");

    let found: ReturnType<typeof pickEvent> = null;
    for (let i = 0; i < 200 && !found; i++) {
      const ev = pickEvent(mulberry32((0xabc123 ^ Math.imul(i + 1, 7919)) >>> 0), j, [sistema]);
      if (ev?.id === "venganza") found = ev;
    }
    assert.ok(found, "venganza never appeared in 200 attempts despite a qualifying civ");

    for (const optionId of ["enmendar", "vigilar", "ignorar"]) {
      const civClone = structuredClone(host.civ!);
      const planClone: Planeta = { ...structuredClone(host), civ: civClone };
      const sistemasClone: Sistema[] = [{ ...sistema, planetas: [planClone] }];
      const jClone = blankJugadorFields("equilibrado");
      resolveEvent(mulberry32(1), { ...found!, planetId: planClone.id, civId: civClone.id }, optionId, jClone, sistemasClone);
      assert.ok(civClone.hechos.includes("venganza"), `${optionId} should mark venganza as resolved for this civ`);
    }

    // Once marked, the same civ must not offer this event again — verified across many seeds.
    host.civ!.hechos.push("venganza");
    let reappeared = false;
    for (let i = 0; i < 200; i++) {
      const ev = pickEvent(mulberry32((0xdef456 ^ Math.imul(i + 1, 7919)) >>> 0), j, [sistema]);
      if (ev?.id === "venganza") reappeared = true;
    }
    assert.equal(reappeared, false, "venganza fired again for a civ that already echoed it");
  });

  it("gratitud: a mystic civ's remembered kindness surfaces once, never twice", () => {
    const used = new Set<string>();
    const seed = genSistema(mulberry32(2), 1, "equilibrado", 2, used);
    const host = seed.planetas.find((p) => p.civ)!;
    host.civ!.rasgos = ["mistica", "pacifista"];
    host.civ!.hechos = ["ayuda"];
    host.civ!.memoria = 60;
    const sistema: Sistema = { ...seed, planetas: [host] };
    const j = blankJugadorFields("equilibrado");

    let found: ReturnType<typeof pickEvent> = null;
    for (let i = 0; i < 200 && !found; i++) {
      const ev = pickEvent(mulberry32((0x222333 ^ Math.imul(i + 1, 7919)) >>> 0), j, [sistema]);
      if (ev?.id === "gratitud") found = ev;
    }
    assert.ok(found, "gratitud never appeared in 200 attempts despite a qualifying civ");

    const civClone = structuredClone(host.civ!);
    const planClone: Planeta = { ...structuredClone(host), civ: civClone };
    const jClone = blankJugadorFields("equilibrado");
    const before = jClone.ciencia;
    resolveEvent(mulberry32(1), { ...found, planetId: planClone.id, civId: civClone.id }, "conocimiento", jClone, [
      { ...sistema, planetas: [planClone] },
    ]);
    assert.ok(jClone.ciencia > before, "accepting the sacred archive should grant ciencia");
    assert.ok(civClone.hechos.includes("gratitud"));

    host.civ!.hechos.push("gratitud");
    let reappeared = false;
    for (let i = 0; i < 200; i++) {
      const ev = pickEvent(mulberry32((0x444555 ^ Math.imul(i + 1, 7919)) >>> 0), j, [sistema]);
      if (ev?.id === "gratitud") reappeared = true;
    }
    assert.equal(reappeared, false, "gratitud fired again for a civ that already echoed it");
  });

  it("coalicion: only forms after guerraSanta, and only with a real critical mass of angry mystics", () => {
    const used = new Set<string>();
    const { sistema: seedA, host: hostA } = genSistemaWithCiv(3, used);
    hostA.civ!.rasgos = ["mistica"];
    hostA.civ!.memoria = -30;
    const { sistema: seedB, host: hostB } = genSistemaWithCiv(50, used);
    hostB.civ!.rasgos = ["mistica"];
    hostB.civ!.memoria = -25;
    const sistemas: Sistema[] = [
      { ...seedA, planetas: [hostA] },
      { ...seedB, planetas: [hostB] },
    ];

    const jPeace = blankJugadorFields("equilibrado");
    jPeace.guerraSanta = false;
    let firedWithoutWar = false;
    for (let i = 0; i < 200; i++) {
      const ev = pickEvent(mulberry32((0x666777 ^ Math.imul(i + 1, 7919)) >>> 0), jPeace, sistemas);
      if (ev?.id === "coalicion") firedWithoutWar = true;
    }
    assert.equal(firedWithoutWar, false, "coalicion must never form without guerraSanta");

    const jWar = blankJugadorFields("equilibrado");
    jWar.guerraSanta = true;
    let found: ReturnType<typeof pickEvent> = null;
    for (let i = 0; i < 200 && !found; i++) {
      const ev = pickEvent(mulberry32((0x888999 ^ Math.imul(i + 1, 7919)) >>> 0), jWar, sistemas);
      if (ev?.id === "coalicion") found = ev;
    }
    assert.ok(found, "coalicion never formed in 200 attempts despite guerraSanta and two angry mystic civs");

    const clones: Sistema[] = sistemas.map((s) => ({ ...s, planetas: s.planetas.map((p) => structuredClone(p)) }));
    const jClone = blankJugadorFields("equilibrado");
    resolveEvent(mulberry32(1), found, "desafiar", jClone, clones);
    for (const s of clones) {
      for (const p of s.planetas) {
        assert.ok(p.civ!.hechos.includes("coalicion"), `${p.civ!.nombre} should remember the coalition either way`);
        assert.ok(p.civ!.memoria < -25, "defying them should harden every mystic civ's memory, not just one");
      }
    }
  });
});

function baseJugador(): Jugador {
  const j = blankJugadorFields("equilibrado");
  j.rec = 5000;
  j.sold = 20000;
  j.flota = 8;
  j.rep = 55;
  return j;
}
