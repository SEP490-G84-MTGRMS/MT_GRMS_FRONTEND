import { useState, useEffect, useCallback, useRef } from 'react';
import type { FC } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Wallet, Loader2 } from 'lucide-react';
import type {
  AccountingModeFilter,
  CashAccount,
  CashbookFilterParams,
  CashbookSummaryKPI,
  CreatePaymentDTO,
  CreateReceiptDTO,
  DrawerTransferResult,
  LedgerTransaction,
} from '../types/cashbook.types';
import { cashbookService } from '../services/cashbookService';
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
  formatVnd,
  getStoredBranch,
  getThisMonthRange,
  type CashbookDraftFilter,
} from '../utils/cashbookFormatters';
import '../../purchase-order/purchase-order.css';
import '../../../styles/so-list-page.css';
import './cashbook-funds.css';

const EMPTY_SUMMARY: CashbookSummaryKPI = {
  totalOpeningBalance: 0,
  totalReceipts: 0,
  totalPayments: 0,
  totalClosingBalance: 0,
  totalCashInDrawers: 0,
  totalBankDeposits: 0,
  totalSafeDepositBalance: 0,
};

interface VoucherDialogState {
  mode: 'RECEIPT' | 'PAYMENT';
  fundFilter?: 'CASH' | 'BANK';
  defaultAccountId?: string;
  initialCategoryCode?: string;
}

/**
 * Trang Sổ quỹ thu chi chuẩn theo thiết kế hai két (Két quầy POS & Két sắt chủ) + Ngân hàng:
 * - Hàng 1: Tiêu đề + cụm nút thao tác (CashbookHeaderActions).
 * - Hàng 2: 4 thẻ KPI tổng hợp trong kỳ (CashbookFundCards).
 * - Hàng 3: Thanh lọc một dòng (CashbookFilterBar).
 * - Hàng 4: Bảng sổ cái 7 cột + phân trang (CashbookLedgerTable).
 */
