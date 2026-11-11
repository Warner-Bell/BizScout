import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { LambdaClient, InvokeCommand } from '@aws-sdk/client-lambda';
import { discoverKeyPages } from './navigation-discovery';
import { googleCustomSearch, googleSiteSearch } from './googleSearch';
import { searchSecEdgarFilings } from './secEdgar';
import { lookupDomainRecord } from './domainRecord';
import { searchCompanyPatents } from './patentSearch';
import { collectCareersSignal } from './careersSignal';
import type { CollectedDataSource } from './types';
import {
  assertSafePublicUrl,
  safeFetchFollowingRedirects,
} from '../shared/urlSafety';

/**
 * Ethical Data Collection Service
 * Phase 1.3: Basic Multi-Page Scraping (3-5 critical pages)
 * Implements AWS best practices for web crawling and data gathering
 *
 * References:
 * - AWS Web Crawling Best Practices: https://docs.aws.amazon.com/prescriptive-guidance/latest/web-crawling-system-esg-data/best-practices.html
 * - Lambda Best Practices: https://docs.aws.amazon.com/lambda/latest/dg/best-practices.html
 * - DynamoDB Best Practices: https://docs.aws.amazon.com/prescriptive-guidance/latest/dynamodb-data-modeling/best-practices.html
 */

// Initialize clients outside handler for connection reuse (Lambda best practice)
const dynamoClient = new DynamoDBClient({
  region: process.env.AWS_REGION || 'us-east-1',
  // Keep-alive for persistent connections (Lambda best practice)
  requestHandler: {
    connectionTimeout: 3000,
    socketTimeout: 3000,
  },
});
const docClient = DynamoDBDocumentClient.from(dynamoClient, {
  marshallOptions: {
    removeUndefinedValues: true, // Remove undefined values from objects
    convertEmptyValues: false,
    convertClassInstanceToMap: false,
  },
});

interface DataCollectionEvent {
  companyName: string;
  website: string;
  analysisId: string;
  companyId: string;
  // Identity of the user who triggered the analysis, threaded through from
  // the analysis Lambda so every DataSource row this collector writes can
  // be stamped with a real owner (required by the DataSource model's
  // ownerId field / allow.ownerDefinedIn auth rule).
  ownerId: string;
}

// Local alias for the shared connector data-source shape.
type DataSource = CollectedDataSource;

/**
 * Result of an ethical single-page scrape. `reliability` is always present
 * (0.0 on any failure/block); the content fields are populated only on a
 * successful fetch.
 */
interface WebsiteScrapeResult {
  reliability: number;
  error?: string;
  statusCode?: number;
  compliance?: unknown;
  title?: string;
  description?: string;
  keywords?: string[];
  mainContent?: string;
  contactInfo?: { emails: string[]; phones: string[] };
  socialMedia?: Record<string, string>;
  rawHtml?: string;
  metaData?: Record<string, unknown>;
  [key: string]: unknown;
}

interface CollectionStatus {
  crawlingBlocked: boolean;
  crawlingBlockedReason: string;
  websitePages: number;
  googleResults: number;
  wikipediaData: boolean;
  secEdgarFilings: number;
  domainRecordFound: boolean;
  patentsFound: number;
  careersSignalFound: boolean;
}

