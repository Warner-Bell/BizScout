import { type ClientSchema, a, defineData } from '@aws-amplify/backend';
import { analysisFunction } from '../functions/analysis/resource';
import { chatFunction } from '../functions/chat/resource';

/**
 * Type-safe GraphQL Schema
 * Single-table DynamoDB design optimized for company recon/analysis workflows
 * Following AWS best practices for access patterns
 */
const schema = a.schema({
  UserProfile: a
    .model({
      id: a.id(),
      username: a.string(),
      email: a.email().required(),
      firstName: a.string(),
      lastName: a.string(),
      role: a.enum(['ANALYST', 'ADMIN']),
      department: a.string(),
      region: a.string(),
      ownerId: a.string(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // ownerDefinedIn (rather than plain owner()) binds this rule to the
      // *actual* ownerId field the app reads/writes, and — critically — is
      // server-populated/enforced by AppSync from the caller's identity on
      // create, so a client can't spoof a different ownerId (see the
      // "ownerId is a client-writable string" finding this fixes).
      allow.ownerDefinedIn('ownerId').to(['create', 'read', 'update']),
      allow.group('Admins').to(['create', 'read', 'update', 'delete']),
    ]),

  Company: a
    .model({
      id: a.id(),
      name: a.string().required(),
      website: a.url().required(),
      headquarters: a.string(),
      industry: a.string(),
      sector: a.enum([
        'GOVTECH',
        'PUBLIC_SECTOR',
        'EDUCATION',
        'SOFTWARE',
        'HEALTHCARE',
        'FINANCIAL',
        'MANUFACTURING',
        'RETAIL',
        'OTHER',
      ]),
      size: a.enum(['STARTUP', 'SMB', 'MIDMARKET', 'ENTERPRISE']),
      founded: a.string(),
      employeeCount: a.string(),
      revenue: a.string(),
      ownership: a.string(),
      tickerSymbol: a.string(),
      customerProfile: a.json(),
      // Customer Detail Enhancement - New Fields
      customers: a.string(), // "serves 3,450+ agencies across North America"
      sizeDescription: a.string(), // "Approximately 1,600 employees"
      notableFacts: a.json(), // Array of notable facts
      latestPressRelease: a.json(), // { date, title, summary, url }
      focusesOn: a.string(), // Summary statement of focus areas
      strategicDetails: a.string(), // Long-form strategic narrative
      businessPartners: a.json(), // Array of partner companies (technology/implementation/channel)
      contacts: a.json(), // Comprehensive contacts structure
      ownerId: a.string().required(),
      lastAnalyzed: a.datetime(),
      analysisCount: a.integer().default(0),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Owner-only + Admins. The previous blanket `allow.group('Analysts')`
      // grant OR'ed with the owner rule, so ANY Analyst could read/update
      // ANY tenant's Company record — removed; Analysts now only see their
      // own companies via the owner rule like every other user.
      allow
        .ownerDefinedIn('ownerId')
        .to(['create', 'read', 'update', 'delete']),
      allow.group('Admins').to(['create', 'read', 'update', 'delete']),
    ]),

  DataSource: a
    .model({
      id: a.id(),
      companyId: a.id().required(),
      analysisId: a.id(), // Link to specific analysis
      // Owner of the parent Analysis, stamped server-side by the
      // data-collector Lambda when the row is created (never client-set).
      // Required so the owner auth rule below can actually scope access —
      // previously this model had no ownerId at all and granted
      // `allow.authenticated().to(['read'])`, letting any signed-in user
      // enumerate every tenant's collected source content.
      ownerId: a.string().required(),
      sourceType: a.enum([
        'WEBSITE',
        'FINANCIAL',
        'NEWS',
        'MARKET_RESEARCH',
        'REGULATORY_FILING', // SEC EDGAR full-text search (Phase 2)
        'DOMAIN_RECORD', // RDAP/WHOIS domain registration data (Phase 2)
        'PATENT', // Public patent search (Phase 2)
      ]),
      url: a.url().required(),
      reliability: a.float(),
      content: a.json(),
      lastScraped: a.datetime(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Rows are written exclusively by the data-collector/scraper Lambdas
      // (via IAM), which stamp ownerId from the triggering user's identity.
      // Owners can read their own collected sources; Admins retain full
      // access for support/ops. No more blanket "any authenticated user"
      // or "any Analyst" read/write.
      allow.ownerDefinedIn('ownerId').to(['read']),
      allow.group('Admins').to(['create', 'read', 'update', 'delete']),
    ])
    .secondaryIndexes((index) => [
      index('analysisId'), // Enable querying by analysisId
    ]),

  Analysis: a
    .model({
      id: a.id(),
      companyId: a.id().required(),
      status: a.enum([
        'PENDING',
        'COLLECTING_DATA',
        'ANALYZING',
        'PROCESSING',
        'COMPLETED',
        'FAILED',
      ]), // Phase 3: Enhanced status tracking
      analysisType: a.enum(['QUICK', 'FULL', 'COMPETITIVE']),
      customerProfile: a.json(),
      insights: a.json(),
      competitiveAnalysis: a.json(),
      riskAssessment: a.json(),
      strategicRecommendations: a.json(),
      // Phase 3: Enhanced metadata fields
      confidenceScore: a.integer(),
      dataSourcesUsed: a.integer(), // Phase 3: Number of pages scraped
      modelUsed: a.string(), // Phase 3: Track which model was used
      ownerId: a.string().required(),
      generatedAt: a.datetime().required(),
      processingTime: a.integer(),
      tokenUsage: a.integer(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // Owner-only + Admins (see Company above for why the blanket
      // Analysts grant was removed — it let any Analyst read/update any
      // tenant's Analysis, which is exactly the IDOR the triggerAnalysis
      // and chatWithDossier findings exploited).
      allow
        .ownerDefinedIn('ownerId')
        .to(['create', 'read', 'update', 'delete']),
      allow.group('Admins').to(['create', 'read', 'update', 'delete']),
    ]),

  Report: a
    .model({
      id: a.id(),
      companyId: a.id().required(),
      analysisId: a.id().required(),
      type: a.enum(['EXECUTIVE', 'DETAILED', 'COMPETITIVE']),
      format: a.enum(['PDF', 'JSON', 'MARKDOWN']),
      content: a.json(),
      s3Key: a.string(),
      ownerId: a.string().required(),
      generatedAt: a.datetime().required(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      allow
        .ownerDefinedIn('ownerId')
        .to(['create', 'read', 'update', 'delete']),
      allow.group('Admins').to(['create', 'read', 'update', 'delete']),
    ]),

  // "Chat with the dossier" — persisted conversation turns grounded in a
  // specific analysis and its collected data sources. Each row is a single
  // message (USER or ASSISTANT); a conversation is the set of messages
  // sharing an analysisId, ordered by createdAt (queried via GSI below).
  ChatMessage: a
    .model({
      id: a.id(),
      analysisId: a.id().required(), // dossier this message belongs to
      companyId: a.id(),
      role: a.enum(['USER', 'ASSISTANT']),
      content: a.string().required(),
      // For ASSISTANT messages: JSON array of source citations backing the
      // answer, e.g. [{ sourceType, url, title }]. Empty for USER messages.
      citations: a.json(),
      ownerId: a.string().required(),
      createdAt: a.datetime(),
      updatedAt: a.datetime(),
    })
    .authorization((allow) => [
      // ownerDefinedIn matches the field the chat Lambda actually writes
      // (previously `allow.owner()` bound to an unused implicit `owner`
      // field, so rows the Lambda created had no valid owner claim at
      // all). The blanket `allow.group('Analysts').to(['read'])` grant is
      // removed — it let any Analyst read every tenant's conversation
      // history by supplying an arbitrary analysisId filter.
      allow.ownerDefinedIn('ownerId').to(['create', 'read', 'delete']),
      allow.group('Admins').to(['create', 'read', 'update', 'delete']),
    ])
    .secondaryIndexes((index) => [
      index('analysisId'), // list a conversation's messages efficiently
    ]),

  // GraphQL Custom Mutation to trigger analysis
  triggerAnalysis: a
    .mutation()
    .arguments({
      analysisId: a.string().required(),
      companyId: a.string().required(),
      companyName: a.string().required(),
      website: a.string().required(),
    })
    .returns(a.ref('Analysis'))
    .handler(a.handler.function(analysisFunction))
    .authorization((allow) => [allow.authenticated()]),

  // GraphQL Custom Mutation to ask a grounded question about a dossier.
  // The chat Lambda retrieves the analysis + its data sources, answers ONLY
  // from that grounded context (with citations), persists both the user
  // question and the assistant answer as ChatMessage rows, and returns the
  // assistant's answer.
  chatWithDossier: a
    .mutation()
    .arguments({
      analysisId: a.string().required(),
      question: a.string().required(),
    })
    .returns(a.ref('ChatMessage'))
    .handler(a.handler.function(chatFunction))
    .authorization((allow) => [allow.authenticated()]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});
