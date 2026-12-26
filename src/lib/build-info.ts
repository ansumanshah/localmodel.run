import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

// Build identity, resolved once at build time. The footer shows the
// package.json version (human-friendly); the commit stays as a hover
// tooltip, and both are at /version.json so the exact deploy is still inspectable.

function gitShortSha(): string {
  try {
    return execSync("git rev-parse --short HEAD", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "unknown";
  }
}

function pkgVersion(): string {
  try {
    // cwd is the repo root during `astro build` (locally and on CF Pages),
    // so this resolves correctly even after Vite bundles this module.
    const raw = readFileSync(join(process.cwd(), "package.json"), "utf8");
    return (JSON.parse(raw).version as string) || "0.0.0";
  } catch {
    return "0.0.0";
  }
}

// The version users see: the day of the last change, e.g. 26.12.26 (package.json).
export const BUILD_VERSION = pkgVersion();
// CI exposes the commit as GITHUB_SHA; locally we read git directly.
export const BUILD_COMMIT = (process.env.GITHUB_SHA ?? "").slice(0, 7) || gitShortSha();
export const BUILD_TIME = new Date().toISOString();
