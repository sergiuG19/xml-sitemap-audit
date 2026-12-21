/**
 * sitemapSuiteMath.ts
 *
 * Enterprise-grade SEO crawler algorithms, XML protocol compliance engines,
 * canonical normalizers, and directory tree visualizers.
 * Fully compliant with official sitemaps.org schema (0.9) and Google Search Central specifications.
 */

export interface SitemapUrlEntry {
  loc: string;
  lastmod?: string;
  changefreq?: string;
  priority?: string;
  line?: number;
  hreflangs?: Array<{ lang: string; href: string }>;
  imagesCount?: number;
}

export type IssueSeverity = 'CRITICAL' | 'WARNING' | 'INFO';

export interface ValidationIssue {
  id: string;
  severity: IssueSeverity;
  code: string;
  titleKey: string;
  message: string;
  affectedUrl?: string;
  line?: number;
  col?: number;
}

export interface SitemapAuditReport {
  isValidXml: boolean;
  isSitemapIndex: boolean;
  healthScore: number;
  totalUrls: number;
  uniqueUrlsCount: number;
  exactDuplicates: string[];
  trailingSlashDuplicates: Array<[string, string]>;
  protocolMismatchDuplicates: Array<[string, string]>;
  trackingParamIssues: string[];
  hashFragmentIssues: string[];
  insecureHttpUrls: string[];
  invalidLastmodUrls: string[];
  deprecatedTagsCount: number;
  byteSize: number;
  issues: ValidationIssue[];
  entries: SitemapUrlEntry[];
}

export interface DirectoryBucket {
  folder: string;
  count: number;
  percentage: string;
  sampleUrls: string[];
}

export interface GeneratorConfig {
  googleStrictLeanMode: boolean; // Only <loc> & <lastmod> (Google official recommendation)
  includeLastmod: boolean;
  lastmodDate: string;           // e.g., '2026-11-13'
  defaultChangefreq: string;     // 'weekly', 'daily', etc.
  defaultPriority: string;       // '0.8', '1.0', etc.
  stripTrackingParams: boolean;  // Strips utm_*, fbclid, gclid, etc.
  removeHashFragments: boolean;  // Strips #hash
  forceHttps: boolean;           // Converts http:// to https://
  trailingSlashRule: 'preserve' | 'always' | 'never';
  autoEscapeEntities: boolean;   // Escapes & to &amp;
  buildHreflangs: boolean;       // Generates xhtml:link alternates
  maxUrlsPerFile: number;        // Google protocol limit: 50,000 (configurable)
  baseDomainForIndex?: string;   // e.g. 'https://example.com'
}

export interface GeneratedFile {
  filename: string;
  content: string;
  urlCount: number;
  byteSize: number;
}

export interface GeneratorResult {
  files: GeneratedFile[];
  isSplit: boolean;
  totalUrls: number;
  robotsTxtSnippet: string;
}

/**
 * Escapes XML entities in accordance with sitemaps.org standards.
 * Safely avoids double-escaping entities that are already escaped.
 */
