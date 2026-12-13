import test from "node:test";
import assert from "node:assert/strict";
import { createShellyClient } from "../src/shelly/index.js";
import { getCloudCover } from "../src/weather.js";

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });

test("cliente cloud: lee Gen1 y Gen2 y envía set/light", async (t) => {
  const calls = [];
  let status = { "light:0": { output: true, brightness: 33, source: "WS_in" } };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ path: new URL(url).pathname, body: JSON.parse(init.body) });
    return String(url).includes("/get") ? reply([{ id: "abc", online: 1, status }]) : reply({});
  });
  const client = createShellyClient({
    mode: "cloud", server: "https://x.shelly.cloud", authKey: "k", deviceId: "ABC", channel: 0,
  });
  assert.equal((await client.getStatus()).brightness, 33);
  status = { lights: [{ ison: false, brightness: 12 }] };
  assert.equal((await client.getStatus()).on, false);
  await client.setLight({ on: true, brightness: 40 });
  assert.deepEqual(calls.at(-1), {
    path: "/v2/devices/api/set/light",
    body: { id: "ABC", channel: 0, on: true, brightness: 40 },
  });
});

test("cliente local Gen1: Basic auth y parámetros", async (t) => {
  let seen;
  t.mock.method(globalThis, "fetch", async (url, init) => {
    seen = { url: String(url), auth: init.headers.Authorization };
    return reply({ ison: true, brightness: 5 });
  });
  const client = createShellyClient({
    mode: "local", gen: "1", url: "https://s.test", channel: 0,
    username: "u", password: "p", transitionSeconds: 30,
  });
  await client.setLight({ on: true, brightness: 70 });
  assert.equal(seen.url, "https://s.test/light/0?turn=on&transition=5000&brightness=70");
  assert.equal(seen.auth, `Basic ${btoa("u:p")}`);
});

test("meteo: usa Open-Meteo, cachea y degrada sin romper", async (t) => {
  const place = { latitude: 1, longitude: 2 };
  let fail = false;
  t.mock.method(globalThis, "fetch", async () =>
    fail ? reply({}, 429) : reply({ current: { cloud_cover: 80 } }));
  const first = await getCloudCover(place, null, 1_000_000);
  assert.equal(first.cloudCover, 80);
  assert.equal((await getCloudCover(place, first, 1_060_000)).source, "cache");
  fail = true;
  assert.equal((await getCloudCover(place, first, 1_000_000 + 3_600_000)).source, "cache-antigua");
  assert.equal((await getCloudCover(place, first, 1_000_000 + 9_000_000)).cloudCover, 0);
});

test("plantilla: '-' cuenta como vacío y los tokens débiles se rechazan", async () => {
  const { loadConfig } = await import("../src/config.js");
  const { isStrongToken, handleRequest } = await import("../src/http.js");
  const env = {
    LATITUDE: "40", LONGITUDE: "-3", SHELLY_MODE: "local",
    SHELLY_LOCAL_URL: "https://s.test", SHELLY_PASSWORD: "-", CF_ACCESS_CLIENT_ID: "-",
  };
  const { shelly } = loadConfig(env);
  assert.equal(shelly.password, "");
  assert.equal(shelly.accessClientId, "");
  assert.throws(() => loadConfig({ ...env, SHELLY_LOCAL_URL: "-" }), /URL del Shelly/);

  assert.equal(isStrongToken("CAMBIAME"), false);
  assert.equal(isStrongToken("corto"), false);
  assert.equal(isStrongToken("sotano"), true);
  assert.equal(isStrongToken("a".repeat(32)), true);
  const response = await handleRequest(new Request("https://w.test/status"), { API_TOKEN: "CAMBIAME" });
  assert.equal(response.status, 503);
});

test("dashboard: página pública, ubicación protegida y sin ubicación no actúa", async () => {
  const { handleRequest } = await import("../src/http.js");
  const kv = new Map();
  const env = {
    API_TOKEN: "t".repeat(32), SHELLY_SERVER: "x", SHELLY_AUTH_KEY: "k", SHELLY_DEVICE_ID: "d",
    STATE: {
      get: async (key) => (kv.has(key) ? JSON.parse(kv.get(key)) : null),
      put: async (key, value) => void kv.set(key, value),
    },
  };
  const call = (path, init = {}, auth = true) => handleRequest(new Request(`https://w.test${path}`, {
    ...init, headers: auth ? { Authorization: `Bearer ${env.API_TOKEN}` } : {},
  }), env);

  assert.equal((await call("/", {}, false)).status, 200);
  assert.equal((await call("/api/location", {}, false)).status, 401);
  assert.equal((await (await call("/api/location")).json()).location, null);
  assert.equal((await (await call("/run", { method: "POST" })).json()).reason, "sin-ubicacion");

  const bad = await call("/api/location", { method: "PUT", body: '{"latitude":200,"longitude":0}' });
  assert.equal(bad.status, 400);
  await call("/api/location", { method: "PUT", body: '{"latitude":41.4,"longitude":2.17}' });
  const { location } = await (await call("/api/location")).json();
  assert.deepEqual([location.latitude, location.longitude, location.source], [41.4, 2.17, "dashboard"]);
});

