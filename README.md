# xml-sitemap-audit

Zero-dependency TypeScript/ESM library for auditing, repairing, normalizing, and generating Google-compliant XML sitemaps (`sitemaps.org` 0.9).

**Live Interactive Web Tool:** [XML Sitemap Generator, Validator & URL Extractor on ToolsMetrics](https://www.toolsmetrics.com/xml-sitemap-generator)

## Installation

```bash
npm install xml-sitemap-audit
```

## Features

- **12-Point Sitemap Health Audit (`validateAndAuditSitemapXml`):** Detects exact duplicates, trailing-slash conflicts, HTTP vs HTTPS mismatches, UTM/click-ID tracking parameters, `#hash` fragments, invalid W3C `<lastmod>` dates, and deprecated `<priority>`/`<changefreq>` tags.
- **Auto-Repair Engine (`repairSitemapXml`):** Deduplicates URLs, strips tracking parameters, enforces HTTPS, escapes rogue XML entities without double-escaping, and removes deprecated tags.
- **Lean Sitemap Generator & Auto-Splitter (`generateCleanSitemaps`):** Emits Google-recommended lean XML (`<loc>` + `<lastmod>`) and automatically splits large URL sets into `sitemap_index.xml` + child files plus a ready-to-paste `robots.txt` snippet.
- **Directory Architecture Tree (`buildDirectoryArchitectureTree`):** Groups sitemap URLs into folder buckets with URL counts and share percentages.

## Usage

```ts
import {
  validateAndAuditSitemapXml,
  repairSitemapXml,
  generateCleanSitemaps,
  buildDirectoryArchitectureTree,
} from 'xml-sitemap-audit';

const audit = validateAndAuditSitemapXml(rawXmlString);
console.log({
  healthScore: audit.healthScore,
  totalUrls: audit.totalUrls,
  issues: audit.issues.length,
});

const { repairedXml } = repairSitemapXml(rawXmlString, {
  cleanGoogleStrict: true,
  stripTracking: true,
  forceHttps: true,
  removeDuplicates: true,
});

const tree = buildDirectoryArchitectureTree(audit.entries);
console.log(tree);
```

## Development

```bash
npm run build
npm test
```

## License

MIT — © 2026 [Sergiu Golub](https://www.toolsmetrics.com/about)
