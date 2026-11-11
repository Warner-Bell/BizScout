import React from 'react';

/**
 * Button Component
 * Real functionality - performs actual actions
 */

interface ButtonProps {
  variant?:
    | 'primary'
    | 'secondary'
    | 'ghost'
    | 'outline'
    | 'accent'
    | 'success'
    | 'warning'
    | 'error';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  type?: 'button' | 'submit' | 'reset';
  className?: string;
  fullWidth?: boolean;
  rounded?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
}

const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  children,
  onClick,
  disabled = false,
  loading = false,
  icon,
  iconPosition = 'left',
  type = 'button',
  className = '',
  fullWidth = false,
  rounded = 'lg',
}) => {
  const baseClasses = `
    inline-flex items-center justify-center font-medium transition-all duration-200 
    focus:outline-none focus:ring-2 focus:ring-offset-2 
    disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none
    relative overflow-hidden group
    ${fullWidth ? 'w-full' : ''}
  `;

  const variantClasses = {
    primary: `
      bg-gradient-to-r from-primary-600 to-primary-700 text-white 
      hover:from-primary-700 hover:to-primary-800 focus:ring-primary-500 
      shadow-soft hover:shadow-medium transform hover:scale-[1.02]
      before:absolute before:inset-0 before:bg-gradient-to-r before:from-white/0 before:via-white/10 before:to-white/0
      before:translate-x-[-100%] hover:before:translate-x-[100%] before:transition-transform before:duration-700
    `,
    secondary: `
      bg-white text-secondary-700 border border-secondary-300 
      hover:bg-secondary-50 hover:border-secondary-400 focus:ring-primary-500 
      shadow-soft hover:shadow-medium transform hover:scale-[1.02]
    `,
    ghost: `
      text-secondary-600 hover:text-secondary-900 hover:bg-secondary-100 
      focus:ring-primary-500 transform hover:scale-[1.02]
    `,
    outline: `
      border-2 border-primary-600 text-primary-600 hover:bg-primary-50 
      focus:ring-primary-500 shadow-soft hover:shadow-medium transform hover:scale-[1.02]
    `,
    accent: `
      bg-gradient-to-r from-accent-500 to-accent-600 text-white 
      hover:from-accent-600 hover:to-accent-700 focus:ring-accent-500 
      shadow-glow-accent hover:shadow-strong transform hover:scale-[1.02]
    `,
    success: `
      bg-gradient-to-r from-success-500 to-success-600 text-white 
      hover:from-success-600 hover:to-success-700 focus:ring-success-500 
      shadow-soft hover:shadow-medium transform hover:scale-[1.02]
    `,
    warning: `
      bg-gradient-to-r from-warning-500 to-warning-600 text-white 
      hover:from-warning-600 hover:to-warning-700 focus:ring-warning-500 
      shadow-soft hover:shadow-medium transform hover:scale-[1.02]
    `,
    error: `
      bg-gradient-to-r from-error-500 to-error-600 text-white 
      hover:from-error-600 hover:to-error-700 focus:ring-error-500 
      shadow-soft hover:shadow-medium transform hover:scale-[1.02]
    `,
  };

  const sizeClasses = {
    xs: 'px-2.5 py-1.5 text-xs',
    sm: 'px-3 py-2 text-sm',
    md: 'px-4 py-2.5 text-base',
    lg: 'px-6 py-3 text-lg',
    xl: 'px-8 py-4 text-xl',
  };

  const roundedClasses = {
    sm: 'rounded-sm',
    md: 'rounded-md',
    lg: 'rounded-lg',
    xl: 'rounded-xl',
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

  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      className={classes}
      onClick={onClick}
      disabled={isDisabled}
      aria-disabled={isDisabled}
    >
      {loading && (
        <svg
          className="animate-spin -ml-1 mr-2 h-4 w-4"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            fill="currentColor"
            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
          />
        </svg>
      )}

      {icon && iconPosition === 'left' && !loading && (
        <span className="mr-2 transition-transform group-hover:scale-110">
          {icon}
        </span>
      )}

      <span className="relative z-10">{children}</span>

      {icon && iconPosition === 'right' && !loading && (
        <span className="ml-2 transition-transform group-hover:scale-110">
          {icon}
        </span>
      )}
    </button>
  );
};

export default Button;
