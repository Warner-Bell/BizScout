import { defineFunction } from '@aws-amplify/backend';

/**
 * Data Collector Lambda Function
 * Implements ethical web scraping following AWS best practices
 * Based on: https://docs.aws.amazon.com/prescriptive-guidance/latest/web-crawling-system-esg-data/best-practices.html
 */
export const dataCollectorFunction = defineFunction({
  name: 'data-collector',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 900, // 15 minutes for comprehensive data collection
  memoryMB: 1024,
  resourceGroupName: 'data', // Assign to data stack to avoid circular dependency
  environment: {
    NODE_OPTIONS: '--enable-source-maps',
    MAX_PAGES: '15', // Phase 2: Scrape up to 15 pages (homepage + 14 additional)
    RATE_LIMIT_MS: '10000', // 10-15 seconds between requests
    GOOGLE_SEARCH_API_KEY: process.env.GOOGLE_SEARCH_API_KEY || '',
    GOOGLE_SEARCH_ENGINE_ID: process.env.GOOGLE_SEARCH_ENGINE_ID || '',
    // SEC EDGAR asks for a real contact email in the User-Agent header as a
    // fair-access courtesy (not an API key). Falls back to a placeholder
    // that still works but SEC recommends replacing with a real address.
    SEC_EDGAR_CONTACT_EMAIL: process.env.SEC_EDGAR_CONTACT_EMAIL || '',
  },
});
