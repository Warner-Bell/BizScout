/**
 * Small, dependency-free URL/domain helpers shared by the analysis handler
 * and its tests. Extracted so the logic can be unit-tested in isolation
 * (the handler itself pulls in the AWS SDK and Bedrock clients, which we
 * don't want to load in a unit test).
 */

/**
 * Extract the bare hostname (without a leading "www.") from a URL or a
 * bare domain string. Returns '' for empty/unparseable input.
 */
export function extractDomain(url: string): string {
  if (!url) return '';
  try {
    const urlObj = new URL(url.startsWith('http') ? url : `https://${url}`);
    return urlObj.hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

// Source types that legitimately live on a third-party domain (not the
// target company's own site) and therefore should NOT be discarded by the
// company-mixup domain filter purely for being off-domain. NEWS and
// MARKET_RESEARCH results can legitimately come from any news outlet or
// research site (Google Search, Wikipedia, trade press, ...), so no fixed
// hostname allow-list is possible for them - domain mismatch alone isn't
// evidence of a mixup for these two types.
export const EXTERNAL_SOURCE_TYPES = new Set(['NEWS', 'MARKET_RESEARCH']);

// Source types produced by a single first-party connector that always
// queries one specific well-known host. Unlike NEWS/MARKET_RESEARCH, these
// CAN be allow-listed by hostname: a REGULATORY_FILING result should only
// ever point at sec.gov, a DOMAIN_RECORD result only at rdap.org, etc. If a
// result claims one of these types but its URL doesn't match, that's a
// strong signal of a spoofed/attacker-supplied sourceType rather than a
// legitimate third-party citation, so it is NOT exempted from the domain
// filter (falls through and is filtered out unless it matches the target
// domain, which it never legitimately would).
const KNOWN_HOST_SOURCE_TYPES: Record<string, string[]> = {
  REGULATORY_FILING: ['sec.gov'],
  DOMAIN_RECORD: ['rdap.org'],
  PATENT: ['patents.google.com'],
};

function matchesKnownHost(sourceType: string, sourceDomain: string): boolean {
  const allowedHosts = KNOWN_HOST_SOURCE_TYPES[sourceType];
  if (!allowedHosts) return false;
  return allowedHosts.some(
    (host) => sourceDomain === host || sourceDomain.endsWith(`.${host}`)
  );
}

/**
 * Decide whether a collected data source should be kept given the target
 * company's domain. Keeps: exact domain match, subdomains of the target,
 * NEWS/MARKET_RESEARCH (no reliable hostname allow-list exists for them),
 * and REGULATORY_FILING/DOMAIN_RECORD/PATENT results whose URL matches the
 * one host each of those connectors actually queries.
 *
 * Fails CLOSED (discards) on an empty/unparseable source URL — a source
 * with no attributable domain provides no evidence it belongs to this
 * company at all, so it should not be trusted by default.
 */
export function shouldKeepSourceForDomain(
  sourceType: string,
  sourceUrl: string,
  targetWebsite: string
): boolean {
  const sourceDomain = extractDomain(sourceUrl);
  const targetDomain = extractDomain(targetWebsite);

  if (!sourceDomain) return false;
  if (sourceDomain === targetDomain) return true;
  if (targetDomain && sourceDomain.endsWith(`.${targetDomain}`)) return true;
  if (EXTERNAL_SOURCE_TYPES.has(sourceType)) return true;
  if (matchesKnownHost(sourceType, sourceDomain)) return true;

  return false;
}
