export const NIGHT_ELEVATION = -6; // fin del crepúsculo civil

const smoothstep = (x) => x * x * (3 - 2 * x);

/** Brillo con cielo despejado: 0 por debajo de -6°, curva suave min..max por encima. */
export function clearSkyBrightness(elevation, curve) {
  if (elevation < NIGHT_ELEVATION) return 0;
  const { minBrightness, maxBrightness, fullElevation, gamma } = curve;
  const x = Math.min(1, (elevation - NIGHT_ELEVATION) / (fullElevation - NIGHT_ELEVATION));
  return minBrightness + (maxBrightness - minBrightness) * smoothstep(x) ** gamma;
}

/** Aplica la nubosidad (0-100) y redondea. De día nunca baja del mínimo. */
export function targetBrightness(elevation, cloudCover, curve) {
  const clear = clearSkyBrightness(elevation, curve);
  if (clear === 0) return 0;
  const clouds = Math.min(100, Math.max(0, cloudCover)) / 100;
  const dimmed = clear * (1 - curve.cloudMaxDimming * clouds);
  return Math.round(Math.max(curve.minBrightness, dimmed));
}
