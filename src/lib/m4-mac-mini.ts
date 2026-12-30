export const MAC_MINI_M4 = {
  id: "apple-m4-16gb",
  name: "Mac mini M4 (16 GB)",
  specs: "https://support.apple.com/en-us/121555",
} as const;

export const QWEN4_M4_PROFILE = {
  modelId: "qwen4-35b-a3b",
  path: `/can-i-run/qwen4-35b-a3b/${MAC_MINI_M4.id}`,
  url: "https://github.com/Pomavia-Lab/Model2Metal/blob/main/models/llm/qwen4-35b-a3b/profiles/m4-16g-splash-ud-iq2-xxs-ple256-ctx16k.yaml",
  setup: "Splash 1.8.0, GGUF UD-IQ2_XXS, a DFlash2 draft, NVFP4 KV cache, and a 16K context",
} as const;
