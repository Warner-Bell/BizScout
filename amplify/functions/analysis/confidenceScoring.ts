/**
 * Enhanced Confidence Scoring System
 * Provides accurate, transparent confidence scores for analysis quality
 *
 * Scoring Breakdown:
 * - Data Source Quality: 30 points
 * - Analysis Completeness: 30 points
 * - Content Richness: 20 points
 * - Data Freshness: 10 points
 * - Cross-validation: 10 points
 * Total: 100 points
 */

interface DataSource {
  sourceType: string;
  reliability: number;
  content: unknown;
  timestamp?: string;
  lastScraped?: string;
}

interface AnalysisResult {
  customerProfile?: Record<string, unknown>;
  insights?: Record<string, unknown>;
  competitiveAnalysis?: Record<string, unknown>;
  riskAssessment?: Record<string, unknown>;
  [key: string]: unknown;
}

interface ConfidenceBreakdown {
  totalScore: number;
  dataSourceScore: number;
  completenessScore: number;
  richnessScore: number;
  freshnessScore: number;
  validationScore: number;
  details: {
    dataSourceCount: number;
    avgReliability: number;
    sectionCompleteness: Record<string, number>;
    dataAge: string;
    hasQuantitativeData: boolean;
  };
}

/**
 * Calculate enhanced confidence score with detailed breakdown
 */
export function calculateEnhancedConfidenceScore(
  analysisResult: AnalysisResult,
  dataSources: DataSource[]
): number {
  const breakdown = calculateConfidenceBreakdown(analysisResult, dataSources);
  return breakdown.totalScore;
}

/**
 * Calculate confidence score with full breakdown for transparency
 */
export function calculateConfidenceBreakdown(
  analysisResult: AnalysisResult,
  dataSources: DataSource[]
): ConfidenceBreakdown {
  const dataSourceScore = calculateDataSourceScore(dataSources);
  const completenessScore = calculateCompletenessScore(analysisResult);
  const richnessScore = calculateRichnessScore(analysisResult);
  const freshnessScore = calculateFreshnessScore(dataSources);
  const validationScore = calculateValidationScore(analysisResult, dataSources);

  const totalScore = Math.min(
    Math.round(
      dataSourceScore +
        completenessScore +
        richnessScore +
        freshnessScore +
        validationScore
    ),
    100
  );

  return {
    totalScore,
    dataSourceScore,
    completenessScore,
    richnessScore,
    freshnessScore,
    validationScore,
    details: {
      dataSourceCount: dataSources.length,
      avgReliability:
        dataSources.length > 0
          ? dataSources.reduce((sum, ds) => sum + ds.reliability, 0) /
            dataSources.length
          : 0,
      sectionCompleteness: calculateSectionCompleteness(analysisResult),
      dataAge: calculateDataAge(dataSources),
      hasQuantitativeData: hasQuantitativeInsights(analysisResult),
    },
  };
}

/**
 * Data Source Quality Score (30 points)
 * Rewards multiple high-quality, diverse data sources
 */
function calculateDataSourceScore(dataSources: DataSource[]): number {
  if (dataSources.length === 0) return 0;

  let score = 0;

  // Base score for having sources (10 points)
  // 1 source = 5 points, 2 sources = 7 points, 3+ sources = 10 points
  score += Math.min(dataSources.length * 2.5, 10);

  // Reliability bonus (15 points)
  const avgReliability =
    dataSources.reduce((sum, ds) => sum + ds.reliability, 0) /
    dataSources.length;
  score += Math.round(avgReliability * 15);

  // Diversity bonus (5 points)
  const uniqueTypes = new Set(dataSources.map((ds) => ds.sourceType)).size;
  score += Math.min(uniqueTypes * 1.5, 5);

  return Math.round(score);
}

/**
 * Analysis Completeness Score (30 points)
 * Measures how many fields are populated with meaningful data
 */
