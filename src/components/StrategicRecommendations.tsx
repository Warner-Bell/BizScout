import React, { useState } from 'react';
import {
  Target,
  Users,
  TrendingUp,
  AlertTriangle,
  Star,
  Clock,
  Zap,
  CheckCircle,
} from 'lucide-react';
import { useAnalysisDisplay } from '../hooks/useAnalysisDisplay';
import {
  AnalysisErrorBoundary,
  LoadingSpinner,
  EmptyState,
  ParseErrorDisplay,
} from './ui/ErrorBoundary';
import type { Analysis } from '../types/analysis';

interface StrategicRecommendationsProps {
  analysis: Analysis;
  sector?: string;
}

/** A recommendation is either a plain string or a structured object. */
type RecommendationEntry =
  | string
  | {
      recommendation?: string;
      priority?: string;
      complexity?: string;
      timeline?: string;
    };

interface RecommendationItemProps {
  recommendation: RecommendationEntry;
  index: number;
  isActionItem?: boolean;
}

/**
 * Enhanced recommendation item with priority and complexity indicators
 */
const RecommendationItem: React.FC<RecommendationItemProps> = ({
  recommendation,
  isActionItem = false,
}) => {
  const [isCompleted, setIsCompleted] = useState(false);

  // Handle both string and object recommendation formats
  const recText =
    typeof recommendation === 'string'
      ? recommendation
      : recommendation.recommendation;
  const priority =
    typeof recommendation === 'object' ? recommendation.priority : null;
  const complexity =
    typeof recommendation === 'object' ? recommendation.complexity : null;
  const timeline =
    typeof recommendation === 'object' ? recommendation.timeline : null;

  const getPriorityIcon = (priority: string) => {
    switch (priority?.toUpperCase()) {
      case 'HIGH':
        return <Star className="w-4 h-4 text-red-500" />;
      case 'MEDIUM':
        return <TrendingUp className="w-4 h-4 text-yellow-500" />;
      case 'LOW':
        return <Target className="w-4 h-4 text-green-500" />;
      default:
        return null;
    }
  };

  const getComplexityIcon = (complexity: string) => {
    switch (complexity?.toUpperCase()) {
      case 'SIMPLE':
        return <Zap className="w-3 h-3 text-green-500" />;
      case 'MODERATE':
        return <Clock className="w-3 h-3 text-yellow-500" />;
      case 'COMPLEX':
        return <AlertTriangle className="w-3 h-3 text-red-500" />;
      default:
        return null;
    }
  };

  return (
    <li
      className={`flex items-start space-x-3 p-3 rounded-lg border transition-colors ${
        isCompleted
          ? 'bg-green-50 border-green-200'
          : 'bg-white border-gray-200 hover:border-gray-300'
      }`}
    >
      {isActionItem && (
        <input
          type="checkbox"
          checked={isCompleted}
          onChange={(e) => setIsCompleted(e.target.checked)}
          className="mt-1 text-green-600 focus:ring-green-500"
        />
      )}

      <div className="flex-1">
        <div className="flex items-start justify-between">
          <span
            className={`text-gray-700 ${isCompleted ? 'line-through text-gray-500' : ''}`}
          >
            {recText}
          </span>

          <div className="flex items-center space-x-2 ml-2">
            {priority && getPriorityIcon(priority)}
            {complexity && getComplexityIcon(complexity)}
          </div>
        </div>

        {timeline && (
          <div className="mt-1 text-xs text-gray-500">Timeline: {timeline}</div>
        )}

        {(priority || complexity) && (
          <div className="mt-1 flex items-center space-x-2 text-xs">
            {priority && (
              <span
                className={`px-2 py-1 rounded-full ${
                  priority.toUpperCase() === 'HIGH'
                    ? 'bg-red-100 text-red-700'
                    : priority.toUpperCase() === 'MEDIUM'
                      ? 'bg-yellow-100 text-yellow-700'
                      : 'bg-green-100 text-green-700'
                }`}
              >
                {priority} Priority
              </span>
            )}
            {complexity && (
              <span
                className={`px-2 py-1 rounded-full ${
                  complexity.toUpperCase() === 'COMPLEX'
                    ? 'bg-red-100 text-red-700'
                    : complexity.toUpperCase() === 'MODERATE'
                      ? 'bg-yellow-100 text-yellow-700'
                      : 'bg-green-100 text-green-700'
                }`}
              >
                {complexity}
              </span>
            )}
          </div>
        )}
      </div>
    </li>
  );
};