export const handler = async (event: DataCollectionEvent) => {
  console.log('=== ETHICAL DATA COLLECTOR START ===');
  console.log('Request:', JSON.stringify(event, null, 2));

  // Validate required environment variables (Lambda best practice)
  const requiredEnvVars = ['DATASOURCE_TABLE_NAME', 'COMPANY_TABLE_NAME'];
  for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
      throw new Error(`Missing required environment variable: ${envVar}`);
    }
  }

  const { companyName, website, analysisId, companyId, ownerId } = event;

  if (!companyName || !website || !analysisId) {
    throw new Error(
      'Missing required parameters: companyName, website, analysisId'
    );
  }

  // SSRF guard: `website` originates from the triggerAnalysis mutation
  // argument, supplied by any authenticated caller. Validate it up front
  // (scheme + resolves to a public, non-reserved address) before any of
  // the collectors below fetch it — without this, a caller could point
  // the whole collection pipeline at an internal/link-local/cloud-metadata
  // address (e.g. 169.254.169.254) and read the response back via the
  // DataSource rows this Lambda stores.
  try {
    await assertSafePublicUrl(website);
  } catch (error) {
    console.error('Rejected unsafe website URL:', website, error);
    return {
      statusCode: 400,
      body: {
        success: false,
        error: 'Invalid or disallowed website URL',
        sourcesCollected: 0,
      },
    };
  }

  try {
    const dataSources: DataSource[] = [];

    // Enhanced parallel data collection: Website + Google + Wikipedia
    console.log('Starting parallel multi-source data collection...');

    // Track collection status for detailed reporting
    const collectionStatus: CollectionStatus = {
      crawlingBlocked: false,
      crawlingBlockedReason: '',
      websitePages: 0,
      googleResults: 0,
      wikipediaData: false,
      secEdgarFilings: 0,
      domainRecordFound: false,
      patentsFound: 0,
      careersSignalFound: false,
    };

    // Run all primary sources in parallel for speed.
    // Phase 2 additions (secEdgar, domainRecord, patents, careers) are all
    // free/keyless public sources that degrade gracefully to zero results
    // for companies where they don't apply (e.g. private companies have no
    // SEC filings; small companies often have no distinct careers page).
    const [
      websiteResult,
      googleNewsResult,
      googleSiteResult,
      wikipediaResult,
      secEdgarResult,
      domainRecordResult,
      patentResult,
      careersResult,
    ] = await Promise.allSettled([
      collectWebsiteData(website), // HTTP crawler (10-15 pages)
      googleCustomSearch(companyName, website), // Google Search (news, press)
      googleSiteSearch(website), // Google site-specific search (company pages)
      collectWikipediaData(companyName), // Wikipedia (background)
      searchSecEdgarFilings(companyName), // SEC EDGAR full-text search (Phase 2)
      lookupDomainRecord(website), // RDAP domain record (Phase 2)
      searchCompanyPatents(companyName), // Public patent search (Phase 2)
      collectCareersSignal(website), // Careers page hiring/tech signal (Phase 2)
    ]);

    // Process website crawler results
    if (
      websiteResult.status === 'fulfilled' &&
      websiteResult.value.length > 0
    ) {
      console.log(
        `✓ Website crawler: ${websiteResult.value.length} pages collected`
      );
      dataSources.push(...websiteResult.value);
      collectionStatus.websitePages = websiteResult.value.length;
    } else {
      console.log('✗ Website crawler failed or blocked by robots.txt');
      collectionStatus.crawlingBlocked = true;
      collectionStatus.crawlingBlockedReason =
        websiteResult.status === 'fulfilled'
          ? 'No pages collected'
          : 'Crawler error or robots.txt blocked';
    }

    // Process Google News Search results
    if (
      googleNewsResult.status === 'fulfilled' &&
      googleNewsResult.value.length > 0
    ) {
      console.log(
        `✓ Google News Search: ${googleNewsResult.value.length} results collected`
      );
      dataSources.push(...googleNewsResult.value);
      collectionStatus.googleResults += googleNewsResult.value.length;
    } else {
      console.log('✗ Google News Search failed or no results');
    }

    // Process Google Site Search results (company pages via Google's index)
    if (
      googleSiteResult.status === 'fulfilled' &&
      googleSiteResult.value.length > 0
    ) {
      console.log(
        `✓ Google Site Search: ${googleSiteResult.value.length} company pages found`
      );
      dataSources.push(...googleSiteResult.value);
      collectionStatus.googleResults += googleSiteResult.value.length;
    } else {
      console.log('✗ Google Site Search failed or no results');
    }

    // Process Wikipedia results
    if (wikipediaResult.status === 'fulfilled' && wikipediaResult.value) {
      console.log('✓ Wikipedia data collected');
      dataSources.push(wikipediaResult.value);
      collectionStatus.wikipediaData = true;
    } else {
      console.log('✗ Wikipedia data not available');
    }

    // Process SEC EDGAR results (Phase 2)
    // Expected to be empty for private/non-US companies - not a failure.
    if (
      secEdgarResult.status === 'fulfilled' &&
      secEdgarResult.value.length > 0
    ) {
      console.log(
        `✓ SEC EDGAR: ${secEdgarResult.value.length} filing(s) collected`
      );
      dataSources.push(...secEdgarResult.value);
      collectionStatus.secEdgarFilings = secEdgarResult.value.length;
    } else {
      console.log('✗ SEC EDGAR: no filings found (private or non-US company)');
    }

    // Process RDAP domain record (Phase 2)
    if (domainRecordResult.status === 'fulfilled' && domainRecordResult.value) {
      console.log('✓ Domain record (RDAP) collected');
      dataSources.push(domainRecordResult.value);
      collectionStatus.domainRecordFound = true;
    } else {
      console.log('✗ Domain record not available');
    }

    // Process public patent search results (Phase 2)
    if (patentResult.status === 'fulfilled' && patentResult.value.length > 0) {
      console.log(`✓ Patent search: ${patentResult.value.length} result(s)`);
      dataSources.push(...patentResult.value);
      collectionStatus.patentsFound = patentResult.value.length;
    } else {
      console.log('✗ Patent search: no results found');
    }

    // Process careers page signal (Phase 2)
    if (careersResult.status === 'fulfilled' && careersResult.value) {
      console.log('✓ Careers page signal collected');
      dataSources.push(careersResult.value);
      collectionStatus.careersSignalFound = true;
    } else {
      console.log('✗ No accessible careers page signal found');
    }

    // Fallback if website crawling was blocked: Use HTML scrape + Google Search
    if (collectionStatus.crawlingBlocked) {
      console.log(
        '⚠ Website crawling blocked - activating fallback: HTML scrape + Google Search'
      );

      // Try direct HTML scrape as fallback
      const fallbackData = await collectWebsiteDataEthically(website);
      if (fallbackData && fallbackData.reliability > 0) {
        dataSources.push({
          sourceType: 'WEBSITE',
          content: {
            ...fallbackData,
            note: 'Fallback HTML scrape - crawling was blocked',
            crawlingStatus: 'blocked',
            blockReason: collectionStatus.crawlingBlockedReason,
          },
          reliability: fallbackData.reliability || 0.6,
          url: website,
          timestamp: new Date().toISOString(),
        });
        collectionStatus.websitePages = 1; // Count fallback as 1 page
        console.log('✓ Fallback HTML scrape successful');
      } else {
        console.log('✗ Fallback HTML scrape also failed');
      }

      // Only retry Google Search if it failed during parallel collection
      if (collectionStatus.googleResults === 0) {
        console.log('Google Search failed earlier, retrying as fallback...');
        const retryGoogleResults = await googleCustomSearch(
          companyName,
          website
        );
        if (retryGoogleResults.length > 0) {
          console.log(
            `✓ Google Search fallback: ${retryGoogleResults.length} results`
          );
          dataSources.push(...retryGoogleResults);
          collectionStatus.googleResults = retryGoogleResults.length;
        } else {
          console.log('✗ Google Search retry also failed');
        }
      } else {
        console.log(
          `Google Search already successful (${collectionStatus.googleResults} results), skipping retry`
        );
      }
    }

    // Final fallback if all methods failed
    if (dataSources.length === 0) {
      console.log('⚠ All data collection methods failed - no data available');
    }

    // Store collected data using DynamoDB best practices
    await storeDataSourcesOptimally(
      analysisId,
      companyId,
      ownerId,
      dataSources
    );

    // Invoke scraper Lambda asynchronously to fetch full page content
    await invokeScraperForSources(dataSources, analysisId);

    // Log detailed collection summary
    console.log('=== DATA COLLECTION SUMMARY ===');
    console.log(`Total sources collected: ${dataSources.length}`);
    console.log(`Website pages: ${collectionStatus.websitePages}`);
    console.log(`Google results: ${collectionStatus.googleResults}`);
    console.log(`Wikipedia data: ${collectionStatus.wikipediaData}`);
    console.log(`SEC EDGAR filings: ${collectionStatus.secEdgarFilings}`);
    console.log(`Domain record found: ${collectionStatus.domainRecordFound}`);
    console.log(`Patents found: ${collectionStatus.patentsFound}`);
    console.log(`Careers signal found: ${collectionStatus.careersSignalFound}`);
    console.log(
      `Crawling blocked: ${collectionStatus.crawlingBlocked ? 'YES' : 'NO'}`
    );
    if (collectionStatus.crawlingBlocked) {
      console.log(`Block reason: ${collectionStatus.crawlingBlockedReason}`);
    }
    console.log('================================');

    return {
      statusCode: 200,
      body: {
        success: true,
        sourcesCollected: dataSources.length,
        collectionStatus: {
          crawlingBlocked: collectionStatus.crawlingBlocked,
          crawlingBlockedReason: collectionStatus.crawlingBlocked
            ? collectionStatus.crawlingBlockedReason
            : null,
          websitePages: collectionStatus.websitePages,
          googleResults: collectionStatus.googleResults,
          wikipediaData: collectionStatus.wikipediaData,
          secEdgarFilings: collectionStatus.secEdgarFilings,
          domainRecordFound: collectionStatus.domainRecordFound,
          patentsFound: collectionStatus.patentsFound,
          careersSignalFound: collectionStatus.careersSignalFound,
        },
        sources: dataSources.map((ds) => ({
          type: ds.sourceType,
          reliability: ds.reliability,
          timestamp: ds.timestamp,
          hasContent: !!ds.content,
        })),
      },
    };
  } catch (error) {
    console.error('Data collection failed:', error);
    return {
      statusCode: 500,
      body: {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        sourcesCollected: 0,
      },
    };
  }
};

