import React from 'react';
import { TrendingUp, Shield, Target, Users, Zap, Clock } from 'lucide-react';
import Badge from './ui/Badge';
import { parseJsonField } from '../utils/jsonParser';
import type { Analysis } from '../types/analysis';

/** Loosely-typed parsed analysis section (parseJsonField returns untyped JSON). */
type ParsedSection = Record<string, unknown>;

/** Read a field as a string array, tolerating absent/non-array values. */
function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? (value as string[]) : [];
}

/** Read a field as a string, tolerating absent/non-string values. */
function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

/**
 * Executive Summary Component
 * Provides instant value with key metrics and actionable insights
 */

interface ExecutiveSummaryProps {
  analysis: Analysis;
}

interface MetricCardProps {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: 'green' | 'blue' | 'purple' | 'yellow' | 'red' | 'orange';
  subtitle?: string;
}

interface ActionItem {
  text: string;
  impact: 'High' | 'Medium' | 'Low';
  effort: 'Low' | 'Medium' | 'High';
  timeline: string;
}

const MetricCard: React.FC<MetricCardProps> = ({
  icon,
  label,
  value,
  color,
  subtitle,
}) => {
  const colorClasses = {
    green: 'from-green-50 to-green-100 text-green-700 border-green-200',
    blue: 'from-blue-50 to-blue-100 text-blue-700 border-blue-200',
    purple: 'from-purple-50 to-purple-100 text-purple-700 border-purple-200',
    yellow: 'from-yellow-50 to-yellow-100 text-yellow-700 border-yellow-200',
    red: 'from-red-50 to-red-100 text-red-700 border-red-200',
    orange: 'from-orange-50 to-orange-100 text-orange-700 border-orange-200',
  };

  return (
    <div
      className={`bg-gradient-to-br ${colorClasses[color]} rounded-lg p-4 border-2 hover:shadow-md transition-all duration-200`}
    >
      <div className="flex items-center justify-between mb-2">
        <div className="text-sm font-medium opacity-80">{label}</div>
        <div className="opacity-60">{icon}</div>
      </div>
      <div className="text-2xl font-bold mb-1">{value}</div>
      {subtitle && <div className="text-xs opacity-70">{subtitle}</div>}
    </div>
  );
};

