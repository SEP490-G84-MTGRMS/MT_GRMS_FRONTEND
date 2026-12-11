import { useEffect, useMemo, useState, type FC } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Eye,
  FileCheck2,
  FileJson,
  FilePlus,
  FileSpreadsheet,
  Search,
  Trash2,
} from 'lucide-react';
import { SelectDropdown, TablePagination, type SelectDropdownOption } from '../../../components/common';
import { useActiveBranchStore, type ActiveBranchOption } from '../../../stores/useActiveBranchStore';
import { formatDate, formatMoney } from '../../../utils/formatters';
import type {
  EInvoiceAdjustmentType,
  EInvoiceDto,
  EInvoicePagedResult,
  EInvoiceQuery,
  EInvoiceSubmissionStatus,
} from '../types/householdTax';

interface TaxEInvoiceTabProps {
  query: EInvoiceQuery;
  data: EInvoicePagedResult | undefined;
  branches?: ActiveBranchOption[];
  isLoading: boolean;
  isError: boolean;
  errorMessage: string;
  isExporting: boolean;
  isBusy: boolean;
  canManageTax: boolean;
  onRetry: () => void;
  onQueryChange: (patch: Partial<EInvoiceQuery>) => void;
  onViewDetail: (id: string) => void;
  onEditBuyer: (invoice: EInvoiceDto) => void;
  onCreateAdjustment: (originInvoice: EInvoiceDto) => void;
  onMarkSubmitted: (invoice: EInvoiceDto) => void;
  onRequestDelete: (invoice: EInvoiceDto) => void;
  onExportExcel: (keywordOverride?: string) => Promise<void>;
  onExportJson: (keywordOverride?: string) => Promise<void>;
}

const ADJUSTMENT_LABELS: Record<EInvoiceAdjustmentType, string> = {
  Increase: 'Điều chỉnh tăng',
  Decrease: 'Điều chỉnh giảm',
  Info: 'Điều chỉnh thông tin',
};

const SUBMISSION_STATUS_OPTIONS: readonly SelectDropdownOption[] = [
  { value: '', label: 'Tất cả trạng thái nộp' },
  { value: 'Unsubmitted', label: 'Chưa nộp' },
  { value: 'Submitted', label: 'Đã nộp' },
];

const QUARTER_OPTIONS: readonly SelectDropdownOption[] = [
  { value: '', label: 'Tất cả 4 quý' },
  { value: '1', label: 'Quý 1' },
  { value: '2', label: 'Quý 2' },
  { value: '3', label: 'Quý 3' },
  { value: '4', label: 'Quý 4' },
];

