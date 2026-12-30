import type { APIRoute } from "astro";
import { allModels, browserModels, devices, meta } from "@/lib/data";
import { json } from "@/lib/api";
import { NOODLE_M4_JSON } from "@/lib/noodle-m4";

// OpenAPI 3.1 description of the existing read-only data API. Lets API directories
// (APIs.guru, PublicAPIs.dev, RapidAPI) list us and lets agents/codegen consume the
// endpoints. Generated from the live data so counts + the example stay current.
export const GET: APIRoute = ({ site }) => {
  const origin = (site ?? new URL("https://localmodel.run")).origin;
  const exampleModel = allModels[0]?.id ?? "llama-3.1-8b";

  return json({
    openapi: "3.1.0",
    info: {
      title: "localmodel.run data API",
      version: "1.0.0",
      description:
        "Check local AI model hardware fit and browse source-reviewed hosted API rates. Free, no auth, CORS-open. Memory figures are sourced estimates (see /methodology).",
      license: { name: "CC BY 4.0", url: `${origin}/methodology` },
      contact: { url: `${origin}/developers` },
    },
    servers: [{ url: origin }],
    paths: {
      [NOODLE_M4_JSON]: {
        get: {
          operationId: "listMacMiniM4Benchmarks",
          summary: "Measured coding smoke tests on the base M4 Mac mini with 16 GiB",
          description: "Records include exact configurations and sources, coding scores, elapsed request time, median decode, peak server physical footprint, system swap growth and on-disk weight bytes.",
          responses: { "200": { description: "An object with hardware, methodology and a results array. An empty array means that no runs have been published." } },
        },
      },
      "/api/local-vs-cloud.json": {
        get: {
          operationId: "getLocalVsCloudComparison",
          summary: "Selected local and hosted models, dated Arena preference ratings and vendor API tariffs",
          description: "Exact evaluated model names and source revision are preserved. Benchmark data is adapted from Arena under CC BY 4.0; retain its attribution and license fields. API tariffs have independent verification and expiry dates.",
          responses: { "200": { description: "An object with models and benchmark snapshot fields" } },
        },
      },
      "/api/hosted-models.json": {
        get: {
          operationId: "listHostedModels",
          summary: "Source-reviewed hosted model IDs and dated API token rates",
          description: "Unpriced models retain null pricing. API rates are separate from subscription plans and benchmark results.",
          responses: { "200": { description: "Array of hosted model records" } },
        },
      },
      "/api/index.json": {
        get: {
          operationId: "getCatalog",
          summary: "API catalog and discovery entry point",
          responses: {
            "200": { description: "Catalog of endpoints, counts, and discovery files" },
          },
        },
      },
      "/api/models.json": {
        get: {
          operationId: "listModels",
          summary: `List all ${allModels.length} tracked models with sizes and metadata`,
          responses: { "200": { description: "Array of model objects" } },
        },
      },
      "/api/devices.json": {
        get: {
          operationId: "listDevices",
          summary: `List all ${devices.length} tracked devices with memory specs`,
          responses: { "200": { description: "Array of device objects" } },
        },
      },
      "/api/browser-models.json": {
        get: {
          operationId: "listBrowserModels",
          summary: `List all ${browserModels.length} in-browser (WebGPU/WASM) models with per-variant measured download bytes`,
          description:
            "Raw contents of src/data/browser-models.json (no wrapper). Stable machine-readable source for in-browser model size/variant data.",
          responses: { "200": { description: "Array of browser model objects" } },
        },
      },
      "/api/can-i-run/{model}.json": {
        get: {
          operationId: "canRun",
          summary: "Verdict: can every tracked device run this model, and at what memory",
          description:
            "Consolidated 2026-08: per-device JSON moved into the per-model file (one file per model instead of one per model x device pair). Old per-pair URLs (/api/can-i-run/{model}/{device}.json) 301 here.",
          parameters: [
            {
              name: "model",
              in: "path",
              required: true,
              description: "Model id (see /api/models.json)",
              schema: { type: "string", example: exampleModel },
            },
          ],
          responses: {
            "200": {
              description:
                "Run verdicts for every tracked device, keyed by device id, with memory math and the recommended tool/command",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/RunVerdictSet" } },
              },
            },
            "404": { description: "Unknown model id" },
          },
        },
      },
    },
    components: {
      schemas: {
        RunVerdictSet: {
          type: "object",
          properties: {
            updated: { type: "string", description: "ISO date the catalog was last updated" },
            model: {
              type: "object",
              properties: {
                id: { type: "string" },
                name: { type: "string" },
                modality: { type: "string", enum: ["text", "image", "video", "audio"] },
                params_b: { type: "number" },
                is_moe: { type: "boolean" },
                active_params_b: { type: ["number", "null"] },
                q4_k_m_gb: { type: ["number", "null"] },
                native_quant: {
                  type: ["object", "null"],
                  description: "The model's own low-bit file, used for the verdict when there is no Q4_K_M",
                  properties: { label: { type: "string" }, gb: { type: "number" } },
                },
                engine_note: { type: ["string", "null"], description: "Runtime version the model needs, if unusual" },
              },
            },
            devices: {
              type: "object",
              description: `Keyed by device id (see /api/devices.json), one entry per tracked device (${devices.length} currently)`,
              additionalProperties: {
                type: "object",
                properties: {
                  device: {
                    type: "object",
                    properties: {
                      id: { type: "string" },
                      name: { type: "string" },
                      memory_gb: { type: "number" },
                      memory_type: { type: "string", enum: ["unified", "vram", "ram"] },
                      usable_gb: { type: "number" },
                    },
                  },
                  result: {
                    type: "object",
                    properties: {
                      verdict: { type: "string", enum: ["yes", "tight", "no"] },
                      recommended_quant: { type: ["string", "null"] },
                      needed_gb: { type: ["number", "null"] },
                      headroom_gb: { type: "number" },
                      speed: { type: "string", enum: ["fast", "ok", "slow", "none"] },
                      reason: { type: "string" },
                    },
                  },
                  best_tool: { type: ["string", "null"] },
                  platform: { type: "string", enum: ["mac", "windows", "linux", "ios", "android"] },
                  command: {
                    type: ["string", "null"],
                    description: "Ready-to-run command when it fits",
                  },
                  commands: {
                    type: "array",
                    description: "All supported desktop install commands when the model fits (Noodle first on Mac for single-file GGUFs under 48 GB, plus Ollama, llama.cpp, and LM Studio)",
                    items: {
                      type: "object",
                      properties: {
                        tool: { type: "string" },
                        cmd: { type: "string" },
                      },
                    },
                  },
                },
              },
            },
            sources: { type: "array", items: { type: "string" } },
          },
        },
      },
    },
    "x-updated": meta.updated,
  });
};
