import { defineBackend } from '@aws-amplify/backend';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Tags } from 'aws-cdk-lib';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { storage } from './storage/resource';
import { analysisFunction } from './functions/analysis/resource';
import { dataCollectorFunction } from './functions/data-collector/resource';
import { dataScraperFunction } from './functions/data-scraper/resource';
import { chatFunction } from './functions/chat/resource';

/**
 * BizScout Backend
 * AI-powered public-source company intelligence platform
 */
export const backend = defineBackend({
  auth,
  data,
  storage,
  analysisFunction,
  dataCollectorFunction,
  dataScraperFunction,
  chatFunction,
});

// Add auto-delete protection tags to ALL resources
// This prevents automatic cleanup by AWS resource management tools
try {
  // Auth resources
  Tags.of(backend.auth.resources.userPool).add('auto-delete', 'no');
  Tags.of(backend.auth.resources.userPoolClient).add('auto-delete', 'no');
  // Note: identityPool property doesn't exist in AuthResources, using userPool instead

  // Data resources (GraphQL API and DynamoDB tables)
  // NOTE: only tag tables that actually exist in the schema (amplify/data/resource.ts).
  // A prior version of this file referenced a table that was never defined in the
  // schema, which silently failed and was caught by the try/catch below.
  Tags.of(backend.data.resources.graphqlApi).add('auto-delete', 'no');
  Tags.of(backend.data.resources.tables['Analysis']).add('auto-delete', 'no');
  Tags.of(backend.data.resources.tables['Company']).add('auto-delete', 'no');
  Tags.of(backend.data.resources.tables['DataSource']).add('auto-delete', 'no');
  Tags.of(backend.data.resources.tables['Report']).add('auto-delete', 'no');
  Tags.of(backend.data.resources.tables['ChatMessage']).add(
    'auto-delete',
    'no'
  );
  Tags.of(backend.data.resources.tables['UserProfile']).add(
    'auto-delete',
    'no'
  );

  // Storage resources
  Tags.of(backend.storage.resources.bucket).add('auto-delete', 'no');

  // Lambda functions
  Tags.of(backend.analysisFunction.resources.lambda).add('auto-delete', 'no');
  Tags.of(backend.dataCollectorFunction.resources.lambda).add(
    'auto-delete',
    'no'
  );
  Tags.of(backend.dataScraperFunction.resources.lambda).add(
    'auto-delete',
    'no'
  );
  Tags.of(backend.chatFunction.resources.lambda).add('auto-delete', 'no');

  console.log('✓ Auto-delete protection tags applied to all resources');
} catch (error) {
  console.warn('Warning: Could not apply tags to some resources:', error);
  console.warn('This is expected for resources that do not support tagging');
}

// Add table names as environment variables to both functions
backend.analysisFunction.addEnvironment(
  'ANALYSIS_TABLE_NAME',
  backend.data.resources.tables['Analysis'].tableName
);
backend.analysisFunction.addEnvironment(
  'COMPANY_TABLE_NAME',
  backend.data.resources.tables['Company'].tableName
);
backend.analysisFunction.addEnvironment(
  'DATASOURCE_TABLE_NAME',
  backend.data.resources.tables['DataSource'].tableName
);

// Add environment variables to data collector function
backend.dataCollectorFunction.addEnvironment(
  'DATASOURCE_TABLE_NAME',
  backend.data.resources.tables['DataSource'].tableName
);
backend.dataCollectorFunction.addEnvironment(
  'COMPANY_TABLE_NAME',
  backend.data.resources.tables['Company'].tableName
);

// Add environment variables to data scraper function
backend.dataScraperFunction.addEnvironment(
  'DATASOURCE_TABLE_NAME',
  backend.data.resources.tables['DataSource'].tableName
);
backend.dataScraperFunction.addEnvironment(
  'COMPANY_TABLE_NAME',
  backend.data.resources.tables['Company'].tableName
);

// Add data collector function name to analysis function for invocation
backend.analysisFunction.addEnvironment(
  'DATA_COLLECTOR_FUNCTION_NAME',
  backend.dataCollectorFunction.resources.lambda.functionName
);

// Add data scraper function name to data collector for invocation
backend.dataCollectorFunction.addEnvironment(
  'DATA_SCRAPER_FUNCTION_NAME',
  backend.dataScraperFunction.resources.lambda.functionName
);

