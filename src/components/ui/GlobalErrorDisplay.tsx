import React, { useState } from 'react';
import {
  AlertTriangle,
  X,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Wifi,
  Database,
  Code,
} from 'lucide-react';
import { useGlobalErrors } from '../../hooks/useGlobalErrorHandler';
import { ErrorType } from '../../utils/jsonParser';

/**
 * Global error display component that shows application-wide errors
 * Provides error summary, detailed view, and recovery actions
 */
export const GlobalErrorDisplay: React.FC = () => {
  const {
    errorState,
    dismissError,
    clearAllErrors,
    retryAllErrors,
    getActiveErrors,
  } = useGlobalErrors();

  const [isExpanded, setIsExpanded] = useState(false);
  const activeErrors = getActiveErrors();

  // Don't render if no active errors
  if (activeErrors.length === 0) {
    return null;
  }

  const getErrorIcon = (type: ErrorType) => {
    switch (type) {
      case ErrorType.PARSING_ERROR:
        return <Database className="w-4 h-4" />;
      case ErrorType.NETWORK_ERROR:
        return <Wifi className="w-4 h-4" />;
      case ErrorType.COMPONENT_ERROR:
        return <Code className="w-4 h-4" />;
      case ErrorType.MISSING_DATA:
        return <AlertCircle className="w-4 h-4" />;
      default:
        return <AlertTriangle className="w-4 h-4" />;
    }
  };

  const getErrorColor = (type: ErrorType) => {
    switch (type) {
      case ErrorType.PARSING_ERROR:
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case ErrorType.NETWORK_ERROR:
        return 'text-red-600 bg-red-50 border-red-200';
      case ErrorType.COMPONENT_ERROR:
        return 'text-red-600 bg-red-50 border-red-200';
      case ErrorType.MISSING_DATA:
        return 'text-blue-600 bg-blue-50 border-blue-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const recoverableErrors = activeErrors.filter(
    (error) => error.recoverable && error.retryAction
  );

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-md">
      {/* Error Summary Bar */}
      <div className="bg-white border border-red-200 rounded-lg shadow-lg">
        <div
          className="flex items-center justify-between p-3 cursor-pointer hover:bg-gray-50"
          onClick={() => setIsExpanded(!isExpanded)}
        >
          <div className="flex items-center space-x-2">
            <AlertTriangle className="w-5 h-5 text-red-600" />
            <span className="text-sm font-medium text-gray-900">
              {activeErrors.length} Error{activeErrors.length !== 1 ? 's' : ''}
            </span>
            {errorState.stats.recent > 0 && (
              <span className="px-2 py-1 text-xs bg-red-100 text-red-700 rounded-full">
                {errorState.stats.recent} recent
              </span>
            )}
          </div>

          <div className="flex items-center space-x-2">
            {recoverableErrors.length > 0 && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  retryAllErrors();
                }}
                className="p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded"
                title="Retry all recoverable errors"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={(e) => {
                e.stopPropagation();
                clearAllErrors();
              }}
              className="p-1 text-gray-600 hover:text-gray-800 hover:bg-gray-50 rounded"
              title="Dismiss all errors"
            >
              <X className="w-4 h-4" />
            </button>

            {isExpanded ? (
              <ChevronUp className="w-4 h-4 text-gray-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-gray-400" />
            )}
          </div>
        </div>

        {/* Expanded Error Details */}
        {isExpanded && (
          <div className="border-t border-gray-200 max-h-96 overflow-y-auto">
            <div className="p-3 space-y-3">
              {activeErrors.map((error) => (
                <div
                  key={error.id}
                  className={`p-3 rounded-lg border ${getErrorColor(error.type)}`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start space-x-2 flex-1">
                      <div className="mt-0.5">{getErrorIcon(error.type)}</div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium mb-1">
                          {error.message}
                        </div>

                        <div className="flex items-center space-x-2 text-xs opacity-75">
                          <span>
                            {error.type.replace('_', ' ').toLowerCase()}
                          </span>
                          {error.field && <span>• {error.field}</span>}
                          {error.component && <span>• {error.component}</span>}
                          <span>• {error.timestamp.toLocaleTimeString()}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-1 ml-2">
                      {error.recoverable && error.retryAction && (
                        <button
                          onClick={() => {
                            error.retryAction!();
                            dismissError(error.id);
                          }}
                          className="p-1 hover:bg-white hover:bg-opacity-50 rounded"
                          title="Retry"
                        >
                          <RefreshCw className="w-3 h-3" />
                        </button>
                      )}

                      <button
                        onClick={() => dismissError(error.id)}
                        className="p-1 hover:bg-white hover:bg-opacity-50 rounded"
                        title="Dismiss"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Error Statistics */}
            <div className="border-t border-gray-200 p-3 bg-gray-50">
              <div className="text-xs text-gray-600">
                <div className="flex justify-between items-center mb-2">
                  <span>Error Statistics</span>
                  <span>Total: {errorState.stats.total}</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    Parsing: {errorState.stats.byType[ErrorType.PARSING_ERROR]}
                  </div>
                  <div>
                    Network: {errorState.stats.byType[ErrorType.NETWORK_ERROR]}
                  </div>
                  <div>
                    Component:{' '}
                    {errorState.stats.byType[ErrorType.COMPONENT_ERROR]}
                  </div>
                  <div>
                    Missing Data:{' '}
                    {errorState.stats.byType[ErrorType.MISSING_DATA]}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Error toast notification for individual errors
 */
interface ErrorToastProps {
  error: {
    id: string;
    type: ErrorType;
    message: string;
    recoverable: boolean;
    retryAction?: () => void;
  };
  onDismiss: (id: string) => void;
}

export const ErrorToast: React.FC<ErrorToastProps> = ({ error, onDismiss }) => {
  const [isVisible, setIsVisible] = useState(true);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(() => onDismiss(error.id), 300);
    }, 5000);

    return () => clearTimeout(timer);
  }, [error.id, onDismiss]);

  if (!isVisible) return null;

  return (
    <div
      className={`transform transition-all duration-300 ${
        isVisible ? 'translate-x-0 opacity-100' : 'translate-x-full opacity-0'
      }`}
    >
      <div className="bg-white border border-red-200 rounded-lg shadow-lg p-4 mb-2">
        <div className="flex items-start justify-between">
          <div className="flex items-start space-x-2">
            <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5" />
            <div>
              <div className="text-sm font-medium text-gray-900 mb-1">
                {error.message}
              </div>
              <div className="text-xs text-gray-600">
                {error.type.replace('_', ' ').toLowerCase()}
              </div>
            </div>
          </div>

          <div className="flex items-center space-x-1">
            {error.recoverable && error.retryAction && (
              <button
                onClick={() => {
                  error.retryAction!();
                  onDismiss(error.id);
                }}
                className="p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            )}

            <button
              onClick={() => onDismiss(error.id)}
              className="p-1 text-gray-600 hover:text-gray-800 hover:bg-gray-50 rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
