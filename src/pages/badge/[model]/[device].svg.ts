import type { APIRoute } from "astro";
import { models, devices } from "@/lib/data";
import { canRun } from "@/lib/compute";
import { badgeSvg, badgeContent, hasPairBadge } from "@/lib/badge";

// One badge per text model x device that runs (verdict not "no"). Nobody embeds a
// "won't run" badge, and building all pairs pushed dist past Cloudflare Pages'
// 20,000-file limit (Nov 2026). Multi-modal models use a different verdict engine
// (compute-mm) and are intentionally excluded from the badge for now.
export function getStaticPaths() {
  return models.flatMap((m) =>
    devices
      .filter((d) => hasPairBadge(d.id) && canRun(m, d).verdict !== "no")
      .map((d) => ({ params: { model: m.id, device: d.id } })),
  );
}

export const GET: APIRoute = ({ params }) => {
  const m = models.find((x) => x.id === params.model);
  const d = devices.find((x) => x.id === params.device);
  if (!m || !d) return new Response("Not found", { status: 404 });

  const { value, color } = badgeContent(canRun(m, d));
  return new Response(badgeSvg(d.name, value, color), {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      // Long edge cache; deploy-purge busts it (same as /og).
      "Cache-Control": "public, max-age=86400",
    },
  });
};
