import { useState, useEffect, useCallback } from 'react';
import type { FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Wallet, Loader2 } from 'lucide-react';
import type {
  AccountingModeFilter,
  CreatePaymentDTO,
  CreateReceiptDTO,
  DrawerTransferResult,
  LedgerTransaction,
} from '../types/cashbook.types';
import { cashbookService } from '../services/cashbookService';
import { useCashbookData, type CashbookAppliedFilter } from '../hooks/useCashbookData';
import { CashbookFundCards, type CashbookFundTab } from '../components/CashbookFundCards';
import { CashbookHeaderActions } from '../components/CashbookHeaderActions';
import { CashbookFilterBar } from '../components/CashbookFilterBar';
import { CashbookLedgerTable } from '../components/CashbookLedgerTable';
import { CashVoucherDialog } from '../components/CashVoucherDialog';
import { InternalTransferModal } from '../components/InternalTransferModal';
import { CashbookDetailModal } from '../components/CashbookDetailModal';
import { PrintReceiptModal } from '../components/PrintReceiptModal';
import { AdminToast, type ToastState } from '../../admin/components/common/AdminToast';
import {
  extractCashbookErrorMessage,
  formatVnd,
  getStoredBranch,
  getThisMonthRange,
  type CashbookDraftFilter,
} from '../utils/cashbookFormatters';
import { downloadCashbookCsv } from '../utils/cashbookCsv';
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
 * - Ủy quyền toàn bộ việc tải 3 luồng API độc lập (Accounts / KPI / Ledger Table) cho `useCashbookData`.
 * - Giao diện chia 4 tầng rõ ràng:
 *   1. Tiêu đề + cụm nút thao tác nghiệp vụ (CashbookHeaderActions)
 *   2. 4 thẻ KPI tổng hợp trong kỳ (CashbookFundCards)
 *   3. Thanh lọc 1 dòng (CashbookFilterBar)
 *   4. Bảng sổ cái 7 cột + phân trang (CashbookLedgerTable)
 */
