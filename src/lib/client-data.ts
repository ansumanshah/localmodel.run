import modelsData from "@/data/models.json";
import devicesData from "@/data/devices.json";
import toolsData from "@/data/tools.json";
import type { DeviceRow, ModelRow, Platform, ToolRow } from "@/data/types";

// Slim client-side subset of src/lib/data.ts: imports only the text models,
// devices, and tools JSON so interactive islands (Detector, setup) do not pull
// in browser, image, video, audio, or meta catalogs.
export const models = (modelsData as ModelRow[]).slice();
export const devices = (devicesData as DeviceRow[]).slice();
export const tools = toolsData as ToolRow[];

export function getTool(platform: Platform): ToolRow | undefined {
  return tools.find((t) => t.platform === platform);
}

/** Map a device to the OS platform whose tool guide is most relevant. */
export function devicePlatform(device: DeviceRow): Platform {
  switch (device.category) {
    case "mac":
      return "mac";
    case "iphone":
      return "ios";
    case "android":
      return "android";
    case "nvidia":
    case "amd":
      // Unified-memory AI boxes (DGX Spark, Ryzen AI Halo dev platform) ship Linux.
      return device.memory_type === "unified" ? "linux" : "windows";
    default:
      return "windows"; // nvidia/amd/intel/laptop: Windows is the common case (Linux noted on page)
  }
}

export function platformLabel(p: Platform): string {
  return { mac: "macOS", windows: "Windows", linux: "Linux", ios: "iOS", android: "Android" }[p];
}

/** Parse a HuggingFace GGUF repo (owner/name) from a model's sources, if present. */
export function hfRepo(model: ModelRow): string | null {
  for (const s of model.sources) {
    const m = s.match(/huggingface\.co\/([^/]+\/[^/?#]+)/i);
    if (m && /gguf/i.test(m[1])) return m[1];
  }
  return null;
}
