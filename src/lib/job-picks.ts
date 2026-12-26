import type { DeviceRow, ModelRow } from "@/data/types";
import { canRun, type RunResult } from "@/lib/compute";
import { getModel, models } from "@/lib/data";
import { ARENA_VERSION } from "@/lib/leaderboard";

/*
  The short answer at the top of each device page: one model per job.

  Each job lists candidates strongest evidence first, and a device gets the first
  one that fits it with room to spare. Rules for the evidence:
  - The score must come from someone other than the model's own maker. Makers test
    other people's models in the tables on their model cards; those rows count, the
    maker's row about itself does not.
  - Compare models only inside one table. Test setups differ between tables.
  - No evidence, no pick: the job is left out for that device.
  Reasons quote the table, so re-check them against the source before editing.
*/
export type JobId = "all-round" | "coding" | "tool-use" | "smallest";

interface Source {
  label: string;
  url: string;
  checked: string; // the day we read the table
}

const CHECKED = "2026-12-26";
const card = (label: string, repo: string): Source => ({
  label,
  url: `https://huggingface.co/${repo}`,
  checked: CHECKED,
});
const LIQUID = card("Liquid AI's comparison table", "LiquidAI/LFM3-1.7B");
const NANBEIGE = card("Nanbeige's comparison table", "Nanbeige/Nanbeige4.3-3B");
const NVIDIA = card("NVIDIA's comparison table", "nvidia/Nemotron-Labs-Cascade-3-30B-A3B");
const ARENA: Source = {
  label: `Arena, ${ARENA_VERSION}`,
  url: "https://huggingface.co/datasets/lmarena-ai/leaderboard-dataset",
  checked: CHECKED,
};

interface Candidate {
  model: string;
  reason: string | ((m: ModelRow) => string);
  source: Source;
}

const arena = (model: string, extra = ""): Candidate => ({
  model,
  reason: (m) => `People comparing answers blind on Arena rate it ${m.arena_elo}.${extra}`,
  source: ARENA,
});

export const JOBS: { id: JobId; label: string; candidates: Candidate[] }[] = [
  {
    id: "all-round",
    label: "All-round",
    candidates: [
      arena("kimi-k3"),
      arena("glm-5.3-flash"),
      arena("gemma-4-31b", " It also reads images."),
      arena("gemma-4-26b-a4b", " It also reads images, and only 4B of its 26B parameters run per token, so it is quick."),
      {
        model: "qwen3.8-27b",
        reason:
          "Ahead of Qwen3.6 35B-A3B on all ten tests NVIDIA lists for both, including LiveCodeBench v6 (90.3 against 80.4). It also reads images.",
        source: NVIDIA,
      },
      {
        model: "qwen3.5-9b",
        reason:
          "Averages 47.24 across the tests Liquid AI ran on small models, ahead of Qwen3.5 4B (39.27) and Gemma 4 E4B (31.74). It also reads images.",
        source: LIQUID,
      },
      {
        model: "qwen3.5-4b",
        reason:
          "Averages 39.27 across the tests Liquid AI ran on small models, level with MiniCPM5 2B (39.19) and ahead of Gemma 4 E4B (31.74). It also reads images.",
        source: LIQUID,
      },
      {
        model: "minicpm5-2b",
        reason: "Averages 39.19 across the tests Liquid AI ran on small models, ahead of the larger Gemma 4 E4B (31.74).",
        source: LIQUID,
      },
      {
        model: "lfm3-1.7b",
        reason: "Averages 20.36 in Nanbeige's tests of small models, close to the larger MiniCPM5 2B (23.01).",
        source: NANBEIGE,
      },
    ],
  },
  {
    id: "coding",
    label: "Coding",
    candidates: [
      {
        model: "qwen4-35b-a3b",
        reason: "Solves 85.7% of Terminal-Bench 2.1 in NVIDIA's tests, against 73.0% for Qwen3.8 27B.",
        source: NVIDIA,
      },
      {
        model: "qwen3.8-27b",
        reason: "Solves 73.0% of Terminal-Bench 2.1 in NVIDIA's tests, against 51.7% for Muse Glimmer 30B.",
        source: NVIDIA,
      },
      {
        model: "spark-x2.6-4b",
        reason:
          "Solves 65.17% of Terminal-Bench 2.1 and 54.30% of SWE-bench Pro in Nanbeige's tests. Ornith 1.5 9B, over twice its size, gets 55.06% and 47.50%.",
        source: NANBEIGE,
      },
      {
        model: "minicpm5-2b",
        reason: "Solves 34.80% of SWE-bench Verified in Liquid AI's tests. Gemma 4 E4B gets 0.50%.",
        source: LIQUID,
      },
    ],
  },
  {
    id: "tool-use",
    label: "Tool use",
    candidates: [
      {
        model: "qwen3.8-27b",
        reason: "Scores 75.5 on the Tau3 agent test in NVIDIA's tests, against 67.2 for Qwen3.6 35B-A3B.",
        source: NVIDIA,
      },
      {
        model: "spark-x2.6-4b",
        reason:
          "Beats Qwen3.5 9B on all eight tool-use tests Nanbeige ran, and Ornith 1.5 9B on five of them.",
        source: NANBEIGE,
      },
      {
        model: "minicpm5-2b",
        reason:
          "Scores 62.65 on BFCL v4 function calling in Liquid AI's tests, level with Qwen3.5 9B (62.83) and ahead of Gemma 4 E4B (48.25).",
        source: LIQUID,
      },
    ],
  },
  {
    id: "smallest",
    label: "Smallest and fastest",
    candidates: [
      {
        model: "lfm3-1.7b",
        reason:
          "A 1.02 GB download that averages 20.36 in Nanbeige's tests of small models, close to MiniCPM5 2B (23.01). Free for companies under $10M a year in revenue.",
        source: NANBEIGE,
      },
    ],
  },
];

export interface JobPick {
  job: JobId;
  label: string;
  model: ModelRow;
  result: RunResult;
  reason: string;
  source: Source;
}

/** One pick per job that has evidence and a comfortable, not-slow fit on this device. */
export function jobPicks(device: DeviceRow): JobPick[] {
  return JOBS.flatMap(({ id, label, candidates }) => {
    const fits = candidates.flatMap((c) => {
      const model = getModel(c.model);
      if (!model) throw new Error(`job-picks: ${c.model} is not in the catalog`);
      const result = canRun(model, device);
      return result.verdict === "yes" ? [{ c, model, result }] : [];
    });
    const best = fits.find((f) => f.result.speed !== "slow") ?? fits[0];
    if (!best) return [];
    const { c, model, result } = best;
    return [{ job: id, label, model, result, reason: typeof c.reason === "string" ? c.reason : c.reason(model), source: c.source }];
  });
}

/** The all-round pick, used wherever a page suggests a single model for a device. */
export const topJobPick = (device: DeviceRow): JobPick | undefined =>
  jobPicks(device).find((p) => p.job === "all-round");

// New models whose best scores are so far published only by the people who made them.
const MAKER_SCORES_ONLY = [
  "nanbeige4.3-3b",
  "ternary-bonsai-2.5-27b",
  "nemotron-labs-cascade-3-30b-a3b",
  "muse-glimmer-1.5-30b",
];

/** Models to watch on this device: strong claims, no outside test yet. */
export const worthWatching = (device: DeviceRow): ModelRow[] =>
  models.filter((m) => {
    if (!MAKER_SCORES_ONLY.includes(m.id)) return false;
    const { verdict, speed } = canRun(m, device);
    return verdict === "yes" && speed !== "slow";
  });
