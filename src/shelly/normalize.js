/** Convierte las respuestas Gen1 / Gen2+ a un formato único. */
export function normalizeLight(raw) {
  const on = raw?.output ?? raw?.ison;
  if (typeof on !== "boolean" || typeof raw.brightness !== "number") {
    throw new Error("Respuesta de Shelly sin estado de luz (revisa canal y generación)");
  }
  return { online: true, on, brightness: raw.brightness, source: raw.source ?? null };
}
