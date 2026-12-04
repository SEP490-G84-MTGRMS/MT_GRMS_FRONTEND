/**
 * Nhóm giao diện hiển thị danh sách nhân viên (`EmployeeListView`), bao gồm:
 * - `EmployeeListToolbar`: thanh tìm kiếm, bộ lọc chi nhánh/trạng thái và nhóm nút thao tác nhanh.
 * - `EmployeeListTable`: bảng dữ liệu nhân viên kèm trạng thái tải/rỗng, chọn nhiều dòng và phân trang.
 */
import React from 'react';
import {
  Search,
  Plus,
  ClipboardCheck,
  MoreHorizontal,
  Download,
  RotateCw,
  Building2,
  Clock,
  User,
  AlertTriangle,
  Trash2,
} from 'lucide-react';
import type { ActiveBranch, Employee } from '../../../types';
import { TablePagination } from '../../../../../components/common';
import './EmployeeListView.css';

// ============================================================================
// 1. EmployeeListToolbar — Thanh công cụ lọc và thao tác danh sách nhân viên
// ============================================================================

/**
 * Props đầu vào cho thanh công cụ `EmployeeListToolbar`.
 */
export interface EmployeeListToolbarProps {
  /** Từ khóa tìm kiếm hiện tại (theo mã, tên hoặc số điện thoại nhân viên) */
  searchTerm: string;
  /** Callback cập nhật từ khóa tìm kiếm khi người dùng gõ */
  onSearchTermChange: (value: string) => void;
  /** Callback kích hoạt tìm kiếm ngay khi người dùng nhấn phím Enter */
  onSearchEnter: () => void;
  /** Callback xóa nhanh toàn bộ từ khóa tìm kiếm */
  onClearSearch: () => void;
  /** Chi nhánh đang được chọn từ thanh điều hướng hệ thống (`null` nghĩa là tất cả chi nhánh) */
  activeBranch: ActiveBranch | null;
  /** Giá trị bộ lọc trạng thái làm việc (`all` | `active` | `inactive`) */
  statusFilter: 'all' | 'active' | 'inactive';
  /** Callback thay đổi bộ lọc trạng thái làm việc */
  onStatusFilterChange: (value: 'all' | 'active' | 'inactive') => void;
  /** Callback đặt lại toàn bộ bộ lọc và từ khóa về mặc định */
  onResetFilters: () => void;
  /** Callback mở modal thêm mới nhân viên */
  onCreateNew: () => void;
  /** Callback mở modal duyệt các yêu cầu đang chờ xử lý */
  onOpenApprovalModal: () => void;
  /** Số lượng yêu cầu đang chờ duyệt dùng để hiển thị badge đếm */
  pendingRequestCount: number;
  /** Trạng thái mở/đóng của menu thao tác mở rộng (dropdown dấu ba chấm) */
  showActionDropdown: boolean;
  /** Callback bật/tắt menu thao tác mở rộng */
  onToggleActionDropdown: () => void;
  /** Ref trỏ tới vùng chứa dropdown để xử lý đóng khi nhấn ra ngoài */
  actionDropdownRef: React.RefObject<HTMLDivElement | null>;
  /** Callback xuất danh sách nhân viên ra tệp Excel */
  onExportExcel: () => void;
  /** Callback điều hướng sang trang cấu hình ca làm việc */
  onNavigateShiftConfig: () => void;
}

/**
 * Thanh công cụ phía trên bảng danh sách nhân viên.
 * Cung cấp ô tìm kiếm, hiển thị chi nhánh đồng bộ từ layout, bộ lọc trạng thái,
 * nút đặt lại bộ lọc cùng các nút thao tác (Thêm nhân viên, Duyệt yêu cầu, Xuất Excel, Cấu hình ca).
 */
