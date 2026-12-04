/**
 * Cụm UI danh sách trang Cấu hình ca làm việc (`ShiftConfigPage`):
 * - `ShiftConfigToolbar`: Thanh công cụ tìm kiếm, badge chi nhánh đồng bộ topbar, lọc trạng thái,
 *   nút đặt lại bộ lọc, nút thêm ca làm việc và nút mở cài đặt chấm công.
 * - `ShiftConfigTable`: Bảng 7 cột hiển thị danh sách ca làm việc kèm trạng thái Loading/Empty,
 *   công tắc bật/tắt hoạt động trực tiếp trên dòng, nút Sửa/Xóa và phân trang.
 */
import React from 'react';
import {
  Search,
  Plus,
  RotateCw,
  Building2,
  Sliders,
  Clock,
  Edit2,
  Trash2,
} from 'lucide-react';
import type { ActiveBranch } from '../../../types';
import type { ShiftConfigDto } from '../../../api/shiftConfigApi';
import { TablePagination } from '../../../../../components/common';
import { calculateShiftDuration, formatTimeHHmm } from '../shared/shiftTimeUtils';
import './ShiftConfigList.css';

/**
 * Kiểu giá trị bộ lọc trạng thái hoạt động của ca làm việc trên thanh công cụ.
 * - `'all'`: Tất cả trạng thái.
 * - `'active'`: Chỉ các ca đang hoạt động.
 * - `'inactive'`: Chỉ các ca đã ngừng hoạt động.
 */
export type ShiftStatusFilter = 'all' | 'active' | 'inactive';

/**
 * Props đầu vào của thanh công cụ `ShiftConfigToolbar`.
 */
export interface ShiftConfigToolbarProps {
  /** Từ khóa tìm kiếm ca làm việc hiện tại */
  searchTerm: string;
  /** Thông tin chi nhánh đang chọn từ thanh điều hướng trên cùng (null nếu xem tất cả) */
  activeBranch: ActiveBranch | null;
  /** Bộ lọc trạng thái hoạt động đang chọn */
  filterStatus: ShiftStatusFilter;
  /** Callback cập nhật từ khóa tìm kiếm */
  onSearchChange: (value: string) => void;
  /** Callback thay đổi bộ lọc trạng thái hoạt động */
  onStatusFilterChange: (status: ShiftStatusFilter) => void;
  /** Callback xóa toàn bộ bộ lọc và từ khóa về mặc định */
  onResetFilters: () => void;
  /** Callback mở modal Thêm ca làm việc mới */
  onOpenCreate: () => void;
  /** Callback mở modal Cài đặt chính sách chấm công chi nhánh */
  onOpenAttendanceConfig: () => void;
}

/**
 * Thanh công cụ và bộ lọc cho trang Cấu hình ca làm việc (`ShiftConfigPage`).
 * Gồm: ô tìm kiếm có nút xóa nhanh, badge chi nhánh đồng bộ từ topbar, select lọc trạng thái,
 * nút Đặt lại bộ lọc, nút Thêm ca làm việc và nút Cài đặt chấm công.
 */
