#!/usr/bin/env node
// Runs every test stage unconditionally and aggregates the result.
//
// The previous `npm test` script chained stages with `&&`, which means a failure in an
// EARLIER stage silently prevented every LATER stage from running at all — including the
// game's own test suite (src/game/gen.test.ts, src/game/balance-sim.test.ts). Discovered
// while working on the game: `node --test 'scripts/**/*.test.mjs'` alone already exits 1
// (8 pre-existing, unrelated PWA metadata test failures), so `npm test` was reporting
// "195 tests, 8 failed" and stopping there — the game and auth suites never ran, pass or
// fail, and nobody could tell from the output.
import { spawnSync } from "node:child_process";

const stages = [
  { name: "scripts", cmd: "node", args: ["--test", "scripts/**/*.test.mjs"] },
  {
    name: "app-data & auth",
    cmd: "node",
    args: [
      "--experimental-strip-types",
      "--test",
      "src/lib/app-data/app-data.test.ts",
      "src/lib/app-data/readiness-schedule.test.ts",
      "src/lib/auth/gate-identity.test.ts",
      "src/lib/auth/sign-in-gate.test.ts",
    ],
  },
  {
    name: "game",
    cmd: "node",
    args: [
      "--experimental-strip-types",
      "--import",
      "./scripts/ts-bare-register.mjs",
      "--test",
      "src/game/gen.test.ts",
      "src/game/balance-sim.test.ts",
    ],
  },
];

let anyFailed = false;
for (const stage of stages) {
  console.log(`\n=== ${stage.name} ===`);
  const result = spawnSync(stage.cmd, stage.args, { stdio: "inherit", shell: true });
  const failed = (result.status ?? 1) !== 0;
  if (failed) anyFailed = true;
  console.log(`--- ${stage.name}: ${failed ? "FAILED" : "ok"} ---`);
}

console.log(`\n${anyFailed ? "One or more test stages failed." : "All test stages passed."}`);
process.exit(anyFailed ? 1 : 0);
