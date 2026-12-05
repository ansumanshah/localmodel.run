#!/usr/bin/env node
// Submit every sitemap URL to IndexNow so Bing, Yandex, Seznam and Naver
// discover new/changed pages immediately instead of waiting for organic crawl.
// (ChatGPT Search + Copilot read the Bing index, so this is the fastest path
// to AI-engine discovery.) Google does not consume IndexNow; it relies on the
// sitemap + GSC. Run: `bun run indexnow` (or `node scripts/indexnow.mjs`).
// `--dry-run` prints the URL list without sending; paths given as arguments
// (e.g. `/model/qwen4-35b-a3b`) submit only those pages.
import { existsSync, readFileSync, readdirSync } from "node:fs";

const HOST = "localmodel.run";
const KEY = "c30d7513e2b133d69c5383720ca87eba";
const KEY_LOCATION = `https://${HOST}/${KEY}.txt`;
const SITEMAP_INDEX = `https://${HOST}/sitemap-index.xml`;

const extractLocs = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());

async function fetchLocs(url) {
  // A datacenter IP fetching the PUBLIC sitemap is blocked by Cloudflare Bot
  // Fight Mode (403), so this fetch path is only for a local run; CI reads dist/.
  const res = await fetch(url, { headers: { "User-Agent": "localmodel-run-indexnow" } });
  if (!res.ok) throw new Error(`fetch ${url} -> ${res.status}`);
  return extractLocs(await res.text());
}

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const only = args.filter((a) => !a.startsWith("--"));

let all = [];
if (only.length) {
  all = only.map((p) => new URL(p, `https://${HOST}`).href);
} else if (existsSync("dist/sitemap-index.xml")) {
  const files = readdirSync("dist").filter((f) => /^sitemap-\d+\.xml$/.test(f));
  all = files.flatMap((f) => extractLocs(readFileSync(`dist/${f}`, "utf8")));
  console.log(`Read ${all.length} URLs from ${files.length} local dist/ sitemap(s).`);
  // The sitemap leaves out model x device pages (src/lib/sitemap-policy.ts, Google-only
  // noindex). Bing reads IndexNow and still indexes them, so submit every built pair page.
  const pairDir = "dist/can-i-run";
  for (const model of readdirSync(pairDir, { withFileTypes: true }).filter((e) => e.isDirectory()))
    for (const f of readdirSync(`${pairDir}/${model.name}`).filter((n) => n.endsWith(".html")))
      all.push(`https://${HOST}/can-i-run/${model.name}/${f.slice(0, -5)}`);
} else {
  const children = await fetchLocs(SITEMAP_INDEX);
  for (const child of children) all.push(...(await fetchLocs(child)));
}
const urls = [...new Set(all)].filter((u) => u.startsWith(`https://${HOST}`));
if (dryRun) {
  console.log(urls.join("\n"));
  console.log(`${urls.length} URLs (dry run, nothing sent).`);
  process.exit(0);
}
console.log(`Submitting ${urls.length} URLs to IndexNow…`);

// IndexNow accepts up to 10,000 URLs per request.
for (let i = 0; i < urls.length; i += 10000) {
  const batch = urls.slice(i, i + 10000);
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: KEY_LOCATION, urlList: batch }),
  });
  console.log(`Batch ${Math.floor(i / 10000) + 1} (${batch.length} URLs): HTTP ${res.status}`);
}
console.log("Done.");
