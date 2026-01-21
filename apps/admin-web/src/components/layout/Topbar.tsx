import React from 'react';
import { useTranslation } from 'react-i18next';

export interface TopbarProps {
  title?: string;
  actions?: React.ReactNode;
  onMenuClick?: () => void;
}

const Topbar: React.FC<TopbarProps> = ({ title, actions, onMenuClick }) => {
  const { t } = useTranslation();
  const displayTitle = title ?? t('topbar.defaultTitle');

  return (
    <header className="admin-topbar">
      <div className="admin-topbar__left">
        {onMenuClick && (
          <button
            type="button"
            className="admin-topbar__menu"
            onClick={onMenuClick}
            aria-label={t('topbar.menuLabel')}
          >
            <span className="admin-topbar__menu-icon" aria-hidden="true" />
          </button>
        )}
        {displayTitle && <h1 className="admin-topbar__title">{displayTitle}</h1>}
      </div>
      {actions && <div className="admin-topbar__actions">{actions}</div>}
    </header>
  );
};

export default Topbar;
