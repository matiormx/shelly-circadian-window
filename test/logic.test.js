import test from "node:test";
import assert from "node:assert/strict";
import { solarElevation } from "../src/solar.js";
import { targetBrightness, clearSkyBrightness } from "../src/brightness.js";
import { decide } from "../src/override.js";

const curve = { minBrightness: 1, maxBrightness: 100, fullElevation: 30, gamma: 1, cloudMaxDimming: 0.25 };
const options = { mode: "either", graceMinutes: 120, tolerance: 2, settleSeconds: 60 };
const near = (a, b, d) => assert.ok(Math.abs(a - b) <= d, `${a} != ${b} ±${d}`);

test("elevación solar en Madrid (solsticios y medianoche)", () => {
  // mediodía solar aprox. 90 - 40.42 ± 23.44
  near(solarElevation(new Date("2026-06-21T12:16:00Z"), 40.4168, -3.7038), 73.0, 0.3);
  near(solarElevation(new Date("2026-12-21T12:13:00Z"), 40.4168, -3.7038), 26.15, 0.3);
  assert.ok(solarElevation(new Date("2026-12-21T00:00:00Z"), 40.4168, -3.7038) < -60);
});

test("curva: 0 de noche, 1..100 y monótona", () => {
  assert.equal(targetBrightness(-6.01, 0, curve), 0);
  assert.equal(targetBrightness(-6, 0, curve), 1);
  assert.equal(targetBrightness(30, 0, curve), 100);
  assert.equal(targetBrightness(70, 100, curve), 75);
  assert.equal(targetBrightness(-5.9, 100, curve), 1);
  let previous = 0;
  for (let e = -6; e <= 40; e += 0.5) {
    const value = clearSkyBrightness(e, curve);
    assert.ok(value >= previous);
    previous = value;
  }
});

const now = 1_000_000_000;
const auto = { expected: { on: true, brightness: 50 }, commandedAt: now - 300_000, override: null };
const run = (state, actual, extra = {}) =>
  decide({ state, actual, phase: "day", now, options, ...extra });

test("sin cambios sigue en automático; diferencias dentro de tolerancia también", () => {
  assert.equal(run(auto, { on: true, brightness: 50 }).action, "apply");
  assert.equal(run(auto, { on: true, brightness: 52 }).action, "apply");
});

test("detecta ajuste y apagado manual", () => {
  for (const actual of [{ on: true, brightness: 80 }, { on: false, brightness: 50 }]) {
    const d = run(auto, actual);
    assert.equal(d.action, "hold");
    assert.equal(d.override.until, now + 7_200_000);
  }
});

test("encendido manual de noche se respeta y termina al amanecer o por tiempo", () => {
  const night = { expected: { on: false, brightness: 0 }, commandedAt: 0, override: null };
  const actual = { on: true, brightness: 40 };
  const first = run(night, actual, { phase: "night" });
  assert.equal(first.action, "hold");
  const held = { ...night, override: first.override };
  assert.equal(run(held, actual, { phase: "night", now: now + 3_600_000 }).action, "hold");
  assert.equal(run(held, actual, { phase: "night", now: now + 7_200_000 }).action, "apply");
  assert.equal(run(held, actual, { phase: "day", now: now + 60_000 }).action, "apply");
});

test("un nuevo ajuste reinicia la gracia", () => {
  const first = run(auto, { on: true, brightness: 80 });
  const later = run({ ...auto, override: first.override }, { on: true, brightness: 20 }, { now: now + 3_600_000 });
  assert.equal(later.override.until, now + 3_600_000 + 7_200_000);
});

test("modo cycle ignora el reloj", () => {
  const o = { ...options, mode: "cycle" };
  const first = run(auto, { on: true, brightness: 80 }, { options: o });
  assert.equal(first.override.until, null);
  const held = { ...auto, override: first.override };
  assert.equal(run(held, { on: true, brightness: 80 }, { options: o, now: now + 9e7 }).action, "hold");
});

test("primer arranque, asentamiento, reinicio, orden incierta y forzado", () => {
  assert.equal(run({ expected: null }, { on: true, brightness: 9 }).action, "apply");
  assert.equal(run({ ...auto, commandedAt: now - 5000 }, { on: true, brightness: 9 }).action, "wait");
  assert.equal(run(auto, { on: false, brightness: 9, source: "init" }).action, "apply");
  assert.equal(run({ ...auto, uncertain: { on: true, brightness: 60 } }, { on: true, brightness: 60 }).action, "apply");
  assert.equal(run(auto, { on: true, brightness: 9 }, { force: true }).action, "apply");
});