/**
 * Collect website data with multi-page scraping
 */
async function collectWebsiteData(website: string): Promise<DataSource[]> {
  const dataSources: DataSource[] = [];

  try {
    // 1. Phase 1.3: Multi-Page Website Data Collection (10-15 pages)
    console.log('Starting multi-page website data collection...');

    // Step 1: Scrape homepage first
    console.log(`Scraping homepage: ${website}`);
    const homepageData = await collectWebsiteDataEthically(website);
    if (homepageData && homepageData.reliability > 0) {
      dataSources.push({
        sourceType: 'WEBSITE',
        content: {
          ...homepageData,
          pageType: 'homepage',
          priority: 'critical',
        },
        reliability: homepageData.reliability || 0.8,
        url: website,
        timestamp: new Date().toISOString(),
      });

      // Step 2: Discover navigation links from homepage
      console.log('Discovering key pages from navigation...');
      const keyPages = await discoverKeyPages(
        website,
        homepageData.rawHtml || ''
      );
      console.log(`Found ${keyPages.length} critical pages to scrape`);

      // Step 3: Scrape discovered pages with rate limiting (Phase 1: 3-5 pages total)
      for (const page of keyPages) {
        try {
          // Rate limiting: 10-15 seconds between requests (AWS best practice)
          const delay = 10000 + Math.random() * 5000; // 10-15 seconds
          console.log(
            `Waiting ${Math.round(delay / 1000)}s before next request...`
          );
          await new Promise((resolve) => setTimeout(resolve, delay));

          console.log(`Scraping ${page.category} page: ${page.url}`);
          const pageData = await collectWebsiteDataEthically(page.url);

          if (pageData && pageData.reliability > 0) {
            dataSources.push({
              sourceType: 'WEBSITE',
              content: {
                ...pageData,
                pageType: page.category,
                priority: page.priority,
                linkText: page.text,
              },
              reliability: pageData.reliability || 0.8,
              url: page.url,
              timestamp: new Date().toISOString(),
            });
            console.log(`Successfully scraped ${page.category} page`);
          } else {
            console.log(
              `Failed to scrape ${page.category} page, continuing...`
            );
          }
        } catch (error) {
          console.error(`Error scraping ${page.url}:`, error);
          // Continue with other pages even if one fails
        }
      }

      console.log(
        `Multi-page scraping complete: ${dataSources.length} pages collected`
      );
    } else {
      console.log('Homepage scraping failed, skipping additional pages');
    }

    return dataSources;
  } catch (error) {
    console.error('Website data collection error:', error);
    return [];
  }
}

