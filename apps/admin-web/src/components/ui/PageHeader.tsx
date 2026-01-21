import React from 'react';
import Card from './Card';

export interface PageHeaderProps {
  title: string;
  description?: string;
}

const PageHeader: React.FC<PageHeaderProps> = ({ title, description }) => {
  return (
    <Card>
      <h2 className="ui-card__title">{title}</h2>
      {description && <p className="ui-muted">{description}</p>}
    </Card>
  );
};

export default PageHeader;
