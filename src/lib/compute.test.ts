import { test, expect, describe } from "bun:test";
import type { DeviceRow, ModelRow } from "@/data/types";
import {
  BPW,
  breakevenMtok,
  canRun,
  electricityCostPerMtokUsd,
  estimateMemory,
  estOffloadTokPerSec,
  estTokPerSec,
  kvCacheGb,
  quantLabel,
  quantLadderSizes,
  releasedLowBit,
  round1,
  usableGb,
  weightsGb,
} from "@/lib/compute";
import { rigScore } from "@/lib/rig";

// The memory math IS the product. These pin the formulas + sourced constants so
// a tuning change (BPW / KV / overhead) can't silently flip verdicts unnoticed.

const model = (over: Partial<ModelRow> = {}): ModelRow =>
  ({
    id: "t",
    name: "T",
    family: "T",
    params_b: 8,
    is_moe: false,
    active_params_b: null,
    q4_k_m_gb: null,
    q8_0_gb: null,
    fp16_gb: null,
    min_ram_q4_gb: null,
    default_context_k: 4,
    ollama_tag: "t",
    release: null,
    sources: [],
    notes: "",
    pulls: null,
    pulls_text: null,
    ...over,
  }) as ModelRow;

const device = (over: Partial<DeviceRow> = {}): DeviceRow =>
  ({
    id: "t",
    name: "T",
    category: "mac",
    memory_gb: 16,
    memory_type: "unified",
    usable_memory_gb: null,
    best_runtime: null,
    sources: [],
    notes: "",
    ...over,
  }) as DeviceRow;

describe("sourced constants (regression lock)", () => {
  test("BPW matches the llama.cpp quantize table", () => {
    expect(BPW.q4_k_m).toBe(4.89);
    expect(BPW.q8_0).toBe(8.5);
    expect(BPW.fp16).toBe(16);
  });
  test("round1 rounds to one decimal", () => {
    expect(round1(4.567)).toBe(4.6);
    expect(round1(1.83375)).toBe(1.8);
  });
});

describe("weightsGb", () => {
  test("derives from params x BPW when no measured size", () => {
    expect(weightsGb(model({ params_b: 8 }), "q4_k_m")).toBe(4.6); // 8*4.89/8 billion bytes, in 1024^3 GB
    expect(weightsGb(model({ params_b: 70 }), "q4_k_m")).toBe(39.8);
  });
  test("prefers the measured on-disk size", () => {
    expect(weightsGb(model({ params_b: 8, q4_k_m_gb: 5.2 }), "q4_k_m")).toBe(5.2);
  });
  test("MoE weights scale with TOTAL params, not active", () => {
    const moe = model({ params_b: 30, is_moe: true, active_params_b: 3 });
    expect(weightsGb(moe, "q4_k_m")).toBe(17.1);
  });
});

describe("kvCacheGb", () => {
  test("is sublinear in size and grows with context", () => {
    const m = model({ params_b: 8 });
    expect(kvCacheGb(m, 4)).toBe(0.7);
    expect(kvCacheGb(m, 8)).toBeGreaterThan(kvCacheGb(m, 4));
    // 70B should NOT be ~9x the 8B KV (GQA): well under linear scaling.
    expect(kvCacheGb(model({ params_b: 70 }), 4)).toBeLessThan(kvCacheGb(m, 4) * 9);
  });
});

describe("estimateMemory", () => {
  test("total = weights + kv + overhead (8B Q4 @ 4k = 6.1 GB)", () => {
    const e = estimateMemory(model({ params_b: 8 }), "q4_k_m", 4);
    expect(e.weightsGb).toBe(4.6);
    expect(e.totalGb).toBe(6.1);
  });
});

describe("usableGb", () => {
  test("uses the explicit usable_memory_gb when set", () => {
    expect(usableGb(device({ usable_memory_gb: 10.6 }))).toBe(10.6);
  });
  test("VRAM fallback leaves ~1 GB for the driver", () => {
    expect(usableGb(device({ memory_type: "vram", memory_gb: 24, usable_memory_gb: null }))).toBe(
      23,
    );
  });
  test("Mac unified fallback is ~70%", () => {
    expect(usableGb(device({ memory_gb: 16, usable_memory_gb: null }))).toBe(11.2);
  });
});

