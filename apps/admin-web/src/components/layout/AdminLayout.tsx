import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { adminNavItems } from '../../app/nav';
import Sidebar, { SidebarItem } from './Sidebar';
import Topbar from './Topbar';

export interface AdminLayoutProps {
  children: React.ReactNode;
  title?: string;
  actions?: React.ReactNode;
  sidebarItems?: SidebarItem[];
  activeSidebarKey?: string;
  brand?: string;
  subtitle?: string;
  sidebarFooter?: React.ReactNode;
}

const AdminLayout: React.FC<AdminLayoutProps> = ({
  children,
  title,
  actions,
  sidebarItems,
  activeSidebarKey,
  brand,
  subtitle,
  sidebarFooter,
}) => {
  const { t } = useTranslation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const resolvedSidebarItems =
    sidebarItems && sidebarItems.length > 0 ? sidebarItems : adminNavItems;

  const handleOpen = () => setSidebarOpen(true);
  const handleClose = () => setSidebarOpen(false);

  return (
    <div className="admin-shell">
      <Sidebar
        items={resolvedSidebarItems}
        activeKey={activeSidebarKey}
        brand={brand}
        subtitle={subtitle}
        footer={sidebarFooter}
        isOpen={sidebarOpen}
        onClose={handleClose}
      />
      <div className="admin-main">
        <Topbar title={title} actions={actions} onMenuClick={handleOpen} />
        <div className="admin-content">{children}</div>
      </div>
      {sidebarOpen && (
        <button
          type="button"
          className="admin-sidebar-backdrop"
          onClick={handleClose}
          aria-label={t('sidebar.close')}
        />
      )}
    </div>
  );
};

export default AdminLayout;