export const ShiftConfigToolbar: React.FC<ShiftConfigToolbarProps> = ({
  searchTerm,
  activeBranch,
  filterStatus,
  onSearchChange,
  onStatusFilterChange,
  onResetFilters,
  onOpenCreate,
  onOpenAttendanceConfig,
}) => {
  /** Cờ xác định có ít nhất một điều kiện lọc/tìm kiếm đang bật để kích hoạt nút Đặt lại */
  const hasActiveFilters = Boolean(searchTerm.trim()) || filterStatus !== 'all';

  return (
    <div className="scl-toolbar">
      <div className="scl-filters">
        {/* 1. Ô tìm kiếm theo tên/mã ca làm việc */}
        <div className="emp-search-box scl-search-box">
          <span className="emp-search-icon">
            <Search size={16} />
          </span>
          <input
            type="text"
            placeholder="Tìm theo ca làm việc..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            className={`scl-search-input${searchTerm ? ' scl-search-input--has-value' : ''}`}
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="scl-search-clear"
              title="Xóa tìm kiếm"
            >
              &times;
            </button>
          )}
        </div>

        {/* 2. Badge hiển thị chi nhánh đang áp dụng đồng bộ từ StoreOwnerLayout */}
        <div
          className="scl-branch-badge"
          title="Chi nhánh được đồng bộ trực tiếp từ bộ chọn chi nhánh của hệ thống ở thanh điều hướng trên cùng"
        >
          <Building2 size={16} color="#0F766E" />
          <span>
            Chi nhánh:{' '}
            <strong className="scl-branch-name">
              {activeBranch?.name || 'Tất cả chi nhánh'}
            </strong>
          </span>
        </div>

        {/* 3. Dropdown lọc trạng thái hoạt động */}
        <div className="scl-status-wrap">
          <select
            className="emp-form-select scl-status-select"
            value={filterStatus}
            onChange={(e) => onStatusFilterChange(e.target.value as ShiftStatusFilter)}
          >
            <option value="all">Tất cả hoạt động</option>
            <option value="active">Đang hoạt động</option>
            <option value="inactive">Ngừng hoạt động</option>
          </select>
        </div>

        {/* 4. Nút Đặt lại bộ lọc */}
        <button
          type="button"
          disabled={!hasActiveFilters}
          onClick={onResetFilters}
          className={`scl-reset-btn${hasActiveFilters ? ' scl-reset-btn--active' : ''}`}
          title="Xóa toàn bộ bộ lọc và từ khóa"
        >
          <RotateCw size={13} />
          <span>Đặt lại bộ lọc</span>
        </button>
      </div>

      {/* Nhóm nút thao tác chính: Thêm ca làm việc & Cài đặt chấm công */}
      <div className="emp-header-actions">
        <button
          type="button"
          className="emp-btn emp-btn-primary scl-primary-btn"
          onClick={onOpenCreate}
        >
          <Plus size={16} />
          <span>Thêm ca làm việc</span>
        </button>
        <button
          type="button"
          className="emp-btn emp-btn-secondary scl-config-btn"
          onClick={onOpenAttendanceConfig}
        >
          <Sliders size={16} />
          <span>Cài đặt chấm công</span>
        </button>
      </div>
    </div>
  );
};

/**
 * Props đầu vào của bảng danh sách ca làm việc `ShiftConfigTable`.
 */
export interface ShiftConfigTableProps {
  /** Danh sách bản ghi ca làm việc trên trang hiện tại */
  shifts: ShiftConfigDto[];
  /** Cờ đang tải dữ liệu từ máy chủ */
  isLoading: boolean;
  /** Số trang hiện tại (bắt đầu từ 1) */
  currentPage: number;
  /** Số dòng hiển thị trên mỗi trang */
  pageSize: number;
  /** Tổng số ca thỏa mãn điều kiện lọc hiện tại */
  totalItems: number;
  /** Hàm ánh xạ một `ShiftConfigDto` sang danh sách tên chi nhánh áp dụng để hiển thị */
  getBranchNamesDisplay: (shift: ShiftConfigDto) => string[];
  /** Callback chuyển sang trang mới */
  onPageChange: (page: number) => void;
  /** Callback thay đổi kích thước trang */
  onPageSizeChange: (newSize: number) => void;
  /** Callback mở modal tạo mới ca khi bảng trống */
  onOpenCreate: () => void;
  /** Callback mở modal chỉnh sửa khi click dòng hoặc bấm nút Sửa */
  onOpenEdit: (shift: ShiftConfigDto) => void;
  /** Callback đảo trạng thái hoạt động (`isActive`) của ca */
  onToggleStatus: (shift: ShiftConfigDto) => void;
  /** Callback yêu cầu xác nhận xóa ca */
  onRequestDelete: (shift: ShiftConfigDto) => void;
}

/**
 * Bảng hiển thị danh sách cấu hình ca làm việc (7 cột) kèm trạng thái Loading/Empty,
 * công tắc bật/tắt hoạt động trực tiếp trên dòng, nút Sửa/Xóa và thanh phân trang `TablePagination`.
 */
