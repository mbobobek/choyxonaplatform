import React from 'react';
import { cx } from './utils';

export type BadgeVariant = 'success' | 'warn' | 'error' | 'info' | 'neutral';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  className,
  children,
  ...props
}) => {
  return (
    <span className={cx('ui-badge', `ui-badge--${variant}`, className)} {...props}>
      {children}
    </span>
  );
};

export default Badge;
