/** Acceso HTTP directo al Shelly (a través de un túnel o endpoint público protegido). */
import { digestHeader, parseChallenge } from "./digest.js";
import { normalizeLight } from "./normalize.js";

export function createLocalClient(config) {
  function baseHeaders() {
    const headers = {};
    if (config.accessClientId && config.accessClientSecret) {
      headers["CF-Access-Client-Id"] = config.accessClientId;
      headers["CF-Access-Client-Secret"] = config.accessClientSecret;
    }
    if (config.gen === "1" && config.password) {
      headers.Authorization = `Basic ${btoa(`${config.username}:${config.password}`)}`;
    }
    return headers;
  }

  async function get(path, params) {
    const url = new URL(config.url + path);
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));

    const send = (headers) =>
      fetch(url, { headers, redirect: "manual", signal: AbortSignal.timeout(10_000) });

    let response = await send(baseHeaders());

    if (response.status === 401 && config.gen === "2" && config.password) {
      const challenge = parseChallenge(response.headers.get("WWW-Authenticate"));
      if (challenge) {
        const authorization = await digestHeader({
          challenge,
          method: "GET",
          uri: url.pathname + url.search,
          username: "admin", // en Gen2+ el usuario es siempre "admin"
          password: config.password,
        });
        response = await send({ ...baseHeaders(), Authorization: authorization });
      }
    }

    if (!response.ok) throw new Error(`Shelly local HTTP ${response.status} en ${path}`);
    return response.json();
  }

  const gen1 = {
    async getStatus() {
      return normalizeLight(await get(`/light/${config.channel}`, {}));
    },
    async setLight({ on, brightness }) {
      const params = {
        turn: on ? "on" : "off",
        transition: Math.min(5000, Math.round(config.transitionSeconds * 1000)), // ms
      };
      if (on) params.brightness = brightness;
      await get(`/light/${config.channel}`, params);
    },
  };

  const gen2 = {
    async getStatus() {
      return normalizeLight(await get("/rpc/Light.GetStatus", { id: config.channel }));
    },
    async setLight({ on, brightness }) {
      const params = { id: config.channel, on, transition_duration: config.transitionSeconds };
      if (on) params.brightness = brightness;
      await get("/rpc/Light.Set", params);
    },
  };

  return config.gen === "1" ? gen1 : gen2;
}
