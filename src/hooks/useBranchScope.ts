import { useEffect, useState } from 'react';
import { useAuthStore } from '../stores/useAuthStore';
import {
  ACTIVE_BRANCH_STORAGE_KEY,
  BRANCH_CHANGED_EVENT,
  readSessionActiveBranch,
  useActiveBranchStore,
} from '../stores/useActiveBranchStore';

export { ACTIVE_BRANCH_STORAGE_KEY, BRANCH_CHANGED_EVENT };

export interface ActiveBranchInfo {
  id: string; // 'ALL' or branch UUID
  code: string;
  name: string;
}

const ALL_BRANCH: ActiveBranchInfo = {
  id: 'ALL',
  code: 'ALL',
  name: 'Toàn hệ thống',
};

export function readStoredActiveBranch(): ActiveBranchInfo {
  const stored = readSessionActiveBranch();
  if (stored) {
    return {
      id: stored.id,
      code: stored.code,
      name: stored.name,
    };
  }
  return ALL_BRANCH;
}

export interface BranchScopeResult {
  isStoreOwner: boolean;
  isEmployee: boolean;
  /** True when user is branch-scoped Employee and cannot switch branches. */
  isBranchLocked: boolean;
  /** True when the active branch context has been resolved (no longer pending initial fetch). */
  isBranchReady: boolean;
  /** Employee's assigned branchId, or '' for Store Owner. */
  lockedBranchId: string;
  /** Current active branch info (selected branch for Owner / assigned branch for Employee). */
  topbarBranch: ActiveBranchInfo;
  /** '' when unset/ALL (Store Owner), or branch UUID (session selection for Owner / assigned branch for Employee). */
  scopedBranchId: string;
  /** 'ALL' when unset/ALL (Store Owner), or branch UUID. */
  scopedBranchIdOrAll: string;
}

/**
 * Shared RBAC + Session branch synchronization hook:
 * - Store Owner / Admin: reads from useActiveBranchStore (backed by per-tab sessionStorage).
 * - Employee / Staff / Cashier: strictly locked to user.branchId.
 */
export function useBranchScope(
  defaultRole?: 'store_owner' | 'employee'
): BranchScopeResult {
  const user = useAuthStore((s) => s.user);
  const storeActiveBranch = useActiveBranchStore((s) => s.activeBranch);
  const storeBranches = useActiveBranchStore((s) => s.branches);
  const storeIsReady = useActiveBranchStore((s) => s.isReady);

  const rawRole = (user?.role ?? '').trim().toUpperCase().replace(/[-_\s]/g, '');
  const isEmployeeAuth =
    rawRole === 'EMPLOYEE' || rawRole === 'STAFF' || rawRole === 'CASHIER';
  const isEmployee = isEmployeeAuth || defaultRole === 'employee';
  const isStoreOwner = !isEmployee;
  const userBranchId = user?.branchId || '';

  // Fallback state for external CustomEvent dispatchers (legacy pages / unit tests)
  const [eventOverride, setEventOverride] = useState<ActiveBranchInfo | null>(
    () => {
      if (storeActiveBranch) return null;
      const stored = readSessionActiveBranch();
      return stored
        ? { id: stored.id, code: stored.code, name: stored.name }
        : null;
    }
  );

  // Clear external override whenever the central store updates
  useEffect(() => {
    if (storeActiveBranch) {
      setEventOverride(null);
    }
  }, [storeActiveBranch]);

  useEffect(() => {
    if (!isStoreOwner) return;

    const handleBranchChanged = (ev: Event) => {
      const detail = (ev as CustomEvent<Partial<ActiveBranchInfo>>).detail;
      if (detail && typeof detail.id === 'string' && detail.id.trim()) {
        const next: ActiveBranchInfo = {
          id: detail.id,
          code: detail.code || '',
          name: detail.name || '',
        };
        if (next.id === 'ALL') {
          setEventOverride(ALL_BRANCH);
        } else {
          setEventOverride(next);
        }
      } else {
        setEventOverride(readStoredActiveBranch());
      }
    };

    window.addEventListener(BRANCH_CHANGED_EVENT, handleBranchChanged);
    return () => {
      window.removeEventListener(BRANCH_CHANGED_EVENT, handleBranchChanged);
    };
  }, [isStoreOwner]);

  const ownerBranch: ActiveBranchInfo =
    eventOverride ??
    (storeActiveBranch
      ? {
          id: storeActiveBranch.id,
          code: storeActiveBranch.code,
          name: storeActiveBranch.name,
        }
      : ALL_BRANCH);

  const matchedEmployeeBranch = userBranchId
    ? storeBranches.find((b) => b.id === userBranchId)
    : undefined;

  const employeeBranch: ActiveBranchInfo = userBranchId
    ? {
        id: userBranchId,
        code: matchedEmployeeBranch?.code ?? '',
        name:
          matchedEmployeeBranch?.name ||
          user?.tenantName ||
          'Chi nhánh của bạn',
      }
    : ALL_BRANCH;

  const lockedBranchId = isEmployee ? userBranchId : '';
  const scopedBranchId = isEmployee
    ? userBranchId
    : ownerBranch.id === 'ALL'
      ? ''
      : ownerBranch.id;
  const scopedBranchIdOrAll = scopedBranchId || 'ALL';
  const isBranchReady = isEmployee
    ? Boolean(userBranchId)
    : storeIsReady || Boolean(scopedBranchId);

  return {
    isStoreOwner,
    isEmployee,
    isBranchLocked: isEmployee,
    isBranchReady,
    lockedBranchId,
    topbarBranch: isStoreOwner ? ownerBranch : employeeBranch,
    scopedBranchId,
    scopedBranchIdOrAll,
  };
}
