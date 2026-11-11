/**
 * Throttling Protection Module
 *
 * Provides circuit breaker, rate limiting, exponential backoff with jitter,
 * and model fallback strategies for Bedrock API calls.
 *
 * Solutions implemented:
 * 1. Exponential backoff with jitter (reduced from 10 to 3 retries)
 * 2. Circuit breaker pattern (fail fast on persistent throttling)
 * 3. Rate limiting (max 5 concurrent requests, 1s interval)
 * 4. Model fallback strategy (Sonnet 4 → Sonnet 3.5)
 */

import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from '@aws-sdk/client-bedrock-runtime';

/**
 * Minimal shape of the errors we inspect (AWS SDK errors + our own thrown
 * Errors). Fields are optional so we can narrow safely from `unknown`.
 */
interface InspectableError {
  name?: string;
  message?: string;
  $metadata?: { httpStatusCode?: number; requestId?: string };
}

/** Coerce an unknown thrown value into the InspectableError shape. */
function asError(error: unknown): InspectableError {
  return (error ?? {}) as InspectableError;
}

// ============================================================================
// CONFIGURATION
// ============================================================================

export const THROTTLING_CONFIG = {
  BEDROCK: {
    PRIMARY_MODEL: 'us.anthropic.claude-sonnet-4-6',
    FALLBACK_MODEL: 'us.anthropic.claude-haiku-4-5-20251001-v1:0',
    MAX_RETRIES: 3, // Reduced from 10
    BASE_DELAY: 1000, // 1 second
    MAX_DELAY: 30000, // 30 seconds
    JITTER_FACTOR: 0.1, // 10% jitter
    CIRCUIT_BREAKER: {
      FAILURE_THRESHOLD: 3,
      RECOVERY_TIMEOUT: 60000, // 1 minute
      HALF_OPEN_MAX_CALLS: 1,
    },
  },
  RATE_LIMITING: {
    MAX_CONCURRENT_REQUESTS: 5,
    REQUEST_INTERVAL: 1000, // 1 second
  },
};

// ============================================================================
// STATE MANAGEMENT
// ============================================================================

interface CircuitBreakerState {
  state: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  failureCount: number;
  lastFailureTime: number | null;
  nextAttemptTime: number | null;
}

interface RateLimitState {
  activeRequests: number;
  lastRequestTime: number;
}

// In-memory state (per Lambda instance)
let circuitBreakerState: CircuitBreakerState = {
  state: 'CLOSED',
  failureCount: 0,
  lastFailureTime: null,
  nextAttemptTime: null,
};

