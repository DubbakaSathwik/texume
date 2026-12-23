// Checks a running copy of Texume from the outside. Changes nothing and needs no account.
//   node scripts/check-live.mjs https://texume.onrender.com [commit]
// With a commit, it first waits for the site and the backend to run that commit.
const site = (process.argv[2] ?? "").replace(/\/$/, "");
const commit = (process.argv[3] ?? "").slice(0, 12);
if (!/^https?:\/\//.test(site)) throw new Error("Give the site's address, starting with https://");

const WAIT = Number(process.env.WAIT_MINUTES ?? 25) * 60_000;
const end = Date.now() + WAIT;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

async function until(what, look) {
  for (;;) {
    let seen;
    try {
      const result = await look();
      if (result.ok) return result.value;
      seen = result.seen;
    } catch (error) {
      seen = error.cause?.code ?? error.message;
    }
    if (Date.now() > end) throw new Error(`${what}: gave up waiting. Last seen: ${seen}`);
    console.log(`waiting for ${what} (${seen})`);
    await pause(10_000);
  }
}
const get = (url, options) => fetch(url, { signal: AbortSignal.timeout(90_000), ...options });
const check = (good, text) => {
  console.log(`${good ? "ok  " : "FAIL"} ${text}`);
  if (!good) process.exitCode = 1;
};

const built = await until("the site", async () => {
  const value = await (await get(`${site}/version.json?${Date.now()}`)).json();
  return { ok: !commit || value.version === commit, value, seen: `version ${value.version}` };
});
console.log(`site version ${built.version}, backend ${built.api}`);

const health = await until("the backend", async () => {
  const answer = await get(`${built.api}/health`);
  const value = await answer.json();
  const ok = answer.ok && (!commit || value.version === commit) && value.compiler !== "starting";
  return { ok, value, seen: JSON.stringify(value) };
});
check(health.status === "ok", "the database answers");
check(health.compiler === "ready", `the compiler answers and shares our secret (${health.compiler})`);

for (const path of ["/", "/templates/", "/my-details/", "/editor/", "/ai-fill/", "/create-profile/"]) {
  const page = await get(site + path);
  const html = await page.text();
  check(page.ok && html.includes("Content-Security-Policy"), `page ${path} loads with its policy`);
}
check((await get(`${site}/no-such-page/`)).status === 404, "unknown pages give 404");

const ask = (origin) =>
  get(`${built.api}/api/v1/me`, {
    method: "OPTIONS",
    headers: {
      Origin: origin,
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "authorization",
    },
  });
const allowed = async (origin) => (await ask(origin)).headers.get("access-control-allow-origin");
check((await allowed(site)) === site, "the backend accepts requests from this site");
check((await allowed("https://example.com")) === null, "the backend refuses other sites");
check((await get(`${built.api}/api/v1/me`)).status === 401, "private data needs a sign-in");

if (site.startsWith("https://")) {
  const { headers } = await get(site);
  for (const [name, value] of [
    ["x-frame-options", "DENY"],
    ["x-content-type-options", "nosniff"],
    ["strict-transport-security", "max-age"],
  ])
    check(headers.get(name)?.includes(value), `header ${name}`);
  check((await get(`${built.api}/openapi.json`)).status === 404, "the API description is hidden");
}
