/** Nubosidad actual desde Open-Meteo, con caché en el estado y degradación segura. */
const FRESH_MS = 15 * 60_000;
const STALE_MS = 2 * 60 * 60_000;

export async function getCloudCover(config, cached, now = Date.now()) {
  const sameplace =
    cached && cached.latitude === config.latitude && cached.longitude === config.longitude;

  if (sameplace && now - cached.fetchedAt < FRESH_MS) {
    return { ...cached, source: "cache" };
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(config.latitude));
  url.searchParams.set("longitude", String(config.longitude));
  url.searchParams.set("current", "cloud_cover");

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`);
    const data = await response.json();
    const cloudCover = data?.current?.cloud_cover;
    if (typeof cloudCover !== "number") throw new Error("Open-Meteo sin cloud_cover");

    return {
      cloudCover,
      fetchedAt: now,
      latitude: config.latitude,
      longitude: config.longitude,
      source: "open-meteo",
    };
  } catch (error) {
    if (sameplace && now - cached.fetchedAt < STALE_MS) {
      return { ...cached, source: "cache-antigua", error: error.message };
    }
    // Sin datos: se asume despejado. La meteo nunca debe bloquear la luz.
    return { cloudCover: 0, fetchedAt: 0, source: "sin-datos", error: error.message };
  }
}