/**
 * Ethical website data collection following AWS best practices
 * Implements robots.txt compliance, rate limiting, and user-agent transparency
 */
async function collectWebsiteDataEthically(
  website: string
): Promise<WebsiteScrapeResult | null> {
  try {
    // SSRF guard: this is the actual fetch chokepoint for both the
    // top-level `website` argument and every same-origin page discovered
    // by navigation-discovery.ts, so validate here even though the
    // top-level website is already checked once at handler entry —
    // discovered pages/redirects haven't been checked yet.
    let urlObj: URL;
    try {
      urlObj = await assertSafePublicUrl(website);
    } catch (error) {
      console.warn(`Refusing to fetch unsafe URL ${website}:`, error);
      return {
        error: 'URL failed safety validation',
        reliability: 0.0,
      };
    }

    console.log(`Checking robots.txt for: ${urlObj.origin}`);

    // Step 1: Check robots.txt compliance (AWS best practice)
    const robotsAllowed = await checkRobotsCompliance(urlObj);
    if (!robotsAllowed) {
      console.log(
        'Robots.txt disallows crawling, respecting website owner wishes'
      );
      return {
        error: 'Robots.txt disallows crawling',
        compliance: 'Respected robots.txt directive',
        reliability: 0.0,
      };
    }

    // Step 2: Implement crawl-rate limiting (AWS best practice: 1 request every 10-15 seconds for small sites)
    console.log('Implementing ethical rate limiting...');
    await new Promise((resolve) => setTimeout(resolve, 2000)); // 2 second delay for demo

    // Step 3: Fetch with transparent user-agent (AWS best practice)
    console.log(`Ethically fetching website: ${urlObj.toString()}`);
    // redirect: 'manual' + safeFetchFollowingRedirects re-validates every
    // hop against the SSRF guard, so a redirect chain can't be used to
    // reach a private/internal address that the initial URL check passed.
    const response = await safeFetchFollowingRedirects(urlObj, {
      headers: {
        // User-agent transparency (best practice for ethical scraping)
        'User-Agent':
          'BizScout-Bot/1.0 (+https://github.com/Tech-Star1/BizScout)',
        Accept:
          'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        Connection: 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
      },
      // Timeout to avoid hanging requests
      signal: AbortSignal.timeout(10000),
    });

    // Step 4: Handle HTTP status codes appropriately (AWS best practice)
    if (response.status === 429) {
      console.log('Rate limited (429), respecting server limits');
      return {
        error: 'Rate limited by server',
        statusCode: 429,
        reliability: 0.0,
      };
    }

    if (response.status === 403) {
      console.log('Forbidden (403), respecting access restrictions');
      return {
        error: 'Access forbidden by server',
        statusCode: 403,
        reliability: 0.0,
      };
    }

    if (!response.ok) {
      console.log(`HTTP error: ${response.status}`);
      return {
        error: `HTTP ${response.status}`,
        statusCode: response.status,
        reliability: 0.0,
      };
    }

    const html = await response.text();

    // Step 5: Extract data efficiently (AWS best practice)
    const extractedData = {
      title: extractTitle(html),
      description: extractDescription(html),
      keywords: extractKeywords(html),
      mainContent: extractMainContent(html),
      // technologies: detectTechnologies(html), // Removed - naive HTML-pattern detection was unreliable
      contactInfo: extractContactInfo(html),
      socialMedia: extractSocialMedia(html),
      rawHtml: html, // Phase 1.3: Keep raw HTML for navigation discovery
      metaData: {
        contentLength: html.length,
        extractedAt: new Date().toISOString(),
        httpStatus: response.status,
        contentType: response.headers.get('content-type') || 'unknown',
      },
      compliance: {
        robotsChecked: true,
        rateLimited: true,
        userAgentTransparent: true,
        ethicalCrawling: true,
      },
      reliability: 0.85, // High reliability for direct website data
    };

    console.log('Website data extracted successfully with ethical compliance');
    return extractedData;
  } catch (error) {
    console.error('Ethical website collection error:', error);
    return {
      error: error instanceof Error ? error.message : 'Unknown error',
      reliability: 0.0,
    };
  }
}

