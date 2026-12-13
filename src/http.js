/** Endpoint de diagnóstico y control, protegido con `Authorization: Bearer <API_TOKEN>`. */
import { ConfigError, loadConfig } from "./config.js";
import { lastRun, resume, runCycle } from "./controller.js";
import { sha256Hex } from "./shelly/digest.js";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

async function authorized(request, env) {
  if (!env.API_TOKEN) return false; // sin token configurado, todo cerrado
  const header = request.headers.get("Authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  // Se comparan hashes de longitud fija para no filtrar información por tiempos.
  const [a, b] = await Promise.all([sha256Hex(token), sha256Hex(env.API_TOKEN)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const ROUTES = {
  "GET /status": async (env, config) => ({
    now: await runCycle(env, config, { preview: true, trigger: "http" }),
    lastRun: await lastRun(env),
  }),
  "POST /run": (env, config) => runCycle(env, config, { trigger: "http" }),
  "POST /resume": (env, config) => resume(env, config),
};

export async function handleRequest(request, env) {
  if (!(await authorized(request, env))) return json({ error: "no autorizado" }, 401);

  const { pathname } = new URL(request.url);
  const route = ROUTES[`${request.method} ${pathname}`];
  if (!route) return json({ error: "no encontrado", rutas: Object.keys(ROUTES) }, 404);

  try {
    return json(await route(env, loadConfig(env)));
  } catch (error) {
    const kind = error instanceof ConfigError ? "configuración" : "interno";
    return json({ error: kind, detalle: error.message }, 500);
  }
}
