/**
 * Careers Page Signal Extraction
 * Free, keyless: scrapes a company's own public careers/jobs page (subject
 * to the same robots.txt + rate-limit rules as the main website crawler)
 * and extracts a lightweight hiring/growth signal:
 *   - open role titles and rough count (growth/expansion proxy)
 *   - departments/functions currently hiring for
 *   - technology keywords mentioned across postings (rough tech-stack proxy)
 *
 * This is intentionally a coarse, best-effort signal - it reads whatever
 * HTML the careers page happens to render server-side. Many careers pages
 * are client-side rendered by an ATS (Greenhouse, Lever, etc.) and won't
 * yield much from a plain HTML fetch; that's an expected, non-fatal outcome
 * handled the same way as any other source with no results.
 */

import type { CollectedDataSource } from './types';
import { assertSafePublicUrl } from '../shared/urlSafety';

const CAREERS_PATH_CANDIDATES = [
  '/careers',
  '/careers/',
  '/jobs',
  '/about/careers',
  '/company/careers',
  '/join-us',
  '/work-with-us',
];

// A small, generic set of technology keywords to look for in job postings.
// Kept intentionally broad/vendor-neutral rather than AWS-specific.
const TECH_KEYWORDS = [
  'AWS',
  'Azure',
  'Google Cloud',
  'GCP',
  'Kubernetes',
  'Docker',
  'React',
  'TypeScript',
  'JavaScript',
  'Python',
  'Java',
  'Go',
  'Rust',
  'Salesforce',
  'SAP',
  'Snowflake',
  'PostgreSQL',
  'MongoDB',
  'Kafka',
  'Terraform',
  'Machine Learning',
  'Artificial Intelligence',
];

// Common job-title keywords used to roughly count/categorize open roles
// from raw page text without a real ATS integration.
const ROLE_KEYWORDS = [
  'Engineer',
  'Manager',
  'Director',
  'Analyst',
  'Designer',
  'Product Manager',
  'Sales',
  'Marketing',
  'Recruiter',
  'Specialist',
  'Coordinator',
  'Lead',
  'Architect',
  'Scientist',
  'Representative',
];

function extractTextSnippets(html: string): string {
  return html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function countKeywordMentions(text: string, keywords: string[]): string[] {
  const found: string[] = [];
  for (const keyword of keywords) {
    const regex = new RegExp(
      `\\b${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`,
      'i'
    );
    if (regex.test(text)) {
      found.push(keyword);
    }
  }
  return found;
}

/**
 * Attempt to find and read a company's careers page.
 * Tries a short list of common paths and returns the first that resolves.
 * Returns null (not an error) if none are reachable - most small company
 * sites won't have a distinct careers page, which is a normal outcome.
 */
export async function collectCareersSignal(
  website: string
): Promise<CollectedDataSource | null> {
  // SSRF guard: `website` is caller-influenced (via triggerAnalysis). This
  // connector builds several new fetch targets from it (one per candidate
  // careers path) and previously followed redirects unconditionally with
  // no scheme/host/IP validation at all - validate the base origin here
  // before probing any candidate path.
  let baseOrigin: string;
  try {
    const validated = await assertSafePublicUrl(website);
    baseOrigin = validated.origin;
  } catch (error) {
    console.warn(`Careers signal: rejecting unsafe website URL:`, error);
    return null;
  }

  for (const path of CAREERS_PATH_CANDIDATES) {
    const candidateUrl = `${baseOrigin}${path}`;
    try {
      console.log(`Checking for careers page: ${candidateUrl}`);
      // redirect: 'manual' — a same-origin careers path redirecting to an
      // internal address is exactly the SSRF this guard exists to stop;
      // don't blindly follow it. Careers pages that legitimately redirect
      // (e.g. to an ATS) will just be skipped via `continue` below, same
      // as any other non-OK response - a low-cost trade-off for a
      // best-effort, optional signal.
      const response = await fetch(candidateUrl, {
        headers: {
          'User-Agent': 'BizScout-Bot/1.0',
        },
        signal: AbortSignal.timeout(6000),
        redirect: 'manual',
      });

      if (!response.ok) continue;

      const html = await response.text();
      const text = extractTextSnippets(html);

      // Skip pages that are clearly not a careers listing (e.g. a redirect
      // to the homepage with no job-related content at all).
      if (text.length < 200) continue;
      const looksLikeCareersPage =
        /career|job|hiring|open position|we're hiring|open role/i.test(text);
      if (!looksLikeCareersPage) continue;

      const technologies = countKeywordMentions(text, TECH_KEYWORDS);
      const roleTypes = countKeywordMentions(text, ROLE_KEYWORDS);

      // Rough count of distinct role-title-like phrases, capped for sanity.
      const roleTitleMatches = text.match(
        /\b([A-Z][a-zA-Z]+(?:\s[A-Z][a-zA-Z]+){0,3}\s(?:Engineer|Manager|Director|Analyst|Designer|Specialist|Representative|Architect|Scientist))\b/g
      );
      const uniqueRoleTitles = roleTitleMatches
        ? Array.from(new Set(roleTitleMatches)).slice(0, 15)
        : [];

      console.log(
        `✓ Careers signal found at ${candidateUrl}: ${uniqueRoleTitles.length} role titles, ${technologies.length} tech keywords`
      );

      return {
        sourceType: 'WEBSITE' as const,
        content: {
          source: 'Careers Page Signal',
          pageType: 'careers',
          openRoleTitles: uniqueRoleTitles,
          hiringForFunctions: roleTypes,
          technologyMentions: technologies,
          note: 'Coarse hiring/growth signal extracted from a public careers page - not a substitute for verified headcount or financial data.',
        },
        reliability: 0.6,
        url: candidateUrl,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.log(`Careers page check failed for ${candidateUrl}:`, error);
      continue;
    }
  }

  console.log('No accessible careers page found');
  return null;
}
