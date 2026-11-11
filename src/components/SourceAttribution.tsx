import React, { useState } from 'react';
import {
  ExternalLink,
  Info,
  CheckCircle,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import { isSafeExternalUrl } from '../utils/urlSafety';

interface DataSource {
  type: string;
  reliability: number;
  url: string;
  lastUpdated?: string;
}

interface SourceAttributionProps {
  sources: DataSource[];
  compact?: boolean;
}

const SourceAttribution: React.FC<SourceAttributionProps> = ({
  sources,
  compact = false,
}) => {
  const [showDetails, setShowDetails] = useState(false);

  const getReliabilityIcon = (reliability: number) => {
    if (reliability >= 0.8)
      return <CheckCircle className="w-3 h-3 text-green-600" />;
    if (reliability >= 0.6)
      return <AlertTriangle className="w-3 h-3 text-yellow-600" />;
    return <XCircle className="w-3 h-3 text-red-600" />;
  };

  const getReliabilityColor = (reliability: number) => {
    if (reliability >= 0.8)
      return 'text-green-600 bg-green-50 border-green-200';
    if (reliability >= 0.6)
      return 'text-yellow-600 bg-yellow-50 border-yellow-200';
    return 'text-red-600 bg-red-50 border-red-200';
  };

  if (sources.length === 0) {
    return (
      <div className="text-xs text-gray-400 italic">No sources available</div>
    );
  }

  if (compact) {
    return (
      <div className="flex items-center space-x-2">
        <button
          onClick={() => setShowDetails(!showDetails)}
          className="flex items-center text-xs text-blue-600 hover:text-blue-800"
        >
          <Info className="w-3 h-3 mr-1" />
          {sources.length} source{sources.length > 1 ? 's' : ''}
        </button>
        {showDetails && (
          <div className="absolute z-10 mt-1 bg-white border border-gray-200 rounded-md shadow-lg p-3 min-w-64">
            <div className="space-y-2">
              {sources.map((source, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between text-xs"
                >
                  <div className="flex items-center">
                    {getReliabilityIcon(source.reliability)}
                    <span className="ml-2 font-medium">{source.type}</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span
                      className={`px-2 py-1 rounded text-xs border ${getReliabilityColor(source.reliability)}`}
                    >
                      {Math.round(source.reliability * 100)}%
                    </span>
                    {isSafeExternalUrl(source.url) && (
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 hover:text-blue-800"
                      >
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-gray-50 rounded-lg p-3 mt-2">
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-sm font-medium text-gray-900">Data Sources</h4>
        <span className="text-xs text-gray-500">
          {sources.length} source{sources.length > 1 ? 's' : ''}
        </span>
      </div>
      <div className="space-y-2">
        {sources.map((source, index) => (
          <div
            key={index}
            className="flex items-center justify-between p-2 bg-white rounded border"
          >
            <div className="flex items-center">
              {getReliabilityIcon(source.reliability)}
              <div className="ml-3">
                <div className="text-sm font-medium text-gray-900">
                  {source.type}
                </div>
                {source.lastUpdated && (
                  <div className="text-xs text-gray-500">
                    Updated:{' '}
                    {new Date(source.lastUpdated).toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                )}
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <span
                className={`px-2 py-1 rounded text-xs border ${getReliabilityColor(source.reliability)}`}
              >
                {Math.round(source.reliability * 100)}% reliable
              </span>
              {isSafeExternalUrl(source.url) && (
                <a
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 hover:text-blue-800 p-1"
                  title="View source"
                >
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default SourceAttribution;
