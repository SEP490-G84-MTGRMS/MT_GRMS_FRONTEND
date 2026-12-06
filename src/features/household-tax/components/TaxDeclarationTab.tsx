import type { FC } from 'react';
import { Building2, CheckCircle2, Clock, AlertTriangle, Download } from 'lucide-react';
import { formatMoney, formatDate } from '../../finance/utils/formatters';
import type {
  HouseholdTaxSummaryResponse,
  TaxFilingStatus,
} from '../types/householdTax';

interface TaxDeclarationTabProps {
  summary: HouseholdTaxSummaryResponse | undefined;
  isLoading: boolean;
  canManageTax: boolean;
  onToggleFiling: (year: number, quarter: number, nextStatus: TaxFilingStatus) => Promise<void>;
  onExportExcel: (year: number, quarter?: number) => Promise<void>;
}

export const TaxDeclarationTab: FC<TaxDeclarationTabProps> = ({
  summary,
  isLoading,
  canManageTax,
  onToggleFiling,
  onExportExcel,
}) => {
  if (isLoading || !summary) {
    return (
      <div className="tax-card-panel">
        <div className="tax-empty-state">Đang tải số liệu tờ khai thuế...</div>
      </div>
    );
  }

  const isGroup2 = summary.householdGroup === 'Group2_RevenuePercent';
  const thresholdPercent = Math.min(
    100,
    Math.round((summary.consolidatedAnnualRevenue / summary.exemptionThreshold) * 100),
  );

  return (
    <div className="tax-stack-lg">
      {/* Thẻ phân nhóm tự động & Đối chiếu thực nộp Sổ quỹ (2A) */}
      <div className="tax-hero-grid">
        <div className="tax-overview-card">
          <div className="tax-overview-heading">
            <div>
              <div className="tax-overview-label">Tổng doanh thu hợp nhất năm {summary.year}</div>
              <div className="tax-overview-revenue">
                {formatMoney(summary.consolidatedAnnualRevenue)}{' '}
                <small>/ ngưỡng {formatMoney(summary.exemptionThreshold)}</small>
              </div>
            </div>
            <span className={`tax-overview-status ${isGroup2 ? 'warning' : 'safe'}`}>
              <span />
              {isGroup2 ? 'Nhóm 2 — Kê khai %' : 'Nhóm 1 — Miễn thuế'}
            </span>
          </div>

          <div className="tax-overview-progress-meta">
            <span>{summary.householdGroupLabel}</span>
            <strong>{thresholdPercent}% ngưỡng</strong>
          </div>
          <div className="tax-overview-progress">
            <span style={{ width: `${thresholdPercent}%` }} />
          </div>

          <div className="tax-overview-footer">
            <div>
              <span>Mẫu tờ khai</span>
              <strong>{summary.declarationFormCode}</strong>
              <small>{isGroup2 ? 'Nộp theo 4 quý' : 'Thông báo doanh thu năm'}</small>
            </div>
            <div>
              <span>Sổ doanh thu áp dụng</span>
              <strong>{summary.accountingBookCode}</strong>
              <small>Thông tư 152/2025/TT-BTC</small>
            </div>
          </div>
        </div>

        <div className="tax-summary-metrics-grid">
          <div className="tax-metric-box">
            <span className="tax-metric-label">Thuế GTGT (1% phần chịu thuế)</span>
            <strong className="tax-metric-value">{formatMoney(summary.totalVatAmount)}</strong>
            <small className="tax-metric-sub">
              Chịu thuế: {formatMoney(summary.vatTaxableRevenue)} · Không chịu thuế:{' '}
              {formatMoney(summary.vatNonTaxableRevenue)}
            </small>
          </div>

          <div className="tax-metric-box">
            <span className="tax-metric-label">Thuế TNCN (0,5% phần vượt 1 tỷ)</span>
            <strong className="tax-metric-value">{formatMoney(summary.totalPitAmount)}</strong>
            <small className="tax-metric-sub">
              Miễn trừ: {formatMoney(summary.pitExemptQuotaUsed)} · Tính thuế:{' '}
              {formatMoney(summary.pitTaxableRevenue)}
            </small>
          </div>

          <div className="tax-metric-box highlight">
            <span className="tax-metric-label">Tổng nghĩa vụ thuế phải nộp</span>
            <strong className="tax-metric-value">{formatMoney(summary.totalTaxAmount)}</strong>
            <small className="tax-metric-sub">
              POS: {formatMoney(summary.posNetRevenue)} · Ngoài POS: {formatMoney(summary.offPosTaxableRevenue)}
            </small>
          </div>

          <div className="tax-metric-box">
            <span className="tax-metric-label">Đã thực nộp thuế (từ Sổ quỹ)</span>
            <strong className="tax-metric-value text-teal">
              {formatMoney(summary.totalTaxPaidFromCashbook)}
            </strong>
            <small className="tax-metric-sub">
              Ước tính còn phải nộp:{' '}
              <strong className={summary.estimatedRemainingTax > 0 ? 'text-amber' : 'text-teal'}>
                {formatMoney(summary.estimatedRemainingTax)}
              </strong>
            </small>
          </div>
        </div>
      </div>

      {/* Trạng thái nộp cả năm cho Nhóm 1 */}
      {!isGroup2 && (
        <div className="tax-card-panel tax-annual-filing-bar">
          <div>
            <strong>Thông báo doanh thu thực tế cả năm ({summary.annualFiling.periodLabel})</strong>
            <p className="tax-muted-text">
              Hạn nộp dự kiến: {formatDate(summary.annualFiling.deadlineLocal)}
              {summary.annualFiling.filedAtUtc
                ? ` · Đã đánh dấu lúc ${formatDate(summary.annualFiling.filedAtUtc)}`
                : ''}
            </p>
          </div>
          <div className="tax-inline-actions">
            <span
              className={`tax-status-pill ${
                summary.annualFiling.status === 'Submitted' ? 'submitted' : summary.annualFiling.isOverdue ? 'overdue' : 'pending'
              }`}
            >
              {summary.annualFiling.status === 'Submitted'
                ? 'Đã nộp'
                : summary.annualFiling.isOverdue
                  ? 'Quá hạn'
                  : 'Chưa nộp'}
            </span>
            {canManageTax && (
              <button
                type="button"
                className="kv-btn kv-btn--secondary"
                onClick={() =>
                  void onToggleFiling(
                    summary.year,
                    0,
                    summary.annualFiling.status === 'Submitted' ? 'Unsubmitted' : 'Submitted',
                  )
                }
              >
                {summary.annualFiling.status === 'Submitted' ? 'Mở lại chưa nộp' : 'Đánh dấu đã nộp'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bảng chi tiết 4 Quý */}
      <div className="tax-card-panel">
        <div className="tax-section-header">
          <div>
            <h3>Chi tiết nghĩa vụ thuế theo từng quý</h3>
            <p>
              Số liệu tự động cộng đơn bán lẻ POS, thu ngoài POS và các hóa đơn điều chỉnh đã nộp (tính về quý của hóa đơn gốc).
            </p>
          </div>
          <button
            type="button"
            className="kv-btn kv-btn--secondary"
            onClick={() => void onExportExcel(summary.year)}
          >
            <Download size={15} />
            <span>Xuất Excel cả năm</span>
          </button>
        </div>

        <div className="tax-table-scroll">
          <table className="tax-data-table">
            <thead>
              <tr>
                <th>Kỳ kê khai</th>
                <th className="num">Doanh thu POS</th>
                <th className="num">Ngoài POS</th>
                <th className="num">Điều chỉnh HĐ</th>
                <th className="num">Chịu GTGT 1%</th>
                <th className="num">Không chịu GTGT</th>
                <th className="num">Thuế GTGT</th>
                <th className="num">Miễn TNCN (1 tỷ)</th>
                <th className="num">Thuế TNCN</th>
                <th className="num">Tổng thuế</th>
                <th>Hạn nộp</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {summary.quarters.map((q) => (
                <tr key={q.quarter}>
                  <td className="fw-600">{q.quarterLabel}</td>
                  <td className="num">{formatMoney(q.posNetRevenue)}</td>
                  <td className="num">{formatMoney(q.offPosTaxableRevenue)}</td>
                  <td className="num">
                    {q.adjustmentNetDelta === 0 ? '—' : formatMoney(q.adjustmentNetDelta)}
                  </td>
                  <td className="num">{formatMoney(q.vatTaxableRevenue)}</td>
                  <td className="num">{formatMoney(q.vatNonTaxableRevenue)}</td>
                  <td className="num fw-600">{formatMoney(q.vatAmount)}</td>
                  <td className="num">{formatMoney(q.pitExemptQuotaUsed)}</td>
                  <td className="num fw-600">{formatMoney(q.pitAmount)}</td>
                  <td className="num fw-700">{formatMoney(q.totalTaxAmount)}</td>
                  <td>{formatDate(q.filingDeadlineLocal)}</td>
                  <td>
                    <span
                      className={`tax-status-pill ${
                        q.filingStatus === 'Submitted' ? 'submitted' : q.isOverdue ? 'overdue' : 'pending'
                      }`}
                    >
                      {q.filingStatus === 'Submitted' ? (
                        <CheckCircle2 size={13} />
                      ) : q.isOverdue ? (
                        <AlertTriangle size={13} />
                      ) : (
                        <Clock size={13} />
                      )}
                      <span>
                        {q.filingStatus === 'Submitted' ? 'Đã nộp' : q.isOverdue ? 'Quá hạn' : 'Chưa nộp'}
                      </span>
                    </span>
                  </td>
                  <td>
                    <div className="tax-inline-actions">
                      {canManageTax && isGroup2 && (
                        <button
                          type="button"
                          className="tax-link-btn"
                          onClick={() =>
                            void onToggleFiling(
                              q.year,
                              q.quarter,
                              q.filingStatus === 'Submitted' ? 'Unsubmitted' : 'Submitted',
                            )
                          }
                        >
                          {q.filingStatus === 'Submitted' ? 'Bỏ đánh dấu' : 'Đánh dấu đã nộp'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="tax-link-btn"
                        onClick={() => void onExportExcel(q.year, q.quarter)}
                      >
                        Excel quý
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Phân bổ tham khảo theo chi nhánh bán hàng */}
      <div className="tax-card-panel">
        <div className="tax-section-header">
          <div>
            <h3>
              <Building2 size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Phân bổ doanh thu theo chi nhánh hoạt động
            </h3>
            <p>Kê khai hợp nhất dưới 1 mã số thuế duy nhất của hộ kinh doanh.</p>
          </div>
        </div>
        <div className="tax-table-scroll">
          <table className="tax-data-table">
            <thead>
              <tr>
                <th>Mã chi nhánh</th>
                <th>Tên chi nhánh</th>
                <th className="num">Chịu GTGT 1%</th>
                <th className="num">Không chịu GTGT</th>
                <th className="num">Tổng doanh thu</th>
                <th className="num">Ước tính GTGT</th>
                <th className="num">Ước tính TNCN</th>
              </tr>
            </thead>
            <tbody>
              {summary.branchBreakdowns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="tax-empty-cell">
                    Chưa có doanh thu phát sinh trong năm {summary.year}.
                  </td>
                </tr>
              ) : (
                summary.branchBreakdowns.map((b) => (
                  <tr key={b.branchId}>
                    <td>{b.branchCode || '—'}</td>
                    <td className="fw-600">{b.branchName || '—'}</td>
                    <td className="num">{formatMoney(b.vatTaxableRevenue)}</td>
                    <td className="num">{formatMoney(b.vatNonTaxableRevenue)}</td>
                    <td className="num fw-600">{formatMoney(b.totalRevenue)}</td>
                    <td className="num">{formatMoney(b.estimatedVatAmount)}</td>
                    <td className="num">{formatMoney(b.estimatedPitAmount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

