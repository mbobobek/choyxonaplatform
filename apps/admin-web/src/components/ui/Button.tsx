import React from 'react';
import { cx } from './utils';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      leftIcon,
      disabled,
      className,
      type,
      children,
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || loading;

    return (
      <button
        ref={ref}
        type={type ?? 'button'}
        className={cx(
          'ui-btn',
          `ui-btn--${variant}`,
          `ui-btn--${size}`,
          loading && 'is-loading',
          isDisabled && 'is-disabled',
          className
        )}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading ? (
          <span className="ui-btn__spinner" aria-hidden="true" />
        ) : (
          leftIcon && (
            <span className="ui-btn__icon" aria-hidden="true">
              {leftIcon}
            </span>
          )
        )}
        <span className="ui-btn__label">{children}</span>
      </button>
    );
  }
);

Button.displayName = 'Button';

export default Button;
