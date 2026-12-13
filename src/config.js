/** Lee y valida las variables de entorno. Falla pronto y con un mensaje claro. */
export class ConfigError extends Error {}

/** Un "-" significa "no uso este campo" (los formularios de despliegue pueden exigir un valor). */
function text(env, name) {
  const value = String(env[name] ?? "").trim();
  return value === "-" ? "" : value;
}

function num(env, name, fallback, min, max) {
  const raw = text(env, name);
  if (raw === "") {
    if (fallback === undefined) throw new ConfigError(`Falta la variable ${name}`);
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new ConfigError(`${name} debe ser un número entre ${min} y ${max}`);
  }
  return value;
}

function oneOf(env, name, fallback, allowed) {
  const value = String(env[name] || fallback).trim().toLowerCase();
  if (!allowed.includes(value)) {
    throw new ConfigError(`${name} debe ser uno de: ${allowed.join(", ")}`);
  }
  return value;
}

const LABELS = {
  SHELLY_SERVER: "el servidor de Shelly Cloud",
  SHELLY_AUTH_KEY: "la clave de autorización",
  SHELLY_DEVICE_ID: "el ID del dispositivo",
  SHELLY_LOCAL_URL: "la URL del Shelly",
};

function required(env, name) {
  const value = text(env, name);
  if (!value) throw new ConfigError(`Falta ${LABELS[name] || name}`);
  return value;
}

function baseUrl(value) {
  const withScheme = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return withScheme.replace(/\/+$/, "");
}

export function loadConfig(env) {
  const mode = oneOf(env, "SHELLY_MODE", "cloud", ["cloud", "local"]);

  const shelly = {
    mode,
    channel: num(env, "SHELLY_CHANNEL", 0, 0, 7),
    transitionSeconds: num(env, "TRANSITION_SECONDS", 5, 0, 300),
  };

  if (mode === "cloud") {
    shelly.server = baseUrl(required(env, "SHELLY_SERVER"));
    shelly.authKey = required(env, "SHELLY_AUTH_KEY");
    shelly.deviceId = required(env, "SHELLY_DEVICE_ID");
  } else {
    shelly.url = baseUrl(required(env, "SHELLY_LOCAL_URL"));
    shelly.gen = oneOf(env, "SHELLY_GEN", "2", ["1", "2"]);
    shelly.username = text(env, "SHELLY_USERNAME") || "admin";
    shelly.password = text(env, "SHELLY_PASSWORD");
    shelly.accessClientId = text(env, "CF_ACCESS_CLIENT_ID");
    shelly.accessClientSecret = text(env, "CF_ACCESS_CLIENT_SECRET");
  }

  const minBrightness = num(env, "MIN_BRIGHTNESS", 1, 1, 100);

  return {
    // Opcionales: lo normal es elegir la ubicación en el dashboard.
    latitude: num(env, "LATITUDE", null, -90, 90),
    longitude: num(env, "LONGITUDE", null, -180, 180),
    curve: {
      minBrightness,
      maxBrightness: num(env, "MAX_BRIGHTNESS", 100, minBrightness, 100),
      fullElevation: num(env, "FULL_ELEVATION_DEG", 30, 1, 90),
      gamma: num(env, "CURVE_GAMMA", 1, 0.1, 5),
      cloudMaxDimming: num(env, "CLOUD_MAX_DIMMING", 0.25, 0, 0.8),
      rainDimming: num(env, "RAIN_DIMMING", 0.4, 0, 0.8),
      stormDimming: num(env, "STORM_DIMMING", 0.55, 0, 0.8),
    },
    override: {
      mode: oneOf(env, "MANUAL_OVERRIDE_MODE", "either", ["timer", "cycle", "either"]),
      graceMinutes: num(env, "MANUAL_GRACE_MINUTES", 120, 5, 1440),
      tolerance: num(env, "BRIGHTNESS_TOLERANCE", 2, 0, 20),
      settleSeconds: num(env, "SETTLE_SECONDS", 60, 0, 240),
    },
    dryRun: String(env.DRY_RUN).toLowerCase() === "true",
    shelly,
  };
}
