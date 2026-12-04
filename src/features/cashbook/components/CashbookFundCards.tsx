import type { FC } from 'react';
import { Info } from 'lucide-react';
import type { CashbookSummaryKPI } from '../types/cashbook.types';

export type CashbookFundTab = 'ALL' | 'TILL' | 'SAFE' | 'BANK';

interface CashbookFundCardsProps {
  summary: CashbookSummaryKPI;
  activeFund: CashbookFundTab;
  isLoading: boolean;
  loadError: string;
}

function formatVnd(value: number): string {
  return `${Math.round(value).toLocaleString('vi-VN')} đ`;
}

/**
 * Khối 4 thẻ KPI tổng hợp đầu trang Sổ quỹ thu chi:
 * Quỹ đầu kỳ | Tổng thu trong kỳ | Tổng chi trong kỳ | Tồn quỹ cuối kỳ.
 */
export const CashbookFundCards: FC<CashbookFundCardsProps> = ({
  summary,
  activeFund,
  isLoading,
  loadError,
}) => {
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
  );
};
