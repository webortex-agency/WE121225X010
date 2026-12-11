import React from 'react';
import { useSelector } from 'react-redux';
import { Navigate, Outlet, useLocation } from 'react-router-dom';

const ProtectedRoute = () => {
  const { userInfo } = useSelector((state) => state.auth);
  const location = useLocation();

  if (!userInfo?.token || !userInfo?.user) {
    return <Navigate to="/" replace />;
  }

  if (
    userInfo.user.must_change_password &&
    location.pathname !== '/account/password'
  ) {
    return <Navigate to="/account/password" replace />;
  }

  return <Outlet />;
};

export default ProtectedRoute;