export const CashbookPage: FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || searchParams.get('keyword') || '';
  const urlBranchId = searchParams.get('branchId') || undefined;

  const [operationBranch, setOperationBranch] = useState(getStoredBranch);
  const [activeFund, setActiveFund] = useState<CashbookFundTab>('ALL');
  const [accounts, setAccounts] = useState<CashAccount[]>([]);
  const [summary, setSummary] = useState<CashbookSummaryKPI>(EMPTY_SUMMARY);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [pageIndex, setPageIndex] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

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
  const [appliedFilter, setAppliedFilter] = useState(() => ({
    branchId: urlBranchId || getStoredBranch().id || 'ALL',
    ...draftFilter,
  }));

  const [voucherDialog, setVoucherDialog] = useState<VoucherDialogState | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [detailTx, setDetailTx] = useState<LedgerTransaction | null>(null);
  const [printTx, setPrintTx] = useState<LedgerTransaction | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const loadVersion = useRef(0);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'warning' = 'success') => {
      setToast({ id: `${Date.now()}-${Math.random()}`, message, type });
    },
    []
  );

  // Đồng bộ chi nhánh đang xem theo thanh chọn chi nhánh toàn cục trên topbar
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

  const loadData = useCallback(async () => {
    const version = ++loadVersion.current;
    setIsLoading(true);
    setLoadError('');

    try {
      const branchParam =
        appliedFilter.branchId && appliedFilter.branchId !== 'ALL'
          ? appliedFilter.branchId
          : undefined;
      const startParam = appliedFilter.startDate || undefined;
      const endParam = appliedFilter.endDate || undefined;

      const [accs, summaryData] = await Promise.all([
        cashbookService.getCashAccounts(branchParam),
        cashbookService.getSummaryKPI(branchParam, activeFund, startParam, endParam),
      ]);
      if (version !== loadVersion.current) return;

      const filterParams: CashbookFilterParams = {
        branchId: branchParam,
        fundType: activeFund,
        accountingMode: appliedFilter.accountingMode,
        transactionType: appliedFilter.transactionType,
        startDate: startParam,
        endDate: endParam,
        searchQuery: appliedFilter.searchQuery.trim() || undefined,
      };
      const txResult = await cashbookService.getTransactions(filterParams, pageIndex, pageSize, accs);
      if (version !== loadVersion.current) return;

      setAccounts(accs);
      setSummary(summaryData);
      setTransactions(txResult.items);
      setTotalItems(txResult.totalItems);
    } catch {
      if (version !== loadVersion.current) return;
      setLoadError('Không tải được dữ liệu sổ quỹ. Vui lòng thử lại.');
    } finally {
      if (version === loadVersion.current) setIsLoading(false);
    }
  }, [appliedFilter, activeFund, pageIndex, pageSize]);

  useEffect(() => {
    void loadData();
    return () => {
      loadVersion.current++;
    };
  }, [loadData]);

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

  const handleExportExcel = () => {
    const csv = cashbookService.exportCashbookToCSV(transactions);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `so-quy-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateReceipt = async (dto: CreateReceiptDTO, key: string) => {
    const tx = await cashbookService.createReceipt(dto, key);
    showToast(`Đã lưu Phiếu thu ${tx.transactionCode}`, 'success');
    void loadData();
    return tx;
  };

  const handleCreatePayment = async (dto: CreatePaymentDTO, key: string) => {
    const tx = await cashbookService.createPayment(dto, key);
    showToast(`Đã lưu Phiếu chi ${tx.transactionCode}`, 'success');
    void loadData();
    return tx;
  };

  const handleDrawerTransferSuccess = (result: DrawerTransferResult) => {
    const label = result.purpose === 'TILL_TOP_UP' ? 'bù két giữa ca' : 'chuyển tiền thiết lập két';
    showToast(`Đã ${label} ${formatVnd(result.payment.amount)} (${result.payment.transactionCode})`);
    void loadData();
  };

  const handleVoidTransaction = async (tx: LedgerTransaction, reason: string) => {
    const comp = await cashbookService.voidTransaction(tx.id, reason);
    showToast(`Đã hủy phiếu ${tx.transactionCode} qua bút toán ${comp.transactionCode}`);
    void loadData();
  };

  const transferBranches = operationBranch.id !== 'ALL' ? [operationBranch] : [];

  return (
    <div className="po-matrix-container cb-page">
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      {/* 1. Tiêu đề & nút nghiệp vụ */}
      <div className="cb-header-row">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Wallet size={21} color="#0f766e" />
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#0f172a' }}>
            Sổ quỹ thu chi
          </h1>
          <span className="cb-count-badge">{totalItems} phiếu</span>
          {isLoading && <Loader2 size={15} className="animate-spin" color="#0f766e" />}
        </div>

        <CashbookHeaderActions
          activeFund={activeFund}
          disableTransfer={isLoading || Boolean(loadError)}
          onExportExcel={handleExportExcel}
          onOpenTransfer={() => setTransferOpen(true)}
          onOpenVoucherDialog={(mode, fundFilter) => setVoucherDialog({ mode, fundFilter })}
        />
      </div>

      {/* 2. Khối 4 thẻ KPI tổng hợp trong kỳ */}
      <CashbookFundCards
        summary={summary}
        activeFund={activeFund}
        isLoading={isLoading}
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
        <div className="kv-alert kv-alert--error" role="alert">
          <span style={{ flex: 1 }}>{loadError}</span>
          <button type="button" className="po-btn po-btn-secondary" onClick={() => void loadData()}>
            Thử lại
          </button>
        </div>
      )}

      {/* 4. Bảng chứng từ Sổ quỹ */}
      <CashbookLedgerTable
        transactions={transactions}
        totalItems={totalItems}
        pageIndex={pageIndex}
        pageSize={pageSize}
        isLoading={isLoading}
        onChangePageIndex={setPageIndex}
        onChangePageSize={(size) => {
          setPageSize(size);
          setPageIndex(1);
        }}
        onViewDetail={setDetailTx}
      />

      {/* 5. Các hộp thoại nghiệp vụ */}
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
