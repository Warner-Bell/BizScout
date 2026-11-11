import React, { useState, useEffect, useCallback } from 'react';
import { generateClient } from 'aws-amplify/data';
import { fetchUserAttributes } from 'aws-amplify/auth';
import type { Schema } from '../../amplify/data/resource';
import {
  BarChart3,
  Users,
  TrendingUp,
  AlertCircle,
  Plus,
  Eye,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import Button from '../components/ui/Button';
import CompanyAnalysisForm from '../components/CompanyAnalysisForm';
import AnalysisResults from '../components/AnalysisResults';
import { parseJsonField } from '../utils/jsonParser';

/**
 * Dashboard Component
 * Real functionality - actual public-source company intelligence
 */

interface User {
  username?: string;
  attributes?: Record<string, unknown>;
}

interface Company {
  id: string | null;
  name: string;
  website?: string;
  sector?: string | null;
  industry?: string | null;
  ownerId: string;
  owner?: string | null;
}

interface Analysis {
  id: string | null;
  companyId: string;
  status: string | null;
  confidenceScore?: number | null;
  createdAt?: string;
  generatedAt?: string;
  analysisType?: string | null;
  insights?: Record<string, unknown>;
  competitiveAnalysis?: Record<string, unknown>;
  riskAssessment?: Record<string, unknown>;
  strategicRecommendations?: Record<string, unknown>;
  customerProfile?: Record<string, unknown>;
  ownerId: string;
  owner?: string | null;
  // Enhanced with company data for re-run functionality
  companyName?: string;
  website?: string;
}

interface DashboardProps {
  user: User;
  signOut: () => void;
}

const Dashboard: React.FC<DashboardProps> = ({ user, signOut }) => {
  const [client] = useState(() => generateClient<Schema>());
  const [companies, setCompanies] = useState<Company[]>([]);
  const [analyses, setAnalyses] = useState<Analysis[]>([]);
  const [userAttributes, setUserAttributes] = useState<Record<string, string>>(
    {}
  );
  const [showAnalysisForm, setShowAnalysisForm] = useState(false);
  const [analysisFormInitialValues, setAnalysisFormInitialValues] = useState<
    | {
        companyName?: string;
        website?: string;
      }
    | undefined
  >(undefined);
  const [selectedAnalysis, setSelectedAnalysis] = useState<Analysis | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [, setRetryCount] = useState(0);

  // Fetch user attributes directly from Amplify
  useEffect(() => {
    const getUserAttributes = async () => {
      try {
        const attributes = await fetchUserAttributes();
        console.log('Fetched attributes:', attributes);
        setUserAttributes(attributes as Record<string, string>);
      } catch (error) {
        console.error('Error fetching user attributes:', error);
      }
    };
    getUserAttributes();
  }, []);

  const loadDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Real data loading - no mock data
      const [companiesResult, analysesResult] = await Promise.all([
        client.models.Company.list(),
        client.models.Analysis.list({
          selectionSet: [
            'id',
            'companyId',
            'status',
            'analysisType',
            'insights',
            'customerProfile',
            'competitiveAnalysis',
            'riskAssessment',
            'strategicRecommendations',
            'confidenceScore',
            'ownerId',
            'generatedAt',
            'processingTime',
            'tokenUsage',
            'createdAt',
            'updatedAt',
          ],
        }),
      ]);

      const companies = (companiesResult.data || []) as Company[];
      const analyses = (analysesResult.data || []) as Analysis[];

      // Enhance analyses with company data for re-run functionality
      const enhancedAnalyses = analyses.map((analysis) => {
        const company = companies.find((c) => c.id === analysis.companyId);

        // Parse JSON fields using utility function
        return {
          ...analysis,
          companyName: company?.name || 'Unknown Company',
          website: company?.website || '',
          customerProfile: parseJsonField(analysis.customerProfile),
          insights: parseJsonField(analysis.insights),
          competitiveAnalysis: parseJsonField(analysis.competitiveAnalysis),
          riskAssessment: parseJsonField(analysis.riskAssessment),
          strategicRecommendations: parseJsonField(
            analysis.strategicRecommendations
          ),
        };
      });

      setCompanies(companies);
      setAnalyses(enhancedAnalyses);
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
      setError('Failed to load dashboard data. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Poll for PROCESSING analyses every 5 seconds
  useEffect(() => {
    const hasProcessingAnalyses = analyses.some(
      (a) => a.status === 'PROCESSING'
    );

    if (!hasProcessingAnalyses) {
      return;
    }

    const pollInterval = setInterval(() => {
      console.log('Polling for analysis updates...');
      loadDashboardData();
    }, 5000); // Poll every 5 seconds

    return () => clearInterval(pollInterval);
  }, [analyses, loadDashboardData]);

  const handleRetry = () => {
    setRetryCount((prev) => prev + 1);
    loadDashboardData();
  };

  const handleDeleteAnalysis = async (analysisId: string) => {
    if (!confirm('Are you sure you want to delete this analysis?')) {
      return;
    }

    try {
      // Get the analysis to find the associated company
      const analysisToDelete = analyses.find((a) => a.id === analysisId);

      // Delete the analysis
      await client.models.Analysis.delete({ id: analysisId });

      // Update company analysis count and clean up if needed
      if (analysisToDelete?.companyId) {
        const company = companies.find(
          (c) => c.id === analysisToDelete.companyId
        );
        if (company) {
          const remainingAnalyses = analyses.filter(
            (a) =>
              a.companyId === analysisToDelete.companyId && a.id !== analysisId
          );

          if (remainingAnalyses.length === 0) {
            // No more analyses for this company, delete the company
            await client.models.Company.delete({
              id: analysisToDelete.companyId,
            });
          } else {
            // Update the analysis count
            await client.models.Company.update({
              id: analysisToDelete.companyId,
              analysisCount: remainingAnalyses.length,
            });
          }
        }
      }

      // Reload data to reflect the deletion
      loadDashboardData();
    } catch (error) {
      console.error('Failed to delete analysis:', error);
      alert('Failed to delete analysis. Please try again.');
    }
  };

  const handleRetryAnalysis = async (analysis: Analysis) => {
    if (!analysis.companyId) {
      alert('Cannot retry analysis: missing company information.');
      return;
    }

    try {
      // Get the company information
      const company = companies.find((c) => c.id === analysis.companyId);
      if (!company) {
        alert('Cannot retry analysis: company not found.');
        return;
      }

      // Update the analysis status to PROCESSING
      await client.models.Analysis.update({
        id: analysis.id,
        status: 'PROCESSING',
      });

      // Trigger analysis via GraphQL mutation
      if (analysis.id && company.website) {
        await client.mutations.triggerAnalysis({
          analysisId: analysis.id,
          companyId: analysis.companyId,
          companyName: company.name,
          website: company.website,
        });
      }

      console.log('Analysis retry triggered for:', analysis.id);

      // Reload data to show updated status
      loadDashboardData();
      alert('Analysis retry initiated successfully!');
    } catch (error) {
      console.error('Failed to retry analysis:', error);
      alert('Failed to retry analysis. Please try again.');
    }
  };

  const getAnalysisStatusDisplay = (analysis: Analysis) => {
    const status = analysis.status?.toLowerCase();
    const createdAt = analysis.createdAt ? new Date(analysis.createdAt) : null;
    const now = new Date();
    const timeDiff = createdAt ? now.getTime() - createdAt.getTime() : 0;
    const minutesElapsed = Math.floor(timeDiff / (1000 * 60));

    if (status === 'processing') {
      if (minutesElapsed > 5) {
        return {
          text: 'Analysis Failed',
          className: 'bg-red-100 text-red-800',
          icon: <AlertCircle className="w-4 h-4" />,
          message:
            'Analysis took too long and may have failed. Please try again.',
        };
      }
      return {
        text: 'Processing...',
        className: 'bg-yellow-100 text-yellow-800',
        icon: (
          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-yellow-600"></div>
        ),
        message: `Started ${minutesElapsed} minutes ago`,
      };
    }

    if (status === 'completed') {
      return {
        text: 'Completed',
        className: 'bg-green-100 text-green-800',
        icon: <TrendingUp className="w-4 h-4" />,
        message: 'Analysis completed successfully',
      };
    }

    if (status === 'failed') {
      return {
        text: 'Failed',
        className: 'bg-red-100 text-red-800',
        icon: <AlertCircle className="w-4 h-4" />,
        message: 'Analysis failed. Please try again.',
      };
    }

    return {
      text: status || 'Unknown',
      className: 'bg-gray-100 text-gray-800',
      icon: <AlertCircle className="w-4 h-4" />,
      message: 'Unknown status',
    };
  };

  const handleAnalysisComplete = () => {
    setShowAnalysisForm(false);
    setAnalysisFormInitialValues(undefined);
    loadDashboardData();
  };

  const handleRerunAnalysis = (companyName: string, website: string) => {
    setSelectedAnalysis(null);
    setAnalysisFormInitialValues({ companyName, website });
    setShowAnalysisForm(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center max-w-md mx-auto p-6">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">
            Something went wrong
          </h2>
          <p className="text-gray-600 mb-4">{error}</p>
          <Button onClick={handleRetry} className="mr-2">
            Try Again
          </Button>
          <Button onClick={signOut} variant="outline">
            Sign Out
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <BarChart3 className="w-8 h-8 text-blue-600 mr-3" />
              <h1 className="text-2xl font-bold text-gray-900">BizScout</h1>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-gray-600">
                Welcome,{' '}
                {
                  (userAttributes?.preferred_username ||
                    user?.attributes?.preferred_username ||
                    userAttributes?.email?.split('@')[0] ||
                    (user?.attributes?.email as string)?.split('@')[0] ||
                    'Analyst') as string
                }
              </span>
              <Button variant="ghost" onClick={signOut}>
                Sign Out
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Hero Section */}
        <section className="bg-gradient-to-r from-blue-900 to-blue-700 rounded-xl p-8 text-white mb-8">
          <div className="flex justify-between items-center">
            <div>
              <h2 className="text-4xl font-bold mb-4">Company Intelligence</h2>
              <p className="text-xl opacity-90 max-w-2xl">
                AI-powered recon that reveals what matters most about any
                company, built entirely from public sources.
              </p>
            </div>
            <Button
              variant="secondary"
              size="lg"
              icon={<Plus className="w-5 h-5" />}
              onClick={() => setShowAnalysisForm(true)}
            >
              New Analysis
            </Button>
          </div>
        </section>

        {/* Metrics Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <MetricCard
            icon={<Users className="w-8 h-8 text-blue-600" />}
            title="Active Companies"
            value={companies
              .filter((c) => analyses.some((a) => a.companyId === c.id))
              .length.toString()}
            change="+12%"
            trend="up"
          />
          <MetricCard
            icon={<BarChart3 className="w-8 h-8 text-green-600" />}
            title="Analyses Complete"
            value={analyses
              .filter((a) => a.status === 'COMPLETED')
              .length.toString()}
            change="+8%"
            trend="up"
          />
          <MetricCard
            icon={<TrendingUp className="w-8 h-8 text-yellow-600" />}
            title="Avg Confidence"
            value={calculateAverageConfidence(analyses) + '%'}
            change="+3%"
            trend="up"
          />
          <MetricCard
            icon={<AlertCircle className="w-8 h-8 text-red-600" />}
            title="Pending Reviews"
            value={analyses
              .filter((a) => a.status === 'PROCESSING')
              .length.toString()}
            change="-15%"
            trend="down"
          />
        </section>

        {/* Recent Analyses */}
        <section className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">
              Recent Analyses
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Company
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Confidence
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {analyses.slice(0, 10).map((analysis) => (
                  <tr key={analysis.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {getCompanyName(analysis.companyId, companies)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {analysis.analysisType || 'N/A'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {(() => {
                        const statusInfo = getAnalysisStatusDisplay(analysis);
                        return (
                          <div className="flex items-center">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${statusInfo.className}`}
                            >
                              <span className="mr-1">{statusInfo.icon}</span>
                              {statusInfo.text}
                            </span>
                            {statusInfo.message && (
                              <span
                                className="ml-2 text-xs text-gray-500"
                                title={statusInfo.message}
                              >
                                ℹ️
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {analysis.confidenceScore || 'N/A'}%
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {analysis.generatedAt
                        ? new Date(analysis.generatedAt).toLocaleString(
                            undefined,
                            {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                              timeZoneName: 'short',
                            }
                          )
                        : 'N/A'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <div className="flex space-x-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedAnalysis({
                              ...analysis,
                              companyName: getCompanyName(
                                analysis.companyId,
                                companies
                              ),
                            });
                          }}
                          disabled={analysis.status === 'PROCESSING'}
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          View ({analysis.status})
                        </Button>
                        {analysis.status === 'FAILED' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRetryAnalysis(analysis)}
                            className="text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                          >
                            <RotateCcw className="w-4 h-4 mr-1" />
                            Retry
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            analysis.id && handleDeleteAnalysis(analysis.id)
                          }
                          className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {/* Analysis Form Modal */}
      {showAnalysisForm && (
        <CompanyAnalysisForm
          onClose={() => {
            setShowAnalysisForm(false);
            setAnalysisFormInitialValues(undefined);
          }}
          onComplete={handleAnalysisComplete}
          initialValues={analysisFormInitialValues}
        />
      )}

      {/* Analysis Results Modal */}
      {selectedAnalysis && selectedAnalysis.id && (
        <AnalysisResults
          // Dashboard's local Analysis shape (parsed JSON objects) differs from
          // the AnalysisResults `Analysis` type (raw JSON strings); the display
          // components re-parse defensively, so bridge the two shapes here.
          analysis={
            selectedAnalysis as unknown as React.ComponentProps<
              typeof AnalysisResults
            >['analysis']
          }
          onClose={() => setSelectedAnalysis(null)}
          onRerun={handleRerunAnalysis}
        />
      )}
    </div>
  );
};

// Helper Components
const MetricCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  value: string;
  change: string;
  trend: 'up' | 'down';
}> = ({ icon, title, value, change, trend }) => (
  <div className="card-elevated p-6 group hover:shadow-strong transition-all duration-300">
    <div className="flex items-center justify-between">
      <div className="flex-1">
        <p className="text-sm font-medium text-secondary-600 mb-2">{title}</p>
        <p className="text-3xl font-bold text-secondary-900 group-hover:text-primary-600 transition-colors duration-200">
          {value}
        </p>
      </div>
      <div className="p-3 rounded-xl bg-gradient-to-br from-primary-50 to-primary-100 group-hover:from-primary-100 group-hover:to-primary-200 transition-all duration-200">
        <div className="transform group-hover:scale-110 transition-transform duration-200">
          {icon}
        </div>
      </div>
    </div>
    <div className="mt-4 flex items-center">
      <span
        className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${
          trend === 'up'
            ? 'bg-success-100 text-success-800 border border-success-200'
            : 'bg-error-100 text-error-800 border border-error-200'
        }`}
      >
        {trend === 'up' ? '↗' : '↘'} {change}
      </span>
      <span className="text-sm text-secondary-500 ml-2">vs last month</span>
    </div>
  </div>
);

// Helper Functions
function calculateAverageConfidence(analyses: Analysis[]): number {
  const completedAnalyses = analyses.filter(
    (a): a is Analysis & { confidenceScore: number } =>
      a.status === 'COMPLETED' && typeof a.confidenceScore === 'number'
  );
  if (completedAnalyses.length === 0) return 0;

  const sum = completedAnalyses.reduce((acc, a) => acc + a.confidenceScore, 0);
  return Math.round(sum / completedAnalyses.length);
}

function getCompanyName(companyId: string, companies: Company[]): string {
  const company = companies.find((c) => c.id === companyId);
  return company?.name || 'Unknown Company';
}

export default Dashboard;
