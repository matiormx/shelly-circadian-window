/** Shelly Cloud Control API v2. Límite: 1 petición por segundo. */
import { normalizeLight } from "./normalize.js";

const MIN_GAP_MS = 1100;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createCloudClient(config) {
  let lastRequest = 0;

  async function post(path, body, retry = true) {
    const wait = lastRequest + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();

    // La auth_key va en la query (así lo exige la API): nunca se registra la URL.
    const url = `${config.server}${path}?auth_key=${encodeURIComponent(config.authKey)}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });

    if (response.status === 429 && retry) {
      await sleep(MIN_GAP_MS);
      return post(path, body, false);
    }

    const text = await response.text();
    if (!response.ok) {
      throw new Error(`Shelly Cloud HTTP ${response.status}: ${text.slice(0, 200)}`);
    }
    return text ? JSON.parse(text) : null;
  }

  return {
    async getStatus() {
      const data = await post("/v2/devices/api/get", {
        ids: [config.deviceId],
        select: ["status"],
      });
      const list = Array.isArray(data) ? data : data?.data;
      const device = list?.find(
        (d) => String(d.id).toLowerCase() === config.deviceId.toLowerCase(),
      );
      if (!device) throw new Error("Shelly Cloud no devuelve el dispositivo (revisa el ID)");
      if (!device.online) return { online: false, on: false, brightness: 0, source: null };

      // Gen2+: status["light:N"]. Gen1: status.lights[N].
      const raw =
        device.status?.[`light:${config.channel}`] ?? device.status?.lights?.[config.channel];
      return normalizeLight(raw);
    },

    async setLight({ on, brightness }) {
      const body = { id: config.deviceId, channel: config.channel, on };
      if (on) body.brightness = brightness;
      await post("/v2/devices/api/set/light", body);
    },
  };
}
