import { BUILD_VERSION } from "@/lib/build-info";
import type { APIRoute } from "astro";
import { devices, meta } from "@/lib/data";
import { json } from "@/lib/api";

export const GET: APIRoute = () => json({ site_version: BUILD_VERSION, updated: meta.updated, count: devices.length, devices });
