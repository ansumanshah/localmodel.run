import { test, expect, describe } from "bun:test";
import { devices, models, imageModels } from "@/lib/data";
import { inSitemap, isPairPage, isIndexable } from "@/lib/sitemap-policy";

// Hub pages and selected pairs with distinct evidence are indexable.

describe("inSitemap", () => {
  test("hub pages are listed", () => {
    for (const p of [
      "/",
      "/can-i-run",
      `/model/${models[0].id}`,
      `/best-llm-for/${devices[0].id}`,
      "/compare/gemma-4-vs-qwen-3.6",
    ])
      expect(inSitemap(p)).toBe(true);
  });

  test("guided-setup result pages stay out", () => {
    expect(inSitemap("/start/result/worked")).toBe(false);
  });

  test("ordinary text and multimodal pairs stay out", () => {
    for (const id of [models[0].id, imageModels[0].id]) {
      const p = `/can-i-run/${id}/${devices[0].id}`;
      expect(isPairPage(p)).toBe(true);
      expect(inSitemap(p)).toBe(false);
    }
  });

  test("the sourced Qwen4 Mac mini setup is listed for that pair only", () => {
    expect(inSitemap("/can-i-run/qwen4-35b-a3b/apple-m4-16gb")).toBe(true);
    expect(inSitemap("/can-i-run/qwen4-35b-a3b/apple-m4-24gb")).toBe(false);
    expect(inSitemap("/can-i-run/spark-x2.6-4b/apple-m4-16gb")).toBe(false);
  });

  test("long-tail families are out, pages with impressions and live browser tools stay in", () => {
    for (const p of ["/rig-for/llama-3.1-8b", `/can-i-run/${models[0].id}`, "/rig/apple-m1-8gb", "/browser/smollm2-135m"])
      expect(isIndexable(p)).toBe(false);
    for (const p of ["/browser", "/browser/check", "/browser/whisper-tiny", "/browser/kokoro-82m", "/browser/modnet", "/compare", "/model/gemma-3-1b", "/can-i-run/llama-3.3-70b/pixel-9-pro", "/compare/gemma-4-vs-qwen-3.6"])
      expect(isIndexable(p)).toBe(true);
  });

  test("new releases and new Mac device hubs are indexable", () => {
    expect(isIndexable("/model/qwen4-35b-a3b")).toBe(true);
    for (const id of ["apple-m6-16gb", "apple-m6-32gb", "apple-m5-ultra-512gb"])
      expect(inSitemap(`/best-llm-for/${id}`)).toBe(true);
  });

  test("a model hub is not a pair page", () => {
    expect(isPairPage(`/can-i-run/${models[0].id}`)).toBe(false);
  });
});
