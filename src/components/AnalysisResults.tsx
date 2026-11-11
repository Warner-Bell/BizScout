import React, { useState } from 'react';
import {
  X,
  TrendingUp,
  Target,
  Download,
  Share2,
  Users,
  Shield,
  Building,
  RefreshCw,
  Wifi,
  WifiOff,
  ArrowUp,
  MessageSquare,
} from 'lucide-react';
import Button from './ui/Button';
import Badge from './ui/Badge';
import Status from './ui/Status';
import StrategicRecommendations from './StrategicRecommendations';
import CompetitiveIntelligence from './CompetitiveIntelligence';
import RiskAssessment from './RiskAssessment';
import CustomerProfile from './CustomerProfile';
import BusinessInsights from './BusinessInsights';
import ExecutiveSummary from './ExecutiveSummary';
import DossierChat from './DossierChat';
import { AnalysisErrorBoundary, LoadingSpinner } from './ui/ErrorBoundary';
import { AnalysisProgress, TransitionWrapper } from './ui/LoadingStates';
import { AnalysisRetry } from './ui/ErrorRecovery';
import { useAnalysisSubscription } from '../hooks/useAnalysisSubscription';
import { useGlobalErrors } from '../hooks/useGlobalErrorHandler';
import { useDataSources } from '../hooks/useDataSources';
import { exportAnalysisToPDF, shareAnalysis } from '../utils/pdfExport';
import { parseJsonField } from '../utils/jsonParser';
import type { Analysis } from '../types/analysis';
import DataQualityPanel from './DataQualityPanel';

interface AnalysisResultsProps {
  analysis: Analysis;
  onClose: () => void;
  onRerun?: (companyName: string, website: string) => void;
  onAnalysisUpdate?: (analysis: Analysis) => void;
}

