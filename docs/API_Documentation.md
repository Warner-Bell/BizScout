# API Documentation - BizScout

**Status**: Active development
**Last Updated**: August 2026

## Overview

BizScout exposes a type-safe GraphQL API built on AWS Amplify Gen 2 (AppSync + DynamoDB), covering company/analysis CRUD, the two custom mutations that drive the AI features (`triggerAnalysis`, `chatWithDossier`), and real-time subscriptions on analysis updates.

The authoritative schema is `amplify/data/resource.ts`; this document mirrors it. See also [Schemas.md](Schemas.md) for the full model/field reference.

## GraphQL API Endpoint & Auth

- **Endpoint**: your deployment's AppSync GraphQL URL (in `amplify_outputs.json` after deploy — not hardcoded here).
- **Authentication**: AWS Cognito User Pool JWT (`defaultAuthorizationMode: 'userPool'`).
- **Authorization**: owner-based + Cognito group-based (`Analysts`, `Admins`).

```http
Authorization: Bearer <cognito-jwt>
```

### User Groups

- **Analysts**: create/read/update analyses, companies, data sources, chat messages
- **Admins**: full CRUD on all resources

## Core Data Models

> Full field lists and JSON-field structures are in [Schemas.md](Schemas.md). Summarized here for API convenience.

### Analysis

```graphql
type Analysis {
  id: ID!
  companyId: ID!
  status: AnalysisStatus!
  analysisType: AnalysisType!
  customerProfile: AWSJSON
  insights: AWSJSON
  competitiveAnalysis: AWSJSON
  riskAssessment: AWSJSON
  strategicRecommendations: AWSJSON
  confidenceScore: Int
  dataSourcesUsed: Int
  modelUsed: String
  ownerId: String!
  generatedAt: AWSDateTime!
  processingTime: Int
  tokenUsage: Int
  createdAt: AWSDateTime
  updatedAt: AWSDateTime
}

enum AnalysisStatus {
  PENDING
  COLLECTING_DATA
  ANALYZING
  PROCESSING
  COMPLETED
  FAILED
}

enum AnalysisType {
  QUICK
  FULL
  COMPETITIVE
}
```

### Company

```graphql
type Company {
  id: ID!
  name: String!
  website: AWSURL!
  headquarters: String
  industry: String
  sector: CompanySector
  size: CompanySize
  founded: String
  employeeCount: String
  revenue: String
  ownership: String
  tickerSymbol: String
  customerProfile: AWSJSON
  customers: String
  sizeDescription: String
  notableFacts: AWSJSON
  latestPressRelease: AWSJSON
  focusesOn: String
  strategicDetails: String
  businessPartners: AWSJSON
  contacts: AWSJSON
  ownerId: String!
  lastAnalyzed: AWSDateTime
  analysisCount: Int
  createdAt: AWSDateTime
  updatedAt: AWSDateTime
}

enum CompanySector {
  GOVTECH
  PUBLIC_SECTOR
  EDUCATION
  SOFTWARE
  HEALTHCARE
  FINANCIAL
  MANUFACTURING
  RETAIL
  OTHER
}

enum CompanySize {
  STARTUP
  SMB
  MIDMARKET
  ENTERPRISE
}
```

### DataSource

```graphql
type DataSource {
  id: ID!
  companyId: ID!
  analysisId: ID
  sourceType: DataSourceType!
  url: AWSURL!
  reliability: Float
  content: AWSJSON
  lastScraped: AWSDateTime
  createdAt: AWSDateTime
  updatedAt: AWSDateTime
}

enum DataSourceType {
  WEBSITE
  FINANCIAL
  NEWS
  MARKET_RESEARCH
  REGULATORY_FILING # SEC EDGAR
  DOMAIN_RECORD # RDAP/WHOIS
  PATENT # public patent search
}
```

Query a specific analysis's sources via the auto-generated `listDataSourceByAnalysisId` (backed by the `dataSourcesByAnalysisId` GSI).

### ChatMessage

```graphql
type ChatMessage {
  id: ID!
  analysisId: ID!
  companyId: ID
  role: ChatRole! # USER | ASSISTANT
  content: String!
  citations: AWSJSON # ASSISTANT: [{ sourceType, url, title, reliability }]
  ownerId: String!
  createdAt: AWSDateTime
  updatedAt: AWSDateTime
}

enum ChatRole {
  USER
  ASSISTANT
}
```

