import { useState, useEffect, useCallback, useRef } from 'react';
import type { FC } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Plus,
  Minus,
  ArrowLeftRight,
  FileSpreadsheet,
  AlertTriangle,
  BarChart3,
  Eye,
  Printer,
  Wallet,
  RotateCcw,
} from 'lucide-react';
import type {
  AccountingModeFilter,
  CashAccount,
  CashbookFilterParams,
  CashbookSummaryKPI,
  CreatePaymentDTO,
  CreateReceiptDTO,
  DrawerTransferResult,
  FundFilter,
  LedgerTransaction,
} from '../types/cashbook.types';
import { cashbookService } from '../services/cashbookService';
import { CashbookFundCards } from '../components/CashbookFundCards';
import { CashVoucherDialog } from '../components/CashVoucherDialog';
import { InternalTransferModal } from '../components/InternalTransferModal';
import { CashbookDetailModal } from '../components/CashbookDetailModal';
import { PrintReceiptModal } from '../components/PrintReceiptModal';
import { TriageInboxModal } from '../components/TriageInboxModal';
import { AdminToast, type ToastState } from '../../admin/components/common/AdminToast';
import { employeeApi } from '../../employee/api/employeeApi';
import { useAuthStore } from '../../../stores/useAuthStore';
import { PosShiftPage } from '../../pos/pages/PosShiftPage';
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

function getStoredBranch(): { id: string; code?: string; name: string } {
  try {
    const raw = localStorage.getItem('mtgrms_active_branch');
    if (raw) return JSON.parse(raw);
  } catch {
    // Bỏ qua nếu dữ liệu chi nhánh lưu cục bộ không đọc được
  }
  return { id: 'ALL', code: 'ALL', name: 'Toàn hệ thống' };
}

/**
 * Trang Sổ quỹ hai két (CashbookPage):
 * - Quản lý tập trung Sổ quỹ Tiền mặt (Két sắt Safe + Két quầy Till) và Ngân hàng (Bank).
 * - Chủ cửa hàng lập Phiếu thu / Phiếu chi trực tiếp trên Safe/Bank kiểu KiotViet (kèm cờ tính thuế).
 * - Chuyển tiền giữa 2 két (Setup trước ca / Bù két giữa ca) được điều phối an toàn từ Backend.
 */
