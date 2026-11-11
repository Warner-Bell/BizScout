import { randomUUID } from 'node:crypto';
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  invokeBedrockWithProtections,
  categorizeError,
} from '../analysis/throttlingProtection.js';
import { CHAT_SYSTEM_PROMPT, buildGroundedPrompt } from './promptBuilder.js';

// Hard cap on question length. The dossier/source blocks are already
// truncated (see promptBuilder.ts); the question itself previously had no
// bound at all, so a caller could submit an arbitrarily large question to
// drive Bedrock token cost with a single mutation call.
const MAX_QUESTION_LENGTH = 2000;

/**
 * "Chat with the dossier" handler.
 *
 * Given an analysisId and a user question, this:
 *   1. loads the analysis (the structured report) and its collected data
 *      sources from DynamoDB,
 *   2. loads recent prior conversation turns for context,
 *   3. builds a STRICTLY GROUNDED prompt (answer only from the supplied
 *      dossier context; cite sources; say so when the answer isn't present),
 *   4. calls Bedrock through the shared throttling-protection wrapper,
 *   5. persists both the user question and the assistant answer as
 *      ChatMessage rows, and returns the assistant message.
 *
 * Grounding is the whole point: this is the low-hallucination surface of the
 * product, so the prompt forbids using outside knowledge and requires the
 * model to admit when the dossier doesn't contain an answer.
 */

// Inference-profile IDs; values updated 2026-11 for currency (the prior
// Sonnet 4 and Claude 3.5 Sonnet v2 versions reached Bedrock end-of-life).
const SONNET_4_MODEL_ID = 'us.anthropic.claude-sonnet-4-6';
const SONNET_35_FALLBACK = 'us.anthropic.claude-haiku-4-5-20251001-v1:0';
const SONNET_4_REGIONS = [
  'us-east-1',
  'us-west-2',
  'us-east-2',
  'ap-southeast-1',
  'ap-northeast-1',
  'eu-west-1',
  'eu-central-1',
];

const DEPLOYMENT_REGION = process.env.AWS_REGION || 'us-east-1';

function selectModel(): string {
  return SONNET_4_REGIONS.includes(DEPLOYMENT_REGION)
    ? SONNET_4_MODEL_ID
    : SONNET_35_FALLBACK;
}

const bedrockClient = new BedrockRuntimeClient({
  region: process.env.BEDROCK_REGION || 'us-east-1',
  maxAttempts: 1, // retries handled by the throttling module
});

const dynamoClient = new DynamoDBClient({
  region: process.env.AWS_REGION || 'us-east-1',
});
const docClient = DynamoDBDocumentClient.from(dynamoClient, {
  marshallOptions: {
    removeUndefinedValues: true,
    convertEmptyValues: false,
    convertClassInstanceToMap: false,
  },
});

interface ChatEvent {
  arguments?: {
    analysisId: string;
    question: string;
  };
  analysisId?: string;
  question?: string;
  identity?: {
    sub?: string;
    username?: string;
    groups?: string[];
  };
}

