import { Navigate, useLocation } from 'react-router-dom';

const MenuCategoriesPage = () => {
  const location = useLocation();
  return <Navigate to={`/menu${location.search}`} replace />;
};

export default MenuCategoriesPage;
