import { create } from 'zustand';
import {
  branchManagementApi,
  type BranchItemResponse,
  type BranchesUpdatedEventDetail,
} from '../pages/store/api/branchManagementApi';

export const ACTIVE_BRANCH_STORAGE_KEY = 'mtgrms_active_branch';
export const BRANCH_CHANGED_EVENT = 'mtgrms:branch-changed';

export interface ActiveBranchOption {
  id: string;
  code: string;
  name: string;
  address?: string;
  isHeadquarter?: boolean;
}

const LEGACY_DEMO_IDS = new Set([
  '01a181dc-5902-7b21-b424-1c9ea18e917d',
  '01a181dc-5902-71fe-ba6d-aeb9700b4743',
]);

function parseStoredBranch(raw: string | null): ActiveBranchOption | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.id === 'string' &&
      parsed.id.trim() &&
      parsed.id !== 'ALL' &&
      !LEGACY_DEMO_IDS.has(parsed.id)
    ) {
      return {
        id: parsed.id,
        code: typeof parsed.code === 'string' ? parsed.code : '',
        name: typeof parsed.name === 'string' ? parsed.name : '',
        address: typeof parsed.address === 'string' ? parsed.address : undefined,
        isHeadquarter: Boolean(parsed.isHeadquarter),
      };
    }
  } catch {
    // ignore malformed JSON
  }
  return null;
}

/**
 * Ưu tiên đọc từ sessionStorage (độc lập theo từng tab),
 * fallback về localStorage làm gợi ý khi mở tab mới.
 */
export function readSessionActiveBranch(): ActiveBranchOption | null {
  try {
    const fromSession = parseStoredBranch(
      sessionStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY),
    );
    if (fromSession) return fromSession;
  } catch {
    // ignore
  }
  try {
    return parseStoredBranch(localStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY));
  } catch {
    return null;
  }
}

function persistBranchToSession(branch: ActiveBranchOption | null) {
  try {
    if (branch) {
      const serialized = JSON.stringify(branch);
      sessionStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, serialized);
      // Mirror sang localStorage làm gợi ý cho tab mới & tương thích các màn cũ đọc localStorage
      localStorage.setItem(ACTIVE_BRANCH_STORAGE_KEY, serialized);
    } else {
      sessionStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY);
      localStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function dispatchBranchChanged(branch: ActiveBranchOption) {
  try {
    window.dispatchEvent(
      new CustomEvent(BRANCH_CHANGED_EVENT, { detail: branch }),
    );
  } catch {
    // ignore
  }
}

interface ActiveBranchState {
  branches: ActiveBranchOption[];
  activeBranch: ActiveBranchOption | null;
  isLoading: boolean;
  isReady: boolean;
  hasLoadError: boolean;

  fetchBranches: (options?: { selectBranchId?: string }) => Promise<void>;
  selectBranch: (branch: ActiveBranchOption) => void;
  applyBranchesUpdatedEvent: (detail?: BranchesUpdatedEventDetail) => void;
  reset: () => void;
}

export const useActiveBranchStore = create<ActiveBranchState>((set, get) => ({
  branches: [],
  activeBranch: readSessionActiveBranch(),
  isLoading: false,
  isReady: false,
  hasLoadError: false,

  fetchBranches: async (options) => {
    set({ isLoading: true });
    try {
      const res = await branchManagementApi.getBranches({ pageSize: 50 });
      if (!res.success || !res.data?.items) {
        set({ isLoading: false, isReady: true, hasLoadError: true });
        return;
      }

      const mapped: ActiveBranchOption[] = res.data.items.map(
        (b: BranchItemResponse) => ({
          id: b.id,
          code: b.code,
          name: b.name,
          address: b.address,
          isHeadquarter: b.isHeadquarter,
        }),
      );

      if (mapped.length === 0) {
        persistBranchToSession(null);
        set({
          branches: [],
          activeBranch: null,
          isLoading: false,
          isReady: true,
          hasLoadError: false,
        });
        return;
      }

      const current = get().activeBranch;
      const urlBranchId =
        !get().isReady && typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('branchId')
          : null;
      const preferredId =
        options?.selectBranchId ??
        (urlBranchId && urlBranchId !== 'ALL' ? urlBranchId : undefined) ??
        current?.id ??
        readSessionActiveBranch()?.id;

      const resolved =
        mapped.length === 1
          ? mapped[0]
          : (mapped.find((b) => b.id === preferredId) ?? mapped[0]);

      const changed =
        !current ||
        current.id !== resolved.id ||
        current.name !== resolved.name ||
        current.code !== resolved.code ||
        current.address !== resolved.address;

      persistBranchToSession(resolved);
      set({
        branches: mapped,
        activeBranch: resolved,
        isLoading: false,
        isReady: true,
        hasLoadError: false,
      });

      if (changed) {
        dispatchBranchChanged(resolved);
      }
    } catch {
      set({ isLoading: false, isReady: true, hasLoadError: true });
    }
  },

  selectBranch: (branch) => {
    persistBranchToSession(branch);
    set({ activeBranch: branch, isReady: true });
    dispatchBranchChanged(branch);
  },

  applyBranchesUpdatedEvent: (detail) => {
    if (!detail) return;

    if (detail.action === 'create' && detail.branch) {
      const createdBranch: ActiveBranchOption = {
        id: detail.branch.id,
        code: detail.branch.code,
        name: detail.branch.name,
        address: detail.branch.address,
        isHeadquarter: detail.branch.isHeadquarter,
      };
      set((state) => ({
        branches: state.branches.some((b) => b.id === createdBranch.id)
          ? state.branches
          : [createdBranch, ...state.branches],
      }));
      if (detail.selectCreated) {
        get().selectBranch(createdBranch);
      }
    } else if (detail.action === 'update' && detail.branch) {
      const updated = detail.branch;
      const current = get().activeBranch;
      set((state) => ({
        branches: state.branches.map((b) =>
          b.id === updated.id
            ? {
                ...b,
                code: updated.code,
                name: updated.name,
                address: updated.address,
                isHeadquarter: updated.isHeadquarter,
              }
            : b,
        ),
      }));
      if (current && current.id === updated.id) {
        const next: ActiveBranchOption = {
          ...current,
          code: updated.code,
          name: updated.name,
          address: updated.address,
          isHeadquarter: updated.isHeadquarter,
        };
        get().selectBranch(next);
      }
    } else if (detail.action === 'delete' && detail.branchId) {
      const deletedId = detail.branchId;
      const remaining = get().branches.filter((b) => b.id !== deletedId);
      const current = get().activeBranch;
      set({ branches: remaining });
      if (current && current.id === deletedId) {
        const fallback = remaining[0] ?? null;
        persistBranchToSession(fallback);
        set({ activeBranch: fallback });
        if (fallback) {
          dispatchBranchChanged(fallback);
        }
      }
    }

    const targetId =
      detail.selectCreated && detail.branch ? detail.branch.id : undefined;
    void get().fetchBranches({ selectBranchId: targetId });
  },

  reset: () => {
    persistBranchToSession(null);
    set({
      branches: [],
      activeBranch: null,
      isLoading: false,
      isReady: false,
      hasLoadError: false,
    });
  },
}));
