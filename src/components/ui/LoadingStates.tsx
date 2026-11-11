import React from 'react';
import { Analysis } from '../../types/analysis';

interface SkeletonProps {
  className?: string;
}

/**
 * Enhanced skeleton loading component with shimmer effect
 */
export const Skeleton: React.FC<SkeletonProps> = ({ className = '' }) => {
  return (
    <div className={`loading-shimmer bg-secondary-200 rounded ${className}`}>
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/60 to-transparent animate-shimmer" />
    </div>
  );
};

/**
 * Skeleton loading screen for business insights
 */
export const BusinessInsightsSkeleton: React.FC = () => {
  return (
    <div className="space-y-8">
      {/* Header skeleton */}
      <div className="flex items-center space-x-2">
        <Skeleton className="w-6 h-6" />
        <Skeleton className="w-48 h-6" />
      </div>

      {/* Business overview skeleton */}
      <div className="bg-gray-50 rounded-lg p-6 space-y-4">
        <Skeleton className="w-full h-4" />
        <Skeleton className="w-5/6 h-4" />
        <Skeleton className="w-4/5 h-4" />
      </div>

      {/* Insight sections skeleton */}
      {[1, 2, 3, 4].map((section) => (
        <div key={section} className="space-y-4">
          <div className="flex items-center space-x-2">
            <Skeleton className="w-8 h-8 rounded-lg" />
            <Skeleton className="w-32 h-5" />
          </div>
          <div className="space-y-3">
            {[1, 2, 3].map((item) => (
              <div
                key={item}
                className="bg-gray-50 rounded-lg p-4 border-l-4 border-gray-200"
              >
                <Skeleton className="w-full h-4 mb-2" />
                <Skeleton className="w-3/4 h-4" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

/**
 * Skeleton loading screen for customer profile
 */
export const CustomerProfileSkeleton: React.FC = () => {
  return (
    <div className="space-y-6">
      {/* Header skeleton */}
      <div className="flex items-center space-x-2">
        <Skeleton className="w-5 h-5" />
        <Skeleton className="w-40 h-5" />
      </div>

      {/* Company info skeleton */}
      <div className="bg-white rounded-lg border p-6">
        <div className="grid grid-cols-2 gap-6">
          <div className="space-y-4">
            {[1, 2, 3, 4].map((item) => (
              <div key={item} className="space-y-2">
                <Skeleton className="w-24 h-4" />
                <Skeleton className="w-32 h-4" />
              </div>
            ))}
          </div>
          <div className="space-y-4">
            {[1, 2, 3].map((item) => (
              <div key={item} className="space-y-2">
                <Skeleton className="w-20 h-4" />
                <Skeleton className="w-28 h-4" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Analysis progress indicator with real-time status
 */
interface AnalysisProgressProps {
  analysis: Analysis;
  estimatedTime?: number;
  startTime?: Date;
}

export const AnalysisProgress: React.FC<AnalysisProgressProps> = ({
  analysis,
  estimatedTime = 120, // Default 2 minutes
  startTime = new Date(),
}) => {
  const [elapsed, setElapsed] = React.useState(0);
  const [progress, setProgress] = React.useState(0);

  React.useEffect(() => {
    if (analysis.status !== 'PROCESSING') return;

    const interval = setInterval(() => {
      const now = new Date();
      const elapsedSeconds = Math.floor(
        (now.getTime() - startTime.getTime()) / 1000
      );
      setElapsed(elapsedSeconds);

      // Calculate progress (capped at 95% until completion)
      const calculatedProgress = Math.min(
        (elapsedSeconds / estimatedTime) * 100,
        95
      );
      setProgress(calculatedProgress);
    }, 1000);

    return () => clearInterval(interval);
  }, [analysis.status, estimatedTime, startTime]);

  // Set progress to 100% when completed
  React.useEffect(() => {
    if (analysis.status === 'COMPLETED') {
      setProgress(100);
    }
  }, [analysis.status]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const getStatusMessage = () => {
    switch (analysis.status) {
      case 'PROCESSING':
        if (elapsed < 30) return 'Collecting company data...';
        if (elapsed < 60) return 'Analyzing business information...';
        if (elapsed < 90) return 'Generating insights...';
        return 'Finalizing analysis...';
      case 'COMPLETED':
        return 'Analysis completed successfully!';
      case 'FAILED':
        return 'Analysis failed. Please try again.';
      default:
        return 'Preparing analysis...';
    }
  };

  const getStatusColor = () => {
    switch (analysis.status) {
      case 'PROCESSING':
        return 'text-blue-600';
      case 'COMPLETED':
        return 'text-green-600';
      case 'FAILED':
        return 'text-red-600';
      default:
        return 'text-gray-600';
    }
  };

  return (
    <div className="bg-white rounded-lg border p-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-900">
          Analysis Progress
        </h3>
        <span className="text-sm text-gray-500">
          {analysis.analysisType === 'QUICK'
            ? 'Quick Analysis'
            : 'Full Analysis'}
        </span>
      </div>

      {/* Progress bar */}
      <div className="mb-4">
        <div className="flex justify-between text-sm text-gray-600 mb-2">
          <span className={getStatusColor()}>{getStatusMessage()}</span>
          <span>{Math.round(progress)}%</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div
            className={`h-2 rounded-full transition-all duration-1000 ${
              analysis.status === 'COMPLETED'
                ? 'bg-green-500'
                : analysis.status === 'FAILED'
                  ? 'bg-red-500'
                  : 'bg-blue-500'
            }`}
            style={{ width: `${progress}%` }}
          ></div>
        </div>
      </div>

      {/* Time information */}
      <div className="flex justify-between text-sm text-gray-600">
        <span>Elapsed: {formatTime(elapsed)}</span>
        {analysis.status === 'PROCESSING' && (
          <span>
            Est. remaining: {formatTime(Math.max(0, estimatedTime - elapsed))}
          </span>
        )}
        {analysis.status === 'COMPLETED' && analysis.processingTime && (
          <span>
            Total time: {formatTime(Math.round(analysis.processingTime / 1000))}
          </span>
        )}
      </div>

      {/* Processing animation */}
      {analysis.status === 'PROCESSING' && (
        <div className="flex items-center justify-center mt-4 space-x-2">
          <div className="flex space-x-1">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"
                style={{
                  animationDelay: `${i * 0.2}s`,
                  animationDuration: '1s',
                }}
              ></div>
            ))}
          </div>
          <span className="text-sm text-gray-600">Processing...</span>
        </div>
      )}
    </div>
  );
};

/**
 * Smooth transition wrapper for content loading
 */
interface TransitionWrapperProps {
  isLoading: boolean;
  children: React.ReactNode;
  skeleton: React.ReactNode;
}

export const TransitionWrapper: React.FC<TransitionWrapperProps> = ({
  isLoading,
  children,
  skeleton,
}) => {
  return (
    <div className="relative">
      <div
        className={`transition-opacity duration-500 ${
          isLoading
            ? 'opacity-100'
            : 'opacity-0 absolute inset-0 pointer-events-none'
        }`}
      >
        {skeleton}
      </div>
      <div
        className={`transition-opacity duration-500 ${
          isLoading ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {children}
      </div>
    </div>
  );
};
