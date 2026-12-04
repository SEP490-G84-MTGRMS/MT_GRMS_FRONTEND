/**
 * Cụm thành phần hiển thị danh sách bảng tính lương (`PayslipToolbar` và `PayslipTable`)
 * dùng trong `PayslipManagementPage`:
 * - `PayslipToolbar`: thanh tiêu đề, bộ lọc tìm kiếm / chi nhánh / kỳ tháng / trạng thái,
 *   nút chi trả hàng loạt và dropdown thao tác (Tính lại lương, Xuất Excel).
 * - `PayslipTable`: bảng danh sách phiếu lương có checkbox chọn hàng loạt, overlay loading,
 *   banner báo lỗi, trạng thái rỗng kèm CTA khởi tạo kỳ lương và thao tác xem chi tiết / thanh toán nhanh.
 */
import React from 'react';
import {
  Search,
  Plus,
  CreditCard,
  MoreHorizontal,
  Download,
  RefreshCw,
  RotateCw,
  Building2,
  Inbox,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import type { ActiveBranch, PayslipDetailedRecord } from '../../../types';
import './PayslipList.css';

/**
 * Props đầu vào cho thanh tiêu đề và bộ lọc trang Bảng tính lương (`PayslipToolbar`).
 */
export interface PayslipToolbarProps {
  /** Cờ xác định người dùng có quyền quản trị/chủ cửa hàng để thao tác toàn chi nhánh hay không */
  isOwnerOrAdmin: boolean;
  /** Cờ đang tải lại danh sách phiếu lương */
  isLoading: boolean;
  /** Cờ đang chạy tiến trình tính lại các phiếu lương chưa thanh toán */
  isRecalculating: boolean;
  /** Chi nhánh hiện tại đang đồng bộ từ bộ chọn chi nhánh trên header hệ thống */
  activeBranch: ActiveBranch | null;
  /** Từ khóa tìm kiếm theo mã, tên nhân viên hoặc ghi chú */
  keyword: string;
  /** Callback cập nhật từ khóa tìm kiếm */
  onKeywordChange: (value: string) => void;
  /** Kỳ lương đang xem theo định dạng `YYYY-MM` */
  periodMonth: string;
  /** Tháng hiện tại theo định dạng `YYYY-MM` để so sánh highlight nút "Tháng này" */
  currentMonthIso: string;
  /** Nhãn hiển thị kỳ lương thân thiện (vd: `04/2026`) */
  monthLabel: string;
  /** Callback chuyển về kỳ tháng trước */
  onPrevMonth: () => void;
  /** Callback chuyển sang kỳ tháng sau */
  onNextMonth: () => void;
  /** Callback quay nhanh về kỳ tháng hiện tại */
  onCurrentMonth: () => void;
  /** Giá trị bộ lọc trạng thái thanh toán (`ALL` | `UNPAID` | `PAID`) */
  statusFilter: 'ALL' | 'UNPAID' | 'PAID';
  /** Callback thay đổi bộ lọc trạng thái thanh toán */
  onStatusFilterChange: (value: 'ALL' | 'UNPAID' | 'PAID') => void;
  /** Callback xóa toàn bộ bộ lọc và từ khóa tìm kiếm */
  onResetFilters: () => void;
  /** Callback tải lại dữ liệu bảng lương */
  onRefresh: () => void;
  /** Callback mở modal khởi tạo bảng lương mới */
  onOpenCreate: () => void;
  /** Số lượng phiếu lương đang được tick chọn để chi trả hàng loạt */
  selectedCount: number;
  /** Callback mở modal thanh toán hàng loạt cho các phiếu đã chọn */
  onOpenBatchPay: () => void;
  /** Cờ đóng/mở menu dropdown thao tác mở rộng */
  showActionDropdown: boolean;
  /** Callback bật/tắt menu dropdown thao tác mở rộng */
  onToggleActionDropdown: () => void;
  /** Ref DOM bọc dropdown để xử lý click-outside đóng menu */
  actionDropdownRef: React.RefObject<HTMLDivElement | null>;
  /** Callback chạy tính lại lương cho các phiếu chưa thanh toán trong kỳ */
  onRecalculateUnpaid: () => void;
  /** Callback xuất danh sách bảng lương ra file Excel */
  onExportExcel: () => void;
}

/**
 * Thanh tiêu đề và bộ lọc của trang Bảng tính lương (`PayslipManagementPage`):
 * gồm nút Tải lại, Khởi tạo bảng lương, ô tìm kiếm, badge chi nhánh đang đồng bộ,
 * bộ điều hướng kỳ tháng, bộ lọc trạng thái, nút Chi trả hàng loạt và dropdown Tính lại / Xuất Excel.
 */
export const PayslipToolbar: React.FC<PayslipToolbarProps> = ({
  isOwnerOrAdmin,
  isLoading,
  isRecalculating,
  activeBranch,
  keyword,
  onKeywordChange,
  periodMonth,
  currentMonthIso,
  monthLabel,
  onPrevMonth,
  onNextMonth,
  onCurrentMonth,
  statusFilter,
  onStatusFilterChange,
  onResetFilters,
  onRefresh,
  onOpenCreate,
  selectedCount,
  onOpenBatchPay,
  showActionDropdown,
  onToggleActionDropdown,
  actionDropdownRef,
  onRecalculateUnpaid,
  onExportExcel,
}) => {
  /** Cờ xác định người dùng đang áp dụng ít nhất 1 bộ lọc khác mặc định để kích hoạt nút "Đặt lại bộ lọc" */
  const hasActiveFilters =
    Boolean(keyword.trim()) || statusFilter !== 'ALL' || periodMonth !== currentMonthIso;

  return (
    <>
      {/* Header bar: Tiêu đề trang, nút Tải lại và nút Khởi tạo bảng lương */}
      <div className="psl-top-header">
        <h2 className="emp-header-title">
          <span>{isOwnerOrAdmin ? 'Bảng tính lương' : 'Phiếu lương của tôi'}</span>
        </h2>

        <div className="psl-top-actions">
          <button
            type="button"
            className="emp-btn emp-btn-secondary psl-btn-inline"
            onClick={onRefresh}
            disabled={isLoading}
            title="Tải lại dữ liệu"
          >
            <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
            <span>Tải lại</span>
          </button>

          {isOwnerOrAdmin && (
            <button
              type="button"
              className="emp-btn emp-btn-primary psl-btn-inline"
              onClick={onOpenCreate}
            >
              <Plus size={16} />
              <span>Khởi tạo bảng lương</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & toolbar: tìm kiếm, chi nhánh đồng bộ, điều hướng kỳ tháng, lọc trạng thái và nút hành động */}
      <div className="emp-header-bar">
        <div className="psl-filter-group">
          {isOwnerOrAdmin && (
            <div className="emp-search-box psl-search-box">
              <span className="emp-search-icon">
                <Search size={16} />
              </span>
              <input
                type="text"
                placeholder="Tìm theo mã, tên NV, ghi chú..."
                value={keyword}
                onChange={(e) => onKeywordChange(e.target.value)}
                className={`psl-search-input${keyword ? ' psl-search-input--has-value' : ''}`}
              />
              {keyword && (
                <button
                  type="button"
                  onClick={() => onKeywordChange('')}
                  className="psl-search-clear-btn"
                  title="Xóa tìm kiếm"
                >
                  ×
                </button>
              )}
            </div>
          )}

          {isOwnerOrAdmin && (
            <div
              className="psl-branch-badge"
              title="Chi nhánh được đồng bộ trực tiếp từ bộ chọn chi nhánh của hệ thống ở thanh điều hướng trên cùng"
            >
              <Building2 size={16} color="#0F766E" />
              <span>
                Chi nhánh:{' '}
                <strong className="psl-branch-name">
                  {activeBranch?.name || 'Tất cả chi nhánh'}
                </strong>
              </span>
            </div>
          )}

          {/* Điều hướng kỳ tháng */}
          <div className="emp-date-navigator">
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={onPrevMonth}
              title="Tháng trước"
            >
              &lt;
            </button>
            <span
              className="emp-date-navigator-label psl-date-label"
              onClick={onCurrentMonth}
              title="Nhấn để về tháng hiện tại"
            >
              {monthLabel}
            </span>
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={onNextMonth}
              title="Tháng sau"
            >
              &gt;
            </button>
          </div>

          <button
            type="button"
            className={`emp-btn emp-btn-secondary psl-current-month-btn${periodMonth === currentMonthIso ? ' psl-current-month-btn--active' : ''}`}
            onClick={onCurrentMonth}
            title="Quay về tháng hiện tại"
          >
            Tháng này
          </button>

          {isOwnerOrAdmin && (
            <select
              className="emp-filter-select psl-status-select"
              value={statusFilter}
              onChange={(e) => onStatusFilterChange(e.target.value as 'ALL' | 'UNPAID' | 'PAID')}
            >
              <option value="ALL">Tất cả trạng thái</option>
              <option value="UNPAID">Chưa thanh toán</option>
              <option value="PAID">Đã thanh toán</option>
            </select>
          )}

          {isOwnerOrAdmin && (
            <button
              type="button"
              disabled={!hasActiveFilters}
              onClick={onResetFilters}
              title="Xóa toàn bộ bộ lọc và từ khóa"
              className={`psl-reset-btn${hasActiveFilters ? ' psl-reset-btn--active' : ''}`}
            >
              <RotateCw size={13} />
              <span>Đặt lại bộ lọc</span>
            </button>
          )}
        </div>

        {/* Nút hành động: Chi trả hàng loạt và dropdown Tính lại lương / Xuất Excel */}
        <div className="emp-header-actions">
          {isOwnerOrAdmin && selectedCount > 0 && (
            <button
              type="button"
              className="emp-btn emp-btn-primary psl-batch-pay-btn"
              onClick={onOpenBatchPay}
            >
              <CreditCard size={15} />
              <span>Chi trả đã chọn ({selectedCount})</span>
            </button>
          )}

          <div ref={actionDropdownRef} className="psl-dropdown-wrapper">
            <button
              type="button"
              className="emp-btn emp-btn-secondary psl-dropdown-trigger"
              onClick={onToggleActionDropdown}
            >
              <MoreHorizontal size={18} />
            </button>

            {showActionDropdown && (
              <div className="psl-dropdown-menu">
                {isOwnerOrAdmin && (
                  <button
                    type="button"
                    className={`psl-dropdown-item psl-dropdown-item--recalc${isRecalculating ? ' psl-dropdown-item--disabled' : ''}`}
                    onClick={onRecalculateUnpaid}
                    disabled={isRecalculating}
                  >
                    <RefreshCw size={14} className={isRecalculating ? 'animate-spin' : ''} />
                    <span>
                      {isRecalculating ? 'Đang tính lại...' : `Tính lại lương kỳ ${monthLabel}`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  className="psl-dropdown-item"
                  onClick={onExportExcel}
                >
                  <Download size={14} />
                  <span>Xuất file Excel</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

/**
 * Props đầu vào cho bảng dữ liệu danh sách phiếu lương (`PayslipTable`).
 */
export interface PayslipTableProps {
  /** Cờ xác định người dùng có quyền quản trị/chủ cửa hàng để chọn hàng loạt và bấm thanh toán nhanh */
  isOwnerOrAdmin: boolean;
  /** Cờ đang tải dữ liệu danh sách phiếu lương */
  isLoading: boolean;
  /** Thông báo lỗi khi gọi API tải danh sách phiếu lương thất bại */
  errorMessage: string | null;
  /** Danh sách phiếu lương hiển thị trong bảng */
  payslips: PayslipDetailedRecord[];
  /** Danh sách ID các phiếu lương đang được chọn bằng checkbox */
  selectedIds: string[];
  /** Kỳ lương đang xem (`YYYY-MM`) */
  periodMonth: string;
  /** Tháng hiện tại (`YYYY-MM`) để hiện nút quay nhanh ở trạng thái rỗng */
  currentMonthIso: string;
  /** Nhãn kỳ lương hiển thị trong trạng thái rỗng và nút CTA */
  monthLabel: string;
  /** Callback thử tải lại dữ liệu khi có lỗi */
  onRetry: () => void;
  /** Callback chọn hoặc bỏ chọn toàn bộ dòng trên bảng */
  onSelectAll: (checked: boolean) => void;
  /** Callback đảo trạng thái chọn checkbox của một phiếu lương */
  onToggleRow: (id: string) => void;
  /** Callback mở modal xem chi tiết khi nhấn vào dòng phiếu lương */
  onViewDetail: (id: string) => void;
  /** Callback mở modal thanh toán nhanh cho phiếu lương chưa thanh toán */
  onPayRow: (item: PayslipDetailedRecord) => void;
  /** Callback chuyển kỳ lương về tháng hiện tại từ trạng thái rỗng */
  onResetToCurrentMonth: () => void;
  /** Callback mở modal khởi tạo bảng lương kỳ đang xem từ trạng thái rỗng */
  onOpenCreate: () => void;
}

/**
 * Định dạng số tiền sang chuẩn tiền tệ Việt Nam kèm ký hiệu đồng (vd: `12.500.000 ₫`).
 *
 * @param num Giá trị số tiền cần định dạng.
 * @returns Chuỗi tiền tệ VND đã làm tròn, hoặc `'0 ₫'` nếu rỗng.
 */
const formatVND = (num?: number) => {
  if (num === undefined || num === null) return '0\u00A0₫';
  return `${Math.round(num).toLocaleString('vi-VN')}\u00A0₫`;
};

/**
 * Chuyển đổi chuỗi ngày thanh toán (`YYYY-MM-DD` hoặc `YYYY-MM-DD HH:mm:ss`) sang định dạng `DD/MM/YYYY`.
 *
 * @param dateStr Chuỗi ngày từ API phiếu lương.
 * @returns Chuỗi ngày `DD/MM/YYYY`, chuỗi gốc nếu không đủ 3 phần, hoặc `'—'` nếu chưa có.
 */
const formatDate = (dateStr?: string) => {
  if (!dateStr) return '—';
  const cleanDate = dateStr.split(' ')[0];
  const parts = cleanDate.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return cleanDate;
};

/**
 * Bảng dữ liệu danh sách phiếu lương của `PayslipManagementPage`:
 * hiển thị banner báo lỗi có nút thử lại, overlay loading, trạng thái rỗng có CTA khởi tạo kỳ lương,
 * checkbox chọn thanh toán hàng loạt và liên kết mở chi tiết / thanh toán nhanh theo từng dòng.
 */
export const PayslipTable: React.FC<PayslipTableProps> = ({
  isOwnerOrAdmin,
  isLoading,
  errorMessage,
  payslips,
  selectedIds,
  periodMonth,
  currentMonthIso,
  monthLabel,
  onRetry,
  onSelectAll,
  onToggleRow,
  onViewDetail,
  onPayRow,
  onResetToCurrentMonth,
  onOpenCreate,
}) => {
  return (
    <>
      {/* Banner báo lỗi khi tải danh sách phiếu lương thất bại */}
      {errorMessage && (
        <div className="psl-error-banner">
          <div className="psl-error-content">
            <AlertCircle size={18} color="#DC2626" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="psl-retry-btn"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Khung bảng danh sách phiếu lương kèm overlay loading */}
      <div className="emp-table-container psl-table-container">
        {isLoading && (
          <div className="psl-loading-overlay">
            <Loader2 size={32} className="animate-spin" color="#0F766E" />
            <span className="psl-loading-text">
              Đang tải danh sách bảng lương...
            </span>
          </div>
        )}

        <table className="emp-table psl-table">
          <thead>
            <tr>
              {isOwnerOrAdmin && (
                <th className="psl-col-checkbox">
                  <input
                    type="checkbox"
                    className="psl-checkbox"
                    checked={payslips.length > 0 && selectedIds.length === payslips.length}
                    onChange={(e) => onSelectAll(e.target.checked)}
                  />
                </th>
              )}
              <th className="psl-col-code">Mã Payslip</th>
              <th className="psl-col-employee">Nhân viên</th>
              <th className="psl-col-period">Kỳ lương</th>
              <th className="psl-col-work">Công / Giờ</th>
              <th className="psl-col-earnings">Tổng thu nhập</th>
              <th className="psl-col-net">
                Thực nhận (Net)
              </th>
              <th className="psl-col-status">Trạng thái</th>
              <th className="psl-col-paid-at">Ngày trả</th>
            </tr>
          </thead>
          <tbody>
            {payslips.length === 0 && !isLoading ? (
              <tr>
                <td
                  colSpan={isOwnerOrAdmin ? 9 : 8}
                  className="psl-empty-cell"
                >
                  <div className="psl-empty-icon">
                    <Inbox size={36} color="#94A3B8" />
                  </div>
                  <div className="psl-empty-title">
                    Chưa có phiếu lương nào cho kỳ {monthLabel}
                  </div>
                  <div className="psl-empty-subtitle">
                    Hệ thống chưa tìm thấy phiếu lương đã tính trong kỳ này.
                  </div>
                  <div className="psl-empty-actions">
                    {periodMonth !== currentMonthIso && (
                      <button
                        type="button"
                        className="emp-btn emp-btn-secondary psl-empty-btn"
                        onClick={onResetToCurrentMonth}
                      >
                        Chuyển về tháng hiện tại
                      </button>
                    )}
                    {isOwnerOrAdmin && (
                      <button
                        type="button"
                        className="emp-btn emp-btn-primary psl-empty-btn"
                        onClick={onOpenCreate}
                      >
                        + Khởi tạo bảng lương {monthLabel}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ) : (
              payslips.map((item) => {
                const isSelected = selectedIds.includes(item.id);
                const isPaid = item.status === 'PAID';
                const initials = item.employeeName.split(' ').pop()?.charAt(0).toUpperCase() || 'E';

                return (
                  <tr
                    key={item.id}
                    onClick={() => onViewDetail(item.id)}
                    title="Nhấn để xem chi tiết phiếu lương"
                    className={`psl-row${isSelected ? ' psl-row--selected' : ''}`}
                  >
                    {isOwnerOrAdmin && (
                      <td
                        className="psl-cell-checkbox"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          className="psl-checkbox"
                          checked={isSelected}
                          onChange={() => onToggleRow(item.id)}
                        />
                      </td>
                    )}
                    <td className="psl-cell-code">
                      {item.payslipCode || `#${item.id.substring(0, 8)}`}
                    </td>
                    <td>
                      <div className="psl-emp-cell">
                        <div className="emp-avatar-cell psl-emp-avatar">
                          {initials}
                        </div>
                        <div className="psl-emp-info">
                          <div className="psl-emp-name">
                            {item.employeeName}
                          </div>
                          <div
                            className="psl-emp-branch"
                            title={item.branchName}
                          >
                            <Building2 size={12} color="#94A3B8" className="psl-icon-shrink" />
                            <span className="psl-emp-branch-text">
                              {item.branchName}
                            </span>
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="psl-cell-center">
                      <span className="psl-period-badge">
                        {item.periodMonth.split('-').length === 2
                          ? `Tháng ${item.periodMonth.split('-')[1]}/${item.periodMonth.split('-')[0]}`
                          : item.periodMonth}
                      </span>
                    </td>
                    <td className="psl-cell-work">
                      {item.salaryType === 'HOURLY' ? (
                        <span>
                          <strong>{item.totalWorkHours}</strong> giờ
                        </span>
                      ) : (
                        <span>
                          <strong>{item.workedDays}</strong> công
                        </span>
                      )}
                    </td>
                    <td className="psl-cell-earnings">
                      {formatVND(item.totalEarnings)}
                    </td>
                    <td className="psl-cell-net">
                      {formatVND(item.netSalary)}
                    </td>
                    <td className="psl-cell-center">
                      {isPaid ? (
                        <span className="psl-status-paid">
                          Đã thanh toán
                        </span>
                      ) : isOwnerOrAdmin ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPayRow(item);
                          }}
                          className="psl-status-unpaid-btn"
                          title="Chưa thanh toán — Nhấn để chi trả phiếu lương này"
                        >
                          Chưa thanh toán
                        </button>
                      ) : (
                        <span className="psl-status-unpaid">
                          Chưa thanh toán
                        </span>
                      )}
                    </td>
                    <td className="psl-cell-paid-at">
                      {formatDate(item.paidAt)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
};
