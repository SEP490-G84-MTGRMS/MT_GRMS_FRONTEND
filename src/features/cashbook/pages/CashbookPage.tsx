import { useState, useEffect, useCallback, useContext, useRef } from 'react';
import type { FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QueryClientContext } from '@tanstack/react-query';
import { Wallet, Loader2 } from 'lucide-react';
import { queryClient as sharedQueryClient } from '../../../api/queryClient';
import type {
  AccountingModeFilter,
  CashbookFundTab,
  CreatePaymentDTO,
  CreateReceiptDTO,
  FundTransferResult,
  LedgerTransaction,
} from '../types/cashbook.types';
import { cashbookService } from '../services/cashbookService';
import { useCashbookData, type CashbookAppliedFilter } from '../hooks/useCashbookData';
import { CashbookHeaderActions } from '../components/CashbookHeaderActions';
import { CashbookFilterBar } from '../components/CashbookFilterBar';
import { CashbookLedgerTable } from '../components/CashbookLedgerTable';
import { CashVoucherDialog } from '../components/CashVoucherDialog';
import { InternalTransferModal } from '../components/InternalTransferModal';
import { CashbookDetailModal } from '../components/CashbookDetailModal';
import { AppToast, type ToastState } from '../../../components/common';
import {
  formatVnd,
  getThisMonthRange,
  type CashbookDraftFilter,
} from '../utils/cashbookFormatters';
import {
  readSessionActiveBranch,
  useActiveBranchStore,
} from '../../../stores/useActiveBranchStore';
import './cashbook-funds.css';

interface VoucherDialogState {
  mode: 'RECEIPT' | 'PAYMENT';
  fundFilter?: 'CASH' | 'BANK';
  defaultAccountId?: string;
  initialCategoryCode?: string;
}

/**
 * Trang Sổ quỹ thu chi (CashbookPage) — đóng vai trò Container điều phối:
 * - Giữ state bộ lọc (draftFilter / appliedFilter), phân trang và trạng thái đóng/mở modal.
 * - Ủy quyền toàn bộ việc tải 2 luồng API độc lập (Accounts / Ledger Table) cho `useCashbookData`.
 * - Giao diện chia 3 tầng gọn gàng (số dư các quỹ xem tập trung tại trang Tổng quan Tài chính):
 *   1. Tiêu đề + cụm nút thao tác nghiệp vụ (CashbookHeaderActions)
 *   2. Thanh lọc 1 dòng (CashbookFilterBar)
 *   3. Bảng sổ cái 6 cột + phân trang (CashbookLedgerTable)
 */
