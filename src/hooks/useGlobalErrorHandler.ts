import React, {
  useState,
  useCallback,
  useEffect,
  createContext,
  useContext,
} from 'react';
import { ErrorType, DisplayError } from '../utils/jsonParser';

interface GlobalError extends DisplayError {
  id: string;
  timestamp: Date;
  component?: string;
  analysisId?: string;
  dismissed: boolean;
}

interface ErrorStats {
  total: number;
  byType: Record<ErrorType, number>;
  recent: number; // Last 5 minutes
}

interface GlobalErrorState {
  errors: GlobalError[];
  stats: ErrorStats;
  isVisible: boolean;
}

/**
 * Global error handler hook for managing application-wide errors
 * Provides centralized error tracking, display, and recovery mechanisms
 */
export const useGlobalErrorHandler = () => {
  const [errorState, setErrorState] = useState<GlobalErrorState>({
    errors: [],
    stats: {
      total: 0,
      byType: {
        [ErrorType.PARSING_ERROR]: 0,
        [ErrorType.MISSING_DATA]: 0,
        [ErrorType.NETWORK_ERROR]: 0,
        [ErrorType.COMPONENT_ERROR]: 0,
      },
      recent: 0,
    },
    isVisible: false,
  });

  /**
   * Add a new error to the global error state
   */
  const addError = useCallback(
    (
      type: ErrorType,
      message: string,
      options?: {
        field?: string;
        component?: string;
        analysisId?: string;
        recoverable?: boolean;
        retryAction?: () => void;
      }
    ) => {
      const error: GlobalError = {
        id: `error-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        type,
        message,
        field: options?.field,
        recoverable: options?.recoverable ?? true,
        retryAction: options?.retryAction,
        timestamp: new Date(),
        component: options?.component,
        analysisId: options?.analysisId,
        dismissed: false,
      };

      setErrorState((prev) => {
        const newErrors = [error, ...prev.errors].slice(0, 50); // Keep last 50 errors
        const now = new Date();
        const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);

        return {
          errors: newErrors,
          stats: {
            total: prev.stats.total + 1,
            byType: {
              ...prev.stats.byType,
              [type]: prev.stats.byType[type] + 1,
            },
            recent: newErrors.filter(
              (e) => e.timestamp > fiveMinutesAgo && !e.dismissed
            ).length,
          },
          isVisible: true,
        };
      });

      // Auto-dismiss non-critical errors after 10 seconds.
      // Inlined (rather than calling dismissError) so this callback doesn't
      // depend on another callback defined later — setErrorState is stable.
      if (type !== ErrorType.COMPONENT_ERROR) {
        setTimeout(() => {
          setErrorState((prev) => ({
            ...prev,
            errors: prev.errors.map((e) =>
              e.id === error.id ? { ...e, dismissed: true } : e
            ),
          }));
        }, 10000);
      }

      return error.id;
    },
    []
  );

  /**
   * Dismiss a specific error
   */
  const dismissError = useCallback((errorId: string) => {
    setErrorState((prev) => ({
      ...prev,
      errors: prev.errors.map((error) =>
        error.id === errorId ? { ...error, dismissed: true } : error
      ),
    }));
  }, []);

  /**
   * Clear all errors
   */
  const clearAllErrors = useCallback(() => {
    setErrorState((prev) => ({
      ...prev,
      errors: prev.errors.map((error) => ({ ...error, dismissed: true })),
    }));
  }, []);

  /**
   * Clear errors for a specific analysis
   */
  const clearAnalysisErrors = useCallback((analysisId: string) => {
    setErrorState((prev) => ({
      ...prev,
      errors: prev.errors.map((error) =>
        error.analysisId === analysisId ? { ...error, dismissed: true } : error
      ),
    }));
  }, []);

  /**
   * Get active (non-dismissed) errors
   */
  const getActiveErrors = useCallback(() => {
    return errorState.errors.filter((error) => !error.dismissed);
  }, [errorState.errors]);

  /**
   * Get errors for a specific analysis
   */
  const getAnalysisErrors = useCallback(
    (analysisId: string) => {
      return errorState.errors.filter(
        (error) => error.analysisId === analysisId && !error.dismissed
      );
    },
    [errorState.errors]
  );

  /**
   * Toggle error panel visibility
   */
  const toggleErrorPanel = useCallback(() => {
    setErrorState((prev) => ({
      ...prev,
      isVisible: !prev.isVisible,
    }));
  }, []);

  /**
   * Retry all recoverable errors
   */
  const retryAllErrors = useCallback(() => {
    const activeErrors = getActiveErrors();
    const recoverableErrors = activeErrors.filter(
      (error) => error.recoverable && error.retryAction
    );

    recoverableErrors.forEach((error) => {
      if (error.retryAction) {
        error.retryAction();
        dismissError(error.id);
      }
    });
  }, [getActiveErrors, dismissError]);

  /**
   * Create convenience methods for common error types
   */
  const addParsingError = useCallback(
    (message: string, field?: string, analysisId?: string) => {
      return addError(ErrorType.PARSING_ERROR, message, { field, analysisId });
    },
    [addError]
  );

  const addNetworkError = useCallback(
    (message: string, retryAction?: () => void) => {
      return addError(ErrorType.NETWORK_ERROR, message, {
        recoverable: true,
        retryAction,
      });
    },
    [addError]
  );

  const addComponentError = useCallback(
    (message: string, component?: string) => {
      return addError(ErrorType.COMPONENT_ERROR, message, {
        component,
        recoverable: false,
      });
    },
    [addError]
  );

  const addMissingDataError = useCallback(
    (message: string, field?: string, analysisId?: string) => {
      return addError(ErrorType.MISSING_DATA, message, {
        field,
        analysisId,
        recoverable: false,
      });
    },
    [addError]
  );

  /**
   * Update error statistics periodically
   */
  useEffect(() => {
    const updateStats = () => {
      const now = new Date();
      const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);

      setErrorState((prev) => ({
        ...prev,
        stats: {
          ...prev.stats,
          recent: prev.errors.filter(
            (e) => e.timestamp > fiveMinutesAgo && !e.dismissed
          ).length,
        },
      }));
    };

    const interval = setInterval(updateStats, 30000); // Update every 30 seconds
    return () => clearInterval(interval);
  }, []);

  return {
    errorState,
    addError,
    addParsingError,
    addNetworkError,
    addComponentError,
    addMissingDataError,
    dismissError,
    clearAllErrors,
    clearAnalysisErrors,
    getActiveErrors,
    getAnalysisErrors,
    toggleErrorPanel,
    retryAllErrors,
  };
};

/**
 * Error context for providing global error handling throughout the app
 */

const GlobalErrorContext = createContext<ReturnType<
  typeof useGlobalErrorHandler
> | null>(null);

export const GlobalErrorProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const errorHandler = useGlobalErrorHandler();

  return React.createElement(
    GlobalErrorContext.Provider,
    { value: errorHandler },
    children
  );
};

export const useGlobalErrors = () => {
  const context = useContext(GlobalErrorContext);
  if (!context) {
    throw new Error(
      'useGlobalErrors must be used within a GlobalErrorProvider'
    );
  }
  return context;
};
