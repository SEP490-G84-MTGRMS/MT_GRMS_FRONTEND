import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi, afterEach, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { StoreOwnerDashboardPage } from '../pages/StoreOwnerDashboardPage';
import { getStoreOwnerDashboard } from '../api/dashboardApi';
import { useBranchScope } from '../../../hooks/useBranchScope';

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

const mockDashboardPayload = {
  scope: {
    fromUtc: '2026-12-06T00:00:00Z',
    toUtc: '2026-12-06T12:00:00Z',
    asOfUtc: '2026-12-06T12:00:00Z',
    branchId: null,
    branchName: 'Toàn bộ chi nhánh',
  },
  sales: {
    netRevenue: 950000,
    revenueGrowthPercent: 10,
    totalOrders: 50,
    averageOrderValue: 19000,
    trend: [
      { date: '2026-11-22T01:00:00Z', revenue: 100000 },
      { date: '2026-11-22T02:00:00Z', revenue: -50000 },
    ],
    topProducts: [
      { productId: 'p1', productName: 'Gạo ST25', quantitySold: 12, revenue: 300000 },
    ],
  },
  finance: {
    grossSales: 1000000,
    discountAmount: 30000,
    returnAmount: 20000,
    revenueDeductions: 50000,
    netRevenue: 950000,
    cogs: 550000,
    grossProfit: 400000,
    operatingExpenses: 120000,
    expenseBreakdown: [
      { label: 'Chi phí điện', amount: 100000 },
      { label: 'Hao hụt kiểm kho & điều chuyển', amount: 20000 },
    ],
    otherIncome: 30000,
    netProfit: 310000,
    cashBalance: 9000000,
    tillBalance: 3000000,
    safeBalance: 6000000,
    bankBalance: 21000000,
    sharedBankBalance: 21000000,
    totalFundBalance: 30000000,
    cogsSource: 'ACTUAL',
    cogsWarningNotice: null,
  },
  inventory: {
    lowStockCount: 3,
    outOfStockCount: 1,
    expiryWarningCount: 2,
  },
};

describe('StoreOwnerDashboardPage', () => {
  beforeEach(() => {
    vi.mocked(useBranchScope).mockReturnValue({
      isStoreOwner: true,
      isEmployee: false,
      isBranchLocked: false,
      isBranchReady: true,
      lockedBranchId: '',
      topbarBranch: { id: 'ALL', code: 'ALL', name: 'Toàn hệ thống' },
      scopedBranchId: '',
      scopedBranchIdOrAll: 'ALL',
    });
    vi.mocked(getStoreOwnerDashboard).mockResolvedValue(mockDashboardPayload);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('renders "Vào màn bán hàng" button navigating to /pos', async () => {
    await act(async () => {
      render(
        <MemoryRouter>
          <StoreOwnerDashboardPage />
        </MemoryRouter>,
      );
    });

    const posBtn = screen.getByRole('link', { name: /Vào màn bán hàng/i });
    expect(posBtn).toBeTruthy();
    expect(posBtn.getAttribute('href')).toBe('/pos');
    expect(posBtn.getAttribute('title')).toBe('Vào màn hình bán hàng POS');
  });

  it('renders negative net revenue below the zero line at the same scale as positive revenue', async () => {
    render(
      <MemoryRouter>
        <StoreOwnerDashboardPage />
      </MemoryRouter>,
    );

    const chart = await screen.findByLabelText('Biểu đồ doanh thu theo giờ');
    const negativeBar = chart.querySelector<HTMLElement>('.owner-dash-bar--negative');
    expect(negativeBar?.style.height).toBe('100%');
    expect(negativeBar?.parentElement?.style.gridTemplateRows).toContain('minmax(0, 100000fr) minmax(0, 50000fr)');
  });

  it('renders live fund balances, 8-line KQKD, and expandable deduction & expense rows', async () => {
    render(
      <MemoryRouter>
        <StoreOwnerDashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Tồn quỹ hiện tại')).toBeTruthy();
    expect(screen.getByText('(8) Lợi nhuận thuần (trước thuế HKD)')).toBeTruthy();
    expect(screen.getByText('Gạo ST25')).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /\(2\) Giảm trừ doanh thu/i }));
    expect(screen.getByText('2.1 Chiết khấu hóa đơn')).toBeTruthy();
    expect(screen.getByText('2.2 Hàng bán bị trả lại')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /\(6\) Chi phí vận hành/i }));
    expect(screen.getByText('Hao hụt kiểm kho & điều chuyển')).toBeTruthy();
  });

  it('shows PA-2A shared bank note when filtered to a single branch with shared bank funds', async () => {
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
    vi.mocked(getStoreOwnerDashboard).mockResolvedValue({
      ...mockDashboardPayload,
      scope: {
        ...mockDashboardPayload.scope,
        branchId: 'branch-1',
        branchName: 'Chi nhánh 1',
      },
      finance: {
        ...mockDashboardPayload.finance,
        bankBalance: 0,
        sharedBankBalance: 21000000,
        totalFundBalance: 9000000,
      },
    });

    render(
      <MemoryRouter>
        <StoreOwnerDashboardPage />
      </MemoryRouter>,
    );

    const note = await screen.findByRole('note');
    expect(note.textContent).toContain('Tài khoản ngân hàng dùng chung toàn chuỗi');
    expect(getStoreOwnerDashboard).toHaveBeenCalledWith('today', 'branch-1', expect.any(AbortSignal));
  });

  it('displays negative COGS reversal with a plus sign on pure-return days', async () => {
    vi.mocked(getStoreOwnerDashboard).mockResolvedValue({
      ...mockDashboardPayload,
      finance: {
        ...mockDashboardPayload.finance,
        grossSales: 0,
        discountAmount: 0,
        returnAmount: 100000,
        revenueDeductions: 100000,
        netRevenue: -100000,
        cogs: -70000,
        grossProfit: -30000,
        operatingExpenses: 0,
        expenseBreakdown: [],
        otherIncome: 0,
        netProfit: -30000,
      },
    });

    render(
      <MemoryRouter>
        <StoreOwnerDashboardPage />
      </MemoryRouter>,
    );

    expect(await screen.findByText('(4) Giá vốn hàng bán')).toBeTruthy();
    expect(screen.getByText(/\+70\.000\s*₫/)).toBeTruthy();
    expect(screen.getByText('(8) Lợi nhuận thuần (trước thuế HKD)')).toBeTruthy();
  });

  it('shows amber warning notice with exclamation icon when off-POS sales notice is present', async () => {
    const noticeText =
      'Không gồm 50.000.000 ₫ thu bán hàng ngoài POS (theo dõi riêng tại Sổ quỹ & Thuế HKD).';
    vi.mocked(getStoreOwnerDashboard).mockResolvedValue({
      ...mockDashboardPayload,
      finance: {
        ...mockDashboardPayload.finance,
        cogsWarningNotice: noticeText,
      },
    });

    render(
      <MemoryRouter>
        <StoreOwnerDashboardPage />
      </MemoryRouter>,
    );

    const noticeSpan = await screen.findByText(noticeText);
    const statusBanner = noticeSpan.closest('.owner-dash-note');
    expect(statusBanner).toBeTruthy();
    expect(statusBanner?.querySelector('svg')).toBeTruthy();
  });
});
