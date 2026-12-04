// Curated cross-family, size-matched pairs. Same-family pairs are generated
// automatically by compare/[pair].astro; these are the "X vs Y" searches.
// Each entry is [idA, idB]; ids are validated against the catalog at build.
export const RIVAL_IDS: [string, string][] = [
  ["gemma-4-31b", "qwen3.6-27b"], // dense
  ["gemma-4-26b-a4b", "qwen3.6-35b-a3b"], // MoE
  ["gemma-4-31b", "qwen3.8-27b"],
  ["gemma-4-26b-a4b", "qwen3.6-27b"],
  ["gemma-4-31b", "qwen3.6-35b-a3b"],
  ["gemma-4-12b", "qwen3.6-27b"],
  ["gemma-4-12b", "qwen3-14b"],
  ["gemma-4-e4b", "qwen3-4b"],
];
