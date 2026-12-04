import { devices, models, getDevice } from "./data";
import { canRun, estimateMemory } from "./compute";

/** Largest text model that runs comfortably ("yes") on a device, or null. */
export function largestFit(deviceId: string) {
  const device = getDevice(deviceId);
  if (!device) return null;
  const fit = models
    .filter((m) => canRun(m, device).verdict === "yes")
    .sort((a, b) => b.params_b - a.params_b)[0];
  return fit ? { device, model: fit, q4Gb: estimateMemory(fit, "q4_k_m").totalGb } : null;
}

/** One sentence per device id: "<device> (<GB> GB): <model>, ~<N> GB at Q4_K_M". */
export function fitSentence(deviceIds: string[]): string {
  return deviceIds
    .map((id) => largestFit(id))
    .filter((f): f is NonNullable<ReturnType<typeof largestFit>> => !!f)
    .map((f) => `${f.device.name} runs ${f.model.name} (~${Math.round(f.q4Gb * 10) / 10} GB at Q4_K_M)`)
    .join("; ");
}

export const textDeviceCount = devices.length;
