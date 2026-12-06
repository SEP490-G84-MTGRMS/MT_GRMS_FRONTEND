import type { FC } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FileJson,
  FilePlus,
  Search,
  Trash2,
} from 'lucide-react';
import { formatMoney, formatDate } from '../../finance/utils/formatters';
import type {
  EInvoiceAdjustmentType,
  EInvoiceDto,
  EInvoiceQuery,
  EInvoiceSubmissionStatus,
  PagedResult,
} from '../types/householdTax';

interface TaxEInvoiceTabProps {
  query: EInvoiceQuery;
  data: PagedResult<EInvoiceDto> | undefined;
  isLoading: boolean;
  canManageTax: boolean;
  onQueryChange: (patch: Partial<EInvoiceQuery>) => void;
  onViewDetail: (id: string) => void;
  onEditBuyer: (invoice: EInvoiceDto) => void;
  onCreateAdjustment: (originInvoice: EInvoiceDto) => void;
  onMarkSubmitted: (invoice: EInvoiceDto) => void;
  onDeleteDraft: (id: string) => Promise<void>;
  onExportJson: () => Promise<void>;
  onExportExcel: () => Promise<void>;
}

const ADJUSTMENT_LABELS: Record<EInvoiceAdjustmentType, string> = {
  Increase: 'Điều chỉnh tăng',
  Decrease: 'Điều chỉnh giảm',
  Info: 'Điều chỉnh thông tin',
};