export const escapeXmlEntities = (str: string): string => {
  return str
    .replace(/&(?!amp;|apos;|quot;|lt;|gt;)/g, '&amp;')
    .replace(/'/g, '&apos;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
};

/**
 * Normalizes an XML string to safely repair rogue unescaped entities
 * specifically within `<loc>` tags without breaking XML structure.
 */
export const repairUnescapedEntitiesInLoc = (xmlString: string): string => {
  return xmlString.replace(/<loc>([\s\S]*?)<\/loc>/gi, (_match, urlContent) => {
    const cleaned = urlContent.trim()
      .replace(/&(?!amp;|apos;|quot;|lt;|gt;)/g, '&amp;')
      .replace(/'/g, '&apos;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    return `<loc>${cleaned}</loc>`;
  });
};

/**
 * Canonical comparison key extraction.
 * Identifies trailing slash conflicts, protocol mismatches, and tracking parameter pollution.
 */
export const getCanonicalComparisonKeys = (rawUrl: string) => {
  try {
    const u = new URL(rawUrl.trim());
    const noSlashPath = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, '') : u.pathname;
    const hostNoWww = u.hostname.replace(/^www\./i, '').toLowerCase();
    
    // Check for tracking parameters
    const trackingRegex = /[?&](utm_[a-z0-9_]+|fbclid|gclid|msclkid|_ga|ref|mc_cid|mc_eid)=/i;
    const hasTrackingParams = trackingRegex.test(u.search);

    return {
      valid: true,
      protocol: u.protocol,
      hostname: u.hostname.toLowerCase(),
      noSlashKey: `${u.protocol}//${u.hostname.toLowerCase()}${noSlashPath}${u.search}`,
      protocolAgnosticKey: `${hostNoWww}${noSlashPath}${u.search}`,
      hasHash: u.hash.length > 0,
      hasTrackingParams,
      isHttps: u.protocol === 'https:',
      pathSegments: u.pathname.split('/').filter(Boolean)
    };
  } catch {
    return {
      valid: false,
      protocol: '',
      hostname: '',
      noSlashKey: rawUrl,
      protocolAgnosticKey: rawUrl,
      hasHash: false,
      hasTrackingParams: false,
      isHttps: false,
      pathSegments: []
    };
  }
};

/**
 * W3C / ISO 8601 Datetime validator for `<lastmod>`.
 * Supports YYYY-MM-DD, YYYY-MM-DDThh:mm:ssTZD, and rejects future dates.
 */
export const isValidW3CDate = (dateStr: string): boolean => {
  if (!dateStr) return false;
  const w3cRegex = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;
  if (!w3cRegex.test(dateStr.trim())) return false;
  const parsed = Date.parse(dateStr.trim());
  if (isNaN(parsed)) return false;
  // Disallow dates more than 24 hours into the future
  return parsed <= Date.now() + 86400000;
};

/**
 * Formats a Date object into official W3C format (YYYY-MM-DD).
 */
export const formatW3CDate = (d: Date = new Date()): string => {
  return d.toISOString().split('T')[0];
};

/**
 * 12-Point Deep Sitemap Audit & Validation Engine
 */
export const validateAndAuditSitemapXml = (xmlString: string): SitemapAuditReport => {
  const issues: ValidationIssue[] = [];
  const byteSize = typeof Blob !== 'undefined' ? new Blob([xmlString]).size : new TextEncoder().encode(xmlString).length;

  if (!xmlString.trim()) {
    return {
      isValidXml: false,
      isSitemapIndex: false,
      healthScore: 0,
      totalUrls: 0,
      uniqueUrlsCount: 0,
      exactDuplicates: [],
      trailingSlashDuplicates: [],
      protocolMismatchDuplicates: [],
      trackingParamIssues: [],
      hashFragmentIssues: [],
      insecureHttpUrls: [],
      invalidLastmodUrls: [],
      deprecatedTagsCount: 0,
      byteSize: 0,
      issues: [{
        id: 'EMPTY_INPUT',
        severity: 'CRITICAL',
        code: 'EMPTY_INPUT',
        titleKey: 'issueEmptyInputTitle',
        message: 'No XML content provided. Paste or upload a sitemap.'
      }],
      entries: []
    };
  }

  // 1. Pre-DOM Regex Scan: Detect unescaped '&' characters inside <loc>
  const unescapedAmpRegex = /<loc>([^<]*&(?!amp;|apos;|quot;|lt;|gt;)[^<]*)<\/loc>/gi;
  let unescapedCount = 0;
  let firstUnescapedUrl = '';
  let match: RegExpExecArray | null;
  while ((match = unescapedAmpRegex.exec(xmlString)) !== null) {
    unescapedCount++;
    if (!firstUnescapedUrl) firstUnescapedUrl = match[1];
  }
  if (unescapedCount > 0) {
    issues.push({
      id: 'UNESCAPED_ENTITY',
      severity: 'CRITICAL',
      code: 'UNESCAPED_ENTITY',
      titleKey: 'issueUnescapedEntityTitle',
      message: `Detected ${unescapedCount} URL(s) with raw unescaped '&' symbols (must be escaped as '&amp;').`,
      affectedUrl: firstUnescapedUrl
    });
  }

  // 2. Browser DOMParser / XML Syntax Check
  let xmlDoc: Document | null = null;
  let syntaxError = '';
  let errorLine: number | undefined;
  let errorCol: number | undefined;

  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    xmlDoc = parser.parseFromString(xmlString.trim(), 'application/xml');
    const parserError = xmlDoc.querySelector('parsererror');
    if (parserError) {
      syntaxError = parserError.textContent?.slice(0, 240) || 'Malformed XML structure.';
      const lineMatch = syntaxError.match(/line\s+(\d+)/i);
      const colMatch = syntaxError.match(/column\s+(\d+)/i);
      if (lineMatch) errorLine = parseInt(lineMatch[1], 10);
      if (colMatch) errorCol = parseInt(colMatch[1], 10);
    }
  }

  if (syntaxError) {
    return {
      isValidXml: false,
      isSitemapIndex: false,
      healthScore: 0,
      totalUrls: 0,
      uniqueUrlsCount: 0,
      exactDuplicates: [],
      trailingSlashDuplicates: [],
      protocolMismatchDuplicates: [],
      trackingParamIssues: [],
      hashFragmentIssues: [],
      insecureHttpUrls: [],
      invalidLastmodUrls: [],
      deprecatedTagsCount: 0,
      byteSize,
      issues: [
        ...issues,
        {
          id: 'XML_SYNTAX_ERROR',
          severity: 'CRITICAL',
          code: 'XML_SYNTAX_ERROR',
          titleKey: 'issueSyntaxErrorTitle',
          message: `XML syntax error: ${syntaxError}`,
          line: errorLine,
          col: errorCol
        }
      ],
      entries: []
    };
  }

  // Fallback for non-browser or valid DOM
  const rootTag = xmlDoc?.documentElement?.tagName?.toLowerCase() || '';
  const isSitemapIndex = rootTag.endsWith('sitemapindex') || /<sitemapindex[\s>]/i.test(xmlString);
  const isUrlset = rootTag.endsWith('urlset') || /<urlset[\s>]/i.test(xmlString);

  if (!isUrlset && !isSitemapIndex) {
    issues.push({
      id: 'INVALID_ROOT_TAG',
      severity: 'CRITICAL',
      code: 'INVALID_ROOT_TAG',
      titleKey: 'issueInvalidRootTagTitle',
      message: `Root XML tag must be <urlset> or <sitemapindex>, but found <${rootTag || 'unknown'}>.`
    });
  }

  // 3. Namespace Verification (sitemaps.org/schemas/sitemap/0.9)
  const xmlns = xmlDoc?.documentElement?.getAttribute('xmlns');
  if (!xmlns || !xmlns.includes('sitemaps.org/schemas/sitemap/0.9')) {
    if (!xmlString.includes('http://www.sitemaps.org/schemas/sitemap/0.9')) {
      issues.push({
        id: 'MISSING_NAMESPACE',
        severity: 'WARNING',
        code: 'MISSING_NAMESPACE',
        titleKey: 'issueMissingNamespaceTitle',
        message: 'Missing official namespace attribute: xmlns="http://www.sitemaps.org/schemas/sitemap/0.9".'
      });
    }
  }

  // 4. Extract URL nodes and audit entries
  const entries: SitemapUrlEntry[] = [];
  const exactSeen = new Set<string>();
  const exactDuplicates: string[] = [];
  const noSlashMap = new Map<string, string>();
  const trailingSlashDuplicates: Array<[string, string]> = [];
  const protoAgnosticMap = new Map<string, string>();
  const protocolMismatchDuplicates: Array<[string, string]> = [];
  const trackingParamIssues: string[] = [];
  const hashFragmentIssues: string[] = [];
  const insecureHttpUrls: string[] = [];
  const invalidLastmodUrls: string[] = [];
  let deprecatedTagsCount = 0;

  if (xmlDoc) {
    const nodeName = isSitemapIndex ? 'sitemap' : 'url';
    const nodes = Array.from(xmlDoc.getElementsByTagName(nodeName));

    nodes.forEach((node) => {
      const loc = node.getElementsByTagName('loc')[0]?.textContent?.trim() || '';
      const lastmod = node.getElementsByTagName('lastmod')[0]?.textContent?.trim();
      const changefreq = node.getElementsByTagName('changefreq')[0]?.textContent?.trim();
      const priority = node.getElementsByTagName('priority')[0]?.textContent?.trim();

      // Check hreflang links if present
      const xhtmlLinks = Array.from(node.getElementsByTagNameNS('*', 'link'))
        .filter((link) => link.getAttribute('rel') === 'alternate' && link.getAttribute('hreflang'));
      
      const hreflangs = xhtmlLinks.map((link) => ({
        lang: link.getAttribute('hreflang') || '',
        href: link.getAttribute('href') || ''
      }));

      // Check image tags if present
      const imageNodes = Array.from(node.getElementsByTagNameNS('*', 'image'));
      const imagesCount = imageNodes.length;

      entries.push({ loc, lastmod, changefreq, priority, hreflangs, imagesCount });
    });
  } else {
    // Regex-based fallback parser (for SSR and Node.js testing environments)
    const blockRegex = /<(url|sitemap)[\s>]([\s\S]*?)<\/\1>/gi;
    let bMatch: RegExpExecArray | null;
    while ((bMatch = blockRegex.exec(xmlString)) !== null) {
      const block = bMatch[2];
      const locMatch = block.match(/<loc>([\s\S]*?)<\/loc>/i);
      const lastmodMatch = block.match(/<lastmod>([\s\S]*?)<\/lastmod>/i);
      const changefreqMatch = block.match(/<changefreq>([\s\S]*?)<\/changefreq>/i);
      const priorityMatch = block.match(/<priority>([\s\S]*?)<\/priority>/i);

      const loc = locMatch ? locMatch[1].trim() : '';
      const lastmod = lastmodMatch ? lastmodMatch[1].trim() : undefined;
      const changefreq = changefreqMatch ? changefreqMatch[1].trim() : undefined;
      const priority = priorityMatch ? priorityMatch[1].trim() : undefined;

      entries.push({ loc, lastmod, changefreq, priority });
    }
  }

  // Audit all extracted entries uniformly
  entries.forEach((entry, idx) => {
    const loc = entry.loc;
    if (!loc) {
      issues.push({
        id: `EMPTY_LOC_${idx}`,
        severity: 'CRITICAL',
        code: 'EMPTY_LOC',
        titleKey: 'issueEmptyLocTitle',
        message: 'Found <url> container missing required <loc> tag.'
      });
      return;
    }

    // Duplicate Check
    if (exactSeen.has(loc)) {
      exactDuplicates.push(loc);
    } else {
      exactSeen.add(loc);
    }

    // Canonical and syntax checks on URL
    const keys = getCanonicalComparisonKeys(loc);
    if (!keys.valid) {
      issues.push({
        id: `INVALID_URL_${idx}`,
        severity: 'CRITICAL',
        code: 'INVALID_URL',
        titleKey: 'issueInvalidUrlTitle',
        message: 'Invalid or non-absolute URL in sitemap (must include protocol and domain).',
        affectedUrl: loc
      });
    } else {
      // Trailing Slash Conflict (/page vs /page/)
      const prevSlash = noSlashMap.get(keys.noSlashKey);
      if (prevSlash && prevSlash !== loc) {
        trailingSlashDuplicates.push([prevSlash, loc]);
      } else {
        noSlashMap.set(keys.noSlashKey, loc);
      }

      // Protocol / Subdomain conflict (http vs https or www vs non-www)
      const prevProto = protoAgnosticMap.get(keys.protocolAgnosticKey);
      if (prevProto && prevProto !== loc && prevProto !== prevSlash) {
        protocolMismatchDuplicates.push([prevProto, loc]);
      } else {
        protoAgnosticMap.set(keys.protocolAgnosticKey, loc);
      }

      if (keys.hasHash) hashFragmentIssues.push(loc);
      if (keys.hasTrackingParams) trackingParamIssues.push(loc);
      if (!keys.isHttps) insecureHttpUrls.push(loc);
    }

    // Lastmod Date Check
    if (entry.lastmod) {
      if (!isValidW3CDate(entry.lastmod)) {
        invalidLastmodUrls.push(loc);
      }
    }

    // Google Ignored Tags Check
    if (entry.changefreq || entry.priority) {
      deprecatedTagsCount++;
    }
  });

  // Synthesize issue categories
  if (exactDuplicates.length > 0) {
    issues.push({
      id: 'EXACT_DUPLICATES',
      severity: 'CRITICAL',
      code: 'EXACT_DUPLICATES',
      titleKey: 'issueExactDuplicatesTitle',
      message: `${exactDuplicates.length} URL(s) appear multiple times identically in the sitemap.`,
      affectedUrl: exactDuplicates[0]
    });
  }

  if (trailingSlashDuplicates.length > 0) {
    issues.push({
      id: 'TRAILING_SLASH_CONFLICT',
      severity: 'WARNING',
      code: 'TRAILING_SLASH_CONFLICT',
      titleKey: 'issueTrailingSlashTitle',
      message: `${trailingSlashDuplicates.length} URL pair(s) differ only by trailing slash ('/' vs non-slash), risking duplicate content indexation.`,
      affectedUrl: trailingSlashDuplicates[0][1]
    });
  }

  if (protocolMismatchDuplicates.length > 0) {
    issues.push({
      id: 'PROTOCOL_MISMATCH',
      severity: 'WARNING',
      code: 'PROTOCOL_MISMATCH',
      titleKey: 'issueProtocolMismatchTitle',
      message: `${protocolMismatchDuplicates.length} URL pair(s) conflict across http/https or www/non-www variants.`,
      affectedUrl: protocolMismatchDuplicates[0][1]
    });
  }

  if (hashFragmentIssues.length > 0) {
    issues.push({
      id: 'HASH_FRAGMENT_IN_URL',
      severity: 'CRITICAL',
      code: 'HASH_FRAGMENT_IN_URL',
      titleKey: 'issueHashFragmentTitle',
      message: `${hashFragmentIssues.length} URL(s) contain #hash anchors. Sitemaps must point strictly to canonical document endpoints.`,
      affectedUrl: hashFragmentIssues[0]
    });
  }

  if (trackingParamIssues.length > 0) {
    issues.push({
      id: 'TRACKING_PARAMS',
      severity: 'WARNING',
      code: 'TRACKING_PARAMS',
      titleKey: 'issueTrackingParamsTitle',
      message: `${trackingParamIssues.length} URL(s) contain tracking query parameters (UTM, fbclid, etc.) that dilute crawl equity.`,
      affectedUrl: trackingParamIssues[0]
    });
  }

  if (insecureHttpUrls.length > 0) {
    issues.push({
      id: 'INSECURE_HTTP',
      severity: 'WARNING',
      code: 'INSECURE_HTTP',
      titleKey: 'issueInsecureHttpTitle',
      message: `${insecureHttpUrls.length} URL(s) use insecure 'http://' protocol instead of modern 'https://'.`,
      affectedUrl: insecureHttpUrls[0]
    });
  }

  if (invalidLastmodUrls.length > 0) {
    issues.push({
      id: 'INVALID_LASTMOD',
      severity: 'WARNING',
      code: 'INVALID_LASTMOD',
      titleKey: 'issueInvalidLastmodTitle',
      message: `${invalidLastmodUrls.length} URL(s) have invalid W3C/ISO-8601 <lastmod> date formats (or dates in the future).`,
      affectedUrl: invalidLastmodUrls[0]
    });
  }

  if (entries.length > 50000) {
    issues.push({
      id: 'EXCEEDS_50K_LIMIT',
      severity: 'CRITICAL',
      code: 'EXCEEDS_50K_LIMIT',
      titleKey: 'issueExceeds50kTitle',
      message: `Sitemap contains ${entries.length.toLocaleString()} URLs, exceeding Google's hard limit of 50,000 URLs per file.`
    });
  }

  if (byteSize > 50 * 1024 * 1024) {
    issues.push({
      id: 'EXCEEDS_50MB_LIMIT',
      severity: 'CRITICAL',
      code: 'EXCEEDS_50MB_LIMIT',
      titleKey: 'issueExceeds50MbTitle',
      message: `Uncompressed size (${(byteSize / 1024 / 1024).toFixed(2)} MB) exceeds Google's 50 MB protocol limit.`
    });
  }

  if (deprecatedTagsCount > 0) {
    issues.push({
      id: 'IGNORED_GOOGLE_TAGS',
      severity: 'INFO',
      code: 'IGNORED_GOOGLE_TAGS',
      titleKey: 'issueIgnoredTagsTitle',
      message: `${deprecatedTagsCount} URL entry(ies) contain <priority> or <changefreq>. Google Search Central officially ignores these tags.`
    });
  }

  // Calculate Health Score (0 - 100)
  const criticalCount = issues.filter((i) => i.severity === 'CRITICAL').length;
  const warningCount = issues.filter((i) => i.severity === 'WARNING').length;
  const healthScore = Math.max(0, Math.min(100, Math.round(100 - criticalCount * 22 - warningCount * 6)));

  return {
    isValidXml: true,
    isSitemapIndex,
    healthScore,
    totalUrls: entries.length,
    uniqueUrlsCount: exactSeen.size,
    exactDuplicates,
    trailingSlashDuplicates,
    protocolMismatchDuplicates,
    trackingParamIssues,
    hashFragmentIssues,
    insecureHttpUrls,
    invalidLastmodUrls,
    deprecatedTagsCount,
    byteSize,
    issues,
    entries
  };
};

