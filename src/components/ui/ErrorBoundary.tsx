import React, { Component, ReactNode } from 'react';
import { DisplayError } from '../../utils/jsonParser';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: (error: Error, reset: () => void) => ReactNode;
  onError?: (error: Error, errorInfo: React.ErrorInfo) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * Error boundary component for analysis sections
 * Provides error isolation and recovery mechanisms
 */
export class AnalysisErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Analysis component error:', error, errorInfo);

    // Call optional error handler
    if (this.props.onError) {
      this.props.onError(error, errorInfo);
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      // Use custom fallback if provided
      if (this.props.fallback) {
        return this.props.fallback(this.state.error!, this.handleReset);
      }

      // Default error fallback
      return (
        <ErrorFallback error={this.state.error} onReset={this.handleReset} />
      );
    }

    return this.props.children;
  }
}

interface ErrorFallbackProps {
  error: Error | null;
  onReset: () => void;
  title?: string;
  description?: string;
}

/**
 * Default error fallback component with retry functionality
 */
export const ErrorFallback: React.FC<ErrorFallbackProps> = ({
  error,
  onReset,
  title = 'Something went wrong',
  description = 'An error occurred while displaying this analysis section.',
}) => {
  return (
    <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
      <div className="flex flex-col items-center space-y-4">
        <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
          <svg
            className="w-6 h-6 text-red-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"
            />
          </svg>
        </div>

        <div>
          <h3 className="text-lg font-semibold text-red-900 mb-2">{title}</h3>
          <p className="text-red-700 mb-4">{description}</p>

          {error && (
            <details className="text-sm text-red-600 mb-4">
              <summary className="cursor-pointer hover:text-red-800">
                View error details
              </summary>
              <pre className="mt-2 p-2 bg-red-100 rounded text-left overflow-auto">
                {error.message}
              </pre>
            </details>
          )}
        </div>

        <button
          onClick={onReset}
          className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500 focus:ring-offset-2 transition-colors"
        >
          Try Again
        </button>
      </div>
    </div>
  );
};

/**
 * Specialized error display for parsing errors
 */
export const ParseErrorDisplay: React.FC<{
  error: DisplayError;
  fieldName: string;
}> = ({ error, fieldName }) => {
  return (
    <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
      <div className="flex items-start space-x-3">
        <div className="w-5 h-5 bg-yellow-100 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5">
          <svg
            className="w-3 h-3 text-yellow-600"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01"
            />
          </svg>
        </div>

        <div className="flex-1">
          <h4 className="text-sm font-medium text-yellow-800 mb-1">
            {error.message}
          </h4>
          <p className="text-sm text-yellow-700 mb-3">
            The {fieldName} data could not be displayed due to a parsing error.
          </p>

          {error.recoverable && error.retryAction && (
            <button
              onClick={error.retryAction}
              className="text-sm text-yellow-800 hover:text-yellow-900 underline focus:outline-none"
            >
              Retry loading
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Loading spinner component for analysis sections
 */
export const LoadingSpinner: React.FC<{ message?: string }> = ({
  message = 'Loading...',
}) => {
  return (
    <div className="flex flex-col items-center justify-center py-8 space-y-4">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      <p className="text-sm text-gray-600">{message}</p>
    </div>
  );
};

/**
 * Empty state component for when no data is available
 */
export const EmptyState: React.FC<{
  message: string;
  description?: string;
  icon?: ReactNode;
}> = ({ message, description, icon }) => {
  return (
    <div className="text-center py-8">
      <div className="flex flex-col items-center space-y-4">
        {icon || (
          <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center">
            <svg
              className="w-6 h-6 text-gray-400"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
          </div>
        )}

        <div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">{message}</h3>
          {description && <p className="text-gray-600">{description}</p>}
        </div>
      </div>
    </div>
  );
};
