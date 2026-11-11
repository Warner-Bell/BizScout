# Product Requirements Document — BizScout

**Status**: Active development
**Last Updated**: August 2026

## Executive Summary

BizScout is an AI-powered company intelligence platform. Given a company name and website, it collects publicly available information about that company — from its own site, public search results, and public records — and synthesizes it into a structured intelligence report: business overview, competitive landscape, risk assessment, and strategic recommendations.

It is built for anyone who needs a fast, structured first-pass understanding of a company using only free, publicly accessible sources: no paid data broker subscriptions, no data-sharing agreements, no gated APIs required to get a useful result.

**Mission Statement**: "Know any company as well as its own insiders do — using only what's already public."

## Product Overview

### Core Value Proposition

- **Speed**: turns hours of manual company research into a single report generated in minutes
- **Breadth**: pulls from multiple independent public sources rather than a single search result
- **Structure**: consistent report format (overview, competitive landscape, risk, recommendations) regardless of company or industry
- **Transparency**: distinguishes sourced facts from AI-inferred/estimated content, and attributes facts to their source where possible
- **No vendor lock-in on data**: every current data source is free and public; nothing requires a paid subscription to function

### Target Users

- **Business development / partnerships teams** vetting a prospective partner or customer
- **Investors / M&A analysts** doing first-pass screening before formal diligence
- **Competitive intelligence teams** tracking competitor positioning and moves
- **Vendor risk / procurement teams** doing a public-record sanity check before onboarding a vendor
- **Sales teams** preparing for a call with a prospect

## Business Objectives

### Primary Goals

1. Provide a fast, structured, source-attributed intelligence report on any company from public data alone
2. Minimize AI hallucination in a domain where factual accuracy matters (contacts, financials, ownership)
3. Support broadening data coverage over time without requiring paid APIs or credentials
4. Keep the platform usable by a single analyst or a small team, not just a large enterprise deployment

### Success Metrics

- **Analysis completion rate**: high reliability, clear failure states when it can't complete
- **Source diversity**: reports should draw from multiple source types (website, search, public records), not just one
- **Time to report**: single-digit minutes for a full analysis
- **Confidence transparency**: every report clearly indicates sourced vs. estimated content

## Feature Requirements

### Phase 1: Core Analysis Engine (current)

#### 1.1 Company Analysis Workflow

- **Input**: company name and website URL
- **Processing**: multi-source public data collection, then AI synthesis
- **Output**: structured intelligence report
- **Analysis types**: QUICK (essential insights, faster) and FULL (comprehensive, including competitive/risk detail)

#### 1.2 AI-Powered Analysis

- Amazon Bedrock (Claude) for report generation
- Domain-filtering and post-generation validation as hallucination guardrails (see [Known Limitations](#known-limitations))
- Confidence scoring based on source quality, completeness, and freshness

#### 1.2b Chat with the Dossier

- Conversational Q&A over a completed analysis and its collected public sources
- **Strictly grounded**: the chat Lambda answers only from the retrieved dossier + sources, cites them, and admits when the answer isn't present rather than fabricating — a deliberately low-hallucination surface
- Persisted per-dossier conversation history (`ChatMessage` model)
- Suggested starter questions in the UI

#### 1.3 Authentication & Authorization

- Cognito-backed user accounts
- Two roles: **Admin** (full access, user management) and **Analyst** (create/read/update analyses)

#### 1.4 Data Storage

- DynamoDB for structured data (companies, analyses, collected sources, reports)
- GraphQL API for typed, real-time-capable data access

### Phase 2: Expanded Public Data Sources ✅ COMPLETE

Broadened recon coverage using only free, keyless, publicly accessible sources:

- **Public filings** — SEC EDGAR full-text search (`secEdgar.ts`) for US-listed/reporting companies. Correctly returns zero results for private/non-US companies rather than erroring.
- **Domain/technical footprint** — RDAP domain record lookups (`domainRecord.ts`, the modern successor to WHOIS) for registration date, registrar, and nameserver infrastructure signals.
- **Patent activity** — public patent search (`patentSearch.ts`, via Google Patents' public search) as an innovation/IP signal.
- **Hiring signals** — public careers-page scraping (`careersSignal.ts`) as a coarse proxy for growth areas and technology stack.

Each of these is additive and degrades gracefully: the platform continues to produce a useful report even when some or all of these sources are unavailable for a given company (e.g. a private company will have zero SEC filings — this is expected, not an error).

**Note on stability**: SEC EDGAR and RDAP are formal, documented public APIs. The patent search connector uses an unofficial public endpoint (Google Patents) since the official USPTO PatentsView API now requires registration; if that endpoint changes, the connector simply returns zero results like any other unavailable source.

### Phase 3: Platform Hardening (in progress)

- Replace simulated/mock functionality with real implementations (see [Known Limitations](#known-limitations))
- Query efficiency fixes (use existing indexes rather than full table scans)
- Automated test coverage for core logic (confidence scoring, validation, data parsing)
- Remove duplicated logic between modules

### Phase 4: Future Enhancements (not yet started)

- Interactive assistant for follow-up questions about a generated report
- Historical trend tracking across repeated analyses of the same company
- Exportable, templated executive reports
- Team collaboration on shared analyses

## Technical Architecture

- **Frontend**: React 18 + TypeScript + Tailwind CSS
- **Backend**: AWS Lambda (Node.js 22) + AppSync GraphQL + DynamoDB
- **AI/ML**: Amazon Bedrock (Claude, with regional fallback)
- **Infrastructure**: AWS Amplify Gen 2 + CloudFormation
- **Security**: Cognito + IAM + KMS encryption at rest

## Known Limitations

Documented plainly rather than glossed over, since these directly affect how much a report should be trusted as-is:

- **Hallucination validation is detection-only.** The pipeline flags likely fabrications (unsourced contacts, off-domain sources, invented emails) in logs, but does not yet strip them from the saved report automatically. Treat generated reports as a strong first draft requiring human review, not verified fact.
- **No automated test coverage yet.** Core logic (confidence scoring, validation, parsing) is not currently covered by tests; this is being addressed in Phase 3.
- **Some data-source lookups use full table scans instead of the available index**, which will become a performance/cost concern at scale; tracked for Phase 3.

## Non-Functional Requirements

### Usability

- Minimal learning curve: company name + website in, structured report out
- Responsive design, WCAG 2.1 AA accessibility target
- Clear, actionable error messages

### Reliability

- Graceful degradation when any single data source is unavailable
- Analyses should not get permanently stuck in a processing state without a visible failure signal

### Scalability

- Serverless, on-demand scaling
- Cost-aware: avoid unnecessary scans/queries as data volume grows

## Constraints and Assumptions

### Technical Constraints

- Lambda timeout: 15-minute maximum per analysis
- Bedrock model availability and rate limits
- Public sources may block, rate-limit, or change structure without notice — collection logic must degrade gracefully, not fail hard

### Business Constraints

- No paid data source subscriptions or gated API keys required for core functionality
- Cost-effective, pay-per-use infrastructure

### Assumptions

- Sufficient public information exists for most target companies to produce a meaningful report
- Users understand that report quality depends on how much a given company has publicly available
