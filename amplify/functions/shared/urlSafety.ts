/**
 * SSRF guard shared by every Lambda that fetches a caller-influenced URL
 * (data-collector's website crawler + careers-page connector, and the
 * analysis handler's fallback fetch). Validates scheme and resolves the
 * hostname, rejecting anything that points at a private/loopback/
 * link-local/reserved address (including the cloud metadata address
 * 169.254.169.254) before the caller is allowed to fetch it.
 *
 * This does NOT protect against DNS-rebinding between the check and the
 * actual fetch (a TOCTOU gap inherent to any userland SSRF filter without
 * a fetch-time connect hook). It closes the straightforward "point the
 * analysis at an internal/metadata URL and read the response back" attack
 * that the security review flagged, which is the realistic threat model
 * for a low-QPS, best-effort recon tool.
 */

import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * Expand an IPv6 address to its 8 full 16-bit hex groups (handling `::`
 * compression and an embedded trailing IPv4 literal). Returns null if the
 * input isn't a syntactically valid IPv6 address. This is what lets
 * isPrivateOrReservedIp recognize an IPv4-mapped address regardless of
 * which of the two equivalent notations was used
 * (`::ffff:169.254.169.254` vs the fully-hex `::ffff:a9fe:a9fe`) - a
 * previous version only checked the dotted-quad form and missed the hex
 * form entirely.
 */
function expandIPv6Groups(address: string): string[] | null {
  const addr = address.split('%')[0]; // strip zone id, e.g. fe80::1%eth0
  if (isIP(addr) !== 6) return null;

  const expandSide = (side: string): string[] => {
    if (!side) return [];
    const groups = side.split(':');
    const last = groups[groups.length - 1];
    if (last.includes('.')) {
      // Trailing embedded IPv4 literal (e.g. "ffff:169.254.169.254") -
      // convert its 4 octets into the two 16-bit hex groups they represent.
      const octets = last.split('.').map(Number);
      if (octets.length !== 4 || octets.some((o) => Number.isNaN(o))) {
        return groups; // malformed; let the caller's group-count check fail
      }
      const hi = ((octets[0] << 8) | octets[1]).toString(16);
      const lo = ((octets[2] << 8) | octets[3]).toString(16);
      return [...groups.slice(0, -1), hi, lo];
    }
    return groups;
  };

  let full: string[];
  if (addr.includes('::')) {
    const [left, right] = addr.split('::');
    const head = expandSide(left);
    const tail = expandSide(right);
    const missing = 8 - head.length - tail.length;
    if (missing < 0) return null;
    full = [...head, ...new Array(missing).fill('0'), ...tail];
  } else {
    full = expandSide(addr);
  }

  if (full.length !== 8) return null;
  return full.map((g) => (g === '' ? '0' : g.padStart(4, '0').toLowerCase()));
}

/**
 * Returns true if the given IPv4/IPv6 address is private, loopback,
 * link-local (including the 169.254.169.254 cloud metadata address),
 * or otherwise reserved and should never be fetched on a caller's behalf.
 */
export function isPrivateOrReservedIp(address: string): boolean {
  const version = isIP(address);
  if (version === 4) {
    const octets = address.split('.').map(Number);
    const [a, b] = octets;
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local + cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 192 && b === 0 && octets[2] === 0) return true; // 192.0.0.0/24 (IETF protocol assignments)
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
    if (a === 224) return true; // multicast start of 224.0.0.0/4
    if (a >= 224) return true; // multicast/reserved 224.0.0.0/4 and 240.0.0.0/4
    return false;
  }
  if (version === 6) {
    const normalized = address.toLowerCase();
    if (normalized === '::1') return true; // loopback
    if (normalized === '::') return true; // unspecified
    if (normalized.startsWith('fe80:')) return true; // link-local
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true; // unique local (fc00::/7)
    if (normalized.startsWith('ff')) return true; // multicast

    // IPv4-mapped (::ffff:0:0/96) and IPv4-translated (::ffff:0:0:0/96,
    // rare) addresses embed a full IPv4 address in the last 32 bits.
    // Expanding to the canonical 8-group form handles BOTH notations
    // (dotted-quad and all-hex) uniformly, instead of string-matching one
    // specific prefix/format.
    const groups = expandIPv6Groups(normalized);
    if (groups) {
      // IPv4-mapped IPv6 address, ::ffff:0:0/96: first 5 groups zero,
      // 6th group is the literal 0xffff marker, last 2 groups are the
      // embedded IPv4 address.
      const isV4Mapped =
        groups.slice(0, 5).every((g) => g === '0000') && groups[5] === 'ffff';
      if (isV4Mapped) {
        const hi = parseInt(groups[6], 16);
        const lo = parseInt(groups[7], 16);
        const ipv4 = [
          (hi >> 8) & 0xff,
          hi & 0xff,
          (lo >> 8) & 0xff,
          lo & 0xff,
        ].join('.');
        return isPrivateOrReservedIp(ipv4);
      }
    }
    return false;
  }
  // Not a literal IP address (a hostname was passed in) - caller should
  // resolve it first via resolveAndCheck / assertSafePublicUrl.
  return false;
}

