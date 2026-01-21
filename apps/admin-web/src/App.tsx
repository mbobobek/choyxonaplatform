import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { adminRoutes } from './app/nav';
import DashboardPage from './pages/DashboardPage';
import DiagnosticsPage from './pages/DiagnosticsPage';
import OrdersPage from './pages/OrdersPage';
import RoomsPage from './pages/RoomsPage';
import RoomQrPrintPage from './features/rooms/RoomQrPrintPage';
import SettingsPage from './pages/SettingsPage';
import StaffPage from './pages/StaffPage';
import TablesPage from './pages/TablesPage';
import MenuPage from './pages/MenuPage';
import CreateCategoryPage from './pages/CreateCategoryPage';
import CreateItemPage from './pages/CreateItemPage';
import EmployeesPage from './pages/EmployeesPage';
import CreateEmployeePage from './pages/CreateEmployeePage';

const CategoriesRedirect = () => {
  const location = useLocation();
  return <Navigate to={`/menu${location.search}`} replace />;
};

const MenuItemsRedirect = () => {
  const location = useLocation();
  return <Navigate to={`/menu${location.search}`} replace />;
};

const App = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path={adminRoutes.dashboard} element={<DashboardPage />} />
        <Route path={adminRoutes.orders} element={<OrdersPage />} />
        <Route path={adminRoutes.rooms} element={<RoomsPage />} />
        <Route path="/rooms/:roomId/qr/print" element={<RoomQrPrintPage />} />
        <Route path={adminRoutes.tables} element={<TablesPage />} />
        <Route path={adminRoutes.menu} element={<MenuPage />} />
        <Route path="/menu/categories/new" element={<CreateCategoryPage />} />
        <Route path="/menu/items/new" element={<CreateItemPage />} />
        <Route path="/menu/categories" element={<CategoriesRedirect />} />
        <Route path={adminRoutes.menuItems} element={<MenuItemsRedirect />} />
        <Route path={adminRoutes.employees} element={<EmployeesPage />} />
        <Route path="/employees/new" element={<CreateEmployeePage />} />
        <Route path={adminRoutes.staff} element={<StaffPage />} />
        <Route path={adminRoutes.settings} element={<SettingsPage />} />
        <Route path={adminRoutes.diagnostics} element={<DiagnosticsPage />} />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