/**
 * Check robots.txt compliance (AWS best practice)
 */
async function checkRobotsCompliance(urlObj: URL): Promise<boolean> {
  try {
    const robotsUrl = `${urlObj.origin}/robots.txt`;
    // Even though urlObj itself was already validated by the caller, this
    // fetch's response can still 302 to an internal address - the initial
    // check only covers the URL we're about to request, not any redirect
    // target it might return. safeFetchFollowingRedirects re-validates
    // every hop instead of trusting the default redirect:'follow'.
    const response = await safeFetchFollowingRedirects(new URL(robotsUrl), {
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      // No robots.txt found - assume crawling allowed but proceed with caution (AWS best practice)
      console.log('No robots.txt found, proceeding with caution');
      return true;
    }

    const robotsText = await response.text();

    // Simple robots.txt parsing (production would use a proper parser)
    const lines = robotsText.split('\n');
    let userAgentMatch = false;
    let disallowed = false;

    for (const line of lines) {
      const trimmed = line.trim().toLowerCase();

      if (trimmed.startsWith('user-agent:')) {
        const agent = trimmed.split(':')[1].trim();
        userAgentMatch = agent === '*' || agent.includes('bot');
      }

      if (userAgentMatch && trimmed.startsWith('disallow:')) {
        const path = trimmed.split(':')[1].trim();
        if (path === '/' || path === '') {
          disallowed = true;
          break;
        }
      }
    }

    return !disallowed;
  } catch (error) {
    console.log('Error checking robots.txt, assuming allowed:', error);
    return true; // Assume allowed if can't check
  }
}

// GitHub API removed - not broadly relevant across company types; may revisit for tech-sector-specific recon

/**
 * Collect Wikipedia data (free public API, no key required)
 */
async function collectWikipediaData(
  companyName: string
): Promise<CollectedDataSource | null> {
  try {
    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(companyName)}`;

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'BizScout-Bot/1.0',
      },
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      console.log(`Wikipedia API returned ${response.status}`);
      return null;
    }

    const data = await response.json();

    if (data.type === 'disambiguation' || !data.extract) {
      console.log('Wikipedia disambiguation or no extract');
      return null;
    }

    return {
      sourceType: 'MARKET_RESEARCH', // Wikipedia provides company background and industry context
      content: {
        source: 'Wikipedia',
        title: data.title,
        description: data.extract,
        summary: data.extract_html,
        thumbnail: data.thumbnail?.source,
        pageUrl: data.content_urls?.desktop?.page,
        type: data.type,
        coordinates: data.coordinates,
      },
      reliability: 0.85,
      url: data.content_urls?.desktop?.page || url,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Wikipedia data collection error:', error);
    return null;
  }
}

// DNS/SSL data removed here previously; a proper WHOIS/DNS connector is planned for Phase 2 (see PRD)

// HackerNews API removed - too niche a signal for general-purpose company recon

/**
 * Store data sources using DynamoDB best practices
 * Implements high-cardinality partition key and efficient batch operations
 */
async function storeDataSourcesOptimally(
  analysisId: string,
  companyId: string,
  ownerId: string,
  dataSources: DataSource[]
): Promise<void> {
  const tableName = process.env.DATASOURCE_TABLE_NAME!;

  console.log(
    `[storeDataSourcesOptimally] Storing ${dataSources.length} sources for analysisId: ${analysisId}`
  );

  // Use batch operations for efficiency (DynamoDB best practice)
  const putPromises = dataSources.map(async (source, index) => {
    // High-cardinality partition key (DynamoDB best practice)
    const id = `${analysisId}-${source.sourceType.toLowerCase()}-${Date.now()}-${index}`;

    const item = {
      id,
      companyId,
      analysisId, // For querying by analysis
      // Stamped from the triggering user's verified identity (threaded
      // through from the analysis Lambda's event.identity), never from
      // client input — this is what the DataSource model's
      // allow.ownerDefinedIn('ownerId') auth rule scopes reads against.
      ownerId,
      sourceType: source.sourceType,
      url: source.url,
      reliability: source.reliability,
      content: JSON.stringify(source.content), // Store as JSON string for DynamoDB
      lastScraped: source.timestamp,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      // Add GSI attributes for efficient querying
      gsi1pk: `COMPANY#${companyId}`,
      gsi1sk: `SOURCE#${source.sourceType}#${source.timestamp}`,
    };

    console.log(`[storeDataSourcesOptimally] Storing source ${index + 1}:`, {
      id: item.id,
      analysisId: item.analysisId,
      sourceType: item.sourceType,
      url: item.url,
      reliability: item.reliability,
    });

    return docClient.send(
      new PutCommand({
        TableName: tableName,
        Item: item,
      })
    );
  });

  await Promise.all(putPromises);
  console.log(
    `[storeDataSourcesOptimally] Successfully stored ${dataSources.length} data sources for analysisId: ${analysisId}`
  );
}

