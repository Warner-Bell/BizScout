import { useState, useEffect, useCallback } from 'react';
import {
  parseMultipleFields,
  ErrorType,
  createDisplayError,
} from '../utils/jsonParser';
import {
  generateDataQualityReport,
  type ValidationResult,
} from '../utils/dataValidation';
import type {
  Analysis,
  CustomerProfileData,
  BusinessInsightsData,
  CompetitiveAnalysisData,
  RiskAssessmentData,
  StrategicRecommendationsData,
} from '../types/analysis';

/**
 * Enhanced component state for reliable rendering
 */
export interface AnalysisDisplayState {
  isLoading: boolean;
  hasData: boolean;
  parseErrors: Record<string, string>;
  lastUpdated: Date | null;
  retryCount: number;
  dataQuality?: {
    overallScore: number;
    completeness: number;
    accuracy: number;
    consistency: number;
    recommendations: string[];
  };
  validationResults?: Record<string, ValidationResult>;
}

/**
 * Parsed analysis data structure
 */
export interface ParsedAnalysisData {
  insights: BusinessInsightsData | null;
  customerProfile: CustomerProfileData | null;
  competitiveAnalysis: CompetitiveAnalysisData | null;
  riskAssessment: RiskAssessmentData | null;
  recommendations: StrategicRecommendationsData | null;
}

/**
 * Custom hook for managing analysis data parsing and display state
 * Provides centralized state management with automatic retry logic
 */
