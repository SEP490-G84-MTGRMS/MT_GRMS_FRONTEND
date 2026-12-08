import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { StoreOwnerDashboardData } from '../api/dashboardApi';
import {
  formatDashboardHour,
  formatDashboardShortDate,
  formatDashboardVnd,
} from '../utils/dashboardFormatters';

interface DashboardRevenueChartCardProps {
  sales: StoreOwnerDashboardData['sales'];
  hourlyTrend: boolean;
}

/**
 * Revenue bar chart card supporting positive and negative net revenue bars by hour or day.
 */
export function DashboardRevenueChartCard({
  sales,
  hourlyTrend,
}: DashboardRevenueChartCardProps) {
  const revenues = sales.trend.map((point) => point.revenue);
  const positiveExtent = Math.max(0, ...revenues);
  const negativeExtent = Math.abs(Math.min(0, ...revenues));

  return (
    <section className="owner-dash-card owner-dash-chart-card">
      <div className="owner-dash-section-heading">
        <h2>{hourlyTrend ? 'Doanh thu theo giờ' : 'Doanh thu theo ngày'}</h2>
        <Link to="/store-owner/invoices">
          Xem hóa đơn
          <ArrowRight size={15} />
        </Link>
      </div>

      {sales.trend.length === 0 || sales.trend.every((point) => point.revenue === 0) ? (
        <div className="owner-dash-empty">Chưa có doanh thu trong kỳ này.</div>
      ) : (
        <div
          className="owner-dash-chart"
          aria-label={hourlyTrend ? 'Biểu đồ doanh thu theo giờ' : 'Biểu đồ doanh thu theo ngày'}
        >
          {sales.trend.map((point, index) => {
            const isNegative = point.revenue < 0;
            const extent = isNegative ? negativeExtent : positiveExtent;
            return (
              <div
                className="owner-dash-bar-column"
                key={`${point.date}-${index}`}
                title={`${hourlyTrend ? formatDashboardHour(point.date) : formatDashboardShortDate(point.date)}: ${formatDashboardVnd(point.revenue)}`}
              >
                <div
                  className="owner-dash-plot"
                  style={{
                    gridTemplateRows: `minmax(0, ${positiveExtent}fr) minmax(0, ${negativeExtent}fr)`,
                  }}
                >
                  {point.revenue !== 0 && (
                    <span
                      className={`owner-dash-bar${isNegative ? ' owner-dash-bar--negative' : ''}`}
                      style={{ height: `${(Math.abs(point.revenue) / extent) * 100}%` }}
                    />
                  )}
                </div>
                <small>
                  {hourlyTrend
                    ? index % 3 === 0
                      ? formatDashboardHour(point.date)
                      : ''
                    : formatDashboardShortDate(point.date)}
                </small>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
