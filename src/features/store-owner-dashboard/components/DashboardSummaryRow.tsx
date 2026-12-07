import { Link } from 'react-router-dom';
import { AlertCircle, ArrowRight, Boxes, Wallet } from 'lucide-react';
import type { StoreOwnerDashboardData } from '../api/dashboardApi';
import { formatDashboardNumber, formatDashboardVnd } from '../utils/dashboardFormatters';

interface DashboardSummaryRowProps {
  finance: StoreOwnerDashboardData['finance'];
  inventory: StoreOwnerDashboardData['inventory'];
  branchName: string;
  isBranchScoped: boolean;
  onViewAllChain?: () => void;
}

/**
 * Band 1 of the Store Owner Dashboard: live fund balances (Cash Till/Safe + Bank) and inventory warnings.
 */
export function DashboardSummaryRow({
  finance,
  inventory,
  branchName,
  isBranchScoped,
  onViewAllChain,
}: DashboardSummaryRowProps) {
  const sharedBankBalance = finance.sharedBankBalance ?? 0;
  const branchBankBalance = isBranchScoped
    ? finance.bankBalance
    : Math.max(0, finance.bankBalance - sharedBankBalance);
  const showSharedBankNote = isBranchScoped && sharedBankBalance > 0;
  const sharedBankHint = `Tài khoản ngân hàng dùng chung toàn chuỗi (${formatDashboardVnd(sharedBankBalance)}) chỉ cộng khi xem Toàn bộ chi nhánh.`;

  return (
    <div className="owner-dash-summary-grid">
      <section className="owner-dash-summary-card" aria-label="Tồn quỹ hiện tại">
        <div className="owner-dash-summary-head">
          <div className="owner-dash-summary-title">
            <span className="owner-dash-kpi-icon">
              <Wallet size={17} />
            </span>
            <h2>Tồn quỹ hiện tại</h2>
          </div>
          <Link to="/store-owner/cashbook">
            Mở sổ quỹ
            <ArrowRight size={14} />
          </Link>
        </div>

        <div className="owner-dash-summary-metrics">
          <div className="owner-dash-summary-metric is-primary">
            <span>Tổng tồn quỹ</span>
            <strong>{formatDashboardVnd(finance.totalFundBalance)}</strong>
          </div>

          <div className="owner-dash-summary-metric">
            <span>Tiền mặt</span>
            <strong>{formatDashboardVnd(finance.cashBalance)}</strong>
            <div className="owner-dash-cash-split">
              <span>Két quầy: {formatDashboardVnd(finance.tillBalance ?? 0)}</span>
              <span>Két sắt: {formatDashboardVnd(finance.safeBalance ?? 0)}</span>
            </div>
          </div>

          <div className="owner-dash-summary-metric">
            <span className="owner-dash-bank-label-row">
              <span>Ngân hàng</span>
              {showSharedBankNote && (
                <span
                  className="owner-dash-shared-bank-icon"
                  title={sharedBankHint}
                  aria-label={sharedBankHint}
                >
                  <AlertCircle size={13} />
                </span>
              )}
            </span>
            {isBranchScoped ? (
              <div className="owner-dash-cash-split">
                <span>
                  Riêng CN: <strong>{formatDashboardVnd(branchBankBalance)}</strong>
                </span>
                <span>Dùng chung chuỗi: {formatDashboardVnd(sharedBankBalance)}</span>
              </div>
            ) : (
              <>
                <strong>{formatDashboardVnd(finance.bankBalance)}</strong>
                <div className="owner-dash-cash-split">
                  <span>Riêng CN: {formatDashboardVnd(branchBankBalance)}</span>
                  <span>Dùng chung chuỗi: {formatDashboardVnd(sharedBankBalance)}</span>
                </div>
              </>
            )}
          </div>
        </div>

        {showSharedBankNote && (
          <div className="owner-dash-shared-bank-note" role="note">
            <AlertCircle size={14} />
            <span className="owner-dash-shared-bank-text">
              Đang xem riêng <strong>{branchName}</strong>. Tài khoản ngân hàng dùng chung toàn chuỗi chỉ cộng khi xem{' '}
              <strong>Toàn bộ chi nhánh</strong>.
            </span>
            {onViewAllChain && (
              <button
                type="button"
                className="owner-dash-shared-bank-btn"
                onClick={onViewAllChain}
              >
                Xem toàn chuỗi
              </button>
            )}
          </div>
        )}
      </section>

      <section className="owner-dash-summary-card" aria-label="Tồn kho và hạn dùng">
        <div className="owner-dash-summary-head">
          <div className="owner-dash-summary-title">
            <span className="owner-dash-kpi-icon">
              <Boxes size={17} />
            </span>
            <h2>Tồn kho và hạn dùng</h2>
          </div>
          <Link to="/store-owner/inventory">
            Xem kho
            <ArrowRight size={14} />
          </Link>
        </div>

        <div className="owner-dash-summary-metrics">
          <Link
            to="/store-owner/inventory"
            className={`owner-dash-summary-metric is-link${inventory.lowStockCount > 0 ? ' is-warn' : ''}`}
          >
            <span>Tồn thấp</span>
            <strong>{formatDashboardNumber(inventory.lowStockCount)}</strong>
          </Link>
          <Link
            to="/store-owner/inventory"
            className={`owner-dash-summary-metric is-link${inventory.outOfStockCount > 0 ? ' is-danger' : ''}`}
          >
            <span>Hết hàng</span>
            <strong>{formatDashboardNumber(inventory.outOfStockCount)}</strong>
          </Link>
          <Link
            to="/store-owner/batches"
            className={`owner-dash-summary-metric is-link${inventory.expiryWarningCount > 0 ? ' is-warn' : ''}`}
          >
            <span>Cận hạn</span>
            <strong>{formatDashboardNumber(inventory.expiryWarningCount)}</strong>
          </Link>
        </div>
      </section>
    </div>
  );
}
