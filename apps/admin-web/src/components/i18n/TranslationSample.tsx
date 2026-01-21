import React from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../ui/Button';

const TranslationSample: React.FC = () => {
  const { t } = useTranslation();

  return (
    <section className="ui-card">
      <div className="ui-card__body">
        <h2 className="ui-card__title">{t('sample.title')}</h2>
        <p className="ui-muted">{t('sample.description')}</p>
        <Button size="sm">{t('sample.action')}</Button>
      </div>
    </section>
  );
};

export default TranslationSample;
