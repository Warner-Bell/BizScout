import type {
  Analysis,
  CustomerProfileData,
  BusinessInsightsData,
  CompetitiveAnalysisData,
  RiskAssessmentData,
  StrategicRecommendationsData,
} from '../types/analysis';

/**
 * Validation result interface
 */
export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  missingFields: string[];
  dataIntegrity: number; // 0-100 score
}

/**
 * The parsed analysis sections these validators operate on. Fields are
 * optional and nullable to match the frontend's ParsedAnalysisData shape
 * (parsers return null for absent sections).
 */
export interface ParsedAnalysisSections {
  customerProfile?: CustomerProfileData | null;
  insights?: BusinessInsightsData | null;
  competitiveAnalysis?: CompetitiveAnalysisData | null;
  riskAssessment?: RiskAssessmentData | null;
  recommendations?: StrategicRecommendationsData | null;
}

/**
 * Field validation rules
 */
interface FieldValidationRule {
  required?: boolean;
  type?: 'string' | 'number' | 'array' | 'object' | 'boolean';
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  customValidator?: (value: any) => boolean;
}

/**
 * Validation schema for analysis data structures
 */
const validationSchemas = {
  analysis: {
    id: { required: true, type: 'string' as const, minLength: 1 },
    companyId: { required: true, type: 'string' as const, minLength: 1 },
    status: {
      required: true,
      type: 'string' as const,
      customValidator: (value: string) =>
        ['PROCESSING', 'COMPLETED', 'FAILED'].includes(value),
    },
    analysisType: {
      required: true,
      type: 'string' as const,
      customValidator: (value: string) => ['QUICK', 'FULL'].includes(value),
    },
    confidenceScore: {
      required: false,
      type: 'number' as const,
      customValidator: (value: number) => value >= 0 && value <= 100,
    },
    generatedAt: { required: true, type: 'string' as const },
    processingTime: {
      required: false,
      type: 'number' as const,
      customValidator: (value: number) => value >= 0,
    },
  },

  customerProfile: {
    basicInfo: { required: true, type: 'object' as const },
    'basicInfo.name': { required: true, type: 'string' as const, minLength: 1 },
    'basicInfo.website': { required: false, type: 'string' as const },
    'basicInfo.industry': { required: false, type: 'string' as const },
    'basicInfo.ownership': { required: false, type: 'string' as const },
    financialInfo: { required: false, type: 'object' as const },
  },

  businessInsights: {
    businessOverview: { required: false, type: 'array' as const },
    keyStrengths: { required: false, type: 'array' as const },
    challenges: { required: false, type: 'array' as const },
    opportunities: { required: false, type: 'array' as const },
    recommendations: { required: false, type: 'array' as const },
  },

  competitiveAnalysis: {
    marketPosition: { required: false, type: 'string' as const },
    competitors: { required: false, type: 'array' as const },
    differentiators: { required: false, type: 'array' as const },
    threats: { required: false, type: 'array' as const },
    opportunities: { required: false, type: 'array' as const },
  },

  riskAssessment: {
    technicalRisks: { required: false, type: 'array' as const },
    businessRisks: { required: false, type: 'array' as const },
    complianceRisks: { required: false, type: 'array' as const },
    overallRiskScore: {
      required: false,
      type: 'number' as const,
      customValidator: (value: number) => value >= 0 && value <= 10,
    },
    criticalRisks: { required: false, type: 'array' as const },
  },

  strategicRecommendations: {
    recommendations: { required: false, type: 'array' as const },
    priorities: { required: false, type: 'array' as const },
    suggestedActions: { required: false, type: 'array' as const },
    timeline: { required: false, type: 'string' as const },
  },
};

/**
 * Validate a single field against its rule
 */
