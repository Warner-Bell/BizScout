import React from 'react';
import SourceAttribution from './SourceAttribution';

interface DataSource {
  type: string;
  reliability: number;
  url: string;
  lastUpdated?: string;
}

interface InsightItemProps {
  content: string;
  sources?: DataSource[];
  className?: string;
}

const InsightItem: React.FC<InsightItemProps> = ({
  content,
  sources = [],
  className = 'bg-blue-50 border-l-4 border-blue-600',
}) => {
  return (
    <div className={`p-4 rounded-lg ${className}`}>
      <div className="text-gray-700 mb-2">{content}</div>
      {sources.length > 0 && <SourceAttribution sources={sources} compact />}
    </div>
  );
};

export default InsightItem;
