import React, { useState } from 'react';
import {
  Clock,
  Database,
  CheckCircle,
  Shield,
  ChevronDown,
  ChevronRight,
  Globe,
  TrendingUp,
  FileText,
  Scale,
  Fingerprint,
  Lightbulb,
} from 'lucide-react';
import Badge from './ui/Badge';

/**
 * Data Quality Panel Component
 * Shows data sources, freshness, and reliability
 */

interface DataSource {
  sourceType: string;
  reliability: number;
  timestamp?: string;
  lastScraped?: string;
  url?: string;
}

interface DataQualityPanelProps {
  dataSources?: DataSource[];
  confidence?: number;
  dataAge?: number;
  completeness?: number;
  avgReliability?: number;
  compact?: boolean;
}

const DataQualityPanel: React.FC<DataQualityPanelProps> = ({
  dataSources = [],
  confidence = 0,
  dataAge = 0,
  completeness = 0,
  avgReliability = 0,
  compact = false,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const getSourceIcon = (sourceType: string) => {
    switch (sourceType.toUpperCase()) {
      case 'WEBSITE':
        return <Globe className="w-4 h-4" />;
      case 'NEWS':
        return <FileText className="w-4 h-4" />; // Google Search results
      case 'MARKET_RESEARCH':
        return <TrendingUp className="w-4 h-4" />; // Wikipedia
      case 'FINANCIAL':
        return <TrendingUp className="w-4 h-4" />;
      case 'REGULATORY_FILING':
        return <Scale className="w-4 h-4" />; // SEC EDGAR filings
      case 'DOMAIN_RECORD':
        return <Fingerprint className="w-4 h-4" />; // RDAP/WHOIS domain record
      case 'PATENT':
        return <Lightbulb className="w-4 h-4" />; // Public patent search
      default:
        return <Database className="w-4 h-4" />;
    }
  };

  const formatTimestamp = (timestamp?: string) => {
    if (!timestamp) return 'Unknown';
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  if (compact) {
    return (
      <div className="flex items-center space-x-2 text-xs text-gray-600">
        <Badge
          variant="default"
          size="xs"
          icon={<Database className="w-3 h-3" />}
        >
          {dataSources.length} sources
        </Badge>
        <Badge
          variant={avgReliability > 0.8 ? 'success' : 'warning'}
          size="xs"
          icon={<Shield className="w-3 h-3" />}
        >
          {Math.round(avgReliability * 100)}% reliable
        </Badge>
      </div>
    );
  }

  return (
    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg p-4 mb-4 border border-blue-200">
      {/* Header with badges */}
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-semibold text-gray-900 flex items-center">
          <Shield className="w-4 h-4 text-blue-600 mr-2" />
          Data Quality Indicators
        </h4>
        <button
          onClick={() => setIsExpanded(!isExpanded)}
          className="text-blue-600 hover:text-blue-800 transition-colors flex items-center text-xs font-medium"
        >
          {isExpanded ? (
            <>
              <ChevronDown className="w-4 h-4 mr-1" />
              Hide Details
            </>
          ) : (
            <>
              <ChevronRight className="w-4 h-4 mr-1" />
              View Sources
            </>
          )}
        </button>
      </div>

      {/* Quality Badges */}
      <div className="flex items-center space-x-2 flex-wrap gap-2">
        {/* Confidence Score */}
        {confidence > 0 && (
          <Badge
            variant={
              confidence > 80
                ? 'success'
                : confidence > 60
                  ? 'warning'
                  : 'error'
            }
            size="sm"
            icon={<CheckCircle className="w-3 h-3" />}
          >
            {confidence}% confidence
          </Badge>
        )}

        {/* Data Freshness */}
        <Badge
          variant={dataAge < 7 ? 'success' : dataAge < 30 ? 'warning' : 'error'}
          size="sm"
          icon={<Clock className="w-3 h-3" />}
        >
          {dataAge === 0
            ? 'Just collected'
            : dataAge < 1
              ? 'Today'
              : `${dataAge} days old`}
        </Badge>

        {/* Source Count */}
        <Badge
          variant={dataSources.length >= 3 ? 'success' : 'default'}
          size="sm"
          icon={<Database className="w-3 h-3" />}
        >
          {dataSources.length} data{' '}
          {dataSources.length === 1 ? 'source' : 'sources'}
        </Badge>

        {/* Completeness */}
        {completeness > 0 && (
          <Badge
            variant={
              completeness > 80
                ? 'success'
                : completeness > 60
                  ? 'warning'
                  : 'error'
            }
            size="sm"
            icon={<CheckCircle className="w-3 h-3" />}
          >
            {completeness}% complete
          </Badge>
        )}

        {/* Reliability */}
        {avgReliability > 0 && (
          <Badge
            variant={
              avgReliability > 0.8
                ? 'success'
                : avgReliability > 0.6
                  ? 'warning'
                  : 'error'
            }
            size="sm"
            icon={<Shield className="w-3 h-3" />}
          >
            {Math.round(avgReliability * 100)}% reliable
          </Badge>
        )}
      </div>

      {/* Expandable Source Details */}
      {isExpanded && dataSources.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="text-xs font-medium text-gray-700 mb-2">
            Data Sources Used:
          </div>
          {dataSources.map((source, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between p-3 bg-white rounded-lg border border-gray-200 hover:border-blue-300 transition-colors"
            >
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-blue-100 rounded-lg text-blue-600">
                  {getSourceIcon(source.sourceType)}
                </div>
                <div>
                  <div className="text-sm font-medium text-gray-900">
                    {source.sourceType.replace(/_/g, ' ')}
                  </div>
                  {source.url && (
                    <div className="text-xs text-gray-500 truncate max-w-xs">
                      {source.url}
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center space-x-3">
                <div className="text-xs text-gray-500">
                  {formatTimestamp(source.timestamp || source.lastScraped)}
                </div>
                <Badge
                  variant={
                    source.reliability > 0.8
                      ? 'success'
                      : source.reliability > 0.6
                        ? 'warning'
                        : 'error'
                  }
                  size="xs"
                >
                  {Math.round(source.reliability * 100)}%
                </Badge>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* No data message */}
      {isExpanded && dataSources.length === 0 && (
        <div className="mt-4 text-center py-4 bg-white rounded-lg border border-gray-200">
          <Database className="w-8 h-8 text-gray-400 mx-auto mb-2" />
          <p className="text-sm text-gray-500">No data sources available</p>
        </div>
      )}
    </div>
  );
};

export default DataQualityPanel;
