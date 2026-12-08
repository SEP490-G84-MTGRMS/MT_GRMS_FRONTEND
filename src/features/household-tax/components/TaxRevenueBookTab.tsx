import { useEffect, useMemo, useState, type FC } from 'react';
import { AlertTriangle, Ban, FilePlus2, RotateCcw, Search } from 'lucide-react';
import { SelectDropdown, TablePagination, type SelectDropdownOption } from '../../../components/common';
import { useActiveBranchStore, type ActiveBranchOption } from '../../../stores/useActiveBranchStore';
import { formatDate, formatMoney } from '../../../utils/formatters';
import type {
  PagedResult,
  TaxRevenueBookQuery,
  TaxRevenueBookRowDto,
} from '../types/householdTax';

interface TaxRevenueBookTabProps {
  bookCode: string;
  query: TaxRevenueBookQuery;
  data: PagedResult<TaxRevenueBookRowDto> | undefined;
  branches?: ActiveBranchOption[];
  isLoading: boolean;
  isError: boolean;
  errorMessage: string;
  isBusy: boolean;
  canManageTax: boolean;
  onRetry: () => void;
  onQueryChange: (patch: Partial<TaxRevenueBookQuery>) => void;
  onExcludeOrder: (row: TaxRevenueBookRowDto) => void;
  onRestoreOrder: (orderId: string) => Promise<void>;
  onCreateEInvoice: (orderId: string) => Promise<void>;
}

const SOURCE_LABELS: Record<TaxRevenueBookRowDto['sourceKind'], string> = {
  POS_ORDER: 'Đơn bán hàng POS',
  CASHBOOK_RECEIPT: 'Thu ngoài POS',
  EINVOICE_ADJUSTMENT: 'Điều chỉnh HĐĐT',
};

const QUARTER_OPTIONS: readonly SelectDropdownOption[] = [
  { value: '', label: 'Tất cả 4 quý' },
  { value: '1', label: 'Quý 1' },
  { value: '2', label: 'Quý 2' },
  { value: '3', label: 'Quý 3' },
  { value: '4', label: 'Quý 4' },
];

