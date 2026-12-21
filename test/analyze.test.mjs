import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { analyze, extract } from "../src/analyze.mjs";
import { toMarkdown } from "../src/report.mjs";

const fixture = (name) => readFile(new URL(`./fixtures/${name}`, import.meta.url), "utf8");
const messages = (result, severity) => result.issues.filter((i) => i.severity === severity).map((i) => i.message);

test("extract reads the facts from a page", async () => {
  const facts = extract(await fixture("bad.html"));
  assert.equal(facts.title, "Shop");
  assert.equal(facts.description, null);
  assert.equal(facts.h1Count, 2);
  assert.equal(facts.imageCount, 3);
  assert.equal(facts.imagesMissingAlt, 1); // alt="" counts as present
  assert.equal(facts.imagesMissingSize, 2);
  assert.equal(facts.scriptCount, 3);
  assert.equal(facts.blockingHeadScripts, 2);
  assert.equal(facts.robots, "noindex, follow");
});

test("a healthy page produces no issues", async () => {
  const result = analyze(await fixture("good.html"), { url: "https://shop.example.com/collections/linen", status: 200, ms: 300, bytes: 40_000 });
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.facts.structuredDataTypes, ["Product"]);
});

test("a broken page is flagged with the right priorities", async () => {
  const result = analyze(await fixture("bad.html"), { url: "http://shop.example.com/", status: 200, ms: 2400, bytes: 900_000 });
  const high = messages(result, "high").join("\n");
  assert.match(high, /plain HTTP/);
  assert.match(high, /2400 ms/);
  assert.match(high, /noindex/);
  assert.match(high, /viewport/);
  const medium = messages(result, "medium").join("\n");
  assert.match(medium, /Title is only 4 characters/);
  assert.match(medium, /No meta description/);
  assert.match(medium, /No canonical/);
  assert.match(medium, /1 of 3 images have no alt/);
  assert.match(medium, /879 KB/);
  assert.match(messages(result, "low").join("\n"), /2 <h1> headings/);
});

test("HTTP errors are reported", () => {
  const result = analyze("", { url: "https://shop.example.com/gone", status: 404 });
  assert.match(messages(result, "high").join("\n"), /HTTP 404/);
});

test("report ranks high issues first and lists every page", async () => {
  const bad = analyze(await fixture("bad.html"), { url: "http://shop.example.com/", status: 200, ms: 2400 });
  const good = analyze(await fixture("good.html"), { url: "https://shop.example.com/collections/linen", status: 200, ms: 300 });
  const md = toMarkdown({ pages: [good, bad], site: { origin: "https://shop.example.com", robotsTxt: true, sitemap: false }, date: "2026-01-01" });
  assert.match(md, /Pages checked: 2/);
  assert.match(md, /sitemap\.xml: \*\*missing\*\*/);
  const table = md.slice(md.indexOf("## Fix first"), md.indexOf("## https://"));
  assert.ok(table.indexOf("| High |") < table.indexOf("| Medium |"));
  assert.match(md, /No issues found by these checks/);
});
