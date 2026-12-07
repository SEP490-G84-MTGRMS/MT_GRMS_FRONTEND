import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { FinanceAccountsSettingsPage } from '../pages/FinanceAccountsSettingsPage';
import {
  financeAccountsApi,
  type FinanceAccountItem,
} from '../api/financeAccountsApi';
import { branchManagementApi } from '../../../pages/store/api/branchManagementApi';

vi.mock('../api/financeAccountsApi', () => ({
  financeAccountsApi: {
    list: vi.fn(),
    getSepayTransactions: vi.fn(),
    create: vi.fn(),
    ensureBranchFunds: vi.fn(),
    update: vi.fn(),
    rename: vi.fn(),
    remove: vi.fn(),
    setStatus: vi.fn(),
    connectSepay: vi.fn(),
    disconnectSepay: vi.fn(),
    resumeSepay: vi.fn(),
    verifySepay: vi.fn(),
  },
}));

vi.mock('../../../pages/store/api/branchManagementApi', () => ({
  branchManagementApi: {
    getBranches: vi.fn(),
  },
}));

const mockBranches = [
  {
    id: 'branch-1',
    code: 'CN1',
    name: 'Chi nhánh Trung Tâm',
    isActive: true,
    isHeadquarter: true,
  },
  {
    id: 'branch-2',
    code: 'CN2',
    name: 'Chi nhánh Cầu Giấy',
    isActive: true,
    isHeadquarter: false,
  },
];

const mockAccounts: FinanceAccountItem[] = [
  {
    id: 'bank-1',
    branchId: 'branch-1',
    branchName: 'Chi nhánh Trung Tâm',
    accountName: 'VCB Quầy 1',
    accountType: 'Bank',
    bankCode: 'VCB',
    bankName: 'Vietcombank',
    maskedAccountNumber: '**** 6789',
    accountNumber: '0123456789',
    accountHolderName: 'NGUYEN VAN A',
    currentBalance: 12_000_000,
    isActive: true,
    isDefaultForVietQr: true,
    sepayConnectionStatus: 'NotConfigured',
    hasTransactions: true,
    canEditIdentity: false,
    canDelete: false,
    scope: 'Branch',
    canRename: true,
    canToggleStatus: false,
    toggleStatusBlockedReason:
      'Cần chuyển hết số dư của tài khoản này trên Sổ quỹ về 0 đ trước khi tạm ngưng.',
  },
  {
    id: 'bank-shared',
    branchId: null,
    branchName: 'Toàn cửa hàng',
    accountName: 'TCB Tổng Cửa Hàng',
    accountType: 'Bank',
    bankCode: 'TCB',
    bankName: 'Techcombank',
    maskedAccountNumber: '**** 9999',
    accountNumber: '19038889999',
    accountHolderName: 'NGUYEN VAN A',
    currentBalance: 0,
    isActive: true,
    isDefaultForVietQr: false,
    sepayConnectionStatus: 'NotConfigured',
    hasTransactions: false,
    canEditIdentity: true,
    canDelete: true,
    scope: 'Shared',
    canRename: true,
    canToggleStatus: true,
    toggleStatusBlockedReason: null,
  },
  {
    id: 'safe-1',
    branchId: 'branch-1',
    branchName: 'Chi nhánh Trung Tâm',
    accountName: 'Két sắt - Chi nhánh Trung Tâm',
    accountType: 'Safe',
    currentBalance: 5_000_000,
    isActive: true,
    isDefaultForVietQr: false,
    sepayConnectionStatus: 'NotConfigured',
    hasTransactions: true,
    canEditIdentity: false,
    canDelete: false,
    scope: 'Branch',
    canRename: true,
    canToggleStatus: false,
    toggleStatusBlockedReason:
      'Két chính của chi nhánh luôn duy trì hoạt động để phục vụ bán hàng và sổ quỹ.',
  },
  {
    id: 'till-1',
    branchId: 'branch-1',
    branchName: 'Chi nhánh Trung Tâm',
    accountName: 'Két quầy - Chi nhánh Trung Tâm',
    accountType: 'Till',
    currentBalance: 1_500_000,
    isActive: true,
    isDefaultForVietQr: false,
    sepayConnectionStatus: 'NotConfigured',
    hasTransactions: true,
    canEditIdentity: false,
    canDelete: false,
    scope: 'Branch',
    canRename: true,
    canToggleStatus: false,
    toggleStatusBlockedReason:
      'Két chính của chi nhánh luôn duy trì hoạt động để phục vụ bán hàng và sổ quỹ.',
  },
];

