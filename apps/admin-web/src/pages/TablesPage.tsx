import { Navigate, useLocation } from 'react-router-dom';

const TablesPage = () => {
  const location = useLocation();
  return <Navigate to={`/rooms${location.search}`} replace />;
};

export default TablesPage;