export const TaxEInvoiceTab: FC<TaxEInvoiceTabProps> = ({
  query,
  data,
  branches,
  isLoading,
  isError,
  errorMessage,
  isExporting,
  isBusy,
  canManageTax,
  onRetry,
  onQueryChange,
  onViewDetail,
  onEditBuyer,
  onCreateAdjustment,
  onMarkSubmitted,
  onRequestDelete,
  onExportExcel,
  onExportJson,
}) => {
  const storeBranches = useActiveBranchStore((s) => s.branches);
  const effectiveBranches = branches ?? storeBranches;
  const branchOptions = useMemo<SelectDropdownOption[]>(
    () => [
      { value: '', label: 'Tất cả chi nhánh' },
      ...effectiveBranches.map((b) => ({
        value: b.id,
        label: b.code ? `${b.code} — ${b.name}` : b.name,
      })),
    ],
    [effectiveBranches],
  );

  const [keywordDraft, setKeywordDraft] = useState(query.keyword ?? '');

  useEffect(() => {
    setKeywordDraft(query.keyword ?? '');
  }, [query.keyword]);

  useEffect(() => {
    const trimmed = keywordDraft.trim();
    const current = (query.keyword ?? '').trim();
    if (trimmed === current) return;

    const timer = window.setTimeout(() => {
      onQueryChange({ keyword: keywordDraft, page: 1 });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [keywordDraft, query.keyword, onQueryChange]);

  const rows = data?.items ?? [];
  const totalItems = data?.totalItems ?? 0;
  const currentPage = data?.page ?? query.page ?? 1;
  const pageSize = data?.pageSize ?? query.pageSize ?? 50;
  const invalidCountInView = rows.filter((r) => !r.isValidForSePay).length;
  const totalInvalidCount = data?.totalInvalidCount ?? invalidCountInView;
  const hasGlobalInvalidCount = data?.totalInvalidCount !== undefined;
  const hasMultiplePages = totalItems > pageSize;

  const effectiveYear = query.year ?? new Date().getFullYear();
  const yearMinDate = `${effectiveYear}-01-01`;
  const yearMaxDate = `${effectiveYear}-12-31`;
  const fromMaxDate = query.toDate && query.toDate <= yearMaxDate ? query.toDate : yearMaxDate;
  const toMinDate = query.fromDate && query.fromDate >= yearMinDate ? query.fromDate : yearMinDate;

  return (
    <div className="tax-card-panel tax-card-panel--table">
      <div className="tax-section-header">
        <div>
          <h3>Hóa đơn điện tử bán hàng (Mẫu 2 — Chuẩn SePay &amp; Nghị định 70/2025)</h3>
          <span className="tax-branch-scope-note">Tờ khai thuế luôn hợp nhất toàn chuỗi</span>
        </div>
        <div className="tax-inline-actions">
          <button
            type="button"
            className="tax-btn tax-btn--secondary"
            disabled={isExporting || rows.length === 0 || totalInvalidCount > 0}
            title={
              totalInvalidCount > 0
                ? 'Còn hóa đơn chưa đạt chuẩn kiểm duyệt, vui lòng sửa trước khi xuất.'
                : 'Xuất bảng kê hóa đơn điện tử ra tệp Excel (.xlsx)'
            }
            onClick={() => {
              if (keywordDraft.trim() !== (query.keyword ?? '').trim()) {
                onQueryChange({ keyword: keywordDraft, page: 1 });
              }
              void onExportExcel(keywordDraft);
            }}
          >
            <FileSpreadsheet size={15} />
            <span>{isExporting ? 'Đang xuất...' : 'Xuất Excel'}</span>
          </button>
          <button
            type="button"
            className="tax-btn tax-btn--primary"
            disabled={isExporting || rows.length === 0 || totalInvalidCount > 0}
            title={
              totalInvalidCount > 0
                ? 'Còn hóa đơn chưa đạt chuẩn kiểm duyệt, vui lòng sửa trước khi xuất.'
                : 'Xuất gói dữ liệu JSON chuẩn SePay'
            }
            onClick={() => {
              if (keywordDraft.trim() !== (query.keyword ?? '').trim()) {
                onQueryChange({ keyword: keywordDraft, page: 1 });
              }
              void onExportJson(keywordDraft);
            }}
          >
            <FileJson size={15} />
            <span>{isExporting ? 'Đang xuất...' : 'Xuất gói Json'}</span>
          </button>
        </div>
      </div>

      {/* Cảnh báo chặn xuất khi có hóa đơn lỗi */}
      {totalInvalidCount > 0 && (
        <div className="tax-warning-banner" role="alert">
          <AlertTriangle size={18} />
          <span>
            Có <strong>{totalInvalidCount}</strong> hóa đơn{' '}
            {hasGlobalInvalidCount || !hasMultiplePages ? 'trong bộ lọc hiện tại' : 'trên trang hiện tại'} chưa đạt chuẩn kiểm duyệt. Hệ thống tạm khóa xuất tệp Excel / JSON cho đến khi bạn bổ sung hoặc sửa đủ thông tin bắt buộc.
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
            value={keywordDraft}
            onChange={(e) => setKeywordDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onQueryChange({ keyword: keywordDraft, page: 1 });
              }
            }}
          />
        </div>

        <SelectDropdown
          ariaLabel="Lọc theo chi nhánh"
          value={query.branchId ?? ''}
          options={branchOptions}
          minWidth={172}
          onChange={(val) =>
            onQueryChange({
              branchId: val || undefined,
              page: 1,
            })
          }
        />

        <SelectDropdown
          ariaLabel="Chọn quý lập hóa đơn"
          value={query.quarter ? String(query.quarter) : ''}
          options={QUARTER_OPTIONS}
          minWidth={136}
          onChange={(val) =>
            onQueryChange({
              quarter: val ? Number(val) : undefined,
              page: 1,
            })
          }
        />

        <input
          type="date"
          className="tax-input tax-date-input"
          min={yearMinDate}
          max={fromMaxDate}
          value={query.fromDate ?? ''}
          aria-label="Từ ngày hóa đơn"
          title="Từ ngày lập hóa đơn"
          onChange={(e) => onQueryChange({ fromDate: e.target.value || undefined, page: 1 })}
        />

        <input
          type="date"
          className="tax-input tax-date-input"
          min={toMinDate}
          max={yearMaxDate}
          value={query.toDate ?? ''}
          aria-label="Đến ngày hóa đơn"
          title="Đến ngày lập hóa đơn"
          onChange={(e) => onQueryChange({ toDate: e.target.value || undefined, page: 1 })}
        />

        <SelectDropdown
          ariaLabel="Lọc trạng thái nộp"
          value={query.submissionStatus ?? ''}
          options={SUBMISSION_STATUS_OPTIONS}
          minWidth={172}
          onChange={(val) =>
            onQueryChange({
              submissionStatus: (val as EInvoiceSubmissionStatus) || undefined,
              page: 1,
            })
          }
        />

        <label className="tax-checkbox-label">
          <input
            type="checkbox"
            checked={Boolean(query.onlyInvalid)}
            onChange={(e) => onQueryChange({ onlyInvalid: e.target.checked, page: 1 })}
          />
          <span>Chỉ xem hóa đơn chưa đạt chuẩn</span>
        </label>
      </div>

      {isError && (
        <div className="tax-error-banner" role="alert">
          <AlertTriangle size={16} />
          <span className="tax-error-banner-text">{errorMessage}</span>
          <button type="button" className="tax-btn tax-btn--sm tax-btn--secondary" onClick={onRetry}>
            Thử lại
          </button>
        </div>
      )}

      {/* Bảng hóa đơn */}
      <div className="tax-table-scroll tax-table-scroll--bounded">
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
            ) : isError && rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="tax-empty-cell">
                  Không thể tải danh sách hóa đơn điện tử do lỗi kết nối.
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
                    : inv.buyerName || '—';
                const natureLabel =
                  inv.nature === 'Original'
                    ? 'Hóa đơn gốc'
                    : inv.adjustmentType
                      ? ADJUSTMENT_LABELS[inv.adjustmentType]
                      : 'Hóa đơn điều chỉnh';

                return (
                  <tr key={inv.id}>
                    <td className="tax-fw-600">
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
                      <div className="tax-fw-600">{buyerDisplay}</div>
                      <div className="tax-sub-reason">
                        {inv.buyerType === 'Company'
                          ? `Doanh nghiệp · MST: ${inv.buyerTaxCode ?? '—'}`
                          : inv.buyerNationalId
                            ? `Cá nhân · CCCD: ${inv.buyerNationalId}`
                            : 'Cá nhân'}
                      </div>
                    </td>
                    <td className="num tax-fw-600">{formatMoney(inv.amount)}</td>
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
                          className="tax-btn tax-btn--sm tax-btn--secondary"
                          onClick={() => onViewDetail(inv.id)}
                        >
                          <Eye size={13} />
                          <span>Chi tiết</span>
                        </button>

                        {canManageTax && inv.submissionStatus === 'Unsubmitted' && (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              className="tax-btn tax-btn--sm tax-btn--secondary"
                              onClick={() => onEditBuyer(inv)}
                            >
                              <Edit3 size={13} />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              className="tax-btn tax-btn--sm tax-btn--primary"
                              disabled={isBusy || !inv.isValidForSePay}
                              onClick={() => onMarkSubmitted(inv)}
                            >
                              <FileCheck2 size={13} />
                              <span>Đã nộp</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              className="tax-btn tax-btn--sm tax-btn--danger-outline"
                              onClick={() => onRequestDelete(inv)}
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
                              disabled={isBusy}
                              className="tax-btn tax-btn--sm tax-btn--secondary"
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

      {/* Phân trang dùng chung */}
      <TablePagination
        currentPage={currentPage}
        pageSize={pageSize}
        totalItems={totalItems}
        pageSizeOptions={[20, 50, 100]}
        itemLabel="hóa đơn"
        isLoading={isLoading}
        onPageChange={(nextPage) => onQueryChange({ page: nextPage })}
        onPageSizeChange={(nextSize) => onQueryChange({ pageSize: nextSize, page: 1 })}
      />
    </div>
  );
};
