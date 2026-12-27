#!/usr/bin/env bun
/**
 * Read-only Google Search Console reporter (plus optional --submit-sitemap)
 * using the `gsc-agent` service account stored in `GSC_SERVICE_ACCOUNT_JSON`
 * (env var or `fnox get GSC_SERVICE_ACCOUNT_JSON`). Zero external dependencies.
 *
 *   bun run check:gsc
 *   bun run check:gsc sc-domain:getnoodle.dev
 *   bun run check:gsc --submit-sitemap sc-domain:localmodel.run
 */

const DEFAULT_SITES = ["sc-domain:localmodel.run", "sc-domain:getnoodle.dev"];
const DEFAULT_SITEMAPS: Record<string, string> = {
  "sc-domain:localmodel.run": "https://localmodel.run/sitemap-index.xml",
  "sc-domain:getnoodle.dev": "https://getnoodle.dev/sitemap.xml",
};

const args = process.argv.slice(2);
const submitSitemap = args.includes("--submit-sitemap");
const requestedSites = args.filter((a) => !a.startsWith("--"));
const sites = requestedSites.length ? requestedSites : DEFAULT_SITES;

async function loadServiceAccountJson(): Promise<string> {
  if (process.env.GSC_SERVICE_ACCOUNT_JSON) return process.env.GSC_SERVICE_ACCOUNT_JSON;
  const proc = Bun.spawn(["fnox", "get", "GSC_SERVICE_ACCOUNT_JSON"], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const text = await new Response(proc.stdout).text();
  const code = await proc.exited;
  if (code !== 0 || !text.trim()) {
    throw new Error("Could not read GSC_SERVICE_ACCOUNT_JSON from env or fnox.");
  }
  return text.trim();
}

const b64u = (obj: string | object) =>
  Buffer.from(typeof obj === "string" ? obj : JSON.stringify(obj)).toString("base64url");

async function getAccessToken(scope: string): Promise<{ token: string; email: string }> {
  const sa = JSON.parse(await loadServiceAccountJson()) as {
    client_email: string;
    private_key: string;
  };
  const now = Math.floor(Date.now() / 1000);
  const header = b64u({ alg: "RS256", typ: "JWT" });
  const claim = b64u({
    iss: sa.client_email,
    scope,
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  });
  const pem = sa.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s+/g, "");
  const key = await crypto.subtle.importKey(
    "pkcs8",
    Buffer.from(pem, "base64"),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = Buffer.from(
    await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, Buffer.from(`${header}.${claim}`)),
  ).toString("base64url");
  const res = (await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${header}.${claim}.${sig}`,
  }).then((r) => r.json())) as { access_token?: string; error?: string };
  if (!res.access_token) throw new Error(`GSC auth failed: ${res.error ?? "unknown error"}`);
  return { token: res.access_token, email: sa.client_email };
}

type AnalyticsRow = { keys: string[]; clicks: number; impressions: number; ctr: number; position: number };

const scope = submitSitemap
  ? "https://www.googleapis.com/auth/webmasters"
  : "https://www.googleapis.com/auth/webmasters.readonly";
const { token, email } = await getAccessToken(scope);
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

console.log(`Authenticated as ${email}`);

const endDate = new Date().toISOString().slice(0, 10);
const startDate = new Date(Date.now() - 90 * 86400_000).toISOString().slice(0, 10);

for (const site of sites) {
  const enc = encodeURIComponent(site);
  console.log(`\n=== ${site} (${startDate} .. ${endDate}) ===`);

  if (submitSitemap) {
    const feedpath = DEFAULT_SITEMAPS[site];
    if (!feedpath) {
      console.log(`  No default sitemap configured for ${site}; skipping submit.`);
    } else {
      const sub = await fetch(
        `https://www.googleapis.com/webmasters/v3/sites/${enc}/sitemaps/${encodeURIComponent(feedpath)}`,
        { method: "PUT", headers },
      );
      console.log(`  PUT sitemap ${feedpath}: HTTP ${sub.status}`);
    }
  }

  const smRes = (await fetch(`https://www.googleapis.com/webmasters/v3/sites/${enc}/sitemaps`, {
    headers,
  }).then((r) => r.json())) as {
    sitemap?: { path: string; lastDownloaded?: string; errors?: string; contents?: { submitted?: string }[] }[];
  };
  for (const s of smRes.sitemap ?? []) {
    console.log(
      `  sitemap: ${s.path} | lastDownloaded=${s.lastDownloaded?.slice(0, 10) ?? "?"} | submitted=${s.contents?.[0]?.submitted ?? "?"} | errors=${s.errors ?? "0"}`,
    );
  }

  for (const [label, dimension] of [
    ["Top queries", "query"],
    ["Top pages", "page"],
  ] as const) {
    const data = (await fetch(
      `https://searchconsole.googleapis.com/webmasters/v3/sites/${enc}/searchAnalytics/query`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({ startDate, endDate, dimensions: [dimension], rowLimit: 15 }),
      },
    ).then((r) => r.json())) as { rows?: AnalyticsRow[] };
    console.log(`  ${label}:`);
    for (const r of data.rows ?? []) {
      console.log(
        `    ${String(r.clicks).padStart(4)}c | ${String(r.impressions).padStart(5)}i | ${(r.ctr * 100).toFixed(1).padStart(5)}% | pos ${r.position.toFixed(1).padStart(5)} | ${r.keys[0]}`,
      );
    }
  }
}
