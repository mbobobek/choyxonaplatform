import { Navigate, useLocation } from 'react-router-dom';

const MenuItemsPage = () => {
  const location = useLocation();
  return <Navigate to={`/menu${location.search}`} replace />;
};

export default MenuItemsPage;