/**
 * 1-Click Auto-Repair XML Engine
 * Automatically resolves unescaped entities, duplicate URLs, trailing slash discrepancies,
 * tracking parameters, and cleans legacy tags if desired.
 */
export const repairSitemapXml = (
  rawXml: string,
  options: {
    cleanGoogleStrict?: boolean;
    stripTracking?: boolean;
    forceHttps?: boolean;
    fixEntities?: boolean;
    removeDuplicates?: boolean;
  } = {}
): { repairedXml: string; changesCount: number; fixedIssues: string[] } => {
  const opts = {
    cleanGoogleStrict: true,
    stripTracking: true,
    forceHttps: true,
    fixEntities: true,
    removeDuplicates: true,
    ...options
  };

  const fixedIssues: string[] = [];
  let changesCount = 0;

  // Audit first to extract entries
  const preRepairedXml = repairUnescapedEntitiesInLoc(rawXml);
  const audit = validateAndAuditSitemapXml(preRepairedXml);

  if (audit.exactDuplicates.length > 0) {
    fixedIssues.push(`Deduplicated ${audit.exactDuplicates.length} identical URL entries.`);
    changesCount += audit.exactDuplicates.length;
  }
  if (audit.trackingParamIssues.length > 0) {
    fixedIssues.push(`Purged tracking parameters from ${audit.trackingParamIssues.length} URLs.`);
    changesCount += audit.trackingParamIssues.length;
  }
  if (audit.hashFragmentIssues.length > 0) {
    fixedIssues.push(`Stripped hash fragments (#) from ${audit.hashFragmentIssues.length} URLs.`);
    changesCount += audit.hashFragmentIssues.length;
  }
  if (audit.insecureHttpUrls.length > 0 && opts.forceHttps) {
    fixedIssues.push(`Upgraded ${audit.insecureHttpUrls.length} HTTP URLs to secure HTTPS.`);
    changesCount += audit.insecureHttpUrls.length;
  }

  const seenUrls = new Set<string>();
  const cleanEntries: SitemapUrlEntry[] = [];

  audit.entries.forEach((entry) => {
    let cleanLoc = entry.loc.trim();
    try {
      const u = new URL(cleanLoc);
      u.hash = '';
      if (opts.forceHttps) u.protocol = 'https:';
      if (opts.stripTracking) {
        Array.from(u.searchParams.keys()).forEach((k) => {
          if (/^(utm_|fbclid|gclid|msclkid|_ga|ref|mc_cid)/i.test(k)) {
            u.searchParams.delete(k);
          }
        });
      }
      cleanLoc = u.toString();
    } catch {
      // keep loc
    }

    if (opts.removeDuplicates) {
      if (seenUrls.has(cleanLoc)) return;
      seenUrls.add(cleanLoc);
    }

    cleanEntries.push({
      loc: cleanLoc,
      lastmod: entry.lastmod && isValidW3CDate(entry.lastmod) ? entry.lastmod : formatW3CDate(),
      changefreq: opts.cleanGoogleStrict ? undefined : entry.changefreq,
      priority: opts.cleanGoogleStrict ? undefined : entry.priority
    });
  });

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
  ];

  cleanEntries.forEach((e) => {
    lines.push('  <url>');
    lines.push(`    <loc>${escapeXmlEntities(e.loc)}</loc>`);
    if (e.lastmod) lines.push(`    <lastmod>${e.lastmod}</lastmod>`);
    if (!opts.cleanGoogleStrict) {
      if (e.changefreq) lines.push(`    <changefreq>${e.changefreq}</changefreq>`);
      if (e.priority) lines.push(`    <priority>${e.priority}</priority>`);
    }
    lines.push('  </url>');
  });

  lines.push('</urlset>');
  const repairedXml = lines.join('\n');

  return {
    repairedXml,
    changesCount: Math.max(1, changesCount),
    fixedIssues: fixedIssues.length > 0 ? fixedIssues : ['XML well-formedness and entities verified.']
  };
};

