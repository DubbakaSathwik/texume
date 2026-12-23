// Runs after "next build", on the finished pages in out/:
// - adds a content policy to every page, so that only this site's own scripts can run
// - writes version.json, which shows which commit and which backend the site was built with
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const out = join(import.meta.dirname, "..", "out");
const api = process.env.NEXT_PUBLIC_API_BASE_URL;

const policy = (scripts) =>
  [
    "default-src 'none'",
    `script-src 'self' ${scripts.join(" ")}`,
    "worker-src 'self'", // PDF.js
    "style-src 'self' 'unsafe-inline'", // sizes and colours set by the page and the code editor
    "font-src 'self' data:",
    "img-src 'self' data: blob:",
    `connect-src 'self' ${api}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");

const pages = readdirSync(out, { recursive: true }).filter((name) => name.endsWith(".html"));
for (const page of pages) {
  const file = join(out, page);
  const html = readFileSync(file, "utf8");
  // Next.js puts the page's data in inline scripts. Each is allowed by its fingerprint.
  const scripts = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(
    ([, code]) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`,
  );
  const meta = `<meta http-equiv="Content-Security-Policy" content="${policy([...new Set(scripts)])}">`;
  const done = html.replace(/<head[^>]*>/, (head) => head + meta);
  if (done === html) throw new Error(`${page} has no <head>`);
  writeFileSync(file, done);
}

const version = (process.env.RENDER_GIT_COMMIT ?? "local").slice(0, 12);
writeFileSync(join(out, "version.json"), JSON.stringify({ version, api }));
console.log(`Finished ${pages.length} pages, version ${version}`);
