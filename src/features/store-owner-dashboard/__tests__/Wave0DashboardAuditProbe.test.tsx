import '@testing-library/jest-dom/vitest';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { StoreOwnerDashboardPage } from '../pages/StoreOwnerDashboardPage';
import { DashboardSummaryRow } from '../components/DashboardSummaryRow';
import { getStoreOwnerDashboard, type StoreOwnerDashboardData } from '../api/dashboardApi';
import { useBranchScope } from '../../../hooks/useBranchScope';
import { useActiveBranchStore } from '../../../stores/useActiveBranchStore';

vi.mock('../api/dashboardApi', () => ({
  getStoreOwnerDashboard: vi.fn(),
}));

vi.mock('../../../hooks/useBranchScope', () => ({
  useBranchScope: vi.fn(),
}));

vi.mock('../../../stores/useAuthStore', () => ({
  useAuthStore: vi.fn((selector) =>
    selector({
      user: {
        id: 'user-1',
        fullName: 'Chủ cửa hàng Test',
        role: 'STORE_OWNER',
        tenantName: 'Cửa hàng Test',
      },
    }),
  ),
}));

const branch1Payload: StoreOwnerDashboardData = {
  scope: {
    fromUtc: '2026-12-06T00:00:00Z',
    toUtc: '2026-12-06T12:00:00Z',
    asOfUtc: '2026-12-06T12:00:00Z',
    branchId: 'branch-1',
    branchName: 'Chi nhánh 1',
  },
  sales: {
    netRevenue: 950_000,
    revenueGrowthPercent: 10,
    totalOrders: 15,
    averageOrderValue: 63_333,
    trend: [{ date: '2026-12-06T08:00:00Z', revenue: 950_000 }],
    topProducts: [{ productId: 'p1', productName: 'Gạo ST25', quantitySold: 10, revenue: 300_000 }],
  },
  finance: {
    grossSales: 1_000_000,
    discountAmount: 30_000,
    returnAmount: 20_000,
    revenueDeductions: 50_000,
    netRevenue: 950_000,
    cogs: 550_000,
    grossProfit: 400_000,
    operatingExpenses: 120_000,
    expenseBreakdown: [{ label: 'Chi phí điện', amount: 120_000 }],
    otherIncome: 30_000,
    netProfit: 310_000,
    cashBalance: 9_000_000,
    tillBalance: 3_000_000,
    safeBalance: 6_000_000,
    bankBalance: 5_000_000,
    sharedBankBalance: 21_000_000,
    totalFundBalance: 14_000_000,
    cogsSource: 'ACTUAL',
    cogsWarningNotice: null,
  },
  inventory: {
    lowStockCount: 2,
    outOfStockCount: 1,
    expiryWarningCount: 0,
  },
};

const allChainPayload: StoreOwnerDashboardData = {
  ...branch1Payload,
  scope: {
    ...branch1Payload.scope,
    branchId: null,
    branchName: 'Toàn bộ chi nhánh',
  },
  finance: {
    ...branch1Payload.finance,
    bankBalance: 26_000_000,
    sharedBankBalance: 21_000_000,
    totalFundBalance: 35_000_000,
  },
};

