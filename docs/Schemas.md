# Schema Definitions - BizScout

**Status**: Active development
**Last Updated**: August 2026

## Overview

This document defines all data models, relationships, and constraints for BizScout. The schemas are implemented using AWS Amplify Gen 2 with GraphQL and DynamoDB. Complex/nested data is stored in `a.json()` fields (serialized to JSON strings in DynamoDB and parsed on read).

The authoritative source is always `amplify/data/resource.ts` — this document mirrors it.

## GraphQL Schema Definition

### Core Models

#### Analysis Model

```typescript
Analysis: a.model({
  id: a.id(),
  companyId: a.id().required(),
  status: a.enum([
    'PENDING',
    'COLLECTING_DATA',
    'ANALYZING',
    'PROCESSING',
    'COMPLETED',
    'FAILED',
  ]),
  analysisType: a.enum(['QUICK', 'FULL', 'COMPETITIVE']),
  customerProfile: a.json(),
  insights: a.json(),
  competitiveAnalysis: a.json(),
  riskAssessment: a.json(),
  strategicRecommendations: a.json(),
  confidenceScore: a.integer(),
  dataSourcesUsed: a.integer(), // number of sources collected
  modelUsed: a.string(), // which Bedrock model produced the report
  ownerId: a.string().required(), // owning user/analyst
  generatedAt: a.datetime().required(),
  processingTime: a.integer(),
  tokenUsage: a.integer(),
  createdAt: a.datetime(),
  updatedAt: a.datetime(),
});
```

**JSON Field Structures** (after parsing):

**customerProfile** field:

```json
{
  "basicInfo": {
    "name": "Company Name",
    "website": "https://example.com",
    "headquarters": "City, State/Country",
    "industry": "Software",
    "founded": "2020",
    "employeeCount": "100-500",
    "revenue": "$10M-$50M",
    "ownership": "Private",
    "tickerSymbol": "TICK"
  },
  "products": [
    {
      "name": "Product Name",
      "description": "Product description",
      "features": ["Feature 1", "Feature 2"]
    }
  ],
  "marketPosition": {
    "segment": "Enterprise SaaS",
    "position": "Mid-market leader"
  },
  "competitors": ["Competitor A", "Competitor B"],
  "strategicFocus": ["Platform expansion", "International growth"],
  "recentActivity": ["Recent news 1", "Recent news 2"],
  "businessPartners": [
    { "name": "Partner Co", "relationship": "Technology Partner" }
  ],
  "contacts": { "executives": [], "teams": {} }
}
```

**insights** field:

```json
{
  "businessOverview": ["Company overview", "Strategic position"],
  "keyStrengths": ["Strength 1", "Strength 2", "Strength 3"],
  "challenges": ["Challenge 1", "Challenge 2"],
  "opportunities": ["Opportunity 1", "Opportunity 2"],
  "recommendations": ["Actionable next step 1", "Actionable next step 2"]
}
```

**competitiveAnalysis** field:

```json
{
  "competitors": ["Competitor A", "Competitor B", "Competitor C"],
  "marketPosition": "Market position description",
  "differentiators": ["Key differentiator 1", "Key differentiator 2"],
  "threats": ["Competitive threat 1", "Competitive threat 2"],
  "opportunities": ["Market opportunity 1", "Market opportunity 2"]
}
```

**riskAssessment** field:

```json
{
  "technicalRisks": ["Legacy infrastructure", "Security posture gaps"],
  "businessRisks": ["Market volatility", "Financial constraints"],
  "complianceRisks": ["Regulatory changes", "Industry standards"],
  "overallRiskScore": 5,
  "criticalRisks": ["Critical risk 1", "Critical risk 2"]
}
```

**strategicRecommendations** field:

```json
{
  "recommendations": ["Recommendation 1", "Recommendation 2"],
  "priorities": [],
  "suggestedActions": [
    "Verify a fact against a second source",
    "Re-run when new filings appear"
  ]
}
```

#### Company Model

```typescript
Company: a.model({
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
  customers: a.string(),
  sizeDescription: a.string(),
  notableFacts: a.json(),
  latestPressRelease: a.json(), // { date, title, summary, url }
  focusesOn: a.string(),
  strategicDetails: a.string(),
  businessPartners: a.json(), // partner companies (was `awsPartners`)
  contacts: a.json(),
  ownerId: a.string().required(),
  lastAnalyzed: a.datetime(),
  analysisCount: a.integer().default(0),
  createdAt: a.datetime(),
  updatedAt: a.datetime(),
});
```

#### DataSource Model

