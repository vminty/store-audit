/**
 * Page checks. Every check is a pure function of the HTML and a few response
 * facts, so the whole file can be tested without a network.
 *
 * Severity: high = likely costing traffic or sales, medium = worth fixing,
 * low = polish.
 */

const attr = (tag, name) => {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return m ? (m[2] ?? m[3] ?? m[4] ?? "") : null;
};

const tags = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, "gi")) ?? [];

const decode = (s) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();

function meta(html, key) {
  for (const tag of tags(html, "meta")) {
    const name = attr(tag, "name") ?? attr(tag, "property");
    if (name && name.toLowerCase() === key) return decode(attr(tag, "content") ?? "");
  }
  return null;
}

/** Facts pulled out of the HTML, kept separate from the judgement in `analyze`. */
export function extract(html) {
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
  const withoutScripts = html.replace(/<script\b[\s\S]*?<\/script>/gi, "").replace(/<style\b[\s\S]*?<\/style>/gi, "");
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const images = tags(withoutScripts, "img");
  const scripts = tags(html, "script").filter((t) => attr(t, "src"));
  const headScripts = tags(head, "script").filter((t) => attr(t, "src"));
  const canonicalTag = tags(html, "link").find((t) => (attr(t, "rel") ?? "").toLowerCase() === "canonical");
  const ldTypes = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
    .flatMap((m) => [...m[1].matchAll(/"@type"\s*:\s*"([^"]+)"/g)].map((t) => t[1]));

  return {
    title: titleMatch ? decode(titleMatch[1]) : null,
    description: meta(html, "description"),
    lang: attr(tags(html, "html")[0] ?? "", "lang"),
    viewport: meta(html, "viewport"),
    robots: meta(html, "robots"),
    canonical: canonicalTag ? attr(canonicalTag, "href") : null,
    ogTitle: meta(html, "og:title"),
    ogImage: meta(html, "og:image"),
    h1Count: tags(withoutScripts, "h1").length,
    imageCount: images.length,
    imagesMissingAlt: images.filter((t) => attr(t, "alt") === null).length,
    imagesMissingSize: images.filter((t) => attr(t, "width") === null || attr(t, "height") === null).length,
    scriptCount: scripts.length,
    blockingHeadScripts: headScripts.filter((t) => !/\b(async|defer)\b/i.test(t) && attr(t, "type") !== "module").length,
    structuredDataTypes: [...new Set(ldTypes)],
  };
}

/**
 * @param {string} html
 * @param {{url: string, status?: number, ms?: number, bytes?: number}} response
 * @returns {{url: string, facts: object, issues: {severity: 'high'|'medium'|'low', area: string, message: string, fix: string}[]}}
 */
export function analyze(html, response) {
  const f = extract(html);
  const issues = [];
  const add = (severity, area, message, fix) => issues.push({ severity, area, message, fix });

  // Reachability and speed
  if (response.status && response.status >= 400) {
    add("high", "Availability", `Page answers with HTTP ${response.status}.`, "Restore the page or redirect it to a working one.");
  }
  if (!response.url.startsWith("https://")) {
    add("high", "Security", "Page is served over plain HTTP.", "Force HTTPS for the whole store.");
  }
  if (response.ms !== undefined) {
    if (response.ms > 1800) add("high", "Speed", `Server took ${response.ms} ms to deliver the HTML.`, "Check hosting, caching and heavy server-side apps. Aim for under 800 ms.");
    else if (response.ms > 800) add("medium", "Speed", `Server took ${response.ms} ms to deliver the HTML.`, "Aim for under 800 ms with page caching or a CDN.");
  }
  if (response.bytes !== undefined && response.bytes > 500_000) {
    add("medium", "Speed", `HTML alone is ${Math.round(response.bytes / 1024)} KB.`, "Remove inlined scripts, styles and unused app snippets from the theme.");
  }
  if (f.blockingHeadScripts > 2) {
    add("medium", "Speed", `${f.blockingHeadScripts} scripts in <head> block rendering.`, "Add defer or async, or move them to the end of <body>.");
  }
  if (f.scriptCount > 25) {
    add("medium", "Speed", `${f.scriptCount} external scripts on one page.`, "Audit installed apps and tags; remove the ones nobody uses.");
  }
  if (f.imagesMissingSize > 0) {
    add("low", "Speed", `${f.imagesMissingSize} of ${f.imageCount} images have no width and height.`, "Set both attributes so the layout does not jump while images load.");
  }

  // Search
  if (f.robots && /noindex/i.test(f.robots)) {
    add("high", "SEO", "Page tells search engines not to index it (robots noindex).", "Remove noindex unless this page is meant to stay out of search.");
  }
  if (!f.title) {
    add("high", "SEO", "No <title>.", "Add a unique title of 30 to 60 characters with the main keyword first.");
  } else if (f.title.length < 15) {
    add("medium", "SEO", `Title is only ${f.title.length} characters: "${f.title}".`, "Describe the page in 30 to 60 characters.");
  } else if (f.title.length > 65) {
    add("low", "SEO", `Title is ${f.title.length} characters and will be cut off in search results.`, "Keep it under 60 characters.");
  }
  if (!f.description) {
    add("medium", "SEO", "No meta description.", "Write 120 to 160 characters that say what the page offers and why to click.");
  } else if (f.description.length < 70 || f.description.length > 170) {
    add("low", "SEO", `Meta description is ${f.description.length} characters.`, "Aim for 120 to 160 characters.");
  }
  if (f.h1Count === 0) add("medium", "SEO", "No <h1> heading.", "Add one <h1> that names the page.");
  else if (f.h1Count > 1) add("low", "SEO", `${f.h1Count} <h1> headings.`, "Keep one <h1>; demote the others to <h2>.");
  if (!f.canonical) {
    add("medium", "SEO", "No canonical link.", "Add <link rel=\"canonical\"> so filtered and tracked URLs do not compete with this one.");
  }
  if (f.structuredDataTypes.length === 0) {
    add("low", "SEO", "No structured data (JSON-LD).", "Add Product, Organization or BreadcrumbList data to qualify for rich results.");
  }
  if (!f.lang) add("low", "SEO", "<html> has no lang attribute.", "Set lang to the page language, for example lang=\"en\".");

  // Mobile and accessibility
  if (!f.viewport) {
    add("high", "Mobile", "No viewport meta tag; the page will render zoomed out on phones.", "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">.");
  }
  if (f.imagesMissingAlt > 0) {
    add("medium", "Accessibility", `${f.imagesMissingAlt} of ${f.imageCount} images have no alt attribute.`, "Describe product images; use alt=\"\" only for decoration.");
  }

  // Sharing
  if (!f.ogTitle || !f.ogImage) {
    add("low", "Sharing", "Open Graph title or image is missing.", "Add og:title and og:image so links look right on social and messaging apps.");
  }

  return { url: response.url, facts: f, issues };
}