interface EnhancedRecommendation {
  text: string;
  priority: 'High' | 'Medium' | 'Low';
  effort: 'Low' | 'Medium' | 'High';
  impact: 'High' | 'Medium' | 'Low';
  timeline: '30-days' | '60-days' | '90-days';
  cost: '$' | '$$' | '$$$' | '$$$$';
}

const StrategicRecommendations: React.FC<StrategicRecommendationsProps> = ({
  analysis,
  sector = 'technology',
}) => {
  const { state, parsedData, getFieldError, hasFieldData } =
    useAnalysisDisplay(analysis);
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'list' | 'matrix' | 'timeline'>(
    'matrix'
  );

  // Extract data before any early returns (hooks must be called unconditionally).
  // recommendations/priorities are memoized so their array identity is stable
  // across renders and doesn't churn the useMemo below (react-hooks/exhaustive-deps).
  const recommendationsData = React.useMemo(
    () =>
      parsedData.recommendations || {
        recommendations: [],
        priorities: [],
        suggestedActions: [],
      },
    [parsedData.recommendations]
  );
  const recommendations = React.useMemo(
    () => recommendationsData.recommendations || [],
    [recommendationsData]
  );
  const priorities = React.useMemo(
    () => recommendationsData.priorities || [],
    [recommendationsData]
  );
  const suggestedActions = recommendationsData.suggestedActions || [];

  // Enhance recommendations with effort/impact classification (must be before early returns)
  const enhancedRecommendations = React.useMemo(
    () =>
      enhanceRecommendations(
        [...recommendations, ...priorities],
        parsedData.riskAssessment,
        parsedData.insights
      ),
    [
      recommendations,
      priorities,
      parsedData.riskAssessment,
      parsedData.insights,
    ]
  );

  // Handle loading state
  if (state.isLoading) {
    return <LoadingSpinner message="Loading strategic recommendations..." />;
  }

  // Handle parsing errors
  const recommendationsError = getFieldError('recommendations');
  if (recommendationsError) {
    return (
      <ParseErrorDisplay
        error={recommendationsError}
        fieldName="strategic recommendations"
      />
    );
  }

  // Handle empty data
  if (!hasFieldData('recommendations')) {
    return (
      <EmptyState
        message="No strategic recommendations available"
        description="Analysis completed but no strategic recommendations were generated"
        icon={<Target className="w-6 h-6 text-gray-400" />}
      />
    );
  }

  // Categorize by effort/impact matrix
  const quickWins = enhancedRecommendations.filter(
    (r) => r.impact === 'High' && r.effort === 'Low'
  );
  const strategicInitiatives = enhancedRecommendations.filter(
    (r) => r.impact === 'High' && r.effort === 'High'
  );
  const fillIns = enhancedRecommendations.filter(
    (r) => r.impact === 'Low' && r.effort === 'Low'
  );
  const considerCarefully = enhancedRecommendations.filter(
    (r) => r.impact === 'Low' && r.effort === 'High'
  );

  // Group by timeline
  const thirtyDayPlan = enhancedRecommendations.filter(
    (r) => r.timeline === '30-days'
  );
  const sixtyDayPlan = enhancedRecommendations.filter(
    (r) => r.timeline === '60-days'
  );
  const ninetyDayPlan = enhancedRecommendations.filter(
    (r) => r.timeline === '90-days'
  );

  // Generate follow-up action items based on analysis type and sector
  const getFollowUpActions = () => {
    const baseActions = [
      'Schedule a follow-up review once new public filings or announcements are available',
      'Cross-check key facts (leadership, financials, ownership) against a second independent source',
      'Flag this company for periodic re-analysis if it is a high-priority target',
    ];

    const sectorActions = {
      GOVTECH: [
        'Check for FedRAMP/StateRAMP authorization status and government contract history',
        'Review public procurement records for past government engagements',
      ],
      PUBLIC_SECTOR: [
        'Check for FedRAMP/StateRAMP authorization status and government contract history',
        'Review public procurement records for past government engagements',
      ],
      HEALTHCARE: [
        'Review public HIPAA compliance posture and any reported data incidents',
        'Check for FDA filings or clinical trial registrations if applicable',
      ],
      FINANCIAL: [
        'Check for PCI DSS or financial services regulatory disclosures',
        'Review SEC filings (10-K/10-Q) if publicly traded',
      ],
    };

    return [
      ...baseActions,
      ...(sectorActions[sector as keyof typeof sectorActions] || []),
    ];
  };

  const followUpActions = getFollowUpActions();

  // Filter recommendations by priority
  const filterRecommendationsByPriority = (recs: RecommendationEntry[]) => {
    if (priorityFilter === 'all') return recs;
    return recs.filter((rec) => {
      const priority =
        typeof rec === 'object' ? rec.priority?.toUpperCase() : null;
      return priority === priorityFilter.toUpperCase();
    });
  };

  return (
    <AnalysisErrorBoundary>
      <div className="space-y-6">
        {/* View Mode Selector */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-2">
            <Target className="w-5 h-5 text-blue-600" />
            <h3 className="text-lg font-semibold text-gray-900">
              Strategic Recommendations
            </h3>
          </div>
          <div className="flex items-center space-x-2">
            <span className="text-sm text-gray-600">View:</span>
            <div className="flex space-x-1 bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setViewMode('matrix')}
                className={`px-3 py-1 text-sm rounded-md transition-colors ${
                  viewMode === 'matrix'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-800'
                }`}
              >
                Matrix
              </button>
              <button
                onClick={() => setViewMode('timeline')}
                className={`px-3 py-1 text-sm rounded-md transition-colors ${
                  viewMode === 'timeline'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-800'
                }`}
              >
                Timeline
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`px-3 py-1 text-sm rounded-md transition-colors ${
                  viewMode === 'list'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-800'
                }`}
              >
                List
              </button>
            </div>
          </div>
        </div>

        {/* Effort/Impact Matrix View */}
        {viewMode === 'matrix' && (
          <div className="mb-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Quick Wins - High Impact, Low Effort */}
              <div className="bg-gradient-to-br from-green-50 to-emerald-50 border-2 border-green-300 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center space-x-2 mb-4">
                  <div className="p-2 bg-green-600 rounded-lg">
                    <Zap className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h4 className="font-bold text-green-900">Quick Wins</h4>
                    <p className="text-xs text-green-700">
                      High Impact • Low Effort
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {quickWins.length > 0 ? (
                    quickWins.map((rec, idx) => (
                      <EnhancedRecommendationCard
                        key={idx}
                        recommendation={rec}
                      />
                    ))
                  ) : (
                    <p className="text-sm text-green-700 italic">
                      No quick wins identified
                    </p>
                  )}
                </div>
              </div>

              {/* Strategic Initiatives - High Impact, High Effort */}
              <div className="bg-gradient-to-br from-blue-50 to-indigo-50 border-2 border-blue-300 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center space-x-2 mb-4">
                  <div className="p-2 bg-blue-600 rounded-lg">
                    <Target className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h4 className="font-bold text-blue-900">
                      Strategic Initiatives
                    </h4>
                    <p className="text-xs text-blue-700">
                      High Impact • High Effort
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {strategicInitiatives.length > 0 ? (
                    strategicInitiatives.map((rec, idx) => (
                      <EnhancedRecommendationCard
                        key={idx}
                        recommendation={rec}
                      />
                    ))
                  ) : (
                    <p className="text-sm text-blue-700 italic">
                      No strategic initiatives identified
                    </p>
                  )}
                </div>
              </div>

              {/* Fill Ins - Low Impact, Low Effort */}
              <div className="bg-gradient-to-br from-gray-50 to-slate-50 border-2 border-gray-300 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center space-x-2 mb-4">
                  <div className="p-2 bg-gray-600 rounded-lg">
                    <Clock className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h4 className="font-bold text-gray-900">Fill Ins</h4>
                    <p className="text-xs text-gray-700">
                      Low Impact • Low Effort
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {fillIns.length > 0 ? (
                    fillIns.map((rec, idx) => (
                      <EnhancedRecommendationCard
                        key={idx}
                        recommendation={rec}
                      />
                    ))
                  ) : (
                    <p className="text-sm text-gray-700 italic">
                      No fill-in tasks identified
                    </p>
                  )}
                </div>
              </div>

              {/* Consider Carefully - Low Impact, High Effort */}
              <div className="bg-gradient-to-br from-yellow-50 to-amber-50 border-2 border-yellow-300 rounded-xl p-5 shadow-sm hover:shadow-md transition-shadow">
                <div className="flex items-center space-x-2 mb-4">
                  <div className="p-2 bg-yellow-600 rounded-lg">
                    <AlertTriangle className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <h4 className="font-bold text-yellow-900">
                      Consider Carefully
                    </h4>
                    <p className="text-xs text-yellow-700">
                      Low Impact • High Effort
                    </p>
                  </div>
                </div>
                <div className="space-y-2">
                  {considerCarefully.length > 0 ? (
                    considerCarefully.map((rec, idx) => (
                      <EnhancedRecommendationCard
                        key={idx}
                        recommendation={rec}
                      />
                    ))
                  ) : (
                    <p className="text-sm text-yellow-700 italic">
                      No items in this category
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Timeline View */}
        {viewMode === 'timeline' && (
          <div className="mb-8 space-y-6">
            <TimelineSection
              title="30-Day Plan"
              subtitle="Immediate Actions"
              recommendations={thirtyDayPlan}
              color="green"
              icon={<Zap className="w-5 h-5" />}
            />
            <TimelineSection
              title="60-Day Plan"
              subtitle="Short-term Goals"
              recommendations={sixtyDayPlan}
              color="blue"
              icon={<Target className="w-5 h-5" />}
            />
            <TimelineSection
              title="90-Day Plan"
              subtitle="Strategic Objectives"
              recommendations={ninetyDayPlan}
              color="purple"
              icon={<TrendingUp className="w-5 h-5" />}
            />
          </div>
        )}

        {/* List View (Original) */}
        {viewMode === 'list' && (
          <div>
            {/* Priority Filter */}
            <div className="flex items-center space-x-2 mb-6">
              <Star className="w-4 h-4 text-gray-500" />
              <span className="text-sm font-medium text-gray-700">
                Filter by priority:
              </span>
              <div className="flex space-x-1">
                {[
                  { key: 'all', label: 'All Recommendations' },
                  { key: 'high', label: 'High Priority' },
                  { key: 'medium', label: 'Medium Priority' },
                  { key: 'low', label: 'Low Priority' },
                ].map((filter) => (
                  <button
                    key={filter.key}
                    onClick={() => setPriorityFilter(filter.key)}
                    className={`px-3 py-1 text-sm rounded-md transition-colors ${
                      priorityFilter === filter.key
                        ? 'bg-blue-100 text-blue-700 border border-blue-200'
                        : 'text-gray-600 hover:text-gray-800 hover:bg-gray-100'
                    }`}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            </div>
            {/* AI-Generated Recommendations */}
            <section>
              <div className="flex items-center mb-4">
                <Target className="w-5 h-5 text-blue-600 mr-2" />
                <h3 className="text-lg font-semibold text-gray-900">
                  AI Strategic Insights
                </h3>
              </div>
              <div className="bg-blue-50 rounded-lg p-4">
                {(() => {
                  const allRecommendations = [
                    ...recommendations,
                    ...priorities,
                  ];
                  const filteredRecs =
                    filterRecommendationsByPriority(allRecommendations);
                  return filteredRecs.length > 0 ? (
                    <ul className="space-y-3">
                      {filteredRecs.map((rec, index) => (
                        <RecommendationItem
                          key={index}
                          recommendation={rec}
                          index={index}
                        />
                      ))}
                    </ul>
                  ) : (
                    <div className="text-center py-4">
                      <Target className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                      <p className="text-gray-500">
                        {priorityFilter === 'all'
                          ? 'No strategic recommendations available'
                          : `No ${priorityFilter} priority recommendations`}
                      </p>
                    </div>
                  );
                })()}
              </div>
            </section>

            {/* Follow-Up Action Items */}
            <section>
              <div className="flex items-center mb-4">
                <Users className="w-5 h-5 text-green-600 mr-2" />
                <h3 className="text-lg font-semibold text-gray-900">
                  Follow-Up Action Items
                </h3>
              </div>
              <div className="bg-green-50 rounded-lg p-4">
                <ul className="space-y-3">
                  {followUpActions.map((action, index) => (
                    <RecommendationItem
                      key={index}
                      recommendation={action}
                      index={index}
                      isActionItem={true}
                    />
                  ))}
                </ul>
              </div>
            </section>

            {/* Next Conversation Talking Points */}
            <section>
              <div className="flex items-center mb-4">
                <TrendingUp className="w-5 h-5 text-purple-600 mr-2" />
                <h3 className="text-lg font-semibold text-gray-900">
                  Conversation Talking Points
                </h3>
              </div>
              <div className="bg-purple-50 rounded-lg p-4">
                <ul className="space-y-2">
                  <li className="text-gray-700">
                    • &quot;Based on our analysis, this company appears to be
                    positioned for near-term growth in its core segment&quot;
                  </li>
                  <li className="text-gray-700">
                    • &quot;Their competitive positioning relative to named
                    peers suggests specific areas of differentiation worth
                    probing further&quot;
                  </li>
                  <li className="text-gray-700">
                    • &quot;Let&apos;s discuss how the identified risks might
                    affect the terms of engagement&quot;
                  </li>
                  <li className="text-gray-700">
                    • &quot;I&apos;d like to propose a follow-up review once
                    additional public filings or announcements are
                    available&quot;
                  </li>
                </ul>
              </div>
            </section>

            {/* Risk Mitigation */}
            <section>
              <div className="flex items-center mb-4">
                <AlertTriangle className="w-5 h-5 text-yellow-600 mr-2" />
                <h3 className="text-lg font-semibold text-gray-900">
                  Risk Mitigation
                </h3>
              </div>
              <div className="bg-yellow-50 rounded-lg p-4">
                <ul className="space-y-2">
                  <li className="text-gray-700">
                    • Track public financial or funding signals for early
                    warning of budget or runway issues
                  </li>
                  <li className="text-gray-700">
                    • Monitor regulatory filings and news for compliance
                    developments
                  </li>
                  <li className="text-gray-700">
                    • Set a recurring reminder to re-run this analysis as new
                    public information becomes available
                  </li>
                  <li className="text-gray-700">
                    • Schedule periodic reputational and legal-record checks
                  </li>
                </ul>
              </div>
            </section>

            {/* Suggested Next Actions */}
            {suggestedActions.length > 0 && (
              <section>
                <div className="flex items-center mb-4">
                  <CheckCircle className="w-5 h-5 text-indigo-600 mr-2" />
                  <h3 className="text-lg font-semibold text-gray-900">
                    Suggested Next Actions
                  </h3>
                </div>
                <div className="bg-indigo-50 rounded-lg p-4">
                  <div className="flex flex-wrap gap-2">
                    {suggestedActions.map((action, index) => (
                      <span
                        key={index}
                        className="px-3 py-1 bg-white rounded-full text-sm text-gray-700 border border-indigo-200 hover:border-indigo-300 transition-colors"
                      >
                        {action}
                      </span>
                    ))}
                  </div>
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </AnalysisErrorBoundary>
  );
};

/**
 * Enhanced Recommendation Card with effort/impact indicators
 */
const EnhancedRecommendationCard: React.FC<{
  recommendation: EnhancedRecommendation;
}> = ({ recommendation }) => {
  return (
    <div className="bg-white rounded-lg p-3 border border-gray-200 hover:border-gray-300 transition-colors">
      <p className="text-sm text-gray-800 mb-2">{recommendation.text}</p>
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2 flex-wrap gap-1">
          <span
            className={`px-2 py-0.5 text-xs rounded-full ${
              recommendation.impact === 'High'
                ? 'bg-green-100 text-green-700'
                : recommendation.impact === 'Medium'
                  ? 'bg-yellow-100 text-yellow-700'
                  : 'bg-gray-100 text-gray-700'
            }`}
          >
            {recommendation.impact} Impact
          </span>
          <span
            className={`px-2 py-0.5 text-xs rounded-full ${
              recommendation.effort === 'Low'
                ? 'bg-green-100 text-green-700'
                : recommendation.effort === 'Medium'
                  ? 'bg-yellow-100 text-yellow-700'
                  : 'bg-red-100 text-red-700'
            }`}
          >
            {recommendation.effort} Effort
          </span>
          <span className="px-2 py-0.5 text-xs rounded-full bg-blue-100 text-blue-700">
            {recommendation.timeline.replace('-', ' ')}
          </span>
        </div>
        <span className="text-xs text-gray-500">{recommendation.cost}</span>
      </div>
    </div>
  );
};

/**
 * Timeline Section Component
 */
const TimelineSection: React.FC<{
  title: string;
  subtitle: string;
  recommendations: EnhancedRecommendation[];
  color: 'green' | 'blue' | 'purple';
  icon: React.ReactNode;
}> = ({ title, subtitle, recommendations, color, icon }) => {
  const colorClasses = {
    green: {
      bg: 'from-green-50 to-emerald-50',
      border: 'border-green-300',
      text: 'text-green-900',
      iconBg: 'bg-green-600',
    },
    blue: {
      bg: 'from-blue-50 to-indigo-50',
      border: 'border-blue-300',
      text: 'text-blue-900',
      iconBg: 'bg-blue-600',
    },
    purple: {
      bg: 'from-purple-50 to-violet-50',
      border: 'border-purple-300',
      text: 'text-purple-900',
      iconBg: 'bg-purple-600',
    },
  };

  const classes = colorClasses[color];

  return (
    <div
      className={`bg-gradient-to-br ${classes.bg} border-2 ${classes.border} rounded-xl p-5 shadow-sm`}
    >
      <div className="flex items-center space-x-3 mb-4">
        <div className={`p-2 ${classes.iconBg} rounded-lg text-white`}>
          {icon}
        </div>
        <div>
          <h4 className={`font-bold ${classes.text}`}>{title}</h4>
          <p className="text-xs text-gray-600">{subtitle}</p>
        </div>
      </div>
      <div className="space-y-2">
        {recommendations.length > 0 ? (
          recommendations.map((rec, idx) => (
            <EnhancedRecommendationCard key={idx} recommendation={rec} />
          ))
        ) : (
          <p className="text-sm text-gray-600 italic">
            No recommendations for this timeframe
          </p>
        )}
      </div>
    </div>
  );
};

/**
 * Enhance recommendations with effort/impact classification
 */
function enhanceRecommendations(
  recommendations: RecommendationEntry[],
  riskAssessment: unknown,
  insights: unknown
): EnhancedRecommendation[] {
  return recommendations.map((rec) => {
    const text =
      typeof rec === 'string' ? rec : rec.recommendation || String(rec);

    // Classify based on content
    const { impact, effort, timeline, cost } = classifyRecommendation(
      text,
      riskAssessment,
      insights
    );

    return {
      text,
      priority:
        impact === 'High' ? 'High' : impact === 'Medium' ? 'Medium' : 'Low',
      effort,
      impact,
      timeline,
      cost,
    };
  });
}

/**
 * Classify recommendation based on content analysis
 */
function classifyRecommendation(
  text: string,
  _riskAssessment: unknown,
  _insights: unknown
): {
  impact: 'High' | 'Medium' | 'Low';
  effort: 'Low' | 'Medium' | 'High';
  timeline: '30-days' | '60-days' | '90-days';
  cost: '$' | '$$' | '$$$' | '$$$$';
} {
  // Determine impact - AWS services and business outcomes indicate high impact
  let impact: 'High' | 'Medium' | 'Low' = 'High'; // Default to High for strategic recommendations
  if (
    /critical|essential|urgent|high priority|significant|major/i.test(text) ||
    /migration|transformation|modernization|compliance|fedramp|security/i.test(
      text
    ) ||
    /cost reduction|cost savings|efficiency|performance|scalability/i.test(
      text
    ) ||
    /govcloud|bedrock|aurora|lambda|cloudfront/i.test(text)
  ) {
    impact = 'High';
  } else if (/minor|small|incremental|optional|consider/i.test(text)) {
    impact = 'Low';
  }

  // Determine effort based on service complexity and implementation scope
  let effort: 'Low' | 'Medium' | 'High' = 'Medium';

  // Low effort - monitoring, analysis, configuration tools
  if (
    /cost explorer|trusted advisor|cloudwatch|config|security hub/i.test(
      text
    ) ||
    /review|assess|evaluate|analyze|monitor|enable|configure/i.test(text) ||
    /simple|quick|easy|straightforward/i.test(text)
  ) {
    effort = 'Low';
  }
  // High effort - migrations, new architectures, major implementations
  else if (
    /govcloud|migration|transformation|modernization|rebuild|redesign/i.test(
      text
    ) ||
    /complex|comprehensive|full|complete|infrastructure/i.test(text) ||
    /aurora|rds|lambda.*api gateway|microservices/i.test(text)
  ) {
    effort = 'High';
  }
  // Medium effort - single service implementations
  else if (/bedrock|connect|cloudfront|waf|cdk|cloudformation/i.test(text)) {
    effort = 'Medium';
  }

  // Determine timeline based on effort
  let timeline: '30-days' | '60-days' | '90-days' = '60-days';
  if (effort === 'Low' || /immediate|urgent|quick/i.test(text)) {
    timeline = '30-days';
  } else if (
    effort === 'High' ||
    /long-term|strategic|comprehensive/i.test(text)
  ) {
    timeline = '90-days';
  }

  // Determine cost based on service type and effort
  let cost: '$' | '$$' | '$$$' | '$$$$' = '$$';
  if (
    /free|no cost|included|cost explorer|trusted advisor/i.test(text) ||
    (effort === 'Low' && !/bedrock|aurora|connect/i.test(text))
  ) {
    cost = '$';
  } else if (
    /govcloud|enterprise|comprehensive|full migration|transformation/i.test(
      text
    ) ||
    effort === 'High'
  ) {
    cost = '$$$$';
  } else if (
    /bedrock|aurora|connect|significant|major|substantial/i.test(text)
  ) {
    cost = '$$$';
  }

  return { impact, effort, timeline, cost };
}

export default StrategicRecommendations;
