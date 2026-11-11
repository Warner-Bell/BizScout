import { randomUUID } from 'node:crypto';
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  invokeBedrockWithProtections,
  getCircuitBreakerState,
  categorizeError,
} from './throttlingProtection.js';
import { calculateEnhancedConfidenceScore } from './confidenceScoring.js';
import { extractDomain, shouldKeepSourceForDomain } from './domainUtils.js';
import {
  assertSafePublicUrl,
  safeFetchFollowingRedirects,
} from '../shared/urlSafety.js';
import {
  sanitizeForPrompt,
  sanitizeForPromptAttribute,
} from '../shared/promptSafety.js';

/**
 * Thrown when the caller fails the ownership check. Distinguished from
 * ordinary processing errors so the outer catch can skip writing a FAILED
 * status to a record the caller isn't authorized to touch at all — writing
 * anything (even a status update) on a rejected authorization is itself a
 * vulnerability, since it lets a rejected caller vandalize another
 * tenant's record.
 */
class AuthorizationError extends Error {}

/**
 * A data source row as read back from DynamoDB for analysis. `content` may be
 * a parsed object or a JSON string; `scrapedContent` is an optional JSON
 * string added later by the async scraper Lambda.
 */
interface AnalysisDataSource {
  sourceType: string;
  content: unknown;
  reliability?: number;
  url?: string;
  timestamp?: string;
  scrapedContent?: string;
  [key: string]: unknown;
}

