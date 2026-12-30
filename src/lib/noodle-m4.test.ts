import { expect, test } from "bun:test";
import { validateNoodleM4, type NoodleM4Row } from "./noodle-m4";

const run: NoodleM4Row = {
  date: "2026-12-30",
  model: "lfm3-1.7b",
  engine: "fixture engine",
  version: "fixture build",
  macos: "27.3.1",
  quant: "Q4_K_M",
  cache: "q8_0",
  context: 4096,
  weightBytes: 1234567890,
  decodeTps: 42.1,
  peakFootprintMB: 123,
  swapGrowthMiB: 0,
  firstPass: 0,
  solved: 2,
  total: 6,
  seconds: 8.25,
  sources: ["https://example.com/weights", "https://example.com/engine"],
};

test("accepts an empty dataset and preserves complete measured records", () => {
  expect(validateNoodleM4([])).toEqual([]);
  const alternate = { ...run, engine: "another engine", cache: "f16" };
  expect(validateNoodleM4([run, alternate])).toEqual([run, alternate]);
});

test("accepts new dates and engine configurations but rejects duplicate identity", () => {
  expect(validateNoodleM4([
    run, { ...run, date: "2026-12-31" }, { ...run, cache: "f16" }, { ...run, version: "new build" },
  ])).toHaveLength(4);
  expect(() => validateNoodleM4([run, { ...run, macos: "27.3.2", decodeTps: 41 }]))
    .toThrow("duplicate date, model, engine, version, cache and quant");
});

test("rejects malformed records with their row number", () => {
  expect(() => validateNoodleM4(null)).toThrow("must contain an array");
  const { engine: _, ...missingField } = run;
  for (const row of [
    null, [], missingField, { ...run, extra: true }, { ...run, engine: " " }, { ...run, date: "2026-02-30" },
    { ...run, model: "unknown-model" }, { ...run, context: 8192 }, { ...run, total: 5 },
    { ...run, weightBytes: 2.5 }, { ...run, weightBytes: Number.MAX_SAFE_INTEGER + 1 },
    { ...run, decodeTps: Infinity }, { ...run, decodeTps: "42" }, { ...run, peakFootprintMB: 0 },
    { ...run, swapGrowthMiB: -1 }, { ...run, seconds: 0 },
    { ...run, firstPass: 3, solved: 2 }, { ...run, solved: 7 }, { ...run, solved: 1.5 },
    { ...run, sources: [] }, { ...run, sources: [run.sources[0], run.sources[0]] },
    { ...run, sources: [run.sources[0], "file:///local.csv"] },
    { ...run, sources: [run.sources[0], "https://name:pass@example.com/engine"] },
  ]) {
    expect(() => validateNoodleM4([run, row])).toThrow("noodle-m4.json row 2:");
  }
});