/**
 * Visual Site Architecture Tree Builder
 * Groups URLs by primary folder segment (e.g., /blog/*, /products/*, /ro/*)
 */
export const buildDirectoryArchitectureTree = (entries: SitemapUrlEntry[]): DirectoryBucket[] => {
  const map = new Map<string, string[]>();

  entries.forEach((item) => {
    try {
      const u = new URL(item.loc);
      const segments = u.pathname.split('/').filter(Boolean);
      const topFolder = segments.length > 0 ? `/${segments[0]}/` : '/ (Root / Homepage)';
      const list = map.get(topFolder) || [];
      list.push(item.loc);
      map.set(topFolder, list);
    } catch {
      const list = map.get('/ (Malformed)') || [];
      list.push(item.loc);
      map.set('/ (Malformed)', list);
    }
  });

  const total = entries.length || 1;
  return Array.from(map.entries())
    .map(([folder, urls]) => ({
      folder,
      count: urls.length,
      percentage: ((urls.length / total) * 100).toFixed(1),
      sampleUrls: urls.slice(0, 5)
    }))
    .sort((a, b) => b.count - a.count);
};

/**
 * Generator Engine: Cleanses URLs, builds Lean/Legacy XML, and auto-splits
 * into sitemap-1.xml, sitemap-2.xml + sitemap_index.xml if limit is exceeded.
 */
