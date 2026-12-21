#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import { analyze } from "./analyze.mjs";
import { toMarkdown } from "./report.mjs";

const USAGE = `Usage: store-audit <url> [more urls] [--out report.md]

Checks each page for SEO basics, speed signals and mobile readiness,
then prints a ranked Markdown report (or writes it with --out).`;

const USER_AGENT = "store-audit/0.1 (+https://github.com/vminty/store-audit)";
const TIMEOUT_MS = 20_000;

async function get(url) {
  const started = performance.now();
  const res = await fetch(url, {
    headers: { "user-agent": USER_AGENT, accept: "text/html,*/*" },
    redirect: "follow",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const body = await res.text();
  return { url: res.url, status: res.status, ms: Math.round(performance.now() - started), bytes: Buffer.byteLength(body), body };
}

async function exists(url) {
  try {
    const res = await fetch(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.ok;
  } catch {
    return false;
  }
}

async function main(argv) {
  const urls = [];
  let out = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--out") out = argv[++i];
    else if (argv[i] === "--help" || argv[i] === "-h") return console.log(USAGE);
    else urls.push(/^https?:\/\//i.test(argv[i]) ? argv[i] : `https://${argv[i]}`);
  }
  if (urls.length === 0) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }

  const pages = [];
  for (const url of urls) {
    try {
      const { body, ...response } = await get(url);
      pages.push(analyze(body, response));
    } catch (error) {
      pages.push({
        url,
        facts: analyze("", { url }).facts,
        issues: [{ severity: "high", area: "Availability", message: `Could not load the page: ${error.message}`, fix: "Check that the address is correct and the store is online." }],
      });
    }
  }

  const origin = new URL(urls[0]).origin;
  const [robotsTxt, sitemap] = await Promise.all([exists(`${origin}/robots.txt`), exists(`${origin}/sitemap.xml`)]);
  const markdown = toMarkdown({ pages, site: { origin, robotsTxt, sitemap } });

  if (out) {
    await writeFile(out, markdown, "utf8");
    console.error(`Report written to ${out}`);
  } else {
    console.log(markdown);
  }
  if (pages.some((p) => p.issues.some((i) => i.severity === "high"))) process.exitCode = 2;
}

await main(process.argv.slice(2));
