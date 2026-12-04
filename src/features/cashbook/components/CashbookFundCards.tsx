import type { FC } from 'react';
import { Wallet, Banknote, Landmark, ShieldCheck, Info } from 'lucide-react';
import type { CashAccount, CashbookSummaryKPI } from '../types/cashbook.types';

export type CashbookFundTab = 'ALL' | 'TILL' | 'SAFE' | 'BANK';

interface CashbookFundCardsProps {
  accounts: CashAccount[];
  summary: CashbookSummaryKPI;
  activeFund: CashbookFundTab;
  isLoading: boolean;
  loadError: string;
  onSelectFund: (fund: CashbookFundTab) => void;
}

function formatVnd(value: number): string {
  return `${Math.round(value).toLocaleString('vi-VN')} đ`;
}

/**
 * Khối tổng quan quỹ & 4 chỉ số đầu trang Sổ quỹ chuẩn theo thiết kế:
 * - Hàng 1: 4 thẻ chọn loại quỹ (Tổng quỹ | Két quầy | Két sắt chi nhánh | Ngân hàng) kèm số dư cộng gộp theo loại.
 * - Hàng 2: 4 thẻ KPI trong kỳ (Quỹ đầu kỳ | Tổng thu trong kỳ | Tổng chi trong kỳ | Tồn quỹ cuối kỳ).
 * Không lặp lại danh sách thẻ chi tiết từng tài khoản ở phía dưới để giữ giao diện gọn, dễ quan sát.
 */
export const CashbookFundCards: FC<CashbookFundCardsProps> = ({
  accounts,
  summary,
  activeFund,
  isLoading,
  loadError,
  onSelectFund,
}) => {
  const fundDefinitions = [
    { type: 'ALL' as const, label: 'Tổng quỹ', description: 'Tất cả dòng tiền', icon: Wallet },
    {
      type: 'TILL' as const,
      label: 'Két quầy',
      description: 'Thu chi theo ca nhân viên',
      icon: Banknote,
    },
    {
      type: 'SAFE' as const,
      label: 'Két sắt chi nhánh',
      description: 'Chủ cửa hàng quản lý',
      icon: ShieldCheck,
    },
    {
      type: 'BANK' as const,
      label: 'Ngân hàng',
      description: 'Tài khoản thanh toán',
      icon: Landmark,
    },
  ];

  const kpiItems = [
    {
      label: 'Quỹ đầu kỳ',
      value: formatVnd(summary.totalOpeningBalance),
      color: '#334155',
      note: null,
    },
    {
      label: 'Tổng thu trong kỳ',
      value: `+${formatVnd(summary.totalReceipts)}`,
      color: '#0369a1',
      note:
        activeFund === 'ALL'
          ? 'Đã đối trừ các cặp chuyển nội bộ trong phạm vi đang xem'
          : null,
    },
    {
      label: 'Tổng chi trong kỳ',
      value: `−${formatVnd(summary.totalPayments)}`,
      color: '#dc2626',
      note: null,
    },
    {
      label: 'Tồn quỹ cuối kỳ',
      value: formatVnd(summary.totalClosingBalance),
      color: '#0f766e',
      note: '= Đầu kỳ + Thu − Chi',
    },
  ];

  return (
    <>
      <div className="cb-fund-selector" role="group" aria-label="Chọn quỹ xem sổ">
        {fundDefinitions.map(({ type, label, description, icon: Icon }) => {
          const balance = accounts
            .filter((account) => {
              if (type === 'ALL') return true;
              if (type === 'BANK') return account.accountType === 'BANK';
              return (
                account.accountType === 'CASH' &&
                (type === 'SAFE' ? Boolean(account.isSafeDeposit) : !account.isSafeDeposit)
              );
            })
            .reduce((sum, account) => sum + account.currentBalance, 0);

          return (
            <button
              type="button"
              key={type}
              aria-pressed={activeFund === type}
              aria-labelledby={`cashbook-fund-name-${type}`}
              aria-describedby={`cashbook-fund-balance-${type}`}
              className="cb-fund-card"
              onClick={() => onSelectFund(type)}
            >
              <span className="cb-fund-icon">
                <Icon size={18} />
              </span>
              <span>
                <strong id={`cashbook-fund-name-${type}`}>{label}</strong>
                <small>{description}</small>
              </span>
              <b id={`cashbook-fund-balance-${type}`} title="Số dư hiện tại">
                {loadError || isLoading ? '—' : formatVnd(balance)}
              </b>
            </button>
          );
        })}
      </div>

      <div className="cb-period-balances">
        {kpiItems.map((item) => (
          <div key={item.label} className="cb-kpi-card">
            <div className="cb-kpi-label">
              <span>{item.label}</span>
              {item.note && (
                <span title={item.note} style={{ display: 'inline-flex', color: '#94a3b8' }}>
                  <Info size={12} />
                </span>
              )}
            </div>
            <div className="cb-kpi-value" style={{ color: item.color }}>
              {loadError || isLoading ? '—' : item.value}
            </div>
          </div>
        ))}
      </div>
    </>
  );
};
