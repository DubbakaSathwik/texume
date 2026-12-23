// Runs after "next build", on the finished pages in out/:
// - adds a content policy to every page, so that only this site's own scripts can run
// - adds a compressed copy of every text file, for the backend to send
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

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
    `connect-src 'self'${api === "same-origin" ? "" : ` ${api}`}`,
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

const text = readdirSync(out, { recursive: true }).filter((name) =>
  /\.(html|txt|js|mjs|css|json|svg)$/.test(name),
);
for (const name of text) {
  const whole = readFileSync(join(out, name));
  const small = gzipSync(whole, { level: 9 });
  if (small.length < whole.length * 0.9) writeFileSync(join(out, `${name}.gz`), small);
}
console.log(`Finished ${pages.length} pages`);