```typescript
DataSource: a.model({
  id: a.id(),
  companyId: a.id().required(),
  analysisId: a.id(), // link to a specific analysis
  sourceType: a.enum([
    'WEBSITE',
    'FINANCIAL',
    'NEWS',
    'MARKET_RESEARCH',
    'REGULATORY_FILING', // SEC EDGAR full-text search
    'DOMAIN_RECORD', // RDAP/WHOIS domain data
    'PATENT', // public patent search
  ]),
  url: a.url().required(),
  reliability: a.float(),
  content: a.json(),
  lastScraped: a.datetime(),
  createdAt: a.datetime(),
  updatedAt: a.datetime(),
}).secondaryIndexes((index) => [index('analysisId')]);
// GSI auto-named: dataSourcesByAnalysisId
```

#### ChatMessage Model

```typescript
// "Chat with the dossier" — one row per conversation turn (USER or
// ASSISTANT); a conversation is all messages sharing an analysisId.
ChatMessage: a.model({
  id: a.id(),
  analysisId: a.id().required(), // dossier this message belongs to
  companyId: a.id(),
  role: a.enum(['USER', 'ASSISTANT']),
  content: a.string().required(),
  citations: a.json(), // ASSISTANT: [{ sourceType, url, title, reliability }]
  ownerId: a.string().required(),
  createdAt: a.datetime(),
  updatedAt: a.datetime(),
}).secondaryIndexes((index) => [index('analysisId')]);
// GSI auto-named: chatMessagesByAnalysisId
```

#### Report Model

```typescript
Report: a.model({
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
});
```

#### UserProfile Model

```typescript
UserProfile: a.model({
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
});
```

### Custom Mutations

```typescript
// Kick off an analysis (wired to the analysis Lambda)
triggerAnalysis: a.mutation()
  .arguments({
    analysisId: a.string().required(),
    companyId: a.string().required(),
    companyName: a.string().required(),
    website: a.string().required(),
  })
  .returns(a.ref('Analysis'))
  .handler(a.handler.function(analysisFunction))
  .authorization((allow) => [allow.authenticated()]);

// Ask a grounded question about a completed dossier (wired to the chat Lambda).
// Persists both the USER question and ASSISTANT answer as ChatMessage rows.
chatWithDossier: a.mutation()
  .arguments({
    analysisId: a.string().required(),
    question: a.string().required(),
  })
  .returns(a.ref('ChatMessage'))
  .handler(a.handler.function(chatFunction))
  .authorization((allow) => [allow.authenticated()]);
```

## Data Relationships

```
UserProfile (1) ←→ (Many) Company        (via ownerId)
Company     (1) ←→ (Many) Analysis        (via companyId)
Company     (1) ←→ (Many) DataSource      (via companyId)
Analysis    (1) ←→ (Many) DataSource      (via analysisId, GSI)
Analysis    (1) ←→ (Many) ChatMessage     (via analysisId, GSI)
Analysis    (1) ←→ (Many) Report          (via analysisId)
```

### Access Patterns

1. **Dashboard**: list companies and recent analyses for the authenticated user
2. **Company analyses**: get all analyses for a specific company
3. **Analysis details**: get a complete analysis with JSON fields parsed
4. **Data sources for an analysis**: `Query` the `dataSourcesByAnalysisId` GSI
5. **Chat history for a dossier**: `Query` the `chatMessagesByAnalysisId` GSI

## DynamoDB Implementation Notes

- Complex fields (`insights`, `competitiveAnalysis`, `customerProfile`, `citations`, etc.) are stored as JSON strings and parsed on read.
- **Secondary indexes are queried, not scanned.** `DataSource` and `ChatMessage` both expose an `analysisId` GSI (`dataSourcesByAnalysisId` / `chatMessagesByAnalysisId`); the Lambdas use `QueryCommand` against these (with a `ScanCommand` fallback only if the query fails).
- IAM policies for the functions include each table's `/index/*` sub-resource so those index queries are authorized at runtime.

## Authorization Schema

### Cognito User Groups

```typescript
Groups: {
  Analysts: {
    permissions: ['create', 'read', 'update'],
    resources: ['Analysis', 'Company', 'DataSource', 'ChatMessage', 'Report']
  },
  Admins: {
    permissions: ['create', 'read', 'update', 'delete'],
    resources: ['*']
  }
}
```

### Typical Authorization Rules

```typescript
.authorization((allow) => [
  allow.owner().to(['create', 'read', 'update', 'delete']),
  allow.group('Analysts').to(['create', 'read', 'update']),
  allow.group('Admins').to(['create', 'read', 'update', 'delete']),
])
```

Notes:

- `DataSource` additionally allows `allow.authenticated().to(['read'])` so any signed-in user can read collected sources.
- `ChatMessage` grants owners `['create', 'read', 'delete']` (no update — messages are immutable turns).

## Data Validation

- **Company Name**: required, 1–100 characters
- **Website**: required, valid URL (http/https)
- **Analysis Type**: `QUICK`, `FULL`, or `COMPETITIVE`
- **Confidence Score**: integer 0–100
- **Email**: valid email format for user profiles
- **JSON fields**: must serialize/deserialize as valid JSON

This document reflects the current schema in `amplify/data/resource.ts`. When the schema changes, update this file in the same PR.
