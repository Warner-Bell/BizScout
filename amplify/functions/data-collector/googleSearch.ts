/**
 * Google Custom Search API Integration
 * Provides news, press releases, and recent company content
 * Free tier: 100 queries/day, 3,000/month
 *
 * Two search types:
 * 1. googleCustomSearch - News and press about the company
 * 2. googleSiteSearch - Company's own pages (about, products, team, etc.)
 */

import type { CollectedDataSource } from './types';

interface GoogleSearchResult {
  title: string;
  link: string;
  snippet: string;
  displayLink: string;
  formattedUrl: string;
  htmlSnippet?: string;
  pagemap?: {
    metatags?: Array<{
      'og:title'?: string;
      'og:description'?: string;
      'article:published_time'?: string;
    }>;
  };
}

interface GoogleSearchResponse {
  items?: GoogleSearchResult[];
  searchInformation?: {
    totalResults: string;
    searchTime: number;
  };
}

/**
 * Search for company information using Google Custom Search API
 * Returns news, press releases, and recent company content
 * Also performs site-specific search to get company's own pages
 */
export async function googleCustomSearch(
  companyName: string,
  website: string
): Promise<CollectedDataSource[]> {
  const apiKey = process.env.GOOGLE_SEARCH_API_KEY;
  const searchEngineId = process.env.GOOGLE_SEARCH_ENGINE_ID;

  // Check if API credentials are configured
  if (!apiKey || !searchEngineId) {
    console.log(
      'Google Custom Search API not configured (missing API key or Search Engine ID)'
    );
    return [];
  }

  try {
    console.log(`Searching Google for: ${companyName}`);

    // Normalize website for site search
    const siteDomain = website
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];

    // Run two searches in parallel:
    // 1. General news/press search
    // 2. Site-specific search for company pages
    const [newsResults, siteResults] = await Promise.allSettled([
      performGoogleSearch(
        apiKey,
        searchEngineId,
        `${companyName} (news OR press OR announcement OR product OR leadership)`,
        'y1' // Last year
      ),
      performGoogleSearch(
        apiKey,
        searchEngineId,
        `site:${siteDomain} (about OR products OR team OR press OR contact OR leadership)`,
        null // No date restriction for company pages
      ),
    ]);

    const allDataSources: CollectedDataSource[] = [];

    // Process news search results
    if (newsResults.status === 'fulfilled' && newsResults.value.length > 0) {
      console.log(`✓ Google News Search: ${newsResults.value.length} results`);
      allDataSources.push(...newsResults.value);
    } else {
      console.log('✗ Google News Search: no results');
    }

    // Process site-specific search results
    if (siteResults.status === 'fulfilled' && siteResults.value.length > 0) {
      console.log(
        `✓ Google Site Search: ${siteResults.value.length} company pages`
      );
      allDataSources.push(...siteResults.value);
    } else {
      console.log('✗ Google Site Search: no results');
    }

    console.log(
      `Total Google results: ${allDataSources.length} (news + site pages)`
    );
    return allDataSources;
  } catch (error) {
    console.error('Google Custom Search error:', error);
    return [];
  }
}

/**
 * Perform a Google Custom Search API query
 */
async function performGoogleSearch(
  apiKey: string,
  searchEngineId: string,
  query: string,
  dateRestrict: string | null
): Promise<CollectedDataSource[]> {
  const url = new URL('https://www.googleapis.com/customsearch/v1');
  url.searchParams.append('key', apiKey);
  url.searchParams.append('cx', searchEngineId);
  url.searchParams.append('q', query);
  url.searchParams.append('num', '10'); // Maximum results per query
  if (dateRestrict) {
    url.searchParams.append('dateRestrict', dateRestrict);
  }

  const response = await fetch(url.toString(), {
    signal: AbortSignal.timeout(10000), // 10 second timeout
  });

  if (!response.ok) {
    if (response.status === 429) {
      console.log('Google API rate limit reached');
    } else if (response.status === 403) {
      console.log('Google API authentication failed - check API key');
    } else {
      console.log(`Google API error: ${response.status}`);
    }
    return [];
  }

  const data: GoogleSearchResponse = await response.json();

  if (!data.items || data.items.length === 0) {
    return [];
  }

  // Determine if this is a site search based on query
  const isSiteSearch = query.startsWith('site:');

  // Transform Google results into data sources
  return data.items.map((item, index) => {
    const category = categorizeSearchResult(item);

    return {
      sourceType: isSiteSearch ? ('WEBSITE' as const) : ('NEWS' as const),
      content: {
        source: isSiteSearch ? 'Google Site Search' : 'Google Search',
        category,
        title: item.title,
        snippet: item.snippet,
        url: item.link,
        displayLink: item.displayLink,
        htmlSnippet: item.htmlSnippet,
        publishedDate: item.pagemap?.metatags?.[0]?.['article:published_time'],
        ogTitle: item.pagemap?.metatags?.[0]?.['og:title'],
        ogDescription: item.pagemap?.metatags?.[0]?.['og:description'],
        searchRank: index + 1,
        dataSource: isSiteSearch
          ? 'Google Site Search (Company Pages)'
          : 'Google Custom Search API',
        searchType: isSiteSearch ? 'site_specific' : 'general_news',
      },
      reliability: calculateReliability(item, category, isSiteSearch),
      url: item.link,
      timestamp: new Date().toISOString(),
    };
  });
}

