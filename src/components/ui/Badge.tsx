import React from 'react';

/**
 * Badge Component - Modern Status Indicators
 */

interface BadgeProps {
  children: React.ReactNode;
  variant?:
    | 'default'
    | 'primary'
    | 'secondary'
    | 'success'
    | 'warning'
    | 'error'
    | 'accent';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  rounded?: 'sm' | 'md' | 'lg' | 'full';
  icon?: React.ReactNode;
  pulse?: boolean;
  className?: string;
}

const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'default',
  size = 'sm',
  rounded = 'full',
  icon,
  pulse = false,
  className = '',
}) => {
  const baseClasses = `
    inline-flex items-center font-medium transition-all duration-200
    ${pulse ? 'animate-pulse-soft' : ''}
  `;

  const variantClasses = {
    default: 'bg-secondary-100 text-secondary-800 border border-secondary-200',
    primary:
      'bg-gradient-to-r from-primary-100 to-primary-200 text-primary-800 border border-primary-300',
    secondary:
      'bg-gradient-to-r from-secondary-100 to-secondary-200 text-secondary-800 border border-secondary-300',
    success:
      'bg-gradient-to-r from-success-100 to-success-200 text-success-800 border border-success-300',
    warning:
      'bg-gradient-to-r from-warning-100 to-warning-200 text-warning-800 border border-warning-300',
    error:
      'bg-gradient-to-r from-error-100 to-error-200 text-error-800 border border-error-300',
    accent:
      'bg-gradient-to-r from-accent-100 to-accent-200 text-accent-800 border border-accent-300',
  };

  const sizeClasses = {
    xs: 'px-2 py-0.5 text-xs',
    sm: 'px-2.5 py-1 text-xs',
    md: 'px-3 py-1.5 text-sm',
    lg: 'px-4 py-2 text-base',
  };

  const roundedClasses = {
    sm: 'rounded-sm',
    md: 'rounded-md',
    lg: 'rounded-lg',
    full: 'rounded-full',
  };

  const classes = `
    ${baseClasses}
    ${variantClasses[variant]}
    ${sizeClasses[size]}
    ${roundedClasses[rounded]}
    ${className}
  `
    .replace(/\s+/g, ' ')
    .trim();

  return (
    <span className={classes}>
      {icon && <span className="mr-1.5 -ml-0.5">{icon}</span>}
      {children}
    </span>
  );
};

export default Badge;
