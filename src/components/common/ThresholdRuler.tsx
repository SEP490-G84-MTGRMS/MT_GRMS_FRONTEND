import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { formatMoney } from '../../features/finance/utils/formatters';
import type { HouseholdTaxGroup } from '../../features/household-tax/types/householdTax';

interface ThresholdRulerProps {
  currentYtdRevenue: number;
  threshold?: number;
  year?: number;
  householdGroup?: HouseholdTaxGroup;
}

export const ThresholdRuler: React.FC<ThresholdRulerProps> = ({
  currentYtdRevenue,
  threshold = 1_000_000_000,
  year = 2026,
}) => {
  const isOver1B = currentYtdRevenue > threshold;
  const rem = Math.max(0, threshold - currentYtdRevenue);
  const excess = Math.max(0, currentYtdRevenue - threshold);
  const pct = (currentYtdRevenue / threshold) * 100;
  const pctStr = pct.toFixed(2).replace('.', ',');
  const clampedPct = Math.min(100, Math.max(0, pct));

  const fillClass = isOver1B ? 'danger' : pct >= 85 ? 'warn' : '';

  return (
    <div className="tax-threshold-card" style={{ marginBottom: 18 }}>
      <div className="tax-threshold-header">
        <div className="tax-threshold-title">
          Ngưỡng miễn thuế 1 tỷ đồng/năm — Năm {year}
        </div>
        <span
          className={`tax-threshold-badge ${isOver1B ? 'badge-red' : pct >= 85 ? 'badge-orange' : 'badge-teal'}`}
        >
          {isOver1B
            ? `Đạt ${pctStr}% — Đã vượt ${formatMoney(excess)}`
            : `Đạt ${pctStr}% — Còn ${formatMoney(rem)}`}
        </span>
      </div>

      <div className="tax-threshold-body">
        <div className="tax-threshold-metrics">
          <span>
            Doanh thu hợp nhất:{' '}
            <strong className="num text-teal">{formatMoney(currentYtdRevenue)}</strong> /{' '}
            <strong className="num">{formatMoney(threshold)}</strong>
          </span>
          <span className={isOver1B ? 'text-red fw-600' : 'text-orange fw-600'}>
            {isOver1B
              ? 'Nhóm 2: Kê khai theo tỷ lệ % doanh thu và xuất hóa đơn điện tử'
              : `Còn ${formatMoney(rem)} trong ngưỡng miễn thuế GTGT & TNCN`}
          </span>
        </div>

        <div className="threshold-ruler">
          <div className="threshold-track">
            <div
              className={`threshold-fill ${fillClass}`}
              style={{ width: `${clampedPct}%` }}
            />
            <div
              className="threshold-marker"
              style={{ left: `${clampedPct}%` }}
            >
              <div className="threshold-marker-label">{pctStr}%</div>
            </div>
          </div>
          <div className="threshold-labels">
            <span>0đ</span>
            <span>500.000.000đ</span>
            <span className="fw-700 text-red">1.000.000.000đ (Ngưỡng miễn thuế NĐ 141/2026)</span>
          </div>
        </div>

        {isOver1B ? (
          <div className="tax-threshold-alert alert-danger">
            <AlertTriangle size={18} className="flex-shrink-0 text-red" style={{ marginTop: 2 }} />
            <div>
              <strong className="text-red" style={{ fontSize: '0.88rem', display: 'block', marginBottom: 2 }}>
                Đã vượt ngưỡng 1 tỷ đồng: Kê khai Mẫu 01/CNKD &amp; Sổ S2a-HKD
              </strong>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#991B1B', lineHeight: 1.5 }}>
                Theo Nghị định 141/2026/NĐ-CP, Nghị định 68/2026/NĐ-CP và Thông tư 152/2025/TT-BTC: tính thuế GTGT 1% trên toàn bộ doanh thu chịu thuế và TNCN 0,5% trên phần vượt 1 tỷ đồng; xuất hóa đơn điện tử theo Nghị định 70/2025/NĐ-CP.
              </p>
            </div>
          </div>
        ) : (
          <div className="tax-threshold-alert alert-teal">
            <Info size={18} className="flex-shrink-0 text-teal" style={{ marginTop: 2 }} />
            <div>
              <strong className="text-teal" style={{ fontSize: '0.88rem', display: 'block', marginBottom: 2 }}>
                Doanh thu từ 1 tỷ trở xuống (Nhóm 1 — Miễn thuế): Mẫu 01/TKN-CNKD &amp; Sổ S1a-HKD
              </strong>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#0F766E', lineHeight: 1.5 }}>
                Hộ kinh doanh được miễn thuế GTGT và TNCN theo Nghị định 141/2026/NĐ-CP &amp; Nghị định 68/2026/NĐ-CP; ghi chép doanh thu trên Sổ S1a-HKD (Thông tư 152/2025/TT-BTC) và thông báo doanh thu năm trước hạn 31/01 năm sau.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
