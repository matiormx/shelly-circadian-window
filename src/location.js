/**
 * Ubicación: la guardada desde el dashboard (KV) manda; las variables
 * LATITUDE / LONGITUDE quedan como alternativa opcional.
 * Usa su propia clave para que el cron nunca la sobrescriba.
 */
const KEY = "circadian:location:v1";

export function isValidLocation(latitude, longitude) {
  return (
    typeof latitude === "number" && typeof longitude === "number" &&
    Number.isFinite(latitude) && Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180
  );
}

export async function loadLocation(env, config) {
  const stored = await env.STATE.get(KEY, "json");
  if (stored && isValidLocation(stored.latitude, stored.longitude)) {
    return { ...stored, source: "dashboard" };
  }
  if (isValidLocation(config.latitude, config.longitude)) {
    return { latitude: config.latitude, longitude: config.longitude, source: "variables" };
  }
  return null;
}

export async function saveLocation(env, latitude, longitude) {
  if (!isValidLocation(latitude, longitude)) throw new RangeError("Coordenadas no válidas");
  const location = { latitude, longitude, updatedAt: new Date().toISOString() };
  await env.STATE.put(KEY, JSON.stringify(location));
  return { ...location, source: "dashboard" };
}
