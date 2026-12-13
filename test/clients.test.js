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
