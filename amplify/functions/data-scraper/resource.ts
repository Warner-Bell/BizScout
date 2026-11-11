import { defineFunction } from '@aws-amplify/backend';

export const dataScraperFunction = defineFunction({
  name: 'data-scraper',
  entry: './handler.ts',
  timeoutSeconds: 300, // 5 minutes for web scraping
  memoryMB: 512,
  runtime: 22,
  resourceGroupName: 'data', // Assign to data stack to avoid circular dependency
});
