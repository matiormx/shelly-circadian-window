/** Persistencia en Workers KV (una sola clave, una escritura por ciclo). */
const KEY = "circadian:state:v1";

export const emptyState = () => ({
  expected: null,
  uncertain: null,
  commandedAt: 0,
  override: null,
  weather: null,
  lastRun: null,
});

export async function loadState(env) {
  if (!env.STATE) throw new Error("Falta el binding KV 'STATE' en wrangler.toml");
  const stored = await env.STATE.get(KEY, "json");
  return { ...emptyState(), ...(stored || {}) };
}

export async function saveState(env, state) {
  await env.STATE.put(KEY, JSON.stringify(state));
}
