import { expect, test } from "bun:test";
import { macPick } from "./mac-picks";
import { devices, models } from "./data";
import { canRun } from "./compute";

test("mac picks follow the memory tiers", () => {
  expect([8, 16, 18, 24, 32, 36, 64, 96, 512].map(macPick)).toEqual([
    null, "gemma-4-e4b", "gemma-4-12b", "gemma-4-12b", "qwen3.8-27b", "qwen3.8-27b", "qwen3.8-27b", null, null,
  ]);
});

test("every Mac pick exists and fits its Mac", () => {
  for (const d of devices.filter((d) => d.category === "mac")) {
    const id = macPick(d.memory_gb);
    if (!id) continue;
    const m = models.find((m) => m.id === id);
    expect(m, id).toBeDefined();
    expect(canRun(m!, d).verdict, `${id} on ${d.id}`).not.toBe("no");
  }
});