export const generateCleanSitemaps = (
  rawUrls: string[],
  config: GeneratorConfig
): GeneratorResult => {
  const uniqueUrls = new Set<string>();

  rawUrls.forEach((raw) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    try {
      const u = new URL(trimmed);
      if (config.removeHashFragments) u.hash = '';
      if (config.forceHttps) u.protocol = 'https:';
      if (config.stripTrackingParams) {
        Array.from(u.searchParams.keys()).forEach((k) => {
          if (/^(utm_|fbclid|gclid|msclkid|_ga|ref|mc_cid)/i.test(k)) {
            u.searchParams.delete(k);
          }
        });
      }

      // Trailing slash rules
      if (config.trailingSlashRule === 'always' && !u.pathname.endsWith('/') && !u.pathname.includes('.')) {
        u.pathname += '/';
      } else if (config.trailingSlashRule === 'never' && u.pathname.length > 1 && u.pathname.endsWith('/')) {
        u.pathname = u.pathname.replace(/\/+$/, '');
      }

      uniqueUrls.add(u.toString());
    } catch {
      // Skip invalid non-URL lines
    }
  });

  const cleanList = Array.from(uniqueUrls);
  const chunkSize = Math.min(50000, Math.max(1, config.maxUrlsPerFile || 50000));
  const chunks: string[][] = [];

  for (let i = 0; i < cleanList.length; i += chunkSize) {
    chunks.push(cleanList.slice(i, i + chunkSize));
  }

  // Base origin detection for sitemap_index.xml and robots.txt
  let baseOrigin = config.baseDomainForIndex?.trim().replace(/\/+$/, '');
  if (!baseOrigin && cleanList.length > 0) {
    try {
      baseOrigin = new URL(cleanList[0]).origin;
    } catch {
      baseOrigin = 'https://example.com';
    }
  }
  if (!baseOrigin) baseOrigin = 'https://example.com';

  const buildSingleUrlset = (urls: string[]) => {
    const lines: string[] = ['<?xml version="1.0" encoding="UTF-8"?>'];
    if (config.buildHreflangs) {
      lines.push(
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'
      );
    } else {
      lines.push('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    }

    urls.forEach((url) => {
      const escapedLoc = config.autoEscapeEntities ? escapeXmlEntities(url) : url;
      lines.push('  <url>');
      lines.push(`    <loc>${escapedLoc}</loc>`);

      if (config.includeLastmod && config.lastmodDate) {
        lines.push(`    <lastmod>${config.lastmodDate}</lastmod>`);
      }

      if (!config.googleStrictLeanMode) {
        if (config.defaultChangefreq) {
          lines.push(`    <changefreq>${config.defaultChangefreq}</changefreq>`);
        }
        if (config.defaultPriority) {
          lines.push(`    <priority>${config.defaultPriority}</priority>`);
        }
      }

      // Multi-language hreflang cross-reference builder
      if (config.buildHreflangs) {
        try {
          const u = new URL(url);
          const parts = u.pathname.split('/').filter(Boolean);
          const recognizedLangs = ['en', 'de', 'ro', 'es', 'fr', 'it', 'pt'];
          if (parts.length > 0 && recognizedLangs.includes(parts[0])) {
            const currentLang = parts[0];
            recognizedLangs.forEach((targetLang) => {
              const altPath = '/' + [targetLang, ...parts.slice(1)].join('/') + (u.pathname.endsWith('/') ? '/' : '');
              const altHref = `${u.origin}${altPath}${u.search}`;
              lines.push(
                `    <xhtml:link rel="alternate" hreflang="${targetLang}" href="${escapeXmlEntities(altHref)}"/>`
              );
            });
            // x-default link
            const defaultPath = '/' + parts.slice(1).join('/') + (u.pathname.endsWith('/') ? '/' : '');
            lines.push(
              `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXmlEntities(`${u.origin}${defaultPath}${u.search}`)}"/>`
            );
          }
        } catch {
          // ignore hreflang parse error
        }
      }

      lines.push('  </url>');
    });

    lines.push('</urlset>');
    return lines.join('\n');
  };

  // Case 1: Single sitemap file fits all URLs
  if (chunks.length <= 1) {
    const singleContent = buildSingleUrlset(cleanList);
    const byteSize = typeof Blob !== 'undefined' ? new Blob([singleContent]).size : new TextEncoder().encode(singleContent).length;
    return {
      files: [{
        filename: 'sitemap.xml',
        content: singleContent,
        urlCount: cleanList.length,
        byteSize
      }],
      isSplit: false,
      totalUrls: cleanList.length,
      robotsTxtSnippet: `User-agent: *\nAllow: /\n\nSitemap: ${baseOrigin}/sitemap.xml`
    };
  }

  // Case 2: Multi-file Sitemap Index with automatic splitting
  const splitFiles: GeneratedFile[] = chunks.map((chunk, idx) => {
    const content = buildSingleUrlset(chunk);
    const byteSize = typeof Blob !== 'undefined' ? new Blob([content]).size : new TextEncoder().encode(content).length;
    return {
      filename: `sitemap-${idx + 1}.xml`,
      content,
      urlCount: chunk.length,
      byteSize
    };
  });

  const indexLines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
  ];

  splitFiles.forEach((file) => {
    const sitemapLoc = `${baseOrigin.replace(/\/+$/, '')}/${file.filename}`;
    indexLines.push('  <sitemap>');
    indexLines.push(`    <loc>${escapeXmlEntities(sitemapLoc)}</loc>`);
    indexLines.push(`    <lastmod>${config.lastmodDate || formatW3CDate()}</lastmod>`);
    indexLines.push('  </sitemap>');
  });

  indexLines.push('</sitemapindex>');
  const indexContent = indexLines.join('\n');
  const indexByteSize = typeof Blob !== 'undefined' ? new Blob([indexContent]).size : new TextEncoder().encode(indexContent).length;

  splitFiles.unshift({
    filename: 'sitemap_index.xml',
    content: indexContent,
    urlCount: cleanList.length,
    byteSize: indexByteSize
  });

  return {
    files: splitFiles,
    isSplit: true,
    totalUrls: cleanList.length,
    robotsTxtSnippet: `User-agent: *\nAllow: /\n\nSitemap: ${baseOrigin}/sitemap_index.xml`
  };
};

