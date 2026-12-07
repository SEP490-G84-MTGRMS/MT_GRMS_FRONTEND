import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { DashboardTopProduct } from '../api/dashboardApi';
import { formatDashboardNumber, formatDashboardVnd } from '../utils/dashboardFormatters';

interface DashboardTopProductsCardProps {
  topProducts: DashboardTopProduct[];
}

/**
 * Band 3 of the Store Owner Dashboard: Top 5 best-selling products by net revenue in period.
 */
export function DashboardTopProductsCard({ topProducts }: DashboardTopProductsCardProps) {
  return (
    <section className="owner-dash-card owner-dash-products">
      <div className="owner-dash-section-heading">
        <h2>Sản phẩm bán chạy</h2>
        <Link to="/store-owner/products">
          Xem hàng hóa
          <ArrowRight size={15} />
        </Link>
      </div>

      {topProducts.length === 0 ? (
        <div className="owner-dash-empty">Chưa có sản phẩm bán ra trong kỳ này.</div>
      ) : (
        <div className="owner-dash-product-list">
          {topProducts.map((item, index) => (
            <div key={item.productId}>
              <span className="owner-dash-rank">{index + 1}</span>
              <span className="owner-dash-product-name">{item.productName}</span>
              <span>{formatDashboardNumber(item.quantitySold)} đã bán</span>
              <strong>{formatDashboardVnd(item.revenue)}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
