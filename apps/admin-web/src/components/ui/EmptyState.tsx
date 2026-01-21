import React from 'react';
import { cx } from './utils';

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  title: string;
  description?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  action,
  icon,
  className,
  ...props
}) => {
  return (
    <div className={cx('ui-empty', className)} {...props}>
      {icon && <div className="ui-empty__icon">{icon}</div>}
      <div className="ui-empty__content">
        <h3 className="ui-empty__title">{title}</h3>
        {description && (
          <p className="ui-empty__description">{description}</p>
        )}
        {action && <div className="ui-empty__action">{action}</div>}
      </div>
    </div>
  );
};

export default EmptyState;
