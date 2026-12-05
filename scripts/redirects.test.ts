import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// Cloudflare Pages counts every rule after the first one with a placeholder or splat
// as dynamic and silently drops everything past 100 dynamic rules.
test("_redirects keeps static rules above placeholder rules, under 100 dynamic", () => {
  const rules = readFileSync("public/_redirects", "utf8")
    .split("\n")
    .filter((l) => l.trim() && !l.startsWith("#"))
    .map((l) => l.trim().split(/\s+/)[0]);
  const isDynamic = (src: string) => src.includes(":") || src.includes("*");
  const first = rules.findIndex(isDynamic);
  const counted = first < 0 ? 0 : rules.length - first;
  expect(rules.slice(first).every(isDynamic)).toBe(true);
  expect(counted).toBeLessThanOrEqual(100);
  expect(rules.length).toBeLessThanOrEqual(2100);
});
