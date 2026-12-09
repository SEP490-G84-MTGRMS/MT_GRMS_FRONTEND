import { useState } from 'react';
import { AlertCircle, ChevronDown, ChevronRight } from 'lucide-react';
import type { StoreOwnerDashboardData } from '../api/dashboardApi';
import { formatDashboardVnd } from '../utils/dashboardFormatters';

interface DashboardPnlCardProps {
  finance: StoreOwnerDashboardData['finance'];
}

const formatDeduction = (value: number) => {
  if (value > 0) {
    return `−${formatDashboardVnd(value)}`;
  }
  if (value < 0) {
    return `+${formatDashboardVnd(Math.abs(value))}`;
  }
  return formatDashboardVnd(0);
};

/**
 * Compact KiotViet-style 8-line P&L statement integrated directly into the Store Owner Dashboard.
 */
export function DashboardPnlCard({ finance }: DashboardPnlCardProps) {
  const [showDeductions, setShowDeductions] = useState(false);
  const [showExpenses, setShowExpenses] = useState(false);

  const hasDeductionDetail = finance.discountAmount > 0 || finance.returnAmount > 0;
  const hasExpenseDetail = finance.expenseBreakdown.length > 0;

  return (
    <section className="owner-dash-card owner-dash-pnl-card" id="pnl">
      <div className="owner-dash-section-heading">
        <h2>Kết quả kinh doanh</h2>
      </div>

      <table className="owner-dash-pnl-table" aria-label="Báo cáo kết quả hoạt động kinh doanh">
        <colgroup>
          <col />
          <col style={{ width: '156px' }} />
        </colgroup>
        <tbody>
          <tr>
            <td>(1) Doanh thu bán hàng</td>
            <td className="num">{formatDashboardVnd(finance.grossSales)}</td>
          </tr>

          <tr>
            <td>
              {hasDeductionDetail ? (
                <button
                  type="button"
                  className="owner-dash-pnl-toggle"
                  onClick={() => setShowDeductions((v) => !v)}
                  aria-expanded={showDeductions}
                >
                  {showDeductions ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  <span>(2) Giảm trừ doanh thu</span>
                </button>
              ) : (
                '(2) Giảm trừ doanh thu'
              )}
            </td>
            <td className="num muted">{formatDeduction(finance.revenueDeductions)}</td>
          </tr>

          {showDeductions && hasDeductionDetail && (
            <>
              <tr className="owner-dash-pnl-sub">
                <td>2.1 Chiết khấu hóa đơn</td>
                <td className="num muted">{formatDeduction(finance.discountAmount)}</td>
              </tr>
              <tr className="owner-dash-pnl-sub">
                <td>2.2 Hàng bán bị trả lại</td>
                <td className="num muted">{formatDeduction(finance.returnAmount)}</td>
              </tr>
            </>
          )}

          <tr className="owner-dash-pnl-subtotal">
            <td>(3) Doanh thu thuần</td>
            <td className="num">{formatDashboardVnd(finance.netRevenue)}</td>
          </tr>

          <tr>
            <td>(4) Giá vốn hàng bán</td>
            <td className="num muted">{formatDeduction(finance.cogs)}</td>
          </tr>

          <tr className="owner-dash-pnl-subtotal">
            <td>(5) Lợi nhuận gộp</td>
            <td className="num">{formatDashboardVnd(finance.grossProfit)}</td>
          </tr>

          <tr>
            <td>
              {hasExpenseDetail ? (
                <button
                  type="button"
                  className="owner-dash-pnl-toggle"
                  onClick={() => setShowExpenses((v) => !v)}
                  aria-expanded={showExpenses}
                >
                  {showExpenses ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  <span>(6) Chi phí vận hành</span>
                </button>
              ) : (
                '(6) Chi phí vận hành'
              )}
            </td>
            <td className="num muted">{formatDeduction(finance.operatingExpenses)}</td>
          </tr>

          {showExpenses &&
            finance.expenseBreakdown.map((item) => (
              <tr key={item.label} className="owner-dash-pnl-sub">
                <td>{item.label}</td>
                <td className="num muted">{formatDeduction(item.amount)}</td>
              </tr>
            ))}

          <tr>
            <td>(7) Thu nhập khác</td>
            <td className="num">
              {finance.otherIncome > 0 ? `+${formatDashboardVnd(finance.otherIncome)}` : formatDashboardVnd(0)}
            </td>
          </tr>

          <tr className={`owner-dash-pnl-total${finance.netProfit < 0 ? ' is-negative' : ''}`}>
            <td>(8) Lợi nhuận thuần (trước thuế HKD)</td>
            <td className="num">{formatDashboardVnd(finance.netProfit)}</td>
          </tr>
        </tbody>
      </table>

      {finance.cogsWarningNotice && (
        <div className="owner-dash-note" role="status">
          <AlertCircle size={15} aria-hidden="true" />
          <span>{finance.cogsWarningNotice}</span>
        </div>
      )}
    </section>
  );
}
