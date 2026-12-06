import type { FC } from 'react';
import { FilePlus2, RotateCcw, Ban, Search } from 'lucide-react';
import { formatMoney, formatDate } from '../../finance/utils/formatters';
import type {
  PagedResult,
  TaxRevenueBookQuery,
  TaxRevenueBookRowDto,
} from '../types/householdTax';

interface TaxRevenueBookTabProps {
  bookCode: string;
  query: TaxRevenueBookQuery;
  data: PagedResult<TaxRevenueBookRowDto> | undefined;
  isLoading: boolean;
  canManageTax: boolean;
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

export const TaxRevenueBookTab: FC<TaxRevenueBookTabProps> = ({
  bookCode,
  query,
  data,
  isLoading,
  canManageTax,
  onQueryChange,
  onExcludeOrder,
  onRestoreOrder,
  onCreateEInvoice,
}) => {
  const rows = data?.items ?? [];
  const totalItems = data?.totalItems ?? 0;
  const currentPage = data?.page ?? query.page ?? 1;
  const pageSize = data?.pageSize ?? query.pageSize ?? 50;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  return (
    <div className="tax-card-panel">
      <div className="tax-section-header">
        <div>
          <h3>Sổ chi tiết doanh thu bán hàng — Mẫu {bookCode}</h3>
          <p>
            Tổng hợp minh bạch mọi đơn hàng POS hợp lệ, phiếu thu ngoài POS tính thuế và hóa đơn điều chỉnh theo Thông tư 152/2025/TT-BTC.
          </p>
        </div>
      </div>

      {/* Bộ lọc */}
      <div className="tax-filter-bar">
        <div className="tax-search-input-wrap">
          <Search size={15} />
          <input
            type="text"
            className="tax-input"
            placeholder="Tìm theo mã chứng từ hoặc ghi chú..."
            value={query.keyword ?? ''}
            onChange={(e) => onQueryChange({ keyword: e.target.value, page: 1 })}
          />
        </div>

        <select
          className="tax-select"
          value={query.quarter ?? ''}
          onChange={(e) =>
            onQueryChange({
              quarter: e.target.value ? Number(e.target.value) : undefined,
              page: 1,
            })
          }
          aria-label="Chọn quý tra cứu"
        >
          <option value="">Tất cả 4 quý</option>
          <option value="1">Quý 1</option>
          <option value="2">Quý 2</option>
          <option value="3">Quý 3</option>
          <option value="4">Quý 4</option>
        </select>

        <label className="tax-checkbox-label">
          <input
            type="checkbox"
            checked={Boolean(query.includeExcluded)}
            onChange={(e) => onQueryChange({ includeExcluded: e.target.checked, page: 1 })}
          />
          <span>Hiển thị cả đơn nội bộ đã loại trừ</span>
        </label>
      </div>

      {/* Bảng dữ liệu */}
      <div className="tax-table-scroll">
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
                  <td className="fw-600">
                    {row.documentCode}
                    {row.isExcluded && row.excludeReason && (
                      <div className="tax-sub-reason">Đã loại: {row.excludeReason}</div>
                    )}
                  </td>
                  <td>{SOURCE_LABELS[row.sourceKind]}</td>
                  <td>{row.branchName ?? '—'}</td>
                  <td className="num fw-600">{formatMoney(row.netAmount)}</td>
                  <td className="num">{formatMoney(row.vatTaxableAmount)}</td>
                  <td className="num">{formatMoney(row.vatNonTaxableAmount)}</td>
                  <td>
                    {row.eInvoiceReferenceCode ? (
                      <span
                        className={`tax-status-pill ${
                          row.eInvoiceStatus === 'Submitted' ? 'submitted' : 'pending'
                        }`}
                      >
                        {row.eInvoiceReferenceCode} ({row.eInvoiceStatus === 'Submitted' ? 'Đã nộp' : 'Chưa nộp'})
                      </span>
                    ) : (
                      <span className="tax-muted-text">Chưa lập</span>
                    )}
                  </td>
                  <td>
                    <div className="tax-inline-actions">
                      {canManageTax && row.sourceKind === 'POS_ORDER' && !row.isExcluded && !row.eInvoiceId && (
                        <button
                          type="button"
                          className="tax-link-btn"
                          onClick={() => void onCreateEInvoice(row.sourceId)}
                        >
                          <FilePlus2 size={13} />
                          <span>Lập HĐĐT</span>
                        </button>
                      )}
                      {canManageTax && row.sourceKind === 'POS_ORDER' && !row.isExcluded && (
                        <button
                          type="button"
                          className="tax-link-btn danger"
                          onClick={() => onExcludeOrder(row)}
                        >
                          <Ban size={13} />
                          <span>Loại nội bộ</span>
                        </button>
                      )}
                      {canManageTax && row.sourceKind === 'POS_ORDER' && row.isExcluded && (
                        <button
                          type="button"
                          className="tax-link-btn"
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

      {/* Phân trang */}
      <div className="tax-pagination-bar">
        <span>
          Tổng {totalItems} chứng từ · Trang {currentPage} / {totalPages}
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

