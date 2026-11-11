/**
 * Frontend guard against rendering a `javascript:`/`data:` URL into an
 * anchor `href`. Source/citation URLs displayed by this app originate from
 * scraped third-party content or from JSON emitted by an LLM over that
 * content — neither is sanitized before being persisted, so a poisoned
 * page or an injected model response could otherwise smuggle a
 * script-executing href that runs when a user clicks it.
 */

const SAFE_PROTOCOLS = new Set(['http:', 'https:']);

/** Returns true if `value` is a syntactically valid, http(s) URL. */
export function isSafeExternalUrl(value: unknown): value is string {
  if (typeof value !== 'string' || !value) return false;
  try {
    return SAFE_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

/** Returns `value` if it's a safe http(s) URL, otherwise undefined. */
export function safeExternalUrlOrUndefined(value: unknown): string | undefined {
  return isSafeExternalUrl(value) ? value : undefined;
}
