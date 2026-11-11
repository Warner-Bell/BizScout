/**
 * Helpers for safely interpolating untrusted, third-party-sourced content
 * (scraped web pages, search results, filings, user questions) into the
 * pseudo-XML-delimited prompts sent to Bedrock.
 *
 * This is defense-in-depth, not a hard security boundary - no amount of
 * escaping fully prevents a sufficiently motivated model from being swayed
 * by in-context text. What this DOES reliably prevent is the cheap,
 * mechanical attack of closing a `<source>`/`<question>` tag early with
 * literal `<` / `>` characters to inject sibling "instructions" that the
 * prompt template did not intend to place there.
 */

/** Default cap for a single interpolated field (keeps prompts bounded). */
const DEFAULT_MAX_LENGTH = 12000;

/**
 * Escape characters that could let untrusted text break out of a
 * pseudo-XML delimiter or HTML-like attribute inside a prompt, and cap the
 * length. Safe to call on already-escaped text (idempotent for the
 * characters it targets).
 */
export function sanitizeForPrompt(
  value: unknown,
  maxLength: number = DEFAULT_MAX_LENGTH
): string {
  if (value == null) return '';
  const text = typeof value === 'string' ? value : JSON.stringify(value);

  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return escaped.length > maxLength
    ? `${escaped.slice(0, maxLength)}\n[truncated - ${escaped.length - maxLength} additional characters omitted]`
    : escaped;
}

/**
 * Sanitize a value intended for use inside a double-quoted pseudo-XML
 * attribute (e.g. `url="..."`), additionally escaping quotes.
 */
export function sanitizeForPromptAttribute(
  value: unknown,
  maxLength: number = 2000
): string {
  return sanitizeForPrompt(value, maxLength).replace(/"/g, '&quot;');
}