Query a dossier's conversation via the auto-generated `listChatMessageByAnalysisId` (backed by the `chatMessagesByAnalysisId` GSI).

## Mutations

### triggerAnalysis

Kick off a new analysis. Invokes the analysis Lambda, which collects public-source data and generates the structured report.

```graphql
mutation TriggerAnalysis(
  $analysisId: String!
  $companyId: String!
  $companyName: String!
  $website: String!
) {
  triggerAnalysis(
    analysisId: $analysisId
    companyId: $companyId
    companyName: $companyName
    website: $website
  ) {
    id
    status
    analysisType
    confidenceScore
    ownerId
    generatedAt
  }
}
```

### chatWithDossier

Ask a grounded question about a completed analysis. The chat Lambda answers **only** from that dossier's report + collected sources (with citations), persists both the user question and the assistant answer as `ChatMessage` rows, and returns the assistant message.

```graphql
mutation ChatWithDossier($analysisId: String!, $question: String!) {
  chatWithDossier(analysisId: $analysisId, question: $question) {
    id
    analysisId
    role
    content
    citations
    createdAt
  }
}
```

**Response example**:

```json
{
  "data": {
    "chatWithDossier": {
      "id": "b1f2…",
      "analysisId": "a8e5fc06-…",
      "role": "ASSISTANT",
      "content": "According to the company's website, it serves mid-market SaaS teams… The dossier doesn't contain revenue figures.",
      "citations": "[{\"sourceType\":\"WEBSITE\",\"url\":\"https://example.com/about\",\"title\":\"About\",\"reliability\":0.9}]",
      "createdAt": "2026-08-30T19:26:47.619Z"
    }
  }
}
```

## Queries (auto-generated by Amplify Data)

Standard model queries are generated for each model (`get*`, `list*`, and `listXByAnalysisId` for models with an `analysisId` GSI). Example:

```graphql
query ListAnalyses(
  $filter: ModelAnalysisFilterInput
  $limit: Int
  $nextToken: String
) {
  listAnalyses(filter: $filter, limit: $limit, nextToken: $nextToken) {
    items {
      id
      companyId
      status
      analysisType
      insights
      competitiveAnalysis
      riskAssessment
      strategicRecommendations
      confidenceScore
      ownerId
      generatedAt
    }
    nextToken
  }
}
```

Chat history for a dossier:

```graphql
query ListChatByAnalysis($analysisId: ID!) {
  listChatMessageByAnalysisId(analysisId: $analysisId) {
    items {
      id
      role
      content
      citations
      createdAt
    }
    nextToken
  }
}
```

## Subscriptions

Amplify generates `onCreate*`, `onUpdate*`, `onDelete*` subscriptions per model. The frontend uses a real subscription on `Analysis` (via the Data client's `observeQuery`, filtered to a specific analysis id) to reflect status transitions (PROCESSING → COMPLETED/FAILED) live — this is a genuine AppSync subscription, not client-side polling.

```graphql
subscription OnUpdateAnalysis {
  onUpdateAnalysis {
    id
    status
    confidenceScore
    updatedAt
  }
}
```

## JSON Field Handling

Complex fields use the `AWSJSON` scalar. The Lambda serializes with `JSON.stringify()`; the frontend parses with `parseJsonFieldSafe()` / `parseJsonField()` (see `src/utils/jsonParser.ts`), which tolerate both already-parsed objects and JSON strings and fail soft to `{}` on malformed input.

## Error Handling

Standard GraphQL error envelope:

```json
{
  "errors": [
    {
      "message": "Not Authorized to access chatWithDossier on type Mutation",
      "path": ["chatWithDossier"],
      "extensions": { "code": "Unauthorized" }
    }
  ],
  "data": null
}
```

The chat Lambda additionally fails soft: if Bedrock errors, it returns a friendly assistant message (`"Sorry — I ran into a problem…"`) rather than surfacing a hard GraphQL error, so the UI can render it inline.

## Notes

- Timeouts: the analysis Lambda has a 15-minute timeout (comprehensive collection + generation); the chat Lambda has a 120-second timeout (fast Q&A).
- Rate/throughput limits are governed by Bedrock model quotas and DynamoDB on-demand capacity, plus the in-Lambda throttling-protection wrapper (circuit breaker + backoff) — there is no separate app-level rate limiter.