/**
 * Resolve a hostname and verify every returned address is a public,
 * non-reserved address. Throws if resolution fails or any address is
 * disallowed.
 */
async function assertHostnameResolvesToPublicAddress(
  hostname: string
): Promise<void> {
  // A literal IP in the URL - check it directly without a DNS lookup.
  if (isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error(
        `Refusing to fetch private/reserved address: ${hostname}`
      );
    }
    return;
  }

  let addresses: Array<{ address: string }>;
  try {
    addresses = await lookup(hostname, { all: true, verbatim: true });
  } catch (error) {
    throw new Error(
      `Could not resolve hostname "${hostname}": ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }

  if (addresses.length === 0) {
    throw new Error(`Hostname "${hostname}" did not resolve to any address`);
  }

  for (const { address } of addresses) {
    if (isPrivateOrReservedIp(address)) {
      throw new Error(
        `Refusing to fetch "${hostname}": resolves to private/reserved address ${address}`
      );
    }
  }
}

/**
 * Validate that `input` is a safe, public http(s) URL to fetch on a
 * caller's behalf, normalizing bare domains (no scheme) to https. Throws
 * a descriptive Error if the URL is disallowed; returns the normalized
 * URL object on success.
 *
 * Use this immediately before every `fetch()` call whose target is
 * derived (even indirectly) from caller/user input.
 */
export async function assertSafePublicUrl(input: string): Promise<URL> {
  if (!input || typeof input !== 'string') {
    throw new Error('URL is required');
  }

  // Only treat the input as a bare domain (no scheme) when it doesn't
  // already contain one — checking `startsWith('http')` alone is wrong for
  // an input like "file:///etc/passwd" or "javascript:alert(1)", which
  // would otherwise get "https://" prepended and be misparsed into a
  // syntactically different URL (e.g. "https://file:///etc/passwd", whose
  // hostname is "file") instead of being rejected for its actual scheme.
  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(input);
  const normalized = hasScheme ? input : `https://${input}`;
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    throw new Error(`Invalid URL: ${input}`);
  }

  if (!ALLOWED_PROTOCOLS.has(url.protocol)) {
    throw new Error(`Disallowed URL scheme: ${url.protocol}`);
  }

  // Strip a trailing dot / bracketed IPv6 host for the DNS lookup.
  const hostname = url.hostname.replace(/^\[|\]$/g, '');
  await assertHostnameResolvesToPublicAddress(hostname);

  return url;
}

const MAX_REDIRECTS = 5;

/**
 * Fetch a URL that has already passed `assertSafePublicUrl`, manually
 * following redirects (up to `MAX_REDIRECTS`) and re-validating each hop.
 *
 * Using `redirect: 'follow'` on a pre-validated URL is not sufficient: a
 * server can redirect a request that started at a legitimate public URL to
 * an internal address on a later hop, bypassing the initial check entirely.
 * This re-runs `assertSafePublicUrl` on every `Location` header before
 * following it.
 */
export async function safeFetchFollowingRedirects(
  initialUrl: URL,
  init: RequestInit = {}
): Promise<Response> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(currentUrl, { ...init, redirect: 'manual' });

    // Opaque redirect (type 'opaqueredirect') or a real 3xx with a
    // Location header - either way, resolve and re-validate before
    // following. `fetch` with redirect:'manual' returns status 0 for
    // same-origin opaque redirects in some environments; Node's undici
    // (used by Lambda's Node 20+ runtime) returns the real 3xx status with
    // a readable Location header, which is what we rely on here.
    const isRedirect = response.status >= 300 && response.status < 400;
    const location = response.headers.get('location');

    if (!isRedirect || !location) {
      return response;
    }

    if (hop === MAX_REDIRECTS) {
      throw new Error(`Too many redirects fetching ${initialUrl.toString()}`);
    }

    const nextUrl = new URL(location, currentUrl);
    currentUrl = await assertSafePublicUrl(nextUrl.toString());
  }

  throw new Error(`Too many redirects fetching ${initialUrl.toString()}`);
}
