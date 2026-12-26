#!/usr/bin/env bun
/**
 * Refresh the checked-in, revision-pinned LMArena snapshot used by cloud comparison,
 * and the catalog's Arena scores (arena_elo, arena_rank) from the same revision.
 *
 * src/data/arena-names.json maps a catalog id to its exact Arena name. Add a model
 * only when one Arena row is clearly the same weights: names listed twice, preview
 * checkpoints and other versions stay out, and unmapped models carry no score.
 */
import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fetchArenaSnapshot } from "../src/lib/arena-snapshot";

const manifestPath = resolve("src/data/cloud-comparison-models.json");
const snapshotPath = resolve("src/data/arena-snapshot.json");
const modelsPath = resolve("src/data/models.json");
const catalogNamesPath = resolve("src/data/arena-names.json");

function manifestNames(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error("cloud-comparison-models.json must be an array");
  const names = value.map((entry, index) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry) || typeof entry.arenaName !== "string" || !entry.arenaName.trim())
      throw new Error(`cloud-comparison-models.json row ${index} is missing arenaName`);
    return entry.arenaName;
  });
  if (new Set(names).size !== names.length) throw new Error("cloud-comparison-models.json repeats an arenaName");
  return names;
}

const manifest = JSON.parse(await Bun.file(manifestPath).text()) as unknown;
const catalogNames = JSON.parse(await Bun.file(catalogNamesPath).text()) as Record<string, string>;
const models = JSON.parse(await Bun.file(modelsPath).text()) as { id: string; arena_elo: number | null; arena_rank: number | null }[];
for (const id of Object.keys(catalogNames))
  if (!models.some((model) => model.id === id)) throw new Error(`arena-names.json lists an unknown model: ${id}`);

const comparisonNames = manifestNames(manifest);
const fetched = await fetchArenaSnapshot([...new Set([...comparisonNames, ...Object.values(catalogNames)])]);
const rowByName = new Map(fetched.rows.map((row) => [row.model_name, row]));
const snapshot = { ...fetched, rows: comparisonNames.map((name) => rowByName.get(name)!) };
for (const model of models) {
  const row = catalogNames[model.id] ? rowByName.get(catalogNames[model.id]) : undefined;
  model.arena_elo = row ? Math.round(row.rating) : null;
  model.arena_rank = row ? row.rank : null;
}
const destination = dirname(snapshotPath);

// Write and rename only after the complete remote response has validated. A failed
// import therefore leaves the previous checked-in files untouched.
async function replaceFile(path: string, value: unknown) {
  const temporaryPath = `${path}.${process.pid}.tmp`;
  try {
    await writeFile(temporaryPath, JSON.stringify(value, null, 2) + "\n", "utf8");
    await rename(temporaryPath, path);
  } catch (error) {
    await Bun.file(temporaryPath).delete().catch(() => undefined);
    throw error;
  }
}
await mkdir(destination, { recursive: true });
await replaceFile(modelsPath, models);
await replaceFile(snapshotPath, snapshot);

console.log(
  `Wrote ${snapshotPath} (${snapshot.rows.length} selected rows) and ${Object.keys(catalogNames).length} catalog scores, revision ${snapshot.revision}.`,
);
