/** Dashboard (público, sin datos) y API protegida con `Authorization: Bearer <API_TOKEN>`. */
import { ConfigError } from "./config.js";
import { lastRun, resume, runCycle, setManual } from "./controller.js";
import { CLIENT_JS } from "./dashboard/client.js";
import { CSS, HTML } from "./dashboard/page.js";
import { isValidLocation, loadLocation, saveLocation } from "./location.js";
import { describeLight, describeSettings, loadEffectiveConfig, saveLight, saveSettings } from "./settings.js";
import { sha256Hex } from "./shelly/digest.js";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

/** Rechaza tokens vacíos, cortos o dejados con el valor de ejemplo. */
export function isStrongToken(token) {
  return typeof token === "string" && token.length >= 6 && !/^cambia/i.test(token);
}

async function authorized(request, env) {
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  // Se comparan hashes de longitud fija para no filtrar información por tiempos.
  const [a, b] = await Promise.all([sha256Hex(token), sha256Hex(env.API_TOKEN)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const ASSETS = {
  "/": [HTML, "text/html"],
  "/app.js": [CLIENT_JS, "text/javascript"],
  "/app.css": [CSS, "text/css"],
};

const SECURITY_HEADERS = {
  "Content-Security-Policy": [
    "default-src 'none'",
    "script-src 'self' https://cdn.jsdelivr.net",
    "style-src 'self' https://cdn.jsdelivr.net",
    "img-src https://tile.openstreetmap.org https://cdn.jsdelivr.net data:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join("; "),
  // OpenStreetMap exige Referer en las teselas; solo se envía el dominio.
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(self)",
  "X-Content-Type-Options": "nosniff",
};

const readBody = (request) => request.json().catch(() => null);

/** La ubicación se puede elegir antes de haber configurado el Shelly. */
async function getLocation(env) {
  const number = (value) => (String(value ?? "").trim() === "" ? null : Number(value));
  const fallback = { latitude: number(env.LATITUDE), longitude: number(env.LONGITUDE) };
  return { location: await loadLocation(env, fallback) };
}

async function putLocation(env, request) {
  const body = await readBody(request);
  if (!isValidLocation(body?.latitude, body?.longitude)) {
    return json({ error: "coordenadas no válidas" }, 400);
  }
  return { location: await saveLocation(env, body.latitude, body.longitude) };
}

async function putShelly(env, request) {
  return save(saveSettings, env, request);
}

async function postManual(env, request) {
  const body = await readBody(request);
  const on = body?.on;
  const brightness = on ? body?.brightness : 0;
  if (typeof on !== "boolean" || (on && !(Number.isInteger(brightness) && brightness >= 1 && brightness <= 100))) {
    return json({ error: "indica on y un brillo entero de 1 a 100" }, 400);
  }
  return setManual(env, await loadEffectiveConfig(env), { on, brightness });
}

async function save(store, env, request) {
  try {
    await store(env, await readBody(request));
  } catch (error) {
    if (error instanceof ConfigError) return json({ error: error.message }, 400);
    throw error;
  }
  return { saved: true };
}

const ROUTES = {
  "GET /api/location": getLocation,
  "PUT /api/location": putLocation,
  "GET /api/shelly": (env) => describeSettings(env),
  "PUT /api/shelly": putShelly,
  "GET /api/light": (env) => describeLight(env),
  "PUT /api/light": (env, request) => save(saveLight, env, request),
  "POST /api/manual": postManual,
  "GET /status": async (env) => ({
    now: await runCycle(env, await loadEffectiveConfig(env), { preview: true, trigger: "http" }),
    lastRun: await lastRun(env),
  }),
  "POST /run": async (env) => runCycle(env, await loadEffectiveConfig(env), { trigger: "http" }),
  "POST /resume": async (env) => resume(env, await loadEffectiveConfig(env)),
};

export async function handleRequest(request, env) {
  const { pathname } = new URL(request.url);
  const asset = request.method === "GET" && Object.hasOwn(ASSETS, pathname) && ASSETS[pathname];
  if (asset) {
    const [body, type] = asset;
    return new Response(body, {
      headers: { ...SECURITY_HEADERS, "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-cache" },
    });
  }

  if (!isStrongToken(env.API_TOKEN)) {
    return json({ error: "API_TOKEN sin configurar, de ejemplo o con menos de 6 caracteres" }, 503);
  }
  // Frena la fuerza bruta: se cuenta cada llamada a la API, acierte o no el token.
  if (env.LOGIN_LIMIT) {
    const key = request.headers.get("CF-Connecting-IP") || "local";
    const { success } = await env.LOGIN_LIMIT.limit({ key });
    if (!success) return json({ error: "demasiados intentos, espera un minuto" }, 429);
  }
  if (!(await authorized(request, env))) return json({ error: "no autorizado" }, 401);

  const route = ROUTES[`${request.method} ${pathname}`];
  if (!route) return json({ error: "no encontrado", rutas: Object.keys(ROUTES) }, 404);

  try {
    const result = await route(env, request);
    return result instanceof Response ? result : json(result);
  } catch (error) {
    const kind = error instanceof ConfigError ? "configuración" : "interno";
    return json({ error: kind, detalle: error.message }, 500);
  }
}
