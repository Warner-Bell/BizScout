import { defineFunction } from '@aws-amplify/backend';

/**
 * Chat Function Resource
 * "Chat with the dossier" — grounded, citation-backed Q&A over an existing
 * analysis and its collected data sources, using Amazon Bedrock.
 * Assigned to the data stack (same as analysisFunction) to resolve the
 * circular dependency between the function and the data resources it reads.
 */
export const chatFunction = defineFunction({
  name: 'chat',
  entry: './handler.ts',
  environment: {
    BEDROCK_REGION: 'us-east-1',
    BEDROCK_MODEL_ID: 'us.anthropic.claude-sonnet-4-6',
    BEDROCK_FALLBACK_MODEL_ID: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
    // ANALYSIS_TABLE_NAME, DATASOURCE_TABLE_NAME and CHATMESSAGE_TABLE_NAME
    // are set in backend.ts after those tables are created.
  },
  runtime: 22,
  timeoutSeconds: 120, // chat answers should be fast; not a 15-min job
  memoryMB: 512,
  resourceGroupName: 'data',
});
