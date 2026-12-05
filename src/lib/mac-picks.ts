// Suggested model per Mac memory size. The fit engine still decides whether it
// runs; this only picks which fitting model to suggest first, so Mac pages agree
// with the defaults Mac apps ship. Tiers follow mlx-serve's "What can my Mac
// run?" table.
// Sizes with no catalog model for the README's pick fall back to the Arena order.
export const MAC_PICK_SOURCES = [
  "https://github.com/ddalcu/mlx-serve#what-can-my-mac-run",
];

/** Suggested model id for a Mac with this much memory, or null. */
export function macPick(memoryGb: number): string | null {
  if (memoryGb < 16) return null;
  if (memoryGb < 18) return "gemma-4-e4b";
  if (memoryGb <= 24) return "gemma-4-12b";
  // 32GB through 64GB: Qwen3.8 27B (4-bit at 32GB, 6-bit at 36GB, 8-bit at 48-64GB).
  // 96GB and up: the README's Qwen3.8-Flash-Next is not in the catalog yet.
  if (memoryGb <= 64) return "qwen3.8-27b";
  return null;
}
