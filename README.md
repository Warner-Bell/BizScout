# BizScout

**Grounded, public-source company intelligence on AWS Amplify Gen 2 + Amazon Bedrock**

[![Version](https://img.shields.io/badge/version-2.6.0-blue.svg)](docs/Changelog.md)
[![Status](https://img.shields.io/badge/status-prototype-yellow.svg)](#status-and-production-notes)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Give BizScout a company name and website. It collects what is publicly knowable about that company (its own site, SEC filings, domain records, patents, Wikipedia, careers page, optional web search), asks a Claude model on Bedrock to synthesize a structured dossier, validates the output against the sources it was given, and then lets you ask follow-up questions that are answered only from those sources.

No paid data brokers, no signup-gated APIs. Every connector is free and publicly reachable; the one optional paid-tier connector (Google Custom Search) degrades gracefully when absent.

---

## The problem

"Tell me about company X" is a question every analyst, seller, investor, and vendor-risk reviewer asks constantly, and the usual answers are either expensive (data brokers), shallow (a search page), or unreliable (an LLM answering from memory and inventing an executive or a revenue figure).

The failure mode that matters most is the last one. A general-purpose model asked about a mid-size private company will confidently produce names, numbers, and contact details that do not exist. For due diligence, that is worse than no answer.

## The core idea

Treat the model as a **synthesizer of evidence it is handed**, never as a source. The architecture enforces that in four places:

1. **Collect first, then reason.** A dedicated collector fans out to public sources in parallel and persists every item it finds as a `DataSource` record before any model call happens.
2. **Filter by scope before prompting.** Collected sources are domain-matched to the target company so a similarly named company's pages never reach the prompt (the `acme.com` vs `acmesolutions.com` problem).
3. **Constrain the generation.** The prompt forbids fabricating names, emails, phone numbers, or figures that are not in the sources, requires estimates to be labeled as estimates, and asks for a per-section confidence score.
4. **Validate after generation.** A post-pass checks the report against the sources (unsourced contacts, off-domain citations, emails that appear in no source) and logs anything suspicious.

The same discipline carries into **Chat with the Dossier**: answers are generated only from the stored analysis and its `DataSource` records, every answer cites which sources support it, and when the answer is not in the sources the assistant says so.

---

## Architecture

```mermaid
flowchart LR
    subgraph Client
        UI[React + Vite SPA]
    end

    subgraph Amplify["AWS Amplify Gen 2 (CDK under the hood)"]
        Auth[Amazon Cognito]
        API[AWS AppSync GraphQL]
        DB[(DynamoDB<br/>Company, DataSource,<br/>Analysis, Report,<br/>ChatMessage, UserProfile)]
        S3[(S3 bucket)]

        subgraph Lambdas["Lambda (Node.js 22)"]
            AN[analysis<br/>orchestrate + synthesize + validate]
            DC[data-collector<br/>parallel public-source fan-out]
            DS[data-scraper<br/>async page scraping]
            CH[chat<br/>grounded Q&A]
        end
    end

    subgraph Bedrock["Amazon Bedrock"]
        CL[Claude via inference profile<br/>primary + fallback model]
    end

    subgraph Public["Public sources (free)"]
        WEB[Company website<br/>robots.txt respected]
        SEC[SEC EDGAR full-text]
        RDAP[RDAP domain records]
        PAT[Patent search]
        WIKI[Wikipedia]
        JOBS[Careers page]
        GCS[Google Custom Search<br/>optional]
    end

    UI -->|Cognito JWT| API
    API -->|triggerAnalysis mutation| AN
    API -->|chatWithDossier mutation| CH
    AN -->|invoke| DC
    DC --> WEB & SEC & RDAP & PAT & WIKI & JOBS & GCS
    DC -->|invoke per URL| DS
    DC --> DB
    DS --> DB
    AN -->|sources in, report out| CL
    AN --> DB
    CH -->|analysis + sources| CL
    CH --> DB
    UI -->|GraphQL subscriptions| API
    Auth -.-> API
    AN -.-> S3
```

### Request flow

1. An authenticated user submits a company name and website. The SPA calls the `triggerAnalysis` GraphQL mutation and subscribes to status updates on the `Analysis` record.
2. The **analysis** Lambda creates the `Analysis` row, then invokes **data-collector** synchronously.
3. **data-collector** runs the connectors with `Promise.allSettled` so one failing source cannot sink the run. It checks `robots.txt` before crawling, writes each result as a `DataSource` row, and invokes **data-scraper** asynchronously for pages whose full text is needed.
4. **analysis** loads the `DataSource` rows, applies domain filtering, builds the structured prompt, calls Bedrock (primary model with automatic fallback and throttling protection), validates the response, and writes the report.
5. The SPA renders the dossier as it completes. Follow-up questions go through `chatWithDossier`, which the **chat** Lambda answers from the stored analysis and sources, persisting the conversation as `ChatMessage` rows.

### Why this is a reusable pattern

Strip the company-intelligence domain away and what remains is a general recipe for **evidence-grounded generation on AWS**:

- **Collector / synthesizer split.** Keep retrieval and generation in separate functions with a durable store between them. You can re-run synthesis against the same evidence, audit exactly what the model saw, and swap models without re-collecting.
- **Scope filter between retrieval and prompt.** Entity disambiguation belongs before the model, not in the prompt.
- **Validate the output against the inputs.** A cheap deterministic pass catches the most damaging class of hallucination (invented people and contact details) without another model call.
- **Grounded chat over a frozen corpus.** Chat reads from the stored analysis and sources, so it cannot drift beyond what the report itself was built on.
- **Degrade, do not fail.** Optional connectors are optional at runtime, not just at configuration time.

The hallucination defenses here are **mitigations, not guarantees**. Validation currently flags and logs suspected fabrications; it does not yet block them from the saved report. Treat generated content as a strong first draft that points you at sources, not as a verified record.

---

## Stack

| Layer          | Technology                                                                            |
| -------------- | ------------------------------------------------------------------------------------- |
| Frontend       | React 18, TypeScript, Vite, Tailwind CSS                                              |
| API            | AWS AppSync (GraphQL) with real-time subscriptions                                    |
| Auth           | Amazon Cognito user pools                                                             |
| Compute        | AWS Lambda, Node.js 22 (four functions)                                               |
| Data           | Amazon DynamoDB (six models), Amazon S3                                               |
| AI             | Amazon Bedrock, Claude via cross-region inference profiles                            |
| Infrastructure | AWS Amplify Gen 2 (TypeScript backend definition, CDK underneath)                     |
| Quality gates  | ESLint, Prettier, TypeScript strict, Node test runner, yamllint, ruff, GitHub Actions |

---

## Setup and run

### Prerequisites

- An AWS account with access to Amplify, Lambda, DynamoDB, AppSync, Cognito, S3, and **Bedrock with the Claude models enabled** (Bedrock console, Model access)
- Node.js 22 and npm (Node.js 20 reached end-of-life on 2026-04-30)
- AWS CLI configured (`aws sts get-caller-identity` should succeed)
- Git

Optional: a Google Cloud project if you want the Google Custom Search connector (free tier, 100 queries/day). Everything else runs without it.

### 1. Clone and install

```bash
git clone https://github.com/Tech-Star1/BizScout.git
cd BizScout
npm install
```

### 2. Verify locally (no AWS resources created)

```bash
npm run lint
npm run type-check
npm test
npm run build
```

### 3. Deploy

BizScout deploys as a **GitHub-connected Amplify Gen 2 app**: Amplify builds the backend (`npx ampx pipeline-deploy`) and the frontend on every push to the connected branch. The scripts automate the pieces around that.

```bash
npm run setup            # checks prerequisites and creates .env from .env.example
npm run create-repo      # (needs GITHUB_TOKEN) creates your GitHub repo and pushes; or push to your own repo manually
npm run create-amplify   # (needs GITHUB_TOKEN) creates the Amplify app connected to that repo; or do it in the Amplify console
npm run update-config    # records the Amplify app id in config/deployment.json
npm run deploy           # lint gate, commit, push to the connected branch, wait for the Amplify build, verify resources
```

When the build finishes, open `https://<branch>.<app-id>.amplifyapp.com`, sign up (Cognito email sign-up), and run an analysis against any company with a public website.

Step-by-step with screenshots-level detail, including the manual console path for each step: [`docs/DEPLOYMENT_QUICK_START.md`](docs/DEPLOYMENT_QUICK_START.md) and [`docs/AMPLIFY_SETUP_GUIDE.md`](docs/AMPLIFY_SETUP_GUIDE.md).

### 4. (Optional) Enable Google Custom Search

```bash
aws amplify update-app \
  --app-id YOUR_APP_ID \
  --environment-variables GOOGLE_SEARCH_API_KEY=your_key,GOOGLE_SEARCH_ENGINE_ID=your_id
```

### Configuration

Copy `.env.example` to `.env` for local development. Production values belong in Amplify Console environment variables, never in the repo.

```bash
BEDROCK_REGION=us-east-1
BEDROCK_MODEL_ID=us.anthropic.claude-sonnet-4-6
BEDROCK_FALLBACK_MODEL_ID=us.anthropic.claude-haiku-4-5-20251001-v1:0
MAX_PAGES=15
RATE_LIMIT_MS=10000
GOOGLE_SEARCH_API_KEY=            # optional
GOOGLE_SEARCH_ENGINE_ID=          # optional
SEC_EDGAR_CONTACT_EMAIL=          # SEC fair-access courtesy, not an API key
```

Bedrock model IDs must be **inference profile IDs** (the `us.` prefix). Direct model IDs fail with `ValidationException` for on-demand throughput.

### Tear down

```bash
npm run teardown
```

`npm run teardown` is the pair to `npm run deploy`: it deletes the Amplify app, its `amplify-<appId>-*` stacks, and the tables, buckets, user pools and log groups those stacks retain, found by stack membership for this app id only (other Amplify apps in the account are not touched), then sweeps and exits non-zero if anything is left. It has not yet been run end to end against a live deployment, so treat the first run as its test. For a local Amplify sandbox, use `npx ampx sandbox delete` instead, which is scoped to the sandbox stack.

---

## Status and production notes

BizScout is a working **prototype / reference architecture**. It deploys and runs end to end, has unit tests and a CI lint/type/test gate, and has had a security review pass (SSRF guards on outbound fetches, ownership checks on every record access, prompt-injection hardening on user-supplied text). It is not a hardened multi-tenant SaaS.

Taking it to production would require, at minimum:

- **Blocking, not just logging, failed validations** so a flagged fabrication never reaches a saved report
- **Rate limiting and per-user quotas** on `triggerAnalysis` (each run is a 15-minute Lambda budget and a Bedrock bill)
- **Secrets in AWS Secrets Manager or Parameter Store** rather than Amplify environment variables
- **Dead-letter queues and retries** on the collector-to-scraper invocation path
- **A data retention policy** for collected sources and chat history
- **WAF in front of AppSync** and CloudWatch alarms on throttling, error rate, and Bedrock quota

### Verified

Last verified 2026-11-08 in AWS `us-east-1` on Node.js 22 (npm 11), from a fresh clone:

- **Local gate** (no AWS resources): `npm install`, `npm run lint`, `npm run type-check`, `npm test` (34 tests pass), and `npm run build` all pass.
- **Backend deploy**: deployed end to end with an isolated Amplify sandbox (`npx ampx sandbox --once`). All CloudFormation stacks reached `CREATE_COMPLETE`; the four Node.js 22 Lambdas, six DynamoDB tables (Company, DataSource, Analysis, Report, ChatMessage, UserProfile), Cognito user pool, AppSync API, and S3 bucket provisioned. The documented GitHub-connected path (`npm run create-amplify` / `npm run deploy`) was not exercised here because it pushes to and connects a GitHub repository; the sandbox runs the same `ampx` backend deployment that `amplify.yml` runs in CI.
- **App exercise**: signed in through the Cognito-backed UI, ran a live analysis of a well-known public company, and confirmed the dossier was built from real public sources (company website, SEC EDGAR, RDAP, Wikipedia, public patents) and synthesized by the Bedrock model, with status updates delivered live over GraphQL subscriptions. Grounded "Chat with the Dossier" returned source-cited answers.
- **Models**: the primary and fallback Claude inference-profile IDs were updated to current models after the previously shipped versions reached Bedrock end-of-life (see the Changelog).
- Not run: the optional Google Custom Search connector (no key configured, so news sources are absent and confidence is correspondingly lower) and the GitHub-connected hosted deployment.

---

## Repository layout

```
amplify/                 Amplify Gen 2 backend (TypeScript)
  auth/                  Cognito user pool
  data/                  GraphQL schema: Company, DataSource, Analysis, Report, ChatMessage, UserProfile
  storage/               S3 bucket
  functions/
    analysis/            Orchestration, prompt construction, Bedrock call, validation, throttling protection
    data-collector/      Parallel connectors: website, SEC EDGAR, RDAP, patents, Wikipedia, careers, Google CSE
    data-scraper/        Async page scraping (robots.txt aware)
    chat/                Grounded Q&A over a completed dossier
    shared/              Cross-function utilities
src/                     React frontend (components, hooks, pages, types, utils)
scripts/                 setup, deploy, teardown, verify, test helpers (see scripts/README.md)
docs/                    PRD, architecture, schemas, API reference, deployment guides, changelog
config/                  deployment.json.template (copied by `npm run setup`)
.github/workflows/       Lint / type-check / test gate
```

---

## Documentation

- [Product Requirements](docs/PRD.md)
- [Backend Architecture](docs/Backend.md)
- [Frontend Architecture](docs/Frontend.md)
- [Data Schemas](docs/Schemas.md)
- [API Reference](docs/API_Documentation.md)
- [Deployment Quick Start](docs/DEPLOYMENT_QUICK_START.md)
- [Amplify CI/CD Setup](docs/AMPLIFY_SETUP_GUIDE.md)
- [Technology Stack](docs/Techstack.md)
- [Changelog](docs/Changelog.md)

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Run `npm run lint:all`, `npm run type-check`, and `npm test` before opening a pull request.

## License

Apache License 2.0. See [LICENSE](LICENSE).

Third-party: AWS SDK (Apache-2.0), React (MIT). Anthropic Claude usage is subject to Amazon Bedrock terms. Google Custom Search is subject to Google Cloud terms and is an optional connector.