export const CashbookPage: FC = () => {
  const { user } = useAuthStore();
  const isEmployee = user?.role !== 'STORE_OWNER';
  const [searchParams, setSearchParams] = useSearchParams();
  const urlSearch = searchParams.get('search') || searchParams.get('keyword') || '';
  const urlAccountId = searchParams.get('accountId') || undefined;
  const urlBranchId = searchParams.get('branchId') || undefined;

  const [operationBranch, setOperationBranch] = useState(getStoredBranch);
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
  const [accounts, setAccounts] = useState<CashAccount[]>([]);
  const [summary, setSummary] = useState<CashbookSummaryKPI>(EMPTY_SUMMARY);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(15);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [triagePendingCount, setTriagePendingCount] = useState(0);

  const monthRange = getThisMonthRange();
  const [filters, setFilters] = useState<CashbookFilterParams>(() => ({
    branchId: urlBranchId || getStoredBranch().id || 'ALL',
    accountId: urlAccountId,
    fundType: 'ALL',
    accountingMode: 'ALL',
    transactionType: 'ALL',
    status: 'ALL',
    startDate: urlSearch ? undefined : monthRange.startDate,
    endDate: urlSearch ? undefined : monthRange.endDate,
    searchQuery: urlSearch,
  }));

  const [voucherModal, setVoucherModal] = useState<{
    isOpen: boolean;
    mode: 'RECEIPT' | 'PAYMENT';
    defaultAccountId?: string;
    initialCategoryCode?: string;
  }>({ isOpen: false, mode: 'PAYMENT' });
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isTriageModalOpen, setIsTriageModalOpen] = useState(false);
  const [detailTx, setDetailTx] = useState<LedgerTransaction | null>(null);
  const [printingTx, setPrintingTx] = useState<LedgerTransaction | null>(null);
  const [closingBranch, setClosingBranch] = useState<{ id: string; name: string } | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Chặn race condition khi người dùng đổi bộ lọc/chi nhánh liên tục
  const loadVersion = useRef(0);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'warning' = 'success') => {
      setToast({ id: `${Date.now()}-${Math.random()}`, message, type });
    },
    []
  );

  useEffect(() => {
    const onBranchEvent = (event: Event) => {
      const branch = (event as CustomEvent<{ id?: string; name?: string; code?: string }>).detail;
      if (branch?.id) {
        setOperationBranch({ id: branch.id, name: branch.name || branch.id, code: branch.code });
        setFilters((prev) => ({ ...prev, branchId: branch.id, accountId: undefined }));
        setCurrentPage(1);
      }
    };
    window.addEventListener('mtgrms:branch-changed', onBranchEvent);
    return () => window.removeEventListener('mtgrms:branch-changed', onBranchEvent);
  }, []);

  useEffect(() => {
    let active = true;
    employeeApi
      .getBranches()
      .then((list) => {
        if (active && list.length > 0) setBranches(list);
      })
      .catch(() => {
        // Bỏ qua nếu không tải được danh sách chi nhánh
      });
    return () => {
      active = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    const version = ++loadVersion.current;
    setIsLoading(true);
    setLoadError('');

    try {
      const branchParam = filters.branchId !== 'ALL' ? filters.branchId : undefined;
      const [accs, summaryData] = await Promise.all([
        cashbookService.getCashAccounts(branchParam),
        cashbookService.getSummaryKPI(
          branchParam,
          filters.fundType,
          filters.startDate,
          filters.endDate
        ),
      ]);
      if (version !== loadVersion.current) return;

      const txResult = await cashbookService.getTransactions(filters, currentPage, pageSize, accs);
      if (version !== loadVersion.current) return;

      setAccounts(accs);
      setSummary(summaryData);
      setTransactions(txResult.items);
      setTotalItems(txResult.totalItems);

      try {
        const triageItems = await cashbookService.getPendingTriage(branchParam);
        if (version === loadVersion.current) setTriagePendingCount(triageItems.length);
      } catch {
        if (version === loadVersion.current) setTriagePendingCount(0);
      }
    } catch {
      if (version !== loadVersion.current) return;
      setLoadError('Không tải được dữ liệu sổ quỹ. Vui lòng thử lại.');
    } finally {
      if (version === loadVersion.current) setIsLoading(false);
    }
  }, [filters, currentPage, pageSize]);

  useEffect(() => {
    void loadData();
    return () => {
      loadVersion.current++;
    };
  }, [loadData]);

  const updateFilter = (patch: Partial<CashbookFilterParams>) => {
    if (patch.searchQuery !== undefined) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (patch.searchQuery) next.set('search', patch.searchQuery);
          else {
            next.delete('search');
            next.delete('keyword');
          }
          return next;
        },
        { replace: true }
      );
    }
    setFilters((prev) => ({ ...prev, ...patch }));
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    const defaults = getThisMonthRange();
    setSearchParams({}, { replace: true });
    setFilters({
      branchId: operationBranch.id || 'ALL',
      accountId: undefined,
      fundType: 'ALL',
      accountingMode: 'ALL',
      transactionType: 'ALL',
      status: 'ALL',
      startDate: defaults.startDate,
      endDate: defaults.endDate,
      searchQuery: '',
    });
    setCurrentPage(1);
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
      `Đã ${label} ${result.payment.amount.toLocaleString('vi-VN')} đ (${result.payment.transactionCode})`,
      'success'
    );
    void loadData();
  };

  const handleVoidTransaction = async (tx: LedgerTransaction, reason: string) => {
    const comp = await cashbookService.voidTransaction(tx.id, reason);
    showToast(`Đã hủy phiếu ${tx.transactionCode} qua bút toán ${comp.transactionCode}`, 'success');
    void loadData();
  };

  const handleExportCsv = () => {
    const csv = cashbookService.exportCashbookToCSV(transactions);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `so-quy-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  return (
    <div className="cb2-shell">
      <AdminToast toast={toast} onClose={() => setToast(null)} />

      {/* Thanh tiêu đề & nút nghiệp vụ kiểu KiotViet */}
      <div className="cb2-topbar">
        <div className="cb2-title-group">
          <h1>Sổ quỹ tiền mặt &amp; Ngân hàng</h1>
          <p>
            Két sắt &amp; Ngân hàng dùng để chủ thu/chi trực tiếp; Két quầy dùng riêng cho ca bán hàng POS.
          </p>
        </div>

        <div className="cb2-actions">
          <button
            type="button"
            className="kv-btn kv-btn--primary"
            onClick={() => setVoucherModal({ isOpen: true, mode: 'RECEIPT' })}
          >
            <Plus size={16} />
            <span>Lập phiếu thu</span>
          </button>

          <button
            type="button"
            className="kv-btn kv-btn--danger"
            onClick={() => setVoucherModal({ isOpen: true, mode: 'PAYMENT' })}
          >
            <Minus size={16} />
            <span>Lập phiếu chi</span>
          </button>

          <button
            type="button"
            className="kv-btn kv-btn--secondary"
            onClick={() => setIsTransferModalOpen(true)}
          >
            <ArrowLeftRight size={16} />
            <span>Chuyển giữa hai két</span>
          </button>

          <button type="button" className="kv-btn kv-btn--secondary" onClick={handleExportCsv}>
            <FileSpreadsheet size={16} />
            <span>Xuất CSV</span>
          </button>

          {!isEmployee && operationBranch.id !== 'ALL' && (
            <button
              type="button"
              className="kv-btn kv-btn--secondary"
              onClick={() => setClosingBranch({ id: operationBranch.id, name: operationBranch.name })}
            >
              <Wallet size={16} />
              <span>Chốt ca / Bàn giao</span>
            </button>
          )}

          <button
            type="button"
            className="kv-btn kv-btn--secondary"
            onClick={() => setIsTriageModalOpen(true)}
          >
            <AlertTriangle size={16} color={triagePendingCount > 0 ? '#d97706' : undefined} />
            <span>
              {triagePendingCount > 0
                ? `Hộp phân loại (${triagePendingCount})`
                : 'Hộp phân loại'}
            </span>
          </button>

          <Link to="/store-owner/finance?tab=overview" className="kv-btn kv-btn--secondary">
            <BarChart3 size={16} />
            <span>Báo cáo dòng tiền</span>
          </Link>
        </div>
      </div>

      {/* Tab phân loại quỹ, 4 thẻ KPI và thẻ số dư 2 két / Ngân hàng */}
      <CashbookFundCards
        accounts={accounts}
        summary={summary}
        activeFundTab={filters.fundType || 'ALL'}
        selectedAccountId={filters.accountId}
        onChangeFundTab={(fundType: FundFilter) =>
          updateFilter({ fundType, accountId: undefined })
        }
        onSelectAccount={(accountId) => updateFilter({ accountId })}
      />

      {/* Bộ lọc chuẩn KiotViet */}
      <div className="cb2-filter-card">
        <div className="kv-field">
          <label className="kv-label" htmlFor="cb2-search">
            Tìm kiếm
          </label>
          <input
            id="cb2-search"
            type="text"
            className="kv-input"
            placeholder="Mã phiếu, loại chi, người nhận..."
            value={filters.searchQuery || ''}
            onChange={(e) => updateFilter({ searchQuery: e.target.value })}
          />
        </div>

        <div className="kv-field">
          <label className="kv-label" htmlFor="cb2-branch">
            Chi nhánh
          </label>
          <select
            id="cb2-branch"
            className="kv-select"
            value={filters.branchId || 'ALL'}
            onChange={(e) => updateFilter({ branchId: e.target.value, accountId: undefined })}
          >
            <option value="ALL">Toàn hệ thống</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>

        <div className="kv-field">
          <label className="kv-label" htmlFor="cb2-from">
            Từ ngày
          </label>
          <input
            id="cb2-from"
            type="date"
            className="kv-input"
            value={filters.startDate || ''}
            onChange={(e) => updateFilter({ startDate: e.target.value || undefined })}
          />
        </div>

        <div className="kv-field">
          <label className="kv-label" htmlFor="cb2-to">
            Đến ngày
          </label>
          <input
            id="cb2-to"
            type="date"
            className="kv-input"
            value={filters.endDate || ''}
            onChange={(e) => updateFilter({ endDate: e.target.value || undefined })}
          />
        </div>

        <div className="kv-field">
          <label className="kv-label" htmlFor="cb2-tax-mode">
            Hạch toán thuế
          </label>
          <select
            id="cb2-tax-mode"
            className="kv-select"
            value={filters.accountingMode || 'ALL'}
            onChange={(e) =>
              updateFilter({ accountingMode: e.target.value as AccountingModeFilter })
            }
          >
            <option value="ALL">Tất cả phân loại thuế</option>
            <option value="INCLUDED">Tính vào doanh thu / chi phí thuế</option>
            <option value="EXCLUDED">Không tính thuế / Nội bộ</option>
            <option value="REVIEW">Cần rà soát</option>
          </select>
        </div>

        <div className="kv-field">
          <label className="kv-label" htmlFor="cb2-entry-type">
            Loại chứng từ
          </label>
          <select
            id="cb2-entry-type"
            className="kv-select"
            value={filters.transactionType || 'ALL'}
            onChange={(e) =>
              updateFilter({
                transactionType: e.target.value as CashbookFilterParams['transactionType'],
              })
            }
          >
            <option value="ALL">Tất cả Thu / Chi</option>
            <option value="RECEIPT">Phiếu thu</option>
            <option value="PAYMENT">Phiếu chi</option>
          </select>
        </div>

        <button type="button" className="kv-btn kv-btn--secondary" onClick={handleResetFilters}>
          <RotateCcw size={15} />
          <span>Đặt lại</span>
        </button>
      </div>

      {loadError && (
        <div className="kv-alert kv-alert--error" role="alert">
          <span style={{ flex: 1 }}>{loadError}</span>
          <button type="button" className="kv-btn kv-btn--secondary" onClick={() => void loadData()}>
            Thử lại
          </button>
        </div>
      )}

      {/* Bảng sổ cái thu chi Sổ quỹ */}
      <div className="cb2-table-card">
        <div className="cb2-table-scroll">
          <table className="cb2-table">
            <thead>
              <tr>
                <th>Mã phiếu</th>
                <th>Thời gian</th>
                <th>Tài khoản quỹ</th>
                <th>Loại thu/chi</th>
                <th>Người nộp/nhận</th>
                <th>Thuế HKD</th>
                <th className="cb2-num">Giá trị</th>
                <th className="cb2-num">Tồn sau GD</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: 28, color: '#64748b' }}>
                    Đang tải sổ quỹ...
                  </td>
                </tr>
              )}
              {!isLoading && transactions.length === 0 && (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: 28, color: '#64748b' }}>
                    Chưa có giao dịch sổ quỹ nào khớp bộ lọc.
                  </td>
                </tr>
              )}
              {!isLoading &&
                transactions.map((tx) => {
                  const isReceipt = tx.transactionType === 'RECEIPT';
                  const isTaxIncluded =
                    tx.taxTreatment === 'DeductibleExpense' ||
                    tx.taxTreatment === 'TaxableRevenue';

                  return (
                    <tr key={tx.id} className={tx.isVoided ? 'cb2-row--voided' : undefined}>
                      <td style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {tx.transactionCode}
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {new Date(tx.createdAt).toLocaleString('vi-VN')}
                      </td>
                      <td>{tx.accountName}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{tx.category}</div>
                        {tx.description && tx.description !== tx.category && (
                          <div style={{ fontSize: 12, color: '#64748b' }}>{tx.description}</div>
                        )}
                      </td>
                      <td>{tx.counterpartyName}</td>
                      <td>
                        {tx.isVoided ? (
                          <span className="cb2-badge cb2-badge--void">Đã hủy</span>
                        ) : tx.taxTreatment === 'InternalTransfer' ? (
                          <span className="cb2-badge cb2-badge--muted">Nội bộ</span>
                        ) : isTaxIncluded ? (
                          <span className="cb2-badge cb2-badge--tax">Tính thuế</span>
                        ) : (
                          <span className="cb2-badge cb2-badge--muted">Không tính thuế</span>
                        )}
                      </td>
                      <td
                        className="cb2-num"
                        style={{
                          fontWeight: 700,
                          color: isReceipt ? '#059669' : '#dc2626',
                        }}
                      >
                        {isReceipt ? '+' : '-'}
                        {Math.abs(tx.amount).toLocaleString('vi-VN')} đ
                      </td>
                      <td className="cb2-num">
                        {tx.balanceAfter.toLocaleString('vi-VN')} đ
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="cb2-icon-btn"
                            aria-label="Xem chi tiết giao dịch"
                            title="Xem chi tiết giao dịch"
                            onClick={() => setDetailTx(tx)}
                          >
                            <Eye size={18} />
                          </button>
                          <button
                            type="button"
                            className="cb2-icon-btn"
                            aria-label="In phiếu thu chi"
                            title="In phiếu"
                            onClick={() => setPrintingTx(tx)}
                          >
                            <Printer size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        <div className="cb2-pagination">
          <span>
            Tổng cộng: <strong>{totalItems}</strong> giao dịch (Trang {currentPage}/{totalPages})
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="kv-btn kv-btn--secondary"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              Trước
            </button>
            <button
              type="button"
              className="kv-btn kv-btn--secondary"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              Sau
            </button>
          </div>
        </div>
      </div>

      {/* Hộp thoại nghiệp vụ */}
      <CashVoucherDialog
        isOpen={voucherModal.isOpen}
        mode={voucherModal.mode}
        accounts={accounts}
        defaultAccountId={voucherModal.defaultAccountId}
        initialCategoryCode={voucherModal.initialCategoryCode}
        onClose={() => setVoucherModal((prev) => ({ ...prev, isOpen: false }))}
        onCreateReceipt={handleCreateReceipt}
        onCreatePayment={handleCreatePayment}
        onSavedAndPrint={(tx) => setPrintingTx(tx)}
      />

      <InternalTransferModal
        isOpen={isTransferModalOpen}
        onClose={() => setIsTransferModalOpen(false)}
        accounts={accounts}
        branches={branches}
        defaultBranchId={filters.branchId}
        onSuccess={handleDrawerTransferSuccess}
        onQuickDepositSafe={(safeAccount) =>
          setVoucherModal({
            isOpen: true,
            mode: 'RECEIPT',
            defaultAccountId: safeAccount.id,
            initialCategoryCode: 'OWNER_DEPOSIT',
          })
        }
      />

      <CashbookDetailModal
        transaction={detailTx}
        onClose={() => setDetailTx(null)}
        onPrint={(tx) => setPrintingTx(tx)}
        onVoidTransaction={handleVoidTransaction}
      />

      <PrintReceiptModal
        isOpen={Boolean(printingTx)}
        onClose={() => setPrintingTx(null)}
        transaction={printingTx}
      />

      <TriageInboxModal
        isOpen={isTriageModalOpen}
        onClose={() => setIsTriageModalOpen(false)}
        branchId={filters.branchId !== 'ALL' ? filters.branchId : undefined}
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
