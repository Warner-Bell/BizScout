/**
 * Public Patent Search Integration
 * Uses Google Patents' public search endpoint (patents.google.com/xhr/query)
 * to surface recent patent activity for a company as a free, keyless
 * innovation/IP signal.
 *
 * This is an unofficial, undocumented public endpoint rather than a formal
 * API with a stability guarantee (USPTO's own PatentsView API now requires
 * registration, which conflicts with the "no new API keys" requirement for
 * this project). If Google changes or blocks this endpoint, this connector
 * degrades gracefully to zero results, same as any other optional source.
 */

import type { CollectedDataSource } from './types';

interface GooglePatentResult {
  patent?: {
    title?: string;
    snippet?: string;
    priority_date?: string;
    filing_date?: string;
    grant_date?: string;
    publication_date?: string;
    inventor?: string;
    assignee?: string;
    publication_number?: string;
  };
}

interface GooglePatentsResponse {
  results?: {
    total_num_results?: number;
    cluster?: Array<{ result?: GooglePatentResult[] }>;
  };
}

/**
 * Search for patents assigned to (or mentioning) a company name.
 * Returns an empty array (not an error) for companies with no patent
 * activity - most service businesses and small companies won't have any.
 */
export async function searchCompanyPatents(
  companyName: string
): Promise<CollectedDataSource[]> {
  try {
    console.log(`Searching public patent records for: ${companyName}`);

    const query = `assignee=${encodeURIComponent(companyName)}`;
    const url = `https://patents.google.com/xhr/query?url=${encodeURIComponent(query)}&exp=`;

    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; BizScout/1.0; +https://github.com/Tech-Star1/BizScout)',
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!response.ok) {
      console.log(`Patent search returned ${response.status}`);
      return [];
    }

    const data: GooglePatentsResponse = await response.json();
    const clusters = data.results?.cluster || [];
    const allResults = clusters.flatMap((c) => c.result || []);

    if (allResults.length === 0) {
      console.log('Patent search: no results found');
      return [];
    }

    console.log(
      `✓ Patent search: ${data.results?.total_num_results || allResults.length} total matches, using top ${Math.min(allResults.length, 5)}`
    );

    // Only keep results where the assignee plausibly matches the company
    // name, to avoid pulling in unrelated patents that merely mention the
    // company in passing (e.g. as a competitor or prior-art reference).
    const normalizedCompanyName = companyName.toLowerCase();
    const relevantResults = allResults.filter((r) => {
      const assignee = (r.patent?.assignee || '')
        .replace(/<\/?b>/g, '')
        .toLowerCase();
      return assignee.includes(normalizedCompanyName.split(' ')[0]);
    });

    const sourceResults =
      relevantResults.length > 0 ? relevantResults : allResults;

    return sourceResults.slice(0, 5).map((r) => {
      const publicationNumber = r.patent?.publication_number || '';
      return {
        sourceType: 'PATENT' as const,
        content: {
          source: 'Public Patent Search',
          title: (r.patent?.title || '').replace(/<\/?b>/g, '').trim(),
          snippet: (r.patent?.snippet || '')
            .replace(/<\/?b>/g, '')
            .replace(/&hellip;/g, '...')
            .trim(),
          assignee: (r.patent?.assignee || '').replace(/<\/?b>/g, ''),
          inventor: r.patent?.inventor,
          filingDate: r.patent?.filing_date,
          grantDate: r.patent?.grant_date,
          publicationNumber,
          note: 'Public patent filing - indicates R&D/innovation activity, not necessarily current product features.',
        },
        reliability: 0.75,
        url: publicationNumber
          ? `https://patents.google.com/patent/${publicationNumber}`
          : 'https://patents.google.com/',
        timestamp: new Date().toISOString(),
      };
    });
  } catch (error) {
    console.error('Patent search error:', error);
    return [];
  }
}