// Add table names to the chat function ("chat with the dossier" reads the
// analysis + its data sources and persists conversation turns)
backend.chatFunction.addEnvironment(
  'ANALYSIS_TABLE_NAME',
  backend.data.resources.tables['Analysis'].tableName
);
backend.chatFunction.addEnvironment(
  'DATASOURCE_TABLE_NAME',
  backend.data.resources.tables['DataSource'].tableName
);
backend.chatFunction.addEnvironment(
  'CHATMESSAGE_TABLE_NAME',
  backend.data.resources.tables['ChatMessage'].tableName
);

// Grant Bedrock permissions to the AI functions (analysis + chat).
// Scoped to the specific Anthropic Claude model/inference-profile families
// the code actually invokes (see SONNET_4_MODEL_ID / SONNET_35_FALLBACK in
// both handlers), rather than every foundation model and inference profile
// in the account — the previous `foundation-model/*` / `inference-profile/*`
// wildcards let a code bug or injection invoke (and rack up cost on) any
// model in these regions, not just the ones this app uses.
const bedrockPermissions = new PolicyStatement({
  actions: ['bedrock:InvokeModel'],
  resources: [
    'arn:aws:bedrock:us-east-1:*:inference-profile/us.anthropic.claude-*',
    'arn:aws:bedrock:us-east-1::foundation-model/anthropic.claude-*',
    'arn:aws:bedrock:us-east-2:*:inference-profile/us.anthropic.claude-*',
    'arn:aws:bedrock:us-east-2::foundation-model/anthropic.claude-*',
    'arn:aws:bedrock:us-west-2:*:inference-profile/us.anthropic.claude-*',
    'arn:aws:bedrock:us-west-2::foundation-model/anthropic.claude-*',
  ],
});
backend.analysisFunction.resources.lambda.addToRolePolicy(bedrockPermissions);
backend.chatFunction.resources.lambda.addToRolePolicy(bedrockPermissions);

// Grant DynamoDB permissions to all functions.
// Includes the tables' /index/* sub-resources so Query against secondary
// indexes (e.g. dataSourcesByAnalysisId) is authorized — without this, the
// Phase 3 Scan→Query change would fail with AccessDenied at runtime.
const dynamoPermissions = new PolicyStatement({
  actions: [
    'dynamodb:GetItem',
    'dynamodb:PutItem',
    'dynamodb:UpdateItem',
    'dynamodb:DeleteItem',
    'dynamodb:Query',
    'dynamodb:Scan',
  ],
  resources: [
    backend.data.resources.tables['Analysis'].tableArn,
    backend.data.resources.tables['Company'].tableArn,
    backend.data.resources.tables['DataSource'].tableArn,
    `${backend.data.resources.tables['Analysis'].tableArn}/index/*`,
    `${backend.data.resources.tables['Company'].tableArn}/index/*`,
    `${backend.data.resources.tables['DataSource'].tableArn}/index/*`,
  ],
});

backend.analysisFunction.resources.lambda.addToRolePolicy(dynamoPermissions);
backend.dataCollectorFunction.resources.lambda.addToRolePolicy(
  dynamoPermissions
);
backend.dataScraperFunction.resources.lambda.addToRolePolicy(dynamoPermissions);

// Chat function needs read-only access to Analysis + DataSource (it never
// writes to either) and read+write access to ChatMessage (to persist
// conversation turns). Split into two statements with the minimum actions
// each table actually needs, and no dynamodb:Scan at all — the handler now
// only Queries the analysisId GSI (see chat/handler.ts loadDataSources),
// so a broad Scan grant would only ever be exercised by a bug/injection,
// letting it read every tenant's rows in one call.
backend.chatFunction.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: ['dynamodb:GetItem', 'dynamodb:Query'],
    resources: [
      backend.data.resources.tables['Analysis'].tableArn,
      backend.data.resources.tables['DataSource'].tableArn,
      `${backend.data.resources.tables['DataSource'].tableArn}/index/*`,
    ],
  })
);
backend.chatFunction.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:Query'],
    resources: [
      backend.data.resources.tables['ChatMessage'].tableArn,
      `${backend.data.resources.tables['ChatMessage'].tableArn}/index/*`,
    ],
  })
);

// Grant Lambda invoke permissions to analysis function (to call data collector)
backend.analysisFunction.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: ['lambda:InvokeFunction'],
    resources: [backend.dataCollectorFunction.resources.lambda.functionArn],
  })
);

// Grant Lambda invoke permissions to data collector (to call data scraper)
backend.dataCollectorFunction.resources.lambda.addToRolePolicy(
  new PolicyStatement({
    actions: ['lambda:InvokeFunction'],
    resources: [backend.dataScraperFunction.resources.lambda.functionArn],
  })
);