export const CashbookPage: FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || searchParams.get('keyword') || '';
  const urlBranchId = searchParams.get('branchId') || undefined;

  // --- State chi nhánh, bộ lọc và phân trang ---
  const [operationBranch, setOperationBranch] = useState(getStoredBranch);
  const [activeFund, setActiveFund] = useState<CashbookFundTab>('ALL');
  const [pageIndex, setPageIndex] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isExporting, setIsExporting] = useState(false);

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
  const [appliedFilter, setAppliedFilter] = useState<CashbookAppliedFilter>(() => ({
    branchId: urlBranchId || getStoredBranch().id || 'ALL',
    ...draftFilter,
  }));

  // --- State đóng/mở các hộp thoại nghiệp vụ & thông báo Toast ---
  const [voucherDialog, setVoucherDialog] = useState<VoucherDialogState | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [detailTx, setDetailTx] = useState<LedgerTransaction | null>(null);
  const [printTx, setPrintTx] = useState<LedgerTransaction | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Tách 3 luồng tải dữ liệu độc lập: đổi trang không gọi lại /accounts hay /summary
  const {
    accounts,
    summary,
    transactions,
    totalItems,
    filterParams,
    isSummaryLoading,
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

  // Đồng bộ chi nhánh đang xem khi người dùng chuyển chi nhánh trên thanh topbar toàn cục
  useEffect(() => {
    const onBranchChanged = (event: Event) => {
      const branch = (event as CustomEvent<{ id?: string; name?: string }>).detail;
      if (!branch?.id) return;
      setOperationBranch({ id: branch.id, name: branch.name || branch.id });
      setAppliedFilter((prev) => ({ ...prev, branchId: branch.id! }));
      setPageIndex(1);
    };
    window.addEventListener('mtgrms:branch-changed', onBranchChanged);
    return () => window.removeEventListener('mtgrms:branch-changed', onBranchChanged);
  }, []);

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
    setAppliedFilter({ branchId: operationBranch.id || 'ALL', ...resetDraft });
    setPageIndex(1);
  };

  /**
   * Xuất toàn bộ phiếu khớp bộ lọc hiện tại ra file CSV (không bị cắt chỉ còn 10 dòng trang hiện tại).
   */
  const handleExportExcel = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const allFilteredItems = await cashbookService.getAllTransactionsForExport(filterParams);
      if (allFilteredItems.length === 0) {
        showToast('Không có phiếu thu chi nào trong kỳ lọc để xuất.', 'warning');
        return;
      }
      downloadCashbookCsv(allFilteredItems);
      showToast(`Đã xuất ${allFilteredItems.length} phiếu thu chi ra file CSV.`, 'success');
    } catch (err: unknown) {
      showToast(
        extractCashbookErrorMessage(err, 'Không thể xuất danh sách sổ quỹ. Vui lòng thử lại.'),
        'error'
      );
    } finally {
      setIsExporting(false);
    }
  };

  const handleCreateReceipt = async (dto: CreateReceiptDTO, key: string) => {
    const tx = await cashbookService.createReceipt(dto, key);
    showToast(`Đã lưu Phiếu thu ${tx.transactionCode}`, 'success');
    refreshAll();
    return tx;
  };

  const handleCreatePayment = async (dto: CreatePaymentDTO, key: string) => {
    const tx = await cashbookService.createPayment(dto, key);
    showToast(`Đã lưu Phiếu chi ${tx.transactionCode}`, 'success');
    refreshAll();
    return tx;
  };

  const handleDrawerTransferSuccess = (result: DrawerTransferResult) => {
    const label = result.purpose === 'TILL_TOP_UP' ? 'bù két giữa ca' : 'chuyển tiền thiết lập két';
    showToast(`Đã ${label} ${formatVnd(result.payment.amount)} (${result.payment.transactionCode})`);
    refreshAll();
  };

  const handleVoidTransaction = async (tx: LedgerTransaction, reason: string) => {
    const comp = await cashbookService.voidTransaction(tx.id, reason);
    showToast(`Đã hủy phiếu ${tx.transactionCode} qua bút toán ${comp.transactionCode}`);
    refreshAll();
  };

  const transferBranches = operationBranch.id !== 'ALL' ? [operationBranch] : [];

  return (
    <div className="cb-page">
      <AdminToast toast={toast} onClose={() => setToast(null)} />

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
          isExporting={isExporting}
          onExportExcel={() => void handleExportExcel()}
          onOpenTransfer={() => setTransferOpen(true)}
          onOpenVoucherDialog={(mode, fundFilter) => setVoucherDialog({ mode, fundFilter })}
        />
      </div>

      {/* 2. Khối 4 thẻ KPI tổng hợp trong kỳ (chỉ loading khi đổi chi nhánh/quỹ/ngày) */}
      <CashbookFundCards
        summary={summary}
        activeFund={activeFund}
        isLoading={isSummaryLoading}
        loadError={loadError}
      />

      {/* 3. Thanh lọc gọn 1 hàng */}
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

      {/* 4. Bảng chứng từ Sổ quỹ 7 cột + phân trang */}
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

      {/* 5. Các hộp thoại nghiệp vụ (chỉ mount nội dung khi mở) */}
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
        onSavedAndPrint={(tx) => setPrintTx(tx)}
      />

      <InternalTransferModal
        isOpen={transferOpen}
        onClose={() => setTransferOpen(false)}
        accounts={accounts}
        branches={transferBranches}
        defaultBranchId={appliedFilter.branchId}
        onSuccess={handleDrawerTransferSuccess}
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
        onPrint={(tx) => setPrintTx(tx)}
        onVoidTransaction={handleVoidTransaction}
      />

      <PrintReceiptModal
        isOpen={Boolean(printTx)}
        onClose={() => setPrintTx(null)}
        transaction={printTx}
      />
    </div>
  );
};