let rateLimitState: RateLimitState = {
  activeRequests: 0,
  lastRequestTime: 0,
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Calculate exponential backoff delay with jitter
 * Formula: min(baseDelay * 2^attempt + jitter, maxDelay)
 */
export function calculateBackoffDelay(attempt: number): number {
  const baseDelay = THROTTLING_CONFIG.BEDROCK.BASE_DELAY * Math.pow(2, attempt);
  const jitter =
    baseDelay * THROTTLING_CONFIG.BEDROCK.JITTER_FACTOR * Math.random();
  const delay = Math.min(
    baseDelay + jitter,
    THROTTLING_CONFIG.BEDROCK.MAX_DELAY
  );
  return Math.floor(delay);
}

/**
 * Check if circuit breaker allows requests
 */
export function checkCircuitBreaker(): boolean {
  const now = Date.now();

  switch (circuitBreakerState.state) {
    case 'OPEN':
      if (now >= (circuitBreakerState.nextAttemptTime || 0)) {
        circuitBreakerState.state = 'HALF_OPEN';
        console.log('🔄 Circuit breaker: OPEN → HALF_OPEN');
        return true;
      }
      console.log(
        `🚫 Circuit breaker is OPEN. Next attempt at: ${new Date(
          circuitBreakerState.nextAttemptTime || 0
        ).toISOString()}`
      );
      return false;

    case 'HALF_OPEN':
      console.log('⚠️ Circuit breaker is HALF_OPEN. Testing service...');
      return true;

    case 'CLOSED':
    default:
      return true;
  }
}

/**
 * Record successful request for circuit breaker
 */
export function recordCircuitBreakerSuccess(): void {
  if (circuitBreakerState.state === 'HALF_OPEN') {
    circuitBreakerState.state = 'CLOSED';
    circuitBreakerState.failureCount = 0;
    console.log('✅ Circuit breaker: HALF_OPEN → CLOSED (service recovered)');
  }
}

/**
 * Record failed request for circuit breaker
 */
export function recordCircuitBreakerFailure(): void {
  circuitBreakerState.failureCount++;
  circuitBreakerState.lastFailureTime = Date.now();

  if (
    circuitBreakerState.failureCount >=
    THROTTLING_CONFIG.BEDROCK.CIRCUIT_BREAKER.FAILURE_THRESHOLD
  ) {
    circuitBreakerState.state = 'OPEN';
    circuitBreakerState.nextAttemptTime =
      Date.now() + THROTTLING_CONFIG.BEDROCK.CIRCUIT_BREAKER.RECOVERY_TIMEOUT;
    console.log(
      `🚫 Circuit breaker: → OPEN (${circuitBreakerState.failureCount} consecutive failures)`
    );
    console.log(
      `   Recovery attempt at: ${new Date(
        circuitBreakerState.nextAttemptTime
      ).toISOString()}`
    );
  }
}

/**
 * Get current circuit breaker state (for monitoring)
 */
export function getCircuitBreakerState(): CircuitBreakerState {
  return { ...circuitBreakerState };
}

/**
 * Wait for rate limit availability
 */
export async function waitForRateLimit(): Promise<void> {
  const now = Date.now();
  const timeSinceLastRequest = now - rateLimitState.lastRequestTime;

  // Check concurrent request limit
  if (
    rateLimitState.activeRequests >=
    THROTTLING_CONFIG.RATE_LIMITING.MAX_CONCURRENT_REQUESTS
  ) {
    throw new Error(
      `Rate limit exceeded: ${rateLimitState.activeRequests} concurrent requests (max: ${THROTTLING_CONFIG.RATE_LIMITING.MAX_CONCURRENT_REQUESTS})`
    );
  }

  // Enforce minimum interval between requests
  if (timeSinceLastRequest < THROTTLING_CONFIG.RATE_LIMITING.REQUEST_INTERVAL) {
    const waitTime =
      THROTTLING_CONFIG.RATE_LIMITING.REQUEST_INTERVAL - timeSinceLastRequest;
    console.log(`⏳ Rate limiting: waiting ${waitTime}ms before next request`);
    await new Promise((resolve) => setTimeout(resolve, waitTime));
  }

  rateLimitState.activeRequests++;
  rateLimitState.lastRequestTime = Date.now();
  console.log(
    `📊 Rate limit: ${rateLimitState.activeRequests}/${THROTTLING_CONFIG.RATE_LIMITING.MAX_CONCURRENT_REQUESTS} active requests`
  );
}

/**
 * Release rate limit slot
 */
export function releaseRateLimit(): void {
  rateLimitState.activeRequests = Math.max(
    0,
    rateLimitState.activeRequests - 1
  );
  console.log(
    `📊 Rate limit: ${rateLimitState.activeRequests}/${THROTTLING_CONFIG.RATE_LIMITING.MAX_CONCURRENT_REQUESTS} active requests (released)`
  );
}

/**
 * Check if error is throttling-related
 */
export function isThrottlingError(error: unknown): boolean {
  const e = asError(error);
  const isThrottling =
    e.name === 'ServiceUnavailableException' ||
    e.name === 'ThrottlingException' ||
    e.$metadata?.httpStatusCode === 503 ||
    e.$metadata?.httpStatusCode === 429 ||
    e.message?.includes('Too many connections') ||
    e.message?.includes('throttl') ||
    false;

  if (isThrottling) {
    console.log(`⚠️ Throttling error detected: ${e.name} - ${e.message}`);
  }

  return isThrottling;
}

// ============================================================================
// BEDROCK INVOCATION WITH PROTECTIONS
// ============================================================================

/**
 * Invoke Bedrock with all protections enabled
 *
 * @param bedrockClient - Bedrock client instance
 * @param modelId - Model ID to use
 * @param requestBody - Request body for Bedrock
 * @returns Response text from Bedrock
 */
export async function invokeBedrockWithProtections(
  bedrockClient: BedrockRuntimeClient,
  modelId: string,
  requestBody: Record<string, unknown>
): Promise<string> {
  // Check circuit breaker
  if (!checkCircuitBreaker()) {
    const nextAttempt = new Date(
      circuitBreakerState.nextAttemptTime || 0
    ).toISOString();
    throw new Error(
      `Circuit breaker is OPEN. Service temporarily throttled. Next attempt at ${nextAttempt}`
    );
  }

  // Apply rate limiting
  await waitForRateLimit();

  try {
    const result = await attemptBedrockInvocation(
      bedrockClient,
      modelId,
      requestBody
    );
    recordCircuitBreakerSuccess();
    return result;
  } catch (error) {
    recordCircuitBreakerFailure();
    throw error;
  } finally {
    releaseRateLimit();
  }
}

/**
 * Attempt Bedrock invocation with retries and fallback
 */
async function attemptBedrockInvocation(
  bedrockClient: BedrockRuntimeClient,
  modelId: string,
  requestBody: Record<string, unknown>
): Promise<string> {
  let lastError: unknown;
  const startTime = Date.now();

  for (
    let attempt = 0;
    attempt < THROTTLING_CONFIG.BEDROCK.MAX_RETRIES;
    attempt++
  ) {
    try {
      console.log(
        `🔄 Bedrock attempt ${attempt + 1}/${
          THROTTLING_CONFIG.BEDROCK.MAX_RETRIES
        } with model: ${modelId}`
      );

      const command = new InvokeModelCommand({
        modelId: modelId,
        contentType: 'application/json',
        accept: 'application/json',
        body: JSON.stringify(requestBody),
      });

      const attemptStart = Date.now();
      const response = await bedrockClient.send(command);
      const attemptDuration = Date.now() - attemptStart;

      const responseBody = JSON.parse(new TextDecoder().decode(response.body));

      console.log(
        `✅ Bedrock success on attempt ${attempt + 1} (${attemptDuration}ms)`
      );
      console.log(
        `   Total time: ${Date.now() - startTime}ms, Model: ${modelId}`
      );

      // Log token usage if available
      if (responseBody.usage) {
        console.log(
          `   Tokens: input=${responseBody.usage.input_tokens}, output=${responseBody.usage.output_tokens}`
        );
      }

      return responseBody.content[0].text;
    } catch (error: unknown) {
      lastError = error;
      const e = asError(error);
      const attemptDuration = Date.now() - startTime;

      console.error(
        `❌ Bedrock attempt ${attempt + 1} failed (${attemptDuration}ms):`,
        {
          name: e.name,
          message: e.message,
          statusCode: e.$metadata?.httpStatusCode,
          requestId: e.$metadata?.requestId,
        }
      );

      // Check if throttling and try fallback model on first attempt
      if (
        isThrottlingError(error) &&
        modelId === THROTTLING_CONFIG.BEDROCK.PRIMARY_MODEL &&
        attempt === 0
      ) {
        console.log(
          `🔄 Throttling detected on primary model, trying fallback: ${THROTTLING_CONFIG.BEDROCK.FALLBACK_MODEL}`
        );
        try {
          return await attemptBedrockInvocation(
            bedrockClient,
            THROTTLING_CONFIG.BEDROCK.FALLBACK_MODEL,
            requestBody
          );
        } catch (fallbackError: unknown) {
          console.error(
            `❌ Fallback model also failed: ${asError(fallbackError).message}`
          );
          // Continue with retries on primary model
        }
      }

      // If last attempt, don't wait
      if (attempt === THROTTLING_CONFIG.BEDROCK.MAX_RETRIES - 1) {
        console.error(
          `❌ All ${THROTTLING_CONFIG.BEDROCK.MAX_RETRIES} attempts exhausted`
        );
        break;
      }

      // Calculate backoff delay
      const delay = calculateBackoffDelay(attempt);
      console.log(`⏳ Waiting ${delay}ms before retry ${attempt + 2}...`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  const totalDuration = Date.now() - startTime;
  throw new Error(
    `Bedrock failed after ${THROTTLING_CONFIG.BEDROCK.MAX_RETRIES} attempts (${totalDuration}ms). Last error: ${asError(lastError).message}`
  );
}

/**
 * Determine user-friendly error message and type
 */
export function categorizeError(error: unknown): {
  errorType: string;
  errorMessage: string;
} {
  const e = asError(error);
  const message = e.message || '';
  if (message.includes('Circuit breaker is OPEN')) {
    return {
      errorType: 'SERVICE_THROTTLED',
      errorMessage:
        'Service is temporarily throttled due to high demand. Please try again in a few minutes.',
    };
  }

  if (message.includes('Rate limit exceeded')) {
    return {
      errorType: 'RATE_LIMITED',
      errorMessage: 'Too many concurrent requests. Please try again shortly.',
    };
  }

  if (isThrottlingError(error)) {
    return {
      errorType: 'SERVICE_UNAVAILABLE',
      errorMessage:
        'AI service is temporarily unavailable due to high demand. Please try again later.',
    };
  }

  if (message.includes('No data sources found')) {
    return {
      errorType: 'NO_DATA',
      errorMessage: 'No data sources available for analysis.',
    };
  }

  // Deliberately generic: `message` can originate from a raw exception
  // (e.g. a DynamoDB/SDK error, or a JSON.parse failure over
  // attacker-influenceable scraped content) and this errorMessage is
  // persisted onto the client-readable Analysis record. Returning it
  // verbatim would leak internal implementation details (table names,
  // stack-adjacent text, SDK internals) to any caller who can read the
  // record. Log the real message server-side for diagnostics instead.
  if (message) {
    console.error(
      'Uncategorized analysis error (detail, not returned to client):',
      message
    );
  }
  return {
    errorType: 'UNKNOWN_ERROR',
    errorMessage:
      'An unexpected error occurred while processing this analysis. Please try again.',
  };
}