describe("canRun verdicts", () => {
  test("70B does not fit a 16 GB Mac", () => {
    expect(
      canRun(model({ params_b: 70 }), device({ memory_gb: 16, usable_memory_gb: 10.6 })).verdict,
    ).toBe("no");
  });
  test("8B fits a 16 GB Mac comfortably", () => {
    const r = canRun(model({ params_b: 8 }), device({ memory_gb: 16, usable_memory_gb: 10.6 }));
    expect(r.verdict).toBe("yes");
    expect(r.estimate?.totalGb).toBe(6.1);
  });
  test("a near-edge fit reads as tight, not yes", () => {
    // 8B needs 6.1; give it ~7 usable -> headroom 0.9 < max(1, 10%) -> tight.
    expect(
      canRun(model({ params_b: 8 }), device({ memory_gb: 8, usable_memory_gb: 7 })).verdict,
    ).toBe("tight");
  });
  test("plenty of memory surfaces an upgrade quant", () => {
    const r = canRun(model({ params_b: 8 }), device({ memory_gb: 64, usable_memory_gb: 50 }));
    expect(r.verdict).toBe("yes");
    expect(r.upgradeQuant).toBe("fp16");
  });
});

describe("quantLadderSizes", () => {
  test("returns all 7 quants and flags measured vs derived", () => {
    const ladder = quantLadderSizes(model({ params_b: 8, q4_k_m_gb: 4.9 }));
    expect(ladder.length).toBe(7);
    expect(ladder.find((q) => q.label === "Q4_K_M")?.measured).toBe(true);
    expect(ladder.find((q) => q.label === "Q2_K")?.measured).toBe(false);
  });
});

describe("rigScore grades", () => {
  const set = [
    model({ id: "s", params_b: 3 }),
    model({ id: "m", params_b: 8 }),
    model({ id: "l", params_b: 70 }),
  ];
  test("S: runs a 70B and >=70% of models", () => {
    const s = rigScore(device({ memory_gb: 64, usable_memory_gb: 50 }), set);
    expect(s.grade).toBe("S");
    expect(s.pct).toBe(100);
    expect(s.biggest?.params_b).toBe(70);
  });
  test("C: tops out around 8B", () => {
    const s = rigScore(device({ memory_gb: 8, usable_memory_gb: 7 }), set);
    expect(s.grade).toBe("C");
    expect(s.runnable).toBe(2);
    expect(s.pct).toBe(67);
  });
  test("F: runs nothing meaningful", () => {
    const s = rigScore(device({ memory_gb: 2, usable_memory_gb: 1.2 }), set);
    expect(s.grade).toBe("F");
  });
});

describe("estTokPerSec", () => {
  const m4max = device({ category: "mac", bandwidth_gbs: 546 });
  test("dense estimate is in the right ballpark (8B on M4 Max ~89)", () => {
    const t = estTokPerSec(model({ params_b: 8 }), m4max);
    expect(t).toBeGreaterThan(70);
    expect(t).toBeLessThan(110);
  });
  test("null for MoE (bound overestimates) and for unknown bandwidth", () => {
    expect(
      estTokPerSec(model({ params_b: 30, is_moe: true, active_params_b: 3 }), m4max),
    ).toBeNull();
    expect(
      estTokPerSec(model({ params_b: 8 }), device({ category: "mac", bandwidth_gbs: null })),
    ).toBeNull();
  });
  test("faster bandwidth = more tok/s", () => {
    const fast = estTokPerSec(
      model({ params_b: 8 }),
      device({ category: "nvidia", bandwidth_gbs: 1008 }),
    );
    const slow = estTokPerSec(
      model({ params_b: 8 }),
      device({ category: "mac", bandwidth_gbs: 120 }),
    );
    expect(fast!).toBeGreaterThan(slow!);
  });
  test("longer context slows generation (KV re-read each token)", () => {
    const m4max = device({ category: "mac", bandwidth_gbs: 546 });
    const m = model({ params_b: 8 });
    const peak = estTokPerSec(m, m4max, "q4_k_m", 0)!;
    const at128k = estTokPerSec(m, m4max, "q4_k_m", 128)!;
    expect(at128k).toBeLessThan(peak);
  });
});

describe("estOffloadTokPerSec", () => {
  const rtx4090 = device({
    category: "nvidia",
    bandwidth_gbs: 1008,
    memory_gb: 24,
    memory_type: "vram",
  });
  test("a 70B too big for a 24 GB GPU still gets a slow offload estimate", () => {
    const t = estOffloadTokPerSec(model({ params_b: 70 }), rtx4090);
    expect(t).not.toBeNull();
    // Offloaded must be far slower than the same card running a model that fits.
    expect(t!).toBeLessThan(estTokPerSec(model({ params_b: 8 }), rtx4090)!);
  });
  test("null when the model already fits, for Macs, and for MoE", () => {
    expect(estOffloadTokPerSec(model({ params_b: 8 }), rtx4090)).toBeNull(); // fits in 24 GB
    expect(
      estOffloadTokPerSec(model({ params_b: 70 }), device({ category: "mac", bandwidth_gbs: 546 })),
    ).toBeNull();
    expect(
      estOffloadTokPerSec(model({ params_b: 70, is_moe: true, active_params_b: 8 }), rtx4090),
    ).toBeNull();
  });
});

