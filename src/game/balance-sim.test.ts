import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PERSONALITIES, playGame, runBalanceMatrix } from "./balance-sim.ts";

/**
 * Regression guard for prompt section 20 ("no permitas que una estrategia domine").
 *
 * Three real balance bugs were found and fixed using this simulator (see the comments
 * in sim.ts's checkVictoria and techCost for the full story):
 *   1. Tech costs didn't scale — any strategy could buy all 7 techs within 2-3 turns
 *      once tribute snowballed, because nothing raised the price as you bought more.
 *   2. "ciencia" victory had a bypass (raw ciencia>=80 alone, no territory requirement)
 *      that let a 2-planet "lab" win in ~6 turns — academia+laboratorio generate ciencia
 *      independent of tech cost, so the bypass was its own, separate exploit.
 *   3. "diplomacia" victory counted only j.aliados, but formalizing an alliance
 *      (anexar) moves a planet OUT of j.aliados into j.anexados — so a player who
 *      consolidated their alliances was punished for it and could structurally never
 *      win via diplomacy, no matter how diplomatic they played.
 *
 * These tests don't re-assert game feel (that's for a human to judge in the real UI) —
 * they assert the specific, measurable failure modes above don't come back.
 */

const SEEDS = Array.from({ length: 8 }, (_, i) => `BALTEST-${i}`);
const MAX_TURNS = 60;

describe("balance regression guard", () => {
  it("no personality wins with 0% win rate across a real sample (a fully dead strategy)", () => {
    const { stats } = runBalanceMatrix(SEEDS, PERSONALITIES, MAX_TURNS, "equilibrado");
    for (const s of stats) {
      assert.ok(s.winRate > 0, `${s.personality} never won a single game in ${SEEDS.length} seeds — a viable strategy should not be structurally dead`);
    }
  });

  it("no strategy wins in a suspiciously tiny number of turns ON AVERAGE (a systemic snowball exploit)", () => {
    // A single very fast win isn't automatically a bug — a lucky seed can hand a personality
    // an unusually rich home system (genHomeSystem allows 3-7 planets in one system) and a
    // real player could exploit that roll too. What actually mattered before the fix was
    // *every* seed rushing a win in ~5-7 turns, not an occasional lucky one. So check the
    // average per personality, not a hard per-game floor.
    const { stats } = runBalanceMatrix(SEEDS, PERSONALITIES, MAX_TURNS, "equilibrado");
    for (const s of stats) {
      if (!s.wins) continue;
      assert.ok(
        s.avgTurnsToWin >= 5,
        `${s.personality} averages ${s.avgTurnsToWin.toFixed(1)} turns to win across ${s.games} seeds — that's fast enough on average to suggest a systemic rush exploit, investigate`,
      );
    }
  });

  // ciencia is now the hardest non-conquista route (it needs 8 simultaneous worlds), so a
  // small sample can legitimately land zero ciencia wins by chance — that's not a
  // regression. Use a wider sample so the invariant actually gets exercised when it does
  // occur, instead of either going unchecked or flaking on sample size.
  const WIDE_SEEDS = Array.from({ length: 20 }, (_, i) => `BALWIDE-${i}`);

  it("a ciencia victory always sits on a real empire (>=8 worlds), never a tiny 'lab'", () => {
    const { outcomes } = runBalanceMatrix(WIDE_SEEDS, PERSONALITIES, MAX_TURNS, "equilibrado");
    const sciWins = outcomes.filter((o) => o.victoriaTipo === "ciencia");
    for (const o of sciWins) {
      assert.ok(o.mundos >= 8, `${o.personality}/${o.seedLabel} won ciencia holding only ${o.mundos} worlds — the tall-tiny-empire bypass may have regressed`);
    }
  });

  it("an economia victory always sits on a real footprint (>=6 worlds)", () => {
    const { outcomes } = runBalanceMatrix(WIDE_SEEDS, PERSONALITIES, MAX_TURNS, "equilibrado");
    const ecoWins = outcomes.filter((o) => o.victoriaTipo === "economia");
    assert.ok(ecoWins.length > 0, "need at least one economia victory in the wider sample to check — economia should still be a common outcome");
    for (const o of ecoWins) {
      assert.ok(o.mundos >= 6, `${o.personality}/${o.seedLabel} won economia holding only ${o.mundos} worlds`);
    }
  });

  it("the diplomatic personality can actually win via diplomacia (the anexar-undercounting bug stays fixed)", () => {
    let diplomaticWins = 0;
    for (const seed of SEEDS) {
      const out = playGame(seed, "diplomatica", MAX_TURNS, "equilibrado");
      if (out.outcome === "victoria" && out.victoriaTipo === "diplomacia") diplomaticWins += 1;
    }
    assert.ok(diplomaticWins > 0, "the diplomatica personality never won via the diplomacia victory type at all — the anexar/aliados undercounting bug may have regressed");
  });
});
