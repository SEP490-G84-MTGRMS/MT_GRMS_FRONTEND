/**
 * Tập hợp giao diện danh sách & công cụ cho trang Bảng chấm công (`AttendancePage`):
 * - `AttendanceToolbar`: thanh tiêu đề, banner trạng thái đã vào ca POS (dành cho nhân viên),
 *   thanh tìm kiếm nhân viên, chi nhánh, điều hướng tuần và nút Duyệt chấm công.
 * - `AttendanceTable`: bảng ma trận chấm công theo Ca làm việc × 7 ngày trong tuần,
 *   kèm menu thao tác nổi theo vai trò (Chủ cửa hàng / Nhân viên) và thanh chú thích 5 trạng thái.
 */
import React from 'react';
import {
  Search,
  ClipboardCheck,
  RefreshCw,
  RotateCw,
  Building2,
  Store,
  Check,
  Clock,
  AlertCircle,
  Eye,
  Edit3,
  History,
  LogIn,
  LogOut,
} from 'lucide-react';
import type { ScheduleResponse } from '../../../api/scheduleApi';
import type { ActiveBranch, AttendanceRecord } from '../../../types';
import { ScheduleRequestType } from '../../../types/scheduleApprovalTypes';
import type { WeekDayHeader } from '../../work-schedule/list/weekDateUtils';
import { formatAttendanceTime, type ShiftRowItem } from './attendancePageUtils';
import './AttendanceList.css';

// ============================================================================
// PHẦN 1: THANH CÔNG CỤ & BỘ LỌC BẢNG CHẤM CÔNG (AttendanceToolbar)
// ============================================================================

/**
 * Props đầu vào cho thanh công cụ và bộ lọc `AttendanceToolbar`.
 */
export interface AttendanceToolbarProps {
  /** `true` nếu người dùng có vai trò Chủ cửa hàng / Quản trị viên */
  isStoreOwnerOrAdmin: boolean;
  /** `true` nếu người dùng là Nhân viên thông thường */
  isEmployeeRole: boolean;
  /** Trạng thái đang tải dữ liệu từ máy chủ */
  isLoading: boolean;
  /** Chi nhánh đang hoạt động đồng bộ từ bộ chọn chi nhánh hệ thống */
  activeBranch: ActiveBranch | null;
  /** Từ khóa tìm kiếm theo mã hoặc tên nhân viên */
  searchEmployee: string;
  /** Callback cập nhật từ khóa tìm kiếm */
  onSearchChange: (value: string) => void;
  /** Nhãn tuần đang xem (VD: `"Tuần 14 - Th.04 2026"`) */
  weekLabel: string;
  /** Độ lệch tuần so với tuần hiện tại (`0` = tuần này, `< 0` = tuần trước, `> 0` = tuần sau) */
  weekOffset: number;
  /** Chuyển sang tuần trước */
  onPrevWeek: () => void;
  /** Chuyển sang tuần sau */
  onNextWeek: () => void;
  /** Quay về tuần hiện tại */
  onCurrentWeek: () => void;
  /** Đặt lại toàn bộ bộ lọc tìm kiếm và điều hướng tuần */
  onResetFilters: () => void;
  /** Tải lại dữ liệu bảng chấm công từ máy chủ */
  onRefresh: () => void;
  /** Mở modal duyệt các yêu cầu chấm công chờ xử lý */
  onOpenApprovalModal: () => void;
  /** Số lượng đơn yêu cầu chấm công đang chờ duyệt hiển thị trên badge */
  pendingAttendanceCount: number;
  /** Ca trực hôm nay đang chờ nhân viên gửi yêu cầu chấm công vào ca */
  pendingCheckInToday: ScheduleResponse | null;
  /** Ca trực hôm nay mà nhân viên đã check-in thành công (để hiện banner vào POS và nút yêu cầu ra ca) */
  activeCheckedInToday: ScheduleResponse | null;
  /** Mở modal gửi yêu cầu chấm công vào ca cho ca đang chờ hôm nay */
  onRequestCheckIn: () => void;
  /** Mở modal gửi yêu cầu chấm công ra ca cho ca đang làm việc hôm nay */
  onRequestCheckOut: () => void;
  /** Điều hướng tới màn hình Bán hàng POS */
  onGoToPos: () => void;
}

/**
 * Thanh tiêu đề, banner trạng thái đã vào ca POS (dành cho nhân viên),
 * và thanh công cụ tìm kiếm / chi nhánh / điều hướng tuần / nút Duyệt chấm công của `AttendancePage`.
 */