export const CashbookPage: FC = () => {
  const queryClient = useContext(QueryClientContext) ?? sharedQueryClient;
  const storeActiveBranch = useActiveBranchStore((s) => s.activeBranch);
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || searchParams.get('keyword') || '';
  const urlBranchId = searchParams.get('branchId') || undefined;
  const prevStoreBranchIdRef = useRef<string | undefined>(storeActiveBranch?.id);

  // --- State bộ lọc và phân trang ---
  const [activeFund, setActiveFund] = useState<CashbookFundTab>('ALL');
  const [pageIndex, setPageIndex] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Tách draftFilter (đang nhập) và appliedFilter (đã áp dụng) để tránh gõ từng chữ đã bắn API
  const [draftFilter, setDraftFilter] = useState<CashbookDraftFilter>(() => {
    const monthRange = getThisMonthRange();
    return {
      searchQuery: urlSearch,
      transactionType: 'ALL',
      accountingMode: 'ALL',
      startDate: urlSearch ? '' : monthRange.startDate,
      endDate: urlSearch ? '' : monthRange.endDate,
    };
  });
  const [appliedFilter, setAppliedFilter] = useState<CashbookAppliedFilter>(() => {
    const sessionBranch = useActiveBranchStore.getState().activeBranch ?? readSessionActiveBranch();
    return {
      branchId: urlBranchId || sessionBranch?.id || 'ALL',
      ...draftFilter,
    };
  });

  // --- State đóng/mở các hộp thoại nghiệp vụ & thông báo Toast ---
  const [voucherDialog, setVoucherDialog] = useState<VoucherDialogState | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [detailTx, setDetailTx] = useState<LedgerTransaction | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Tách 2 luồng tải dữ liệu độc lập: đổi trang chỉ gọi /entries, không gọi lại /accounts
  const {
    accounts,
    transactions,
    totalItems,
    isTableLoading,
    isLoading,
    loadError,
    refreshAll,
  } = useCashbookData({ appliedFilter, activeFund, pageIndex, pageSize });

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'warning' = 'success') => {
      setToast({ id: `${Date.now()}-${Math.random()}`, message, type });
    },
    []
  );

  // Đồng bộ chi nhánh đang xem từ Topbar Zustand store (không khóa cứng bởi ?branchId= trên URL)
  useEffect(() => {
    const nextBranchId = storeActiveBranch?.id;
    if (!nextBranchId) {
      prevStoreBranchIdRef.current = undefined;
      return;
    }

    const storeBranchChanged = prevStoreBranchIdRef.current !== nextBranchId;
    prevStoreBranchIdRef.current = nextBranchId;

    // Trên lần mount đầu nếu URL có ?branchId= khác với store, chỉ cập nhật khi Topbar thay đổi
    if (!storeBranchChanged && urlBranchId) return;

    setAppliedFilter((prev) =>
      prev.branchId === nextBranchId ? prev : { ...prev, branchId: nextBranchId }
    );

    if (storeBranchChanged) {
      setPageIndex(1);
      setVoucherDialog(null);
      setTransferOpen(false);
      setDetailTx(null);
      if (urlBranchId) {
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('branchId');
            return next;
          },
          { replace: true }
        );
      }
    }
  }, [storeActiveBranch?.id, urlBranchId, setSearchParams]);

  /** Áp dụng từ khóa tìm kiếm & khoảng ngày, đồng bộ query `?search=` lên URL. */
  const handleApplySearch = () => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (draftFilter.searchQuery.trim()) next.set('search', draftFilter.searchQuery.trim());
        else {
          next.delete('search');
          next.delete('keyword');
        }
        return next;
      },
      { replace: true }
    );
    setAppliedFilter((prev) => ({ ...prev, ...draftFilter }));
    setPageIndex(1);
  };

  /** Đặt lại toàn bộ bộ lọc về tháng hiện tại và tab Tất cả. */
  const handleReset = () => {
    const defaults = getThisMonthRange();
    const resetDraft: CashbookDraftFilter = {
      searchQuery: '',
      transactionType: 'ALL',
      accountingMode: 'ALL',
      startDate: defaults.startDate,
      endDate: defaults.endDate,
    };
    setSearchParams({}, { replace: true });
    setActiveFund('ALL');
    setDraftFilter(resetDraft);
    const activeBranchId =
      storeActiveBranch?.id || readSessionActiveBranch()?.id || 'ALL';
    setAppliedFilter({ branchId: activeBranchId, ...resetDraft });
    setPageIndex(1);
  };

  const handleCreateReceipt = async (dto: CreateReceiptDTO, key: string) => {
    const tx = await cashbookService.createReceipt(dto, key);
    showToast(`Đã lưu Phiếu thu ${tx.transactionCode}`, 'success');
    refreshAll();
    void queryClient.invalidateQueries({ queryKey: ['tax'] });
    return tx;
  };

  const handleCreatePayment = async (dto: CreatePaymentDTO, key: string) => {
    const tx = await cashbookService.createPayment(dto, key);
    showToast(`Đã lưu Phiếu chi ${tx.transactionCode}`, 'success');
    refreshAll();
    void queryClient.invalidateQueries({ queryKey: ['tax'] });
    return tx;
  };

  const handleTransferSuccess = (result: FundTransferResult) => {
    showToast(
      `Đã chuyển quỹ nội bộ ${formatVnd(result.payment.amount)} (${result.payment.transactionCode})`
    );
    refreshAll();
    void queryClient.invalidateQueries({ queryKey: ['tax'] });
  };

  const handleVoidTransaction = async (
    tx: LedgerTransaction,
    reason: string,
    idempotencyKey?: string
  ) => {
    const comp = await cashbookService.voidTransaction(tx.id, reason, idempotencyKey);
    showToast(`Đã hủy phiếu ${tx.transactionCode} qua bút toán ${comp.transactionCode}`);
    refreshAll();
    void queryClient.invalidateQueries({ queryKey: ['tax'] });
  };
  return (
    <div className="cb-page">
      <AppToast toast={toast} durationMs={3500} onClose={() => setToast(null)} />

      {/* 1. Tiêu đề & cụm nút thao tác nghiệp vụ */}
      <div className="cb-header-row">
        <div className="cb-header-title-wrap">
          <Wallet size={21} color="#0f766e" />
          <h1 className="cb-page-title">Sổ quỹ thu chi</h1>
          <span className="cb-count-badge">{totalItems} phiếu</span>
          {isLoading && <Loader2 size={15} className="animate-spin" color="#0f766e" />}
        </div>

        <CashbookHeaderActions
          activeFund={activeFund}
          disableTransfer={isLoading || Boolean(loadError)}
          onOpenTransfer={() => setTransferOpen(true)}
          onOpenVoucherDialog={(mode, fundFilter) => setVoucherDialog({ mode, fundFilter })}
        />
      </div>

      {/* 2. Thanh lọc gọn 1 hàng */}
      <CashbookFilterBar
        activeFund={activeFund}
        draftFilter={draftFilter}
        onChangeSearch={(value) => setDraftFilter((p) => ({ ...p, searchQuery: value }))}
        onChangeFund={(fund) => {
          setActiveFund(fund);
          setPageIndex(1);
        }}
        onChangeType={(type) => {
          setDraftFilter((p) => ({ ...p, transactionType: type }));
          setAppliedFilter((p) => ({ ...p, transactionType: type }));
          setPageIndex(1);
        }}
        onChangeAccountingMode={(mode: AccountingModeFilter) => {
          setDraftFilter((p) => ({ ...p, accountingMode: mode }));
          setAppliedFilter((p) => ({ ...p, accountingMode: mode }));
          setPageIndex(1);
        }}
        onChangeStartDate={(startDate) => setDraftFilter((p) => ({ ...p, startDate }))}
        onChangeEndDate={(endDate) => setDraftFilter((p) => ({ ...p, endDate }))}
        onApply={handleApplySearch}
        onReset={handleReset}
      />

      {loadError && (
        <div className="cb-error-banner" role="alert">
          <span className="cb-error-banner-text">{loadError}</span>
          <button type="button" className="cb-btn cb-btn--secondary" onClick={refreshAll}>
            Thử lại
          </button>
        </div>
      )}

      {/* 3. Bảng chứng từ Sổ quỹ 6 cột + phân trang */}
      <CashbookLedgerTable
        transactions={transactions}
        totalItems={totalItems}
        pageIndex={pageIndex}
        pageSize={pageSize}
        isLoading={isTableLoading}
        onChangePageIndex={setPageIndex}
        onChangePageSize={(size) => {
          setPageSize(size);
          setPageIndex(1);
        }}
        onViewDetail={setDetailTx}
      />

      {/* 4. Các hộp thoại nghiệp vụ (chỉ mount nội dung khi mở) */}
      <CashVoucherDialog
        isOpen={Boolean(voucherDialog)}
        mode={voucherDialog?.mode ?? 'PAYMENT'}
        accounts={accounts}
        fundFilter={voucherDialog?.fundFilter}
        defaultAccountId={voucherDialog?.defaultAccountId}
        initialCategoryCode={voucherDialog?.initialCategoryCode}
        onClose={() => setVoucherDialog(null)}
        onCreateReceipt={handleCreateReceipt}
        onCreatePayment={handleCreatePayment}
      />

      <InternalTransferModal
        isOpen={transferOpen}
        onClose={() => setTransferOpen(false)}
        accounts={accounts}
        onSuccess={handleTransferSuccess}
        onQuickDepositSafe={(safeAccount) =>
          setVoucherDialog({
            mode: 'RECEIPT',
            fundFilter: 'CASH',
            defaultAccountId: safeAccount.id,
            initialCategoryCode: 'OWNER_DEPOSIT',
          })
        }
      />

      <CashbookDetailModal
        transaction={detailTx}
        onClose={() => setDetailTx(null)}
        onVoidTransaction={handleVoidTransaction}
      />
    </div>
  );
};
