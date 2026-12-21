const ORDER = { high: 0, medium: 1, low: 2 };
const LABEL = { high: "High", medium: "Medium", low: "Low" };

const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");

/**
 * @param {{pages: ReturnType<import('./analyze.mjs').analyze>[], site?: {robotsTxt: boolean, sitemap: boolean, origin: string}, date?: string}} audit
 */
export function toMarkdown({ pages, site, date = new Date().toISOString().slice(0, 10) }) {
  const all = pages.flatMap((p) => p.issues.map((i) => ({ ...i, url: p.url })));
  const count = (sev) => all.filter((i) => i.severity === sev).length;
  const lines = [];

  lines.push(`# Store audit`, "");
  lines.push(`Date: ${date}  `);
  lines.push(`Pages checked: ${pages.length}  `);
  lines.push(`Issues: ${count("high")} high, ${count("medium")} medium, ${count("low")} low`, "");

  if (site) {
    lines.push(`## Site`, "");
    lines.push(`- robots.txt: ${site.robotsTxt ? "found" : "**missing**"}`);
    lines.push(`- sitemap.xml: ${site.sitemap ? "found" : "**missing** (search engines discover pages more slowly without it)"}`, "");
  }

  if (all.length > 0) {
    lines.push(`## Fix first`, "");
    lines.push(`| Priority | Area | Problem | Page |`, `|---|---|---|---|`);
    for (const i of [...all].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]).slice(0, 10)) {
      lines.push(`| ${LABEL[i.severity]} | ${i.area} | ${cell(i.message)} | ${cell(i.url)} |`);
    }
    lines.push("");
  }

  for (const page of pages) {
    lines.push(`## ${page.url}`, "");
    const f = page.facts;
    lines.push(`- Title: ${f.title ? `"${f.title}" (${f.title.length} characters)` : "none"}`);
    lines.push(`- Meta description: ${f.description ? `${f.description.length} characters` : "none"}`);
    lines.push(`- Headings: ${f.h1Count} h1`);
    lines.push(`- Images: ${f.imageCount} (${f.imagesMissingAlt} without alt, ${f.imagesMissingSize} without size)`);
    lines.push(`- External scripts: ${f.scriptCount} (${f.blockingHeadScripts} blocking in head)`);
    lines.push(`- Structured data: ${f.structuredDataTypes.join(", ") || "none"}`, "");

    if (page.issues.length === 0) {
      lines.push("No issues found by these checks.", "");
      continue;
    }
    for (const i of [...page.issues].sort((a, b) => ORDER[a.severity] - ORDER[b.severity])) {
      lines.push(`- **${LABEL[i.severity]} / ${i.area}:** ${i.message}  `, `  Fix: ${i.fix}`);
    }
    lines.push("");
  }

  lines.push(
    "---",
    "These are automated checks on the HTML each page returns. They do not replace a walk through the store on a real phone, and they do not measure what loads after JavaScript runs.",
    "",
  );
  return lines.join("\n");
}