export const AttendanceToolbar: React.FC<AttendanceToolbarProps> = ({
  isStoreOwnerOrAdmin,
  isEmployeeRole,
  isLoading,
  activeBranch,
  searchEmployee,
  onSearchChange,
  weekLabel,
  weekOffset,
  onPrevWeek,
  onNextWeek,
  onCurrentWeek,
  onResetFilters,
  onRefresh,
  onOpenApprovalModal,
  pendingAttendanceCount,
  pendingCheckInToday,
  activeCheckedInToday,
  onRequestCheckIn,
  onRequestCheckOut,
  onGoToPos,
}) => {
  /** Kiểm tra có bộ lọc nào đang kích hoạt hay không để bật/tắt nút "Đặt lại bộ lọc" */
  const hasActiveFilters = (!isEmployeeRole && Boolean(searchEmployee.trim())) || weekOffset !== 0;

  return (
    <>
      {/* Thanh tiêu đề trang và nhóm nút hành động nhanh (Chấm công Vào ca / Ra ca, Tải lại) */}
      <div className="attl-topbar">
        <div>
          <h2 className="emp-header-title attl-header-title">
            <span>Bảng chấm công</span>
          </h2>
        </div>

        <div className="attl-topbar-actions">
          {!isStoreOwnerOrAdmin && activeCheckedInToday && (
            <button
              type="button"
              className="emp-btn emp-btn-primary attl-request-checkout-btn"
              onClick={onRequestCheckOut}
              title={`Gửi yêu cầu chấm công ra ca (${activeCheckedInToday.shiftName || 'Ca trực'})`}
            >
              <LogOut size={16} />
              <span>Yêu cầu Ra ca</span>
            </button>
          )}
          {!isStoreOwnerOrAdmin && !activeCheckedInToday && pendingCheckInToday && (
            <button
              type="button"
              className="emp-btn emp-btn-primary attl-request-checkin-btn"
              onClick={onRequestCheckIn}
              title={`Gửi yêu cầu chấm công vào ca (${pendingCheckInToday.shiftName || 'Ca trực'})`}
            >
              <LogIn size={16} />
              <span>Yêu cầu Vào ca</span>
            </button>
          )}
          <button
            type="button"
            className="emp-btn emp-btn-secondary attl-inline-btn"
            onClick={onRefresh}
            disabled={isLoading}
            title="Tải lại dữ liệu"
          >
            <RefreshCw size={15} className={isLoading ? 'emp-spin' : ''} />
            <span>Tải lại</span>
          </button>
        </div>
      </div>

      {/* Banner trạng thái đã chấm công vào ca hôm nay -> nút đi thẳng vào màn hình Bán hàng POS */}
      {isEmployeeRole && activeCheckedInToday && (
        <div className="attl-pos-banner">
          <div className="attl-pos-banner-info">
            <ClipboardCheck size={18} color="#059669" />
            <span>
              {`Đã chấm công vào ca hôm nay (${activeCheckedInToday.shiftName || 'Ca trực'}) lúc ${formatAttendanceTime(activeCheckedInToday.checkInTime) || '--:--'}.`}
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToPos}
            className="attl-pos-banner-btn"
          >
            <Store size={15} />
            <span>Vào màn hình Bán hàng POS</span>
          </button>
        </div>
      )}

      {/* Thanh bộ lọc: ô tìm nhân viên, thẻ chi nhánh, điều hướng tuần, đặt lại và nút Duyệt chấm công */}
      <div className="emp-header-bar attl-filter-bar">
        <div className="attl-filter-group">
          {!isEmployeeRole && (
            <div className="emp-search-box attl-search-box">
              <span className="emp-search-icon">
                <Search size={16} />
              </span>
              <input
                type="text"
                placeholder="Tìm theo mã, tên NV..."
                value={searchEmployee}
                onChange={(e) => onSearchChange(e.target.value)}
                className={`attl-search-input ${searchEmployee ? 'attl-search-input--has-value' : ''}`}
              />
              {searchEmployee && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="attl-search-clear-btn"
                  title="Xóa tìm kiếm"
                >
                  ×
                </button>
              )}
            </div>
          )}

          {!isEmployeeRole && (
            <div
              className="attl-branch-pill"
              title="Chi nhánh được đồng bộ trực tiếp từ bộ chọn chi nhánh của hệ thống ở thanh điều hướng trên cùng"
            >
              <Building2 size={16} color="#0F766E" />
              <span>
                Chi nhánh:{' '}
                <strong className="attl-branch-name">
                  {activeBranch?.name || 'Tất cả chi nhánh'}
                </strong>
              </span>
            </div>
          )}

          {/* Bộ điều hướng tuần (< | Tuần hiện tại | >) */}
          <div className="emp-date-navigator">
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={onPrevWeek}
              title="Tuần trước"
            >
              &lt;
            </button>
            <span
              className="emp-date-navigator-label attl-week-label"
              onClick={onCurrentWeek}
              title="Nhấn để về tuần hiện tại"
            >
              {weekLabel}
            </span>
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={onNextWeek}
              title="Tuần sau"
            >
              &gt;
            </button>
          </div>

          <button
            type="button"
            className={`emp-btn emp-btn-secondary attl-current-week-btn ${weekOffset === 0 ? 'attl-current-week-btn--active' : ''}`}
            onClick={onCurrentWeek}
            title="Quay về tuần hiện tại (Thứ Hai - Chủ Nhật)"
          >
            Tuần này
          </button>

          <button
            type="button"
            disabled={!hasActiveFilters}
            onClick={onResetFilters}
            title="Xóa toàn bộ bộ lọc và từ khóa"
            className={`attl-reset-btn ${hasActiveFilters ? 'attl-reset-btn--active' : ''}`}
          >
            <RotateCw size={13} />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>

        <div className="emp-header-actions attl-header-actions">
          {!isEmployeeRole && (
            <button
              type="button"
              className="emp-btn emp-btn-secondary emp-approval-btn attl-inline-btn"
              onClick={onOpenApprovalModal}
            >
              <ClipboardCheck size={15} />
              <span>Duyệt chấm công</span>
              {pendingAttendanceCount > 0 && (
                <span className="emp-pending-badge">{pendingAttendanceCount}</span>
              )}
            </button>
          )}
        </div>
      </div>
    </>
  );
};

