import type { SidebarItem } from '../components/layout/Sidebar';

export const adminRoutes = {
  dashboard: '/',
  orders: '/orders',
  rooms: '/rooms',
  tables: '/tables',
  menu: '/menu',
  menuItems: '/menu/items',
  employees: '/employees',
  staff: '/staff',
  settings: '/settings',
  diagnostics: '/diagnostics',
};

export const adminNavItems: SidebarItem[] = [
  { key: 'dashboard', label: 'Dashboard', to: adminRoutes.dashboard },
  { key: 'orders', label: 'Buyurtmalar', to: adminRoutes.orders },
  { key: 'rooms', label: 'Xonalar', to: adminRoutes.rooms },
  { key: 'menu-items', label: 'Taomlar', to: adminRoutes.menu },
  { key: 'employees', label: 'Xodimlar', to: adminRoutes.employees },
  { key: 'settings', label: 'Sozlamalar', to: adminRoutes.settings },
];
