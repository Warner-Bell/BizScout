import React from 'react';
import { CheckCircle, Clock, XCircle, AlertCircle } from 'lucide-react';

/**
 * Status Component - Modern Status Indicators
 */

interface StatusProps {
  status: 'COMPLETED' | 'PROCESSING' | 'FAILED' | 'PENDING';
  size?: 'sm' | 'md' | 'lg';
  showIcon?: boolean;
  showText?: boolean;
  animated?: boolean;
  className?: string;
}

const Status: React.FC<StatusProps> = ({
  status,
  size = 'md',
  showIcon = true,
  showText = true,
  animated = true,
  className = '',
}) => {
  const statusConfig = {
    COMPLETED: {
      icon: CheckCircle,
      text: 'Completed',
      classes: 'status-success',
      iconColor: 'text-success-600',
    },
    PROCESSING: {
      icon: Clock,
      text: 'Processing',
      classes: 'status-processing',
      iconColor: 'text-primary-600',
    },
    FAILED: {
      icon: XCircle,
      text: 'Failed',
      classes: 'status-error',
      iconColor: 'text-error-600',
    },
    PENDING: {
      icon: AlertCircle,
      text: 'Pending',
      classes: 'status-warning',
      iconColor: 'text-warning-600',
    },
  };

  const sizeClasses = {
    sm: 'text-xs px-2 py-1',
    md: 'text-sm px-3 py-1.5',
    lg: 'text-base px-4 py-2',
  };

  const iconSizes = {
    sm: 'w-3 h-3',
    md: 'w-4 h-4',
    lg: 'w-5 h-5',
  };

  const config = statusConfig[status];
  const IconComponent = config.icon;

  const baseClasses = `
    inline-flex items-center font-medium rounded-full
    ${config.classes}
    ${sizeClasses[size]}
    ${animated && status === 'PROCESSING' ? 'animate-pulse-soft' : ''}
    ${className}
  `;

  return (
    <span className={baseClasses}>
      {showIcon && (
        <IconComponent
          className={`
            ${iconSizes[size]} 
            ${config.iconColor}
            ${showText ? 'mr-1.5' : ''}
            ${animated && status === 'PROCESSING' ? 'animate-spin' : ''}
          `}
        />
      )}
      {showText && config.text}
    </span>
  );
};

export default Status;
