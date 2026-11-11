import React, { useState } from 'react';
import {
  AlertTriangle,
  Shield,
  AlertCircle,
  Filter,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { useAnalysisDisplay } from '../hooks/useAnalysisDisplay';
import {
  AnalysisErrorBoundary,
  LoadingSpinner,
  EmptyState,
  ParseErrorDisplay,
} from './ui/ErrorBoundary';
import type { Analysis } from '../types/analysis';

interface RiskAssessmentProps {
  analysis: Analysis;
}

/** A risk is either a plain string or a structured object. */
type RiskEntry =
  | string
  | {
      risk?: string;
      description?: string;
      severity?: string;
      mitigation?: string;
    };

interface RiskItemProps {
  risk: RiskEntry;
  index: number;
  categoryColor: string;
  icon: React.ReactNode;
}

/**
 * Enhanced risk item component with severity indicators
 */
const RiskItem: React.FC<RiskItemProps> = ({ risk, categoryColor, icon }) => {
  const [isExpanded, setIsExpanded] = useState(false);

  // Handle both string and object risk formats
  const riskText =
    typeof risk === 'string' ? risk : risk.risk || risk.description;
  const severity = typeof risk === 'object' ? risk.severity : null;
  const mitigation = typeof risk === 'object' ? risk.mitigation : null;

  const getSeverityColor = (severity: string) => {
    switch (severity?.toUpperCase()) {
      case 'HIGH':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'MEDIUM':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'LOW':
        return 'bg-green-100 text-green-800 border-green-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  return (
    <li className="border border-gray-200 rounded-lg p-3 hover:shadow-sm transition-shadow">
      <div
        className={`flex items-start justify-between ${mitigation ? 'cursor-pointer' : ''}`}
        onClick={() => mitigation && setIsExpanded(!isExpanded)}
      >
        <div className="flex items-start space-x-2 flex-1">
          {icon}
          <div className="flex-1">
            <span className="text-gray-700">{riskText}</span>
            {severity && (
              <span
                className={`ml-2 px-2 py-1 text-xs font-medium rounded-full border ${getSeverityColor(severity)}`}
              >
                {severity.toUpperCase()}
              </span>
            )}
          </div>
        </div>
        {mitigation && (
          <div className={`ml-2 ${categoryColor.replace('text-', 'text-')}`}>
            {isExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </div>
        )}
      </div>

      {isExpanded && mitigation && (
        <div className="mt-3 pl-6 border-t border-gray-100 pt-3">
          <div className="text-sm text-gray-600">
            <strong>Mitigation:</strong> {mitigation}
          </div>
        </div>
      )}
    </li>
  );
};

const RiskAssessment: React.FC<RiskAssessmentProps> = ({ analysis }) => {
  const { state, parsedData, getFieldError, hasFieldData } =
    useAnalysisDisplay(analysis);
  const [severityFilter, setSeverityFilter] = useState<string>('all');

  // Handle loading state
  if (state.isLoading) {
    return <LoadingSpinner message="Loading risk assessment..." />;
  }

  // Handle parsing errors
  const riskError = getFieldError('riskAssessment');
  if (riskError) {
    return <ParseErrorDisplay error={riskError} fieldName="risk assessment" />;
  }

  // Handle empty data
  if (!hasFieldData('riskAssessment')) {
    return (
      <EmptyState
        message="No risk assessment available"
        description="Analysis completed but no risk assessment was generated"
        icon={<AlertTriangle className="w-6 h-6 text-gray-400" />}
      />
    );
  }

  const riskAssessment = parsedData.riskAssessment!;
  const technicalRisks = riskAssessment.technicalRisks || [];
  const businessRisks = riskAssessment.businessRisks || [];
  const complianceRisks = riskAssessment.complianceRisks || [];
  const overallRiskScore = riskAssessment.overallRiskScore || 5;
  const criticalRisks = riskAssessment.criticalRisks || [];

  const getOverallRiskStatus = (score: number) => {
    if (score >= 8)
      return { text: 'High Risk', color: 'text-red-600', bg: 'bg-red-100' };
    if (score >= 6)
      return {
        text: 'Medium Risk',
        color: 'text-yellow-600',
        bg: 'bg-yellow-100',
      };
    if (score >= 4)
      return {
        text: 'Low-Medium Risk',
        color: 'text-orange-600',
        bg: 'bg-orange-100',
      };
    return { text: 'Low Risk', color: 'text-green-600', bg: 'bg-green-100' };
  };

  const overallStatus = getOverallRiskStatus(overallRiskScore);

  // Filter risks by severity
  const filterRisksBySeverity = (risks: RiskEntry[]) => {
    if (severityFilter === 'all') return risks;
    return risks.filter((risk) => {
      const severity =
        typeof risk === 'object' ? risk.severity?.toUpperCase() : null;
      return severity === severityFilter.toUpperCase();
    });
  };

  return (
    <AnalysisErrorBoundary>
      <div className="space-y-6">
        {/* Severity Filter */}
        <div className="flex items-center space-x-2 mb-6">
          <Filter className="w-4 h-4 text-gray-500" />
          <span className="text-sm font-medium text-gray-700">
            Filter by severity:
          </span>
          <div className="flex space-x-1">
            {[
              { key: 'all', label: 'All Risks' },
              { key: 'high', label: 'High' },
              { key: 'medium', label: 'Medium' },
              { key: 'low', label: 'Low' },
            ].map((filter) => (
              <button
                key={filter.key}
                onClick={() => setSeverityFilter(filter.key)}
                className={`px-3 py-1 text-sm rounded-md transition-colors ${
                  severityFilter === filter.key
                    ? 'bg-red-100 text-red-700 border border-red-200'
                    : 'text-gray-600 hover:text-gray-800 hover:bg-gray-100'
                }`}
              >
                {filter.label}
              </button>
            ))}
          </div>
        </div>
        {/* Overall Risk Score */}
        <section>
          <div className="flex items-center mb-4">
            <Shield className="w-5 h-5 text-blue-600 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900">
              Overall Risk Assessment
            </h3>
          </div>
          <div className="bg-blue-50 rounded-lg p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-2xl font-bold text-gray-900">
                  {overallRiskScore}/10
                </div>
                <div className={`text-sm font-medium ${overallStatus.color}`}>
                  {overallStatus.text}
                </div>
              </div>
              <div
                className={`px-3 py-1 rounded-full text-sm font-medium ${overallStatus.bg} ${overallStatus.color}`}
              >
                Risk Score: {overallRiskScore}
              </div>
            </div>
          </div>
        </section>

        {/* Critical Risks */}
        {criticalRisks.length > 0 && (
          <section>
            <div className="flex items-center mb-4">
              <AlertCircle className="w-5 h-5 text-red-600 mr-2" />
              <h3 className="text-lg font-semibold text-gray-900">
                Critical Risks
              </h3>
            </div>
            <div className="bg-red-50 rounded-lg p-4">
              <ul className="space-y-2">
                {criticalRisks.map((risk, index) => (
                  <li key={index} className="flex items-start">
                    <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 mr-2 flex-shrink-0" />
                    <span className="text-gray-700">{risk}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}

        {/* Technical Risks */}
        <section>
          <div className="flex items-center mb-4">
            <AlertTriangle className="w-5 h-5 text-orange-600 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900">
              Technical Risks
            </h3>
          </div>
          <div className="space-y-3">
            {(() => {
              const filteredRisks = filterRisksBySeverity(technicalRisks);
              return filteredRisks.length > 0 ? (
                <div className="bg-orange-50 rounded-lg p-4">
                  <ul className="space-y-3">
                    {filteredRisks.map((risk, index) => (
                      <RiskItem
                        key={index}
                        risk={risk}
                        index={index}
                        categoryColor="text-orange-600"
                        icon={
                          <AlertTriangle className="w-4 h-4 text-orange-600 mt-0.5 flex-shrink-0" />
                        }
                      />
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="bg-gray-50 rounded-lg p-4 text-center">
                  <AlertTriangle className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-gray-500">
                    {severityFilter === 'all'
                      ? 'No technical risks identified'
                      : `No ${severityFilter} severity technical risks`}
                  </p>
                </div>
              );
            })()}
          </div>
        </section>

        {/* Business Risks */}
        <section>
          <div className="flex items-center mb-4">
            <AlertTriangle className="w-5 h-5 text-purple-600 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900">
              Business Risks
            </h3>
          </div>
          <div className="space-y-3">
            {(() => {
              const filteredRisks = filterRisksBySeverity(businessRisks);
              return filteredRisks.length > 0 ? (
                <div className="bg-purple-50 rounded-lg p-4">
                  <ul className="space-y-3">
                    {filteredRisks.map((risk, index) => (
                      <RiskItem
                        key={index}
                        risk={risk}
                        index={index}
                        categoryColor="text-purple-600"
                        icon={
                          <AlertTriangle className="w-4 h-4 text-purple-600 mt-0.5 flex-shrink-0" />
                        }
                      />
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="bg-gray-50 rounded-lg p-4 text-center">
                  <AlertTriangle className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-gray-500">
                    {severityFilter === 'all'
                      ? 'No business risks identified'
                      : `No ${severityFilter} severity business risks`}
                  </p>
                </div>
              );
            })()}
          </div>
        </section>

        {/* Compliance Risks */}
        <section>
          <div className="flex items-center mb-4">
            <Shield className="w-5 h-5 text-indigo-600 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900">
              Compliance Risks
            </h3>
          </div>
          <div className="space-y-3">
            {(() => {
              const filteredRisks = filterRisksBySeverity(complianceRisks);
              return filteredRisks.length > 0 ? (
                <div className="bg-indigo-50 rounded-lg p-4">
                  <ul className="space-y-3">
                    {filteredRisks.map((risk, index) => (
                      <RiskItem
                        key={index}
                        risk={risk}
                        index={index}
                        categoryColor="text-indigo-600"
                        icon={
                          <Shield className="w-4 h-4 text-indigo-600 mt-0.5 flex-shrink-0" />
                        }
                      />
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="bg-gray-50 rounded-lg p-4 text-center">
                  <Shield className="w-8 h-8 text-gray-400 mx-auto mb-2" />
                  <p className="text-gray-500">
                    {severityFilter === 'all'
                      ? 'No compliance risks identified'
                      : `No ${severityFilter} severity compliance risks`}
                  </p>
                </div>
              );
            })()}
          </div>
        </section>

        {/* Risk Mitigation Strategy */}
        <section>
          <div className="flex items-center mb-4">
            <Shield className="w-5 h-5 text-green-600 mr-2" />
            <h3 className="text-lg font-semibold text-gray-900">
              Risk Mitigation Strategy
            </h3>
          </div>
          <div className="bg-green-50 rounded-lg p-4">
            <ul className="space-y-2">
              <li className="text-gray-700">
                • Independently verify high-severity risks against a second
                public source before acting on them
              </li>
              <li className="text-gray-700">
                • Monitor news and regulatory filings for developments related
                to identified compliance risks
              </li>
              <li className="text-gray-700">
                • Set a reminder to re-run this analysis periodically to catch
                new risk signals
              </li>
              <li className="text-gray-700">
                • Schedule a follow-up review focused specifically on the
                highest-severity risks identified
              </li>
              <li className="text-gray-700">
                • Document a mitigation or contingency plan for each critical
                risk before proceeding
              </li>
            </ul>
          </div>
        </section>
      </div>
    </AnalysisErrorBoundary>
  );
};

export default RiskAssessment;