export const useAnalysisDisplay = (analysis: Analysis | null) => {
  const [state, setState] = useState<AnalysisDisplayState>({
    isLoading: true,
    hasData: false,
    parseErrors: {},
    lastUpdated: null,
    retryCount: 0,
  });

  const [parsedData, setParsedData] = useState<ParsedAnalysisData>({
    insights: null,
    customerProfile: null,
    competitiveAnalysis: null,
    riskAssessment: null,
    recommendations: null,
  });

  /**
   * Parse all analysis fields with comprehensive error handling
   */
  const parseAllFields = useCallback(() => {
    if (!analysis) {
      setState((prev) => ({
        ...prev,
        isLoading: false,
        hasData: false,
        parseErrors: {},
        lastUpdated: new Date(),
      }));
      setParsedData({
        insights: null,
        customerProfile: null,
        competitiveAnalysis: null,
        riskAssessment: null,
        recommendations: null,
      });
      return;
    }

    const fields = {
      insights: analysis.insights,
      customerProfile: analysis.customerProfile,
      competitiveAnalysis: analysis.competitiveAnalysis,
      riskAssessment: analysis.riskAssessment,
      recommendations: analysis.strategicRecommendations,
    };

    const {
      parsedData: newParsedData,
      errors,
      hasAnyData,
    } = parseMultipleFields(fields);

    const finalParsedData: ParsedAnalysisData = {
      insights:
        newParsedData.insights && Object.keys(newParsedData.insights).length > 0
          ? (newParsedData.insights as BusinessInsightsData)
          : null,
      customerProfile:
        newParsedData.customerProfile &&
        Object.keys(newParsedData.customerProfile).length > 0
          ? (newParsedData.customerProfile as CustomerProfileData)
          : null,
      competitiveAnalysis:
        newParsedData.competitiveAnalysis &&
        Object.keys(newParsedData.competitiveAnalysis).length > 0
          ? (newParsedData.competitiveAnalysis as CompetitiveAnalysisData)
          : null,
      riskAssessment:
        newParsedData.riskAssessment &&
        Object.keys(newParsedData.riskAssessment).length > 0
          ? (newParsedData.riskAssessment as RiskAssessmentData)
          : null,
      recommendations:
        newParsedData.recommendations &&
        Object.keys(newParsedData.recommendations).length > 0
          ? (newParsedData.recommendations as StrategicRecommendationsData)
          : null,
    };

    setParsedData(finalParsedData);

    // Perform data validation and quality assessment
    let dataQuality: AnalysisDisplayState['dataQuality'] = undefined;
    let validationResults: Record<string, ValidationResult> | undefined =
      undefined;

    try {
      const qualityReport = generateDataQualityReport(
        analysis,
        finalParsedData
      );
      dataQuality = {
        overallScore: qualityReport.overallScore,
        completeness: qualityReport.completeness,
        accuracy: qualityReport.accuracy,
        consistency: qualityReport.consistency,
        recommendations: qualityReport.recommendations,
      };

      validationResults = qualityReport.details.validation.sections;
    } catch (validationError) {
      console.warn('Data validation failed:', validationError);
    }

    setState((prev) => ({
      ...prev,
      isLoading: false,
      hasData: hasAnyData,
      parseErrors: errors,
      lastUpdated: new Date(),
      dataQuality,
      validationResults,
    }));
  }, [analysis]);

  /**
   * Retry parsing with exponential backoff
   */
  const retryParsing = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isLoading: true,
      retryCount: prev.retryCount + 1,
    }));

    // Add small delay for retry
    setTimeout(
      () => {
        parseAllFields();
      },
      Math.min(1000 * Math.pow(2, state.retryCount), 5000)
    );
  }, [parseAllFields, state.retryCount]);

  /**
   * Reset state and clear errors
   */
  const resetState = useCallback(() => {
    setState({
      isLoading: true,
      hasData: false,
      parseErrors: {},
      lastUpdated: null,
      retryCount: 0,
    });
    setParsedData({
      insights: null,
      customerProfile: null,
      competitiveAnalysis: null,
      riskAssessment: null,
      recommendations: null,
    });
  }, []);

  /**
   * Get specific field error with display-friendly message
   */
  const getFieldError = useCallback(
    (fieldName: keyof ParsedAnalysisData) => {
      const error = state.parseErrors[fieldName];
      if (!error) return null;

      return createDisplayError(
        ErrorType.PARSING_ERROR,
        `Unable to display ${fieldName.replace(/([A-Z])/g, ' $1').toLowerCase()}`,
        fieldName,
        true,
        retryParsing
      );
    },
    [state.parseErrors, retryParsing]
  );

  /**
   * Check if specific field has data
   */
  const hasFieldData = useCallback(
    (fieldName: keyof ParsedAnalysisData) => {
      return parsedData[fieldName] !== null && !state.parseErrors[fieldName];
    },
    [parsedData, state.parseErrors]
  );

  /**
   * Get data quality score for a specific field
   */
  const getFieldQuality = useCallback(
    (fieldName: keyof ParsedAnalysisData) => {
      if (!state.validationResults) return null;

      const fieldMap: Record<keyof ParsedAnalysisData, string> = {
        insights: 'businessInsights',
        customerProfile: 'customerProfile',
        competitiveAnalysis: 'competitiveAnalysis',
        riskAssessment: 'riskAssessment',
        recommendations: 'strategicRecommendations',
      };

      const validationKey = fieldMap[fieldName];
      return state.validationResults[validationKey] || null;
    },
    [state.validationResults]
  );

  /**
   * Check if data meets minimum quality threshold
   */
  const meetsQualityThreshold = useCallback(
    (threshold: number = 70) => {
      return state.dataQuality
        ? state.dataQuality.overallScore >= threshold
        : false;
    },
    [state.dataQuality]
  );

  // Parse fields when analysis changes
  useEffect(() => {
    parseAllFields();
  }, [parseAllFields]);

  return {
    state,
    parsedData,
    retryParsing,
    resetState,
    getFieldError,
    hasFieldData,
    getFieldQuality,
    meetsQualityThreshold,
    // Convenience flags
    isLoading: state.isLoading,
    hasData: state.hasData,
    hasErrors: Object.keys(state.parseErrors).length > 0,
    lastUpdated: state.lastUpdated,
    dataQuality: state.dataQuality,
    validationResults: state.validationResults,
  };
};
