import { BUILD_VERSION } from "@/lib/build-info";
import type { APIRoute } from "astro";
import { allModels, browserModels, devices, meta } from "@/lib/data";
import { json } from "@/lib/api";
import { hostedModels } from "@/lib/hosted-models";
import { NOODLE_M4_JSON } from "@/lib/noodle-m4";

// API catalog: the discovery entry point for AI agents.
export const GET: APIRoute = ({ site }) => {
  const origin = (site ?? new URL("https://localmodel.run")).origin;
  return json({
    name: "localmodel.run API",
    description:
      "Check local model hardware fit, browse hosted API rates, and find the right tool. Free, no auth.",
    version: "1",
    site_version: BUILD_VERSION, updated: meta.updated,
    counts: {
      models: allModels.length,
      devices: devices.length,
      browser_models: browserModels.length,
      hosted_models: hostedModels.length,
    },
    endpoints: {
      models: `${origin}/api/models.json`,
      devices: `${origin}/api/devices.json`,
      browser_models: `${origin}/api/browser-models.json`,
      local_vs_cloud: `${origin}/api/local-vs-cloud.json`,
      hosted_models: `${origin}/api/hosted-models.json`,
      mac_mini_m4_benchmarks: `${origin}${NOODLE_M4_JSON}`,
      can_i_run: `${origin}/api/can-i-run/{model}.json`,
      example: `${origin}/api/can-i-run/llama-3.1-8b.json`,
      openapi: `${origin}/api/openapi.json`,
    },
    discovery: {
      llms_txt: `${origin}/llms.txt`,
      llms_full_txt: `${origin}/llms-full.txt`,
      agent_card: `${origin}/.well-known/agent.json`,
      sitemap: `${origin}/sitemap-index.xml`,
    },
    methodology: `${origin}/methodology`,
    note: "Compatibility memory figures are estimates. The Mac mini benchmark endpoint contains measurements from the coding smoke test.",
    license: "Data CC BY 4.0 with attribution to localmodel.run. The local-versus-cloud benchmark also requires Arena attribution; see its source and license fields.",
  });
};
