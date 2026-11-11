/**
 * SEC EDGAR Full-Text Search Integration
 * Free, public, keyless JSON API covering the full text of all EDGAR filings
 * submitted since 2001 (10-K, 10-Q, 8-K, press-release exhibits, etc.)
 *
 * Endpoint: https://efts.sec.gov/LATEST/search-index
 * Docs: https://www.sec.gov/edgar/search/efts-faq.html
 *
 * No API key required, but SEC asks for a descriptive User-Agent with
 * contact info as a fair-access courtesy (not an auth mechanism).
 *
 * Only useful for US-listed/SEC-reporting companies. For private or
 * non-US companies this will simply return zero results, which is
 * expected and handled gracefully by the caller.
 */

import type { CollectedDataSource } from './types';

interface EdgarHit {
  _id: string;
  _source: {
    display_names?: string[];
    ciks?: string[];
    form?: string;
    file_date?: string;
    file_description?: string;
    file_type?: string;
    adsh?: string; // accession number
  };
}

interface EdgarSearchResponse {
  hits?: {
    total?: { value: number };
    hits?: EdgarHit[];
  };
}

// SEC's fair-access policy asks for a plain "AppName contact@email" format.
// Including a URL (even a GitHub link) gets misclassified as an
// "undeclared automated tool" and blocked with a 403 - keep this simple
// and literal, matching SEC's own documented example format. Deployers
// should set SEC_EDGAR_CONTACT_EMAIL to a real address they control.
const EDGAR_CONTACT_EMAIL =
  process.env.SEC_EDGAR_CONTACT_EMAIL || 'devnull@example.com';
const EDGAR_USER_AGENT = `BizScout ${EDGAR_CONTACT_EMAIL}`;

/**
 * Search SEC EDGAR full-text index for filings mentioning the company name.
 * Returns an empty array (not an error) for companies with no SEC filing
 * history - most private/non-US companies will simply have no results.
 */
export async function searchSecEdgarFilings(
  companyName: string
): Promise<CollectedDataSource[]> {
  try {
    // Wrap in quotes for an exact phrase match; restrict to the most
    // informative form types to keep results relevant and small.
    const query = `"${companyName}"`;
    const url = new URL('https://efts.sec.gov/LATEST/search-index');
    url.searchParams.append('q', query);
    url.searchParams.append('forms', '10-K,10-Q,8-K,S-1,DEF 14A');

    console.log(`Searching SEC EDGAR for: ${companyName}`);

    const response = await fetch(url.toString(), {
      headers: {
        Accept: 'application/json',
        'User-Agent': EDGAR_USER_AGENT,
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.log(`SEC EDGAR API returned ${response.status}`);
      return [];
    }

    const data: EdgarSearchResponse = await response.json();
    const hits = data.hits?.hits || [];

    if (hits.length === 0) {
      console.log('SEC EDGAR: no filings found (likely a private company)');
      return [];
    }

    console.log(`✓ SEC EDGAR: ${hits.length} filing(s) found`);

    // Full-text search matches filings that *mention* the company name, not
    // only filings *filed by* it (e.g. an acquisition target's own 8-K will
    // mention the acquirer's name). Prefer hits whose registrant display
    // name actually contains the company name to reduce that noise; fall
    // back to the unfiltered set only if nothing matches closely.
    const normalizedCompanyName = companyName.toLowerCase();
    const closeMatches = hits.filter((hit) =>
      hit._source.display_names?.some((name) =>
        name.toLowerCase().includes(normalizedCompanyName)
      )
    );
    const candidateHits = closeMatches.length > 0 ? closeMatches : hits;

    // De-duplicate by accession number (a single filing can have multiple
    // exhibit-level hits) and cap to the most recent, most relevant results.
    const seenAccessions = new Set<string>();
    const results: CollectedDataSource[] = [];

    for (const hit of candidateHits) {
      const accession = hit._source.adsh;
      if (!accession || seenAccessions.has(accession)) continue;
      seenAccessions.add(accession);

      const cik = hit._source.ciks?.[0];
      const filingUrl = cik
        ? `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}&type=${encodeURIComponent(hit._source.form || '')}`
        : 'https://www.sec.gov/edgar/search/';

      results.push({
        sourceType: 'REGULATORY_FILING' as const,
        content: {
          source: 'SEC EDGAR Full-Text Search',
          displayName: hit._source.display_names?.[0] || companyName,
          formType: hit._source.form,
          fileDate: hit._source.file_date,
          accessionNumber: accession,
          fileDescription: hit._source.file_description,
          cik,
          note: 'Indicates the company files with the SEC (US public company or debt issuer). Absence of results does not imply anything about a private company.',
        },
        // SEC filings are primary-source, authoritative documents.
        reliability: 0.95,
        url: filingUrl,
        timestamp: new Date().toISOString(),
      });

      if (results.length >= 8) break; // keep the payload small/relevant
    }

    return results;
  } catch (error) {
    console.error('SEC EDGAR search error:', error);
    return [];
  }
}
