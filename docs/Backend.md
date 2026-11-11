# Backend Architecture — BizScout

**Status**: Active development
**Last Updated**: August 2026

## Architecture Overview

The backend is built on AWS serverless architecture using Amplify Gen 2. A three-Lambda pipeline (analysis → data-collector → data-scraper) collects publicly available data on a company and synthesizes it into a structured report via Amazon Bedrock.

**Core philosophy**: serverless-first, AI-powered synthesis, public-source data collection only — no paid data broker integrations required for core functionality.

## System Architecture

### High-Level Data Flow

```
User Input → GraphQL Mutation → Analysis Lambda → Data Collector Lambda → Public Sources
                                       ↓                    ↓
                                  Amazon Bedrock       DynamoDB (DataSource)
                                       ↓
                                  DynamoDB (Analysis) → GraphQL → Frontend
```

### Pipeline

1. **Input**: company name + website submitted via the `triggerAnalysis` GraphQL mutation
2. **Data Collection**: the analysis Lambda synchronously invokes the data-collector Lambda, which runs multiple public-source collectors in parallel (`Promise.allSettled`)
3. **AI Processing**: collected sources are filtered (domain match) and passed to Amazon Bedrock for synthesis into a structured report
4. **Validation**: the generated report is checked for likely hallucinations (see [Data Quality](#data-quality--hallucination-guardrails)) — currently logged, not auto-corrected
5. **Storage**: result is written to the `Analysis` DynamoDB table
6. **Display**: frontend polls/queries via GraphQL for status and results

## Core Services

### 1. Authentication & Authorization

**Service**: AWS Cognito User Pool

```typescript
// User Groups and Permissions
Groups: {
  Admins:   ['create', 'read', 'update', 'delete'],
  Analysts: ['create', 'read', 'update'],
}
```

### 2. Analysis Processing Engine

**Function**: `amplify/functions/analysis/handler.ts`
**Timeout**: 15 minutes (900 seconds)
**Memory**: 1024 MB

**Processing Workflow**:

1. Input validation (company name, website URL)
2. Multi-source public data collection (delegated to data-collector Lambda)
3. AI processing via Amazon Bedrock
4. Result serialization (`JSON.stringify()` for structured fields) and DynamoDB write
5. Status update visible to the frontend via GraphQL

### 3. Data Collection Service

**Function**: `amplify/functions/data-collector/handler.ts`
**Purpose**: parallel collection from all currently-supported public sources

**Current sources** (all free, no signup required to function — Google Search is optional and degrades gracefully without a key):

- **Website crawl**: ethical, robots.txt-respecting multi-page scrape with intelligent navigation discovery (about/products/pricing/leadership/news pages)
- **Google Custom Search** (optional): recent news, press, and company mentions — free tier, 100 queries/day; the collector no-ops this source cleanly if no API key is configured
- **Wikipedia**: company/industry background
- **SEC EDGAR full-text search** (`secEdgar.ts`): US public filings (10-K, 10-Q, 8-K, S-1, DEF 14A) mentioning the company, filtered to the registrant's own filings. Keyless; SEC asks for a real contact email in the `User-Agent` header as a fair-access courtesy (set via `SEC_EDGAR_CONTACT_EMAIL`), not an API key.
- **RDAP domain record** (`domainRecord.ts`): registration date, registrar, and nameservers for the company's own domain via the `rdap.org` bootstrap service — the modern, structured-JSON successor to WHOIS.
- **Public patent search** (`patentSearch.ts`): recent patents assigned to the company, via Google Patents' public search endpoint, as an innovation/IP signal.
- **Careers page signal** (`careersSignal.ts`): a coarse hiring/tech-stack signal scraped from the company's own public careers page, subject to the same robots.txt and rate-limit rules as the main crawler.

All of the above are free and require no signup to function; Google Custom Search is the only one that needs credentials, and it's optional.

**Reliability Scoring**:

```typescript
interface DataSource {
  sourceType: 'WEBSITE' | 'FINANCIAL' | 'NEWS' | 'MARKET_RESEARCH';
  reliability: number; // 0.0 to 1.0 confidence score
  content: Record<string, unknown>;
  lastScraped: string;
}
```

### 3b. Dossier Chat Service

**Function**: `amplify/functions/chat/handler.ts`
**Timeout**: 120 seconds
**Memory**: 512 MB
**Purpose**: grounded, citation-backed Q&A over a completed analysis.

Flow: the `chatWithDossier` GraphQL mutation invokes this Lambda with an `analysisId` + `question`. It loads the analysis (structured report) and its collected `DataSource` rows (via the `dataSourcesByAnalysisId` GSI), loads recent prior turns (via the `chatMessagesByAnalysisId` GSI), builds a strictly-grounded prompt (`promptBuilder.ts`, unit-tested), calls Bedrock through the shared `throttlingProtection` wrapper, and persists both the user question and assistant answer as `ChatMessage` rows. The prompt forbids outside knowledge, requires source citations, and instructs the model to say the dossier doesn't cover something rather than fabricate.

### 4. AI Integration Layer

**Service**: Amazon Bedrock
**Model**: Claude (Sonnet), with regional fallback to an older Claude version if the primary is unavailable
**Retry Strategy**: exponential backoff for throttling resilience

**CRITICAL**: Bedrock must be called with inference profile IDs (prefix `us.`), not direct model IDs — direct model IDs fail with `ValidationException` for on-demand throughput.

**Response Processing**:

- JSON extraction from the model's text response
- Confidence score calculation based on source quality/completeness/freshness
- Hallucination checks (logged; see below)

### 5. Data Persistence Layer

**Service**: Amazon DynamoDB
**Tables**: `Company`, `Analysis`, `DataSource`, `UserProfile`, `Report`, `ChatMessage`

**Analysis Table (key fields)**:

```typescript
{
  id: string;
  companyId: string;
  status: 'PENDING' |
    'COLLECTING_DATA' |
    'ANALYZING' |
    'PROCESSING' |
    'COMPLETED' |
    'FAILED';
  analysisType: 'QUICK' | 'FULL';
  insights: string; // JSON serialized
  competitiveAnalysis: string; // JSON serialized
  riskAssessment: string; // JSON serialized
  confidenceScore: number; // 0-100
  ownerId: string; // owning user/analyst
  generatedAt: string;
  processingTime: number;
  tokenUsage: number;
}
```

### 6. API Layer

**Service**: AWS AppSync (GraphQL), schema auto-generated from Amplify data models.

```graphql
mutation TriggerAnalysis(
  $companyName: String!
  $website: String!
  $analysisType: String
) {
  triggerAnalysis(
    companyName: $companyName
    website: $website
    analysisType: $analysisType
  ) {
    id
    status
  }
}

query GetAnalysis($id: ID!) {
  getAnalysis(id: $id) {
    id
    insights
    competitiveAnalysis
    riskAssessment
    status
    confidenceScore
  }
}
```

## Security Architecture

### Data Protection

- Encryption at rest (DynamoDB, S3) and in transit (TLS 1.2+)
- Cognito authentication with role-based permissions (Admin / Analyst)
- CloudTrail audit logging

## Data Quality & Hallucination Guardrails

**Layers currently in place**:

1. **Domain filtering** — pre-filters collected sources by domain match against the target company's website before they reach the model, to reduce cross-company mixups
2. **Prompt-level rules** — the model is instructed never to fabricate contact information and to return empty arrays rather than guess
3. **Metric transparency instructions** — the model is instructed to label estimated figures distinctly from sourced figures
4. **Post-generation validation** — `validateAnalysisForHallucinations()` checks for unsourced contacts, majority off-domain sources, and invented emails

**Honest limitation**: validation currently only logs warnings (`HALLUCINATION_DETECTED` events in CloudWatch) — it does not strip or block suspect content from the saved report. This is tracked as a Phase 3 hardening item, not treated as solved.

## Known Technical Debt (tracked, not yet fixed)

- `data-collector`/`data-scraper` and `analysis` handlers query the `DataSource` table via full `Scan` with a filter expression rather than using the existing `analysisId` secondary index — works, but wasteful at scale
- Duplicate confidence-scoring logic exists in both `confidenceScoring.ts` (unused) and inline in `analysis/handler.ts`
- No automated test coverage yet despite Jest being configured in `package.json`
- Fallback IDs use `Date.now()`-based strings rather than proper UUIDs

These are being worked through methodically rather than all at once — see [PRD.md](PRD.md#phase-3-platform-hardening-in-progress) and the [Changelog](Changelog.md) for status.

## Deployment Architecture

**Framework**: AWS Amplify Gen 2 with CDK
**Configuration**: `amplify/backend.ts`

```typescript
export const backend = defineBackend({
  auth,
  data,
  storage,
  analysisFunction,
  dataCollectorFunction,
  dataScraperFunction,
});
```

### CI/CD Pipeline

1. Linting and TypeScript compilation checks
2. (Planned) automated test run
3. Deployment via Amplify on push
4. Post-deployment verification script (`scripts/verify-deployment.sh`)

## Scalability Considerations

- Serverless auto-scaling for Lambda and DynamoDB (on-demand billing)
- Bedrock request quotas may require an increase for high analysis volume
- Public source rate limits (e.g., robots.txt-respected crawl delays) are the practical throughput ceiling per analysis, not the AWS infrastructure itself
