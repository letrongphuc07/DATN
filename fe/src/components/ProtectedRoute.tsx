import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

type Props = {
  children: React.ReactNode;
  roles?: string[]; // if provided, require any of these roles
};

const ProtectedRoute: React.FC<Props> = ({ children, roles }) => {
  const { isAuthenticated, user, isLoading } = useAuth();

  if (isLoading) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;

  if (roles && roles.length > 0) {
    const hasRole = user?.roles?.some((r) => roles.includes(r));
    if (!hasRole) return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;


