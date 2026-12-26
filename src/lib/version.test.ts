import { expect, test } from "bun:test";
import pkg from "../../package.json";
import { calver, calverText } from "./version";

test("dates read as calendar versions", () => {
  expect(calver("2026-12-26")).toBe("26.12.26");
  expect(calver("2027-01-05")).toBe("27.1.5");
  expect(calver("2026-10")).toBe("26.10");
  expect(calver("2026-12-24T10:00:00Z")).toBe("26.12.24");
  expect(calver(null)).toBe("");
});

test("the site version is a calendar date", () => {
  const [y, m, d] = pkg.version.split(".").map(Number);
  expect(y).toBeGreaterThanOrEqual(26);
  expect(m >= 1 && m <= 12 && d >= 1 && d <= 31).toBe(true);
});

test("dates inside notes are rewritten, model names are not", () => {
  expect(calverText("Released December 6, 2024. Checked 2026-09-23.")).toBe("Released 24.12.6. Checked 26.9.23.");
  expect(calverText("Out 12 May 2025, updated June 2026.")).toBe("Out 25.5.12, updated 26.6.");
  expect(calverText("command-a-03-2025 and /blog/2025-08-08/x")).toBe("command-a-03-2025 and /blog/2025-08-08/x");
});