function calculateCompletenessScore(analysisResult: AnalysisResult): number {
  let score = 0;
  const sections = [
    'customerProfile',
    'insights',
    'competitiveAnalysis',
    'riskAssessment',
  ];

  for (const section of sections) {
    if (analysisResult[section]) {
      const sectionData = analysisResult[section];

      // Check if section has meaningful data
      if (typeof sectionData === 'object' && sectionData !== null) {
        const fields = Object.keys(sectionData);
        const populatedFields = fields.filter((key) => {
          const value = (sectionData as Record<string, unknown>)[key];
          return (
            value &&
            ((Array.isArray(value) && value.length > 0) ||
              (typeof value === 'string' && value.length > 0) ||
              (typeof value === 'number' && !isNaN(value)) ||
              (typeof value === 'object' &&
                value !== null &&
                Object.keys(value).length > 0))
          );
        });

        // Award points based on field population (7.5 points per section)
        const completeness =
          populatedFields.length / Math.max(fields.length, 1);
        score += completeness * 7.5;
      }
    }
  }

  return Math.round(score);
}

/**
 * Content Richness Score (20 points)
 * Rewards detailed, comprehensive analysis content
 */
function calculateRichnessScore(analysisResult: AnalysisResult): number {
  let score = 0;

  // Check insights depth (10 points)
  const insights = (analysisResult.insights || {}) as Record<string, unknown>;
  const insightArrays = [
    insights.businessOverview,
    insights.keyStrengths,
    insights.challenges,
    insights.opportunities,
    insights.recommendations,
  ];

  for (const arr of insightArrays) {
    if (Array.isArray(arr)) {
      // Award points for quantity (up to 2 points per category)
      score += Math.min(arr.length * 0.4, 2);

      // Bonus for detailed items (>50 chars = quality content)
      const detailedItems = arr.filter(
        (item) => typeof item === 'string' && item.length > 50
      ).length;
      score += detailedItems * 0.3;
    }
  }

  // Check competitive analysis depth (5 points)
  const competitive = (analysisResult.competitiveAnalysis || {}) as Record<
    string,
    unknown
  >;
  if (
    Array.isArray(competitive.competitors) &&
    competitive.competitors.length >= 3
  ) {
    score += 3;
  }
  if (
    typeof competitive.marketPosition === 'string' &&
    competitive.marketPosition.length > 100
  ) {
    score += 2;
  }

  // Check customer profile depth (5 points)
  const profile = (analysisResult.customerProfile || {}) as Record<
    string,
    unknown
  >;
  if (
    profile.basicInfo &&
    Object.keys(profile.basicInfo as object).length >= 5
  ) {
    score += 2;
  }
  if (Array.isArray(profile.products) && profile.products.length > 0) {
    score += 1.5;
  }
  if (Array.isArray(profile.competitors) && profile.competitors.length >= 3) {
    score += 1.5;
  }

  return Math.min(Math.round(score), 20);
}

/**
 * Data Freshness Score (10 points)
 * Rewards recent data collection
 */
function calculateFreshnessScore(dataSources: DataSource[]): number {
  if (dataSources.length === 0) return 0;

  const now = Date.now();
  const scores = dataSources.map((ds) => {
    const timestamp = new Date(ds.timestamp || ds.lastScraped || now).getTime();
    const ageInDays = (now - timestamp) / (1000 * 60 * 60 * 24);

    // Fresh data (< 1 day) = 10 points
    // Week old = 7 points
    // Month old = 3 points
    // Older = 0 points
    if (ageInDays < 1) return 10;
    if (ageInDays < 7) return 7;
    if (ageInDays < 30) return 3;
    return 0;
  });

  return Math.round(
    scores.reduce((sum: number, s: number) => sum + s, 0) / scores.length
  );
}

/**
 * Cross-validation Score (10 points)
 * Rewards multiple sources and quantitative data
 */
