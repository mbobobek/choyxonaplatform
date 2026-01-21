import React from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { cx } from '../ui/utils';

export interface SidebarItem {
  key: string;
  label: React.ReactNode;
  to?: string;
  href?: string;
  icon?: React.ReactNode;
  onClick?: () => void;
}

export interface SidebarProps {
  items?: SidebarItem[];
  activeKey?: string;
  brand?: string;
  subtitle?: string;
  footer?: React.ReactNode;
  isOpen?: boolean;
  onClose?: () => void;
  onNavigate?: (item: SidebarItem) => void;
}

const Sidebar: React.FC<SidebarProps> = ({
  items,
  activeKey,
  brand,
  subtitle,
  footer,
  isOpen,
  onClose,
  onNavigate,
}) => {
  const { t } = useTranslation();
  const navItems = items && items.length > 0 ? items : [];
  const brandText = brand ?? t('app.brand');
  const subtitleText = subtitle ?? t('app.subtitle');

  const handleItemClick = (item: SidebarItem) => {
    item.onClick?.();
    onNavigate?.(item);
    onClose?.();
  };

  return (
    <aside className={cx('admin-sidebar', isOpen && 'is-open')}>
      <div className="admin-sidebar__header">
        <div className="admin-sidebar__logo">
          <span className="admin-sidebar__mark" aria-hidden="true" />
          <div>
            <div className="admin-sidebar__brand">{brandText}</div>
            {subtitleText && (
              <div className="admin-sidebar__subtitle">{subtitleText}</div>
            )}
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            className="admin-sidebar__close"
            onClick={onClose}
            aria-label={t('sidebar.close')}
          >
            <span className="ui-icon-close" aria-hidden="true" />
          </button>
        )}
      </div>
      <nav className="admin-sidebar__nav">
        {navItems.map((item) => {
          const isActive = item.key === activeKey;
          const content = (
            <>
              {item.icon && (
                <span className="admin-sidebar__icon" aria-hidden="true">
                  {item.icon}
                </span>
              )}
              <span className="admin-sidebar__label">{item.label}</span>
            </>
          );

          if (item.to) {
            return (
              <NavLink
                key={item.key}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  cx(
                    'admin-sidebar__link',
                    (isActive || item.key === activeKey) && 'is-active'
                  )
                }
                onClick={() => handleItemClick(item)}
              >
                {content}
              </NavLink>
            );
          }

          if (item.href) {
            return (
              <a
                key={item.key}
                href={item.href}
                className={cx('admin-sidebar__link', isActive && 'is-active')}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleItemClick(item)}
              >
                {content}
              </a>
            );
          }

          return (
            <button
              key={item.key}
              type="button"
              className={cx('admin-sidebar__link', isActive && 'is-active')}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => handleItemClick(item)}
            >
              {content}
            </button>
          );
        })}
      </nav>
      {footer && <div className="admin-sidebar__footer">{footer}</div>}
    </aside>
  );
};

export default Sidebar;
