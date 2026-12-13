/**
 * Interfaz común de los clientes:
 *   getStatus() -> { online, on, brightness, source }
 *   setLight({ on, brightness }) -> void
 */
import { createCloudClient } from "./cloud.js";
import { createLocalClient } from "./local.js";

export function createShellyClient(shellyConfig) {
  return shellyConfig.mode === "cloud"
    ? createCloudClient(shellyConfig)
    : createLocalClient(shellyConfig);
}
