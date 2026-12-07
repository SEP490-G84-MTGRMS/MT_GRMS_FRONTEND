import { useEffect, useState } from 'react';
import axios from 'axios';
import { Link, useLocation } from 'react-router-dom';
import { RefreshCw, Store } from 'lucide-react';
import { useAuthStore } from '../../../stores/useAuthStore';
import { useActiveBranchStore } from '../../../stores/useActiveBranchStore';
import { useBranchScope } from '../../../hooks/useBranchScope';
import {
  getStoreOwnerDashboard,
  type DashboardPeriod,
  type StoreOwnerDashboardData,
} from '../api/dashboardApi';
import { DashboardSummaryRow } from '../components/DashboardSummaryRow';
import { DashboardRevenueChartCard } from '../components/DashboardRevenueChartCard';
import { DashboardPnlCard } from '../components/DashboardPnlCard';
import { DashboardTopProductsCard } from '../components/DashboardTopProductsCard';
import './storeOwnerDashboard.css';

const periods: { value: DashboardPeriod; label: string }[] = [
  { value: 'today', label: 'Hôm nay' },
  { value: 'yesterday', label: 'Hôm qua' },
  { value: 'last7days', label: '7 ngày qua' },
  { value: 'thisMonth', label: 'Tháng này' },
];

/**
 * Store Owner Dashboard synchronized with the top-bar branch selector, arranged into three balanced bands:
 * live fund & inventory summary, revenue chart + 8-line KiotViet P&L, and top-selling products.
 */
export const StoreOwnerDashboardPage = () => {
  const location = useLocation();
  const user = useAuthStore((state) => state.user);
  const branches = useActiveBranchStore((state) => state.branches);
  const { isStoreOwner, scopedBranchId, topbarBranch } = useBranchScope('store_owner');

  const [localScope, setLocalScope] = useState<'branch' | 'all'>('branch');
  const [period, setPeriod] = useState<DashboardPeriod>('today');
  const [data, setData] = useState<StoreOwnerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    setLocalScope('branch');
  }, [scopedBranchId]);

  const effectiveBranchId = !scopedBranchId || localScope === 'all' ? null : scopedBranchId;
  const isBranchScoped = Boolean(effectiveBranchId);
  const showScopeToggle =
    isStoreOwner &&
    Boolean(scopedBranchId) &&
    (branches.length >= 2 || (data?.finance.sharedBankBalance ?? 0) > 0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');

    getStoreOwnerDashboard(period, effectiveBranchId, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setData(result);
        }
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        const status = axios.isAxiosError(cause) ? cause.response?.status : undefined;
        setError(
          status === 403
            ? 'Bạn không có quyền xem dữ liệu tổng quan này.'
            : status === 404
              ? 'API tổng quan chưa có trên backend đang chạy. Vui lòng khởi động lại backend.'
              : 'Không tải được dữ liệu tổng quan. Vui lòng thử lại.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [period, effectiveBranchId, reload]);

  useEffect(() => {
    if (!loading && data && location.hash === '#pnl') {
      document.getElementById('pnl')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [loading, data, location.hash]);

  const periodLabel = periods.find((option) => option.value === period)?.label ?? 'Hôm nay';
  const activeBranchName = isBranchScoped
    ? topbarBranch.name || data?.scope.branchName || 'Chi nhánh'
    : 'Toàn chuỗi';
  const hourlyTrend = period === 'today' || period === 'yesterday';

  return (
    <main className="owner-dash">
      <header className="owner-dash-header">
        <div>
          <div className="owner-dash-title-row">
            <h1>Tình hình kinh doanh</h1>
            <span className={`owner-dash-scope-badge ${isBranchScoped ? 'is-branch' : 'is-all'}`}>
              Đang xem: {activeBranchName}
            </span>
          </div>
          <p className="owner-dash-subtitle">
            {user?.tenantName || 'Hệ thống cửa hàng'} · {isBranchScoped ? activeBranchName : 'Toàn bộ chi nhánh'}
          </p>
        </div>

        <div className="owner-dash-controls">
          {showScopeToggle && (
            <div className="owner-dash-scope-toggle" role="group" aria-label="Phạm vi xem tổng quan">
              <button
                type="button"
                className={localScope === 'branch' ? 'is-active' : ''}
                aria-pressed={localScope === 'branch'}
                onClick={() => setLocalScope('branch')}
              >
                Chi nhánh này
              </button>
              <button
                type="button"
                className={localScope === 'all' ? 'is-active' : ''}
                aria-pressed={localScope === 'all'}
                onClick={() => setLocalScope('all')}
              >
                Toàn chuỗi
              </button>
            </div>
          )}

          <label>
            <span>Thời gian</span>
            <select value={period} onChange={(event) => setPeriod(event.target.value as DashboardPeriod)}>
              {periods.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="owner-dash-refresh"
            onClick={() => setReload((value) => value + 1)}
            aria-label="Làm mới dữ liệu"
          >
            <RefreshCw size={17} />
          </button>

          <Link to="/pos" className="owner-dash-pos-btn" title="Vào màn hình bán hàng POS">
            <Store size={17} />
            <span>Vào màn bán hàng</span>
          </Link>
        </div>
      </header>

      {loading && (
        <div className="owner-dash-loading" role="status">
          Đang tải dữ liệu tổng quan…
        </div>
      )}

      {!loading && error && (
        <div className="owner-dash-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setReload((value) => value + 1)}>
            Thử lại
          </button>
        </div>
      )}

      {data && !loading && (
        <>
          <DashboardSummaryRow
            finance={data.finance}
            inventory={data.inventory}
            branchName={activeBranchName}
            isBranchScoped={isBranchScoped}
            onViewAllChain={showScopeToggle && isBranchScoped ? () => setLocalScope('all') : undefined}
          />

          <div className="owner-dash-primary-grid">
            <DashboardRevenueChartCard sales={data.sales} hourlyTrend={hourlyTrend} />
            <DashboardPnlCard
              finance={data.finance}
              periodLabel={periodLabel}
              branchName={activeBranchName}
              isBranchScoped={isBranchScoped}
            />
          </div>

          <DashboardTopProductsCard topProducts={data.sales.topProducts} />
        </>
      )}
    </main>
  );
};

export default StoreOwnerDashboardPage;
