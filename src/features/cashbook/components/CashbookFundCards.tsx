import type { FC } from 'react';
import type { CashAccount, CashbookSummaryKPI, FundFilter } from '../types/cashbook.types';

interface CashbookFundCardsProps {
  accounts: CashAccount[];
  summary: CashbookSummaryKPI;
  activeFundTab: FundFilter;
  selectedAccountId?: string;
  onChangeFundTab: (tab: FundFilter) => void;
  onSelectAccount: (accountId?: string) => void;
}

function formatMoney(value: number): string {
  return `${Math.round(value).toLocaleString('vi-VN')} đ`;
}

/**
 * Khối tổng quan quỹ & KPI Sổ quỹ gồm 3 lớp:
 * 1. Tab phân loại quỹ kiểu KiotViet (Tổng quỹ | Tiền mặt | Ngân hàng).
 * 2. 4 thẻ KPI (Quỹ đầu kỳ, Tổng thu, Tổng chi, Tồn cuối kỳ) đồng bộ từ Backend.
 * 3. Thẻ số dư từng két (Két sắt Safe, Két quầy Till và Ngân hàng Bank) để bấm lọc nhanh.
 */
export const CashbookFundCards: FC<CashbookFundCardsProps> = ({
  accounts,
  summary,
  activeFundTab,
  selectedAccountId,
  onChangeFundTab,
  onSelectAccount,
}) => {
  const visibleAccounts = accounts.filter((acc) => {
    if (activeFundTab === 'CASH') return acc.accountType === 'CASH';
    if (activeFundTab === 'TILL') return acc.accountType === 'CASH' && !acc.isSafeDeposit;
    if (activeFundTab === 'SAFE') return acc.accountType === 'CASH' && Boolean(acc.isSafeDeposit);
    if (activeFundTab === 'BANK') return acc.accountType === 'BANK';
    return true;
  });

  const tabs: { key: FundFilter; label: string }[] = [
    { key: 'ALL', label: 'Tổng quỹ' },
    { key: 'CASH', label: 'Tiền mặt (Két sắt & Két quầy)' },
    { key: 'BANK', label: 'Ngân hàng' },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div className="cb2-fund-tabs" role="tablist" aria-label="Phân loại sổ quỹ">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeFundTab === tab.key}
              className={`cb2-fund-tab${
                activeFundTab === tab.key ? ' cb2-fund-tab--active' : ''
              }`}
              onClick={() => onChangeFundTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {selectedAccountId && selectedAccountId !== 'ALL' && (
          <button
            type="button"
            className="kv-btn kv-btn--secondary"
            style={{ padding: '6px 12px', fontSize: 12 }}
            onClick={() => onSelectAccount(undefined)}
          >
            Bỏ lọc theo tài khoản
          </button>
        )}
      </div>

      {/* 4 chỉ số tổng hợp đầu trang (đã đối trừ chuyển quỹ nội bộ) */}
      <div className="cb2-kpi-grid">
        <div className="cb2-kpi-card">
          <div className="cb2-kpi-label">Quỹ đầu kỳ</div>
          <div className="cb2-kpi-value">{formatMoney(summary.totalOpeningBalance)}</div>
        </div>
        <div className="cb2-kpi-card">
          <div className="cb2-kpi-label">Tổng thu trong kỳ</div>
          <div className="cb2-kpi-value cb2-kpi-value--in">
            +{formatMoney(summary.totalReceipts)}
          </div>
        </div>
        <div className="cb2-kpi-card">
          <div className="cb2-kpi-label">Tổng chi trong kỳ</div>
          <div className="cb2-kpi-value cb2-kpi-value--out">
            -{formatMoney(summary.totalPayments)}
          </div>
        </div>
        <div className="cb2-kpi-card">
          <div className="cb2-kpi-label">Tồn quỹ cuối kỳ</div>
          <div className="cb2-kpi-value cb2-kpi-value--closing">
            {formatMoney(summary.totalClosingBalance)}
          </div>
        </div>
      </div>

      {/* Danh sách thẻ két & tài khoản quỹ chi nhánh */}
      {visibleAccounts.length > 0 && (
        <div className="cb2-drawer-grid">
          {visibleAccounts.map((acc) => {
            const isSelected = selectedAccountId === acc.id;
            const roleLabel =
              acc.accountType === 'BANK'
                ? 'Ngân hàng'
                : acc.isSafeDeposit
                ? 'Két sắt (Chủ)'
                : 'Két quầy (POS)';
            const badgeClass =
              acc.accountType === 'BANK'
                ? 'cb2-badge cb2-badge--bank'
                : acc.isSafeDeposit
                ? 'cb2-badge cb2-badge--safe'
                : 'cb2-badge cb2-badge--till';

            return (
              <button
                key={acc.id}
                type="button"
                className={`cb2-drawer-card${isSelected ? ' cb2-drawer-card--selected' : ''}`}
                style={{ textAlign: 'left' }}
                onClick={() => onSelectAccount(isSelected ? undefined : acc.id)}
              >
                <div className="cb2-drawer-head">
                  <span style={{ fontWeight: 700, fontSize: 14, color: '#0f172a' }}>
                    {acc.accountName}
                  </span>
                  <span className={badgeClass}>{roleLabel}</span>
                </div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  {acc.branchName || 'Dùng chung'}
                  {acc.accountNumber ? ` • ${acc.accountNumber}` : ''}
                </div>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#0f766e', fontVariantNumeric: 'tabular-nums' }}>
                  {formatMoney(acc.currentBalance)}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
