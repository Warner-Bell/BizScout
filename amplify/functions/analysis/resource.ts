import { defineFunction } from '@aws-amplify/backend';

/**
 * Analysis Function Resource
 * AI-powered company analysis using Amazon Bedrock
 * Assigned to data stack to resolve circular dependency
 */
export const analysisFunction = defineFunction({
  name: 'analysis',
  entry: './handler.ts',
  environment: {
    BEDROCK_REGION: 'us-east-1',
    BEDROCK_MODEL_ID: 'us.anthropic.claude-sonnet-4-6', // Using inference profile for cross-region routing
    BEDROCK_FALLBACK_MODEL_ID: 'us.anthropic.claude-haiku-4-5-20251001-v1:0', // Using inference profile
    // Note: DATA_COLLECTOR_FUNCTION_NAME and DATASOURCE_TABLE_NAME are set in backend.ts
    // after the data-collector function and DataSource table are created
  },
  runtime: 22,
  timeoutSeconds: 900,
  memoryMB: 1024,
  resourceGroupName: 'data', // Assign to data stack to resolve circular dependency
});