test("Shelly desde el dashboard: sin variables, no expone claves ni las redirige", async () => {
  const { handleRequest } = await import("../src/http.js");
  const { loadEffectiveConfig } = await import("../src/settings.js");
  const kv = new Map();
  const env = {
    API_TOKEN: "sotano",
    STATE: {
      get: async (key) => (kv.has(key) ? JSON.parse(kv.get(key)) : null),
      put: async (key, value) => void kv.set(key, value),
    },
  };
  const call = async (path, body) => {
    const response = await handleRequest(new Request(`https://w.test${path}`, {
      method: body ? "PUT" : "GET",
      headers: { Authorization: "Bearer sotano" },
      body: body && JSON.stringify(body),
    }), env);
    return { status: response.status, data: await response.json() };
  };

  assert.equal((await call("/api/location")).status, 200); // entrar sin Shelly configurado
  assert.equal((await call("/api/shelly")).data.configured, false);

  const cloud = { mode: "cloud", server: "https://shelly-1-eu.shelly.cloud", deviceId: "abc123", authKey: "SECRETA" };
  assert.equal((await call("/api/shelly", cloud)).status, 200);
  const read = await call("/api/shelly");
  assert.equal(read.data.configured, true);
  assert.equal(read.data.saved.authKey, true);
  assert.ok(!JSON.stringify(read.data).includes("SECRETA"));

  // Clave vacía: se conserva. Otro dominio: rechazado. Otro servidor: hay que repetir la clave.
  assert.equal((await call("/api/shelly", { ...cloud, authKey: "" })).status, 200);
  assert.equal((await call("/api/shelly", { ...cloud, server: "malo.example.com" })).status, 400);
  const moved = await call("/api/shelly", { ...cloud, server: "shelly-2-eu.shelly.cloud", authKey: "" });
  assert.equal(moved.status, 400);
  assert.equal((await loadEffectiveConfig(env)).shelly.authKey, "SECRETA");

  // Una clave puesta como secreto tampoco se envía a un destino escrito en el dashboard.
  kv.clear();
  Object.assign(env, { SHELLY_LOCAL_URL: "https://mio.test", SHELLY_PASSWORD: "p4ss" });
  await call("/api/shelly", { mode: "local", localUrl: "https://otro.test" });
  assert.equal((await loadEffectiveConfig(env)).shelly.password, "");
});

test("lluvia y tormenta atenúan; atenuación y brillo manual desde el dashboard", async (t) => {
  const { conditionFromCode } = await import("../src/weather.js");
  const { targetBrightness } = await import("../src/brightness.js");
  const { handleRequest } = await import("../src/http.js");
  const { loadEffectiveConfig } = await import("../src/settings.js");
  assert.deepEqual([0, 3, 61, 80, 75, 95, 99].map(conditionFromCode),
    ["seco", "seco", "lluvia", "lluvia", "lluvia", "tormenta", "tormenta"]);

  const curve = { minBrightness: 1, maxBrightness: 100, fullElevation: 30, gamma: 1,
    cloudMaxDimming: 0.25, rainDimming: 0.4, stormDimming: 0.55 };
  assert.equal(targetBrightness(30, 100, curve, "seco"), 75);
  assert.equal(targetBrightness(30, 100, curve, "lluvia"), 60);
  assert.equal(targetBrightness(30, 100, curve, "tormenta"), 45);

  const kv = new Map();
  const env = {
    API_TOKEN: "sotano", SHELLY_SERVER: "s.shelly.cloud", SHELLY_AUTH_KEY: "k", SHELLY_DEVICE_ID: "d",
    STATE: {
      get: async (key) => (kv.has(key) ? JSON.parse(kv.get(key)) : null),
      put: async (key, value) => void kv.set(key, value),
    },
  };
  const sent = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    sent.push(JSON.parse(init.body));
    return reply({});
  });
  const call = async (method, path, body) => {
    const response = await handleRequest(new Request(`https://w.test${path}`, {
      method, headers: { Authorization: "Bearer sotano" }, body: body && JSON.stringify(body),
    }), env);
    return { status: response.status, data: await response.json() };
  };

  assert.deepEqual((await call("GET", "/api/light")).data, { cloud: 25, rain: 40, storm: 55 });
  assert.equal((await call("PUT", "/api/light", { cloud: 10, rain: 50, storm: 80 })).status, 200);
  assert.equal((await call("PUT", "/api/light", { cloud: 10, rain: 90, storm: 80 })).status, 400);
  assert.equal((await loadEffectiveConfig(env)).curve.rainDimming, 0.5);

  assert.equal((await call("POST", "/api/manual", { on: true, brightness: 0 })).status, 400);
  const manual = await call("POST", "/api/manual", { on: true, brightness: 35 });
  assert.equal(manual.data.action, "set");
  assert.equal(sent.at(-1).brightness, 35);
  assert.deepEqual(JSON.parse(kv.get("circadian:state:v1")).override.observed, { on: true, brightness: 35 });
});
