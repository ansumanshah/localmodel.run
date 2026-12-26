// Set the package.json version to today's date as year.month.day (26.12.26), in
// place, touching only the version line (a targeted string replace, so inline arrays
// like `keywords` stay formatted). The .githooks/pre-commit hook and the scheduled
// data refresh run it: the footer and /version.json read package.json, so the live
// version is the day of the last change. Two changes on one day share a version; the
// commit in /version.json tells them apart.
import { readFileSync, writeFileSync } from "node:fs";

const path = new URL("../package.json", import.meta.url);
const src = readFileSync(path, "utf8");

const m = src.match(/("version":\s*")(\d+\.\d+\.\d+)(")/);
if (!m) {
  console.error("bump-version: could not find a x.y.z version field in package.json");
  process.exit(1);
}

const now = new Date();
const next = `${now.getFullYear() % 100}.${now.getMonth() + 1}.${now.getDate()}`;
writeFileSync(path, src.replace(m[0], `${m[1]}${next}${m[3]}`));
console.log(`version -> ${next}`);
