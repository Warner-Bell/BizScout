import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  QueryCommand,
  ScanCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';

/**
 * Content Scraper Lambda
 * Fetches full HTML content from URLs and updates DynamoDB records
 * Invoked asynchronously by data-collector after storing Google Search metadata
 */

// Initialize DynamoDB client
const dynamoClient = new DynamoDBClient({
  region: process.env.AWS_REGION || 'us-east-1',
});
const docClient = DynamoDBDocumentClient.from(dynamoClient);

interface ScraperEvent {
  url: string;
  analysisId: string;
  sourceType: string;
}

interface ScrapedContent {
  fullText: string;
  title: string;
  metaDescription?: string;
  headings: string[];
  links: string[];
  emails: string[];
  phones: string[];
  scrapedAt: string;
}

export const handler = async (event: ScraperEvent) => {
  console.log('[Scraper] Processing URL:', event.url);

  try {
    const { url, analysisId } = event;

    if (!url || !analysisId) {
      throw new Error('URL and analysisId are required');
    }

    // Scrape the full content from the URL
    const scrapedContent = await scrapeUrl(url);

    if (!scrapedContent) {
      console.log('[Scraper] No content scraped from:', url);
      return {
        statusCode: 200,
        body: { message: 'No content available', url },
      };
    }

    // Find the DynamoDB record for this URL and analysisId
    const tableName = process.env.DATASOURCE_TABLE_NAME;
    if (!tableName) {
      throw new Error('DATASOURCE_TABLE_NAME environment variable not set');
    }

    // Query the analysisId GSI (dataSourcesByAnalysisId, Amplify's default
    // name for `secondaryIndexes(index => [index('analysisId')])` on the
    // DataSource model) instead of scanning the whole table. `url` isn't
    // part of the index key, so it's still applied as a FilterExpression,
    // but the Query only reads items within this analysisId's partition
    // rather than every item in the table.
    let record: Record<string, unknown> | undefined;
    try {
      const queryResult = await docClient.send(
        new QueryCommand({
          TableName: tableName,
          IndexName: 'dataSourcesByAnalysisId',
          KeyConditionExpression: 'analysisId = :aid',
          FilterExpression: '#url = :url',
          ExpressionAttributeNames: {
            '#url': 'url',
          },
          ExpressionAttributeValues: {
            ':aid': analysisId,
            ':url': url,
          },
          Limit: 1,
        })
      );
      record = queryResult.Items?.[0];
    } catch (queryError) {
      console.warn(
        '[Scraper] GSI query failed, falling back to table scan:',
        queryError
      );
      const scanResult = await docClient.send(
        new ScanCommand({
          TableName: tableName,
          FilterExpression: 'analysisId = :aid AND #url = :url',
          ExpressionAttributeNames: {
            '#url': 'url',
          },
          ExpressionAttributeValues: {
            ':aid': analysisId,
            ':url': url,
          },
          Limit: 1,
        })
      );
      record = scanResult.Items?.[0];
    }

    if (!record) {
      console.log('[Scraper] No DynamoDB record found for:', url);
      return {
        statusCode: 404,
        body: { message: 'Record not found', url },
      };
    }

    // Update the record with scraped content
    await docClient.send(
      new UpdateCommand({
        TableName: tableName,
        Key: { id: record.id },
        UpdateExpression:
          'SET scrapedContent = :content, contentScraped = :scraped, updatedAt = :updated',
        ExpressionAttributeValues: {
          ':content': JSON.stringify(scrapedContent),
          ':scraped': true,
          ':updated': new Date().toISOString(),
        },
      })
    );

    console.log('[Scraper] Successfully updated record for:', url);

    return {
      statusCode: 200,
      body: {
        message: 'Content scraped and stored successfully',
        url,
        textLength: scrapedContent.fullText.length,
      },
    };
  } catch (error) {
    console.error('[Scraper] Error:', error);
    return {
      statusCode: 500,
      body: {
        error: 'Scraping failed',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
    };
  }
};

/**
 * Scrape full content from a URL
 * Respects robots.txt and implements ethical scraping practices
 */
async function scrapeUrl(url: string): Promise<ScrapedContent | null> {
  try {
    console.log('[scrapeUrl] Fetching:', url);

    // Check robots.txt first
    const isAllowed = await checkRobotsTxt(url);
    if (!isAllowed) {
      console.log('[scrapeUrl] Blocked by robots.txt:', url);
      return null;
    }

    // Fetch the page with timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000); // 10s timeout

    const response = await fetch(url, {
      headers: {
        'User-Agent':
          'BizScout-Bot/1.0 (+https://github.com/Tech-Star1/BizScout)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      console.log('[scrapeUrl] HTTP error:', response.status, url);
      return null;
    }

    const html = await response.text();

    // Extract content from HTML
    const content = extractContentFromHtml(html);

    console.log(
      '[scrapeUrl] Scraped successfully:',
      url,
      'Text length:',
      content.fullText.length
    );

    return content;
  } catch (error) {
    console.error('[scrapeUrl] Error scraping:', url, error);
    return null;
  }
}

/**
 * Check if scraping is allowed by robots.txt
 */
async function checkRobotsTxt(url: string): Promise<boolean> {
  try {
    const urlObj = new URL(url);
    const robotsUrl = `${urlObj.protocol}//${urlObj.host}/robots.txt`;

    const response = await fetch(robotsUrl, {
      headers: {
        'User-Agent': 'BizScout-Bot/1.0',
      },
    });

    if (!response.ok) {
      // No robots.txt = allowed
      return true;
    }

    const robotsTxt = await response.text();

    // Simple check for Disallow: /
    if (
      robotsTxt.includes('User-agent: *') &&
      robotsTxt.includes('Disallow: /')
    ) {
      return false;
    }

    return true;
  } catch (error) {
    // If we can't check robots.txt, allow scraping
    return true;
  }
}

/**
 * Extract structured content from HTML
 */
function extractContentFromHtml(html: string): ScrapedContent {
  // Remove script and style tags
  let text = html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');

  // Extract title
  const titleMatch = text.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : '';

  // Extract meta description
  const metaMatch = text.match(
    /<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i
  );
  const metaDescription = metaMatch ? metaMatch[1].trim() : undefined;

  // Extract headings
  const headings: string[] = [];
  const h1Matches = text.matchAll(/<h[1-3][^>]*>([^<]+)<\/h[1-3]>/gi);
  for (const match of h1Matches) {
    headings.push(match[1].trim());
  }

  // Extract emails
  const emails: string[] = [];
  const emailMatches = text.matchAll(
    /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g
  );
  for (const match of emailMatches) {
    if (!emails.includes(match[0])) {
      emails.push(match[0]);
    }
  }

  // Extract phone numbers (US format)
  const phones: string[] = [];
  const phoneMatches = text.matchAll(
    /\b(?:\+?1[-.]?)?\(?([0-9]{3})\)?[-.]?([0-9]{3})[-.]?([0-9]{4})\b/g
  );
  for (const match of phoneMatches) {
    const phone = match[0];
    if (!phones.includes(phone)) {
      phones.push(phone);
    }
  }

  // Extract links
  const links: string[] = [];
  const linkMatches = text.matchAll(/<a\s+[^>]*href=["']([^"']+)["']/gi);
  for (const match of linkMatches) {
    const link = match[1];
    if (link.startsWith('http') && !links.includes(link)) {
      links.push(link);
    }
  }

  // Remove all HTML tags and clean up text
  text = text
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    fullText: text.substring(0, 50000), // Limit to 50KB
    title,
    metaDescription,
    headings: headings.slice(0, 20), // Top 20 headings
    links: links.slice(0, 50), // Top 50 links
    emails: emails.slice(0, 10), // Top 10 emails
    phones: phones.slice(0, 10), // Top 10 phones
    scrapedAt: new Date().toISOString(),
  };
}