const AnalysisResults: React.FC<AnalysisResultsProps> = ({
  analysis,
  onClose,
  onRerun,
  onAnalysisUpdate,
}) => {
  const [activeTab, setActiveTab] = useState<
    'profile' | 'insights' | 'competitive' | 'risk' | 'recommendations' | 'chat'
  >('profile');
  const [showBackToTop, setShowBackToTop] = useState(false);

  const { addComponentError } = useGlobalErrors();
  const scrollContainerRef = React.useRef<HTMLDivElement>(null);

  // Fetch real data sources from DynamoDB
  const { dataSources } = useDataSources(analysis.id);

  // Refs for scrolling to sections
  const profileRef = React.useRef<React.ElementRef<'div'>>(null);
  const insightsRef = React.useRef<React.ElementRef<'div'>>(null);
  const competitiveRef = React.useRef<React.ElementRef<'div'>>(null);
  const riskRef = React.useRef<React.ElementRef<'div'>>(null);
  const recommendationsRef = React.useRef<React.ElementRef<'div'>>(null);
  const chatRef = React.useRef<React.ElementRef<'div'>>(null);

  // Handle tab change with smooth scroll
  const handleTabChange = (
    tab:
      | 'profile'
      | 'insights'
      | 'competitive'
      | 'risk'
      | 'recommendations'
      | 'chat'
  ) => {
    setActiveTab(tab);

    // Scroll to the corresponding section
    const refs = {
      profile: profileRef,
      insights: insightsRef,
      competitive: competitiveRef,
      risk: riskRef,
      recommendations: recommendationsRef,
      chat: chatRef,
    };

    const targetRef = refs[tab];
    if (targetRef.current) {
      targetRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  };

  // Set up real-time subscription for analysis updates
  const { subscriptionState, subscribe, unsubscribe } = useAnalysisSubscription(
    (updatedAnalysis) => {
      if (onAnalysisUpdate) {
        onAnalysisUpdate(updatedAnalysis);
      }
    }
  );

  // Subscribe to updates when analysis is processing
  React.useEffect(() => {
    if (analysis.status === 'PROCESSING') {
      subscribe(analysis.id);
    } else {
      unsubscribe();
    }

    return () => unsubscribe();
  }, [analysis.status, analysis.id, subscribe, unsubscribe]);

  // Handle scroll to show/hide back to top button
  React.useEffect(() => {
    const scrollContainer = scrollContainerRef.current;
    if (!scrollContainer) return;

    const handleScroll = () => {
      setShowBackToTop(scrollContainer.scrollTop > 300);
    };

    scrollContainer.addEventListener('scroll', handleScroll);
    return () => scrollContainer.removeEventListener('scroll', handleScroll);
  }, []);

  // Scroll to top function
  const scrollToTop = () => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({
        top: 0,
        behavior: 'smooth',
      });
    }
  };

  // Handle failed analyses with enhanced error recovery
  if (analysis.status === 'FAILED') {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
        <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full">
          <div className="flex items-center justify-between p-6 border-b border-gray-200">
            <h2 className="text-2xl font-bold text-gray-900">
              Analysis Failed
            </h2>
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="w-5 h-5" />
            </Button>
          </div>

          <div className="p-6">
            <AnalysisErrorBoundary>
              <AnalysisRetry
                analysisId={analysis.id}
                companyName={analysis.companyName || 'Unknown Company'}
                onRetryAnalysis={() => {
                  if (onRerun) {
                    onRerun(analysis.companyId, '');
                  }
                }}
                onStartNewAnalysis={() => {
                  onClose();
                  // Navigate to new analysis form
                }}
                lastAttempt={
                  analysis.updatedAt ? new Date(analysis.updatedAt) : undefined
                }
              />
            </AnalysisErrorBoundary>
          </div>
        </div>
      </div>
    );
  }

  // Handle processing state with real-time updates
  if (analysis.status === 'PROCESSING') {
    return (
      <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
        <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
          <div className="flex items-center justify-between p-6 border-b border-gray-200">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">
                {analysis.companyName || 'Unknown Company'}
              </h2>
              <p className="text-sm text-gray-600">Analysis in Progress</p>
              <div className="flex items-center space-x-2 mt-2">
                {subscriptionState.isConnected ? (
                  <div className="flex items-center text-green-600 text-xs">
                    <Wifi className="w-3 h-3 mr-1" />
                    <span>Live Updates</span>
                  </div>
                ) : (
                  <div className="flex items-center text-gray-500 text-xs">
                    <WifiOff className="w-3 h-3 mr-1" />
                    <span>Connecting...</span>
                  </div>
                )}
              </div>
            </div>
            <Button variant="ghost" onClick={onClose}>
              <X className="w-5 h-5" />
            </Button>
          </div>

          <div className="p-6">
            <AnalysisProgress
              analysis={analysis}
              estimatedTime={analysis.analysisType === 'QUICK' ? 60 : 120}
            />
          </div>
        </div>
      </div>
    );
  }

  const handleExportPDF = () => {
    try {
      exportAnalysisToPDF({
        companyName: analysis.companyName || 'Unknown Company',
        insights: parseJsonField(analysis.insights),
        competitiveAnalysis: parseJsonField(analysis.competitiveAnalysis),
        riskAssessment: parseJsonField(analysis.riskAssessment),
        confidenceScore: analysis.confidenceScore,
        analysisType: analysis.analysisType,
        sector: 'technology',
        dataSources: dataSources.map((ds) => ({
          type: ds.sourceType,
          reliability: ds.reliability,
          url: ds.url,
        })),
      });
    } catch (error) {
      addComponentError('Failed to export PDF', 'AnalysisResults');
    }
  };

  const handleShare = () => {
    try {
      shareAnalysis({
        companyName: analysis.companyName || 'Unknown Company',
        insights: parseJsonField(analysis.insights),
        competitiveAnalysis: parseJsonField(analysis.competitiveAnalysis),
        riskAssessment: parseJsonField(analysis.riskAssessment),
        confidenceScore: analysis.confidenceScore,
        analysisType: analysis.analysisType,
        sector: 'technology',
        dataSources: dataSources.map((ds) => ({
          type: ds.sourceType,
          reliability: ds.reliability,
          url: ds.url,
        })),
      });
    } catch (error) {
      addComponentError('Failed to share analysis', 'AnalysisResults');
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <AnalysisErrorBoundary>
        <div
          ref={scrollContainerRef}
          className="bg-white rounded-xl shadow-2xl max-w-6xl w-full max-h-[90vh] overflow-y-auto relative"
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-gray-200">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">
                {analysis.companyName || 'Unknown Company'}
              </h2>
              <p className="text-sm text-gray-600">
                Strategic Intelligence Report
              </p>
              {analysis.generatedAt && (
                <p className="text-xs text-gray-500 mt-1">
                  Generated:{' '}
                  {new Date(analysis.generatedAt).toLocaleString(undefined, {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    timeZoneName: 'short',
                  })}
                </p>
              )}
              <div className="flex items-center space-x-3 mt-3">
                <Status
                  status={
                    analysis.status as 'COMPLETED' | 'PROCESSING' | 'FAILED'
                  }
                  size="md"
                  animated={true}
                />
                {subscriptionState.isConnected && (
                  <Badge
                    variant="success"
                    size="xs"
                    icon={<Wifi className="w-3 h-3" />}
                  >
                    Live Updates
                  </Badge>
                )}
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div className="text-right">
                <div className="text-sm text-gray-500">Confidence Score</div>
                <div className="text-2xl font-bold text-green-600">
                  {analysis.confidenceScore || 0}%
                </div>
              </div>
              {onRerun && (
                <Button
                  variant="outline"
                  onClick={() => onRerun(analysis.companyId, '')}
                  icon={<RefreshCw className="w-4 h-4" />}
                >
                  Re-run Analysis
                </Button>
              )}
              <Button variant="ghost" onClick={onClose}>
                <X className="w-5 h-5" />
              </Button>
            </div>
          </div>

          {/* Content */}
          <div className="border-b border-gray-200">
            <nav
              className="flex space-x-8 px-6"
              role="tablist"
              aria-label="Analysis sections"
            >
              <button
                onClick={() => handleTabChange('profile')}
                role="tab"
                aria-selected={activeTab === 'profile'}
                aria-controls="profile-panel"
                className={`py-4 px-1 border-b-2 font-medium text-sm flex items-center ${
                  activeTab === 'profile'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <Building className="w-4 h-4 mr-2" />
                Customer Profile
              </button>
              <button
                onClick={() => handleTabChange('insights')}
                className={`py-4 px-1 border-b-2 font-medium text-sm flex items-center ${
                  activeTab === 'insights'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <TrendingUp className="w-4 h-4 mr-2" />
                Business Insights
              </button>
              <button
                onClick={() => handleTabChange('competitive')}
                className={`py-4 px-1 border-b-2 font-medium text-sm flex items-center ${
                  activeTab === 'competitive'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <Users className="w-4 h-4 mr-2" />
                Competitive Intelligence
              </button>
              <button
                onClick={() => handleTabChange('risk')}
                className={`py-4 px-1 border-b-2 font-medium text-sm flex items-center ${
                  activeTab === 'risk'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <Shield className="w-4 h-4 mr-2" />
                Risk Assessment
              </button>
              <button
                onClick={() => handleTabChange('recommendations')}
                className={`py-4 px-1 border-b-2 font-medium text-sm flex items-center ${
                  activeTab === 'recommendations'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <Target className="w-4 h-4 mr-2" />
                Recommendations
              </button>
              <button
                onClick={() => handleTabChange('chat')}
                className={`py-4 px-1 border-b-2 font-medium text-sm flex items-center ${
                  activeTab === 'chat'
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <MessageSquare className="w-4 h-4 mr-2" />
                Ask
              </button>
            </nav>
          </div>

          <div className="p-6">
            {/* Data Quality Panel - Show data sources */}
            <DataQualityPanel
              dataSources={dataSources}
              confidence={analysis.confidenceScore}
              dataAge={
                analysis.generatedAt
                  ? Math.floor(
                      (Date.now() - new Date(analysis.generatedAt).getTime()) /
                        (1000 * 60 * 60 * 24)
                    )
                  : 0
              }
              completeness={100} // Default to 100% for completed analyses
              avgReliability={
                dataSources.length > 0
                  ? dataSources.reduce((sum, ds) => sum + ds.reliability, 0) /
                    dataSources.length
                  : 0
              }
            />

            {/* Executive Summary - Always visible at top */}
            <ExecutiveSummary analysis={analysis} />

            <TransitionWrapper
              isLoading={false} // Processing state handled by early return
              skeleton={
                <LoadingSpinner message="Loading analysis content..." />
              }
            >
              <div ref={profileRef}>
                {activeTab === 'profile' && (
                  <CustomerProfile analysis={analysis} />
                )}
              </div>

              <div ref={insightsRef}>
                {activeTab === 'insights' && (
                  <BusinessInsights analysis={analysis} />
                )}
              </div>

              <div ref={competitiveRef}>
                {activeTab === 'competitive' && (
                  <CompetitiveIntelligence
                    analysis={analysis}
                    sector="technology"
                  />
                )}
              </div>

              <div ref={riskRef}>
                {activeTab === 'risk' && <RiskAssessment analysis={analysis} />}
              </div>

              <div ref={recommendationsRef}>
                {activeTab === 'recommendations' && (
                  <StrategicRecommendations
                    analysis={analysis}
                    sector="technology"
                  />
                )}
              </div>

              <div ref={chatRef}>
                {activeTab === 'chat' && <DossierChat analysis={analysis} />}
              </div>
            </TransitionWrapper>
          </div>

          {/* Back to Top Button */}
          {showBackToTop && (
            <button
              onClick={scrollToTop}
              className="fixed bottom-24 right-8 bg-blue-600 hover:bg-blue-700 text-white rounded-full p-3 shadow-lg transition-all duration-300 hover:scale-110 z-10"
              aria-label="Back to top"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
          )}

          {/* Footer */}
          <div className="flex justify-between items-center p-6 border-t border-gray-200 bg-gray-50">
            <div className="text-sm text-gray-500">
              <div className="flex items-center space-x-4">
                <span>Analysis Type: {analysis.analysisType || 'FULL'}</span>
                <span>Status: {analysis.status}</span>
                {analysis.confidenceScore && (
                  <span>Confidence: {analysis.confidenceScore}%</span>
                )}
                {analysis.processingTime && (
                  <span>
                    Processing Time:{' '}
                    {Math.round(analysis.processingTime / 1000)}s
                  </span>
                )}
              </div>
            </div>
            <div className="space-x-3">
              <Button
                variant="outline"
                icon={<Download className="w-4 h-4" />}
                onClick={handleExportPDF}
                disabled={analysis.status !== 'COMPLETED'}
              >
                Export PDF
              </Button>
              <Button
                icon={<Share2 className="w-4 h-4" />}
                onClick={handleShare}
                disabled={analysis.status !== 'COMPLETED'}
              >
                Share Analysis
              </Button>
            </div>
          </div>
        </div>
      </AnalysisErrorBoundary>
    </div>
  );
};

export default AnalysisResults;