export const TaxEInvoiceTab: FC<TaxEInvoiceTabProps> = ({
  query,
  data,
  isLoading,
  canManageTax,
  onQueryChange,
  onViewDetail,
  onEditBuyer,
  onCreateAdjustment,
  onMarkSubmitted,
  onDeleteDraft,
  onExportJson,
  onExportExcel,
}) => {
  const rows = data?.items ?? [];
  const totalItems = data?.totalItems ?? 0;
  const currentPage = data?.page ?? query.page ?? 1;
  const pageSize = data?.pageSize ?? query.pageSize ?? 50;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const invalidCountInView = rows.filter((r) => !r.isValidForSePay).length;

  return (
    <div className="tax-card-panel">
      <div className="tax-section-header">
        <div>
          <h3>Hóa đơn điện tử bán hàng (Mẫu 2 — Chuẩn SePay &amp; Nghị định 70/2025)</h3>
          <p>
            Quản lý vòng đời 2 trạng thái (Chưa nộp → Đã nộp), kiểm duyệt chặt thông tin trước khi xuất gói tệp nộp cổng hóa đơn.
          </p>
        </div>
        <div className="tax-inline-actions">
          <button
            type="button"
            className="kv-btn kv-btn--secondary"
            disabled={rows.length === 0 || invalidCountInView > 0}
            title={
              invalidCountInView > 0
                ? 'Còn hóa đơn chưa đạt chuẩn kiểm duyệt, vui lòng sửa trước khi xuất.'
                : 'Xuất bảng kê hóa đơn điện tử ra Excel'
            }
            onClick={() => void onExportExcel()}
          >
            <Download size={15} />
            <span>Xuất Excel bảng kê</span>
          </button>
          <button
            type="button"
            className="kv-btn kv-btn--primary"
            disabled={rows.length === 0 || invalidCountInView > 0}
            title={
              invalidCountInView > 0
                ? 'Còn hóa đơn chưa đạt chuẩn kiểm duyệt, vui lòng sửa trước khi xuất.'
                : 'Xuất gói dữ liệu JSON chuẩn SePay'
            }
            onClick={() => void onExportJson()}
          >
            <FileJson size={15} />
            <span>Xuất gói JSON chuẩn SePay</span>
          </button>
        </div>
      </div>

      {/* Cảnh báo chặn xuất khi có hóa đơn lỗi */}
      {invalidCountInView > 0 && (
        <div className="tax-warning-banner" role="alert">
          <AlertTriangle size={18} />
          <span>
            Có <strong>{invalidCountInView}</strong> hóa đơn trong danh sách hiện tại chưa đạt chuẩn kiểm duyệt. Hệ thống tạm khóa xuất tệp JSON/Excel cho đến khi bạn bổ sung hoặc sửa đủ thông tin bắt buộc.
          </span>
        </div>
      )}

      {/* Thanh lọc */}
      <div className="tax-filter-bar">
        <div className="tax-search-input-wrap">
          <Search size={15} />
          <input
            type="text"
            className="tax-input"
            placeholder="Tìm theo mã tham chiếu, số hóa đơn, tên hoặc MST người mua..."
            value={query.keyword ?? ''}
            onChange={(e) => onQueryChange({ keyword: e.target.value, page: 1 })}
          />
        </div>

        <input
          type="date"
          className="tax-input tax-date-input"
          value={query.fromDate ?? ''}
          aria-label="Từ ngày hóa đơn"
          onChange={(e) => onQueryChange({ fromDate: e.target.value || undefined, page: 1 })}
        />

        <select
          className="tax-select"
          value={query.submissionStatus ?? ''}
          onChange={(e) =>
            onQueryChange({
              submissionStatus: (e.target.value as EInvoiceSubmissionStatus) || undefined,
              page: 1,
            })
          }
          aria-label="Lọc trạng thái nộp"
        >
          <option value="">Tất cả trạng thái nộp</option>
          <option value="Unsubmitted">Chưa nộp</option>
          <option value="Submitted">Đã nộp</option>
        </select>

        <label className="tax-checkbox-label">
          <input
            type="checkbox"
            checked={Boolean(query.onlyInvalid)}
            onChange={(e) => onQueryChange({ onlyInvalid: e.target.checked, page: 1 })}
          />
          <span>Chỉ xem hóa đơn chưa đạt chuẩn</span>
        </label>
      </div>

      {/* Bảng hóa đơn */}
      <div className="tax-table-scroll">
        <table className="tax-data-table">
          <thead>
            <tr>
              <th>Mã tham chiếu</th>
              <th>Ký hiệu / Số HĐ</th>
              <th>Ngày lập</th>
              <th>Tính chất</th>
              <th>Người mua</th>
              <th className="num">Tổng tiền</th>
              <th>Kiểm duyệt dữ liệu</th>
              <th>Trạng thái nộp</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={9} className="tax-empty-cell">
                  Đang tải danh sách hóa đơn điện tử...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="tax-empty-cell">
                  Chưa có hóa đơn điện tử nào khớp điều kiện lọc.
                </td>
              </tr>
            ) : (
              rows.map((inv) => {
                const buyerDisplay =
                  inv.buyerType === 'Company'
                    ? inv.buyerLegalName || inv.buyerName || '—'
                    : inv.buyerName || 'Khách lẻ';
                const natureLabel =
                  inv.nature === 'Original'
                    ? 'Hóa đơn gốc'
                    : inv.adjustmentType
                      ? ADJUSTMENT_LABELS[inv.adjustmentType]
                      : 'Hóa đơn điều chỉnh';

                return (
                  <tr key={inv.id}>
                    <td className="fw-600">
                      {inv.referenceCode}
                      {inv.originalReferenceCode && (
                        <div className="tax-sub-reason">HĐ gốc: {inv.originalReferenceCode}</div>
                      )}
                    </td>
                    <td>
                      {inv.invoiceSymbol}
                      <div className="tax-sub-reason">Số: {inv.invoiceNumber ?? '—'}</div>
                    </td>
                    <td>{formatDate(inv.invoiceDate)}</td>
                    <td>{natureLabel}</td>
                    <td>
                      <div className="fw-600">{buyerDisplay}</div>
                      <div className="tax-sub-reason">
                        {inv.buyerType === 'Company'
                          ? `Doanh nghiệp · MST: ${inv.buyerTaxCode ?? '—'}`
                          : inv.buyerNationalId
                            ? `Cá nhân · CCCD: ${inv.buyerNationalId}`
                            : 'Cá nhân'}
                      </div>
                    </td>
                    <td className="num fw-600">{formatMoney(inv.amount)}</td>
                    <td>
                      {inv.isValidForSePay ? (
                        <span className="tax-status-pill submitted">
                          <CheckCircle2 size={13} />
                          <span>Đạt chuẩn</span>
                        </span>
                      ) : (
                        <div>
                          <span className="tax-status-pill overdue">
                            <AlertTriangle size={13} />
                            <span>Chưa đạt ({inv.validationErrors.length})</span>
                          </span>
                          <ul className="tax-error-list">
                            {inv.validationErrors.map((err, idx) => (
                              <li key={idx}>{err}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </td>
                    <td>
                      <span
                        className={`tax-status-pill ${
                          inv.submissionStatus === 'Submitted' ? 'submitted' : 'pending'
                        }`}
                      >
                        {inv.submissionStatus === 'Submitted' ? 'Đã nộp' : 'Chưa nộp'}
                      </span>
                    </td>
                    <td>
                      <div className="tax-inline-actions">
                        <button
                          type="button"
                          className="tax-link-btn"
                          onClick={() => onViewDetail(inv.id)}
                        >
                          <Eye size={13} />
                          <span>Chi tiết</span>
                        </button>

                        {canManageTax && inv.submissionStatus === 'Unsubmitted' && (
                          <>
                            <button
                              type="button"
                              className="tax-link-btn"
                              onClick={() => onEditBuyer(inv)}
                            >
                              <Edit3 size={13} />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              className="tax-link-btn"
                              disabled={!inv.isValidForSePay}
                              onClick={() => onMarkSubmitted(inv)}
                            >
                              <FileCheck2 size={13} />
                              <span>Đã nộp</span>
                            </button>
                            <button
                              type="button"
                              className="tax-link-btn danger"
                              onClick={() => void onDeleteDraft(inv.id)}
                            >
                              <Trash2 size={13} />
                              <span>Xóa</span>
                            </button>
                          </>
                        )}

                        {canManageTax &&
                          inv.submissionStatus === 'Submitted' &&
                          inv.nature === 'Original' && (
                            <button
                              type="button"
                              className="tax-link-btn"
                              onClick={() => onCreateAdjustment(inv)}
                            >
                              <FilePlus size={13} />
                              <span>Điều chỉnh</span>
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Phân trang */}
      <div className="tax-pagination-bar">
        <span>
          Tổng {totalItems} hóa đơn · Trang {currentPage} / {totalPages}
        </span>
        <div className="tax-inline-actions">
          <button
            type="button"
            className="kv-btn kv-btn--secondary"
            disabled={currentPage <= 1}
            onClick={() => onQueryChange({ page: currentPage - 1 })}
          >
            Trang trước
          </button>
          <button
            type="button"
            className="kv-btn kv-btn--secondary"
            disabled={currentPage >= totalPages}
            onClick={() => onQueryChange({ page: currentPage + 1 })}
          >
            Trang sau
          </button>
        </div>
      </div>
    </div>
  );
};