describe("running cost", () => {
  const rtx4090 = device({ category: "nvidia", bandwidth_gbs: 1008, tdp_w: 450, msrp_usd: 1599 });
  test("electricity per Mtok scales with TDP and inverse tok/s", () => {
    const cheap = electricityCostPerMtokUsd(rtx4090, 100);
    const pricey = electricityCostPerMtokUsd(rtx4090, 10); // 10x slower = 10x the energy
    expect(cheap).not.toBeNull();
    expect(pricey!).toBeGreaterThan(cheap!);
  });
  test("null without a TDP or a tok/s", () => {
    expect(electricityCostPerMtokUsd(device({ tdp_w: null }), 100)).toBeNull();
    expect(electricityCostPerMtokUsd(rtx4090, null)).toBeNull();
  });
  test("breakeven Mtok = price / per-Mtok saving vs cloud", () => {
    const be = breakevenMtok(rtx4090, 0.5, 1.5); // saves $1/Mtok -> 1599 Mtok
    expect(be).toBe(1599);
  });
  test("null when local isn't cheaper per token", () => {
    expect(breakevenMtok(rtx4090, 2.0, 0.5)).toBeNull();
  });
});

describe("models with only their own low-bit file", () => {
  const native = model({ params_b: 27, native_quant: { label: "Q2_0", gb: 7.15 } });
  const mac = device({ category: "mac", memory_type: "unified", memory_gb: 64, usable_memory_gb: 48 });

  test("use that file's size and label instead of a Q4_K_M guess", () => {
    expect(weightsGb(native, "q4_k_m")).toBe(7.15);
    expect(quantLabel(native)).toBe("Q2_0");
    expect(quantLadderSizes(native)).toEqual([{ label: "Q2_0", gb: 7.15, measured: true }]);
    expect(canRun(native, mac).reason).toContain("at Q2_0");
  });

  test("are never offered a Q8_0 or FP16 upgrade that does not exist", () => {
    expect(canRun(native, mac).upgradeQuant).toBeNull();
  });

  test("a 4-bit release repacked as Q8_0 shows only its real files and no upgrade", () => {
    const repacked = model({ params_b: 21, q4_k_m_gb: 11.28, q8_0_gb: 11.28, fp16_gb: 12.85 });
    expect(quantLadderSizes(repacked).map((q) => [q.label, q.gb])).toEqual([["Q4_K_M", 11.28], ["Q8_0", 11.28], ["FP16", 12.85]]);
    expect(canRun(repacked, mac).upgradeQuant).toBeNull();
  });

  test("a full release close to Q4_K_M counts even when no Q8_0 file exists", () => {
    const noQ8 = model({ params_b: 95.2, q4_k_m_gb: 49.38, fp16_gb: 55.78 });
    expect(releasedLowBit(noQ8)).toBe(true);
    expect(quantLadderSizes(noQ8).every((q) => q.measured)).toBe(true);
    expect(releasedLowBit(model({ params_b: 8, q4_k_m_gb: 4.6, fp16_gb: 15 }))).toBe(false);
  });

  test("a real Q8_0 that is only a little larger is still an upgrade", () => {
    const mixed = model({ params_b: 4.11, q4_k_m_gb: 3.3, q8_0_gb: 4.07, fp16_gb: 7.66 });
    expect(quantLadderSizes(mixed)).toHaveLength(7);
    expect(canRun(mixed, mac).upgradeQuant).toBe("fp16");
  });

  test("estimated sizes always sit between the real files around them", () => {
    const heavy = model({ params_b: 9, q4_k_m_gb: 6.08, q8_0_gb: 8.81 });
    const gb = quantLadderSizes(heavy).map((q) => q.gb);
    expect(gb).toEqual([...gb].sort((a, b) => a - b));
  });

  test("ordinary models keep Q4_K_M", () => {
    expect(quantLabel(model())).toBe("Q4_K_M");
  });
});

describe("looped models", () => {
  const gpu = device({ category: "nvidia", memory_type: "vram", memory_gb: 24, bandwidth_gbs: 800 });
  const once = model({ q4_k_m_gb: 4 });
  const twice = model({ q4_k_m_gb: 4, weight_reads_per_token: 2 });

  test("speed falls by the number of times the weights are read", () => {
    expect(estTokPerSec(twice, gpu)!).toBeCloseTo(estTokPerSec(once, gpu)! / 2, 0);
  });

  test("the file still takes the same memory", () => {
    expect(estimateMemory(twice, "q4_k_m").weightsGb).toBe(4);
  });

  test("a KV cache measured from the config replaces the size-based rule", () => {
    expect(kvCacheGb(model({ kv_gb_per_ktok: 0.172 }), 32)).toBe(5.5);
  });
});
