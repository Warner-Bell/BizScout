import React, { forwardRef } from 'react';

/**
 * Input Component - Modern, Accessible Form Input
 */

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  variant?: 'default' | 'filled' | 'outlined';
  inputSize?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      error,
      hint,
      icon,
      iconPosition = 'left',
      variant = 'default',
      inputSize = 'md',
      fullWidth = true,
      className = '',
      ...props
    },
    ref
  ) => {
    const baseInputClasses = `
    transition-all duration-200 border focus:ring-2 focus:ring-offset-0
    disabled:opacity-50 disabled:cursor-not-allowed
    placeholder:text-secondary-400
    ${fullWidth ? 'w-full' : ''}
  `;

    const variantClasses = {
      default: `
      bg-white border-secondary-300 focus:border-primary-500 focus:ring-primary-500
      hover:border-secondary-400 rounded-xl shadow-soft focus:shadow-glow
    `,
      filled: `
      bg-secondary-50 border-transparent focus:bg-white focus:border-primary-500 focus:ring-primary-500
      hover:bg-secondary-100 rounded-xl
    `,
      outlined: `
      bg-transparent border-2 border-secondary-300 focus:border-primary-500 focus:ring-primary-500
      hover:border-secondary-400 rounded-xl
    `,
    };

    const sizeClasses = {
      sm: 'px-3 py-2 text-sm',
      md: 'px-4 py-3 text-base',
      lg: 'px-5 py-4 text-lg',
    };

    const inputClasses = `
    ${baseInputClasses}
    ${variantClasses[variant]}
    ${sizeClasses[inputSize]}
    ${icon ? (iconPosition === 'left' ? 'pl-10' : 'pr-10') : ''}
    ${error ? 'border-error-500 focus:border-error-500 focus:ring-error-500' : ''}
    ${className}
  `
      .replace(/\s+/g, ' ')
      .trim();

    return (
      <div className={fullWidth ? 'w-full' : ''}>
        {label && (
          <label className="block text-sm font-medium text-secondary-700 mb-2">
            {label}
            {props.required && <span className="text-error-500 ml-1">*</span>}
          </label>
        )}

        <div className="relative">
          {icon && iconPosition === 'left' && (
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <span className="text-secondary-400">{icon}</span>
            </div>
          )}

          <input ref={ref} className={inputClasses} {...props} />

          {icon && iconPosition === 'right' && (
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
              <span className="text-secondary-400">{icon}</span>
            </div>
          )}
        </div>

        {error && (
          <p className="mt-2 text-sm text-error-600 animate-fade-in">{error}</p>
        )}

        {hint && !error && (
          <p className="mt-2 text-sm text-secondary-500">{hint}</p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;