function validateField(
  value: unknown,
  rule: FieldValidationRule,
  fieldName: string
): {
  isValid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Check if required field is missing
  if (
    rule.required &&
    (value === null || value === undefined || value === '')
  ) {
    errors.push(`${fieldName} is required but missing`);
    return { isValid: false, errors, warnings };
  }

  // Skip validation if field is optional and empty
  if (
    !rule.required &&
    (value === null || value === undefined || value === '')
  ) {
    return { isValid: true, errors, warnings };
  }

  // Type validation
  if (rule.type) {
    const actualType = Array.isArray(value) ? 'array' : typeof value;
    if (actualType !== rule.type) {
      errors.push(`${fieldName} should be ${rule.type} but got ${actualType}`);
    }
  }

  // String validations
  if (rule.type === 'string' && typeof value === 'string') {
    if (rule.minLength && value.length < rule.minLength) {
      errors.push(
        `${fieldName} should be at least ${rule.minLength} characters`
      );
    }
    if (rule.maxLength && value.length > rule.maxLength) {
      warnings.push(
        `${fieldName} is longer than recommended ${rule.maxLength} characters`
      );
    }
    if (rule.pattern && !rule.pattern.test(value)) {
      errors.push(`${fieldName} format is invalid`);
    }
  }

  // Array validations
  if (rule.type === 'array' && Array.isArray(value)) {
    if (rule.minLength && value.length < rule.minLength) {
      warnings.push(
        `${fieldName} has fewer items than expected (${rule.minLength})`
      );
    }
    if (rule.maxLength && value.length > rule.maxLength) {
      warnings.push(
        `${fieldName} has more items than expected (${rule.maxLength})`
      );
    }
  }

  // Custom validation
  if (rule.customValidator && !rule.customValidator(value)) {
    errors.push(`${fieldName} failed custom validation`);
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Get nested field value using dot notation
 */
function getNestedValue(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => {
    if (current && typeof current === 'object' && key in current) {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

/**
 * Validate data against a schema
 */
function validateAgainstSchema(
  data: unknown,
  schema: Record<string, FieldValidationRule>
): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const missingFields: string[] = [];

  let validFields = 0;
  let totalFields = 0;

  for (const [fieldPath, rule] of Object.entries(schema)) {
    totalFields++;
    const value = getNestedValue(data, fieldPath);
    const result = validateField(value, rule, fieldPath);

    if (result.isValid) {
      validFields++;
    } else {
      errors.push(...result.errors);
      if (rule.required) {
        missingFields.push(fieldPath);
      }
    }

    warnings.push(...result.warnings);
  }

  const dataIntegrity =
    totalFields > 0 ? Math.round((validFields / totalFields) * 100) : 0;

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    missingFields,
    dataIntegrity,
  };
}

/**
 * Validate complete analysis object
 */
export function validateAnalysis(analysis: Analysis): ValidationResult {
  return validateAgainstSchema(analysis, validationSchemas.analysis);
}

/**
 * Validate customer profile data
 */
export function validateCustomerProfile(
  profile: CustomerProfileData
): ValidationResult {
  return validateAgainstSchema(profile, validationSchemas.customerProfile);
}

/**
 * Validate business insights data
 */
export function validateBusinessInsights(
  insights: BusinessInsightsData
): ValidationResult {
  return validateAgainstSchema(insights, validationSchemas.businessInsights);
}

/**
 * Validate competitive analysis data
 */
export function validateCompetitiveAnalysis(
  analysis: CompetitiveAnalysisData
): ValidationResult {
  return validateAgainstSchema(analysis, validationSchemas.competitiveAnalysis);
}

/**
 * Validate risk assessment data
 */
export function validateRiskAssessment(
  assessment: RiskAssessmentData
): ValidationResult {
  return validateAgainstSchema(assessment, validationSchemas.riskAssessment);
}

/**
 * Validate strategic recommendations data
 */
export function validateStrategicRecommendations(
  recommendations: StrategicRecommendationsData
): ValidationResult {
  return validateAgainstSchema(
    recommendations,
    validationSchemas.strategicRecommendations
  );
}

/**
 * Comprehensive analysis validation
 */
export function validateCompleteAnalysis(
  analysis: Analysis,
  parsedData: ParsedAnalysisSections
): {
  overall: ValidationResult;
  sections: Record<string, ValidationResult>;
  recommendations: string[];
} {
  const sections: Record<string, ValidationResult> = {};
  const recommendations: string[] = [];

  // Validate main analysis object
  const overall = validateAnalysis(analysis);

  // Validate each section if data exists
  if (parsedData.customerProfile) {
    sections.customerProfile = validateCustomerProfile(
      parsedData.customerProfile
    );
  }

  if (parsedData.insights) {
    sections.businessInsights = validateBusinessInsights(parsedData.insights);
  }

  if (parsedData.competitiveAnalysis) {
    sections.competitiveAnalysis = validateCompetitiveAnalysis(
      parsedData.competitiveAnalysis
    );
  }

  if (parsedData.riskAssessment) {
    sections.riskAssessment = validateRiskAssessment(parsedData.riskAssessment);
  }

  if (parsedData.recommendations) {
    sections.strategicRecommendations = validateStrategicRecommendations(
      parsedData.recommendations
    );
  }

  // Generate recommendations based on validation results
  const allSectionResults = Object.values(sections);
  const avgIntegrity =
    allSectionResults.length > 0
      ? allSectionResults.reduce(
          (sum, result) => sum + result.dataIntegrity,
          0
        ) / allSectionResults.length
      : 0;

  if (avgIntegrity < 50) {
    recommendations.push(
      'Consider re-running the analysis to improve data completeness'
    );
  }

  if (overall.missingFields.length > 0) {
    recommendations.push('Some required analysis metadata is missing');
  }

  const sectionsWithErrors = Object.entries(sections).filter(
    ([_, result]) => !result.isValid
  );
  if (sectionsWithErrors.length > 0) {
    recommendations.push(
      `${sectionsWithErrors.length} section(s) have data quality issues`
    );
  }

  const sectionsWithWarnings = Object.entries(sections).filter(
    ([_, result]) => result.warnings.length > 0
  );
  if (sectionsWithWarnings.length > 0) {
    recommendations.push(
      `${sectionsWithWarnings.length} section(s) have minor data quality warnings`
    );
  }

  if (analysis.confidenceScore && analysis.confidenceScore < 70) {
    recommendations.push(
      'Low confidence score - consider additional data sources'
    );
  }

  return {
    overall,
    sections,
    recommendations,
  };
}

/**
 * Check for data consistency across sections
 */
export function validateDataConsistency(parsedData: ParsedAnalysisSections): {
  isConsistent: boolean;
  inconsistencies: string[];
  suggestions: string[];
} {
  const inconsistencies: string[] = [];
  const suggestions: string[] = [];

  // Check company name consistency
  const profileName = parsedData.customerProfile?.basicInfo?.name;
  if (profileName) {
    // Could add cross-references checks here
  }

  // Check if insights align with competitive analysis
  if (
    parsedData.insights?.keyStrengths &&
    parsedData.competitiveAnalysis?.differentiators
  ) {
    const strengthsCount = parsedData.insights.keyStrengths.length;
    const differentiatorsCount =
      parsedData.competitiveAnalysis.differentiators.length;

    if (strengthsCount > 0 && differentiatorsCount === 0) {
      inconsistencies.push(
        'Business insights show strengths but no competitive differentiators identified'
      );
      suggestions.push(
        'Review competitive analysis to ensure differentiators are captured'
      );
    }
  }

  // Check if risks align with challenges
  if (
    parsedData.insights?.challenges &&
    parsedData.riskAssessment?.businessRisks
  ) {
    const challengesCount = parsedData.insights.challenges.length;
    const risksCount = parsedData.riskAssessment.businessRisks.length;

    if (challengesCount > 3 && risksCount === 0) {
      inconsistencies.push(
        'Multiple challenges identified but no business risks assessed'
      );
      suggestions.push(
        'Consider if challenges should be reflected in risk assessment'
      );
    }
  }

  // Check if recommendations address identified issues
  if (
    parsedData.riskAssessment?.criticalRisks &&
    parsedData.recommendations?.recommendations
  ) {
    const criticalRisksCount = parsedData.riskAssessment.criticalRisks.length;
    const recommendationsCount =
      parsedData.recommendations.recommendations.length;

    if (criticalRisksCount > 0 && recommendationsCount === 0) {
      inconsistencies.push(
        'Critical risks identified but no strategic recommendations provided'
      );
      suggestions.push(
        'Ensure recommendations address critical risk mitigation'
      );
    }
  }

  return {
    isConsistent: inconsistencies.length === 0,
    inconsistencies,
    suggestions,
  };
}

/**
 * Generate data quality report
 */
export function generateDataQualityReport(
  analysis: Analysis,
  parsedData: ParsedAnalysisSections
): {
  overallScore: number;
  completeness: number;
  accuracy: number;
  consistency: number;
  recommendations: string[];
  details: {
    validation: ReturnType<typeof validateCompleteAnalysis>;
    consistency: ReturnType<typeof validateDataConsistency>;
  };
} {
  const validation = validateCompleteAnalysis(analysis, parsedData);
  const consistency = validateDataConsistency(parsedData);

  // Calculate scores
  const completeness = validation.overall.dataIntegrity;
  const accuracy =
    Object.values(validation.sections).length > 0
      ? Object.values(validation.sections).reduce(
          (sum, result) => sum + result.dataIntegrity,
          0
        ) / Object.values(validation.sections).length
      : 0;
  const consistencyScore = consistency.isConsistent
    ? 100
    : Math.max(0, 100 - consistency.inconsistencies.length * 20);

  const overallScore = Math.round(
    (completeness + accuracy + consistencyScore) / 3
  );

  // Combine recommendations
  const allRecommendations = [
    ...validation.recommendations,
    ...consistency.suggestions,
  ];

  return {
    overallScore,
    completeness,
    accuracy,
    consistency: consistencyScore,
    recommendations: allRecommendations,
    details: {
      validation,
      consistency,
    },
  };
}