export const ShiftConfigTable: React.FC<ShiftConfigTableProps> = ({
  shifts,
  isLoading,
  currentPage,
  pageSize,
  totalItems,
  getBranchNamesDisplay,
  onPageChange,
  onPageSizeChange,
  onOpenCreate,
  onOpenEdit,
  onToggleStatus,
  onRequestDelete,
}) => {
  return (
    <div className="emp-table-container">
      {isLoading ? (
        /* Trạng thái đang tải dữ liệu */
        <div className="scl-loading">
          <RotateCw size={32} className="spin-icon scl-loading-icon" />
          <div>Đang tải danh sách ca làm việc...</div>
        </div>
      ) : totalItems === 0 ? (
        /* Trạng thái danh sách trống kèm nút CTA thêm ca nhanh */
        <div className="emp-empty-state scl-empty-state">
          <Clock size={48} color="#94A3B8" className="scl-empty-icon" />
          <h4 className="scl-empty-title">
            Không tìm thấy ca làm việc nào
          </h4>
          <button
            type="button"
            className="emp-btn emp-btn-primary scl-empty-cta"
            onClick={onOpenCreate}
          >
            <Plus size={16} />
            <span>Thêm ca làm việc</span>
          </button>
        </div>
      ) : (
        /* Bảng dữ liệu 7 cột danh sách ca làm việc */
        <table className="emp-table">
          <thead>
            <tr>
              <th className="scl-col-stt">STT</th>
              <th className="scl-col-name">Ca làm việc</th>
              <th className="scl-col-time">Thời gian</th>
              <th className="scl-col-duration">Tổng giờ làm việc</th>
              <th className="scl-col-branch">Chi nhánh làm việc</th>
              <th className="scl-col-status">Hoạt động</th>
              <th className="align-right scl-col-actions">
                Thao tác
              </th>
            </tr>
          </thead>
          <tbody>
            {shifts.map((s, index) => {
              const stt = (currentPage - 1) * pageSize + index + 1;
              const branchNames = getBranchNamesDisplay(s);
              const durText = `${s.durationHours || calculateShiftDuration(s.startTime, s.endTime).hours}h`;

              return (
                <tr key={s.id} onClick={() => onOpenEdit(s)}>
                  {/* 1. STT */}
                  <td className="scl-cell-stt">{stt}</td>

                  {/* 2. Ca làm việc */}
                  <td>
                    <span className="scl-shift-name">
                      {s.shiftName}
                    </span>
                  </td>

                  {/* 3. Thời gian */}
                  <td>
                    <div className="scl-time-wrap">
                      <Clock size={14} color="#64748B" />
                      <span>
                        {formatTimeHHmm(s.startTime)} - {formatTimeHHmm(s.endTime)}
                      </span>
                    </div>
                  </td>

                  {/* 4. Tổng giờ làm việc */}
                  <td>
                    <span className="scl-duration">{durText}</span>
                  </td>

                  {/* 5. Chi nhánh làm việc */}
                  <td className="scl-cell-branch">
                    <span
                      title={branchNames.join(', ')}
                      className="scl-branch-text"
                    >
                      {branchNames.length > 0 ? branchNames.join(', ') : '---'}
                    </span>
                  </td>

                  {/* 6. Hoạt động (Switch / Toggle - chặn nổi bọt click để không mở modal Sửa) */}
                  <td className="scl-cell-status" onClick={(e) => e.stopPropagation()}>
                    <label className="scl-switch">
                      <input
                        type="checkbox"
                        checked={s.isActive}
                        onChange={() => onToggleStatus(s)}
                        className="scl-switch-input"
                      />
                      <span
                        className={`scl-switch-track${s.isActive ? ' scl-switch-track--active' : ''}`}
                      >
                        <span
                          className={`scl-switch-thumb${s.isActive ? ' scl-switch-thumb--active' : ''}`}
                        />
                      </span>
                    </label>
                  </td>

                  {/* 7. Thao tác (Sửa / Xóa - chặn nổi bọt click dòng) */}
                  <td className="align-right" onClick={(e) => e.stopPropagation()}>
                    <div className="scl-actions">
                      <button
                        type="button"
                        onClick={() => onOpenEdit(s)}
                        className="scl-action-btn scl-action-btn--edit"
                        title="Chỉnh sửa ca"
                      >
                        <Edit2 size={14} />
                      </button>

                      <button
                        type="button"
                        onClick={() => onRequestDelete(s)}
                        className="scl-action-btn scl-action-btn--delete"
                        title="Xóa ca"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {/* Thanh phân trang */}
      {!isLoading && totalItems > 0 && (
        <TablePagination
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={totalItems}
          pageSizeOptions={[10, 20, 50]}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
          itemLabel="ca làm việc"
          isLoading={isLoading}
        />
      )}
    </div>
  );
};