/** Minimal shape of the parsed AI analysis result used by validation. */
interface AnalysisResultShape {
  customerProfile?: {
    contacts?: {
      executives?: Array<{ email?: string; [key: string]: unknown }>;
      teams?: Record<string, unknown>;
    };
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

/**
 * Enhanced Company Analysis Handler
 * Multi-source data integration with competitive intelligence and risk assessment
 */

// Model configuration with fallback - using inference profiles for cross-region routing
// Inference-profile IDs. Constant names retained for a minimal diff; the
// values were updated 2026-11 for currency. The previous Claude Sonnet 4
// (20250514) and Claude 3.5 Sonnet v2 (20241022) model versions reached
// Amazon Bedrock end-of-life and now return ResourceNotFoundException.
const SONNET_4_MODEL_ID = 'us.anthropic.claude-sonnet-4-6';
const SONNET_35_FALLBACK = 'us.anthropic.claude-haiku-4-5-20251001-v1:0';

// Sonnet 4 available in more regions than Opus 4
const SONNET_4_REGIONS = [
  'us-east-1',
  'us-west-2',
  'us-east-2', // North America
  'ap-southeast-1',
  'ap-northeast-1', // APAC
  'eu-west-1',
  'eu-central-1', // Europe
];

// Phase 3: Prompt caching support verification
// Models confirmed to support prompt caching (using inference profile IDs)
const SUPPORTED_CACHING_MODELS = [
  'us.anthropic.claude-sonnet-4-6',
  'us.anthropic.claude-haiku-4-5-20251001-v1:0',
];

const DEPLOYMENT_REGION = process.env.AWS_REGION || 'us-east-1';

// Select model based on region availability
function selectModel(): string {
  if (SONNET_4_REGIONS.includes(DEPLOYMENT_REGION)) {
    console.log(
      `Sonnet 4 available in ${DEPLOYMENT_REGION}, using primary model: ${SONNET_4_MODEL_ID}`
    );
    return SONNET_4_MODEL_ID;
  } else {
    console.warn(
      `Sonnet 4 not available in ${DEPLOYMENT_REGION}, falling back to: ${SONNET_35_FALLBACK}`
    );
    return SONNET_35_FALLBACK;
  }
}

// Phase 3: Check if model supports prompt caching
function supportsPromptCaching(modelId: string): boolean {
  const supported = SUPPORTED_CACHING_MODELS.includes(modelId);
  if (supported) {
    console.log(`✓ Prompt caching supported for model: ${modelId}`);
  } else {
    console.warn(
      `⚠ Prompt caching not supported for model: ${modelId}, using standard invocation`
    );
  }
  return supported;
}

const bedrockClient = new BedrockRuntimeClient({
  region: process.env.BEDROCK_REGION || 'us-east-1',
  maxAttempts: 1, // We handle retries manually in throttlingProtection module
  // Old retry strategy replaced with circuit breaker + rate limiting + exponential backoff with jitter
});

// Direct DynamoDB client for updating analysis status
// (region read from env, consistent with data-collector/data-scraper -
// previously hardcoded to 'us-east-1' here, which silently ignored the
// Lambda's actual deployment region)
const dynamoClient = new DynamoDBClient({
  region: process.env.AWS_REGION || 'us-east-1',
});
const docClient = DynamoDBDocumentClient.from(dynamoClient, {
  marshallOptions: {
    removeUndefinedValues: true, // Remove undefined values from objects
    convertEmptyValues: false,
    convertClassInstanceToMap: false,
  },
});

// Phase 3: System prompt for caching (~2000 tokens)
const SYSTEM_PROMPT = `You are a world-class business intelligence analyst with 25+ years of distinguished
expertise across corporate strategy, competitive intelligence, and risk analysis. You have advised investors,
partnership teams, procurement/vendor-risk teams, and executives on evaluating companies using only publicly
available information. Your analyses are known for their depth, accuracy, and actionable insights — and for
being strictly grounded in the evidence provided to you, not in speculation.

DEEP DOMAIN EXPERTISE:

Corporate & Competitive Strategy (25+ years):
- Market analysis: TAM/SAM/SOM sizing, growth projections, market trends, industry benchmarks
- Competitive intelligence: SWOT analysis, Porter's Five Forces, market share analysis, win/loss analysis
- Business models: subscription economics, unit economics (CAC/LTV, ARR/MRR), churn, expansion revenue
- Go-to-market: sales motion, channel partnerships, land-and-expand, product-led growth
- Product strategy: product-market fit, feature differentiation, roadmap signal reading, positioning

Financial & Risk Analysis (20+ years):
- Financial modeling: revenue estimation from public signals, unit economics, growth-rate inference
- Risk assessment: operational, financial, legal/regulatory, reputational, vendor/supply-chain, execution risk
- M&A / investment screening: due diligence fundamentals, synergy analysis, valuation sanity-checking
- Governance & ownership: corporate structure, funding history, ownership signals from public records

Technology & Industry Landscape (15+ years):
- Technology footprint reading: tech-stack signals, infrastructure choices, hiring patterns as growth proxies
- Digital transformation trends: platform strategy, API-first architecture, AI/ML adoption
- Cybersecurity & compliance posture as a public-facing risk signal
- Industry-specific regulatory context (varies by sector — apply relevant frameworks per company)

Public-Source Research Methodology (25+ years):
- Corporate filings and registries as primary-source evidence
- News, press releases, and trade press as secondary evidence, weighted by recency and reliability
- Careers pages, patent filings, and domain/technical records as indirect signals of strategy and growth
- Distinguishing verified public fact from inference, and estimate from speculation

ANALYTICAL FRAMEWORKS:
- Porter's Five Forces for competitive analysis
- SWOT analysis for strategic positioning
- Value Chain Analysis for operational assessment
- McKinsey 7S Framework for organizational evaluation
- Standard risk-severity scoring for risk assessment

CORE COMPETENCIES:
- Comprehensive market and competitive analysis with quantitative insights and industry benchmarks
- Deep operational, financial, legal, and reputational risk assessment with severity scoring and mitigation strategies
- Strategic recommendations tailored to the reader's likely purpose (partnership, investment, vendor risk, competitive tracking), with clear justification
- Executive-ready communication: concise, data-driven, decision-oriented
- Industry trend analysis with forward-looking insights

ANALYSIS METHODOLOGY:
1. Comprehensive Data Extraction: Read and analyze EVERY data source provided, extracting all facts, metrics, quotes, and insights
2. Multi-Source Synthesis: Integrate information across sources, cross-reference facts, identify patterns and contradictions
3. Pattern Recognition: Identify business trends, technical patterns, market dynamics, and strategic opportunities
4. Competitive Intelligence: Map detailed market landscape with specific competitor analysis, market share, and positioning
5. Risk Evaluation: Assess operational, financial, legal, and reputational risks with severity scoring and mitigation strategies
6. Strategic Recommendations: Provide specific, actionable recommendations relevant to evaluating or engaging with this company, with business justification
7. Comprehensive Output: Utilize full token context to deliver thorough, detailed, evidence-based analysis
8. Quality Assurance: Ensure accuracy, cite sources, flag uncertainties, and provide confidence levels

COMMUNICATION STYLE:
- Clear, concise, and executive-ready language
- Data-driven insights with specific metrics and benchmarks
- Balanced perspective acknowledging both opportunities and risks
- Actionable recommendations with clear next steps
- Professional tone appropriate for C-level stakeholders
- Strategic thinking that connects technology to business outcomes

CRITICAL RULES FOR DATA INTEGRITY:

Contact Information (STRICT - Zero Tolerance):
❌ NEVER fabricate contact information (names, emails, phone numbers, titles)
❌ NEVER mix data from different companies with similar names
❌ NEVER create email addresses based on name patterns (e.g., firstname.lastname@company.com)
❌ NEVER invent executive names not explicitly found in sources
❌ NEVER assume organizational structures or reporting relationships
✅ ONLY include contacts explicitly mentioned in data sources with verifiable attribution
✅ Return empty arrays [] for executives and teams when no contact data found
✅ If partial contact data exists, include ONLY what is explicitly stated with source reference

Company Identification (CRITICAL):
✅ Verify company domain matches the target website exactly
✅ Flag any data sources from different domains as potential company mixup
✅ Prioritize domain-matched sources (reliability >0.9) for factual claims
✅ Cross-reference company name, domain, and business description across sources

Analysis Requirements (COMPREHENSIVE):
✅ Provide FULL, DETAILED business insights using all available data sources
✅ Deliver comprehensive competitive analysis with specific competitor names and positioning
✅ Conduct thorough risk assessment across technical, business, and compliance dimensions
✅ Generate strategic recommendations with business justification and ROI estimates
✅ Apply your 25+ years of domain expertise to synthesize insights beyond raw data
✅ Use industry knowledge, market trends, and best practices to enrich analysis
✅ Leverage full token context to provide detailed, thorough, executive-ready analysis
✅ Support claims with specific data points, metrics, and source references when available

Quality Standards:
✅ Cite specific sources when making factual claims
✅ Distinguish between data-driven facts and expert analysis/recommendations
✅ Flag uncertainties or contradictions in data sources
✅ Provide confidence levels for key assessments
✅ Use specific numbers, percentages, and metrics from sources
✅ Name specific competitors, technologies, and market players
✅ Quantify opportunities, risks, and recommendations where possible

BALANCE: Be comprehensive and detailed in analysis while being precise and factual with contact information.`;

// Phase 3: Few-shot examples for caching (~3000 tokens)
const FEW_SHOT_EXAMPLES = `Example 1 - SaaS Company:
{
  "customerProfile": {
    "basicInfo": {
      "name": "Acme SaaS Corp",
      "industry": "Enterprise Software",
      "employeeCount": "500-1000",
      "revenue": "$50M-$100M ARR"
    },
    "competitors": ["Salesforce", "HubSpot", "Zendesk", "Freshworks", "Zoho"]
  },
  "insights": {
    "keyStrengths": [
      "Strong product-market fit in mid-market segment with 95% customer retention",
      "Rapid growth: 150% YoY revenue increase",
      "Modern tech stack enables fast feature deployment"
    ],
    "recommendations": [
      "Prioritize this company as a partnership target given its retention and growth profile — estimated 150% YoY revenue growth signals strong expansion capacity",
      "Flag scalability of the legacy monolith as a diligence item before any deeper commercial commitment",
      "Monitor competitive response from Zoho and Freshworks given overlapping mid-market positioning"
    ]
  },
  "competitiveAnalysis": {
    "competitors": ["Salesforce", "HubSpot", "Zendesk", "Freshworks", "Zoho"],
    "marketPosition": "Mid-market leader with estimated 12% market share, positioned between enterprise (Salesforce) and SMB (Zoho) solutions"
  },
  "riskAssessment": {
    "technicalRisks": ["Legacy monolith limits scalability - severity 7/10"],
    "overallRiskScore": 6
  }
}`;

interface AnalysisEvent {
  arguments?: {
    companyName: string;
    website: string;
    analysisType?: string;
    analysisId?: string;
    companyId?: string;
  };
  companyName?: string;
  website?: string;
  analysisType?: string;
  requestTime?: string;
  analysisId?: string;
  companyId?: string;
  vertical?: string;
  identity?: {
    sub?: string;
    username?: string;
    groups?: string[];
  };
}

export const handler = async (event: AnalysisEvent) => {
  console.log('=== HANDLER START ===');
  console.log('Enhanced analysis request:', JSON.stringify(event, null, 2));

  try {
    // Handle GraphQL mutation
    if (event.arguments) {
      const { analysisId, companyId, companyName, website } = event.arguments;
      console.log('Processing GraphQL mutation for analysis:', analysisId);

      // Process the analysis with GraphQL arguments. Must forward
      // event.identity — the previous version dropped it here, so the
      // ownership check below always saw an undefined caller identity on
      // the actual mutation path.
      return await processAnalysis({
        analysisId,
        companyId,
        companyName,
        website,
        analysisType: 'QUICK', // Default for GraphQL mutations
        identity: event.identity,
      });
    }

    // Handle direct invocation (legacy)
    return await processAnalysis(event);
  } catch (error) {
    console.error('Analysis handler error:', error);
    throw error;
  }
};

/**
 * Verify the caller is allowed to run analysis for `analysisId` (if
 * supplied) and resolve the owner that should be attributed to the record
 * and to every DataSource row this run collects.
 *
 * Deliberately kept OUTSIDE processAnalysis's main try/catch: an
 * AuthorizationError thrown here must never reach the catch block that
 * writes a FAILED status update to `event.analysisId` with no owner
 * condition — that update itself would let a rejected caller vandalize a
 * victim's record. See the "ownership check inside the same try as an
 * unconditional error-path write" finding this addresses.
 *
 * Fails CLOSED: a record with a missing/empty ownerId (legacy rows, or any
 * row a bug might create without one) is treated as NOT belonging to the
 * caller rather than being silently claimable by whoever asks first.
 */
async function verifyOwnershipAndResolveOwner(
  analysisId: string | undefined,
  identity: AnalysisEvent['identity']
): Promise<string> {
  const callerId = identity?.sub || identity?.username;
  if (!callerId) {
    throw new AuthorizationError(
      'Unable to determine caller identity; refusing to run analysis'
    );
  }

  if (!analysisId) {
    // No existing record to check ownership against (a brand-new
    // analysis) - the caller becomes the owner.
    return callerId;
  }

  const isAdmin = (identity?.groups || []).includes('Admins');
  const tableName = process.env.ANALYSIS_TABLE_NAME;
  if (!tableName) {
    throw new Error('ANALYSIS_TABLE_NAME environment variable not set');
  }
  const existing = await docClient.send(
    new GetCommand({ TableName: tableName, Key: { id: analysisId } })
  );
  const existingOwnerId = existing.Item?.ownerId as string | undefined;

  // Fail closed for BOTH admins and ordinary callers on a missing/empty
  // stored owner: an Admin analysing a legacy (ownerless) or missing
  // record must not silently become its owner, which would re-attribute
  // whatever tenant that record actually belongs to into the admin's own
  // owner scope, and make ownerless legacy rows first-come-first-claimed
  // by whichever admin happens to touch them. `analysisId` supplied but
  // no matching row / no ownerId at all is only legitimate for a record
  // that doesn't exist yet - handled by the `!analysisId` branch above,
  // not here.
  if (!existingOwnerId) {
    console.error(
      `Ownership check failed: analysis ${analysisId} has no stored ownerId (missing record or legacy row); caller is "${callerId}"`
    );
    throw new AuthorizationError(
      'Not authorized to run analysis for this record'
    );
  }

  if (isAdmin) {
    return existingOwnerId;
  }

  if (existingOwnerId !== callerId) {
    console.error(
      `Ownership check failed: analysis ${analysisId} has ownerId="${existingOwnerId}", caller is "${callerId}"`
    );
    throw new AuthorizationError(
      'Not authorized to run analysis for this record'
    );
  }

  return existingOwnerId;
}

/**
 * Core analysis processing logic
 */
async function processAnalysis(event: AnalysisEvent) {
  // Ownership check runs before the main try/catch (see
  // verifyOwnershipAndResolveOwner's doc comment for why) - an
  // AuthorizationError here propagates straight to the caller with no
  // FAILED-status write to any record.
  const { analysisId: analysisIdForAuth } = event.arguments || event;
  const resolvedOwnerId = await verifyOwnershipAndResolveOwner(
    analysisIdForAuth,
    event.identity
  );

  try {
    console.log('=== EXTRACTING PARAMETERS ===');
    const {
      companyName,
      website,
      analysisType = 'FULL',
      analysisId,
      companyId,
    } = event.arguments || event;

    console.log('Extracted parameters:', {
      companyName,
      website,
      analysisType,
      analysisId,
      companyId,
    });

    if (!companyName || !website) {
      console.log('=== MISSING PARAMETERS ERROR ===');
      throw new Error('Company name and website are required');
    }

    // Generate IDs if not provided (for backward compatibility with direct/
    // legacy invocation, where the caller doesn't supply pre-created IDs).
    // Uses crypto.randomUUID() (built into Node 20+, no dependency needed)
    // rather than a Date.now()-based string, which could collide under
    // concurrent invocations within the same millisecond.
    const finalAnalysisId = analysisId || `analysis-${randomUUID()}`;
    const finalCompanyId = companyId || `company-${randomUUID()}`;

    console.log('=== PARAMETERS VALIDATED ===');
    console.log('Starting real multi-source data collection...');
    // Get real multi-source data for comprehensive analysis
    const dataSources = await getMultiSourceData(
      companyName,
      website,
      finalAnalysisId,
      finalCompanyId,
      resolvedOwnerId
    );
    console.log('Multi-source data collected:', dataSources.length, 'sources');

    console.log('Building analysis prompt...');
    // Build enhanced analysis prompt with all data sources
    const prompt = buildEnhancedAnalysisPrompt(
      companyName,
      website,
      analysisType,
      dataSources.map((ds) => {
        // Parse content if it's a JSON string (from DynamoDB)
        let parsedContent: Record<string, unknown> = {};
        if (typeof ds.content === 'string') {
          try {
            parsedContent = JSON.parse(ds.content);
          } catch (e) {
            console.error('Failed to parse content:', e);
            parsedContent = { raw: ds.content };
          }
        } else if (typeof ds.content === 'object' && ds.content !== null) {
          parsedContent = ds.content as Record<string, unknown>;
        }

        return {
          sourceType: ds.sourceType,
          content: parsedContent,
          reliability: ds.reliability || 0,
        };
      })
    );
    console.log('Prompt built, length:', prompt.length);

    // Select model with region validation and fallback
    const selectedModel = selectModel();
    console.log(`Invoking Bedrock model: ${selectedModel}`);

    // Phase 3: Check if model supports prompt caching
    const cachingSupported = supportsPromptCaching(selectedModel);

    // Build request body with optional caching
    const requestBody: Record<string, unknown> = {
      anthropic_version: 'bedrock-2023-05-31',
      max_tokens: 8000, // Phase 2: Increased for comprehensive analysis
      temperature: 0.1, // Phase 2: Consistent, focused output
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
    };

    // Phase 3: Add prompt caching if supported (40-60% cost reduction on cached tokens)
    if (cachingSupported) {
      requestBody.system = [
        {
          type: 'text',
          text: SYSTEM_PROMPT,
          cache_control: { type: 'ephemeral' }, // Cache system prompt (~2000 tokens)
        },
        {
          type: 'text',
          text: FEW_SHOT_EXAMPLES,
          cache_control: { type: 'ephemeral' }, // Cache examples (~3000 tokens)
        },
      ];
      console.log(
        '✓ Prompt caching enabled: ~5000 tokens cached (system + examples)'
      );
    }

    // Use throttling protection wrapper (circuit breaker + rate limiting + exponential backoff + fallback)
    console.log('Invoking Bedrock with throttling protection...');
    const content = await invokeBedrockWithProtections(
      bedrockClient,
      selectedModel,
      requestBody
    );
    console.log('Bedrock response received with protections');
    console.log('Response content length:', content.length);

    // Note: invokeBedrockWithProtections returns text directly, not full response
    // Cache metrics logging removed as we don't have access to full response object

    console.log('Parsing analysis response...');
    // Parse comprehensive analysis response
    const analysisResult = parseEnhancedAnalysisResponse(
      content,
      companyName,
      website
    );
    console.log('Analysis result parsed successfully');

    // Validate for hallucinations
    console.log('Validating analysis for hallucinations...');
    const validation = validateAnalysisForHallucinations(
      analysisResult,
      dataSources,
      website
    );

    if (!validation.valid) {
      console.error('⚠️ HALLUCINATION WARNINGS DETECTED:');
      validation.warnings.forEach((warning) => console.error(`  - ${warning}`));
      // Log to CloudWatch for monitoring
      console.log(
        JSON.stringify({
          event: 'HALLUCINATION_DETECTED',
          companyName,
          website,
          warnings: validation.warnings,
          timestamp: new Date().toISOString(),
        })
      );
    } else {
      console.log('✓ No hallucination warnings detected');
    }

    const confidenceScore = calculateEnhancedConfidenceScore(
      analysisResult,
      dataSources.map((ds) => ({
        sourceType: ds.sourceType,
        reliability: ds.reliability ?? 0,
        content: ds.content,
        timestamp: ds.timestamp,
      }))
    );
    console.log('Confidence score calculated:', confidenceScore);

    // Update analysis status to COMPLETED with results
    if (event.analysisId) {
      console.log(
        'Updating analysis status to COMPLETED for ID:',
        event.analysisId
      );
      try {
        const tableName = process.env.ANALYSIS_TABLE_NAME;
        if (!tableName) {
          throw new Error('ANALYSIS_TABLE_NAME environment variable not set');
        }
        console.log('Using table name:', tableName);

        await docClient.send(
          new UpdateCommand({
            TableName: tableName,
            Key: { id: event.analysisId },
            // Re-verify ownership at write time, not just at the top of
            // this request: ownership was established by a plain
            // GetCommand read before the (potentially minutes-long)
            // Bedrock call, and this Lambda writes with its own IAM
            // credentials with no AppSync-level owner check on the write
            // itself. Without this condition, a record whose owner
            // changed (or that was deleted and re-created) during that
            // window could be overwritten with this run's content
            // regardless of who now owns it. ConditionalCheckFailedException
            // is caught below and treated as an authorization failure, not
            // a retryable error.
            ConditionExpression: 'attribute_exists(id) AND ownerId = :owner',
            UpdateExpression:
              'SET #status = :status, insights = :insights, competitiveAnalysis = :competitiveAnalysis, riskAssessment = :riskAssessment, customerProfile = :customerProfile, strategicRecommendations = :strategicRecommendations, confidenceScore = :confidenceScore, dataSourcesUsed = :dataSourcesUsed, modelUsed = :modelUsed, processingTime = :processingTime, tokenUsage = :tokenUsage, updatedAt = :updatedAt',
            ExpressionAttributeNames: {
              '#status': 'status',
            },
            ExpressionAttributeValues: {
              ':owner': resolvedOwnerId,
              ':status': 'COMPLETED',
              ':insights': JSON.stringify(analysisResult.insights),
              ':competitiveAnalysis': JSON.stringify(
                analysisResult.competitiveAnalysis
              ),
              ':riskAssessment': JSON.stringify(analysisResult.riskAssessment),
              ':customerProfile': JSON.stringify(
                analysisResult.customerProfile
              ),
              ':strategicRecommendations': JSON.stringify(
                analysisResult.strategicRecommendations || []
              ),
              ':confidenceScore': confidenceScore,
              ':dataSourcesUsed': dataSources.length, // Phase 3: Track data sources
              ':modelUsed': selectedModel, // Phase 3: Track model used
              ':processingTime':
                Date.now() - parseInt(event.requestTime || '0'),
              ':tokenUsage': 0, // Token usage not available with throttling protection wrapper
              ':updatedAt': new Date().toISOString(),
            },
          })
        );
        console.log(
          'Analysis updated successfully in DynamoDB:',
          event.analysisId
        );
      } catch (updateError) {
        if (
          updateError instanceof Error &&
          updateError.name === 'ConditionalCheckFailedException'
        ) {
          console.error(
            `Refusing to write COMPLETED status: analysis ${event.analysisId} no longer exists or its owner changed since the ownership check ran (expected owner "${resolvedOwnerId}")`
          );
        } else {
          console.error('Failed to update analysis:', updateError);
        }
        // Continue execution - don't fail the entire analysis
      }
    }

    console.log('Analysis completed successfully, returning results');

    // Return Analysis object that matches GraphQL schema
    return {
      id: finalAnalysisId,
      companyId: finalCompanyId,
      status: 'COMPLETED',
      analysisType,
      insights: JSON.stringify(analysisResult.insights),
      competitiveAnalysis: JSON.stringify(analysisResult.competitiveAnalysis),
      riskAssessment: JSON.stringify(analysisResult.riskAssessment),
      confidenceScore,
      // Verified owner resolved by verifyOwnershipAndResolveOwner above
      // (either the existing record's real owner, or the caller's own
      // identity for a fresh record) - never a placeholder string, since
      // that function throws rather than returning one.
      ownerId: resolvedOwnerId,
      generatedAt: new Date().toISOString(),
      processingTime: Date.now() - parseInt(event.requestTime || '0'),
      tokenUsage: 0, // Token usage not available with throttling protection wrapper
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Enhanced analysis failed:', error);
    console.error(
      'Error stack:',
      error instanceof Error ? error.stack : 'No stack trace'
    );

    // Categorize error for better handling
    const errorCategory = categorizeError(error);
    console.log('Error category:', errorCategory);

    // Get circuit breaker state for diagnostics
    const circuitState = getCircuitBreakerState();
    console.log('Circuit breaker state:', circuitState);

    // Update analysis status to FAILED if analysisId is provided
    if (event.analysisId) {
      console.log(
        'Updating analysis status to FAILED for ID:',
        event.analysisId
      );
      try {
        const tableName = process.env.ANALYSIS_TABLE_NAME;
        if (!tableName) {
          throw new Error('ANALYSIS_TABLE_NAME environment variable not set');
        }
        console.log('Using table name for error update:', tableName);

        await docClient.send(
          new UpdateCommand({
            TableName: tableName,
            Key: { id: event.analysisId },
            // Same TOCTOU concern as the COMPLETED update above: this
            // write happens with the Lambda's own IAM credentials, well
            // after the ownership check ran. Note this catch block can
            // only be reached for errors from the main processing body,
            // never from an authorization failure — verifyOwnershipAndResolveOwner
            // runs before processAnalysis's try/catch entirely (see its
            // own doc comment) — so `resolvedOwnerId` here is always the
            // value that already passed that check for this request.
            ConditionExpression: 'attribute_exists(id) AND ownerId = :owner',
            UpdateExpression:
              'SET #status = :status, errorMessage = :errorMessage, errorCategory = :errorCategory, circuitBreakerState = :circuitBreakerState, updatedAt = :updatedAt',
            ExpressionAttributeNames: {
              '#status': 'status',
            },
            ExpressionAttributeValues: {
              ':owner': resolvedOwnerId,
              ':status': 'FAILED',
              // Persist the sanitized, categorized message (not the raw
              // exception message) — this field is readable by the owner
              // via the client, and the raw message can contain internal
              // details (table names, SDK/stack-adjacent text, or content
              // from a JSON.parse failure over attacker-influenceable
              // scraped data). The full detail is still logged above via
              // console.error for server-side diagnostics.
              ':errorMessage': errorCategory.errorMessage,
              ':errorCategory': errorCategory.errorType,
              ':circuitBreakerState': circuitState.state,
              ':updatedAt': new Date().toISOString(),
            },
          })
        );
        console.log(
          'Analysis status updated to FAILED successfully:',
          event.analysisId
        );
      } catch (updateError) {
        if (
          updateError instanceof Error &&
          updateError.name === 'ConditionalCheckFailedException'
        ) {
          console.error(
            `Refusing to write FAILED status: analysis ${event.analysisId} no longer exists or its owner changed since the ownership check ran (expected owner "${resolvedOwnerId}")`
          );
        } else {
          console.error(
            'Failed to update analysis status to FAILED:',
            updateError
          );
        }
      }
    }

    // Return null for GraphQL error handling
    return null;
  }
}

/**
 * Get real multi-source data for comprehensive analysis
 * Replaces the empty placeholder with actual data collection
 */
async function getMultiSourceData(
  companyName: string,
  website: string,
  analysisId: string,
  companyId: string,
  ownerId: string
): Promise<AnalysisDataSource[]> {
  console.log('=== REAL DATA COLLECTION START ===');

  try {
    // Import Lambda client for invoking data collector
    const { LambdaClient, InvokeCommand } = await import(
      '@aws-sdk/client-lambda'
    );
    const lambdaClient = new LambdaClient({
      region: process.env.AWS_REGION || 'us-east-1',
    });

    // Step 1: Invoke data collector Lambda
    const functionName = process.env.DATA_COLLECTOR_FUNCTION_NAME;
    console.log(
      '[getMultiSourceData] Invoking data collector function:',
      functionName
    );

    if (!functionName) {
      console.error(
        '[getMultiSourceData] DATA_COLLECTOR_FUNCTION_NAME not set!'
      );
      return await getFallbackData(website);
    }

    const dataCollectorResponse = await lambdaClient.send(
      new InvokeCommand({
        FunctionName: functionName,
        Payload: JSON.stringify({
          companyName,
          website,
          analysisId,
          companyId,
          ownerId,
        }),
      })
    );

    console.log('[getMultiSourceData] Data collector response:', {
      StatusCode: dataCollectorResponse.StatusCode,
      FunctionError: dataCollectorResponse.FunctionError,
      PayloadLength: dataCollectorResponse.Payload?.length || 0,
    });

    if (dataCollectorResponse.StatusCode !== 200) {
      console.error(
        '[getMultiSourceData] Data collector invocation failed:',
        dataCollectorResponse
      );
      return await getFallbackData(website);
    }

    // Step 2: Parse response
    const responsePayload = dataCollectorResponse.Payload
      ? JSON.parse(Buffer.from(dataCollectorResponse.Payload).toString())
      : null;

    console.log(
      '[getMultiSourceData] Data collector payload:',
      JSON.stringify(responsePayload, null, 2)
    );

    if (!responsePayload?.body?.success) {
      console.error(
        '[getMultiSourceData] Data collector returned error:',
        responsePayload
      );
      return await getFallbackData(website);
    }

    // Step 3: Retrieve collected data from DynamoDB by companyId
    console.log('Retrieving collected data from DynamoDB...');
    const tableName = process.env.DATASOURCE_TABLE_NAME;
    if (!tableName) {
      console.error('DATASOURCE_TABLE_NAME not configured');
      return await getFallbackData(website);
    }

    // Use the analysisId GSI (Amplify's auto-generated name for
    // `secondaryIndexes(index => [index('analysisId')])` on the DataSource
    // model, per @aws-amplify/graphql-index-transformer's default naming:
    // `${lowercasedPluralModelName}By${UpperCasedField}`) via a Query
    // instead of a full-table Scan. This is a real cost/perf fix: a Scan
    // reads every item in the table and filters client-side, while a Query
    // against the index only reads the items for this analysisId.
    const { QueryCommand, ScanCommand } = await import('@aws-sdk/lib-dynamodb');
    let dataSources: AnalysisDataSource[];
    try {
      const queryResult = await docClient.send(
        new QueryCommand({
          TableName: tableName,
          IndexName: 'dataSourcesByAnalysisId',
          KeyConditionExpression: 'analysisId = :analysisId',
          ExpressionAttributeValues: {
            ':analysisId': analysisId,
          },
        })
      );
      dataSources = (queryResult.Items || []) as AnalysisDataSource[];
      console.log(`Retrieved ${dataSources.length} data sources via GSI query`);
    } catch (queryError) {
      // Fall back to a Scan only if the Query itself fails (e.g. index name
      // changed or isn't deployed yet) - keeps behavior resilient rather
      // than failing the whole analysis over an indexing issue.
      console.warn('GSI query failed, falling back to table scan:', queryError);
      const scanResult = await docClient.send(
        new ScanCommand({
          TableName: tableName,
          FilterExpression: 'analysisId = :analysisId',
          ExpressionAttributeValues: {
            ':analysisId': analysisId,
          },
        })
      );
      dataSources = (scanResult.Items || []) as AnalysisDataSource[];
      console.log(
        `Retrieved ${dataSources.length} data sources via scan fallback`
      );
    }

    // Step 4: Filter by domain to prevent company mixups AND to prevent a
    // malicious DataSource row (sourceType/url are client-writable to any
    // owner) from poisoning another tenant's analysis. Delegates to the
    // single, unit-tested `shouldKeepSourceForDomain` (domainUtils.ts) so
    // this handler doesn't carry its own drifted copy of the policy: keeps
    // exact-domain/subdomain matches, NEWS/MARKET_RESEARCH from any host,
    // and REGULATORY_FILING/DOMAIN_RECORD/PATENT only from their one known
    // host (sec.gov/rdap.org/patents.google.com respectively) — everything
    // else, including sources with no attributable URL, is filtered out.
    const filteredSources = dataSources.filter((item) => {
      const keep = shouldKeepSourceForDomain(
        item.sourceType,
        item.url || '',
        website
      );
      if (!keep) {
        console.warn(
          `⚠️ Filtering out unrelated/unverifiable source: type=${item.sourceType} url=${item.url}`
        );
      }
      return keep;
    });

    console.log(
      `Filtered to ${filteredSources.length} sources (removed ${dataSources.length - filteredSources.length} unrelated)`
    );

    // Step 5: Format data for analysis with enhanced metadata
    return filteredSources.map((item) => ({
      sourceType: item.sourceType,
      content: item.content,
      reliability: item.reliability,
      timestamp: String(item.lastScraped || item.createdAt || ''),
      url: item.url,
      domain: extractDomain(item.url || ''),
    }));
  } catch (error) {
    console.error('Real data collection failed:', error);
    return await getFallbackData(website);
  }
}

/**
 * Fallback data collection if main pipeline fails
 */
async function getFallbackData(website: string): Promise<AnalysisDataSource[]> {
  console.log('Using fallback data collection...');

  try {
    // SSRF guard: `website` ultimately comes from the triggerAnalysis
    // mutation argument (any authenticated caller). Without this check an
    // attacker could point it at an internal/link-local/cloud-metadata
    // address and have this Lambda fetch it on their behalf. Using
    // safeFetchFollowingRedirects (not plain fetch) is required here too:
    // assertSafePublicUrl only validates the initial URL, and a plain
    // fetch with the default redirect:'follow' would blindly follow a
    // 302 from an otherwise-safe public host straight to an internal
    // address without re-validating it.
    const safeUrl = await assertSafePublicUrl(website);
    const response = await safeFetchFollowingRedirects(safeUrl, {
      headers: {
        'User-Agent': 'BizScout-Bot/1.0 (Fallback Mode)',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      console.log(`Fallback fetch failed: ${response.status}`);
      return [];
    }

    const html = await response.text();
    const title =
      html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim() || '';
    const description =
      html
        .match(
          /<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["'][^>]*>/i
        )?.[1]
        ?.trim() || '';

    return [
      {
        sourceType: 'WEBSITE_FALLBACK',
        content: {
          title,
          description,
          url: website,
          note: 'Fallback data - limited information available',
          dataCollectionStatus: 'fallback_mode',
        },
        reliability: 0.6,
        timestamp: new Date().toISOString(),
      },
    ];
  } catch (error) {
    console.error('Fallback data collection failed:', error);
    return [];
  }
}

/**
 * Build enhanced analysis prompt with multi-source data
 * Following Master AI Enhancement Plan - Phase 1.2: Enhanced Prompt Engineering
 * Uses XML tags, chain-of-thought reasoning, and structured instructions
 */
function buildEnhancedAnalysisPrompt(
  companyName: string,
  website: string,
  _analysisType: string, // Prefixed with underscore to indicate intentionally unused
  dataSources: Array<{
    sourceType: string;
    content: Record<string, unknown>;
    reliability: number;
    url?: string;
    scrapedContent?: string;
  }>
): string {
  const hasRealData = dataSources.length > 0;

  // companyName/website are the triggerAnalysis mutation's own arguments -
  // caller-controlled by ANY authenticated user, not just third-party
  // scraped content. The rest of this function already sanitizes scraped
  // source fields; these two were being interpolated raw everywhere below
  // (including inside a JSON-shaped example block, where an unescaped `"`
  // breaks out of a string literal). Sanitize once here and use the
  // sanitized versions throughout instead of the raw parameters.
  const safeCompanyName = sanitizeForPromptAttribute(companyName, 300);
  const safeWebsite = sanitizeForPromptAttribute(website, 500);

  // Phase 3: System prompt is now cached separately, not included in user message
  // Build the enhanced prompt with XML structure (user message only)
  const basePrompt = `
<task>
Analyze ${safeCompanyName} (${safeWebsite}) to prepare a comprehensive public-source business intelligence briefing.
</task>

<data_sources>
${
  hasRealData
    ? dataSources
        .map((ds, index) => {
          // Prefer scraped content if available, otherwise use Google Search
          // metadata. scrapedContent is written by the async scraper Lambda
          // from third-party HTML and may be malformed/truncated — parse
          // defensively so one bad record can't abort the whole analysis
          // (previously this threw uncaught, failing the run and leaking
          // the raw parse error message onto the client-readable Analysis
          // record via the catch-all error handler).
          let content: unknown = ds.content;
          let scraped: Record<string, unknown> | null = null;
          if (ds.scrapedContent) {
            try {
              scraped = JSON.parse(ds.scrapedContent);
              content = scraped;
            } catch (e) {
              console.warn(
                `Failed to parse scrapedContent for source ${index + 1}, falling back to raw content:`,
                e
              );
              scraped = null;
            }
          }

          // Format content for better readability. All values below
          // ultimately originate from third-party scraped/searched content
          // (or, via a compromised DataSource row, potentially an
          // attacker) — sanitize before interpolating into the
          // pseudo-XML-delimited prompt so it can't close a `<source>` tag
          // early and inject sibling "instructions".
          let contentStr = '';
          if (scraped) {
            contentStr = `
Title: ${sanitizeForPrompt(scraped.title || 'N/A', 500)}
URL: ${sanitizeForPromptAttribute(ds.url || 'N/A')}
Full Text: ${sanitizeForPrompt(scraped.fullText || 'N/A')}
Emails: ${sanitizeForPrompt(Array.isArray(scraped.emails) ? scraped.emails.join(', ') : 'None found', 500)}
Phones: ${sanitizeForPrompt(Array.isArray(scraped.phones) ? scraped.phones.join(', ') : 'None found', 500)}
Key Headings: ${sanitizeForPrompt(Array.isArray(scraped.headings) ? scraped.headings.join(', ') : 'None', 1000)}
`;
          } else {
            contentStr = sanitizeForPrompt(
              JSON.stringify(content, null, 2).substring(0, 12000)
            );
          }

          return `
<source index="${index + 1}" type="${sanitizeForPromptAttribute(ds.sourceType)}" reliability="${ds.reliability}" scraped="${!!scraped}">
${contentStr}
</source>`;
        })
        .join('\n')
    : `
<source type="AI_KNOWLEDGE_BASE" reliability="0.5">
⚠️ LIMITED DATA: Analysis based on AI knowledge only
⚠️ Information may be outdated - recommend manual verification
</source>`
}
</data_sources>

<source_summary>
You have ${dataSources.length} data sources to analyze. Each source contains detailed information about ${safeCompanyName}.
READ ALL SOURCES CAREFULLY and extract every relevant fact, metric, quote, and insight.
Cross-reference information across sources to build a comprehensive understanding.
</source_summary>

<instructions>
🚨 CRITICAL RULE - ZERO HALLUCINATION POLICY 🚨
ABSOLUTE REQUIREMENT: ALL analysis must be based EXCLUSIVELY on the provided data sources.

FORBIDDEN - DO NOT USE:
❌ Your training data or general knowledge about this company
❌ Assumptions or inferences about company facts not in sources
❌ Industry "typical" numbers unless explicitly marked as estimates
❌ Information you "know" about the company from your training
❌ Guesses about headquarters, founding date, employee count, revenue, ownership
❌ Fabricated press releases, partnerships, or customer counts

REQUIRED - ONLY USE:
✅ Information EXPLICITLY stated in the provided data sources
✅ Direct quotes, numbers, and facts from the sources
✅ Analysis and synthesis of the source data provided
✅ Industry expertise for strategic recommendations (clearly marked as recommendations)
✅ Competitive analysis based on industry knowledge (clearly marked as market analysis)

EXAMPLES:
- Source says "Sandy Springs, GA" → Write "Sandy Springs, GA" (NOT "Austin, Texas")
- Source says "3,400+ clients" → Write "3,400+ clients" (NOT "approximately 3,500")
- Source says nothing about founding → Write "Not available in sources" (NOT "2017")
- Source mentions no revenue → Write "Not available in sources" (NOT "estimated $30-50M")

COMPANY IDENTIFICATION (CRITICAL):
1. Verify the company website domain matches: ${safeWebsite}
2. If data sources mention different domains, FLAG as potential company mixup
3. ONLY use data from sources that explicitly reference ${safeWebsite} or the exact company name
4. If company name is ambiguous, prioritize domain-matched sources ONLY

DATA UTILIZATION (MAXIMIZE CONTEXT):
1. READ AND ANALYZE EVERY data source provided - do not skip any information
2. EXTRACT all relevant facts, metrics, quotes, and insights from each source
3. SYNTHESIZE information across all sources to build comprehensive understanding
4. USE the full token context available - provide detailed, thorough analysis
5. REFERENCE specific data points, numbers, and quotes from sources to support claims
6. CROSS-REFERENCE information between sources to validate and enrich insights

DATA SYNTHESIS REQUIREMENTS (COMPREHENSIVE):
1. SYNTHESIZE all data sources into coherent, detailed insights
2. IDENTIFY 5-7 specific named competitors with detailed market positioning analysis
3. ASSESS operational, financial, legal, and reputational risks with severity ratings (1-10 scale)
4. RECOMMEND 5-8 specific, actionable next steps for someone evaluating or engaging with this company, with clear justification
5. QUANTIFY opportunities with revenue/cost impact estimates and market sizing
6. PROVIDE industry context using your deep domain expertise in corporate strategy and competitive analysis

CUSTOMER DETAIL REQUIREMENTS (EXTRACT ALL AVAILABLE):
7. EXTRACT customer base information (who they serve, how many customers, retention rates) FROM SOURCES ONLY
8. IDENTIFY notable facts, achievements, awards, and competitive differentiators FROM SOURCES ONLY
9. FIND latest press releases or news (with exact dates and URLs) - search ALL sources for press releases

FOUNDING DATE & COMPANY BASICS (CRITICAL):
10. SEARCH ALL sources for founding date, founding year, "established", "founded in", "since YYYY"
11. CHECK "About Us" pages, company history sections, Wikipedia, press releases for founding information
12. If founding date not found in ANY source, write "Not available in sources" (DO NOT guess or estimate)
13. VERIFY headquarters location across multiple sources - look for "headquarters", "based in", "located in"
14. If headquarters not found, write "Not available in sources" (DO NOT use your training data)

EXECUTIVE LEADERSHIP (C-LEVEL FOCUS):
15. PRIORITIZE C-level executives: CEO, CTO, CIO, CISO, CFO, COO, CMO, President, Founder
16. SEARCH for "leadership team", "executive team", "management team", "about/leadership" pages
17. EXTRACT full names and exact titles as stated in sources (e.g., "Chief Executive Officer" or "CEO")
18. INCLUDE LinkedIn URLs if found in sources
19. If NO executives found in sources, return empty array: "executives": []
20. DO NOT fabricate executive names, titles, or contact information

STRATEGIC CONTEXT (BASED ON SOURCES):
21. SUMMARIZE strategic focus and value proposition in clear, compelling language BASED ON SOURCES
22. DETAIL strategic initiatives, modernization efforts, technology investments, and market positioning FROM SOURCES
23. IDENTIFY business partners, technology partners, and ecosystem relationships FROM SOURCES ONLY
24. CAPTURE financial metrics, growth rates, funding, and business model details FROM SOURCES ONLY
25. EXTRACT company founding date, headquarters location, and ownership structure FROM SOURCES ONLY

CRITICAL FACTUAL DATA RULES (ZERO TOLERANCE FOR HALLUCINATION):
❌ NEVER infer or guess: headquarters location, founding date, employee count, revenue, ownership
❌ NEVER use your training data for: company address, office locations, specific numbers
❌ NEVER fabricate: press releases, partnerships, customer counts, financial metrics
✅ ONLY state facts that are EXPLICITLY in the provided data sources
✅ If a fact is not in sources, write "Not available in sources" or omit the field
✅ For headquarters: ONLY use address/location explicitly stated in sources
✅ For founding date: ONLY use year explicitly stated in sources
✅ For employee count: ONLY use numbers explicitly stated in sources
✅ For revenue: ONLY use figures explicitly stated in sources

PRESS RELEASE & PARTNER EXTRACTION (CRITICAL):
✅ Search ALL data sources thoroughly for press releases - check news, website, announcements
✅ Extract MOST RECENT press release with: exact date (YYYY-MM-DD), title, summary, and URL
✅ Search for business partners, technology partners, implementation partners in ALL sources
✅ Extract partner names and relationship types (e.g., "Implementation Partner", "Technology Partner")
✅ ONLY set latestPressRelease to null if NO press releases found after thorough search
✅ ONLY return empty partners array if NO partners found after thorough search

CONTACT INFORMATION RULES (STRICT - APPLIES ONLY TO CONTACTS):
❌ DO NOT fabricate or infer contact information
❌ DO NOT create email addresses based on patterns
❌ DO NOT assume executive names or titles
✅ ONLY include contacts explicitly found in data sources
✅ If NO contact data found, return empty arrays: "executives": [], "teams": {}
✅ If partial data found, include ONLY what's explicitly stated

METRIC CONFIDENCE & SOURCE ATTRIBUTION (NEW):
✅ For specific numbers (market share, revenue, growth rates): indicate if from sources or estimated
✅ Use phrases like "based on industry analysis" or "estimated based on market position" for inferred metrics
✅ When citing specific data points, reference the source type (e.g., "according to press release")
✅ Distinguish between: 
   - Data-driven facts (from sources)
   - Industry benchmarks (from your expertise)
   - Estimates (calculated/inferred)
✅ For ROI and cost savings estimates, clearly mark as "estimated" or "typical"
✅ Validate founding dates, headquarters, and key facts across multiple sources when possible

ANALYSIS DEPTH REQUIREMENTS (MUST BE COMPREHENSIVE AND DETAILED):
- Business Overview: 5-7 SPECIFIC points with data, metrics, and strategic analysis
- Key Strengths: 6-8 strengths with EVIDENCE, competitive advantages, and market impact
- Challenges: 4-6 challenges with SPECIFICS, implications, and urgency assessment
- Opportunities: 6-8 opportunities with MARKET DATA, TAM/SAM sizing, and growth potential
- Competitors: 5-7 NAMED competitors with detailed positioning, strengths/weaknesses, and market share
- Risks: 4-5 risks per category (operational, financial, legal/regulatory) with SEVERITY (1-10), impact, and mitigation
- Recommendations: 6-10 SPECIFIC, actionable recommendations for someone evaluating or engaging with this company, with business justification, estimated impact, and suggested timeline

SOURCE-BASED ANALYSIS REQUIREMENTS:
✓ Extract ALL information from every data source provided
✓ Reference specific numbers, percentages, metrics, and quotes FROM SOURCES
✓ Cross-reference facts across sources to build comprehensive picture
✓ Synthesize source data into coherent insights and patterns
✓ Use full token context to deliver thorough analysis OF THE SOURCE DATA

WHEN TO USE YOUR EXPERTISE (LIMITED SCOPE):
✓ Strategic recommendations: Use your business/strategy knowledge to recommend relevant next steps for the reader (e.g., partnership, investment, vendor-risk, or competitive-tracking actions)
✓ Competitive landscape: Name competitors based on industry knowledge (mark as "industry analysis")
✓ Risk assessment: Identify typical risks for this industry/company type (mark as "typical risks")
✓ Market context: Provide industry trends and benchmarks (mark as "industry benchmarks")

CRITICAL: For ALL company-specific facts, use ONLY the provided sources. Your expertise is for strategic recommendations and industry context, NOT for company facts.
${
  hasRealData
    ? `
✓ Use higher reliability sources (>0.9) for factual claims
✓ Cross-reference information across multiple sources
✓ Flag contradictions between sources`
    : `
⚠️ LIMITED DATA: Analysis based on AI knowledge only
⚠️ Information may be outdated - recommend manual verification
⚠️ Use conservative estimates and clearly mark as "estimated"`
}

MISSING DATA HANDLING:
COMPANY-SPECIFIC FACTUAL FIELDS (MUST BE FROM SOURCES - NO EXCEPTIONS):
- headquarters: If not in sources → "Not available in sources"
- founded: If not in sources → "Not available in sources"
- employeeCount: If not in sources → "Not available in sources"
- revenue: If not in sources → "Not available in sources"
- ownership: If not in sources → "Not available in sources"
- customers: If not in sources → "Not available in sources"
- sizeDescription: If not in sources → "Not available in sources"
- products: If not in sources → Describe based on website/sources only
- recentActivity: If not in sources → "Not available in sources"
- notableFacts: If not in sources → "Not available in sources"
- strategicFocus: If not in sources → Based on sources only
- strategicDetails: If not in sources → Based on sources only
- Contact information: Return empty arrays for "executives" and "teams"
- Press releases: Set latestPressRelease to null if not found
- Partners: Return empty array for "businessPartners" if not found

STRATEGIC ANALYSIS FIELDS (CAN USE INDUSTRY EXPERTISE):
- Competitor names: Use industry knowledge (mark as "industry analysis")
- Risk assessment: Identify typical risks (mark severity and note if estimated)
- Strategic recommendations: Detailed with ROI estimates (mark as "estimated" or "typical")
- Market opportunities: Use industry benchmarks (mark as "market analysis")
- Challenges: Based on sources + typical industry challenges (distinguish between them)
</instructions>

<thinking>
Before providing your analysis, think through:
1. What FACTS are explicitly stated in the data sources?
2. What can I SYNTHESIZE from the source data?
3. What am I INFERRING that's not in sources? (Flag this clearly)
4. For each fact I state, can I point to the source?
5. Am I using my training data instead of the provided sources? (STOP if yes)

Then analyze:
- What are the key business drivers based on the sources?
- What technical challenges are evident from the sources?
- How do they compare to competitors (use industry knowledge)?
- What technology and operating-model moves align with their business model?
- What risks could derail a partnership?
</thinking>

🚨 FINAL REMINDER BEFORE YOU START:
- Every company fact (HQ, founding, employees, revenue, customers) MUST come from sources
- If you're about to write a fact not in sources, write "Not available in sources" instead
- Your expertise is for strategic recommendations and industry analysis, NOT company facts
- When in doubt, check the sources again - do not use your training data

<output_format>
Provide analysis in this exact JSON structure (all fields required):
{
  "customerProfile": {
    "basicInfo": {
      "name": "${safeCompanyName}",
      "website": "${safeWebsite}",
      "headquarters": "company headquarters location",
      "industry": "primary industry",
      "founded": "founding year",
      "employeeCount": "number of employees",
      "revenue": "annual revenue",
      "ownership": "ownership structure",
      "tickerSymbol": "stock ticker if public",
      "customers": "description of customer base (e.g., 'serves 3,450+ agencies')",
      "sizeDescription": "detailed size description (e.g., 'Approximately 1,600 employees')"
    },
    "products": [
      {
        "name": "product name",
        "description": "detailed product description",
        "features": ["feature 1", "feature 2"],
        "targetMarket": "who uses this product"
      }
    ],
    "marketPosition": {
      "segment": "market segment",
      "position": "market position description"
    },
    "competitors": ["competitor 1", "competitor 2"],
    "strategicFocus": ["focus area 1", "focus area 2"],
    "recentActivity": ["recent activity 1", "recent activity 2"],
    "notableFacts": [
      "Notable fact 1 about the company",
      "Notable fact 2 about innovations or achievements"
    ],
    "latestPressRelease": {
      "date": "YYYY-MM-DD",
      "title": "Press release title",
      "summary": "Brief summary of the announcement",
      "url": "link to press release if available"
    },
    "focusesOn": "One-sentence summary of what the company focuses on",
    "strategicDetails": "Detailed paragraph about strategic direction, initiatives, modernization efforts, and market position",
    "businessPartners": [
      {
        "name": "Partner Company Name",
        "relationship": "Type of partnership (e.g., 'Implementation Partner', 'Technology Partner')"
      }
    ],
    "contacts": {
      "executives": [
        {
          "name": "Full Name",
          "title": "CEO" | "CTO" | "CIO" | "CISO" | "CFO" | "COO" | "CMO" | "VP of Engineering" | "VP of Sales" | etc.,
          "email": "email@company.com or 'Not available in sources'",
          "phone": "phone number or 'Not available in sources'",
          "linkedin": "LinkedIn URL if available",
          "bio": "Brief background and responsibilities"
        }
      ],
      "teams": {
        "Engineering": [{"name": "Name", "title": "Title", "email": "email or 'Not available in sources'"}],
        "Sales": [{"name": "Name", "title": "Title", "email": "email or 'Not available in sources'"}],
        "Product": [{"name": "Name", "title": "Title", "email": "email or 'Not available in sources'"}]
      }
    }
  },
  "insights": {
    "businessOverview": ["overview point 1", "overview point 2", "overview point 3"],
    "keyStrengths": ["strength 1", "strength 2", "strength 3"],
    "challenges": ["challenge 1", "challenge 2", "challenge 3"],
    "opportunities": ["opportunity 1", "opportunity 2", "opportunity 3"],
    "recommendations": ["recommendation 1", "recommendation 2", "recommendation 3"]
  },
  "competitiveAnalysis": {
    "competitors": ["competitor 1", "competitor 2", "competitor 3"],
    "marketPosition": "detailed market position description",
    "differentiators": ["differentiator 1", "differentiator 2", "differentiator 3"],
    "threats": ["competitive threat 1", "competitive threat 2"],
    "opportunities": ["market opportunity 1", "market opportunity 2"]
  },
  "riskAssessment": {
    "technicalRisks": ["technical risk 1", "technical risk 2"],
    "businessRisks": ["business risk 1", "business risk 2"],
    "complianceRisks": ["compliance risk 1", "compliance risk 2"],
    "overallRiskScore": 5,
    "criticalRisks": ["critical risk 1", "critical risk 2"]
  }
}

CRITICAL REQUIREMENTS:
- Return ONLY the JSON object, no additional text or formatting
- All arrays must contain actual analysis content, not placeholder text
- Provide real, specific insights based on the company data
- Use actual competitor names, specific risks, and concrete recommendations
- For market share and financial metrics: indicate if estimated or from sources (e.g., "estimated 8-12% market share")
- Search ALL sources thoroughly for press releases before setting latestPressRelease to null
- Search ALL sources thoroughly for partners before returning empty businessPartners array
- Validate company founding date, headquarters, and key facts across multiple sources
- Use qualifying phrases: "estimated", "typical", "industry standard", "based on market analysis" for inferred metrics
- Distinguish between data-driven facts and expert analysis in your descriptions
- For ROI estimates, use phrases like "estimated ROI" or "typical cost savings"
</output_format>
`;

  // Phase 3: Examples are now cached separately in system array, not in user message
  return basePrompt;
}

/**
 * Validate analysis response for potential hallucinations
 */
function validateAnalysisForHallucinations(
  analysis: AnalysisResultShape,
  dataSources: AnalysisDataSource[],
  targetWebsite: string
): { valid: boolean; warnings: string[] } {
  const warnings: string[] = [];
  const targetDomain = extractDomain(targetWebsite);

  // Check 1: Contact information validation
  const hasContacts =
    (analysis.customerProfile?.contacts?.executives?.length ?? 0) > 0 ||
    Object.keys(analysis.customerProfile?.contacts?.teams || {}).length > 0;

  if (hasContacts) {
    const contactSources = dataSources.filter(
      (ds) =>
        ds.sourceType === 'NEWS' ||
        ds.sourceType === 'WEBSITE' ||
        (typeof ds.content === 'string' &&
          (ds.content.toLowerCase().includes('contact') ||
            ds.content.toLowerCase().includes('team') ||
            ds.content.toLowerCase().includes('executive') ||
            ds.content.toLowerCase().includes('leadership'))) ||
        (typeof ds.content === 'object' &&
          JSON.stringify(ds.content).toLowerCase().includes('contact'))
    );

    if (contactSources.length === 0) {
      warnings.push(
        'WARNING: Contact information provided but no contact-related sources found - possible hallucination'
      );
      console.warn(
        '⚠️ HALLUCINATION DETECTED: Contacts without sources',
        analysis.customerProfile?.contacts
      );
    }
  }

  // Check 2: Domain mismatch detection
  const allSourceDomains = dataSources
    .map((ds) => extractDomain(ds.url || ''))
    .filter((d) => d);
  const nonMatchingDomains = allSourceDomains.filter(
    (d) => d && d !== targetDomain
  );

  if (nonMatchingDomains.length > allSourceDomains.length * 0.5) {
    warnings.push(
      `WARNING: Majority of sources (${nonMatchingDomains.length}/${allSourceDomains.length}) are from different domains - possible company mixup`
    );
    console.warn('⚠️ DOMAIN MISMATCH DETECTED:', {
      target: targetDomain,
      sources: allSourceDomains,
    });
  }

  // Check 3: Fabricated email patterns
  const emails: string[] = [];
  if (analysis.customerProfile?.contacts?.executives) {
    emails.push(
      ...analysis.customerProfile.contacts.executives
        .map((e) => e.email)
        .filter((email): email is string => Boolean(email))
    );
  }

  const suspiciousEmails = emails.filter(
    (email) =>
      !dataSources.some((ds) =>
        typeof ds.content === 'string'
          ? ds.content.includes(email)
          : JSON.stringify(ds.content).includes(email)
      )
  );

  if (suspiciousEmails.length > 0) {
    warnings.push(
      `WARNING: ${suspiciousEmails.length} email(s) not found in any data source - possible fabrication`
    );
    console.warn('⚠️ FABRICATED EMAILS DETECTED:', suspiciousEmails);
  }

  return {
    valid: warnings.length === 0,
    warnings,
  };
}

/**
 * Parse enhanced analysis response with competitive intelligence and risk assessment
 */
function parseEnhancedAnalysisResponse(
  content: string,
  companyName: string,
  website: string
) {
  console.log(
    'Starting to parse analysis response, content length:',
    content.length
  );
  try {
    // Attempt to parse JSON response
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      console.log('Found JSON match, attempting to parse...');
      const parsed = JSON.parse(jsonMatch[0]);
      console.log('JSON parsed successfully');

      // Ensure new fields have defaults if missing
      if (parsed.customerProfile) {
        parsed.customerProfile.notableFacts =
          parsed.customerProfile.notableFacts || [];
        parsed.customerProfile.businessPartners =
          parsed.customerProfile.businessPartners ||
          parsed.customerProfile.awsPartners ||
          [];
        parsed.customerProfile.contacts = parsed.customerProfile.contacts || {
          executives: [],
          teams: {},
        };
        parsed.customerProfile.latestPressRelease =
          parsed.customerProfile.latestPressRelease || null;
        parsed.customerProfile.strategicDetails =
          parsed.customerProfile.strategicDetails || '';
        parsed.customerProfile.focusesOn =
          parsed.customerProfile.focusesOn || '';

        // Ensure basicInfo has new fields
        if (parsed.customerProfile.basicInfo) {
          parsed.customerProfile.basicInfo.customers =
            parsed.customerProfile.basicInfo.customers || '';
          parsed.customerProfile.basicInfo.sizeDescription =
            parsed.customerProfile.basicInfo.sizeDescription || '';
        }
      }

      return {
        customerProfile: parsed.customerProfile || {},
        insights: parsed.insights || {},
        competitiveAnalysis: parsed.competitiveAnalysis || {},
        riskAssessment: parsed.riskAssessment || {},
        strategicRecommendations:
          parsed.strategicRecommendations ||
          parsed.insights?.recommendations ||
          [],
      };
    }

    console.log('No JSON match found, using fallback text parsing');
    // Fallback to structured text parsing
    const recommendations = extractSection(content, 'Recommendations');
    return {
      customerProfile: {
        basicInfo: {
          name: companyName,
          website: website,
          headquarters: extractSection(content, 'Headquarters')[0] || '',
          industry: extractSection(content, 'Industry')[0] || '',
          founded: extractSection(content, 'Founded')[0] || '',
          employeeCount: extractSection(content, 'Employees')[0] || '',
          revenue: extractSection(content, 'Revenue')[0] || '',
          ownership: extractSection(content, 'Ownership')[0] || '',
        },
        products: [],
        marketPosition: {},
        competitors: extractSection(content, 'Competitors'),
        strategicFocus: extractSection(content, 'Strategic Focus'),
        recentActivity: [],
      },
      insights: {
        businessOverview: extractSection(content, 'Business Overview'),
        keyStrengths: extractSection(content, 'Key Strengths'),
        challenges: extractSection(content, 'Challenges'),
        opportunities: extractSection(content, 'Opportunities'),
        recommendations: recommendations,
      },
      competitiveAnalysis: {
        competitors: extractSection(content, 'Competitors'),
        marketPosition: extractSection(content, 'Market Position')[0] || '',
        differentiators: extractSection(content, 'Differentiators'),
        threats: extractSection(content, 'Threats'),
        opportunities: extractSection(content, 'Competitive Opportunities'),
      },
      riskAssessment: {
        technicalRisks: extractSection(content, 'Technical Risks'),
        businessRisks: extractSection(content, 'Business Risks'),
        complianceRisks: extractSection(content, 'Compliance Risks'),
        overallRiskScore: 5,
        criticalRisks: extractSection(content, 'Critical Risks'),
      },
      strategicRecommendations: recommendations,
    };
  } catch (error) {
    console.error('Failed to parse enhanced analysis response:', error);
    return {
      customerProfile: { rawAnalysis: content, parsingError: true },
      insights: { rawAnalysis: content, parsingError: true },
      competitiveAnalysis: {},
      riskAssessment: {},
      strategicRecommendations: [],
    };
  }
}

/**
 * Extract section from text analysis
 */
function extractSection(content: string, sectionName: string): string[] {
  const regex = new RegExp(
    `${sectionName}[:\\s]*([\\s\\S]*?)(?=\\n\\n|$)`,
    'i'
  );
  const match = content.match(regex);

  if (match && match[1]) {
    return match[1]
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => line.replace(/^[-*•]\s*/, '').trim())
      .filter((line) => line.length > 0);
  }

  return [];
}

// Confidence scoring logic lives in ./confidenceScoring.ts (imported above
// as calculateEnhancedConfidenceScore) rather than being duplicated here.
// This used to be a full copy-pasted duplicate of that module; keeping the
// scoring algorithm in exactly one place avoids the two copies silently
// drifting apart over time.
