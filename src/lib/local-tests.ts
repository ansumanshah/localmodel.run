import data from "@/data/local-tests.json";
import { getDevice, getModel } from "@/lib/data";

/*
  Tests we ran ourselves. A test stays out of every build until `published` is true
  in src/data/local-tests.json; the dev server shows it for layout work.

  To publish: fill in run_on, runtime and every result, set `published` to true, then
  link the page from /leaderboard and add its path to src/lib/sitemap-policy.ts.
*/
export interface TestResult {
  model: string; // catalog id
  file: string | null; // exact file run, e.g. "Q4_K_M"
  correct: number | null;
  judged_by_hand: number | null; // how many of the answers a person marked
  median_seconds: number | null; // per question
  note: string | null;
}

export interface LocalTest {
  id: string;
  published: boolean;
  title: string;
  summary: string;
  device: string; // catalog id
  questions: number;
  run_on: string | null; // YYYY-MM-DD
  runtime: string | null; // name and version
  results: TestResult[];
}

export const localTests = data as LocalTest[];

/** Problems that must be fixed before a test can be published. */
export function publishProblems(test: LocalTest): string[] {
  const out: string[] = [];
  if (!getDevice(test.device)) out.push(`unknown device ${test.device}`);
  if (!test.run_on || !/^\d{4}-\d{2}-\d{2}$/.test(test.run_on)) out.push("run_on is not a date");
  if (!test.runtime) out.push("runtime is missing");
  for (const r of test.results) {
    if (!getModel(r.model)) out.push(`unknown model ${r.model}`);
    if (!r.file) out.push(`${r.model}: file is missing`);
    for (const key of ["correct", "judged_by_hand"] as const) {
      const n = r[key];
      if (n == null || !Number.isInteger(n) || n < 0 || n > test.questions) out.push(`${r.model}: ${key} is not a count out of ${test.questions}`);
    }
    if (r.median_seconds == null || r.median_seconds <= 0) out.push(`${r.model}: median_seconds is missing`);
  }
  return out;
}

/** Range the true score plausibly sits in, as whole percents (95% Wilson interval). */
export function plausibleRange(correct: number, questions: number): [number, number] {
  const z = 1.96;
  const p = correct / questions;
  const mid = p + (z * z) / (2 * questions);
  const half = z * Math.sqrt((p * (1 - p)) / questions + (z * z) / (4 * questions * questions));
  const scale = 1 + (z * z) / questions;
  return [Math.round(((mid - half) / scale) * 100), Math.round(((mid + half) / scale) * 100)];
}
