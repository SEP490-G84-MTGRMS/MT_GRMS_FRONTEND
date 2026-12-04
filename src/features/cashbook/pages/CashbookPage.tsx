import { useState, useEffect, useCallback, useRef } from 'react';
import type { FC, KeyboardEvent } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Wallet,
  Plus,
  Minus,
  Download,
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  Calendar,
  Eye,
  RotateCcw,
  Loader2,
  Banknote,
  Landmark,
  AlertTriangle,
} from 'lucide-react';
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
import { CashVoucherDialog } from '../components/CashVoucherDialog';
import { InternalTransferModal } from '../components/InternalTransferModal';
import { CashbookDetailModal } from '../components/CashbookDetailModal';
import { PrintReceiptModal } from '../components/PrintReceiptModal';
import { TriageInboxModal } from '../components/TriageInboxModal';
import { AdminToast, type ToastState } from '../../admin/components/common/AdminToast';
import { useAuthStore } from '../../../stores/useAuthStore';
import { PosShiftPage } from '../../pos/pages/PosShiftPage';
import '../../purchase-order/purchase-order.css';
import '../../../styles/so-list-page.css';
import '../cashbook.css';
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

function getThisMonthRange(): { startDate: string; endDate: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const lastDay = new Date(y, m + 1, 0).getDate();
  const mm = String(m + 1).padStart(2, '0');
  return {
    startDate: `${y}-${mm}-01`,
    endDate: `${y}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

function getStoredBranch(): { id: string; name: string } {
  try {
    const raw = localStorage.getItem('mtgrms_active_branch');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.id) return { id: parsed.id, name: parsed.name || parsed.id };
    }
  } catch {
    // Bỏ qua nếu dữ liệu chi nhánh lưu cục bộ không đọc được
  }
  return { id: 'ALL', name: 'Toàn hệ thống' };
}

function formatVnd(value: number): string {
  return `${Math.round(value).toLocaleString('vi-VN')} đ`;
}

function formatDateTimeShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(
    d.getMonth() + 1
  )}/${d.getFullYear()}`;
}

function resolveTaxBadgeLabel(tx: LedgerTransaction): string {
  if (tx.isVoided) return 'Đã hủy';
  switch (tx.taxTreatment) {
    case 'TaxableRevenue':
      return 'Doanh thu tính thuế';
    case 'DeductibleExpense':
      return 'Chi phí được trừ';
    case 'NonTaxableReceipt':
      return 'Không tính thuế';
    case 'NonDeductibleExpense':
      return 'Chi không trừ thuế';
    case 'InternalTransfer':
      return 'Chuyển nội bộ';
    case 'TaxPayment':
      return 'Nộp thuế HKD';
    case 'ReviewRequired':
      return 'Cần rà soát';
    default:
      return 'Khác';
  }
}

/**
 * Trang Sổ quỹ thu chi chuẩn theo thiết kế hai két (Két quầy POS & Két sắt chủ) + Ngân hàng:
 * - Hàng 1: 4 thẻ chọn quỹ (Tổng quỹ | Két quầy | Két sắt chi nhánh | Ngân hàng).
 * - Hàng 2: 4 chỉ số tổng hợp trong kỳ (Quỹ đầu kỳ | Tổng thu | Tổng chi | Tồn cuối kỳ).
 * - Hàng 3: Thanh lọc một dòng chuẩn .po-unified-bar.
 * - Hàng 4: Bảng sổ cái 7 cột kèm nút Chi tiết / Hủy phiếu / In phiếu.
 */
export const CashbookPage: FC = () => {
  const { user } = useAuthStore();
  const isEmployee = user?.role !== 'STORE_OWNER';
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
  const [triagePendingCount, setTriagePendingCount] = useState(0);

  const monthRange = getThisMonthRange();
  const [draftFilter, setDraftFilter] = useState({
    searchQuery: urlSearch,
    transactionType: 'ALL' as 'ALL' | 'RECEIPT' | 'PAYMENT',
    accountingMode: 'ALL' as AccountingModeFilter,
    startDate: urlSearch ? '' : monthRange.startDate,
    endDate: urlSearch ? '' : monthRange.endDate,
  });
  const [appliedFilter, setAppliedFilter] = useState({
    branchId: urlBranchId || getStoredBranch().id || 'ALL',
    ...draftFilter,
  });

  const [openFundMenu, setOpenFundMenu] = useState<'PAYMENT' | 'RECEIPT' | null>(null);
  const [voucherDialog, setVoucherDialog] = useState<{
    mode: 'RECEIPT' | 'PAYMENT';
    fundFilter?: 'CASH' | 'BANK';
    defaultAccountId?: string;
    initialCategoryCode?: string;
  } | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [isTriageOpen, setIsTriageOpen] = useState(false);
  const [detailTx, setDetailTx] = useState<LedgerTransaction | null>(null);
  const [printTx, setPrintTx] = useState<LedgerTransaction | null>(null);
  const [closingBranch, setClosingBranch] = useState<{ id: string; name: string } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const actionsWrapRef = useRef<HTMLDivElement>(null);
  const loadVersion = useRef(0);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'warning' = 'success') => {
      setToast({ id: `${Date.now()}-${Math.random()}`, message, type });
    },
    []
  );

  // Đóng menu thả xuống khi bấm ra ngoài nút Lập phiếu thu / chi
  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (actionsWrapRef.current && !actionsWrapRef.current.contains(e.target as Node)) {
        setOpenFundMenu(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  // Đồng bộ chi nhánh theo thanh chọn chi nhánh toàn cục ở topbar
  useEffect(() => {
    const onBranchChanged = (e: Event) => {
      const b = (e as CustomEvent<{ id?: string; name?: string }>).detail;
      if (b?.id) {
        const nextBranchId = b.id;
        setOperationBranch({ id: nextBranchId, name: b.name || nextBranchId });
        setAppliedFilter((prev) => ({ ...prev, branchId: nextBranchId }));
        setPageIndex(1);
      }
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
      const txResult = await cashbookService.getTransactions(
        filterParams,
        pageIndex,
        pageSize,
        accs
      );
      if (version !== loadVersion.current) return;

      setAccounts(accs);
      setSummary(summaryData);
      setTransactions(txResult.items);
      setTotalItems(txResult.totalItems);

      try {
        const triage = await cashbookService.getPendingTriage(branchParam);
        if (version === loadVersion.current) setTriagePendingCount(triage.length);
      } catch {
        if (version === loadVersion.current) setTriagePendingCount(0);
      }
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
    const resetDraft = {
      searchQuery: '',
      transactionType: 'ALL' as const,
      accountingMode: 'ALL' as AccountingModeFilter,
      startDate: defaults.startDate,
      endDate: defaults.endDate,
    };
    setSearchParams({}, { replace: true });
    setDraftFilter(resetDraft);
    setAppliedFilter({ branchId: operationBranch.id || 'ALL', ...resetDraft });
    setPageIndex(1);
  };

  const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') handleApplySearch();
  };

  const handleOpenVoucher = (mode: 'PAYMENT' | 'RECEIPT') => {
    if (activeFund === 'SAFE') {
      setVoucherDialog({ mode, fundFilter: 'CASH' });
      return;
    }
    if (activeFund === 'BANK') {
      setVoucherDialog({ mode, fundFilter: 'BANK' });
      return;
    }
    setOpenFundMenu((prev) => (prev === mode ? null : mode));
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
    showToast(
      `Đã ${label} ${formatVnd(result.payment.amount)} (${result.payment.transactionCode})`,
      'success'
    );
    void loadData();
  };

  const handleVoidTransaction = async (tx: LedgerTransaction, reason: string) => {
    const comp = await cashbookService.voidTransaction(tx.id, reason);
    showToast(`Đã hủy phiếu ${tx.transactionCode} qua bút toán ${comp.transactionCode}`, 'success');
    void loadData();
  };

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const startItem = totalItems === 0 ? 0 : (pageIndex - 1) * pageSize + 1;
  const endItem = Math.min(pageIndex * pageSize, totalItems);
  const transferBranches = operationBranch.id !== 'ALL' ? [operationBranch] : [];

  return (
    <div
      className="po-matrix-container"
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        flex: '0 0 auto',
      }}
    >
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      {/* 1. Header — chuẩn giao diện Sổ quỹ thu chi */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Wallet size={21} color="#0f766e" />
          <h1 style={{ margin: 0, fontSize: 20, fontWeight: 800, color: '#0f172a' }}>
            Sổ quỹ thu chi
          </h1>
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: '#0f766e',
              background: '#ccfbf1',
              padding: '2px 9px',
              borderRadius: 999,
            }}
          >
            {totalItems} phiếu
          </span>
          {isLoading && <Loader2 size={15} className="animate-spin" color="#0f766e" />}
        </div>

        <div ref={actionsWrapRef} className="cb-owner-actions">
          {triagePendingCount > 0 && (
            <button
              type="button"
              className="po-btn po-btn-secondary"
              style={{ color: '#b45309', borderColor: '#fcd34d', background: '#fffbeb' }}
              onClick={() => setIsTriageOpen(true)}
            >
              <AlertTriangle size={14} />
              <span>Hộp phân loại ({triagePendingCount})</span>
            </button>
          )}

          <button type="button" className="po-btn po-btn-secondary" onClick={handleExportExcel}>
            <Download size={14} />
            <span>Xuất Excel</span>
          </button>

          <button
            type="button"
            className="po-btn po-btn-secondary"
            disabled={isLoading || !!loadError}
            onClick={() => setTransferOpen(true)}
          >
            <ArrowLeftRight size={15} />
            <span>Chuyển giữa hai két</span>
          </button>

          {activeFund === 'TILL' ? (
            <Link className="po-btn po-btn-primary" to="/store-owner/pos-cash-control">
              Quản lý thu chi theo ca
            </Link>
          ) : (
            <>
              <div className="cb-fund-menu-wrap">
                <button
                  type="button"
                  className="po-btn po-btn-secondary"
                  style={{ color: '#dc2626', borderColor: '#fecaca' }}
                  aria-haspopup={activeFund === 'ALL' ? 'menu' : undefined}
                  aria-expanded={activeFund === 'ALL' ? openFundMenu === 'PAYMENT' : undefined}
                  onClick={() => handleOpenVoucher('PAYMENT')}
                >
                  <Minus size={14} />
                  <span>Lập phiếu chi</span>
                  {activeFund === 'ALL' && <ChevronDown size={13} />}
                </button>
                {activeFund === 'ALL' && openFundMenu === 'PAYMENT' && (
                  <div className="cb-fund-menu" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenFundMenu(null);
                        setVoucherDialog({ mode: 'PAYMENT', fundFilter: 'CASH' });
                      }}
                    >
                      <Banknote size={14} color="#dc2626" />
                      <span>Két sắt chi nhánh</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenFundMenu(null);
                        setVoucherDialog({ mode: 'PAYMENT', fundFilter: 'BANK' });
                      }}
                    >
                      <Landmark size={14} color="#dc2626" />
                      <span>Ngân hàng</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="cb-fund-menu-wrap">
                <button
                  type="button"
                  className="po-btn po-btn-primary"
                  aria-haspopup={activeFund === 'ALL' ? 'menu' : undefined}
                  aria-expanded={activeFund === 'ALL' ? openFundMenu === 'RECEIPT' : undefined}
                  onClick={() => handleOpenVoucher('RECEIPT')}
                >
                  <Plus size={14} />
                  <span>Lập phiếu thu</span>
                  {activeFund === 'ALL' && <ChevronDown size={13} />}
                </button>
                {activeFund === 'ALL' && openFundMenu === 'RECEIPT' && (
                  <div className="cb-fund-menu" role="menu">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenFundMenu(null);
                        setVoucherDialog({ mode: 'RECEIPT', fundFilter: 'CASH' });
                      }}
                    >
                      <Banknote size={14} color="#0f766e" />
                      <span>Két sắt chi nhánh</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setOpenFundMenu(null);
                        setVoucherDialog({ mode: 'RECEIPT', fundFilter: 'BANK' });
                      }}
                    >
                      <Landmark size={14} color="#0f766e" />
                      <span>Ngân hàng</span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 2. Khối 4 thẻ chọn quỹ & 4 KPI kỳ */}
      <CashbookFundCards
        accounts={accounts}
        summary={summary}
        activeFund={activeFund}
        isLoading={isLoading}
        loadError={loadError}
        onSelectFund={(fund) => {
          setActiveFund(fund);
          setPageIndex(1);
          setOpenFundMenu(null);
        }}
      />

      {/* 3. Thanh lọc gọn 1 hàng kiểu .po-unified-bar */}
      <div
        className="po-unified-bar"
        style={{ height: 'auto', minHeight: 48, flexWrap: 'wrap', padding: '8px 10px', gap: 8 }}
      >
        <div className="po-ctrl-search" style={{ width: 205, flex: '0 0 205px' }}>
          <Search size={14} className="po-ctrl-search-icon" />
          <input
            type="text"
            className="po-ctrl-search-input"
            placeholder="Mã phiếu, diễn giải..."
            value={draftFilter.searchQuery}
            onChange={(e) => setDraftFilter((p) => ({ ...p, searchQuery: e.target.value }))}
            onKeyDown={handleSearchKeyDown}
          />
        </div>

        <div className="po-bar-divider" />

        <div className="po-bar-group">
          <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Loại:</span>
          <select
            className="po-ctrl-select"
            aria-label="Loại phiếu"
            value={draftFilter.transactionType}
            onChange={(e) => {
              const val = e.target.value as 'ALL' | 'RECEIPT' | 'PAYMENT';
              setDraftFilter((p) => ({ ...p, transactionType: val }));
              setAppliedFilter((p) => ({ ...p, transactionType: val }));
              setPageIndex(1);
            }}
          >
            <option value="ALL">Tất cả</option>
            <option value="RECEIPT">Phiếu thu</option>
            <option value="PAYMENT">Phiếu chi</option>
          </select>
        </div>

        <div className="po-bar-divider" />

        <div className="po-bar-group">
          <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>Phân loại thuế:</span>
          <select
            className="po-ctrl-select"
            aria-label="Phân loại thuế"
            value={draftFilter.accountingMode}
            onChange={(e) => {
              const val = e.target.value as AccountingModeFilter;
              setDraftFilter((p) => ({ ...p, accountingMode: val }));
              setAppliedFilter((p) => ({ ...p, accountingMode: val }));
              setPageIndex(1);
            }}
          >
            <option value="ALL">Tất cả</option>
            <option value="INCLUDED">Tính vào thuế HKD</option>
            <option value="EXCLUDED">Không tính thuế / Nội bộ</option>
            <option value="REVIEW">Cần rà soát</option>
          </select>
        </div>

        <div className="po-bar-divider" />

        <div className="po-bar-group">
          <Calendar size={14} color="#64748b" />
          <input
            type="date"
            aria-label="Từ ngày"
            className="po-ctrl-date"
            value={draftFilter.startDate}
            onChange={(e) => setDraftFilter((p) => ({ ...p, startDate: e.target.value }))}
          />
          <span style={{ color: '#94a3b8' }}>—</span>
          <input
            type="date"
            aria-label="Đến ngày"
            className="po-ctrl-date"
            value={draftFilter.endDate}
            onChange={(e) => setDraftFilter((p) => ({ ...p, endDate: e.target.value }))}
          />
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="po-btn po-btn-primary"
            style={{ height: 32 }}
            onClick={handleApplySearch}
          >
            <Search size={13} />
            <span>Tìm kiếm</span>
          </button>
          <button
            type="button"
            className="po-btn po-btn-secondary"
            style={{ height: 32 }}
            onClick={handleReset}
          >
            <RotateCcw size={13} />
            <span>Đặt lại</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="kv-alert kv-alert--error" role="alert">
          <span style={{ flex: 1 }}>{loadError}</span>
          <button type="button" className="po-btn po-btn-secondary" onClick={() => void loadData()}>
            Thử lại
          </button>
        </div>
      )}

      {/* 4. Bảng Sổ quỹ 7 cột chuẩn theo thiết kế */}
      <div
        className="po-branch-container"
        style={{
          background: '#ffffff',
          borderRadius: 10,
          border: '1px solid #e2e8f0',
          overflow: 'hidden',
        }}
      >
        <div
          className="po-branch-table-wrapper"
          style={{ overflowX: 'auto', maxHeight: 'calc(100vh - 300px)' }}
        >
          <table className="po-branch-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
            <colgroup>
              <col style={{ width: '14%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '17%' }} />
              <col style={{ width: '24%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: 110 }} />
            </colgroup>
            <thead>
              <tr>
                <th style={{ textAlign: 'left' }}>Mã phiếu</th>
                <th style={{ textAlign: 'center' }}>Thời gian</th>
                <th style={{ textAlign: 'left' }}>Quỹ / tài khoản</th>
                <th style={{ textAlign: 'left' }}>Loại thu chi &amp; diễn giải</th>
                <th style={{ textAlign: 'center' }}>Phân loại thuế</th>
                <th style={{ textAlign: 'right' }}>Giá trị</th>
                <th style={{ textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', padding: 36, color: '#64748b', fontSize: 13 }}>
                    {isLoading
                      ? 'Đang tải danh sách phiếu thu chi...'
                      : 'Không có phiếu thu chi nào trong kỳ lọc.'}
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => {
                  const isReceipt = tx.transactionType === 'RECEIPT';
                  const countedInTax =
                    !tx.isVoided &&
                    (tx.taxTreatment === 'TaxableRevenue' ||
                      tx.taxTreatment === 'DeductibleExpense');

                  return (
                    <tr key={tx.id} style={tx.isVoided ? { opacity: 0.55 } : undefined}>
                      <td>
                        <span
                          style={{
                            display: 'inline-block',
                            fontFamily: 'monospace',
                            fontSize: 12,
                            fontWeight: 700,
                            background: '#e0f2fe',
                            color: '#0369a1',
                            padding: '2px 7px',
                            borderRadius: 4,
                          }}
                        >
                          {tx.transactionCode}
                        </span>
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 3 }}>
                          {tx.isVoided ? 'Đã hủy' : tx.isAutomated ? 'Sinh tự động' : 'Lập thủ công'}
                        </div>
                      </td>

                      <td
                        style={{
                          textAlign: 'center',
                          fontSize: 12,
                          color: '#475569',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatDateTimeShort(tx.createdAt)}
                      </td>

                      <td>
                        <div style={{ fontSize: 12.5, fontWeight: 600, color: '#0f172a' }}>
                          {tx.accountName}
                        </div>
                        {tx.referenceDocId && (
                          <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                            Chứng từ: {tx.referenceDocId}
                          </div>
                        )}
                      </td>

                      <td>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#0f172a' }}>
                          {tx.category}
                        </div>
                        <div
                          title={tx.description}
                          style={{
                            fontSize: 11.5,
                            color: '#64748b',
                            marginTop: 2,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            maxWidth: 320,
                          }}
                        >
                          {tx.description}
                        </div>
                      </td>

                      <td style={{ textAlign: 'center' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '3px 8px',
                            borderRadius: 999,
                            fontSize: 11.5,
                            fontWeight: 600,
                            background: tx.isVoided
                              ? '#fef2f2'
                              : countedInTax
                              ? '#ecfdf5'
                              : '#f1f5f9',
                            color: tx.isVoided ? '#b91c1c' : countedInTax ? '#047857' : '#64748b',
                            border: `1px solid ${
                              tx.isVoided ? '#fecaca' : countedInTax ? '#a7f3d0' : '#e2e8f0'
                            }`,
                          }}
                        >
                          {resolveTaxBadgeLabel(tx)}
                        </span>
                      </td>

                      <td
                        style={{
                          textAlign: 'right',
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        <div
                          style={{
                            fontSize: 13.5,
                            fontWeight: 700,
                            color: isReceipt ? '#047857' : '#dc2626',
                          }}
                        >
                          {isReceipt ? '+' : '−'}
                          {formatVnd(Math.abs(tx.amount))}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                          Tồn: {formatVnd(tx.balanceAfter)}
                        </div>
                      </td>

                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className="po-branch-btn-view"
                          aria-label="Xem chi tiết giao dịch"
                          onClick={() => setDetailTx(tx)}
                        >
                          <Eye size={13} />
                          <span>Chi tiết</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Chân trang phân trang đồng bộ */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '9px 16px',
            borderTop: '1px solid #e2e8f0',
            background: '#ffffff',
            fontSize: 12.5,
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 14, color: '#475569' }}>
            <span>
              Hiển thị <strong>{startItem}</strong> - <strong>{endItem}</strong> trên{' '}
              <strong>{totalItems}</strong> phiếu
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ color: '#64748b' }}>Bản ghi/trang:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPageIndex(1);
                }}
                style={{
                  height: 28,
                  padding: '0 8px',
                  borderRadius: 5,
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: 12,
                  fontWeight: 600,
                }}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={30}>30</option>
                <option value={50}>50</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              disabled={pageIndex <= 1}
              onClick={() => setPageIndex((p) => Math.max(1, p - 1))}
              style={{
                height: 28,
                padding: '0 8px',
                borderRadius: 6,
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                cursor: pageIndex <= 1 ? 'not-allowed' : 'pointer',
                opacity: pageIndex <= 1 ? 0.5 : 1,
              }}
            >
              <ChevronLeft size={14} />
              <span>Trước</span>
            </button>
            <span style={{ fontWeight: 600, color: '#0f172a' }}>
              Trang {pageIndex} / {totalPages}
            </span>
            <button
              type="button"
              disabled={pageIndex >= totalPages}
              onClick={() => setPageIndex((p) => Math.min(totalPages, p + 1))}
              style={{
                height: 28,
                padding: '0 8px',
                borderRadius: 6,
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                cursor: pageIndex >= totalPages ? 'not-allowed' : 'pointer',
                opacity: pageIndex >= totalPages ? 0.5 : 1,
              }}
            >
              <span>Sau</span>
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Hộp thoại nghiệp vụ */}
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

      <TriageInboxModal
        isOpen={isTriageOpen}
        onClose={() => setIsTriageOpen(false)}
        branchId={appliedFilter.branchId !== 'ALL' ? appliedFilter.branchId : undefined}
        onSuccess={(msg) => {
          showToast(msg, 'success');
          void loadData();
        }}
      />

      {!isEmployee && closingBranch && (
        <PosShiftPage
          dailyClosing={{
            branchId: closingBranch.id,
            branchName: closingBranch.name,
            onClose: () => setClosingBranch(null),
            onChange: loadData,
          }}
        />
      )}
    </div>
  );
};
