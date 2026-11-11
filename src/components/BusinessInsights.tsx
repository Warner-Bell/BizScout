import React from 'react';
import {
  TrendingUp,
  Target,
  AlertTriangle,
  Lightbulb,
  CheckCircle,
} from 'lucide-react';
import { useAnalysisDisplay } from '../hooks/useAnalysisDisplay';
import {
  AnalysisErrorBoundary,
  EmptyState,
  ParseErrorDisplay,
} from './ui/ErrorBoundary';
import {
  BusinessInsightsSkeleton,
  AnalysisProgress,
  TransitionWrapper,
} from './ui/LoadingStates';
import type { Analysis } from '../types/analysis';
import InsightItem from './InsightItem';

interface BusinessInsightsProps {
  analysis: Analysis;
}

interface InsightSectionProps {
  title: string;
  items: string[];
  icon: React.ReactNode;
  colorClass: string;
  emptyMessage: string;
}

/**
 * Reusable insight section component
 */
const InsightSection: React.FC<InsightSectionProps> = ({
  title,
  items,
  icon,
  colorClass,
  emptyMessage,
}) => {
  if (!items || items.length === 0) {
    return (
      <div className="bg-gray-50 rounded-lg p-4 text-center">
        <p className="text-gray-500 text-sm">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center space-x-2 mb-4">
        <div className={`p-2 rounded-lg ${colorClass}`}>{icon}</div>
        <h4 className="text-lg font-semibold text-gray-900">{title}</h4>
      </div>
      <div className="space-y-3">
        {items.map((item, index) => (
          <InsightItem
            key={index}
            content={item}
            className={`${colorClass.replace('bg-', 'bg-').replace('-600', '-50')} border-l-4 ${colorClass.replace('bg-', 'border-').replace('-600', '-600')}`}
          />
        ))}
      </div>
    </div>
  );
};

const BusinessInsights: React.FC<BusinessInsightsProps> = ({ analysis }) => {
  const { state, parsedData, getFieldError, hasFieldData } =
    useAnalysisDisplay(analysis);

  // Handle loading state with enhanced progress tracking
  if (state.isLoading) {
    return (
      <div className="space-y-6">
        {analysis.status === 'PROCESSING' && (
          <AnalysisProgress
            analysis={analysis}
            estimatedTime={analysis.analysisType === 'QUICK' ? 60 : 120}
          />
        )}
        <BusinessInsightsSkeleton />
      </div>
    );
  }

  // Handle parsing errors
  const insightsError = getFieldError('insights');
  if (insightsError) {
    return (
      <ParseErrorDisplay error={insightsError} fieldName="business insights" />
    );
  }

  // Handle empty data
  if (!hasFieldData('insights')) {
    return (
      <EmptyState
        message="No business insights available"
        description="Analysis completed but no business insights were generated"
        icon={<TrendingUp className="w-6 h-6 text-gray-400" />}
      />
    );
  }

  const insights = parsedData.insights!;

  return (
    <AnalysisErrorBoundary>
      <TransitionWrapper
        isLoading={state.isLoading}
        skeleton={<BusinessInsightsSkeleton />}
      >
        <div className="space-y-8">
          {/* Business Overview */}
          <section>
            <div className="flex items-center space-x-2 mb-6">
              <TrendingUp className="w-6 h-6 text-blue-600" />
              <h3 className="text-xl font-bold text-gray-900">
                Business Overview
              </h3>
            </div>

            {insights.businessOverview &&
            insights.businessOverview.length > 0 ? (
              <div className="bg-blue-50 rounded-lg p-6">
                <div className="space-y-4">
                  {insights.businessOverview.map((overview, index) => (
                    <div key={index} className="flex items-start space-x-3">
                      <div className="w-2 h-2 bg-blue-600 rounded-full mt-2 flex-shrink-0"></div>
                      <p className="text-gray-700 leading-relaxed">
                        {overview}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="bg-gray-50 rounded-lg p-6 text-center">
                <p className="text-gray-500">No business overview available</p>
              </div>
            )}
          </section>

          {/* Key Strengths */}
          <section>
            <InsightSection
              title="Key Strengths"
              items={insights.keyStrengths || []}
              icon={<CheckCircle className="w-5 h-5 text-white" />}
              colorClass="bg-green-600"
              emptyMessage="No key strengths identified"
            />
          </section>

          {/* Current Challenges */}
          <section>
            <InsightSection
              title="Current Challenges"
              items={insights.challenges || []}
              icon={<AlertTriangle className="w-5 h-5 text-white" />}
              colorClass="bg-orange-600"
              emptyMessage="No current challenges identified"
            />
          </section>

          {/* Market Opportunities */}
          <section>
            <InsightSection
              title="Market Opportunities"
              items={insights.opportunities || []}
              icon={<Target className="w-5 h-5 text-white" />}
              colorClass="bg-purple-600"
              emptyMessage="No market opportunities identified"
            />
          </section>

          {/* Strategic Recommendations */}
          <section>
            <InsightSection
              title="Strategic Recommendations"
              items={insights.recommendations || []}
              icon={<Lightbulb className="w-5 h-5 text-white" />}
              colorClass="bg-indigo-600"
              emptyMessage="No strategic recommendations available"
            />
          </section>

          {/* Analysis Metadata */}
          {analysis.confidenceScore && (
            <section className="mt-8 pt-6 border-t border-gray-200">
              <div className="flex items-center justify-between text-sm text-gray-600">
                <div className="flex items-center space-x-4">
                  <span>Confidence Score: {analysis.confidenceScore}%</span>
                  {analysis.generatedAt && (
                    <span>
                      Generated:{' '}
                      {new Date(analysis.generatedAt).toLocaleString()}
                    </span>
                  )}
                </div>
                {analysis.processingTime && (
                  <span>
                    Processing Time:{' '}
                    {Math.round(analysis.processingTime / 1000)}s
                  </span>
                )}
              </div>
            </section>
          )}
        </div>
      </TransitionWrapper>
    </AnalysisErrorBoundary>
  );
};

export default BusinessInsights;
