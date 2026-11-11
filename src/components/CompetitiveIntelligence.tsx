import React, { useState } from 'react';
import {
  Users,
  TrendingUp,
  Shield,
  Target,
  Building,
  ChevronDown,
  ChevronRight,
  Info,
} from 'lucide-react';
import { useAnalysisDisplay } from '../hooks/useAnalysisDisplay';
import {
  AnalysisErrorBoundary,
  LoadingSpinner,
  EmptyState,
  ParseErrorDisplay,
} from './ui/ErrorBoundary';
import type { Analysis } from '../types/analysis';

interface CompetitiveIntelligenceProps {
  analysis: Analysis;
  sector?: string;
}

/** A competitor is either a plain name string or a structured object. */
type CompetitorEntry =
  | string
  | {
      name?: string;
      relationship?: string;
      strengths?: string[];
      weaknesses?: string[];
    };

interface ExpandableCompetitorCardProps {
  competitor: CompetitorEntry;
  index: number;
  confidenceScore?: number;
}

/**
 * Interactive competitor card with expandable details
 */
const ExpandableCompetitorCard: React.FC<ExpandableCompetitorCardProps> = ({
  competitor,
  index: _index,
  confidenceScore,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const competitorName =
    typeof competitor === 'string' ? competitor : competitor.name;
  const hasDetails =
    typeof competitor === 'object' &&
    (competitor.relationship || competitor.strengths || competitor.weaknesses);

  return (
    <div className="bg-white rounded-md border border-purple-200 hover:border-purple-300 transition-all duration-200 hover:shadow-md">
      <div
        className={`p-3 ${hasDetails ? 'cursor-pointer' : ''}`}
        onClick={() => hasDetails && setIsExpanded(!isExpanded)}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Building className="w-4 h-4 text-purple-600" />
            <div className="font-medium text-gray-900">{competitorName}</div>
            {confidenceScore && (
              <div className="flex items-center space-x-1">
                <Info className="w-3 h-3 text-gray-400" />
                <span className="text-xs text-gray-500">
                  {confidenceScore}%
                </span>
              </div>
            )}
          </div>
          {hasDetails && (
            <div className="text-purple-600">
              {isExpanded ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </div>
          )}
        </div>

        {typeof competitor === 'object' && competitor.relationship && (
          <div className="text-sm text-gray-600 mt-1">
            {competitor.relationship}
          </div>
        )}
      </div>

      {isExpanded && hasDetails && (
        <div className="px-3 pb-3 border-t border-purple-100">
          <div className="pt-3 space-y-2">
            {competitor.strengths && (
              <div>
                <h5 className="text-xs font-medium text-green-700 mb-1">
                  Strengths
                </h5>
                <ul className="text-xs text-gray-600 space-y-1">
                  {competitor.strengths.map((strength: string, idx: number) => (
                    <li key={idx}>• {strength}</li>
                  ))}
                </ul>
              </div>
            )}
            {competitor.weaknesses && (
              <div>
                <h5 className="text-xs font-medium text-red-700 mb-1">
                  Weaknesses
                </h5>
                <ul className="text-xs text-gray-600 space-y-1">
                  {competitor.weaknesses.map(
                    (weakness: string, idx: number) => (
                      <li key={idx}>• {weakness}</li>
                    )
                  )}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const CompetitiveIntelligence: React.FC<CompetitiveIntelligenceProps> = ({
  analysis,
  sector = 'technology',
}) => {
  const { state, parsedData, getFieldError, hasFieldData } =
    useAnalysisDisplay(analysis);
  const [selectedSection, setSelectedSection] = useState<string>('all');

  // Handle loading state
  if (state.isLoading) {
    return <LoadingSpinner message="Loading competitive analysis..." />;
  }

  // Handle parsing errors
  const competitiveError = getFieldError('competitiveAnalysis');
  if (competitiveError) {
    return (
      <ParseErrorDisplay
        error={competitiveError}
        fieldName="competitive analysis"
      />
    );
  }

  // Handle empty data
  if (!hasFieldData('competitiveAnalysis')) {
    return (
      <EmptyState
        message="No competitive analysis available"
        description="Analysis completed but no competitive intelligence was generated"
        icon={<Users className="w-6 h-6 text-gray-400" />}
      />
    );
  }

  const competitiveAnalysis = parsedData.competitiveAnalysis!;
  const competitors = competitiveAnalysis.competitors || [];
  const marketPosition = competitiveAnalysis.marketPosition || '';
  const differentiators = competitiveAnalysis.differentiators || [];
  const threats = competitiveAnalysis.threats || [];
  const opportunities = competitiveAnalysis.opportunities || [];

  return (
    <AnalysisErrorBoundary>
      <div className="space-y-6">
        {/* Section Filter */}
        <div className="flex items-center space-x-2 mb-6">
          <span className="text-sm font-medium text-gray-700">View:</span>
          <div className="flex space-x-1">
            {[
              { key: 'all', label: 'All Sections' },
              { key: 'position', label: 'Market Position' },
              { key: 'competitors', label: 'Competitors' },
              { key: 'advantages', label: 'Advantages' },
              { key: 'threats', label: 'Threats' },
            ].map((section) => (
              <button
                key={section.key}
                onClick={() => setSelectedSection(section.key)}
                className={`px-3 py-1 text-sm rounded-md transition-colors ${
                  selectedSection === section.key
                    ? 'bg-purple-100 text-purple-700 border border-purple-200'
                    : 'text-gray-600 hover:text-gray-800 hover:bg-gray-100'
                }`}
              >
                {section.label}
              </button>
            ))}
          </div>
        </div>
        {/* Market Position */}
        {(selectedSection === 'all' || selectedSection === 'position') && (
          <section>
            <div className="flex items-center mb-4">
              <Target className="w-5 h-5 text-blue-600 mr-2" />
              <h3 className="text-lg font-semibold text-gray-900">
                Market Position
              </h3>
            </div>
            <div className="bg-blue-50 rounded-lg p-4">
              {marketPosition ? (
                <p className="text-gray-700">{marketPosition}</p>
              ) : (
                <p className="text-gray-500 italic">
                  No market position data available
                </p>
              )}
            </div>
          </section>
        )}

        {/* Key Competitors */}
        {(selectedSection === 'all' || selectedSection === 'competitors') && (
          <section>
            <div className="flex items-center mb-4">
              <Users className="w-5 h-5 text-purple-600 mr-2" />
              <h3 className="text-lg font-semibold text-gray-900">
                Key Competitors
              </h3>
            </div>
            <div className="bg-purple-50 rounded-lg p-4">
              {competitors.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {competitors.map((competitor, index) => (
                    <ExpandableCompetitorCard
                      key={index}
                      competitor={competitor}
                      index={index}
                      confidenceScore={analysis.confidenceScore}
                    />
                  ))}
                </div>
              ) : (
                <div className="text-center py-4">
                  <Users className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-gray-500">No competitor data available</p>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Competitive Advantages & Threats */}
        {(selectedSection === 'all' ||
          selectedSection === 'advantages' ||
          selectedSection === 'threats') && (
          <div className="grid md:grid-cols-2 gap-6">
            {(selectedSection === 'all' ||
              selectedSection === 'advantages') && (
              <section>
                <div className="flex items-center mb-4">
                  <Shield className="w-5 h-5 text-green-600 mr-2" />
                  <h3 className="text-lg font-semibold text-gray-900">
                    Competitive Advantages
                  </h3>
                </div>
                <div className="bg-green-50 rounded-lg p-4">
                  {differentiators.length > 0 ? (
                    <ul className="space-y-2">
                      {differentiators.map((advantage, index) => (
                        <li key={index} className="flex items-start">
                          <div className="w-2 h-2 bg-green-600 rounded-full mt-2 mr-3 flex-shrink-0"></div>
                          <span className="text-gray-700">{advantage}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="text-center py-4">
                      <Shield className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                      <p className="text-gray-500">
                        No competitive advantages identified
                      </p>
                    </div>
                  )}
                </div>
              </section>
            )}

            {(selectedSection === 'all' || selectedSection === 'threats') && (
              <section>
                <div className="flex items-center mb-4">
                  <TrendingUp className="w-5 h-5 text-red-600 mr-2" />
                  <h3 className="text-lg font-semibold text-gray-900">
                    Competitive Threats
                  </h3>
                </div>
                <div className="bg-red-50 rounded-lg p-4">
                  {threats.length > 0 ? (
                    <ul className="space-y-2">
                      {threats.map((threat, index) => (
                        <li key={index} className="flex items-start">
                          <div className="w-2 h-2 bg-red-600 rounded-full mt-2 mr-3 flex-shrink-0"></div>
                          <span className="text-gray-700">{threat}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="text-center py-4">
                      <TrendingUp className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                      <p className="text-gray-500">
                        No competitive threats identified
                      </p>
                    </div>
                  )}
                </div>
              </section>
            )}
          </div>
        )}

        {/* Market Opportunities */}
        {selectedSection === 'all' && (
          <section>
            <div className="flex items-center mb-4">
              <TrendingUp className="w-5 h-5 text-indigo-600 mr-2" />
              <h3 className="text-lg font-semibold text-gray-900">
                Market Opportunities
              </h3>
            </div>
            <div className="bg-indigo-50 rounded-lg p-4">
              {opportunities.length > 0 ? (
                <ul className="space-y-2">
                  {opportunities.map((opportunity, index) => (
                    <li key={index} className="flex items-start">
                      <div className="w-2 h-2 bg-indigo-600 rounded-full mt-2 mr-3 flex-shrink-0"></div>
                      <span className="text-gray-700">{opportunity}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="text-center py-4">
                  <TrendingUp className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-gray-500">
                    No market opportunities identified
                  </p>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Competitive Positioning Notes */}
        {selectedSection === 'all' && (
          <section>
            <div className="flex items-center mb-4">
              <Target className="w-5 h-5 text-orange-600 mr-2" />
              <h3 className="text-lg font-semibold text-gray-900">
                Competitive Positioning Notes
              </h3>
            </div>
            <div className="bg-orange-50 rounded-lg p-4">
              <ul className="space-y-2">
                <li className="text-gray-700">
                  • Identify this company&apos;s clearest points of
                  differentiation against named competitors
                </li>
                <li className="text-gray-700">
                  • Consider how its positioning compares to peers in the{' '}
                  {sector.toLowerCase()} sector
                </li>
                <li className="text-gray-700">
                  • Note competitive threats that could affect the terms of any
                  engagement
                </li>
                <li className="text-gray-700">
                  • Track market opportunities that could shift this
                  company&apos;s trajectory
                </li>
              </ul>
            </div>
          </section>
        )}
      </div>
    </AnalysisErrorBoundary>
  );
};

export default CompetitiveIntelligence;