export const TaxRevenueBookTab: FC<TaxRevenueBookTabProps> = ({
  bookCode,
  query,
  data,
  branches,
  isLoading,
  isError,
  errorMessage,
  isBusy,
  canManageTax,
  onRetry,
  onQueryChange,
  onExcludeOrder,
  onRestoreOrder,
  onCreateEInvoice,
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

  return (
    <div className="tax-card-panel tax-card-panel--table">
      <div className="tax-section-header">
        <h3>{bookCode ? `Sổ chi tiết doanh thu bán hàng — Mẫu ${bookCode}` : 'Sổ chi tiết doanh thu bán hàng'}</h3>
        <span className="tax-branch-scope-note">Tờ khai thuế luôn hợp nhất toàn chuỗi</span>
      </div>

      {/* Bộ lọc */}
      <div className="tax-filter-bar">
        <div className="tax-search-input-wrap">
          <Search size={15} />
          <input
            type="text"
            className="tax-input"
            placeholder="Tìm theo mã chứng từ hoặc ghi chú..."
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
          ariaLabel="Chọn quý tra cứu"
          value={query.quarter ? String(query.quarter) : ''}
          options={QUARTER_OPTIONS}
          minWidth={140}
          onChange={(val) =>
            onQueryChange({
              quarter: val ? Number(val) : undefined,
              page: 1,
            })
          }
        />

        <label className="tax-checkbox-label">
          <input
            type="checkbox"
            checked={Boolean(query.includeExcluded)}
            onChange={(e) => onQueryChange({ includeExcluded: e.target.checked, page: 1 })}
          />
          <span>Hiển thị cả đơn nội bộ đã loại trừ</span>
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

      {/* Bảng dữ liệu */}
      <div className="tax-table-scroll tax-table-scroll--bounded">
        <table className="tax-data-table">
          <thead>
            <tr>
              <th>Ngày</th>
              <th>Mã chứng từ</th>
              <th>Nguồn dữ liệu</th>
              <th>Chi nhánh</th>
              <th className="num">Doanh thu thuần</th>
              <th className="num">Chịu GTGT 1%</th>
              <th className="num">Không chịu GTGT</th>
              <th>Hóa đơn điện tử</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={9} className="tax-empty-cell">
                  Đang tải sổ doanh thu...
                </td>
              </tr>
            ) : isError && rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="tax-empty-cell">
                  Không thể hiển thị dữ liệu sổ doanh thu do lỗi kết nối.
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="tax-empty-cell">
                  Không có chứng từ doanh thu nào khớp điều kiện lọc.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={`${row.sourceKind}-${row.sourceId}`} className={row.isExcluded ? 'row-excluded' : ''}>
                  <td>{formatDate(row.documentDate)}</td>
                  <td>
                    <div className="tax-fw-600">{row.documentCode}</div>
                    {row.description && (
                      <div className="tax-sub-reason">{row.description}</div>
                    )}
                    {row.sourceKind === 'EINVOICE_ADJUSTMENT' && (
                      <div className="tax-badge tax-badge--info">
                        Kê khai về kỳ hóa đơn gốc (TT 152/2025)
                      </div>
                    )}
                    {row.isExcluded && row.excludeReason && (
                      <div className="tax-sub-reason">Đã loại: {row.excludeReason}</div>
                    )}
                  </td>
                  <td>{SOURCE_LABELS[row.sourceKind]}</td>
                  <td>{row.branchName ?? '—'}</td>
                  <td className="num tax-fw-600">{formatMoney(row.netAmount)}</td>
                  <td className="num">{formatMoney(row.vatTaxableAmount)}</td>
                  <td className="num">{formatMoney(row.vatNonTaxableAmount)}</td>
                  <td>
                    {row.eInvoiceReferenceCode ? (
                      <div className="tax-inline-actions">
                        <span className="tax-fw-600">{row.eInvoiceReferenceCode}</span>
                        <span
                          className={`tax-status-pill ${
                            row.eInvoiceStatus === 'Submitted' ? 'submitted' : 'pending'
                          }`}
                        >
                          {row.eInvoiceStatus === 'Submitted' ? 'Đã nộp' : 'Chưa nộp'}
                        </span>
                      </div>
                    ) : (
                      <span className="tax-muted-text">Chưa lập</span>
                    )}
                  </td>
                  <td>
                    <div className="tax-inline-actions">
                      {canManageTax && row.sourceKind === 'POS_ORDER' && !row.isExcluded && !row.eInvoiceId && (
                        <button
                          type="button"
                          disabled={isBusy}
                          className="tax-btn tax-btn--sm tax-btn--primary"
                          onClick={() => void onCreateEInvoice(row.sourceId)}
                        >
                          <FilePlus2 size={13} />
                          <span>Lập HĐĐT</span>
                        </button>
                      )}
                      {canManageTax && row.sourceKind === 'POS_ORDER' && !row.isExcluded && (
                        <button
                          type="button"
                          disabled={isBusy || Boolean(row.eInvoiceId)}
                          title={
                            row.eInvoiceId
                              ? 'Đơn hàng đã lập hóa đơn điện tử nên không thể loại trừ khỏi sổ doanh thu.'
                              : 'Loại trừ đơn hàng nội bộ khỏi sổ doanh thu thuế'
                          }
                          className="tax-btn tax-btn--sm tax-btn--danger-outline"
                          onClick={() => onExcludeOrder(row)}
                        >
                          <Ban size={13} />
                          <span>Loại nội bộ</span>
                        </button>
                      )}
                      {canManageTax && row.sourceKind === 'POS_ORDER' && row.isExcluded && (
                        <button
                          type="button"
                          disabled={isBusy}
                          className="tax-btn tax-btn--sm tax-btn--secondary"
                          onClick={() => void onRestoreOrder(row.sourceId)}
                        >
                          <RotateCcw size={13} />
                          <span>Khôi phục</span>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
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
        itemLabel="chứng từ"
        isLoading={isLoading}
        onPageChange={(nextPage) => onQueryChange({ page: nextPage })}
        onPageSizeChange={(nextSize) => onQueryChange({ pageSize: nextSize, page: 1 })}
      />
    </div>
  );
};
