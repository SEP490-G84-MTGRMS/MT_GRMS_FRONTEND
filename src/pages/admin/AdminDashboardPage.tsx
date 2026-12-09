import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, RefreshCw, ArrowRight } from "lucide-react";
import { KpiCard } from "../../features/admin/components";
import { httpClient } from "../../api/httpClient";
import { SelectDropdown, type SelectDropdownOption } from "../../components/common/SelectDropdown";
import type { KpiMetric } from "../../features/admin/types/admin.types";
import "./adminDashboard.css";

interface DashboardPlanItem {
  id: string;
  planName: string;
  subtitle: string;
  tenantCount: number;
  percentage: number;
}

interface DashboardOverview {
  totalTenants: number;
  purchaseAmount: number;
  purchaseCount: number;
  points: { date: string; amount: number }[];
  plans: DashboardPlanItem[];
}

const PERIOD_OPTIONS: SelectDropdownOption[] = [
  { value: "today", label: "Hôm nay" },
  { value: "thisMonth", label: "Tháng này" },
  { value: "thisYear", label: "Năm nay" },
];

function formatMoney(amount: number): string {
  return amount.toLocaleString("vi-VN") + " đ";
}

function getPeriodText(period: string): { lower: string; chartTitle: string } {
  if (period === "today") {
    return { lower: "hôm nay", chartTitle: "Doanh thu theo giờ — Hôm nay" };
  }
  if (period === "thisYear") {
    return { lower: "năm nay", chartTitle: "Doanh thu theo tháng — Năm nay" };
  }
  return { lower: "tháng này", chartTitle: "Doanh thu theo ngày — Tháng này" };
}

function formatPointLabel(date: string): { shortLabel: string; fullLabel: string } {
  if (date.length === 5) {
    return {
      shortLabel: `${date.slice(0, 2)}h`,
      fullLabel: `${date} hôm nay`,
    };
  }
  if (date.length === 7) {
    const month = Number(date.slice(5, 7));
    const year = date.slice(0, 4);
    return {
      shortLabel: `T${month}`,
      fullLabel: `Tháng ${String(month).padStart(2, "0")}/${year}`,
    };
  }

  const dayMonth = `${date.slice(8)}/${date.slice(5, 7)}`;
  return {
    shortLabel: dayMonth,
    fullLabel: `${dayMonth}/${date.slice(0, 4)}`,
  };
}

