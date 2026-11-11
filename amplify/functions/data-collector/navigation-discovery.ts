/**
 * Navigation Discovery Module
 * Phase 1.3: Basic Multi-Page Scraping (3-5 critical pages)
 * Following Master AI Enhancement Plan
 */

export interface NavigationLink {
  text: string;
  url: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  category:
    | 'product'
    | 'company'
    | 'resources'
    | 'pricing'
    | 'customers'
    | 'news'
    | 'leadership';
}

/**
 * Discover key pages from website navigation
 * Phase 1: Returns only critical pages (3-5 pages)
 */
export async function discoverKeyPages(
  baseUrl: string,
  html: string
): Promise<NavigationLink[]> {
  const links: NavigationLink[] = [];

  // Priority 1: Critical pages (always scrape in Phase 1)
  const criticalPatterns = [
    {
      pattern: /\/about|\/company|\/who-we-are|\/about-us/i,
      category: 'company' as const,
      priority: 'critical' as const,
    },
    {
      pattern: /\/products|\/solutions|\/services|\/what-we-do/i,
      category: 'product' as const,
      priority: 'critical' as const,
    },
    {
      pattern: /\/pricing|\/plans|\/buy/i,
      category: 'pricing' as const,
      priority: 'critical' as const,
    },
  ];

  // Priority 2: High-value pages (Phase 2)
  const highValuePatterns = [
    {
      pattern:
        /\/customers|\/case-studies|\/success-stories|\/testimonials|\/clients/i,
      category: 'customers' as const,
      priority: 'high' as const,
    },
    {
      pattern: /\/partners|\/integrations|\/ecosystem/i,
      category: 'product' as const,
      priority: 'high' as const,
    },
    {
      pattern:
        /\/news|\/press|\/press-releases|\/media|\/newsroom|\/announcements|\/press-room/i,
      category: 'news' as const,
      priority: 'high' as const,
    },
    {
      pattern: /\/blog|\/insights|\/resources|\/knowledge|\/articles/i,
      category: 'resources' as const,
      priority: 'high' as const,
    },
    {
      pattern:
        /\/leadership|\/team|\/management|\/executives|\/board|\/directors/i,
      category: 'leadership' as const,
      priority: 'high' as const,
    },

    {
      pattern: /\/investors|\/investor-relations|\/ir/i,
      category: 'company' as const,
      priority: 'high' as const,
    },
    {
      pattern: /\/awards|\/recognition|\/achievements/i,
      category: 'company' as const,
      priority: 'high' as const,
    },
  ];

  // Phase 2: Include high-value patterns
  const allPatterns = [...criticalPatterns, ...highValuePatterns];

  try {
    // Extract navigation links from HTML
    const navRegex = /<nav[^>]*>([\s\S]*?)<\/nav>/gi;
    const navMatches = html.matchAll(navRegex);

    for (const navMatch of navMatches) {
      const navHtml = navMatch[1];
      const linkRegex = /<a[^>]*href=["']([^"']+)["'][^>]*>([^<]+)<\/a>/gi;
      const linkMatches = navHtml.matchAll(linkRegex);

      for (const linkMatch of linkMatches) {
        const href = linkMatch[1];
        const text = linkMatch[2].trim();

        // Skip external links, anchors, and non-http links
        if (
          href.startsWith('#') ||
          href.startsWith('mailto:') ||
          href.startsWith('tel:') ||
          href.startsWith('javascript:')
        ) {
          continue;
        }

        // Categorize and prioritize - Phase 2: Critical + High-value pages
        for (const pattern of allPatterns) {
          if (pattern.pattern.test(href) || pattern.pattern.test(text)) {
            try {
              const fullUrl = new URL(href, baseUrl).toString();
              // Only add if same domain
              const baseUrlObj = new URL(baseUrl);
              const linkUrlObj = new URL(fullUrl);

              if (baseUrlObj.hostname === linkUrlObj.hostname) {
                // Check if not already added
                if (!links.find((l) => l.url === fullUrl)) {
                  links.push({
                    text,
                    url: fullUrl,
                    priority: pattern.priority,
                    category: pattern.category,
                  });
                }
              }
            } catch (error) {
              // Invalid URL, skip
              console.log(`Skipping invalid URL: ${href}`);
            }
          }
        }
      }
    }

    // Also check header and footer for critical links
    const headerRegex = /<header[^>]*>([\s\S]*?)<\/header>/gi;
    const footerRegex = /<footer[^>]*>([\s\S]*?)<\/footer>/gi;

    const headerMatches = html.matchAll(headerRegex);
    const footerMatches = html.matchAll(footerRegex);

    for (const match of [...headerMatches, ...footerMatches]) {
      const sectionHtml = match[1];
      const linkRegex = /<a[^>]*href=["']([^"']+)["'][^>]*>([^<]+)<\/a>/gi;
      const linkMatches = sectionHtml.matchAll(linkRegex);

      for (const linkMatch of linkMatches) {
        const href = linkMatch[1];
        const text = linkMatch[2].trim();

        if (
          href.startsWith('#') ||
          href.startsWith('mailto:') ||
          href.startsWith('tel:') ||
          href.startsWith('javascript:')
        ) {
          continue;
        }

        for (const pattern of allPatterns) {
          if (pattern.pattern.test(href) || pattern.pattern.test(text)) {
            try {
              const fullUrl = new URL(href, baseUrl).toString();
              const baseUrlObj = new URL(baseUrl);
              const linkUrlObj = new URL(fullUrl);

              if (baseUrlObj.hostname === linkUrlObj.hostname) {
                if (!links.find((l) => l.url === fullUrl)) {
                  links.push({
                    text,
                    url: fullUrl,
                    priority: pattern.priority,
                    category: pattern.category,
                  });
                }
              }
            } catch (error) {
              console.log(`Skipping invalid URL: ${href}`);
            }
          }
        }
      }
    }

    // Sort by priority (critical first, then high-value)
    const sortedLinks = links
      .sort((a, b) => {
        const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
        return priorityOrder[a.priority] - priorityOrder[b.priority];
      })
      .slice(0, 14); // Phase 2: Limit to 14 additional pages (homepage + 14 = 15 total)

    console.log(
      `Discovered ${sortedLinks.length} pages to scrape (critical + high-value)`
    );
    return sortedLinks;
  } catch (error) {
    console.error('Navigation discovery error:', error);
    return [];
  }
}
