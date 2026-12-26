import { describe, expect, test } from "bun:test";
import { devices, getDevice, getModel } from "./data";
import { JOBS, jobPicks, topJobPick, worthWatching } from "./job-picks";

const picksFor = (id: string) => Object.fromEntries(jobPicks(getDevice(id)!).map((p) => [p.job, p.model.id]));

describe("the pick for each job", () => {
  test("16 GB Mac", () => {
    expect(picksFor("apple-m4-16gb")).toEqual({
      "all-round": "qwen3.5-9b",
      coding: "spark-x2.6-4b",
      "tool-use": "spark-x2.6-4b",
      smallest: "lfm3-1.7b",
    });
  });

  test("a bigger Mac gets a bigger model", () => {
    expect(picksFor("apple-m5-32gb").coding).toBe("qwen3.8-27b");
    expect(picksFor("apple-m4-max-64gb").coding).toBe("qwen4-35b-a3b");
  });

  test("every pick on every device fits with room to spare and is not slow", () => {
    for (const d of devices)
      for (const p of jobPicks(d)) {
        expect(p.result.verdict, `${p.model.id} on ${d.id}`).toBe("yes");
        expect(p.result.speed, `${p.model.id} on ${d.id}`).not.toBe("slow");
      }
  });
});

describe("the evidence behind a pick", () => {
  const all = JOBS.flatMap((j) => j.candidates);

  test("every candidate is in the catalog, can be run and names a source", () => {
    for (const c of all) {
      expect(getModel(c.model), c.model).toBeDefined();
      expect(getModel(c.model)!.stock_runtime, c.model).not.toBe(false);
      expect(c.source.url).toStartWith("https://");
    }
  });

  test("never comes from the model's own maker", () => {
    for (const c of all) {
      const owner = c.source.url.match(/huggingface\.co\/([^/]+)\//)![1];
      expect(getModel(c.model)!.hf_id!.split("/")[0], c.model).not.toBe(owner);
    }
  });

  test("Arena picks have a score and run from highest to lowest", () => {
    const elos = JOBS[0].candidates.filter((c) => c.source.label.startsWith("Arena")).map((c) => getModel(c.model)!.arena_elo!);
    expect(elos.every((e) => e > 0)).toBe(true);
    expect(elos).toEqual([...elos].sort((a, b) => b - a));
  });
});

test("a model to watch is never also a pick", () => {
  for (const d of devices) {
    const picked = jobPicks(d).map((p) => p.model.id);
    for (const m of worthWatching(d)) expect(picked).not.toContain(m.id);
  }
});

test("the single suggestion is the all-round pick", () => {
  expect(topJobPick(getDevice("apple-m4-16gb")!)!.model.id).toBe("qwen3.5-9b");
});
