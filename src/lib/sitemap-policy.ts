// Which pages we ask Google to index. Everything else still builds, stays
// linked and serves visitors, but carries a Google-only noindex,follow
// (meta name="googlebot", see Base.astro) and stays out of the sitemap. Bing
// still indexes it through IndexNow (scripts/indexnow.mjs) and sends ~20x
// Google's referrals (CF RUM, Nov 2026).
//
// Why: Search Console on 2026-12-04 knew ~2,140 URLs and indexed 3, most
// "Crawled, currently not indexed". Thousands of model x device, model x model
// and per-model template pages read as thin duplicates. The index set is now
// the hubs, guides, one page per well-known model (/model/<id>) and the curated
// head-to-heads, about 330 URLs. Long-tail families (per-model /can-i-run,
// /rig-for, /browser/<model>, same-family /compare pairs, /rig/<device>, and
// model x device pairs) keep noindex unless they have impressions or distinct
// setup evidence for the exact hardware.
// Never noindex a URL in IMPRESSIONS.

import { RIVAL_IDS } from "./rival-ids.ts";
import { QWEN4_M4_PROFILE } from "./m4-mac-mini.ts";
import textModels from "../data/models.json" with { type: "json" };
import imageModels from "../data/image-models.json" with { type: "json" };
import videoModels from "../data/video-models.json" with { type: "json" };
import audioModels from "../data/audio-models.json" with { type: "json" };

type M = { id: string; pulls?: number | null; hf_downloads?: number | null };

/** Paths that had Search Console impressions in the 90 days to 2026-12-04. */
const IMPRESSIONS = new Set([
  "/can-i-run/deepseek-r1-distill-qwen-32b/apple-m5-32gb",
  "/can-i-run/deepseek-r1-distill-qwen-32b/iphone-17",
  "/can-i-run/deepseek-r1-distill-qwen-32b/nvidia-rtx-4090-24gb",
  "/can-i-run/deepseek-r1-distill-qwen-7b/nvidia-rtx-3090-24gb",
  "/can-i-run/falcon3-10b/apple-m4-pro-24gb",
  "/can-i-run/flux-1-dev/apple-m3-18gb",
  "/can-i-run/flux-1-dev/iphone-17-pro",
  "/can-i-run/gemma-3-4b/apple-m4-16gb",
  "/can-i-run/llama-3.1-8b/nvidia-rtx-3090-24gb",
  "/can-i-run/llama-3.2-1b/apple-m5-32gb",
  "/can-i-run/llama-3.3-70b/pixel-9-pro",
  "/can-i-run/ltx-video-2b/amd-rx-7900-xtx-24gb",
  "/can-i-run/mistral-7b/iphone-17",
  "/can-i-run/phi-4-14b/nvidia-rtx-5090-32gb",
  "/can-i-run/qwen2.5-14b/iphone-17-pro",
  "/can-i-run/qwen2.5-32b/android-generic-8gb",
  "/can-i-run/qwen2.5-7b/samsung-s24-ultra",
  "/can-i-run/qwen2.5-coder-32b/apple-m1-8gb",
  "/can-i-run/qwen2.5-vl-3b/apple-m4-max-64gb",
  "/can-i-run/qwen2.5-vl-3b/apple-m4-pro-24gb",
  "/can-i-run/qwen2.5-vl-3b/laptop-16gb",
  "/can-i-run/stable-diffusion-3-5-large/iphone-16-pro",
  "/can-i-run/wan-2-1-t2v-1-3b/nvidia-rtx-3060-12gb",
  "/can-i-run/whisper-small/apple-m2-16gb",
  "/can-i-run/whisper-small/apple-m5-pro-48gb",
  "/can-i-run/yi-1.5-34b/apple-m4-max-64gb",
  "/model/flux-1-schnell",
  "/model/gemma-2-27b",
  "/model/gemma-3-1b",
  "/model/gemma-3-27b",
  "/model/glm-4.5-air",
  "/model/llama-3.2-1b",
  "/model/qwen2.5-14b",
  "/model/qwen3-14b",
  "/model/qwen3-235b-a22b",
  "/model/wan-2-2-ti2v-5b",
  "/rig/apple-m4-24gb",
]);

const MODEL_PAGES = 100;
// Demand proxy: Ollama pulls, else HuggingFace downloads. Top N across all modalities.
const demand = (m: M) => m.pulls ?? m.hf_downloads ?? 0;
const topModels = new Set(
  ([...textModels, ...imageModels, ...videoModels, ...audioModels] as M[])
    .sort((a, b) => demand(b) - demand(a))
    .slice(0, MODEL_PAGES)
    .map((m) => m.id),
);
// New releases with no download history yet: index them while the query is fresh.
for (const id of ["qwen4-35b-a3b", "qwen3.5-9b", "qwen3.5-4b", "spark-x2.6-4b", "minicpm5-2b", "lfm3-1.7b", "nanbeige4.3-3b", "ternary-bonsai-2.5-27b"]) topModels.add(id);
// /model/<id> pages that had impressions stay indexable too.
for (const p of IMPRESSIONS) if (p.startsWith("/model/")) topModels.add(p.slice(7));

// Curated cross-family head-to-heads (rivals.ts RIVAL_IDS) plus the matchup page.
const rivalSlugs = new Set(RIVAL_IDS.map(([a, b]) => [a, b].sort().join("-vs-")));
const COMPARE = new Set(["/compare", "/compare/local-vs-cloud", "/compare/api-pricing", "/compare/gemma-4-vs-qwen-3.6"]);

const PAIR = /^\/can-i-run\/[^/]+\/[^/]+$/;

/** True for a model x device pair page pathname (no trailing slash). */
export function isPairPage(pathname: string): boolean {
  return PAIR.test(pathname);
}

const EXCLUDED_UTILITY = new Set(["/notices", "/privacy", "/play"]);

/** True when Google should index this pathname (no trailing slash). */
export function isIndexable(pathname: string): boolean {
  if (EXCLUDED_UTILITY.has(pathname)) return false;
  if (pathname.startsWith("/start/result/")) return false;
  if (IMPRESSIONS.has(pathname) || pathname === QWEN4_M4_PROFILE.path) return true;
  if (isPairPage(pathname)) return false;
  const [, section, id] = pathname.split("/");
  if (!id) return true; // hubs, guides, tools, home
  switch (section) {
    case "model":
      return topModels.has(id);
    case "compare":
      return COMPARE.has(pathname) || rivalSlugs.has(id);
    case "can-i-run": // /can-i-run/<id> redirects to /model/<id>
    case "rig":
    case "rig-for":
      return false;
    case "browser":
      return id === "check" || id === "task" || id === "whisper-tiny" || id === "kokoro-82m" || id === "modnet";
    default:
      return true; // best-llm-for/<device>, best-llm-for-ram, best-for, best-local, family, guides, leaderboard
  }
}

/** Sitemap filter for a URL pathname. */
export const inSitemap = isIndexable;