export const handler = async (event: ChatEvent) => {
  console.log('=== CHAT HANDLER START ===');

  const analysisId = event.arguments?.analysisId ?? event.analysisId;
  const question = event.arguments?.question ?? event.question;

  // Require a real, verified caller identity — this is what the ownership
  // check just below is anchored to. Refusing to default to a shared
  // 'system' pseudo-principal closes the gap where an unauthenticated/
  // misconfigured caller's writes would otherwise be silently attributed
  // to 'system' and readable by nobody's owner rule (or everybody's, if
  // 'system' happened to collide).
  const callerId = event.identity?.sub || event.identity?.username;
  const isAdmin = (event.identity?.groups || []).includes('Admins');

  if (!analysisId || !question) {
    throw new Error('analysisId and question are required');
  }
  if (!callerId) {
    throw new Error('Unable to determine caller identity');
  }
  if (question.length > MAX_QUESTION_LENGTH) {
    throw new Error(
      `Question is too long (max ${MAX_QUESTION_LENGTH} characters)`
    );
  }

  const ownerId = callerId;

  const analysisTable = process.env.ANALYSIS_TABLE_NAME;
  const dataSourceTable = process.env.DATASOURCE_TABLE_NAME;
  const chatTable = process.env.CHATMESSAGE_TABLE_NAME;
  if (!analysisTable || !dataSourceTable || !chatTable) {
    throw new Error(
      'Missing required table env vars (ANALYSIS_TABLE_NAME, DATASOURCE_TABLE_NAME, CHATMESSAGE_TABLE_NAME)'
    );
  }

  try {
    // 1. Load the analysis (structured report).
    const analysis = await loadAnalysis(analysisTable, analysisId);
    if (!analysis) {
      throw new Error(`Analysis ${analysisId} not found`);
    }

    // Ownership check: this Lambda holds its own IAM credentials and reads
    // the Analysis/DataSource/ChatMessage tables directly, bypassing
    // AppSync's per-record owner authorization entirely. Without this
    // check, any authenticated user who knew/guessed another tenant's
    // analysisId could read that tenant's full dossier content and prior
    // conversation history, and write messages into their history.
    //
    // Fails CLOSED: require the stored ownerId to be present AND equal to
    // the caller. A previous version only rejected when analysisOwnerId
    // was truthy AND mismatched, which let any row with a missing/empty
    // ownerId (legacy rows, or a row created with a placeholder owner) be
    // read/claimed by any authenticated caller.
    const analysisOwnerId = analysis.ownerId as string | undefined;
    if (!isAdmin && (!analysisOwnerId || analysisOwnerId !== callerId)) {
      console.error(
        `Ownership check failed: analysis ${analysisId} has ownerId="${analysisOwnerId}", caller is "${callerId}"`
      );
      throw new Error('Not authorized to access this analysis');
    }

    const companyId = analysis.companyId as string | undefined;

    // 2. Load the collected data sources for this analysis.
    const dataSources = await loadDataSources(dataSourceTable, analysisId);

    // 3. Load recent prior conversation turns (for context).
    const history = await loadRecentHistory(chatTable, analysisId, 10);

    // 4. Persist the user's question first, so history is consistent even if
    //    the model call fails.
    const now = new Date().toISOString();
    const userMessage = {
      id: randomUUID(),
      analysisId,
      companyId,
      role: 'USER' as const,
      content: question,
      citations: JSON.stringify([]),
      ownerId,
      createdAt: now,
      updatedAt: now,
    };
    await docClient.send(
      new PutCommand({ TableName: chatTable, Item: userMessage })
    );

    // 5. Build the grounded prompt and call Bedrock.
    const { prompt, citations } = buildGroundedPrompt(
      analysis,
      dataSources,
      history,
      question
    );

    const model = selectModel();
    console.log(
      `Chat invoking Bedrock (${model}) for analysis ${analysisId}, ${dataSources.length} sources, ${history.length} prior turns`
    );

    const requestBody = {
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: 2000,
      temperature: 0.2,
      system: CHAT_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: prompt }],
    };

    const answer = await invokeBedrockWithProtections(
      bedrockClient,
      model,
      requestBody
    );

    // 6. Persist the assistant answer with its candidate citations.
    const answeredAt = new Date().toISOString();
    const assistantMessage = {
      id: randomUUID(),
      analysisId,
      companyId,
      role: 'ASSISTANT' as const,
      content: answer.trim(),
      citations: JSON.stringify(citations),
      ownerId,
      createdAt: answeredAt,
      updatedAt: answeredAt,
    };
    await docClient.send(
      new PutCommand({ TableName: chatTable, Item: assistantMessage })
    );

    console.log('Chat answer persisted for analysis', analysisId);
    return assistantMessage;
  } catch (error) {
    console.error('Chat handler error:', error);
    const category = categorizeError(error);
    console.log('Error category:', category);
    // Surface a friendly assistant message rather than a hard failure, so the
    // UI can render it inline. Not persisted, to avoid polluting history.
    return {
      id: randomUUID(),
      analysisId,
      role: 'ASSISTANT' as const,
      content:
        'Sorry — I ran into a problem answering that just now. Please try again in a moment.',
      citations: JSON.stringify([]),
      ownerId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }
};

async function loadAnalysis(
  tableName: string,
  analysisId: string
): Promise<Record<string, unknown> | null> {
  const res = await docClient.send(
    new GetCommand({ TableName: tableName, Key: { id: analysisId } })
  );
  return res.Item || null;
}

async function loadDataSources(
  tableName: string,
  analysisId: string
): Promise<Record<string, unknown>[]> {
  // Query the analysisId GSI only — no Scan fallback. A full-table Scan
  // here would read every tenant's DataSource rows on every chat message
  // (a cost/DoS amplifier, and unnecessary now that the IAM policy no
  // longer grants dynamodb:Scan on this table — see backend.ts). If the
  // GSI query fails, surface the error rather than silently degrading to
  // an unbounded scan of every tenant's data.
  const res = await docClient.send(
    new QueryCommand({
      TableName: tableName,
      IndexName: 'dataSourcesByAnalysisId',
      KeyConditionExpression: 'analysisId = :aid',
      ExpressionAttributeValues: { ':aid': analysisId },
    })
  );
  return res.Items || [];
}

async function loadRecentHistory(
  tableName: string,
  analysisId: string,
  limit: number
): Promise<Record<string, unknown>[]> {
  try {
    const res = await docClient.send(
      new QueryCommand({
        TableName: tableName,
        IndexName: 'chatMessagesByAnalysisId',
        KeyConditionExpression: 'analysisId = :aid',
        ExpressionAttributeValues: { ':aid': analysisId },
      })
    );
    const items = res.Items || [];
    // Order oldest→newest by createdAt and keep only the last `limit` turns.
    items.sort((a, b) =>
      String(a.createdAt).localeCompare(String(b.createdAt))
    );
    return items.slice(-limit);
  } catch (err) {
    console.warn('Chat: history query failed (continuing without it):', err);
    return [];
  }
}