export const AdminDashboardPage = () => {
  const [period, setPeriod] = useState<string>("thisMonth");
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updated, setUpdated] = useState<Date | null>(null);
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);

    try {
      const response = await httpClient.get<{ success: boolean; data: DashboardOverview }>(
        "/admin/dashboard/overview",
        { params: { period } },
      );

      if (request !== requestRef.current) return;

      if (response.data.success && response.data.data) {
        setOverview(response.data.data);
        setUpdated(new Date());
      } else {
        setOverview(null);
        setError("Không tải được dữ liệu tổng quan. Hãy bấm làm mới để thử lại.");
      }
    } catch {
      if (request !== requestRef.current) return;
      setOverview(null);
      setError("Không tải được dữ liệu tổng quan. Hãy bấm làm mới để thử lại.");
    } finally {
      if (request === requestRef.current) {
        setLoading(false);
      }
    }
  }, [period]);

  useEffect(() => {
    void load();
    return () => {
      ++requestRef.current;
    };
  }, [load]);

  const periodText = getPeriodText(period);

  const kpis: KpiMetric[] = [];
  if (overview) {
    kpis.push({
      id: "monthly_revenue",
      title: `Doanh thu ${periodText.lower}`,
      value: overview.purchaseAmount.toLocaleString("vi-VN"),
      unit: "đ",
      subText: "",
      icon: "DollarOutlined",
      iconBg: "#E8F5F3",
      iconColor: "#0F766E",
      valueColor: "#0F766E",
    });
    kpis.push({
      id: "total_tenants",
      title: "Tổng số tenant",
      value: String(overview.totalTenants),
      unit: "tenant",
      subText: "",
      icon: "ShopOutlined",
      iconBg: "#F1F5F9",
      iconColor: "#475569",
      valueColor: "#0F172A",
    });
    kpis.push({
      id: "monthly_transactions",
      title: `Giao dịch ${periodText.lower}`,
      value: String(overview.purchaseCount),
      unit: "giao dịch",
      subText: "",
      icon: "ApartmentOutlined",
      iconBg: "#F1F5F9",
      iconColor: "#475569",
      valueColor: "#0F172A",
    });
  }

  let peak = 1;
  if (overview) {
    for (const point of overview.points) {
      if (point.amount > peak) {
        peak = point.amount;
      }
    }
  }

  const plans = overview?.plans ?? [];
  let totalPlanTenants = 0;
  for (const plan of plans) {
    totalPlanTenants += plan.tenantCount;
  }

  return (
    <div className="admin-dash admin-dashboard-page">
      <header className="admin-dash-header admin-dashboard-hero">
        <div>
          <p className="admin-dash-eyebrow">TỔNG QUAN NỀN TẢNG</p>
          <h1>Tình hình kinh doanh</h1>
          <p className="admin-dash-subtitle">Cửa hàng, gói dịch vụ và doanh thu SaaS thực thu</p>
        </div>
        <div className="admin-dash-controls">
          <label>
            <span>Thời gian</span>
            <SelectDropdown
              ariaLabel="Chọn khoảng thời gian thống kê"
              value={period}
              options={PERIOD_OPTIONS}
              onChange={setPeriod}
              minWidth={155}
              triggerStyle={{ height: 38, borderRadius: 9999 }}
            />
          </label>
          <button
            className="admin-dash-refresh"
            onClick={() => void load()}
            disabled={loading}
            aria-label="Làm mới dữ liệu"
          >
            <RefreshCw size={17} />
          </button>
        </div>
      </header>

      <div className="admin-dash-meta">
        <CalendarDays size={15} />
        <span>
          {updated ? "Cập nhật " + updated.toLocaleString("vi-VN") + " · " : ""}
          Doanh thu và giao dịch tính theo thực thu {periodText.lower}. Tổng tenant và cơ cấu gói là số liệu hiện tại.
        </span>
      </div>

      {error && (
        <div className="admin-dash-error" role="alert">
          {error}
        </div>
      )}

      {loading && <p role="status">Đang tải dữ liệu...</p>}

      <div className="admin-dash-kpis admin-kpi-grid">
        {kpis.map((k) => (
          <KpiCard key={k.id} metric={k} />
        ))}
      </div>

      <div className="admin-dash-primary-grid">
        <section className="admin-dash-card">
          <div className="admin-dash-section-heading">
            <h2>{periodText.chartTitle}</h2>
          </div>
          {overview ? (
            <>
              <div className="admin-dash-metric">
                <span>Tổng thực thu {periodText.lower}</span>
                <strong>
                  {formatMoney(overview.purchaseAmount)} · {overview.purchaseCount} giao dịch
                </strong>
              </div>
              <div className="admin-purchase-chart" role="group" aria-label="Biểu đồ doanh thu">
                {overview.points.map((p) => {
                  const barHeight = p.amount > 0 ? Math.max(4, (p.amount / peak) * 92) + "%" : "0%";
                  const label = formatPointLabel(p.date);
                  return (
                    <div
                      className="admin-purchase-column"
                      key={p.date}
                      title={`${label.fullLabel}: ${formatMoney(p.amount)}`}
                      aria-label={`${label.fullLabel}: ${formatMoney(p.amount)}`}
                    >
                      <div className="admin-purchase-bar-track">
                        <div className="admin-purchase-bar" style={{ height: barHeight }} />
                      </div>
                      <small>{label.shortLabel}</small>
                    </div>
                  );
                })}
              </div>
              {overview.purchaseCount === 0 && (
                <p className="admin-dash-card-caption">
                  Chưa có giao dịch thanh toán thành công trong {periodText.lower}.
                </p>
              )}
            </>
          ) : (
            <div className="admin-dash-empty">
              {loading ? "Đang tải..." : "Không có dữ liệu xác nhận."}
            </div>
          )}
        </section>

        <section className="admin-dash-card">
          <div className="admin-dash-section-heading">
            <h2>Cơ cấu gói dịch vụ</h2>
            <Link to="/admin/subscriptions">
              Quản lý gói <ArrowRight size={15} />
            </Link>
          </div>
          <div className="admin-dash-plan-list">
            {plans.map((p) => {
              const barWidth = Math.min(100, Math.max(0, p.percentage)) + "%";
              return (
                <div className="admin-dash-plan-row" key={p.id}>
                  <div className="admin-dash-plan-info">
                    <div>
                      <b>{p.planName}</b>
                      {p.subtitle && <small className="admin-dash-plan-sub">{p.subtitle}</small>}
                    </div>
                    <div className="admin-dash-plan-stats">
                      <span>
                        {p.tenantCount} khách ({p.percentage}%)
                      </span>
                    </div>
                  </div>
                  <div className="admin-dash-progress-track">
                    <div
                      className="admin-dash-progress-fill"
                      style={{ width: barWidth, backgroundColor: "#0f766e" }}
                    />
                  </div>
                </div>
              );
            })}
            {plans.length === 0 && (
              <p className="admin-dash-card-caption">Chưa có dữ liệu cơ cấu gói.</p>
            )}
          </div>
          <div className="admin-dash-metric admin-dash-metric-total">
            <span>Tổng cửa hàng đang dùng gói</span>
            <strong>{totalPlanTenants} khách</strong>
          </div>
        </section>
      </div>
    </div>
  );
};