// ============================================================================
// PHẦN 2: BẢNG MA TRẬN CHẤM CÔNG THEO CA × 7 NGÀY (AttendanceTable)
// ============================================================================

/**
 * Tọa độ hiển thị (theo `position: fixed`) cho menu thao tác nổi khi bấm vào thẻ chấm công trong bảng.
 * Tự động căn hướng mở lên/xuống và neo trái/phải để không bị tràn khỏi khung nhìn.
 */
export interface AttendanceMenuPosition {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

/**
 * Props đầu vào cho bảng ma trận chấm công `AttendanceTable`.
 */
export interface AttendanceTableProps {
  /** `true` nếu người dùng là Chủ cửa hàng / Quản trị viên */
  isStoreOwnerOrAdmin: boolean;
  /** `true` nếu người dùng có vai trò Nhân viên */
  isEmployeeRole: boolean;
  /** Cờ đang tải dữ liệu chấm công */
  isLoading: boolean;
  /** Thông báo lỗi tải dữ liệu (nếu có) */
  errorMessage: string | null;
  /** Từ khóa tìm kiếm nhân viên hiện tại (dùng phân biệt empty state) */
  searchEmployee: string;
  /** Nhãn tuần hiện tại hiển thị trong thông báo trống */
  weekLabel: string;
  /** Danh sách 7 cột ngày trong tuần (Thứ Hai -> Chủ Nhật) */
  daysHeader: WeekDayHeader[];
  /** Danh sách hàng ca làm việc trên trục dọc */
  shifts: ShiftRowItem[];
  /** Danh sách bản ghi chấm công đã lọc theo từ khóa/quyền */
  filteredRecords: AttendanceRecord[];
  /** ID lịch làm việc đang mở menu thao tác nổi (hoặc `null` nếu đang đóng) */
  openMenuScheduleId: string | null;
  /** Vị trí tọa độ cố định của menu thao tác nổi */
  menuPosition: AttendanceMenuPosition | null;
  /** Bật/tắt menu thao tác nổi cho một thẻ chấm công */
  onToggleMenu: (
    scheduleId: string,
    position: AttendanceMenuPosition | null
  ) => void;
  /** Xóa từ khóa tìm kiếm khi không có kết quả */
  onClearSearch: () => void;
  /** Tải lại dữ liệu khi gặp lỗi hoặc không có ca */
  onRetry: () => void;
  /** Mở modal chi tiết ở chế độ xem (`'view'`) hoặc chấm công thủ công (`'edit'`) */
  onOpenDetail: (record: AttendanceRecord, mode: 'view' | 'edit') => void;
  /** Mở modal tạo yêu cầu (Sự cố Check-in, Sự cố Check-out, Làm thêm giờ OT) */
  onOpenCreateRequest: (record: AttendanceRecord, type: ScheduleRequestType) => void;
  /** Mở modal xem lịch sử các yêu cầu của ca làm việc */
  onOpenHistory: (record: AttendanceRecord) => void;
}

/** Danh sách 5 trạng thái chấm công hiển thị ở thanh chú thích phía dưới bảng */
const LEGEND_ITEMS = [
  { modifier: 'ontime', label: 'Đúng giờ' },
  { modifier: 'late', label: 'Đi muộn / Về sớm' },
  { modifier: 'missing', label: 'Chấm công thiếu' },
  { modifier: 'not-checked', label: 'Chưa chấm công' },
  { modifier: 'absent', label: 'Nghỉ làm' },
];

/**
 * Render pill trạng thái nhỏ gọn trên từng thẻ chấm công trong ô ma trận
 * (`Đúng giờ`, `Muộn Xp` / `Về sớm`, `Chấm công thiếu`, `Chưa chấm công`, hoặc loại nghỉ làm).
 *
 * @param att Bản ghi chấm công cần hiển thị trạng thái.
 */
const renderStatusPill = (att: AttendanceRecord) => {
  if (att.status === 'ontime') {
    return (
      <span className="attl-status-pill attl-status-pill--ontime">
        <span className="attl-status-dot attl-status-dot--ontime">
          <Check size={9} strokeWidth={3} />
        </span>
        <span>Đúng giờ</span>
      </span>
    );
  }
  if (att.status === 'late' || att.status === 'early') {
    return (
      <span className="attl-status-pill attl-status-pill--late">
        <span className="attl-status-dot attl-status-dot--late">
          <Check size={9} strokeWidth={3} />
        </span>
        <span>{att.status === 'late' ? `Muộn ${att.lateMinutes}p` : 'Về sớm'}</span>
      </span>
    );
  }
  if (att.status === 'missing') {
    return (
      <span className="attl-status-pill attl-status-pill--missing">
        <span className="attl-status-dot attl-status-dot--missing">
          <Check size={9} strokeWidth={3} />
        </span>
        <span>Chấm công thiếu</span>
      </span>
    );
  }
  if (att.status === 'not_checked') {
    return (
      <span className="attl-status-pill attl-status-pill--not-checked">
        <span className="attl-status-dot attl-status-dot--not-checked">
          <Check size={9} strokeWidth={3} />
        </span>
        <span>Chưa chấm công</span>
      </span>
    );
  }
  if (att.status === 'absent') {
    return (
      <span className="attl-status-pill attl-status-pill--absent">
        <span className="attl-status-dot attl-status-dot--absent">
          <Check size={9} strokeWidth={3} />
        </span>
        <span>
          {att.approvalType === 'PAID_LEAVE'
            ? 'Nghỉ có lương'
            : att.approvalType === 'UNPAID_LEAVE'
              ? 'Nghỉ không lương'
              : 'Nghỉ làm'}
        </span>
      </span>
    );
  }
  return null;
};

/**
 * Bảng ma trận chấm công theo Ca làm việc × 7 ngày trong tuần, kèm menu thao tác nổi
 * (phân biệt quyền Chủ cửa hàng và Nhân viên) và thanh chú thích 5 trạng thái chấm công.
 */
export const AttendanceTable: React.FC<AttendanceTableProps> = ({
  isStoreOwnerOrAdmin,
  isEmployeeRole,
  isLoading,
  errorMessage,
  searchEmployee,
  weekLabel,
  daysHeader,
  shifts,
  filteredRecords,
  openMenuScheduleId,
  menuPosition,
  onToggleMenu,
  onClearSearch,
  onRetry,
  onOpenDetail,
  onOpenCreateRequest,
  onOpenHistory,
}) => {
  /** Xác định hiển thị menu quyền Chủ cửa hàng/Quản lý hay quyền Nhân viên */
  const isOwnerView = isStoreOwnerOrAdmin || !isEmployeeRole;

  /**
   * Tính toán tọa độ menu thao tác nổi dựa trên vị trí thẻ chấm công vừa bấm
   * (tự đảo hướng mở lên trên khi gần đáy màn hình hoặc hàng cuối, và neo phải với 3 cột cuối tuần).
   */
  const handleCardClick = (
    e: React.MouseEvent<HTMLDivElement>,
    att: AttendanceRecord,
    isMenuOpen: boolean,
    shiftIndex: number,
    isRightAligned: boolean
  ) => {
    e.stopPropagation();
    if (isMenuOpen) {
      onToggleMenu(att.id, null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const estimatedMenuHeight = isOwnerView ? 130 : 230;
    const isLastRow = shifts.length > 1 && shiftIndex === shifts.length - 1;
    const openUpward =
      (isLastRow || window.innerHeight - rect.bottom < estimatedMenuHeight + 16) &&
      rect.top > estimatedMenuHeight;
    onToggleMenu(att.id, {
      top: openUpward ? undefined : rect.bottom + 4,
      bottom: openUpward ? window.innerHeight - rect.top + 4 : undefined,
      left: isRightAligned ? undefined : Math.max(8, rect.left),
      right: isRightAligned ? Math.max(8, window.innerWidth - rect.right) : undefined,
    });
  };

  return (
    <>
      {/* Thông báo lỗi tải dữ liệu (nếu có) kèm nút Thử lại */}
      {errorMessage && (
        <div className="attl-error-banner">
          <div className="attl-error-banner-text">
            <AlertCircle size={18} />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            className="emp-btn emp-btn-secondary attl-retry-btn"
            onClick={onRetry}
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Ma trận bảng chấm công theo ca và ngày */}
      <div className="emp-table-container attl-table-container">
        {isLoading ? (
          <div className="attl-state-box">
            <RefreshCw size={28} className="emp-spin attl-state-spinner" />
            <div className="attl-state-loading-text">
              Đang tải dữ liệu điểm danh thực tế từ máy chủ...
            </div>
          </div>
        ) : (shifts.length === 0 && filteredRecords.length === 0) ||
          (Boolean(searchEmployee.trim()) && filteredRecords.length === 0) ? (
          <div className="attl-state-box">
            <Clock size={36} className="attl-state-empty-icon" />
            <div className="attl-state-empty-title">
              {searchEmployee.trim()
                ? 'Không tìm thấy nhân viên phù hợp'
                : 'Không có dữ liệu ca làm việc hoặc chấm công'}
            </div>
            <p className="attl-state-empty-desc">
              {searchEmployee.trim()
                ? `Không có kết quả nào khớp với "${searchEmployee.trim()}".`
                : `Không tìm thấy ca làm việc nào trong tuần này (${weekLabel}). Hãy phân ca trước tại mục "Lịch làm việc".`}
            </p>
            <button
              type="button"
              className="emp-btn emp-btn-secondary attl-state-btn"
              onClick={searchEmployee.trim() ? onClearSearch : onRetry}
            >
              {searchEmployee.trim() ? 'Xóa tìm kiếm' : 'Tải lại trang'}
            </button>
          </div>
        ) : (
          <table className="emp-table attl-table">
            <colgroup>
              <col className="attl-col-shift" />
              {daysHeader.map((d) => (
                <col key={d.key} className="attl-col-day" />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th className="attl-th-shift">Ca làm việc</th>
                {daysHeader.map((d) => (
                  <th
                    key={d.key}
                    className={`attl-th-day ${d.isToday ? 'attl-th-day--today' : ''}`}
                  >
                    <div>{d.label}</div>
                    <div className="attl-th-day-date">{d.date}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shifts.map((sh, shiftIndex) => (
                <tr key={sh.id} className="attl-shift-row">
                  <td className="attl-td-shift">
                    <div className="attl-shift-name">{sh.name}</div>
                    <div className="attl-shift-time">
                      {sh.startTime} - {sh.endTime}
                    </div>
                  </td>

                  {daysHeader.map((day, dayIndex) => {
                    const isRightAligned = dayIndex >= 4;
                    const dayRecords = filteredRecords.filter((r) => {
                      const matchDay = r.workDateIso
                        ? r.workDateIso === day.dateIso
                        : r.dayOfWeek === day.key;
                      const matchShift =
                        (r.shiftConfigId &&
                          (r.shiftConfigId === sh.id || sh.ids?.includes(r.shiftConfigId))) ||
                        (r.shiftCode && sh.codes?.includes(r.shiftCode.trim().toLowerCase())) ||
                        (r.shiftCode &&
                          sh.code &&
                          r.shiftCode.trim().toLowerCase() === sh.code.trim().toLowerCase()) ||
                        (r.shiftName &&
                          sh.name &&
                          r.shiftName.trim().toLowerCase() === sh.name.trim().toLowerCase()) ||
                        r.shiftId === sh.id;
                      return matchDay && matchShift;
                    });

                    return (
                      <td
                        key={day.key}
                        className={`attl-td-day ${day.isToday ? 'attl-td-day--today' : ''}`}
                      >
                        <div className="attl-cell-stack">
                          {dayRecords.map((att) => {
                            const isMenuOpen = openMenuScheduleId === att.id;
                            return (
                              <div key={att.id} className="attl-card-wrap">
                                <div
                                  onClick={(e) =>
                                    handleCardClick(e, att, isMenuOpen, shiftIndex, isRightAligned)
                                  }
                                  className="attl-card"
                                  title={
                                    isOwnerView
                                      ? 'Bấm để xem chi tiết hoặc cập nhật chấm công thủ công'
                                      : 'Bấm để xem chi tiết hoặc gửi yêu cầu'
                                  }
                                >
                                  <div className="attl-card-name">
                                    {att.employeeName}
                                  </div>
                                  <div className="attl-card-time">
                                    {att.checkInTime
                                      ? `${att.checkInTime} - ${att.checkOutTime || '...'}`
                                      : att.approvalType === 'PAID_LEAVE'
                                        ? 'Nghỉ phép có lương'
                                        : att.approvalType === 'UNPAID_LEAVE'
                                          ? 'Nghỉ không lương'
                                          : 'Chưa check-in'}
                                  </div>
                                  <div className="attl-card-status">{renderStatusPill(att)}</div>
                                </div>

                                {/* Menu thao tác nổi phân quyền theo Chủ cửa hàng / Nhân viên */}
                                {isMenuOpen && menuPosition && (
                                  <div
                                    className="attl-floating-menu"
                                    style={{
                                      top: menuPosition.top,
                                      bottom: menuPosition.bottom,
                                      left: menuPosition.left,
                                      right: menuPosition.right,
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="attl-menu-header">
                                      <span className="attl-menu-emp-name">
                                        {att.employeeName}
                                      </span>
                                      <span className="attl-menu-time">
                                        {att.checkInTime || sh.startTime}
                                      </span>
                                    </div>

                                    {isOwnerView ? (
                                      <div className="attl-menu-list">
                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => onOpenDetail(att, 'view')}
                                        >
                                          <Eye size={14} color="#0F766E" />
                                          <span>Xem chi tiết chấm công</span>
                                        </button>

                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => onOpenDetail(att, 'edit')}
                                        >
                                          <Edit3 size={14} color="#2563EB" />
                                          <span>Cập nhật chấm công thủ công</span>
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="attl-menu-list">
                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => onOpenDetail(att, 'view')}
                                        >
                                          <Eye size={14} color="#0F766E" />
                                          <span>Xem chi tiết chấm công</span>
                                        </button>

                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => {
                                            onToggleMenu(att.id, null);
                                            onOpenCreateRequest(
                                              att,
                                              ScheduleRequestType.CheckInIncident
                                            );
                                          }}
                                        >
                                          <LogIn size={14} color="#0F766E" />
                                          <span>Sự cố Check-in (Vào ca)</span>
                                        </button>

                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => {
                                            onToggleMenu(att.id, null);
                                            onOpenCreateRequest(
                                              att,
                                              ScheduleRequestType.CheckOutIncident
                                            );
                                          }}
                                        >
                                          <LogOut size={14} color="#D97706" />
                                          <span>Sự cố Check-out (Ra ca)</span>
                                        </button>

                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => {
                                            onToggleMenu(att.id, null);
                                            onOpenCreateRequest(att, ScheduleRequestType.Overtime);
                                          }}
                                        >
                                          <Clock size={14} color="#2563EB" />
                                          <span>Làm thêm giờ (OT)</span>
                                        </button>

                                        <div className="attl-menu-divider" />

                                        <button
                                          type="button"
                                          className="attl-menu-item"
                                          onClick={() => onOpenHistory(att)}
                                        >
                                          <History size={14} color="#64748B" />
                                          <span>Lịch sử các yêu cầu của ca</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {dayRecords.length === 0 && (
                            <div className="attl-empty-cell">-</div>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Thanh chú thích 5 trạng thái chấm công */}
      <div className="attl-legend-wrap">
        <div className="attl-legend-bar">
          {LEGEND_ITEMS.map((item) => (
            <div key={item.label} className="attl-legend-item">
              <span className={`attl-legend-dot attl-legend-dot--${item.modifier}`}>
                <Check size={11} strokeWidth={3} />
              </span>
              <span className="attl-legend-label">{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
