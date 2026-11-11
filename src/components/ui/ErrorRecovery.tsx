import React, { useState } from 'react';
import {
  RefreshCw,
  AlertTriangle,
  CheckCircle,
  XCircle,
  HelpCircle,
  ArrowRight,
  Clock,
  Zap,
} from 'lucide-react';
import { ErrorType } from '../../utils/jsonParser';

interface ErrorRecoveryProps {
  error: {
    type: ErrorType;
    message: string;
    field?: string;
    recoverable: boolean;
  };
  onRetry?: () => void;
  onSkip?: () => void;
  onReportIssue?: () => void;
  analysisId?: string;
}

/**
 * User-friendly error recovery component with guided recovery steps
 */
export const ErrorRecovery: React.FC<ErrorRecoveryProps> = ({
  error,
  onRetry,
  onSkip,
  onReportIssue,
  analysisId,
}) => {
  const [isRetrying, setIsRetrying] = useState(false);
  const [retryAttempts, setRetryAttempts] = useState(0);
  const [showDetails, setShowDetails] = useState(false);

  const handleRetry = async () => {
    if (!onRetry) return;

    setIsRetrying(true);
    setRetryAttempts((prev) => prev + 1);

    try {
      await onRetry();
    } catch (error) {
      console.error('Retry failed:', error);
    } finally {
      setIsRetrying(false);
    }
  };

  const getRecoverySteps = () => {
    switch (error.type) {
      case ErrorType.PARSING_ERROR:
        return [
          'The analysis data format is unexpected',
          'This usually resolves automatically',
          'Try refreshing the analysis results',
        ];
      case ErrorType.NETWORK_ERROR:
        return [
          'Check your internet connection',
          "Verify you're still logged in",
          'Try refreshing the page',
        ];
      case ErrorType.COMPONENT_ERROR:
        return [
          'A display component encountered an error',
          'This may be a temporary issue',
          'Try refreshing the page or contact support',
        ];
      case ErrorType.MISSING_DATA:
        return [
          'Some analysis data is not available',
          'The analysis may still be processing',
          'Wait a moment and check again',
        ];
      default:
        return [
          'An unexpected error occurred',
          'Try the suggested recovery actions',
          'Contact support if the issue persists',
        ];
    }
  };

  const getRecoveryActions = () => {
    const actions = [];

    if (error.recoverable && onRetry) {
      actions.push({
        label: retryAttempts > 0 ? `Retry (${retryAttempts + 1})` : 'Retry',
        action: handleRetry,
        primary: true,
        icon: <RefreshCw className="w-4 h-4" />,
        disabled: isRetrying,
      });
    }

    if (onSkip) {
      actions.push({
        label: 'Skip This Section',
        action: onSkip,
        primary: false,
        icon: <ArrowRight className="w-4 h-4" />,
        disabled: false,
      });
    }

    if (onReportIssue) {
      actions.push({
        label: 'Report Issue',
        action: onReportIssue,
        primary: false,
        icon: <HelpCircle className="w-4 h-4" />,
        disabled: false,
      });
    }

    return actions;
  };

  const getErrorSeverity = () => {
    switch (error.type) {
      case ErrorType.COMPONENT_ERROR:
        return { color: 'red', label: 'Critical' };
      case ErrorType.NETWORK_ERROR:
        return { color: 'red', label: 'High' };
      case ErrorType.PARSING_ERROR:
        return { color: 'yellow', label: 'Medium' };
      case ErrorType.MISSING_DATA:
        return { color: 'blue', label: 'Low' };
      default:
        return { color: 'gray', label: 'Unknown' };
    }
  };

  const recoverySteps = getRecoverySteps();
  const recoveryActions = getRecoveryActions();
  const severity = getErrorSeverity();

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-6 max-w-md mx-auto">
      {/* Error Header */}
      <div className="flex items-start space-x-3 mb-4">
        <div
          className={`p-2 rounded-full ${
            severity.color === 'red'
              ? 'bg-red-100'
              : severity.color === 'yellow'
                ? 'bg-yellow-100'
                : severity.color === 'blue'
                  ? 'bg-blue-100'
                  : 'bg-gray-100'
          }`}
        >
          <AlertTriangle
            className={`w-5 h-5 ${
              severity.color === 'red'
                ? 'text-red-600'
                : severity.color === 'yellow'
                  ? 'text-yellow-600'
                  : severity.color === 'blue'
                    ? 'text-blue-600'
                    : 'text-gray-600'
            }`}
          />
        </div>

        <div className="flex-1">
          <h3 className="text-lg font-semibold text-gray-900 mb-1">
            Something went wrong
          </h3>
          <p className="text-gray-600 text-sm">{error.message}</p>

          <div className="flex items-center space-x-2 mt-2">
            <span
              className={`px-2 py-1 text-xs font-medium rounded-full ${
                severity.color === 'red'
                  ? 'bg-red-100 text-red-700'
                  : severity.color === 'yellow'
                    ? 'bg-yellow-100 text-yellow-700'
                    : severity.color === 'blue'
                      ? 'bg-blue-100 text-blue-700'
                      : 'bg-gray-100 text-gray-700'
              }`}
            >
              {severity.label} Priority
            </span>

            {error.field && (
              <span className="px-2 py-1 text-xs bg-gray-100 text-gray-700 rounded-full">
                {error.field}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Recovery Steps */}
      <div className="mb-6">
        <h4 className="text-sm font-medium text-gray-900 mb-3">
          What you can do:
        </h4>
        <div className="space-y-2">
          {recoverySteps.map((step, index) => (
            <div key={index} className="flex items-start space-x-2">
              <div className="w-5 h-5 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center text-xs font-medium mt-0.5">
                {index + 1}
              </div>
              <span className="text-sm text-gray-700">{step}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Recovery Actions */}
      {recoveryActions.length > 0 && (
        <div className="space-y-3">
          {recoveryActions.map((action, index) => (
            <button
              key={index}
              onClick={action.action}
              disabled={action.disabled}
              className={`w-full flex items-center justify-center space-x-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                action.primary
                  ? 'bg-blue-600 text-white hover:bg-blue-700 disabled:bg-blue-300'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200 disabled:bg-gray-50 disabled:text-gray-400'
              } ${action.disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
            >
              {isRetrying && action.primary ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                action.icon
              )}
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Additional Details */}
      <div className="mt-4 pt-4 border-t border-gray-200">
        <button
          onClick={() => setShowDetails(!showDetails)}
          className="text-sm text-gray-600 hover:text-gray-800 flex items-center space-x-1"
        >
          <HelpCircle className="w-4 h-4" />
          <span>{showDetails ? 'Hide' : 'Show'} technical details</span>
        </button>

        {showDetails && (
          <div className="mt-3 p-3 bg-gray-50 rounded-md">
            <div className="text-xs text-gray-600 space-y-1">
              <div>
                <strong>Error Type:</strong> {error.type}
              </div>
              <div>
                <strong>Recoverable:</strong> {error.recoverable ? 'Yes' : 'No'}
              </div>
              {analysisId && (
                <div>
                  <strong>Analysis ID:</strong> {analysisId}
                </div>
              )}
              <div>
                <strong>Timestamp:</strong> {new Date().toLocaleString()}
              </div>
              {retryAttempts > 0 && (
                <div>
                  <strong>Retry Attempts:</strong> {retryAttempts}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Partial data display component for when some sections fail
 */
interface PartialDataDisplayProps {
  availableSections: string[];
  failedSections: string[];
  onRetrySection: (section: string) => void;
  onContinueWithPartial: () => void;
}

export const PartialDataDisplay: React.FC<PartialDataDisplayProps> = ({
  availableSections,
  failedSections,
  onRetrySection,
  onContinueWithPartial,
}) => {
  return (
    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
      <div className="flex items-start space-x-3">
        <AlertTriangle className="w-5 h-5 text-yellow-600 mt-0.5" />
        <div className="flex-1">
          <h3 className="text-sm font-medium text-yellow-800 mb-2">
            Partial Analysis Results Available
          </h3>
          <p className="text-sm text-yellow-700 mb-4">
            Some sections of your analysis are ready, but others encountered
            errors.
          </p>

          {/* Available Sections */}
          <div className="mb-4">
            <h4 className="text-xs font-medium text-yellow-800 mb-2">
              Available Sections:
            </h4>
            <div className="flex flex-wrap gap-2">
              {availableSections.map((section) => (
                <span
                  key={section}
                  className="inline-flex items-center px-2 py-1 text-xs bg-green-100 text-green-700 rounded-full"
                >
                  <CheckCircle className="w-3 h-3 mr-1" />
                  {section}
                </span>
              ))}
            </div>
          </div>

          {/* Failed Sections */}
          <div className="mb-4">
            <h4 className="text-xs font-medium text-yellow-800 mb-2">
              Failed Sections:
            </h4>
            <div className="space-y-2">
              {failedSections.map((section) => (
                <div
                  key={section}
                  className="flex items-center justify-between"
                >
                  <span className="inline-flex items-center px-2 py-1 text-xs bg-red-100 text-red-700 rounded-full">
                    <XCircle className="w-3 h-3 mr-1" />
                    {section}
                  </span>
                  <button
                    onClick={() => onRetrySection(section)}
                    className="text-xs text-blue-600 hover:text-blue-800 flex items-center space-x-1"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex space-x-3">
            <button
              onClick={onContinueWithPartial}
              className="flex items-center space-x-1 px-3 py-2 bg-yellow-600 text-white text-sm rounded-md hover:bg-yellow-700"
            >
              <Zap className="w-4 h-4" />
              <span>Continue with Available Data</span>
            </button>

            <button
              onClick={() => failedSections.forEach(onRetrySection)}
              className="flex items-center space-x-1 px-3 py-2 bg-white text-yellow-700 text-sm border border-yellow-300 rounded-md hover:bg-yellow-50"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry All Failed</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Analysis retry component for failed analyses
 */
interface AnalysisRetryProps {
  analysisId: string;
  companyName: string;
  onRetryAnalysis: () => void;
  onStartNewAnalysis: () => void;
  lastAttempt?: Date;
}

export const AnalysisRetry: React.FC<AnalysisRetryProps> = ({
  analysisId,
  companyName,
  onRetryAnalysis,
  onStartNewAnalysis,
  lastAttempt,
}) => {
  const [isRetrying, setIsRetrying] = useState(false);

  const handleRetry = async () => {
    setIsRetrying(true);
    try {
      await onRetryAnalysis();
    } finally {
      setIsRetrying(false);
    }
  };

  return (
    <div className="bg-white border border-red-200 rounded-lg p-6 text-center">
      <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
        <XCircle className="w-6 h-6 text-red-600" />
      </div>

      <h3 className="text-lg font-semibold text-gray-900 mb-2">
        Analysis Failed
      </h3>
      <p className="text-gray-600 mb-4">
        The analysis for <strong>{companyName}</strong> could not be completed.
      </p>

      {lastAttempt && (
        <div className="flex items-center justify-center space-x-1 text-sm text-gray-500 mb-6">
          <Clock className="w-4 h-4" />
          <span>Last attempt: {lastAttempt.toLocaleString()}</span>
        </div>
      )}

      <div className="space-y-3">
        <button
          onClick={handleRetry}
          disabled={isRetrying}
          className="w-full flex items-center justify-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:bg-blue-300 disabled:cursor-not-allowed"
        >
          {isRetrying ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
          <span>{isRetrying ? 'Retrying...' : 'Retry Analysis'}</span>
        </button>

        <button
          onClick={onStartNewAnalysis}
          className="w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-md hover:bg-gray-200"
        >
          Start New Analysis
        </button>
      </div>

      <div className="mt-4 pt-4 border-t border-gray-200">
        <p className="text-xs text-gray-500">Analysis ID: {analysisId}</p>
      </div>
    </div>
  );
};
