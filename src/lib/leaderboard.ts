import type { DeviceRow, ModelRow } from "@/data/types";
import { models, devices, getDevice } from "@/lib/data";
import arenaSnapshot from "@/data/arena-snapshot.json";
import { canRun, estimateMemory } from "@/lib/compute";

// The leaderboard axes. Each is a SOURCED third-party benchmark with partial
// coverage (only models we verified against the canonical board appear). The
// differentiator vs every other leaderboard: each ranked model links straight to
// "can you actually run it", with the lightest device that fits.

export type BoardKey = "coding" | "tool-use" | "chat";

export interface Board {
  key: BoardKey;
  slug: string;
  label: string; // nav / tab label
  h1: string;
  metric: string; // what the number is
  unit: string; // "%" | " Elo"
  blurb: string;
  longBlurb: string;
  source: string; // canonical leaderboard URL to cite
  sourceLabel: string;
  field: "aider_polyglot_pct" | "bfcl_v3_acc" | "arena_elo";
  dated: string; // when the scores are from, as a sentence
}

const day = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** Publish date of the Arena snapshot the chat scores come from. */
export const ARENA_DATE = day(arenaSnapshot.snapshotDate);

export const BOARDS: Record<BoardKey, Board> = {
  coding: {
    key: "coding",
    slug: "coding",
    label: "Coding",
    h1: "Local LLM coding leaderboard",
    metric: "Aider polyglot",
    unit: "%",
    blurb: "Percent of 225 Exercism exercises solved across six languages.",
    longBlurb:
      "The Aider polyglot benchmark runs models through 225 Exercism exercises in C++, Go, Java, JavaScript, Python and Rust, scoring the share solved in Aider's test setup. This board ranks the tracked models with recorded scores; it does not measure every coding workflow.",
    source: "https://aider.chat/docs/leaderboards/",
    sourceLabel: "aider.chat/docs/leaderboards",
    field: "aider_polyglot_pct",
    dated: "Each score shows the month Aider ran it. Checked against Aider's published data on 26 Dec 2026.",
  },
  "tool-use": {
    key: "tool-use",
    slug: "tool-use",
    label: "Tool use",
    h1: "Local LLM tool-use leaderboard",
    metric: "BFCL",
    unit: "%",
    blurb: "Recorded overall accuracy on the Berkeley Function-Calling Leaderboard.",
    longBlurb:
      "The Berkeley Function-Calling Leaderboard (BFCL) tests tool selection and arguments. Scores here are Overall Acc on the BFCL v4 board, taking the native function-calling (FC) result where there is one. They measure calling functions correctly, not finishing a whole task.",
    source: "https://gorilla.cs.berkeley.edu/leaderboard.html",
    sourceLabel: "gorilla.cs.berkeley.edu/leaderboard",
    field: "bfcl_v3_acc", // Legacy field name; the scores are from the v4 board.
    dated: "Scores are from the BFCL v4 board last updated 12 Apr 2026, checked on 26 Dec 2026.",
  },
  chat: {
    key: "chat",
    slug: "chat",
    label: "Chat (Elo)",
    h1: "Local LLM chat leaderboard",
    metric: "LMArena",
    unit: " Elo",
    blurb: "Human-preference Elo from LMArena's blind head-to-head votes.",
    longBlurb:
      "LMArena uses blind, head-to-head human votes to measure chat preferences. This board shows the scores recorded for tracked models. Ratings depend on the evaluated model pool and snapshot, so they are not a fixed measure of capability.",
    source: "https://lmarena.ai/leaderboard",
    sourceLabel: "lmarena.ai/leaderboard",
    field: "arena_elo",
    dated: `Scores are from Arena's dataset published ${ARENA_DATE}.`,
  },
};

export const BOARD_ORDER: BoardKey[] = ["coding", "tool-use", "chat"];

export interface RankedModel {
  rank: number;
  model: ModelRow;
  score: number;
}

/** Models on a board, ranked by score (higher is better), partial coverage. */
export function rankedFor(key: BoardKey, set: ModelRow[] = models): RankedModel[] {
  const f = BOARDS[key].field;
  return set
    .filter((m) => typeof m[f] === "number")
    .map((m) => ({ model: m, score: m[f] as number }))
    .sort((a, b) => b.score - a.score)
    .map((r, i) => ({ rank: i + 1, ...r }));
}

export const scoreOf = (m: ModelRow, key: BoardKey): number | null => {
  const v = m[BOARDS[key].field];
  return typeof v === "number" ? v : null;
};

/** Date shown beside one score, where the source dates each run. */
export function scoreDate(m: ModelRow, key: BoardKey): string | null {
  return key === "coding" && m.aider_polyglot_date
    ? day(m.aider_polyglot_date).replace(/^\d+ /, "")
    : null;
}

// Rows are grouped by the smallest common computer that holds the model, so the ones
// most readers can run come first. Macs stand in for each size because they are the
// strictest reading: a GPU with the same memory gives a model more of it.
const BANDS = [
  { device: "apple-m4-16gb", label: "Fits a 16 GB computer" },
  { device: "apple-m5-32gb", label: "Fits a 32 GB computer" },
  { device: "apple-m4-max-64gb", label: "Fits a 64 GB computer" },
] as const;
const BIGGER = "Needs more than 64 GB";

export function memoryBand(model: ModelRow): string {
  return BANDS.find((b) => canRun(model, getDevice(b.device)!).verdict !== "no")?.label ?? BIGGER;
}

/** Split rows into memory bands, smallest first, keeping each row's order and rank. */
export function byMemoryBand<T extends { model: ModelRow }>(rows: T[]): { label: string; rows: T[] }[] {
  return [...BANDS.map((b) => b.label as string), BIGGER]
    .map((label) => ({ label, rows: rows.filter((r) => memoryBand(r.model) === label) }))
    .filter((band) => band.rows.length > 0);
}

/** Any model that carries at least one sourced benchmark (for the hub table). */
export function benchmarkedModels(set: ModelRow[] = models): ModelRow[] {
  return set.filter((m) => BOARD_ORDER.some((k) => scoreOf(m, k) != null));
}

export interface Fit {
  device: DeviceRow | null; // lightest device that runs it
  neededGb: number; // Q4_K_M total
}

/**
 * The local-fit hook that makes this leaderboard different: the lightest (by
 * usable memory) tracked device that runs the model at Q4_K_M, plus what it needs.
 */
export function lightestFit(model: ModelRow): Fit {
  const runnable = devices
    .filter((d) => canRun(model, d).verdict !== "no")
    .sort((a, b) => canRun(model, a).usableGb - canRun(model, b).usableGb);
  return { device: runnable[0] ?? null, neededGb: estimateMemory(model, "q4_k_m").totalGb };
}
