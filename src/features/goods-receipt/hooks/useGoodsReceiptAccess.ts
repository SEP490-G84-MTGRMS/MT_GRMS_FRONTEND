import { useAuthStore } from '../../../stores/useAuthStore';
import type { UserRole } from '../types/grn.types';

export function useGoodsReceiptAccess(defaultRole: UserRole, searchParams: URLSearchParams) {
  const user = useAuthStore((state) => state.user);
  const isStaff = user?.role === 'STAFF';
  const role: UserRole = isStaff
    ? 'employee'
    : (searchParams.get('role') as UserRole | null) || defaultRole;
  const employeeBranchId = isStaff
    ? user.branchId || ''
    : searchParams.get('branch') || '';

  return { isStaff, role, employeeBranchId };
}
