import { useCallback, useEffect, useMemo, useState, type FC } from 'react';
import { Loader2, RefreshCw, RotateCcw, Search, X } from 'lucide-react';
import {
  financeAccountsApi,
  type FinanceAccountItem,
  type SepayTransactionPage,
} from '../api/financeAccountsApi';
import type { BranchItemResponse } from '../../../pages/store/api/branchManagementApi';
import { SortableHeader, TablePagination, useTableSort } from '../../../components/common';
import { formatAccountMoney, splitVnDateTime } from '../utils/financeAccountHelpers';

interface SepayHistoryTabProps {
  activeBranchId: string;
  activeBranchName: string;
  banks: FinanceAccountItem[];
  branches: BranchItemResponse[];
}

/**
 * Tab Lịch sử chuyển khoản SePay & VietQR:
 * 5 cột cô đọng, vừa khung màn hình không tràn ngang, đầy đủ lọc, sắp xếp và phân trang.
 */
export const SepayHistoryTab: FC<SepayHistoryTabProps> = ({
  activeBranchId,
  activeBranchName,
  banks,
  branches,
}) => {
  const [historyAccountId, setHistoryAccountId] = useState('');
  const [draftSearchTerm, setDraftSearchTerm] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [transactionPage, setTransactionPage] = useState<SepayTransactionPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setHistoryAccountId('');
    setPage(1);
  }, [activeBranchId]);

  /** Gọi API tải danh sách giao dịch chuyển khoản theo chi nhánh, tài khoản và trang hiện tại. */
  const fetchHistory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await financeAccountsApi.getSepayTransactions({
        branchId: activeBranchId || undefined,
        financeAccountId: historyAccountId || undefined,
        page,
        pageSize,
      });
      setTransactionPage(result);
    } catch {
      setTransactionPage(null);
      setError('Không tải được lịch sử chuyển khoản.');
    } finally {
      setLoading(false);
    }
  }, [activeBranchId, historyAccountId, page, pageSize]);

  useEffect(() => {
    void fetchHistory();
  }, [fetchHistory]);

  const groupedBankAccounts = useMemo(() => {
    const visibleBanks = activeBranchId
      ? banks.filter((b) => !b.branchId || b.branchId === activeBranchId)
      : banks;

    const groups: { groupName: string; items: FinanceAccountItem[] }[] = [];
    const systemBanks = visibleBanks.filter((b) => !b.branchId);
    if (systemBanks.length > 0) {
      groups.push({ groupName: 'Toàn hệ thống', items: systemBanks });
    }

    branches.forEach((branch) => {
      const branchBanks = visibleBanks.filter((b) => b.branchId === branch.id);
      if (branchBanks.length > 0) {
        groups.push({ groupName: branch.name, items: branchBanks });
      }
    });

    return groups;
  }, [banks, branches, activeBranchId]);

  const visibleBankCount = useMemo(
    () => groupedBankAccounts.reduce((sum, group) => sum + group.items.length, 0),
    [groupedBankAccounts]
  );

  // Lọc cục bộ trên trang hiện tại theo mã GD, mã đơn hàng, nội dung chuyển khoản, chi nhánh và tên TK
  const filteredItems = useMemo(() => {
    const items = transactionPage?.items ?? [];
    const keyword = searchTerm.trim().toLowerCase();
    if (!keyword) return items;

    return items.filter(
      (tx) =>
        (tx.bankTransactionId || '').toLowerCase().includes(keyword) ||
        (tx.orderCode || '').toLowerCase().includes(keyword) ||
        (tx.transactionContent || '').toLowerCase().includes(keyword) ||
        (tx.branchName || '').toLowerCase().includes(keyword) ||
        (tx.accountName || '').toLowerCase().includes(keyword)
    );
  }, [transactionPage, searchTerm]);

  const { sort: txSort, handleSort: handleTxSort, sortedItems } = useTableSort(filteredItems, {
    transactionDate: (tx) => tx.transactionDate || '',
    orderCode: (tx) => tx.orderCode || tx.bankTransactionId || '',
    bankName: (tx) => tx.bankName || tx.gateway || '',
    branchName: (tx) => tx.branchName || '',
    amountIn: (tx) => tx.amountIn ?? 0,
  });

  /** Áp dụng từ khóa tìm kiếm (lọc trực tiếp trên trang hiện tại, không gọi lặp API). */
  const applySearch = () => {
    setSearchTerm(draftSearchTerm);
  };

  /** Đặt lại toàn bộ bộ lọc lịch sử chuyển khoản về mặc định. */
  const resetFilters = () => {
    setHistoryAccountId('');
    setDraftSearchTerm('');
    setSearchTerm('');
    setPage(1);
  };

  return (
    <section className="fa-card">
      <header className="fa-card-toolbar">
        <div>
          <h2>Lịch sử chuyển khoản</h2>
          <p>Phạm vi: {activeBranchName}</p>
        </div>
        <button
          type="button"
          className="fa-act-btn"
          onClick={() => void fetchHistory()}
          disabled={loading}
        >
          <RefreshCw size={13} className={loading ? 'fa-spin' : ''} />
          <span>Làm mới</span>
        </button>
      </header>

      <div className="fa-history-filter">
        <div className="fa-search-wrap">
          <Search size={14} className="fa-search-icon" />
          <input
            type="text"
            value={draftSearchTerm}
            onChange={(e) => setDraftSearchTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') applySearch();
            }}
            placeholder="Tìm mã đơn, mã giao dịch, nội dung chuyển khoản..."
            className="fa-filter-input"
          />
          {draftSearchTerm && (
            <button
              type="button"
              className="fa-search-clear"
              onClick={() => setDraftSearchTerm('')}
              aria-label="Xóa từ khóa"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <select
          aria-label="Lọc theo tài khoản ngân hàng"
          className={`fa-filter-select ${historyAccountId ? 'is-active' : ''}`}
          value={historyAccountId}
          onChange={(e) => {
            setHistoryAccountId(e.target.value);
            setPage(1);
          }}
        >
          <option value="">Tất cả tài khoản ({visibleBankCount})</option>
          {groupedBankAccounts.map(({ groupName, items }) => (
            <optgroup key={groupName} label={groupName}>
              {items.map((bank) => (
                <option key={bank.id} value={bank.id}>
                  {bank.accountName} · {bank.maskedAccountNumber || bank.bankName}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        <div className="fa-filter-actions">
          <button type="button" className="so-list-filter-search" onClick={applySearch}>
            <Search size={13} /> Tìm kiếm
          </button>
          <button
            type="button"
            className="so-list-filter-reset"
            disabled={!historyAccountId && !searchTerm && !draftSearchTerm}
            onClick={resetFilters}
          >
            <RotateCcw size={13} /> Đặt lại
          </button>
        </div>
      </div>

      <div className="fa-table-wrap">
        <table className="fa-data-table">
          <thead>
            <tr>
              <th style={{ width: 118 }}>
                <SortableHeader
                  label="Thời gian"
                  active={txSort.key === 'transactionDate'}
                  direction={txSort.direction}
                  onClick={() => handleTxSort('transactionDate')}
                />
              </th>
              <th style={{ width: 195 }}>
                <SortableHeader
                  label="Đơn hàng & Mã GD"
                  active={txSort.key === 'orderCode'}
                  direction={txSort.direction}
                  onClick={() => handleTxSort('orderCode')}
                />
              </th>
              <th style={{ width: 190 }}>
                <SortableHeader
                  label="Tài khoản nhận"
                  active={txSort.key === 'bankName'}
                  direction={txSort.direction}
                  onClick={() => handleTxSort('bankName')}
                />
              </th>
              <th>
                <SortableHeader
                  label="Nội dung & Điểm bán"
                  active={txSort.key === 'branchName'}
                  direction={txSort.direction}
                  onClick={() => handleTxSort('branchName')}
                />
              </th>
              <th style={{ width: 135 }} className="fa-th-right">
                <SortableHeader
                  label="Số tiền vào"
                  align="right"
                  active={txSort.key === 'amountIn'}
                  direction={txSort.direction}
                  onClick={() => handleTxSort('amountIn')}
                />
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={5} className="fa-table-state">
                  <Loader2 className="fa-spin" size={16} /> Đang tải lịch sử giao dịch...
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={5} className="fa-table-state error">
                  {error}
                </td>
              </tr>
            ) : sortedItems.length > 0 ? (
              sortedItems.map((tx) => {
                const { date, time } = splitVnDateTime(tx.transactionDate);
                const saleBranch = tx.branchName || 'Toàn hệ thống';
                // Chỉ hiển thị thêm tên chi nhánh của tài khoản nhận khi khác chi nhánh bán hàng
                const accountBranchDiff =
                  tx.accountBranchName && tx.accountBranchName !== saleBranch
                    ? ` · TK: ${tx.accountBranchName}`
                    : '';
                const maskedNum = tx.accountNumber
                  ? `•••• ${tx.accountNumber.slice(-4)}`
                  : tx.accountName || '';

                return (
                  <tr key={tx.id}>
                    <td>
                      <div className="fa-tx-date">{date}</div>
                      {time && <div className="fa-cell-sub">{time}</div>}
                    </td>
                    <td>
                      <div className={tx.orderCode ? 'fa-order-code' : 'fa-cell-sub'}>
                        {tx.orderCode || 'Chưa gắn đơn'}
                      </div>
                      <div className="fa-cell-sub fa-mono" title={tx.bankTransactionId}>
                        GD: {tx.bankTransactionId}
                      </div>
                    </td>
                    <td>
                      <div className="fa-account-name">
                        {tx.bankName || tx.gateway || 'Ngân hàng'}
                        {maskedNum && <span className="fa-acc-tail"> {maskedNum}</span>}
                      </div>
                      {tx.accountHolderName && (
                        <div className="fa-cell-sub">{tx.accountHolderName}</div>
                      )}
                    </td>
                    <td>
                      <div className="fa-tx-content" title={tx.transactionContent}>
                        {tx.transactionContent || '—'}
                      </div>
                      <div className="fa-cell-sub">
                        {saleBranch}
                        {accountBranchDiff}
                      </div>
                    </td>
                    <td className="fa-td-right">
                      <div className="fa-amount-in">
                        +{formatAccountMoney.format(tx.amountIn)}
                      </div>
                      <div className="fa-cell-sub">
                        {tx.verifiedBySepayApi ? 'SePay tự động' : 'VietQR'}
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={5} className="fa-table-state">
                  Chưa có giao dịch chuyển khoản nào phù hợp.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        currentPage={page}
        pageSize={pageSize}
        totalItems={searchTerm.trim() ? filteredItems.length : transactionPage?.totalCount ?? 0}
        pageSizeOptions={[10, 20, 50]}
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
