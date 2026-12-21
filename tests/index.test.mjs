import test from 'node:test';
import assert from 'node:assert/strict';

import {
  escapeXmlEntities,
  getCanonicalComparisonKeys,
  isValidW3CDate,
  validateAndAuditSitemapXml,
  repairSitemapXml,
  buildDirectoryArchitectureTree,
  generateCleanSitemaps,
} from '../dist/index.js';

test('xml-sitemap-audit core engine', async (t) => {
  await t.test('escapes XML entities without double-escaping', () => {
    const raw = 'https://example.com/search?q=shoes&category=men&name="John"';
    const escaped = escapeXmlEntities(raw);
    assert.ok(escaped.includes('&amp;category='));
    assert.ok(escaped.includes('&quot;John&quot;'));
    assert.equal(escapeXmlEntities('https://example.com/?a=1&amp;b=2'), 'https://example.com/?a=1&amp;b=2');
  });

  await t.test('validates W3C ISO-8601 dates and rejects future dates', () => {
    assert.equal(isValidW3CDate('2026-11-13'), true);
    assert.equal(isValidW3CDate('2026-11-13T12:00:00Z'), true);
    assert.equal(isValidW3CDate('13-11-2026'), false);
    assert.equal(isValidW3CDate('2099-01-01'), false);
  });

  await t.test('extracts canonical keys and detects tracking/hash issues', () => {
    const utm = getCanonicalComparisonKeys('https://example.com/shop?utm_source=fb');
    assert.equal(utm.hasTrackingParams, true);
    assert.equal(getCanonicalComparisonKeys('https://example.com/#top').hasHash, true);
    assert.equal(getCanonicalComparisonKeys('https://example.com/about/').noSlashKey, 'https://example.com/about');
  });

  await t.test('audits and repairs dirty XML sitemaps', () => {
    const dirtyXml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>https://example.com/page1?utm_source=test</loc><priority>0.8</priority></url>
  <url><loc>https://example.com/page1</loc></url>
  <url><loc>http://example.com/about</loc></url>
</urlset>`;

    const report = validateAndAuditSitemapXml(dirtyXml);
    assert.equal(report.isValidXml, true);
    assert.equal(report.totalUrls, 3);
    assert.equal(report.trackingParamIssues.length, 1);
    assert.equal(report.insecureHttpUrls.length, 1);
    assert.equal(report.deprecatedTagsCount, 1);

    const { repairedXml, changesCount } = repairSitemapXml(dirtyXml, {
      cleanGoogleStrict: true,
      stripTracking: true,
      forceHttps: true,
      removeDuplicates: true,
    });
    assert.ok(changesCount >= 1);
    assert.ok(!repairedXml.includes('utm_source'));
    assert.ok(repairedXml.includes('https://example.com/about'));
    assert.equal((repairedXml.match(/<loc>/g) || []).length, 2);
  });

  await t.test('builds directory tree and splits large sitemaps', () => {
    const tree = buildDirectoryArchitectureTree([
      { loc: 'https://example.com/' },
      { loc: 'https://example.com/blog/post-1' },
      { loc: 'https://example.com/products/a' },
      { loc: 'https://example.com/products/b' },
    ]);
    assert.equal(tree[0].folder, '/products/');
    assert.equal(tree[0].count, 2);

    const split = generateCleanSitemaps(
      ['https://example.com/1', 'https://example.com/2', 'https://example.com/3'],
      {
        googleStrictLeanMode: true,
        includeLastmod: true,
        lastmodDate: '2026-11-13',
        defaultChangefreq: 'weekly',
        defaultPriority: '0.8',
        stripTrackingParams: true,
        removeHashFragments: true,
        forceHttps: true,
        trailingSlashRule: 'preserve',
        autoEscapeEntities: true,
        buildHreflangs: false,
        maxUrlsPerFile: 2,
      }
    );
    assert.equal(split.isSplit, true);
    assert.equal(split.files.length, 3);
    assert.equal(split.files[0].filename, 'sitemap_index.xml');
    assert.ok(split.robotsTxtSnippet.includes('Sitemap: https://example.com/sitemap_index.xml'));

    const trailingSlashRes = generateCleanSitemaps(
      ['https://mysite.example/page'],
      {
        googleStrictLeanMode: true,
        includeLastmod: true,
        lastmodDate: '2026-12-21',
        defaultChangefreq: 'weekly',
        defaultPriority: '0.8',
        stripTrackingParams: true,
        removeHashFragments: true,
        forceHttps: true,
        trailingSlashRule: 'preserve',
        autoEscapeEntities: true,
        buildHreflangs: false,
        maxUrlsPerFile: 50000,
        baseDomainForIndex: 'https://mysite.example///',
      }
    );
    assert.ok(trailingSlashRes.robotsTxtSnippet.includes('Sitemap: https://mysite.example/sitemap.xml'));
    assert.ok(!trailingSlashRes.robotsTxtSnippet.includes('//sitemap.xml'));
  });
});
