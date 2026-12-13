import { ConfigError } from "./config.js";
import { runCycle } from "./controller.js";
import { handleRequest } from "./http.js";
import { loadEffectiveConfig } from "./settings.js";

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      (async () => {
        let config;
        try {
          config = await loadEffectiveConfig(env);
        } catch (error) {
          if (!(error instanceof ConfigError)) throw error;
          console.log(`Sin configurar: ${error.message}. Abre el dashboard.`);
          return;
        }
        const report = await runCycle(env, config, { trigger: "cron" });
        console.log(JSON.stringify(report));
        if (report.action === "error") console.error(report.reason, report.error);
      })(),
    );
  },

  async fetch(request, env) {
    return handleRequest(request, env);
  },
};
