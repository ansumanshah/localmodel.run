import { expect, test } from "bun:test";
import { localTests, plausibleRange, publishProblems, type LocalTest } from "./local-tests";

test("a published test has every number filled in", () => {
  for (const t of localTests.filter((t) => t.published)) expect(publishProblems(t), t.id).toEqual([]);
});

test("an unpublished test carries no scores", () => {
  for (const t of localTests.filter((t) => !t.published))
    for (const r of t.results) expect(r.correct, `${t.id} ${r.model}`).toBeNull();
});

test("missing and impossible numbers block publishing", () => {
  const draft = localTests[0];
  expect(publishProblems(draft).length).toBeGreaterThan(0);
  const filled: LocalTest = {
    ...draft,
    run_on: "2026-12-30",
    runtime: "test runtime",
    results: draft.results.map((r) => ({ ...r, file: "Q4_K_M", correct: 1, judged_by_hand: 0, median_seconds: 1 })),
  };
  expect(publishProblems(filled)).toEqual([]);
  filled.results[0].correct = 31;
  expect(publishProblems(filled)).toHaveLength(1);
});

test("30 questions leave a wide range around a score", () => {
  expect(plausibleRange(15, 30)).toEqual([33, 67]);
  expect(plausibleRange(30, 30)).toEqual([89, 100]);
});