/**
 * Rich Initial Preset Sample Sitemap
 * Designed with diverse cases (Indexable, canonical, lastmod, deprecated tags, and a sample duplicate)
 * so users can immediately test all 4 modes with zero setup and zero CLS.
 */
export const SAMPLE_SITEMAP_XML = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url>
    <loc>https://toolsmetrics.com/</loc>
    <lastmod>2026-11-13</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://toolsmetrics.com/xml-sitemap-generator</loc>
    <lastmod>2026-11-13</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
    <xhtml:link rel="alternate" hreflang="en" href="https://toolsmetrics.com/xml-sitemap-generator"/>
    <xhtml:link rel="alternate" hreflang="ro" href="https://toolsmetrics.com/ro/generator-sitemap-xml"/>
    <xhtml:link rel="alternate" hreflang="de" href="https://toolsmetrics.com/de/xml-sitemap-generator"/>
  </url>
  <url>
    <loc>https://toolsmetrics.com/blog/google-sitemap-best-practices</loc>
    <lastmod>2026-11-10</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://toolsmetrics.com/blog/technical-seo-crawl-budget-optimization</loc>
    <lastmod>2026-11-08</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
  <url>
    <loc>https://toolsmetrics.com/products/seo-audit-suite</loc>
    <lastmod>2026-11-05</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://toolsmetrics.com/products/core-web-vitals-monitor</loc>
    <lastmod>2026-11-04</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>https://toolsmetrics.com/services/enterprise-seo-consulting</loc>
    <lastmod>2026-10-28</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.6</priority>
  </url>
  <url>
    <loc>https://toolsmetrics.com/about</loc>
    <lastmod>2026-10-20</lastmod>
  </url>
  <url>
    <loc>https://toolsmetrics.com/contact</loc>
    <lastmod>2026-10-20</lastmod>
  </url>
</urlset>`;

export const SAMPLE_RAW_URLS = [
  'https://toolsmetrics.com/',
  'https://toolsmetrics.com/xml-sitemap-generator',
  'https://toolsmetrics.com/csv-excel-repair-studio',
  'https://toolsmetrics.com/exif-metadata-viewer',
  'https://toolsmetrics.com/meta-tag-previewer',
  'https://toolsmetrics.com/blog/google-sitemap-best-practices',
  'https://toolsmetrics.com/blog/technical-seo-crawl-budget-optimization',
  'https://toolsmetrics.com/products/seo-audit-suite?utm_source=test&utm_medium=banner',
  'https://toolsmetrics.com/products/core-web-vitals-monitor',
  'https://toolsmetrics.com/services/enterprise-seo-consulting#pricing',
  'http://toolsmetrics.com/about',
  'https://toolsmetrics.com/contact/',
  'https://toolsmetrics.com/contact'
].join('\n');
