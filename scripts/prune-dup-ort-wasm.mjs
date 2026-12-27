// Removes duplicate ORT .wasm bundles emitted into dist/_astro/ by Vite/Rolldown.
// Runtime loading always uses the self-hosted copies in /ort/v4/ and /ort/kokoro/
// (see scripts/copy-ort-wasm.mjs and src/components/playground/runners/ort-paths.ts),
// so keeping the hashed copies in dist/_astro/ only adds ~43 MB per CF Pages upload.

import { readdir, stat, unlink } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const astroDir = join(root, "dist/_astro");

const REQUIRED_SELF_HOSTED = [
  "dist/ort/v4/ort-wasm-simd-threaded.asyncify.wasm",
  "dist/ort/kokoro/ort-wasm-simd-threaded.jsep.wasm",
];

for (const rel of REQUIRED_SELF_HOSTED) {
  await stat(join(root, rel)); // throws if missing
}

const DUP_RE = /^ort-wasm-simd-threaded\..+\.wasm$/;
let count = 0;
let bytes = 0;
for (const name of await readdir(astroDir)) {
  if (!DUP_RE.test(name)) continue;
  const full = join(astroDir, name);
  const info = await stat(full);
  await unlink(full);
  count += 1;
  bytes += info.size;
}

console.log(`Pruned ${count} duplicate ORT wasm file(s) from dist/_astro/ (${(bytes / (1024 * 1024)).toFixed(1)} MB saved)`);
