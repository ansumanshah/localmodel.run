import { afterAll, expect, test } from "bun:test";

// Stands in for GitHub, so each case can be tried without a real runner.
// Case name -> what the test job looks like on each look.
const cases: Record<string, [status: string, conclusion: string | null][]> = {
  "answers-at-once": [["in_progress", null]],
  "answers-later": [["queued", null], ["completed", "success"]],
  "never-answers": [["queued", null]],
  "job-fails": [["completed", "failure"]],
};
const asked: Record<string, { id: string; looks: number; cancelled: boolean }> = {};
const server = Bun.serve({
  port: 0,
  async fetch(req) {
    const path = new URL(req.url).pathname;
    const name = path.split("/")[3];
    if (name === "no-permission") return new Response("{}", { status: 403 });
    if (path.endsWith("/dispatches")) {
      asked[name] = { id: (await req.json()).inputs.id, looks: 0, cancelled: false };
      return new Response(null, { status: 204 });
    }
    if (path.endsWith("/cancel")) {
      asked[name].cancelled = path.includes("/runs/7/");
      return new Response("{}", { status: 202 });
    }
    const looks = cases[name];
    const [status, conclusion] = looks[Math.min(asked[name].looks++, looks.length - 1)];
    return Response.json({
      workflow_runs: [
        { id: 9, display_title: "Is Noodle there? another-run", status: "in_progress", conclusion: null },
        { id: 7, display_title: `Is Noodle there? ${asked[name].id}`, status, conclusion },
      ],
    });
  },
});
afterAll(() => server.stop(true));

async function runScript(name: string, api: string, ...args: string[]) {
  const run = Bun.spawn(["scripts/pick-runner.sh", ...args], {
    env: { PATH: process.env.PATH, REPO: `me/${name}`, GH_TOKEN: "test", GITHUB_API_URL: api, WAIT: "2", EVERY: "0.2" },
    stderr: "ignore",
  });
  const out = await new Response(run.stdout).text();
  expect(await run.exited).toBe(0);
  return out;
}
const pick = async (name: string, api = `http://localhost:${server.port}`) => JSON.parse(await runScript(name, api));
const clear = (name: string) => runScript(name, `http://localhost:${server.port}`, "clear");

test("uses Noodle when it answers", async () => {
  for (const name of ["answers-at-once", "answers-later"]) {
    expect(await pick(name), name).toEqual(["self-hosted", "noodle"]);
    expect(asked[name].cancelled, name).toBe(false);
  }
});

test("uses GitHub when Noodle does not answer, and clears the waiting test job", async () => {
  expect(await pick("never-answers")).toBe("ubuntu-latest");
  expect(asked["never-answers"].cancelled).toBe(true);
});

test("a cancelled run clears its waiting test job, and only that one", async () => {
  asked["never-answers"] = { id: "check-local-1", looks: 0, cancelled: false };
  await clear("never-answers");
  expect(asked["never-answers"].cancelled).toBe(true);
  asked["job-fails"] = { id: "check-local-1", looks: 0, cancelled: false };
  await clear("job-fails");
  expect(asked["job-fails"].cancelled, "already finished").toBe(false);
});

test("uses GitHub when the check itself cannot work", async () => {
  expect(await pick("job-fails")).toBe("ubuntu-latest");
  expect(await pick("no-permission")).toBe("ubuntu-latest");
  expect(await pick("unreachable", "http://localhost:1")).toBe("ubuntu-latest");
});