const ExecutiveSummary: React.FC<ExecutiveSummaryProps> = ({ analysis }) => {
  const insights = parseJsonField(analysis.insights);
  const competitive = parseJsonField(analysis.competitiveAnalysis);
  const risk = parseJsonField(analysis.riskAssessment);
  const profile = parseJsonField(analysis.customerProfile);

  // Calculate metrics
  const growthPotential = calculateGrowthPotential(insights, competitive);
  const riskLevel = getRiskLevel(risk.overallRiskScore || 5);
  const engagementReadinessScore = calculateEngagementReadinessScore(analysis);
  const competitivePosition = assessCompetitivePosition(competitive);

  // Generate executive summary
  const executiveSummary = generateExecutiveSummary(
    analysis.companyName || 'Unknown Company',
    competitive,
    growthPotential,
    riskLevel,
    engagementReadinessScore,
    insights
  );

  // Extract top 3 actions
  const topActions = extractTopActions(insights, risk, competitive);

  return (
    <div className="bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50 rounded-xl p-6 mb-6 border border-blue-200 shadow-lg">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-blue-600 rounded-lg">
            <Zap className="w-6 h-6 text-white" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              Executive Summary
            </h2>
            <p className="text-sm text-gray-600">Key insights at a glance</p>
          </div>
        </div>
        <Badge variant="success" size="md">
          {analysis.confidenceScore || 0}% Confidence
        </Badge>
      </div>

      {/* Key Metrics Dashboard */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <MetricCard
          icon={<TrendingUp className="w-5 h-5" />}
          label="Growth Potential"
          value={growthPotential}
          color={
            growthPotential === 'High'
              ? 'green'
              : growthPotential === 'Medium'
                ? 'blue'
                : 'yellow'
          }
          subtitle={`${insights.opportunities?.length || 0} opportunities`}
        />
        <MetricCard
          icon={<Shield className="w-5 h-5" />}
          label="Risk Level"
          value={riskLevel}
          color={
            riskLevel === 'Low'
              ? 'green'
              : riskLevel === 'Medium'
                ? 'yellow'
                : 'red'
          }
          subtitle={`Score: ${risk.overallRiskScore || 0}/10`}
        />
        <MetricCard
          icon={<Target className="w-5 h-5" />}
          label="Engagement Readiness"
          value={`${engagementReadinessScore}%`}
          color={
            engagementReadinessScore >= 75
              ? 'green'
              : engagementReadinessScore >= 50
                ? 'blue'
                : 'orange'
          }
          subtitle="Based on data quality & actionability"
        />
        <MetricCard
          icon={<Users className="w-5 h-5" />}
          label="Market Position"
          value={competitivePosition}
          color="purple"
          subtitle={`${competitive.competitors?.length || 0} competitors`}
        />
      </div>

      {/* Executive Summary Text */}
      <div className="bg-white rounded-lg p-5 mb-4 shadow-sm border border-gray-200">
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 w-1 h-full bg-blue-600 rounded-full"></div>
          <div className="flex-1">
            <h3 className="font-semibold text-gray-900 mb-2 flex items-center">
              <span className="mr-2">📊</span>
              Strategic Overview
            </h3>
            <p className="text-gray-700 leading-relaxed">{executiveSummary}</p>
          </div>
        </div>
      </div>

      {/* Top 3 Immediate Actions */}
      <div className="bg-white rounded-lg p-5 shadow-sm border border-gray-200">
        <h3 className="font-semibold text-gray-900 mb-4 flex items-center">
          <Zap className="w-5 h-5 text-blue-600 mr-2" />
          Top 3 Immediate Actions
        </h3>
        <div className="space-y-3">
          {topActions.map((action, idx) => (
            <div
              key={idx}
              className="flex items-start space-x-3 p-3 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg border border-blue-100 hover:shadow-md transition-all duration-200"
            >
              <div className="flex-shrink-0 w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center text-sm font-bold shadow-md">
                {idx + 1}
              </div>
              <div className="flex-1">
                <p className="text-gray-800 font-medium mb-2">{action.text}</p>
                <div className="flex items-center space-x-2 flex-wrap gap-1">
                  <Badge
                    variant={
                      action.impact === 'High'
                        ? 'success'
                        : action.impact === 'Medium'
                          ? 'warning'
                          : 'default'
                    }
                    size="xs"
                    icon={<TrendingUp className="w-3 h-3" />}
                  >
                    {action.impact} Impact
                  </Badge>
                  <Badge
                    variant={
                      action.effort === 'Low'
                        ? 'success'
                        : action.effort === 'Medium'
                          ? 'warning'
                          : 'error'
                    }
                    size="xs"
                    icon={<Clock className="w-3 h-3" />}
                  >
                    {action.effort} Effort
                  </Badge>
                  <Badge
                    variant="default"
                    size="xs"
                    icon={<Clock className="w-3 h-3" />}
                  >
                    {action.timeline}
                  </Badge>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Quick Stats */}
      {profile.basicInfo && (
        <div className="mt-4 pt-4 border-t border-gray-200">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 text-center">
            {profile.basicInfo.industry && (
              <div>
                <div className="text-xs text-gray-500 mb-1">Industry</div>
                <div className="text-sm font-semibold text-gray-900">
                  {profile.basicInfo.industry}
                </div>
              </div>
            )}
            {profile.basicInfo.employeeCount && (
              <div>
                <div className="text-xs text-gray-500 mb-1">Employees</div>
                <div className="text-sm font-semibold text-gray-900">
                  {profile.basicInfo.employeeCount}
                </div>
              </div>
            )}
            {profile.basicInfo.revenue && (
              <div>
                <div className="text-xs text-gray-500 mb-1">Revenue</div>
                <div className="text-sm font-semibold text-gray-900">
                  {profile.basicInfo.revenue}
                </div>
              </div>
            )}
            {profile.basicInfo.founded && (
              <div>
                <div className="text-xs text-gray-500 mb-1">Founded</div>
                <div className="text-sm font-semibold text-gray-900">
                  {profile.basicInfo.founded}
                </div>
              </div>
            )}
            {/* Customer Detail Enhancement - Customer Base */}
            {profile.basicInfo.customers && (
              <div>
                <div className="text-xs text-gray-500 mb-1">Customers</div>
                <div className="text-sm font-semibold text-gray-900">
                  {profile.basicInfo.customers}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

// Helper Functions

function calculateGrowthPotential(
  insights: ParsedSection,
  competitive: ParsedSection
): 'High' | 'Medium' | 'Low' {
  const opportunities = asStringArray(insights.opportunities).length;
  const threats = asStringArray(competitive.threats).length;

  if (opportunities >= 4 && threats <= 2) return 'High';
  if (opportunities >= 2 || threats <= 3) return 'Medium';
  return 'Low';
}

function getRiskLevel(riskScore: number): 'Low' | 'Medium' | 'High' {
  if (riskScore <= 3) return 'Low';
  if (riskScore <= 6) return 'Medium';
  return 'High';
}

function calculateEngagementReadinessScore(analysis: Analysis): number {
  // Base score from overall confidence in the data
  let score = (analysis.confidenceScore || 50) * 0.5;

  const insights = parseJsonField(analysis.insights) as ParsedSection;
  const recommendations = asStringArray(insights.recommendations);

  // Bonus for having specific, actionable recommendations
  // (longer, detailed recommendations tend to be more concrete/actionable)
  const actionableRecommendations = recommendations.filter(
    (rec) => typeof rec === 'string' && rec.length > 40
  ).length;
  score += actionableRecommendations * 5;

  return Math.min(Math.round(score), 100);
}

function assessCompetitivePosition(competitive: ParsedSection): string {
  const position = asString(competitive.marketPosition);

  if (/leader|leading|dominant/i.test(position)) return 'Leader';
  if (/challenger|strong|competitive/i.test(position)) return 'Challenger';
  if (/niche|specialized/i.test(position)) return 'Niche Player';
  return 'Emerging';
}

function generateExecutiveSummary(
  companyName: string,
  competitive: ParsedSection,
  growthPotential: string,
  riskLevel: string,
  engagementReadinessScore: number,
  insights: ParsedSection
): string {
  const position =
    asString(competitive.marketPosition) || 'a company in its sector';
  const opportunityCount = asStringArray(insights.opportunities).length;
  const topRecommendation =
    asStringArray(insights.recommendations)[0] ||
    'a follow-up review of public sources';

  return `${companyName} is ${position.toLowerCase()} with ${growthPotential.toLowerCase()} growth potential and ${riskLevel.toLowerCase()} risk profile. This analysis has an engagement readiness score of ${engagementReadinessScore}%, based on data quality and the specificity of the ${opportunityCount} opportunities identified. Immediate focus should be on ${topRecommendation.toLowerCase()}.`;
}

function extractTopActions(
  insights: ParsedSection,
  risk: ParsedSection,
  _competitive: ParsedSection
): ActionItem[] {
  const actions: ActionItem[] = [];
  const recommendations = asStringArray(insights.recommendations);
  const criticalRisks = asStringArray(risk.criticalRisks);
  const technicalRisks = asStringArray(risk.technicalRisks);
  const opportunities = asStringArray(insights.opportunities);

  // Action 1: From top recommendation
  if (recommendations.length > 0) {
    actions.push({
      text: recommendations[0],
      impact: 'High',
      effort: 'Medium',
      timeline: '30 days',
    });
  }

  // Action 2: Address top risk
  if (criticalRisks.length > 0) {
    actions.push({
      text: `Mitigate critical risk: ${criticalRisks[0]}`,
      impact: 'High',
      effort: 'High',
      timeline: '60 days',
    });
  } else if (technicalRisks.length > 0) {
    actions.push({
      text: `Address technical risk: ${technicalRisks[0]}`,
      impact: 'Medium',
      effort: 'Medium',
      timeline: '45 days',
    });
  }

  // Action 3: Leverage opportunity
  if (opportunities.length > 0) {
    actions.push({
      text: `Capitalize on opportunity: ${opportunities[0]}`,
      impact: 'High',
      effort: 'Low',
      timeline: '30 days',
    });
  }

  // Fallback actions if not enough
  while (actions.length < 3) {
    if (actions.length === 0) {
      actions.push({
        text: 'Verify key facts against a second independent public source',
        impact: 'High',
        effort: 'Low',
        timeline: '30 days',
      });
    } else if (actions.length === 1) {
      actions.push({
        text: 'Conduct a deeper review of the highest-severity risk identified',
        impact: 'Medium',
        effort: 'Medium',
        timeline: '45 days',
      });
    } else {
      actions.push({
        text: 'Schedule a follow-up analysis once new public information is available',
        impact: 'Medium',
        effort: 'Low',
        timeline: '60 days',
      });
    }
  }

  return actions.slice(0, 3);
}

export default ExecutiveSummary;
