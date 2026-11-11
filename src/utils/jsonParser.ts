/**
 * Enhanced JSON parsing utilities for BizScout
 * Provides robust error handling and type safety for analysis data parsing
 */

export interface ParseResult<T> {
  success: boolean;
  data: T | null;
  error: string | null;
  isEmpty: boolean;
}

export enum ErrorType {
  PARSING_ERROR = 'PARSING_ERROR',
  MISSING_DATA = 'MISSING_DATA',
  NETWORK_ERROR = 'NETWORK_ERROR',
  COMPONENT_ERROR = 'COMPONENT_ERROR',
}

export interface DisplayError {
  type: ErrorType;
  message: string;
  field?: string;
  recoverable: boolean;
  retryAction?: () => void;
}

/**
 * Enhanced parseJsonField with comprehensive error handling and type safety
 * Handles both string and object formats from DynamoDB/GraphQL responses
 */
export const parseJsonFieldSafe = <T>(field: unknown): ParseResult<T> => {
  // Handle null/undefined values
  if (!field) {
    return { success: true, data: null, error: null, isEmpty: true };
  }

  // Handle already parsed objects
  if (typeof field === 'object') {
    const isEmpty = Object.keys(field as object).length === 0;
    return { success: true, data: field as T, error: null, isEmpty };
  }

  // Handle JSON strings
  if (typeof field === 'string') {
    try {
      const parsed = JSON.parse(field);
      const isEmpty =
        typeof parsed === 'object' && Object.keys(parsed).length === 0;
      return {
        success: true,
        data: parsed as T,
        error: null,
        isEmpty,
      };
    } catch (error) {
      return {
        success: false,
        data: null,
        error: `JSON parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        isEmpty: false,
      };
    }
  }

  // Handle unexpected field types
  return {
    success: false,
    data: null,
    error: `Unexpected field type: ${typeof field}`,
    isEmpty: false,
  };
};

/**
 * Legacy parseJsonField function for backward compatibility
 * Provides simple parsing with fallback to empty object
 */
export const parseJsonField = (field: unknown) => {
  if (typeof field === 'string') {
    try {
      return JSON.parse(field);
    } catch (error) {
      console.warn('Failed to parse JSON field:', field, error);
      return {};
    }
  }
  return field || {};
};

/**
 * Normalize strategic recommendations to expected format
 * Handles both array format and object format from DynamoDB
 */
export const normalizeStrategicRecommendations = (
  data: unknown
): Record<string, unknown> | null => {
  if (!data) {
    return null;
  }

  // If it's a simple array, wrap it in the expected format
  if (Array.isArray(data)) {
    return {
      recommendations: data,
      priorities: [],
      suggestedActions: [],
    };
  }

  if (typeof data === 'object') {
    const obj = data as Record<string, unknown>;

    // If it's already in the expected object format
    if (obj.recommendations) {
      return obj;
    }

    // Object but not in expected format: extract what we can
    return {
      recommendations: obj.recommendations || [],
      priorities: obj.priorities || [],
      suggestedActions: obj.suggestedActions || obj.awsServices || [],
    };
  }

  return null;
};

/**
 * Batch parse multiple JSON fields with error aggregation
 */
export const parseMultipleFields = <T extends Record<string, unknown>>(
  fields: Record<keyof T, unknown>
): {
  parsedData: Partial<T>;
  errors: Record<string, string>;
  hasAnyData: boolean;
} => {
  const parsedData: Partial<T> = {};
  const errors: Record<string, string> = {};
  let hasAnyData = false;

  Object.entries(fields).forEach(([key, value]) => {
    const result = parseJsonFieldSafe(value);

    if (!result.success && result.error) {
      errors[key] = result.error;
    } else if (result.data && !result.isEmpty) {
      // Special handling for recommendations field
      if (key === 'recommendations') {
        parsedData[key as keyof T] = normalizeStrategicRecommendations(
          result.data
        ) as T[keyof T];
      } else {
        parsedData[key as keyof T] = result.data as T[keyof T];
      }
      hasAnyData = true;
    }
  });

  return { parsedData, errors, hasAnyData };
};

/**
 * Create a display error object for consistent error handling
 */
export const createDisplayError = (
  type: ErrorType,
  message: string,
  field?: string,
  recoverable: boolean = true,
  retryAction?: () => void
): DisplayError => ({
  type,
  message,
  field,
  recoverable,
  retryAction,
});
