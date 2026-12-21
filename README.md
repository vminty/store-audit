# store-audit

A command-line audit for online store pages. Give it one or more URLs and it returns a Markdown report of what is hurting search visibility, speed and mobile shoppers, most important first.

No dependencies, no API key, no account. Node.js 20 or newer.

```bash
git clone https://github.com/vminty/store-audit
cd store-audit
node src/cli.mjs https://your-store.com https://your-store.com/products/best-seller --out report.md
```

## What it checks

| Area | Checks |
|---|---|
| Availability | HTTP errors, pages that do not load, plain HTTP |
| Speed | time to receive the HTML, HTML weight, render-blocking scripts in `<head>`, total external scripts, images without width and height |
| SEO | title and meta description (presence and length), `<h1>` count, canonical link, `noindex`, structured data (JSON-LD), `lang` attribute, robots.txt, sitemap.xml |
| Mobile | viewport meta tag |
| Accessibility | images without `alt` |
| Sharing | Open Graph title and image |

Each finding has a priority (high, medium, low) and a one-line fix.

## Sample output

```markdown
# Store audit

Pages checked: 1
Issues: 2 high, 3 medium, 1 low

## Fix first

| Priority | Area | Problem | Page |
|---|---|---|---|
| High | SEO | Page tells search engines not to index it (robots noindex). | https://shop.example.com/ |
| High | Speed | Server took 2400 ms to deliver the HTML. | https://shop.example.com/ |
| Medium | SEO | No meta description. | https://shop.example.com/ |
```

The process exits with code 2 when any high-priority issue is found, so it can run in CI or a scheduled job and fail loudly.

## What it does not do

It reads the HTML the server returns. It does not run JavaScript, so content injected in the browser is not seen, and it does not measure Core Web Vitals. Use it as the fast first pass before a manual walk through the store on a real phone.

It sends one request per URL plus two for robots.txt and sitemap.xml, with a `store-audit` user agent. Run it on stores you own or have permission to check.

## Tests

```bash
npm test
```

The checks are pure functions over HTML, tested against a healthy page and a deliberately broken one in `test/fixtures`.

## License

MIT
