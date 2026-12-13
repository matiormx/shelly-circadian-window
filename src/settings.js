/**
 * Datos del Shelly guardados desde el dashboard (KV). Mandan sobre las variables del Worker.
 *
 * Regla de seguridad: una clave guardada solo vale para el servidor o URL con el que se
 * introdujo. Quien adivine la contraseña no puede redirigirla a otro destino.
 */
import { ConfigError, loadConfig } from "./config.js";

const KEY = "circadian:shelly:v1";

const LIGHT_KEY = "circadian:light:v1";

/** Porcentajes de atenuación que se regulan desde el dashboard. */
const LIGHT_FIELDS = {
  cloud: ["CLOUD_MAX_DIMMING", "cloudMaxDimming", 0.25],
  rain: ["RAIN_DIMMING", "rainDimming", 0.4],
  storm: ["STORM_DIMMING", "stormDimming", 0.55],
};

const DESTINATIONS = {
  SHELLY_SERVER: ["SHELLY_AUTH_KEY"],
  SHELLY_LOCAL_URL: ["SHELLY_PASSWORD", "CF_ACCESS_CLIENT_ID", "CF_ACCESS_CLIENT_SECRET"],
};

const host = (value) =>
  String(value ?? "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();

const readStored = async (env) => (await env.STATE.get(KEY, "json")) || {};

function merge(env, stored) {
  const merged = { ...env, ...stored };
  for (const [destination, secrets] of Object.entries(DESTINATIONS)) {
    if (!stored[destination] || host(stored[destination]) === host(env[destination])) continue;
    for (const secret of secrets) if (!stored[secret]) delete merged[secret];
  }
  return merged;
}

const readLight = async (env) => (await env.STATE.get(LIGHT_KEY, "json")) || {};

export async function loadEffectiveConfig(env) {
  return loadConfig({ ...merge(env, await readStored(env)), ...(await readLight(env)) });
}

export async function describeLight(env) {
  const stored = await readLight(env);
  const entries = Object.entries(LIGHT_FIELDS).map(([name, [variable, , fallback]]) => {
    const value = Number(stored[variable] ?? env[variable] ?? fallback);
    return [name, Math.round(value * 100)];
  });
  return Object.fromEntries(entries);
}

export async function saveLight(env, input) {
  const next = {};
  for (const [name, [variable]] of Object.entries(LIGHT_FIELDS)) {
    const percent = input?.[name];
    if (typeof percent !== "number" || !(percent >= 0 && percent <= 80)) {
      throw new ConfigError("La atenuación debe estar entre 0 y 80%");
    }
    next[variable] = String(percent / 100);
  }
  await env.STATE.put(LIGHT_KEY, JSON.stringify(next));
}

/** Lo que ve el dashboard. Las claves nunca se devuelven, solo si están puestas. */
export async function describeSettings(env) {
  const merged = merge(env, await readStored(env));
  const show = (name) => (merged[name] && merged[name] !== "-" ? String(merged[name]) : "");
  let problem = null;
  try {
    loadConfig(merged);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    problem = error.message;
  }
  return {
    configured: !problem,
    problem,
    values: {
      mode: show("SHELLY_MODE") || "cloud",
      server: show("SHELLY_SERVER"),
      deviceId: show("SHELLY_DEVICE_ID"),
      localUrl: show("SHELLY_LOCAL_URL"),
      gen: show("SHELLY_GEN") || "2",
    },
    saved: {
      authKey: Boolean(show("SHELLY_AUTH_KEY")),
      password: Boolean(show("SHELLY_PASSWORD")),
      accessClientId: Boolean(show("CF_ACCESS_CLIENT_ID")),
      accessClientSecret: Boolean(show("CF_ACCESS_CLIENT_SECRET")),
    },
  };
}

function cloudServer(value) {
  const name = host(value);
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.shelly\.cloud$/.test(name)) {
    throw new ConfigError("El servidor debe acabar en .shelly.cloud (cópialo de la app Shelly)");
  }
  return name;
}

function localUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new ConfigError("La URL del Shelly no es válida");
  }
  if (url.protocol !== "https:") throw new ConfigError("La URL del Shelly debe empezar por https://");
  return url.href.replace(/\/+$/, "");
}

/** Guarda lo que llega del formulario. Un campo de clave vacío conserva el valor anterior. */
export async function saveSettings(env, input) {
  const field = (name) => String(input?.[name] ?? "").trim().slice(0, 600);
  const stored = await readStored(env);
  const before = merge(env, stored);
  const next = { ...stored };

  const mode = field("mode") === "local" ? "local" : "cloud";
  next.SHELLY_MODE = mode;

  const destination = mode === "cloud" ? "SHELLY_SERVER" : "SHELLY_LOCAL_URL";
  next[destination] =
    mode === "cloud" ? cloudServer(field("server")) : localUrl(field("localUrl"));
  if (host(next[destination]) !== host(before[destination])) {
    for (const secret of DESTINATIONS[destination]) delete next[secret];
  }

  if (mode === "cloud") {
    next.SHELLY_DEVICE_ID = field("deviceId");
    if (field("authKey")) next.SHELLY_AUTH_KEY = field("authKey");
  } else {
    next.SHELLY_GEN = field("gen") === "1" ? "1" : "2";
    if (field("password")) next.SHELLY_PASSWORD = field("password");
    if (field("accessClientId")) next.CF_ACCESS_CLIENT_ID = field("accessClientId");
    if (field("accessClientSecret")) next.CF_ACCESS_CLIENT_SECRET = field("accessClientSecret");
  }

  loadConfig(merge(env, next)); // no se guarda una configuración incompleta
  await env.STATE.put(KEY, JSON.stringify(next));
}