describe('Wave0DashboardAuditProbe (Red tests for Dashboard 3A + 3B)', () => {
  beforeEach(() => {
    useActiveBranchStore.setState({
      branches: [
        { id: 'branch-1', code: 'CN1', name: 'Chi nhánh 1', isHeadquarter: true },
        { id: 'branch-2', code: 'CN2', name: 'Chi nhánh 2', isHeadquarter: false },
      ],
      activeBranch: { id: 'branch-1', code: 'CN1', name: 'Chi nhánh 1', isHeadquarter: true },
      isLoading: false,
      isReady: true,
    });

    vi.mocked(useBranchScope).mockReturnValue({
      isStoreOwner: true,
      isEmployee: false,
      isBranchLocked: false,
      isBranchReady: true,
      lockedBranchId: '',
      topbarBranch: { id: 'branch-1', code: 'CN1', name: 'Chi nhánh 1' },
      scopedBranchId: 'branch-1',
      scopedBranchIdOrAll: 'branch-1',
    });

    vi.mocked(getStoreOwnerDashboard).mockImplementation(async (_period, branchId) => {
      return branchId ? branch1Payload : allChainPayload;
    });
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    useActiveBranchStore.getState().reset();
  });

  it('renders local scope toggle [Chi nhánh này | Toàn chuỗi] without redundant scope badge and switches API branchId without mutating useActiveBranchStore', async () => {
    render(
      <MemoryRouter>
        <StoreOwnerDashboardPage />
      </MemoryRouter>,
    );

    await screen.findByText('Tồn quỹ hiện tại');

    // Local scope toggle buttons
    const branchToggleBtn = screen.getByRole('button', { name: /Chi nhánh này/i });
    const allChainToggleBtn = screen.getByRole('button', { name: /^Toàn chuỗi$/i });
    expect(branchToggleBtn).toBeInTheDocument();
    expect(allChainToggleBtn).toBeInTheDocument();

    // Redundant "Đang xem:" badge removed per UI simplification
    expect(screen.queryByText(/Đang xem:/i)).toBeNull();

    expect(getStoreOwnerDashboard).toHaveBeenCalledWith('today', 'branch-1', expect.any(AbortSignal));

    // Switch locally to Toàn chuỗi
    await act(async () => {
      fireEvent.click(allChainToggleBtn);
    });

    await waitFor(() => {
      const calls = vi.mocked(getStoreOwnerDashboard).mock.calls;
      const lastBranchArg = calls[calls.length - 1]?.[1];
      expect(lastBranchArg == null).toBe(true);
    });

    expect(allChainToggleBtn).toHaveAttribute('aria-pressed', 'true');

    // Global Topbar store MUST NOT be mutated
    expect(useActiveBranchStore.getState().activeBranch?.id).toBe('branch-1');
  });

  it('DashboardSummaryRow shows primary Bank balance, only shows shared bank line when > 0, and keeps 1-click "Xem toàn chuỗi" button', async () => {
    render(
      <MemoryRouter>
        <DashboardSummaryRow
          finance={branch1Payload.finance}
          inventory={branch1Payload.inventory}
          branchName="Chi nhánh 1"
          isBranchScoped={true}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText(/5\.000\.000/)).toBeInTheDocument();
    expect(screen.getByText(/Dùng chung chuỗi/i)).toBeInTheDocument();
    expect(screen.getByText(/21\.000\.000/)).toBeInTheDocument();

    // When sharedBankBalance is 0, hide the shared-bank subline completely
    cleanup();
    render(
      <MemoryRouter>
        <DashboardSummaryRow
          finance={{ ...branch1Payload.finance, sharedBankBalance: 0 }}
          inventory={branch1Payload.inventory}
          branchName="Chi nhánh 1"
          isBranchScoped={true}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText(/5\.000\.000/)).toBeInTheDocument();
    expect(screen.queryByText(/Dùng chung chuỗi/i)).toBeNull();
    expect(screen.queryByText(/Riêng CN/i)).toBeNull();

    // Also verify 1-click "Xem toàn chuỗi" works inside StoreOwnerDashboardPage
    cleanup();
    render(
      <MemoryRouter>
        <StoreOwnerDashboardPage />
      </MemoryRouter>,
    );

    const viewAllChainBtn = await screen.findByRole('button', { name: /Xem toàn chuỗi/i });
    expect(viewAllChainBtn).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(viewAllChainBtn);
    });

    await waitFor(() => {
      const calls = vi.mocked(getStoreOwnerDashboard).mock.calls;
      const lastBranchArg = calls[calls.length - 1]?.[1];
      expect(lastBranchArg == null).toBe(true);
    });

    expect(useActiveBranchStore.getState().activeBranch?.id).toBe('branch-1');
  });
});