function renderPage(initialEntry = '/store-owner/subscriptions?tab=finance-accounts') {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <FinanceAccountsSettingsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe('FinanceAccountsSettingsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(financeAccountsApi.list).mockResolvedValue(mockAccounts);
    vi.mocked(branchManagementApi.getBranches).mockResolvedValue({
      data: { items: mockBranches },
    } as never);
  });

  it('hiển thị tài khoản ngân hàng (chi nhánh + dùng chung) và khóa nút Tạm ngưng khi còn số dư', async () => {
    renderPage();

    expect(await screen.findByText('VCB Quầy 1')).toBeTruthy();
    expect(screen.getByText('TCB Tổng Cửa Hàng')).toBeTruthy();
    expect(screen.getByText('Quỹ dùng chung')).toBeTruthy();

    const toggleButtons = screen.getAllByRole('button', { name: 'Tạm ngưng' }) as HTMLButtonElement[];
    // VCB Quầy 1 có số dư 12tr -> disabled kèm lý do; TCB số dư 0 -> bật
    expect(toggleButtons[0].disabled).toBe(true);
    expect(toggleButtons[0].getAttribute('title')).toContain('chuyển hết số dư');
    expect(toggleButtons[1].disabled).toBe(false);
  });

  it('tab Két theo chi nhánh không cho thêm két thừa, cho đổi tên két và có nút Khởi tạo két mặc định cho chi nhánh thiếu két', async () => {
    vi.mocked(financeAccountsApi.rename).mockResolvedValue({
      ...mockAccounts[2],
      accountName: 'Két sắt Tầng 1',
    });
    vi.mocked(financeAccountsApi.ensureBranchFunds).mockResolvedValue({
      branchId: 'branch-2',
      createdCount: 2,
      funds: [],
    });

    renderPage();
    await screen.findByText('VCB Quầy 1');

    fireEvent.click(screen.getByRole('button', { name: 'Két theo chi nhánh' }));

    expect(await screen.findByText('Két sắt - Chi nhánh Trung Tâm')).toBeTruthy();
    expect(screen.getByText('Két quầy - Chi nhánh Trung Tâm')).toBeTruthy();
    // Không còn nút thêm két tự do trên header
    expect(screen.queryByRole('button', { name: /Thêm tài khoản \/ két/i })).toBeNull();

    // Chi nhánh 2 bị thiếu két -> có nút Khởi tạo két mặc định
    const ensureBtn = screen.getByRole('button', { name: /Khởi tạo két mặc định/i });
    fireEvent.click(ensureBtn);
    await waitFor(() => {
      expect(financeAccountsApi.ensureBranchFunds).toHaveBeenCalledWith('branch-2');
    });

    // Đổi tên két ngay cả khi đã có giao dịch
    const renameButtons = screen.getAllByRole('button', { name: /Đổi tên/i });
    fireEvent.click(renameButtons[0]);

    const input = await screen.findByPlaceholderText(/Nhập tên dễ nhận biết/i);
    fireEvent.change(input, { target: { value: 'Két sắt Tầng 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu tên mới' }));

    await waitFor(() => {
      expect(financeAccountsApi.rename).toHaveBeenCalledWith('safe-1', 'Két sắt Tầng 1');
    });
  });

  it('hiển thị lỗi thật từ Backend kèm nút Thử lại khi truy vấn danh sách thất bại', async () => {
    vi.mocked(financeAccountsApi.list).mockRejectedValue({
      vietnameseMessage: 'Không thể kết nối cơ sở dữ liệu lúc này.',
    });

    renderPage();

    expect(
      await screen.findByText('Không thể kết nối cơ sở dữ liệu lúc này.')
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeTruthy();
  });
});
