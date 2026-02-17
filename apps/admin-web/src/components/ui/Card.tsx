import React from 'react';
import { cx } from './utils';

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  as?: Exclude<React.ElementType, number>;
}

const Card: React.FC<CardProps> = ({
  as: Component = 'section',
  className,
  children,
  ...props
}) => {
  return (
    <Component className={cx('ui-card', className)} {...props}>
      <div className="ui-card__body">{children}</div>
    </Component>
  );
};

export default Card;
