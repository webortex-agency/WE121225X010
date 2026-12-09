import { useSelector } from 'react-redux';
import { Navigate, Outlet } from 'react-router-dom';
import roleHome from '../utils/roleHome';

/**
 * Role-aware route guard. Assumes it is nested inside ProtectedRoute, but also
 * handles the unauthenticated case for safety.
 */
const RoleRoute = ({ roles = [] }) => {
  const { userInfo } = useSelector((state) => state.auth);
  if (!userInfo) return <Navigate to="/" replace />;

  const role = userInfo?.user?.role || userInfo?.role;
  if (roles.length > 0 && !roles.includes(role)) {
    return <Navigate to={roleHome(userInfo)} replace />;
  }

  return <Outlet />;
};

export default RoleRoute;
