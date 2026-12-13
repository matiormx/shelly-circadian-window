/** Orquesta un ciclo: sol + nubes -> estado del dimmer -> decisión -> orden -> KV. */
import { NIGHT_ELEVATION, targetBrightness } from "./brightness.js";
import { loadLocation } from "./location.js";
import { decide, startOverride } from "./override.js";
import { createShellyClient } from "./shelly/index.js";
import { solarElevation } from "./solar.js";
import { loadState, saveState } from "./state.js";
import { getCloudCover } from "./weather.js";

const iso = (ms) => (ms ? new Date(ms).toISOString() : null);

const deviceId = ({ mode, server, url, deviceId: id, channel }) =>
  [mode, server || url, id, channel].join("|");

function describeOverride(override) {
  if (!override) return null;
  return { ...override, since: iso(override.since), until: iso(override.until) };
}

/**
 * @param {object} opts
 * @param {boolean} opts.preview  solo diagnóstico: ni envía órdenes ni escribe en KV
 * @param {boolean} opts.force    ignora y borra la anulación manual
 * @param {string}  opts.trigger  "cron" | "http"
 */
export async function runCycle(env, config, { preview = false, force = false, trigger }) {
  const now = Date.now();
  const location = await loadLocation(env, config);
  if (!location) {
    return { at: iso(now), trigger, preview, action: "skip", reason: "sin-ubicacion" };
  }
  const state = await loadState(env);
  const device = deviceId(config.shelly);
  if (state.device && state.device !== device) {
    Object.assign(state, { expected: null, uncertain: null, override: null, commandedAt: 0 });
  }
  state.device = device;

  const elevation = solarElevation(new Date(now), location.latitude, location.longitude);
  const weather = await getCloudCover(location, state.weather, now);
  const target = targetBrightness(elevation, weather.cloudCover, config.curve, weather.condition);
  const phase = target > 0 ? "day" : "night";
  const desired = target > 0 ? { on: true, brightness: target } : { on: false, brightness: 0 };
  if (weather.fetchedAt) {
    const { source, error, ...cacheable } = weather;
    state.weather = cacheable;
  }

  const report = {
    at: iso(now),
    trigger,
    preview,
    dryRun: config.dryRun,
    solar: { elevation: Math.round(elevation * 100) / 100, phase },
    weather: { cloudCover: weather.cloudCover, condition: weather.condition ?? "seco", source: weather.source, error: weather.error },
    target: desired,
  };

  const finish = async (action, reason, extra = {}) => {
    Object.assign(report, { action, reason }, extra);
    report.override = describeOverride(state.override);
    if (!preview) {
      state.lastRun = {
        at: report.at, trigger, action, reason, target: desired,
        actual: report.actual ?? null, error: report.error ?? null,
      };
      await saveState(env, state);
    }
    return report;
  };

  const shelly = createShellyClient(config.shelly);
  let actual;
  try {
    actual = await shelly.getStatus();
  } catch (error) {
    return finish("error", "no-se-pudo-leer-el-shelly", { error: error.message });
  }
  report.actual = actual;
  if (!actual.online) return finish("skip", "dispositivo-offline");

  const decision = decide({
    state, actual, phase, now, options: config.override, force,
  });

  // En vista previa o simulación no se toca el estado de control.
  if (preview || config.dryRun) {
    report.override = describeOverride(decision.override);
    const result = { ...report, action: decision.action, reason: decision.reason };
    if (!preview) await finish("dry-run", decision.reason);
    return result;
  }

  state.override = decision.override;
  if (decision.action !== "apply") return finish(decision.action, decision.reason);

  const alreadyThere =
    actual.on === desired.on && (!desired.on || actual.brightness === desired.brightness);
  if (alreadyThere) {
    state.expected = desired;
    state.uncertain = null;
    return finish("unchanged", decision.reason);
  }

  try {
    await shelly.setLight(desired);
  } catch (error) {
    // Puede haber llegado igualmente: se recuerda para no confundirla con algo manual.
    state.expected = { on: actual.on, brightness: actual.brightness };
    state.uncertain = desired;
    state.commandedAt = now;
    return finish("error", "fallo-al-enviar", { error: error.message });
  }

  state.expected = desired;
  state.uncertain = null;
  state.commandedAt = Date.now();
  return finish("set", decision.reason);
}

/** Brillo elegido en el dashboard: se envía ya y cuenta como anulación manual. */
export async function setManual(env, config, desired) {
  if (config.dryRun) return { action: "skip", reason: "DRY_RUN activo" };
  try {
    await createShellyClient(config.shelly).setLight(desired);
  } catch (error) {
    return { action: "error", reason: "fallo-al-enviar", error: error.message };
  }

  const now = Date.now();
  const location = await loadLocation(env, config);
  const phase = location &&
    solarElevation(new Date(now), location.latitude, location.longitude) >= NIGHT_ELEVATION
    ? "day" : "night";
  const state = await loadState(env);
  state.device = deviceId(config.shelly);
  state.override = startOverride(desired, phase, now, config.override, "dashboard");
  state.commandedAt = now;
  await saveState(env, state);
  return { action: "set", reason: "manual", override: describeOverride(state.override) };
}

/** Borra la anulación manual y devuelve el control en el acto. */
export async function resume(env, config) {
  return runCycle(env, config, { force: true, trigger: "http" });
}

export async function lastRun(env) {
  return (await loadState(env)).lastRun;
}
