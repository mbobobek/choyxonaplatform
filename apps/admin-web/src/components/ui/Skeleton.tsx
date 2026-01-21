import React from 'react';
import { cx } from './utils';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  width?: number | string;
  height?: number | string;
  circle?: boolean;
  animate?: boolean;
}

const Skeleton: React.FC<SkeletonProps> = ({
  width,
  height,
  circle,
  animate = true,
  className,
  style,
  ...props
}) => {
  return (
    <div
      className={cx(
        'ui-skeleton',
        circle && 'is-circle',
        animate && 'is-animated',
        className
      )}
      style={{ width, height, ...style }}
      {...props}
    />
  );
};

export default Skeleton;
