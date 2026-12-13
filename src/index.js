import { loadConfig } from "./config.js";
import { runCycle } from "./controller.js";
import { handleRequest } from "./http.js";

export default {
  async scheduled(controller, env, ctx) {
    ctx.waitUntil(
      (async () => {
        const report = await runCycle(env, loadConfig(env), { trigger: "cron" });
        console.log(JSON.stringify(report));
        if (report.action === "error") console.error(report.reason, report.error);
      })(),
    );
  },

  async fetch(request, env) {
    return handleRequest(request, env);
  },
};
