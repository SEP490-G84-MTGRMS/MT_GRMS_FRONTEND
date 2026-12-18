import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../../../stores/useAuthStore';

const staffCreateRoutes: Record<string, string> = {
  '/store-owner/goods-receipts/create': '/employee/goods-receipts/create',
  '/store-owner/supplier-returns/create': '/employee/supplier-returns/create',
};

export function StaffGoodsReceiptRedirect({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuthStore();
  const { pathname } = useLocation();
  const staffPath = staffCreateRoutes[pathname.replace(/\/$/, '')];

  if (
    isAuthenticated &&
    !user?.isAdmin &&
    user?.role === 'STAFF' &&
    staffPath
  ) {
    return <Navigate to={staffPath} replace />;
  }

  return children;
}
