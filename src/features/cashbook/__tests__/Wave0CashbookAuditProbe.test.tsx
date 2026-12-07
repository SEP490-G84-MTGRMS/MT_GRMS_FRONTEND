import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { mapProblemDetailsToVietnamese } from '../../../api/problemDetailsMapper';
import { DEFAULT_RECEIPT_KINDS } from '../components/voucherKinds';
import { CashbookPage } from '../pages/CashbookPage';
import { cashbookService } from '../services/cashbookService';
import { useAuthStore } from '../../../stores/useAuthStore';
import { useActiveBranchStore } from '../../../stores/useActiveBranchStore';

const branch1 = { id: 'branch-1', code: 'CN1', name: 'Chi nhánh 1', isHeadquarter: true };
const branch2 = { id: 'branch-2', code: 'CN2', name: 'Chi nhánh 2', isHeadquarter: false };

describe('Wave0CashbookAuditProbe (Red tests for ProblemDetails, VoucherKinds & CashbookPage Sync)', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    useAuthStore.setState({
      user: {
        id: 'owner-1',
        email: 'owner@test.local',
        fullName: 'Chủ cửa hàng',
        role: 'STORE_OWNER',
        tenantId: 'tenant-1',
      } as never,
      isAuthenticated: true,
    });
    useActiveBranchStore.setState({
      branches: [branch1, branch2],
      activeBranch: branch1,
      isLoading: false,
      isReady: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    useActiveBranchStore.getState().reset();
  });

  it('problemDetailsMapper preserves responseData.message and responseData.detail for Bank INSUFFICIENT_FUNDS instead of overwriting with "két tiền mặt"', () => {
    const bankMessageError = {
      response: {
        status: 400,
        data: {
          errorCode: 'INSUFFICIENT_FUNDS',
          message: 'Số dư tài khoản Ngân hàng Vietcombank không đủ để chi 5.000.000 đ.',
        },
      },
    };

    const mappedMessage = mapProblemDetailsToVietnamese(bankMessageError);
    expect(mappedMessage).toBe('Số dư tài khoản Ngân hàng Vietcombank không đủ để chi 5.000.000 đ.');
    expect(mappedMessage).not.toContain('két tiền mặt');

    const bankDetailError = {
      response: {
        status: 400,
        data: {
          errorCode: 'INSUFFICIENT_FUNDS',
          detail: 'Tài khoản Vietcombank chỉ còn 100.000 đ.',
        },
      },
    };

    const mappedDetail = mapProblemDetailsToVietnamese(bankDetailError);
    expect(mappedDetail).toBe('Tài khoản Vietcombank chỉ còn 100.000 đ.');
    expect(mappedDetail).not.toContain('két tiền mặt');
  });

  it('OTHER_INCOME has defaultTaxIncluded === false in voucherKinds.ts (Q4)', () => {
    const otherIncome = DEFAULT_RECEIPT_KINDS.find((k) => k.code === 'OTHER_INCOME');
    expect(otherIncome).toBeDefined();
    expect(otherIncome?.defaultTaxIncluded).toBe(false);
  });

  it('CashbookPage responds to Topbar activeBranchId change even when URL starts with ?branchId= and closes open modals on branch change', async () => {
    const accountsSpy = vi.spyOn(cashbookService, 'getCashAccounts').mockResolvedValue([
      {
        id: 'safe-1',
        branchId: 'branch-1',
        branchName: 'Chi nhánh 1',
        accountName: 'Két sắt CN1',
        accountType: 'CASH',
        isSafeDeposit: true,
        currentBalance: 10_000_000,
        isActive: true,
      },
    ]);
    const txSpy = vi.spyOn(cashbookService, 'getTransactions').mockResolvedValue({
      items: [],
      totalItems: 0,
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/store-owner/cashbook?branchId=branch-1']}>
          <CashbookPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(accountsSpy).toHaveBeenCalledWith('branch-1');
      expect(txSpy).toHaveBeenCalledWith(
        expect.objectContaining({ branchId: 'branch-1' }),
        1,
        10,
      );
    });

    // Open a modal before switching branch
    fireEvent.click(screen.getByRole('button', { name: /Lập phiếu chi/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    // Switch branch via Topbar Zustand store
    act(() => {
      useActiveBranchStore.getState().selectBranch(branch2);
    });

    // Must switch to branch-2 despite initial ?branchId=branch-1 AND close open modal
    await waitFor(() => {
      expect(accountsSpy).toHaveBeenCalledWith('branch-2');
      expect(txSpy).toHaveBeenCalledWith(
        expect.objectContaining({ branchId: 'branch-2' }),
        1,
        10,
      );
    });

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('CashbookPage invalidates ["tax"] query cache after creating a voucher', async () => {
    vi.spyOn(cashbookService, 'getCashAccounts').mockResolvedValue([
      {
        id: 'safe-1',
        branchId: 'branch-1',
        branchName: 'Chi nhánh 1',
        accountName: 'Két sắt CN1',
        accountType: 'CASH',
        isSafeDeposit: true,
        currentBalance: 10_000_000,
        isActive: true,
      },
    ]);
    vi.spyOn(cashbookService, 'getTransactions').mockResolvedValue({
      items: [],
      totalItems: 0,
    });
    vi.spyOn(cashbookService, 'createReceipt').mockResolvedValue({
      id: 'tx-new-1',
      transactionCode: 'PT-2026-99',
      accountId: 'safe-1',
      accountName: 'Két sắt CN1',
      branchId: 'branch-1',
      transactionType: 'RECEIPT',
      category: 'Thu bán hàng ngoài POS',
      amount: 500_000,
      balanceAfter: 10_500_000,
      counterpartyType: 'CUSTOMER',
      counterpartyName: 'Khách lẻ',
      description: 'Thu ngoài POS',
      sourceType: 'MANUAL',
      isTaxApplicable: true,
      createdBy: 'Chủ cửa hàng',
      createdAt: new Date().toISOString(),
    });

    const invalidateSpy = vi.spyOn(QueryClient.prototype, 'invalidateQueries');
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter>
          <CashbookPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: /Lập phiếu thu/i })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /Lập phiếu thu/i }));

    const amountInput = screen.getByLabelText(/Giá trị/i);
    fireEvent.change(amountInput, { target: { value: '500000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    await waitFor(() => {
      expect(cashbookService.createReceipt).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          queryKey: expect.arrayContaining(['tax']),
        }),
      );
    });
  });
});