/**
 * Categorize search result based on content
 */
function categorizeSearchResult(item: GoogleSearchResult): string {
  const text = `${item.title} ${item.snippet}`.toLowerCase();

  if (
    text.includes('press release') ||
    text.includes('announces') ||
    text.includes('announcement')
  ) {
    return 'press_release';
  }

  if (
    text.includes('news') ||
    text.includes('article') ||
    text.includes('report')
  ) {
    return 'news';
  }

  if (
    text.includes('product') ||
    text.includes('launch') ||
    text.includes('feature')
  ) {
    return 'product_announcement';
  }

  if (
    text.includes('leadership') ||
    text.includes('executive') ||
    text.includes('ceo') ||
    text.includes('cto')
  ) {
    return 'leadership';
  }

  if (
    text.includes('customer') ||
    text.includes('case study') ||
    text.includes('success story')
  ) {
    return 'customer_story';
  }

  if (text.includes('partner') || text.includes('partnership')) {
    return 'partnership';
  }

  if (text.includes('award') || text.includes('recognition')) {
    return 'award';
  }

  return 'general';
}

/**
 * Site-specific Google Search for company's own pages
 * Searches for about, products, team, press, contact pages
 */
export async function googleSiteSearch(
  website: string
): Promise<CollectedDataSource[]> {
  const apiKey = process.env.GOOGLE_SEARCH_API_KEY;
  const searchEngineId = process.env.GOOGLE_SEARCH_ENGINE_ID;

  // Check if API credentials are configured
  if (!apiKey || !searchEngineId) {
    console.log(
      'Google Custom Search API not configured (missing API key or Search Engine ID)'
    );
    return [];
  }

  try {
    // Normalize website for site search
    const siteDomain = website
      .replace(/^https?:\/\//, '')
      .replace(/^www\./, '')
      .split('/')[0];

    console.log(`Google Site Search for: ${siteDomain}`);

    const results = await performGoogleSearch(
      apiKey,
      searchEngineId,
      `site:${siteDomain} (about OR products OR team OR press OR contact OR leadership)`,
      null // No date restriction for company pages
    );

    console.log(`✓ Google Site Search: ${results.length} company pages found`);
    return results;
  } catch (error) {
    console.error('Google Site Search error:', error);
    return [];
  }
}

/**
 * Calculate reliability score based on source and category
 */
function calculateReliability(
  item: GoogleSearchResult,
  category: string,
  isSiteSearch: boolean = false
): number {
  let reliability = 0.75; // Base reliability for Google results

  // Boost for site-specific search (official company content)
  if (isSiteSearch) {
    reliability += 0.15; // Higher reliability for company's own pages
  }

  // Boost for official company domain
  const domain = new URL(item.link).hostname;
  if (item.displayLink && domain.includes(item.displayLink)) {
    reliability += 0.1; // Official company content
  }

  // Boost for high-value categories
  if (
    category === 'press_release' ||
    category === 'product_announcement' ||
    category === 'leadership'
  ) {
    reliability += 0.05;
  }

  // Boost for recent content (has published date)
  if (item.pagemap?.metatags?.[0]?.['article:published_time']) {
    reliability += 0.05;
  }

  return Math.min(reliability, 0.95); // Cap at 0.95
}
