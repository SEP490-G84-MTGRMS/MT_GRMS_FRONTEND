import { useCallback, useEffect, useMemo, useState, type FC } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Info,
  Loader2,
  RotateCcw,
  Search,
  WalletCards,
  X,
} from 'lucide-react';
import {
  financeAccountsApi,
  type FinanceAccountItem,
  type SepayTransactionPage,
} from '../api/financeAccountsApi';
import type { BranchItemResponse } from '../../../pages/store/api/branchManagementApi';
import {
  SelectDropdown,
  SortableHeader,
  TablePagination,
  useTableSort,
} from '../../../components/common';
import {
  extractApiErrorMessage,
  formatAccountMoney,
  formatVnDateTime,
} from '../utils/financeAccountHelpers';

interface SepayHistoryTabProps {
  activeBranchId: string;
  activeBranchName: string;
  banks: FinanceAccountItem[];
  branches: BranchItemResponse[];
  onNavigateCashbook: () => void;
}

/**
 * Tab Lịch sử đối soát chuyển khoản đơn POS (SePay & VietQR).
 * Toàn bộ lọc tài khoản, tìm kiếm từ khóa và phân trang được đẩy xuống SQL; hỗ trợ debounce 350ms.
 */
export const SepayHistoryTab: FC<SepayHistoryTabProps> = ({
  activeBranchId,
  activeBranchName,
  banks,
  branches,
  onNavigateCashbook,
}) => {
  const [historyAccountId, setHistoryAccountId] = useState('');
  const [draftKeyword, setDraftKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(9);
  const [transactionPage, setTransactionPage] = useState<SepayTransactionPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setHistoryAccountId('');
    setPage(1);
  }, [activeBranchId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAppliedKeyword(draftKeyword.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [draftKeyword]);

  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await financeAccountsApi.getSepayTransactions({
        branchId: activeBranchId || undefined,
        financeAccountId: historyAccountId || undefined,
        keyword: appliedKeyword || undefined,
        page,
        pageSize,
      });
      setTransactionPage(result);
    } catch (caught) {
      setTransactionPage(null);
      setError(extractApiErrorMessage(caught, 'Không tải được lịch sử chuyển khoản SePay.'));
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, historyAccountId, appliedKeyword, page, pageSize]);

  useEffect(() => {
    void fetchHistory();
  }, [fetchHistory]);

  const accountFilterOptions = useMemo(() => {
    const visibleBanks = activeBranchId
      ? banks.filter((b) => !b.branchId || b.branchId === activeBranchId)
      : banks;

    const branchMap = new Map(branches.map((b) => [b.id, b.name]));
    const defaultLabel = activeBranchId
      ? `Tất cả tài khoản của ${activeBranchName} (${visibleBanks.length})`
      : `Tất cả tài khoản ngân hàng (${visibleBanks.length})`;

    return [
      { value: '', label: defaultLabel },
      ...visibleBanks.map((bank) => {
        const branchTag = bank.branchId
          ? branchMap.get(bank.branchId) || bank.branchName
          : 'Toàn cửa hàng';
        const suffix = bank.maskedAccountNumber || bank.bankName || '';
        return {
          value: bank.id,
          label: `${bank.accountName} · ${suffix} (${branchTag})`,
        };
      }),
    ];
  }, [banks, branches, activeBranchId, activeBranchName]);

  const pageItems = transactionPage?.items ?? [];
  const { sort: txSort, handleSort: handleTxSort, sortedItems } = useTableSort(pageItems, {
    transactionDate: (tx) => tx.transactionDate || '',
    bankTransactionId: (tx) => tx.bankTransactionId || '',
    orderCode: (tx) => tx.orderCode || '',
    branchName: (tx) => tx.branchName || '',
    bankName: (tx) => tx.bankName || tx.gateway || '',
    accountBranchName: (tx) => tx.accountBranchName || '',
    amountIn: (tx) => tx.amountIn ?? 0,
  });

  const handleApplySearchNow = () => {
    const next = draftKeyword.trim();
    setAppliedKeyword(next);
    setPage(1);
    if (next === appliedKeyword && page === 1) {
      void fetchHistory();
    }
  };

  const handleReset = () => {
    setHistoryAccountId('');
    setDraftKeyword('');
    setAppliedKeyword('');
    setPage(1);
  };

  const renderTableBody = () => {
    if (loading) {
      return (
        <tr>
          <td colSpan={9} className="fa-table-state">
            <Loader2 className="fa-spin" size={20} /> Đang tải danh sách giao dịch...
          </td>
        </tr>
      );
    }

    if (error) {
      return (
        <tr>
          <td colSpan={9} className="fa-table-state error">
            <div className="fa-table-error-box">
              <AlertTriangle size={18} />
              <span>{error}</span>
              <button
                type="button"
                className="fa-btn-secondary fa-btn-sm"
                onClick={() => void fetchHistory()}
              >
                Thử lại
              </button>
            </div>
          </td>
        </tr>
      );
    }

    if (sortedItems.length === 0) {
      return (
        <tr>
          <td colSpan={9} className="fa-table-state">
            <div className="fa-empty-inline">
              <WalletCards size={24} />
              <span>Chưa có giao dịch chuyển khoản nào khớp bộ lọc.</span>
            </div>
          </td>
        </tr>
      );
    }

    return sortedItems.map((tx) => (
      <tr key={tx.id}>
        <td>
          <span className="fa-tx-date">{formatVnDateTime(tx.transactionDate)}</span>
        </td>
        <td>
          <span className="fa-tx-code" title={tx.bankTransactionId}>
            {tx.bankTransactionId}
          </span>
        </td>
        <td>
          {tx.orderCode ? (
            <span className="fa-order-badge" title={`Đơn hàng: ${tx.orderCode}`}>
              {tx.orderCode}
            </span>
          ) : (
            <span className="fa-muted-dash">—</span>
          )}
        </td>
        <td className="fa-cell-branch">{tx.branchName || '—'}</td>
        <td>
          <div className="fa-acc-cell">
            <div className="fa-acc-title">
              <strong>{tx.bankName || tx.gateway || 'Ngân hàng'}</strong>
              <span className="fa-acc-number">
                {tx.accountNumber ? `•••• ${tx.accountNumber.slice(-4)}` : tx.accountName || ''}
              </span>
            </div>
            {tx.accountHolderName && (
              <span className="fa-acc-holder">{tx.accountHolderName}</span>
            )}
          </div>
        </td>
        <td className="fa-cell-scope">{tx.accountBranchName || '—'}</td>
        <td>
          <div className="fa-content-cell" title={tx.transactionContent}>
            {tx.transactionContent}
          </div>
        </td>
        <td className="fa-cell-amount">
          <span className="fa-amount-cell">+{formatAccountMoney.format(tx.amountIn)}</span>
        </td>
        <td className="fa-cell-center">
          <span className="fa-status-pill">
            <CheckCircle2 size={12} /> SePay
          </span>
        </td>
      </tr>
    ));
  };

  return (
    <section className="fa-card fa-transaction-history">
      <header className="fa-history-header">
        <div className="fa-history-heading">
          <h2>Lịch sử đối soát chuyển khoản POS</h2>
          <span className="fa-branch-chip">
            <Building2 size={13} /> {activeBranchName}
          </span>
        </div>
        <button
          type="button"
          className="fa-btn-secondary"
          disabled={loading}
          onClick={() => void fetchHistory()}
          title="Tải lại danh sách giao dịch"
        >
          <RotateCcw size={14} className={loading ? 'fa-spin' : ''} /> Làm mới
        </button>
      </header>

      <div className="fa-scope-notice">
        <Info size={15} />
        <span>
          Danh sách này hiển thị giao dịch chuyển khoản vào đã đối soát với đơn hàng POS. Để xem
          toàn bộ thu/chi ngân hàng và giao dịch SePay ngoài đơn, vui lòng mở Sổ quỹ.
        </span>
        <button type="button" className="fa-btn-secondary fa-btn-sm" onClick={onNavigateCashbook}>
          <span>Mở Sổ quỹ</span>
          <ArrowUpRight size={13} />
        </button>
      </div>

      <div className="fa-history-filters">
        <div className="fa-filter-field">
          <label className="fa-filter-label" htmlFor="fa-history-keyword">
            Từ khóa:
          </label>
          <div className="fa-search-box">
            <Search size={14} className="fa-search-icon" />
            <input
              id="fa-history-keyword"
              type="text"
              className="fa-input fa-input--search"
              value={draftKeyword}
              onChange={(e) => setDraftKeyword(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleApplySearchNow();
              }}
              placeholder="Tìm mã GD, mã đơn, nội dung CK, tên tài khoản..."
            />
            {draftKeyword && (
              <button
                type="button"
                className="fa-search-clear"
                onClick={() => setDraftKeyword('')}
                aria-label="Xóa từ khóa tìm kiếm"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="fa-filter-field">
          <span className="fa-filter-label">Tài khoản:</span>
          <div className="fa-filter-control">
            <SelectDropdown
              id="fa-history-account-select"
              ariaLabel="Lọc theo tài khoản ngân hàng"
              fullWidth
              value={historyAccountId}
              options={accountFilterOptions}
              onChange={(value) => {
                setHistoryAccountId(value);
                setPage(1);
              }}
            />
          </div>
        </div>

        <div className="fa-filter-actions">
          <button type="button" className="fa-btn-primary fa-btn-sm" onClick={handleApplySearchNow}>
            <Search size={13} /> Tìm kiếm
          </button>
          <button
            type="button"
            className="fa-btn-secondary fa-btn-sm"
            disabled={!historyAccountId && !appliedKeyword && !draftKeyword}
            onClick={handleReset}
          >
            <RotateCcw size={13} /> Đặt lại
          </button>
        </div>
      </div>

      <div className="fa-table-container">
        <table className="fa-table">
          <thead>
            <tr>
              <th style={{ width: 145 }}>
                <SortableHeader
                  label="Thời gian"
                  active={txSort.key === 'transactionDate'}
                  direction={txSort.direction}
                  onClick={() => handleTxSort('transactionDate')}
                />
              </th>
              <th style={{ width: 145 }}>
                <SortableHeader
                  label="Mã GD Ngân hàng"
                  active={txSort.key === 'bankTransactionId'}
                  direction={txSort.direction}
                  onClick={() => handleTxSort('bankTransactionId')}
                />
              </th>
              <th style={{ width: 125 }}>
                <SortableHeader
                  label="Đơn hàng"
                  active={txSort.key === 'orderCode'}
                  direction={txSort.direction}
                  onClick={() => handleTxSort('orderCode')}
                />
              </th>
              <th style={{ width: 135 }}>
                <SortableHeader
                  label="Điểm bán"
                  active={txSort.key === 'branchName'}
                  direction={txSort.direction}
                  onClick={() => handleTxSort('branchName')}
                />
              </th>
              <th style={{ width: 185 }}>
                <SortableHeader
                  label="Tài khoản nhận"
                  active={txSort.key === 'bankName'}
                  direction={txSort.direction}
                  onClick={() => handleTxSort('bankName')}
                />
              </th>
              <th style={{ width: 135 }}>
                <SortableHeader
                  label="Phạm vi TK"
                  active={txSort.key === 'accountBranchName'}
                  direction={txSort.direction}
                  onClick={() => handleTxSort('accountBranchName')}
                />
              </th>
              <th>Nội dung chuyển khoản</th>
              <th style={{ width: 125, textAlign: 'right' }}>
                <SortableHeader
                  label="Số tiền vào"
                  align="right"
                  active={txSort.key === 'amountIn'}
                  direction={txSort.direction}
                  onClick={() => handleTxSort('amountIn')}
                />
              </th>
              <th style={{ width: 100, textAlign: 'center' }}>Đối soát</th>
            </tr>
          </thead>
          <tbody>{renderTableBody()}</tbody>
        </table>
      </div>

      <TablePagination
        currentPage={page}
        pageSize={pageSize}
        totalItems={transactionPage?.totalCount ?? 0}
        pageSizeOptions={[9, 18, 27, 45]}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
        itemLabel="giao dịch"
        isLoading={loading}
      />
    </section>
  );
};