export const EmployeeListToolbar: React.FC<EmployeeListToolbarProps> = ({
  searchTerm,
  onSearchTermChange,
  onSearchEnter,
  onClearSearch,
  activeBranch,
  statusFilter,
  onStatusFilterChange,
  onResetFilters,
  onCreateNew,
  onOpenApprovalModal,
  pendingRequestCount,
  showActionDropdown,
  onToggleActionDropdown,
  actionDropdownRef,
  onExportExcel,
  onNavigateShiftConfig,
}) => {
  /** Kiểm tra xem người dùng có đang áp dụng từ khóa tìm kiếm hoặc bộ lọc trạng thái hay không */
  const hasActiveFilters = Boolean(searchTerm.trim()) || statusFilter !== 'all';

  return (
    <div className="elv-toolbar">
      <div className="elv-filter-row">
        {/* 1. Thanh tìm kiếm */}
        <div className="emp-search-box elv-search-box">
          <span className="emp-search-icon">
            <Search size={16} />
          </span>
          <input
            type="text"
            placeholder="Tìm theo mã, tên, SĐT nhân viên..."
            value={searchTerm}
            onChange={(e) => onSearchTermChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                onSearchEnter();
              }
            }}
            className={searchTerm ? 'elv-search-input elv-search-input--has-clear' : 'elv-search-input'}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={onClearSearch}
              className="elv-search-clear-btn"
              title="Xóa tìm kiếm"
            >
              &times;
            </button>
          )}
        </div>

        {/* 2. Hiển thị Chi nhánh đang áp dụng từ StoreOwnerLayout */}
        <div
          className="elv-branch-badge"
          title="Chi nhánh được đồng bộ trực tiếp từ bộ chọn chi nhánh của hệ thống ở thanh điều hướng trên cùng"
        >
          <Building2 size={16} color="#0F766E" />
          <span>
            Chi nhánh:{' '}
            <strong className="elv-branch-name">
              {activeBranch?.name || 'Tất cả chi nhánh'}
            </strong>
          </span>
        </div>

        {/* 3. Lọc Trạng thái (Dropdown) */}
        <div className="elv-status-filter">
          <select
            className="emp-form-select elv-status-select"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value as 'all' | 'active' | 'inactive')}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="active">Đang làm việc</option>
            <option value="inactive">Đã nghỉ</option>
          </select>
        </div>

        {/* 4. Nút Đặt lại bộ lọc */}
        <button
          type="button"
          disabled={!hasActiveFilters}
          onClick={onResetFilters}
          className={`elv-reset-btn ${hasActiveFilters ? 'elv-reset-btn--active' : 'elv-reset-btn--disabled'}`}
          title="Xóa toàn bộ bộ lọc và từ khóa"
        >
          <RotateCw size={13} />
          <span>Đặt lại bộ lọc</span>
        </button>
      </div>

      {/* Nhóm nút thao tác chính và menu mở rộng */}
      <div className="emp-header-actions">
        <button type="button" className="emp-btn emp-btn-primary" onClick={onCreateNew}>
          <Plus size={16} />
          <span>Nhân viên</span>
        </button>

        <button
          type="button"
          className="emp-btn emp-btn-secondary emp-approval-btn"
          onClick={onOpenApprovalModal}
        >
          <ClipboardCheck size={16} />
          <span>Duyệt yêu cầu</span>
          {pendingRequestCount > 0 && (
            <span className="emp-pending-badge">{pendingRequestCount}</span>
          )}
        </button>

        {/* Menu thao tác mở rộng (Xuất Excel, Cấu hình ca) */}
        <div ref={actionDropdownRef} className="elv-action-dropdown">
          <button
            type="button"
            className="emp-btn emp-btn-secondary elv-more-btn"
            onClick={onToggleActionDropdown}
          >
            <MoreHorizontal size={18} />
          </button>

          {showActionDropdown && (
            <div className="elv-action-menu">
              <button
                type="button"
                className="elv-action-menu-item"
                onClick={onExportExcel}
              >
                <Download size={15} />
                <span>Xuất file Excel</span>
              </button>
              <button
                type="button"
                className="elv-action-menu-item elv-action-menu-item--divided"
                onClick={onNavigateShiftConfig}
              >
                <Clock size={15} color="#0F766E" />
                <span>Cấu hình ca</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. EmployeeListTable — Bảng dữ liệu nhân viên và phân trang
// ============================================================================

/**
 * Props đầu vào cho bảng dữ liệu `EmployeeListTable`.
 */
export interface EmployeeListTableProps {
  /** Danh sách nhân viên của trang hiện tại */
  employees: Employee[];
  /** Cờ trạng thái đang tải dữ liệu từ máy chủ */
  isLoading: boolean;
  /** Mảng ID các nhân viên đang được tick chọn */
  selectedIds: string[];
  /** Callback chọn hoặc bỏ chọn tất cả nhân viên trên trang hiện tại */
  onSelectAll: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Callback đảo trạng thái chọn của một dòng nhân viên cụ thể */
  onToggleSelect: (id: string, e: React.MouseEvent) => void;
  /** Callback khi nhấn vào một dòng để mở chi tiết nhân viên 360 độ */
  onRowClick: (emp: Employee) => void;
  /** Callback khi nhấn nút xóa một nhân viên */
  onDeleteClick: (emp: Employee) => void;
  /** Số trang hiện tại (bắt đầu từ 1) */
  page: number;
  /** Số lượng bản ghi hiển thị trên mỗi trang */
  pageSize: number;
  /** Tổng số nhân viên khớp điều kiện lọc trên toàn hệ thống */
  totalItems: number;
  /** Callback chuyển sang trang mới */
  onPageChange: (newPage: number) => void;
  /** Callback thay đổi số bản ghi mỗi trang */
  onPageSizeChange: (newSize: number) => void;
}

/**
 * Định dạng số tiền theo chuẩn dấu phân tách hàng nghìn Việt Nam (`vi-VN`).
 * Trả về `'0'` nếu giá trị là `undefined` hoặc `null`.
 *
 * @param num Giá trị số tiền cần định dạng.
 * @returns Chuỗi số tiền đã định dạng theo locale `vi-VN`.
 */
const formatVND = (num?: number) => {
  if (num === undefined || num === null) return '0';
  return num.toLocaleString('vi-VN');
};

/**
 * Bảng hiển thị danh sách nhân viên kèm ảnh đại diện, huy hiệu FaceID/cảnh báo,
 * công nợ tạm ứng, trạng thái làm việc, thao tác xóa và thanh phân trang chuẩn `TablePagination`.
 */
export const EmployeeListTable: React.FC<EmployeeListTableProps> = ({
  employees,
  isLoading,
  selectedIds,
  onSelectAll,
  onToggleSelect,
  onRowClick,
  onDeleteClick,
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
}) => {
  return (
    <div className="emp-table-container elv-table-container">
      <div className="emp-table-scroll supplier-table-scroll-container">
        <table className="emp-table elv-table">
          <colgroup>
            <col className="elv-col-checkbox" />
            <col className="elv-col-avatar" />
            <col className="elv-col-code" />
            <col className="elv-col-name" />
            <col className="elv-col-branch" />
            <col className="elv-col-phone" />
            <col className="elv-col-debt" />
            <col className="elv-col-status" />
            <col className="elv-col-action" />
          </colgroup>
          <thead>
            <tr>
              <th className="elv-cell-center">
                <input
                  type="checkbox"
                  onChange={onSelectAll}
                  checked={employees.length > 0 && selectedIds.length === employees.length}
                  className="elv-checkbox"
                />
              </th>
              <th className="elv-cell-center"></th>
              <th>Mã NV</th>
              <th>Tên nhân viên</th>
              <th>Chi nhánh</th>
              <th>Số điện thoại</th>
              <th className="align-right">Nợ và tạm ứng</th>
              <th>Trạng thái</th>
              <th className="elv-cell-center">Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan={9} className="elv-state-cell elv-state-cell--loading">
                  <div className="elv-loading-inline">
                    <RotateCw className="emp-spin-icon" size={18} />
                    <span>Đang tải danh sách nhân viên từ máy chủ...</span>
                  </div>
                </td>
              </tr>
            ) : employees.length ? (
              employees.map((emp) => (
                <tr
                  key={emp.id}
                  onClick={() => onRowClick(emp)}
                  title="Nhấn để xem chi tiết nhân viên 360 độ"
                >
                  <td
                    className="elv-cell-center"
                    onClick={(e) => onToggleSelect(emp.id, e)}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(emp.id)}
                      onChange={() => {}}
                      className="elv-checkbox"
                    />
                  </td>
                  <td className="elv-cell-center">
                    <div className="emp-avatar-cell">
                      {emp.avatarUrl ? (
                        <img src={emp.avatarUrl} alt={emp.fullName} />
                      ) : (
                        <User size={18} color="#64748B" />
                      )}
                    </div>
                  </td>
                  <td className="elv-code-cell">{emp.employeeCode}</td>
                  <td>
                    <div className="emp-name-badge">
                      <span>{emp.fullName}</span>
                      {emp.hasFaceId && (
                        <span
                          className="elv-faceid-badge"
                          title="Đã kích hoạt chấm công AI FaceID"
                        >
                          FaceID
                        </span>
                      )}
                      {emp.hasWarning && (
                        <span className="emp-warning-icon" title="Có cảnh báo">
                          <AlertTriangle size={14} color="#F59E0B" />
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="elv-branch-cell">{emp.salaryBranchName || 'Chưa gán'}</td>
                  <td className="elv-phone-cell">{emp.phone}</td>
                  <td className="align-right">
                    <span className={`emp-debt-value ${emp.debtAmount === 0 ? 'zero' : ''}`}>
                      {formatVND(emp.debtAmount)}
                    </span>
                  </td>
                  <td>
                    <span
                      className={`emp-status-pill ${emp.status === 'active' ? 'active' : 'inactive'}`}
                    >
                      {emp.status === 'active' ? 'Đang làm việc' : 'Đã nghỉ'}
                    </span>
                  </td>
                  <td
                    className="elv-cell-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      className="elv-delete-btn"
                      title={`Xóa nhân viên ${emp.fullName}`}
                      onClick={() => onDeleteClick(emp)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={9} className="elv-state-cell elv-state-cell--empty">
                  <p className="elv-empty-title">
                    Không tìm thấy nhân viên nào phù hợp với bộ lọc hiện tại
                  </p>
                  <p className="elv-empty-subtitle">
                    Thử thay đổi từ khóa tìm kiếm hoặc đặt lại bộ lọc chi nhánh / trạng thái.
                  </p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Thanh phân trang chuẩn dùng chung của hệ thống */}
      <TablePagination
        currentPage={page}
        pageSize={pageSize}
        totalItems={totalItems}
        pageSizeOptions={[10, 20, 50]}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        itemLabel="nhân viên"
        isLoading={isLoading}
      />
    </div>
  );
};
