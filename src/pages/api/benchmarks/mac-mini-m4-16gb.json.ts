import type { APIRoute } from "astro";
import { json } from "@/lib/api";
import { NOODLE_M4_DEVICE, NOODLE_M4_PATH, noodleM4Results } from "@/lib/noodle-m4";

export const GET: APIRoute = ({ site }) => json({
  schema_version: 1,
  device: NOODLE_M4_DEVICE,
  hardware: "Mac mini M4 (16 GiB)",
  methodology: new URL(`${NOODLE_M4_PATH}#benchmark-method`, site ?? "https://localmodel.run").href,
  results: noodleM4Results(),
});