function calculateValidationScore(
  analysisResult: AnalysisResult,
  dataSources: DataSource[]
): number {
  let score = 0;

  // Award points if we have multiple sources confirming data
  if (dataSources.length >= 2) {
    score += 3;
  }
  if (dataSources.length >= 4) {
    score += 2; // Bonus for 4+ sources
  }

  // Award points if analysis includes specific metrics/numbers
  const analysisText = JSON.stringify(analysisResult);
  const hasNumbers = /\d+/.test(analysisText);
  const hasPercentages = /%/.test(analysisText);
  const hasCurrency = /\$/.test(analysisText);
  const hasMetrics = /\d+\s*(GB|TB|users|employees|customers)/i.test(
    analysisText
  );

  if (hasNumbers) score += 1;
  if (hasPercentages) score += 2;
  if (hasCurrency) score += 1;
  if (hasMetrics) score += 1;

  return score;
}

/**
 * Helper: Calculate section completeness percentages
 */
function calculateSectionCompleteness(
  analysisResult: AnalysisResult
): Record<string, number> {
  const completeness: Record<string, number> = {};
  const sections = [
    'customerProfile',
    'insights',
    'competitiveAnalysis',
    'riskAssessment',
  ];

  for (const section of sections) {
    if (analysisResult[section]) {
      const sectionData = analysisResult[section];
      if (typeof sectionData === 'object' && sectionData !== null) {
        const fields = Object.keys(sectionData);
        const populatedFields = fields.filter((key) => {
          const value = (sectionData as Record<string, unknown>)[key];
          return (
            value &&
            ((Array.isArray(value) && value.length > 0) ||
              (typeof value === 'string' && value.length > 0) ||
              (typeof value === 'number' && !isNaN(value)) ||
              (typeof value === 'object' &&
                value !== null &&
                Object.keys(value).length > 0))
          );
        });
        completeness[section] = Math.round(
          (populatedFields.length / Math.max(fields.length, 1)) * 100
        );
      }
    } else {
      completeness[section] = 0;
    }
  }

  return completeness;
}

/**
 * Helper: Calculate average data age
 */
function calculateDataAge(dataSources: DataSource[]): string {
  if (dataSources.length === 0) return 'No data';

  const now = Date.now();
  const ages = dataSources.map((ds) => {
    const timestamp = new Date(ds.timestamp || ds.lastScraped || now).getTime();
    return (now - timestamp) / (1000 * 60 * 60 * 24);
  });

  const avgAge = ages.reduce((sum, age) => sum + age, 0) / ages.length;

  if (avgAge < 1) return 'Less than 1 day';
  if (avgAge < 7) return `${Math.round(avgAge)} days`;
  if (avgAge < 30) return `${Math.round(avgAge / 7)} weeks`;
  return `${Math.round(avgAge / 30)} months`;
}

/**
 * Helper: Check if analysis has quantitative insights
 */
function hasQuantitativeInsights(analysisResult: AnalysisResult): boolean {
  const analysisText = JSON.stringify(analysisResult);
  return (
    /\d+/.test(analysisText) &&
    (/%/.test(analysisText) ||
      /\$/.test(analysisText) ||
      /\d+\s*(GB|TB|users|employees|customers)/i.test(analysisText))
  );
}

/**
 * Get human-readable confidence level
 */
export function getConfidenceLevel(score: number): {
  level: string;
  color: string;
  description: string;
} {
  if (score >= 90)
    return {
      level: 'Excellent',
      color: 'green',
      description: 'High-quality analysis with comprehensive data',
    };
  if (score >= 80)
    return {
      level: 'Very Good',
      color: 'green',
      description: 'Strong analysis with good data coverage',
    };
  if (score >= 70)
    return {
      level: 'Good',
      color: 'blue',
      description: 'Solid analysis with adequate data',
    };
  if (score >= 60)
    return {
      level: 'Fair',
      color: 'yellow',
      description: 'Basic analysis with limited data',
    };
  if (score >= 50)
    return {
      level: 'Poor',
      color: 'orange',
      description: 'Minimal analysis with sparse data',
    };
  return {
    level: 'Very Poor',
    color: 'red',
    description: 'Insufficient data for reliable analysis',
  };
}
