import React from 'react';
import { cx } from './utils';

export interface TableProps extends React.TableHTMLAttributes<HTMLTableElement> {
  rowActions?: boolean;
  containerClassName?: string;
}

export const Table: React.FC<TableProps> = ({
  rowActions,
  containerClassName,
  className,
  ...props
}) => {
  return (
    <div className={cx('ui-table-wrap', containerClassName)}>
      <table
        className={cx('ui-table', rowActions && 'ui-table--actions', className)}
        {...props}
      />
    </div>
  );
};

export const THead: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  className,
  ...props
}) => <thead className={cx('ui-thead', className)} {...props} />;

export const TBody: React.FC<React.HTMLAttributes<HTMLTableSectionElement>> = ({
  className,
  ...props
}) => <tbody className={cx('ui-tbody', className)} {...props} />;

export const TR: React.FC<React.HTMLAttributes<HTMLTableRowElement>> = ({
  className,
  ...props
}) => <tr className={cx('ui-tr', className)} {...props} />;

export interface THProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  actions?: boolean;
}

export const TH: React.FC<THProps> = ({ actions, className, ...props }) => (
  <th
    className={cx('ui-th', actions && 'is-actions', className)}
    data-actions={actions ? 'true' : undefined}
    {...props}
  />
);

export interface TDProps extends React.TdHTMLAttributes<HTMLTableCellElement> {
  actions?: boolean;
}

export const TD: React.FC<TDProps> = ({ actions, className, ...props }) => (
  <td
    className={cx('ui-td', actions && 'is-actions', className)}
    data-actions={actions ? 'true' : undefined}
    {...props}
  />
);
