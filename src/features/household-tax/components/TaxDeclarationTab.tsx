import { useState, type FC } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
} from 'lucide-react';
import { formatDate, formatMoney } from '../../../utils/formatters';
import type {
  HouseholdTaxSummaryResponse,
  TaxFilingStatus,
} from '../types/householdTax';

interface TaxDeclarationTabProps {
  summary: HouseholdTaxSummaryResponse | undefined;
  isLoading: boolean;
  isError: boolean;
  errorMessage: string;
  isBusy: boolean;
  canManageTax: boolean;
  onRetry: () => void;
  onToggleFiling: (year: number, quarter: number, nextStatus: TaxFilingStatus) => Promise<void>;
  onExportExcel: (year: number, quarter?: number) => Promise<void>;
}

/**
 * Renders the consolidated Household Tax summary KPI strip, filing periods table (Group 1 annual vs Group 2 quarterly),
 * and branch breakdown in an ultra-minimal layout.
 */
export const TaxDeclarationTab: FC<TaxDeclarationTabProps> = ({
  summary,
  isLoading,
  isError,
  errorMessage,
  isBusy,
  canManageTax,
  onRetry,
  onToggleFiling,
  onExportExcel,
}) => {
  const [showGroup1Quarters, setShowGroup1Quarters] = useState(false);

  if (isError && !summary) {
    return (
      <div className="tax-card-panel">
        <div className="tax-error-banner" role="alert">
          <AlertTriangle size={16} />
          <span className="tax-error-banner-text">{errorMessage}</span>
          <button type="button" className="tax-btn tax-btn--sm tax-btn--secondary" onClick={onRetry}>
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  if (isLoading || !summary) {
    return (
      <div className="tax-card-panel">
        <div className="tax-empty-state">Đang tải số liệu tờ khai thuế...</div>
      </div>
    );
  }

  const isGroup2 = summary.householdGroup === 'Group2_RevenuePercent';
  const thresholdPercent =
    summary.exemptionThreshold > 0
      ? ((summary.consolidatedAnnualRevenue / summary.exemptionThreshold) * 100)
          .toFixed(1)
          .replace('.', ',')
      : '0,0';
  const thresholdDisplay = formatMoney(summary.exemptionThreshold);

  const renderStatusPill = (status: TaxFilingStatus, isOverdue: boolean) => {
    let modifier = 'pending';
    let label = 'Chưa nộp';
    let icon = <Clock size={13} />;

    if (status === 'Submitted') {
      modifier = 'submitted';
      label = 'Đã nộp';
      icon = <CheckCircle2 size={13} />;
    } else if (isOverdue) {
      modifier = 'overdue';
      label = 'Quá hạn';
      icon = <AlertTriangle size={13} />;
    }

    return (
      <span className={`tax-status-pill ${modifier}`}>
        {icon}
        <span>{label}</span>
      </span>
    );
  };

  return (
    <div className="tax-stack-lg">
      {isError && (
        <div className="tax-error-banner" role="alert">
          <AlertTriangle size={16} />
          <span className="tax-error-banner-text">{errorMessage}</span>
          <button type="button" className="tax-btn tax-btn--sm tax-btn--secondary" onClick={onRetry}>
            Thử lại
          </button>
        </div>
      )}

      {/* 1. Single-row KPI Strip + Xuất Excel */}
      <div className="tax-card-panel tax-kpi-strip">
        <div className="tax-kpi-items">
          <div className="tax-kpi-item">
            <span className="tax-kpi-label">Tổng doanh thu năm {summary.year}</span>
            <strong className="tax-kpi-value">{formatMoney(summary.consolidatedAnnualRevenue)}</strong>
            <small className="tax-kpi-sub">
              {thresholdPercent}% ngưỡng {thresholdDisplay} · Mẫu {summary.declarationFormCode}
            </small>
          </div>

          <div className="tax-kpi-divider" />

          <div className="tax-kpi-item">
            <span className="tax-kpi-label">Thuế GTGT (1%)</span>
            <strong className="tax-kpi-value">{formatMoney(summary.totalVatAmount)}</strong>
            <small className="tax-kpi-sub">
              Chịu thuế: {formatMoney(summary.vatTaxableRevenue)}
            </small>
          </div>

          <div className="tax-kpi-divider" />

          <div className="tax-kpi-item">
            <span className="tax-kpi-label">Thuế TNCN (0,5% vượt {thresholdDisplay})</span>
            <strong className="tax-kpi-value">{formatMoney(summary.totalPitAmount)}</strong>
            <small className="tax-kpi-sub">
              Tính thuế: {formatMoney(summary.pitTaxableRevenue)}
            </small>
          </div>

          <div className="tax-kpi-divider" />

          <div className="tax-kpi-item">
            <span className="tax-kpi-label">Tổng thuế phải nộp</span>
            <strong className="tax-kpi-value tax-text-teal">{formatMoney(summary.totalTaxAmount)}</strong>
            <small className="tax-kpi-sub">
              POS: {formatMoney(summary.posNetRevenue)}
            </small>
          </div>
        </div>

        <button
          type="button"
          className="tax-btn tax-btn--secondary"
          disabled={isBusy}
          onClick={() => void onExportExcel(summary.year)}
        >
          <Download size={15} />
          <span>Xuất Excel năm {summary.year}</span>
        </button>
      </div>

      {/* 2. Bảng Kỳ kê khai hợp nhất 8 cột */}
      <div className="tax-card-panel">
        <div className="tax-section-header">
          <div>
            <h3>
              {isGroup2
                ? `Kỳ kê khai theo quý — Mẫu ${summary.declarationFormCode}`
                : `Kỳ kê khai cả năm — Mẫu ${summary.declarationFormCode}`}
            </h3>
          </div>
          {!isGroup2 && (
            <button
              type="button"
              className="tax-btn tax-btn--sm tax-btn--secondary"
              onClick={() => setShowGroup1Quarters((prev) => !prev)}
            >
              {showGroup1Quarters ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              <span>{showGroup1Quarters ? 'Ẩn đối chiếu 4 quý' : 'Xem đối chiếu 4 quý'}</span>
            </button>
          )}
        </div>

        <div className="tax-table-scroll">
          <table className="tax-data-table">
            <thead>
              <tr>
                <th>Kỳ kê khai</th>
                <th className="num">Doanh thu tính thuế</th>
                <th className="num">Thuế GTGT</th>
                <th className="num">Thuế TNCN</th>
                <th className="num">Tổng thuế</th>
                <th>Hạn nộp</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {!isGroup2 && (
                <tr>
                  <td>
                    <div className="tax-fw-600">{summary.annualFiling.periodLabel}</div>
                    <div className="tax-sub-reason">Mẫu {summary.declarationFormCode}</div>
                  </td>
                  <td className="num tax-fw-600">{formatMoney(summary.consolidatedAnnualRevenue)}</td>
                  <td className="num">{formatMoney(summary.totalVatAmount)}</td>
                  <td className="num">{formatMoney(summary.totalPitAmount)}</td>
                  <td className="num tax-fw-700 tax-text-teal">{formatMoney(summary.totalTaxAmount)}</td>
                  <td>{formatDate(summary.annualFiling.deadlineLocal)}</td>
                  <td>{renderStatusPill(summary.annualFiling.status, summary.annualFiling.isOverdue)}</td>
                  <td>
                    <div className="tax-inline-actions">
                      {canManageTax && (
                        <button
                          type="button"
                          disabled={isBusy}
                          title={
                            summary.annualFiling.status === 'Submitted'
                              ? 'Chuyển về trạng thái chưa nộp'
                              : 'Đánh dấu đã nộp tờ khai'
                          }
                          className={`tax-btn tax-btn--sm ${
                            summary.annualFiling.status === 'Submitted' ? 'tax-btn--secondary' : 'tax-btn--primary'
                          }`}
                          onClick={() =>
                            void onToggleFiling(
                              summary.year,
                              0,
                              summary.annualFiling.status === 'Submitted' ? 'Unsubmitted' : 'Submitted',
                            )
                          }
                        >
                          {summary.annualFiling.status === 'Submitted' ? 'Chưa nộp' : 'Đã nộp'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        className="tax-btn tax-btn--sm tax-btn--secondary"
                        onClick={() => void onExportExcel(summary.year)}
                      >
                        Xuất Excel
                      </button>
                    </div>
                  </td>
                </tr>
              )}

              {(isGroup2 || showGroup1Quarters) &&
                summary.quarters.map((q) => (
                  <tr key={q.quarter}>
                    <td>
                      <div className="tax-fw-600">{q.quarterLabel}</div>
                      {isGroup2 && <div className="tax-sub-reason">Mẫu {summary.declarationFormCode}</div>}
                    </td>
                    <td className="num">
                      <div className="tax-fw-600">{formatMoney(q.totalRevenue)}</div>
                      {(q.offPosTaxableRevenue > 0 || q.adjustmentNetDelta !== 0) && (
                        <div className="tax-sub-reason">
                          POS: {formatMoney(q.posNetRevenue)}
                          {q.offPosTaxableRevenue > 0 ? ` · Ngoài POS: ${formatMoney(q.offPosTaxableRevenue)}` : ''}
                          {q.adjustmentNetDelta !== 0 ? ` · Điều chỉnh: ${formatMoney(q.adjustmentNetDelta)}` : ''}
                        </div>
                      )}
                    </td>
                    <td className="num tax-fw-600">{formatMoney(q.vatAmount)}</td>
                    <td className="num tax-fw-600">{formatMoney(q.pitAmount)}</td>
                    <td className="num tax-fw-700 tax-text-teal">{formatMoney(q.totalTaxAmount)}</td>
                    <td>{formatDate(q.filingDeadlineLocal)}</td>
                    <td>{renderStatusPill(q.filingStatus, q.isOverdue)}</td>
                    <td>
                      <div className="tax-inline-actions">
                        {canManageTax && isGroup2 && (
                          <button
                            type="button"
                            disabled={isBusy}
                            title={
                              q.filingStatus === 'Submitted'
                                ? 'Chuyển về trạng thái chưa nộp'
                                : 'Đánh dấu đã nộp tờ khai'
                            }
                            className={`tax-btn tax-btn--sm ${
                              q.filingStatus === 'Submitted' ? 'tax-btn--secondary' : 'tax-btn--primary'
                            }`}
                            onClick={() =>
                              void onToggleFiling(
                                q.year,
                                q.quarter,
                                q.filingStatus === 'Submitted' ? 'Unsubmitted' : 'Submitted',
                              )
                            }
                          >
                            {q.filingStatus === 'Submitted' ? 'Chưa nộp' : 'Đã nộp'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          className="tax-btn tax-btn--sm tax-btn--secondary"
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

      {/* 3. Phân bổ doanh thu theo chi nhánh (6 cột gọn) */}
      <div className="tax-card-panel">
        <div className="tax-section-header">
          <div className="tax-section-title-inline">
            <Building2 size={16} className="tax-text-teal" />
            <h3>Phân bổ theo chi nhánh hoạt động</h3>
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
                <th className="num">Ước tính thuế</th>
              </tr>
            </thead>
            <tbody>
              {summary.branchBreakdowns.length === 0 ? (
                <tr>
                  <td colSpan={6} className="tax-empty-cell">
                    Chưa có doanh thu phát sinh trong năm {summary.year}.
                  </td>
                </tr>
              ) : (
                summary.branchBreakdowns.map((b) => (
                  <tr key={b.branchId}>
                    <td>{b.branchCode || '—'}</td>
                    <td className="tax-fw-600">{b.branchName || '—'}</td>
                    <td className="num">{formatMoney(b.vatTaxableRevenue)}</td>
                    <td className="num">{formatMoney(b.vatNonTaxableRevenue)}</td>
                    <td className="num tax-fw-600">{formatMoney(b.totalRevenue)}</td>
                    <td className="num tax-fw-600">
                      {formatMoney(b.estimatedVatAmount + b.estimatedPitAmount)}
                    </td>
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
