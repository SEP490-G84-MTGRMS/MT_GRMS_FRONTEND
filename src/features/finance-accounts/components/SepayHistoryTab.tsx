import { useCallback, useEffect, useMemo, useState, type FC } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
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
import { SortableHeader, TablePagination, useTableSort } from '../../../components/common';
import { formatAccountMoney, formatVnDateTime } from '../utils/financeAccountHelpers';

interface SepayHistoryTabProps {
  activeBranchId: string;
  activeBranchName: string;
  banks: FinanceAccountItem[];
  branches: BranchItemResponse[];
}

/**
 * Tab Lịch sử chuyển khoản SePay & VietQR:
 * tự quản lý bộ lọc tài khoản ngân hàng, tìm kiếm mã GD/đơn hàng, sắp xếp cột và phân trang.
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
  const [pageSize, setPageSize] = useState(9);
  const [transactionPage, setTransactionPage] = useState<SepayTransactionPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Đặt lại bộ lọc tài khoản khi đổi chi nhánh trên thanh topbar
  useEffect(() => {
    setHistoryAccountId('');
    setPage(1);
  }, [activeBranchId]);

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
      setError('Không tải được lịch sử chuyển khoản SePay.');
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
    bankTransactionId: (tx) => tx.bankTransactionId || '',
    orderCode: (tx) => tx.orderCode || '',
    branchName: (tx) => tx.branchName || '',
    bankName: (tx) => tx.bankName || tx.gateway || '',
    accountBranchName: (tx) => tx.accountBranchName || '',
    amountIn: (tx) => tx.amountIn ?? 0,
  });

  return (
    <section className="fa-card fa-transaction-history">
      <header className="fa-history-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h2>Lịch sử chuyển khoản SePay &amp; VietQR</h2>
          <span className="fa-branch-chip">
            <Building2 size={13} /> {activeBranchName}
          </span>
        </div>
        <button
          type="button"
          className="fa-refresh-btn"
          onClick={() => void fetchHistory()}
          title="Tải lại giao dịch"
        >
          <RotateCcw size={15} /> Làm mới
        </button>
      </header>

      <div className="so-list-filter" style={{ margin: '0 0 12px 0' }}>
        <div className="so-list-filter-row">
          <div className="so-list-filter-field">
            <label className="so-list-filter-label">Mã GD / Đơn hàng:</label>
            <div style={{ position: 'relative', flex: '1 1 0%', minWidth: 0 }}>
              <input
                type="text"
                value={draftSearchTerm}
                onChange={(e) => setDraftSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setSearchTerm(draftSearchTerm);
                    setPage(1);
                  }
                }}
                placeholder="Tìm mã GD, mã đơn, nội dung CK..."
                className="so-list-filter-input"
                style={{
                  width: '100%',
                  minWidth: 0,
                  boxSizing: 'border-box',
                  paddingLeft: 28,
                  paddingRight: draftSearchTerm ? 26 : 10,
                }}
              />
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 9,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: '#94a3b8',
                }}
              />
              {draftSearchTerm && (
                <button
                  type="button"
                  onClick={() => setDraftSearchTerm('')}
                  style={{
                    position: 'absolute',
                    right: 6,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    border: 'none',
                    background: 'transparent',
                    cursor: 'pointer',
                    color: '#94a3b8',
                    display: 'flex',
                    padding: 2,
                  }}
                  title="Xóa tìm kiếm"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          <div className="so-list-filter-field">
            <label className="so-list-filter-label">Tài khoản:</label>
            <select
              className={`so-list-filter-select ${
                historyAccountId ? 'so-list-filter-select--active' : ''
              }`}
              style={{
                flex: '1 1 0%',
                minWidth: 0,
                width: '100%',
                maxWidth: '100%',
                boxSizing: 'border-box',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
              value={historyAccountId}
              onChange={(e) => {
                setHistoryAccountId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">
                {activeBranchId
                  ? `-- Toàn bộ tài khoản của ${activeBranchName} (${visibleBankCount} TK) --`
                  : `-- Toàn bộ tài khoản ngân hàng (${banks.length} TK) --`}
              </option>
              {groupedBankAccounts.map(({ groupName, items }) => (
                <optgroup key={groupName} label={`Chi nhánh: ${groupName}`}>
                  {items.map((bank) => (
                    <option key={bank.id} value={bank.id}>
                      {bank.accountName} · {bank.maskedAccountNumber || bank.bankName} (TK:{' '}
                      {bank.branchName || 'Toàn hệ thống'})
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="so-list-filter-actions" style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="so-list-filter-search"
              onClick={() => {
                setSearchTerm(draftSearchTerm);
                setPage(1);
                void fetchHistory();
              }}
            >
              <Search size={13} /> Tìm kiếm
            </button>
            <button
              type="button"
              className="so-list-filter-reset"
              disabled={!historyAccountId && !searchTerm && !draftSearchTerm}
              onClick={() => {
                setHistoryAccountId('');
                setDraftSearchTerm('');
                setSearchTerm('');
                setPage(1);
              }}
            >
              <RotateCcw size={13} /> Đặt lại
            </button>
          </div>
        </div>
      </div>

      <div className="fa-table-container">
        <table className="fa-table">
          <thead>
            <tr>
              <th style={{ width: 140 }}>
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
                  label="Chi nhánh TK"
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
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={9} className="fa-table-state">
                  <Loader2 className="spin" size={20} /> Đang tải danh sách giao dịch...
                </td>
              </tr>
            ) : error ? (
              <tr>
                <td colSpan={9} className="fa-table-state error">
                  <AlertTriangle size={18} /> {error}
                </td>
              </tr>
            ) : sortedItems.length > 0 ? (
              sortedItems.map((tx) => (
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
                  <td style={{ fontSize: 12.5, color: '#334155', fontWeight: 500 }}>
                    {tx.branchName || 'Toàn hệ thống'}
                  </td>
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
                  <td style={{ fontSize: 12.5, color: '#475569' }}>
                    {tx.accountBranchName || 'Toàn hệ thống'}
                  </td>
                  <td>
                    <div className="fa-content-cell" title={tx.transactionContent}>
                      {tx.transactionContent}
                    </div>
                  </td>
                  <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono, monospace)' }}>
                    <span className="fa-amount-cell">+{formatAccountMoney.format(tx.amountIn)}</span>
                  </td>
                  <td style={{ textAlign: 'center' }}>
                    <span className="fa-status-pill">
                      <CheckCircle2 size={12} /> SePay
                    </span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={9} className="fa-table-state">
                  <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                    <WalletCards size={24} style={{ margin: 0 }} />
                    <span>Chưa có giao dịch SePay nào cho bộ lọc này.</span>
                  </div>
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
