/**
 * Detección de anulación manual. Lógica pura (sin red ni KV), fácil de probar.
 *
 * Idea: el Worker recuerda lo último que ordenó. Si el dimmer no está así,
 * lo ha cambiado otra persona o sistema y el Worker se aparta.
 */
export function matches(actual, expected, tolerance) {
  if (!actual || !expected) return false;
  if (actual.on !== expected.on) return false;
  if (!expected.on) return true; // apagado: el brillo memorizado da igual
  return Math.abs(actual.brightness - expected.brightness) <= tolerance;
}

export function startOverride(actual, phase, now, options, reason) {
  return {
    since: now,
    until: options.mode === "cycle" ? null : now + options.graceMinutes * 60_000,
    phase,
    observed: { on: actual.on, brightness: actual.brightness },
    reason,
  };
}

function overrideEnded(override, phase, now, mode) {
  const timeUp = override.until !== null && now >= override.until;
  const newPhase = override.phase !== phase;
  if (mode === "timer") return timeUp;
  if (mode === "cycle") return newPhase;
  return timeUp || newPhase;
}

/**
 * @returns {{action: "apply"|"hold"|"wait", reason: string, override: object|null}}
 */
export function decide({ state, actual, phase, now, options, force = false }) {
  if (force) return { action: "apply", reason: "forzado", override: null };

  const current = state.override;
  if (current) {
    // Justo después de una orden del dashboard el estado leído puede ir atrasado.
    if (current.reason === "dashboard" && now - current.since < options.settleSeconds * 1000) {
      return { action: "hold", reason: "anulacion-activa", override: current };
    }
    // Un nuevo ajuste durante la anulación reinicia el tiempo de gracia.
    if (!matches(actual, current.observed, options.tolerance)) {
      return {
        action: "hold",
        reason: "nuevo-ajuste-manual",
        override: startOverride(actual, phase, now, options, "nuevo-ajuste-manual"),
      };
    }
    if (overrideEnded(current, phase, now, options.mode)) {
      return { action: "apply", reason: "fin-anulacion", override: null };
    }
    return { action: "hold", reason: "anulacion-activa", override: current };
  }

  if (!state.expected) return { action: "apply", reason: "primer-control", override: null };

  if (state.commandedAt && now - state.commandedAt < options.settleSeconds * 1000) {
    return { action: "wait", reason: "asentando-orden-anterior", override: null };
  }

  // Tras un corte de luz el Shelly arranca con source "init": no es un cambio manual.
  if (actual.source === "init") {
    return { action: "apply", reason: "reinicio-del-dispositivo", override: null };
  }

  // `uncertain` = orden que falló o expiró, pero que quizá llegó al dispositivo.
  if (
    matches(actual, state.expected, options.tolerance) ||
    matches(actual, state.uncertain, options.tolerance)
  ) {
    return { action: "apply", reason: "control-automatico", override: null };
  }

  return {
    action: "hold",
    reason: "cambio-manual-detectado",
    override: startOverride(actual, phase, now, options, "cambio-manual-detectado"),
  };
}