// HTML parsing utilities (efficient extraction following AWS best practices)
function extractTitle(html: string): string {
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match ? match[1].trim().substring(0, 200) : ''; // Limit size
}

function extractDescription(html: string): string {
  const match = html.match(
    /<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["'][^>]*>/i
  );
  return match ? match[1].trim().substring(0, 500) : ''; // Limit size
}

function extractKeywords(html: string): string[] {
  const match = html.match(
    /<meta[^>]*name=["']keywords["'][^>]*content=["']([^"']+)["'][^>]*>/i
  );
  return match
    ? match[1]
        .split(',')
        .map((k) => k.trim())
        .slice(0, 20)
    : []; // Limit count
}

function extractMainContent(html: string): string {
  // Remove scripts, styles, and extract main content
  const cleaned = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned.substring(0, 3000); // Limit content size for DynamoDB
}

// Naive technology-stack detection (scanning HTML for tech patterns) was removed here -
// it produced inaccurate signal and didn't reflect actual infrastructure choices.
// A more reliable technology/hiring signal is planned via careers-page scraping (see PRD Phase 2).

function extractContactInfo(html: string): {
  emails: string[];
  phones: string[];
} {
  const emailMatch = html.match(
    /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g
  );
  const phoneMatch = html.match(/[+]?[1-9]?[\d\s\-()]{10,}/g);

  return {
    emails: emailMatch ? emailMatch.slice(0, 3) : [], // Limit count
    phones: phoneMatch ? phoneMatch.slice(0, 2) : [], // Limit count
  };
}

function extractSocialMedia(html: string): Record<string, string> {
  const linkedin = html
    .match(/linkedin\.com\/[^"'\s]+/i)?.[0]
    ?.substring(0, 100);
  const twitter = html
    .match(/(?:twitter|x)\.com\/[^"'\s]+/i)?.[0]
    ?.substring(0, 100);
  const facebook = html
    .match(/facebook\.com\/[^"'\s]+/i)?.[0]
    ?.substring(0, 100);

  // Only include fields that have values (avoid undefined/null in DynamoDB)
  const result: Record<string, string> = {};
  if (linkedin) result.linkedin = linkedin;
  if (twitter) result.twitter = twitter;
  if (facebook) result.facebook = facebook;

  return result;
}

// (See note above: naive technology-stack detection via HTML scanning was removed as unreliable.)

// Initialize Lambda client for invoking scraper
const lambdaClient = new LambdaClient({
  region: process.env.AWS_REGION || 'us-east-1',
});

/**
 * Invoke scraper Lambda asynchronously for each data source to fetch full page content
 * This runs after storing initial metadata from Google Search
 */
async function invokeScraperForSources(
  dataSources: DataSource[],
  analysisId: string
): Promise<void> {
  console.log(
    `[invokeScraperForSources] Invoking scraper for ${dataSources.length} sources`
  );

  const scraperFunctionName = process.env.DATA_SCRAPER_FUNCTION_NAME;
  if (!scraperFunctionName) {
    console.warn(
      '[invokeScraperForSources] DATA_SCRAPER_FUNCTION_NAME not set, skipping content scraping'
    );
    return;
  }

  // Invoke scraper for each source asynchronously (fire and forget)
  // The scraper will update DynamoDB records with full content
  const invokePromises = dataSources.map(async (source, index) => {
    try {
      const payload = {
        url: source.url,
        analysisId: analysisId,
        sourceType: source.sourceType,
      };

      await lambdaClient.send(
        new InvokeCommand({
          FunctionName: scraperFunctionName,
          InvocationType: 'Event', // Asynchronous invocation
          Payload: JSON.stringify(payload),
        })
      );

      console.log(
        `[invokeScraperForSources] Invoked scraper for source ${index + 1}: ${source.url}`
      );
    } catch (error) {
      console.error(
        `[invokeScraperForSources] Failed to invoke scraper for ${source.url}:`,
        error
      );
      // Don't throw - continue with other sources
    }
  });

  // Wait for all invocations to complete (not waiting for scraping to finish)
  await Promise.allSettled(invokePromises);

  console.log(
    `[invokeScraperForSources] Scraper invocations completed for ${dataSources.length} sources`
  );
}
