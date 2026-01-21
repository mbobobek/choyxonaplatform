import React, { useId } from 'react';
import { cx } from './utils';

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  errorText?: string;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    { label, helperText, errorText, id, className, disabled, ...props },
    ref
  ) => {
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const helperId = helperText ? `${inputId}-help` : undefined;
    const errorId = errorText ? `${inputId}-error` : undefined;
    const describedBy = [errorId, helperId].filter(Boolean).join(' ') || undefined;

    return (
      <div className="ui-field">
        {label && (
          <label className="ui-label" htmlFor={inputId}>
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cx(
            'ui-input',
            errorText && 'ui-input--error',
            disabled && 'is-disabled',
            className
          )}
          aria-invalid={!!errorText}
          aria-describedby={describedBy}
          disabled={disabled}
          {...props}
        />
        {errorText ? (
          <div id={errorId} className="ui-error">
            {errorText}
          </div>
        ) : (
          helperText && (
            <div id={helperId} className="ui-help">
              {helperText}
            </div>
          )
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;
