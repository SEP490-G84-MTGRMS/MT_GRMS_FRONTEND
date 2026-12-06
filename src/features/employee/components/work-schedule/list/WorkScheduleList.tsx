/**
 * Tập hợp các thành phần hiển thị danh sách và thao tác trên bảng lịch làm việc tuần (`WorkSchedulePage`):
 * - `WorkScheduleToolbar`: Thanh tiêu đề, các nút thao tác chính (Tải lại, Lịch sử giao ca, Phân ca)
 *   và thanh bộ lọc/điều hướng tuần;
 * - `ScheduleItemContextMenu`: Menu ngữ cảnh nổi khi click vào thẻ ca (Xin nghỉ, Đổi ca, Sự cố Check-in/Check-out,
 *   OT, Lịch sử yêu cầu, Cập nhật ca);
 * - `WorkScheduleGrid`: Lưới ma trận lịch làm việc theo 2 chế độ xem: Theo nhân viên (`by_employee`) và Theo ca (`by_shift`).
 */
import React from 'react';
import {
  Search,
  Plus,
  RefreshCw,
  RotateCw,
  Clock,
  User,
  X,
  CalendarX,
  ArrowLeftRight,
  History,
  Edit3,
  LogIn,
  LogOut,
} from 'lucide-react';
import type { ActiveBranch, Employee, WorkShiftDefinition, ScheduleAssignment } from '../../../types';
import { ScheduleRequestType } from '../../../types/scheduleApprovalTypes';
import { isLeaveSchedule } from '../../../api/scheduleApi';
import { TablePagination } from '../../../../../components/common';
import type { WeekDayHeader } from './weekDateUtils';
import type { DayOfWeekKey } from '../add-schedule/scheduleConflictUtils';
import { isScheduleEligibleForSwap } from '../SwapScheduleModal';
import './WorkScheduleList.css';

// ============================================================================
// 1. WORK SCHEDULE TOOLBAR
// ============================================================================

/** Props đầu vào cho thanh tiêu đề & bộ lọc tuần `WorkScheduleToolbar`. */
export interface WorkScheduleToolbarProps {
  /** Cờ xác định tài khoản đang đăng nhập có vai trò nhân viên (ẩn nút quản lý/phân ca/tìm NV khác). */
  isEmployeeRole: boolean;
  /** Trạng thái đang tải dữ liệu để hiển thị hiệu ứng xoay nút Tải lại. */
  isLoading: boolean;
  /** Chế độ xem bảng lịch hiện tại: theo nhân viên hay theo ca làm việc. */
  viewMode: 'by_employee' | 'by_shift';
  /** Từ khóa tìm kiếm nhân viên hoặc ca làm việc. */
  searchEmployee: string;
  /** Chi nhánh đang hoạt động đồng bộ từ thanh điều hướng trên cùng. */
  activeBranch: ActiveBranch | null;
  /** Nhãn hiển thị khoảng ngày của tuần hiện tại (`dd/MM/yyyy - dd/MM/yyyy`). */
  weekLabel: string;
  /** Độ lệch tuần so với tuần hiện tại (`0` là tuần này). */
  weekOffset: number;
  /** Callback tải lại dữ liệu lịch làm việc. */
  onRefresh: () => void;
  /** Callback điều hướng sang trang lịch sử giao ca bán hàng. */
  onNavigateShiftHistory: () => void;
  /** Callback mở modal phân ca làm việc mới. */
  onOpenAddModal: () => void;
  /** Callback cập nhật từ khóa tìm kiếm. */
  onSearchChange: (value: string) => void;
  /** Callback chuyển về tuần trước. */
  onPrevWeek: () => void;
  /** Callback chuyển sang tuần sau. */
  onNextWeek: () => void;
  /** Callback quay về tuần hiện tại. */
  onCurrentWeek: () => void;
  /** Callback đặt lại toàn bộ bộ lọc và tuần về mặc định. */
  onResetFilters: () => void;
  /** Callback chuyển đổi chế độ hiển thị bảng lịch. */
  onViewModeChange: (mode: 'by_employee' | 'by_shift') => void;
}

/**
 * Thanh tiêu đề, nút thao tác chính (Tải lại, Lịch sử giao ca, Phân ca) và thanh bộ lọc tuần
 * (tìm kiếm, badge chi nhánh, điều hướng tuần, Tuần này, Đặt lại bộ lọc, chuyển chế độ xem)
 * cho `WorkSchedulePage`.
 */
export const WorkScheduleToolbar: React.FC<WorkScheduleToolbarProps> = ({
  isEmployeeRole,
  isLoading,
  viewMode,
  searchEmployee,
  weekLabel,
  weekOffset,
  onRefresh,
  onNavigateShiftHistory,
  onOpenAddModal,
  onSearchChange,
  onPrevWeek,
  onNextWeek,
  onCurrentWeek,
  onResetFilters,
  onViewModeChange,
}) => {
  const hasActiveFilters = (!isEmployeeRole && Boolean(searchEmployee.trim())) || weekOffset !== 0;

  return (
    <>
      {/* Header Bar */}
      <div className="wsl-page-header">
        <div>
          <h2 className="emp-header-title wsl-header-title">
            <span>Lịch làm việc</span>
          </h2>
        </div>

        <div className="wsl-header-right">
          <button
            type="button"
            className="emp-btn emp-btn-secondary wsl-action-btn"
            onClick={onRefresh}
            disabled={isLoading}
            title="Tải lại dữ liệu"
          >
            <RefreshCw size={15} className={isLoading ? 'spin' : ''} />
            <span>Tải lại</span>
          </button>

          {!isEmployeeRole && (
            <button
              type="button"
              className="emp-btn emp-btn-secondary wsl-history-btn"
              onClick={onNavigateShiftHistory}
              title="Xem nhật ký lịch sử ca bán hàng và bàn giao quầy thu ngân"
            >
              <Clock size={15} />
              <span>Lịch sử giao ca</span>
            </button>
          )}

          {!isEmployeeRole && (
            <button
              type="button"
              className="emp-btn emp-btn-primary wsl-action-btn"
              onClick={onOpenAddModal}
            >
              <Plus size={16} />
              <span>Phân ca</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter & Week Navigator Bar */}
      <div className="emp-header-bar">
        <div className="wsl-filter-group">
          {!isEmployeeRole && (
            <div className="emp-search-box wsl-search-box">
              <span className="emp-search-icon">
                <Search size={16} />
              </span>
              <input
                type="text"
                placeholder={
                  viewMode === 'by_employee' ? 'Tìm theo mã, tên NV...' : 'Tìm theo tên, mã ca...'
                }
                value={searchEmployee}
                onChange={(e) => onSearchChange(e.target.value)}
                className={
                  searchEmployee
                    ? 'wsl-search-input wsl-search-input--has-clear'
                    : 'wsl-search-input'
                }
              />
              {searchEmployee && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="wsl-search-clear-btn"
                  title="Xóa tìm kiếm"
                >
                  ×
                </button>
              )}
            </div>
          )}

          {/* Điều hướng tuần */}
          <div className="emp-date-navigator">
            <button
              type="button"
              className="emp-date-navigator-btn"
              onClick={onPrevWeek}
              title="Tuần trước"
            >
              &lt;
            </button>
            <span className="emp-date-navigator-label">{weekLabel}</span>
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
            className={
              weekOffset === 0
                ? 'emp-btn emp-btn-secondary wsl-current-week-btn wsl-current-week-btn--active'
                : 'emp-btn emp-btn-secondary wsl-current-week-btn'
            }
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
            className={
              hasActiveFilters ? 'wsl-reset-btn wsl-reset-btn--active' : 'wsl-reset-btn'
            }
          >
            <RotateCw size={13} />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>

        <div className="emp-header-actions">
          <select
            className="emp-filter-select wsl-view-mode-select"
            value={viewMode}
            onChange={(e) => onViewModeChange(e.target.value as 'by_employee' | 'by_shift')}
          >
            <option value="by_employee">Xem theo nhân viên</option>
            <option value="by_shift">Xem theo ca</option>
          </select>
        </div>
      </div>
    </>
  );
};

// ============================================================================
// 2. SCHEDULE ITEM CONTEXT MENU
// ============================================================================

/** Tọa độ cố định (`position: fixed`) tính theo viewport để neo menu ngữ cảnh không bị tràn màn hình. */
export interface ScheduleMenuPosition {
  /** Khoảng cách từ mép trên viewport (khi mở xuống dưới). */
  top?: number;
  /** Khoảng cách từ mép dưới viewport (khi lật mở lên trên ở các dòng cuối). */
  bottom?: number;
  /** Khoảng cách từ mép trái viewport (cho các cột đầu tuần). */
  left?: number;
  /** Khoảng cách từ mép phải viewport (cho các cột cuối tuần). */
  right?: number;
}

/** Props đầu vào cho menu ngữ cảnh `ScheduleItemContextMenu`. */
export interface ScheduleItemContextMenuProps {
  /** Bản ghi phân ca đang được click. */
  item: ScheduleAssignment;
  /** Tiêu đề hiển thị trên phần header của menu (tên ca hoặc tên nhân viên). */
  headerTitle: string;
  /** Khung giờ ca hiển thị bên phải header (nếu có). */
  headerTime?: string;
  /** Vị trí neo của menu trên viewport. */
  position: ScheduleMenuPosition;
  /** Cờ xác định người dùng hiện tại có vai trò nhân viên hay không. */
  isEmployeeRole: boolean;
  /** Cờ xác định ca được click có thuộc về chính người dùng đang đăng nhập hay không. */
  isMyShift: boolean;
  /** Callback đóng menu ngữ cảnh. */
  onClose: () => void;
  /** Callback mở modal gửi yêu cầu (nghỉ ca, đổi ca, sự cố check-in/out, làm thêm giờ). */
  onCreateRequest: (item: ScheduleAssignment, type: ScheduleRequestType) => void;
  /** Callback mở modal lịch sử các yêu cầu của ca làm việc. */
  onOpenHistory: (item: ScheduleAssignment) => void;
  /** Callback mở modal chỉnh sửa ca làm việc (dành cho vai trò quản lý). */
  onEditAssignment: (item: ScheduleAssignment) => void;
  /** Callback mở modal đổi ca làm việc 2 cột (dành cho vai trò quản lý, chỉ khi ca chưa chấm công). */
  onSwapAssignment?: (item: ScheduleAssignment) => void;
}

/**
 * Menu ngữ cảnh nổi khi click vào một thẻ ca làm việc trên bảng lịch (cả chế độ theo nhân viên và theo ca).
 * Cung cấp các hành động: Xin nghỉ ca, Đổi ca, Sự cố Check-in/Check-out, OT, Lịch sử yêu cầu và Cập nhật ca.
 */
export const ScheduleItemContextMenu: React.FC<ScheduleItemContextMenuProps> = ({
  item,
  headerTitle,
  headerTime,
  position,
  isEmployeeRole,
  isMyShift,
  onClose,
  onCreateRequest,
  onOpenHistory,
  onEditAssignment,
  onSwapAssignment,
}) => {
  /** Đóng menu và mở form tạo yêu cầu theo đúng loại `ScheduleRequestType` đã chọn. */
  const triggerRequest = (type: ScheduleRequestType) => {
    onClose();
    onCreateRequest(item, type);
  };

  return (
    <div
      className="wsl-context-menu"
      style={{
        top: position.top,
        bottom: position.bottom,
        left: position.left,
        right: position.right,
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="wsl-context-menu-header">
        <span className="wsl-context-menu-title">{headerTitle}</span>
        {headerTime && <span className="wsl-context-menu-time">{headerTime}</span>}
      </div>

      <div className="wsl-context-menu-list">
        {isMyShift ? (
          <>
            <button
              type="button"
              className="wsl-context-menu-btn"
              onClick={() => triggerRequest(ScheduleRequestType.LeaveRequest)}
            >
              <CalendarX size={14} color="#0F766E" />
              <span>Xin nghỉ ca</span>
            </button>

            <button
              type="button"
              className="wsl-context-menu-btn"
              onClick={() => triggerRequest(ScheduleRequestType.ShiftSwap)}
            >
              <ArrowLeftRight size={14} color="#0F766E" />
              <span>Xin đổi ca làm việc</span>
            </button>

            <button
              type="button"
              className="wsl-context-menu-btn"
              onClick={() => triggerRequest(ScheduleRequestType.CheckInIncident)}
            >
              <LogIn size={14} color="#0F766E" />
              <span>Yêu cầu Check-in (Vào ca)</span>
            </button>

            <button
              type="button"
              className="wsl-context-menu-btn"
              onClick={() => triggerRequest(ScheduleRequestType.CheckOutIncident)}
            >
              <LogOut size={14} color="#D97706" />
              <span>Yêu cầu Check-out (Ra ca)</span>
            </button>

            <button
              type="button"
              className="wsl-context-menu-btn"
              onClick={() => triggerRequest(ScheduleRequestType.Overtime)}
            >
              <Clock size={14} color="#2563EB" />
              <span>Làm thêm giờ (OT)</span>
            </button>
          </>
        ) : (
          <button
            type="button"
            className="wsl-context-menu-btn"
            onClick={() => triggerRequest(ScheduleRequestType.ShiftSwap)}
            title={`Đổi ca với ${item.employeeName}`}
          >
            <ArrowLeftRight size={14} color="#0F766E" />
            <span>Đổi ca với {item.employeeName?.split(' ').pop()}</span>
          </button>
        )}

        <div className="wsl-context-menu-divider" />

        <button
          type="button"
          className="wsl-context-menu-btn"
          onClick={() => {
            onClose();
            onOpenHistory(item);
          }}
        >
          <History size={14} color="#64748B" />
          <span>Lịch sử các yêu cầu</span>
        </button>

        {!isEmployeeRole && (
          <>
            <div className="wsl-context-menu-divider" />
            {onSwapAssignment && (() => {
              const canSwap = isScheduleEligibleForSwap(item);
              return (
                <button
                  type="button"
                  className="wsl-context-menu-btn"
                  disabled={!canSwap}
                  style={!canSwap ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                  title={
                    canSwap
                      ? 'Đổi ca làm việc cho nhân viên khác cùng chi nhánh'
                      : 'Ca đã chấm công hoặc đã nghỉ, không thể đổi ca'
                  }
                  onClick={() => {
                    if (!canSwap) return;
                    onClose();
                    onSwapAssignment(item);
                  }}
                >
                  <ArrowLeftRight size={14} color={canSwap ? '#0070F4' : '#94A3B8'} />
                  <span>Đổi ca làm việc</span>
                </button>
              );
            })()}
            <button
              type="button"
              className="wsl-context-menu-btn"
              onClick={() => {
                onClose();
                onEditAssignment(item);
              }}
            >
              <Edit3 size={14} color="#0F766E" />
              <span>Cập nhật ca làm</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 3. WORK SCHEDULE GRID
// ============================================================================

/** Props đầu vào cho lưới ma trận lịch làm việc tuần `WorkScheduleGrid`. */
export interface WorkScheduleGridProps {
  /** Chế độ hiển thị hiện tại: theo nhân viên (`by_employee`) hoặc theo ca (`by_shift`). */
  viewMode: 'by_employee' | 'by_shift';
  /** Cờ xác định người dùng đang đăng nhập là nhân viên. */
  isEmployeeRole: boolean;
  /** Trạng thái đang tải dữ liệu để truyền xuống thanh phân trang. */
  isLoading: boolean;
  /** Thông tin người dùng hiện tại để xác định quyền thao tác trên ca của chính mình ở chế độ theo ca. */
  user?: { id?: string; fullName?: string; email?: string } | null;
  /** Danh sách 7 cột ngày trong tuần hiện hành. */
  daysHeader: WeekDayHeader[];
  /** Toàn bộ danh sách phân ca của tuần hiện hành. */
  assignments: ScheduleAssignment[];
  /** Tổng số nhân viên sau khi lọc (dùng cho phân trang chế độ theo nhân viên). */
  filteredEmployeesCount: number;
  /** Danh sách nhân viên hiển thị ở trang hiện tại. */
  paginatedEmployees: Employee[];
  /** Trang hiện tại của danh sách nhân viên. */
  currentPage: number;
  /** Số dòng nhân viên trên mỗi trang. */
  pageSize: number;
  /** Tổng số ca mẫu sau khi lọc (dùng cho phân trang chế độ theo ca). */
  filteredShiftsCount: number;
  /** Danh sách ca mẫu hiển thị ở trang hiện tại. */
  paginatedShifts: WorkShiftDefinition[];
  /** Trang hiện tại của danh sách ca mẫu. */
  shiftCurrentPage: number;
  /** Số dòng ca mẫu trên mỗi trang. */
  shiftPageSize: number;
  /** Khóa định danh của thẻ ca đang mở menu ngữ cảnh (`null` nếu đang đóng). */
  openMenuScheduleId: string | null;
  /** Vị trí tọa độ cố định của menu ngữ cảnh đang mở. */
  menuPosition: ScheduleMenuPosition | null;
  /** Callback cập nhật khóa định danh thẻ ca đang mở menu ngữ cảnh. */
  onSetOpenMenuScheduleId: (id: string | null) => void;
  /** Callback cập nhật tọa độ hiển thị menu ngữ cảnh. */
  onSetMenuPosition: (pos: ScheduleMenuPosition | null) => void;
  /** Callback mở modal chi tiết nhân viên khi click vào cột tên nhân viên. */
  onSelectDetailEmployee: (emp: Employee) => void;
  /** Callback mở modal phân ca nhanh tại ô `(empId, day)`. */
  onOpenCell: (empId: string, day: DayOfWeekKey) => void;
  /** Callback mở modal chỉnh sửa một phân ca. */
  onEditAssignment: (assignment: ScheduleAssignment) => void;
  /** Callback mở modal đổi ca làm việc 2 cột cho Chủ cửa hàng. */
  onSwapAssignment?: (assignment: ScheduleAssignment) => void;
  /** Callback kích hoạt xóa một phân ca từ nút `×` trên thẻ ca. */
  onDeleteAssignment: (assignId: string, e?: React.MouseEvent) => void;
  /** Callback mở modal tạo yêu cầu (nghỉ, đổi ca, sự cố, OT) cho ca đã chọn. */
  onOpenCreateRequest: (item: ScheduleAssignment, type: ScheduleRequestType) => void;
  /** Callback mở modal lịch sử yêu cầu của ca đã chọn. */
  onOpenHistory: (item: ScheduleAssignment) => void;
  /** Callback đổi trang ở chế độ xem theo nhân viên. */
  onEmployeePageChange: (page: number) => void;
  /** Callback đổi kích thước trang ở chế độ xem theo nhân viên. */
  onEmployeePageSizeChange: (size: number) => void;
  /** Callback đổi trang ở chế độ xem theo ca. */
  onShiftPageChange: (page: number) => void;
  /** Callback đổi kích thước trang ở chế độ xem theo ca. */
  onShiftPageSizeChange: (size: number) => void;
}

/**
 * Lưới ma trận lịch làm việc tuần cho `WorkSchedulePage`, hỗ trợ 2 chế độ hiển thị:
 * 1) Theo nhân viên (`by_employee`): mỗi dòng là một nhân viên, mỗi ô là danh sách ca + nút thêm nhanh `+`;
 * 2) Theo ca làm việc (`by_shift`): mỗi dòng là một ca mẫu, mỗi ô là danh sách nhân viên được phân ca.
 */
export const WorkScheduleGrid: React.FC<WorkScheduleGridProps> = ({
  viewMode,
  isEmployeeRole,
  isLoading,
  user,
  daysHeader,
  assignments,
  filteredEmployeesCount,
  paginatedEmployees,
  currentPage,
  pageSize,
  filteredShiftsCount,
  paginatedShifts,
  shiftCurrentPage,
  shiftPageSize,
  openMenuScheduleId,
  menuPosition,
  onSetOpenMenuScheduleId,
  onSetMenuPosition,
  onSelectDetailEmployee,
  onOpenCell,
  onEditAssignment,
  onSwapAssignment,
  onDeleteAssignment,
  onOpenCreateRequest,
  onOpenHistory,
  onEmployeePageChange,
  onEmployeePageSizeChange,
  onShiftPageChange,
  onShiftPageSizeChange,
}) => {
  /**
   * Tính toán tọa độ hiển thị (mở lên/xuống, căn trái/phải theo viewport) để mở hoặc đóng
   * menu ngữ cảnh `ScheduleItemContextMenu` cho thẻ ca vừa được click.
   */
  const computeAndOpenMenu = (
    e: React.MouseEvent<HTMLDivElement>,
    menuKey: string,
    isMenuOpen: boolean,
    isRightAligned: boolean,
    isLastRow: boolean
  ) => {
    if (isMenuOpen) {
      onSetOpenMenuScheduleId(null);
      onSetMenuPosition(null);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const estimatedMenuHeight = isEmployeeRole ? 245 : 285;
    const openUpward =
      (isLastRow || window.innerHeight - rect.bottom < estimatedMenuHeight + 16) &&
      rect.top > estimatedMenuHeight;
    onSetMenuPosition({
      top: openUpward ? undefined : rect.bottom + 4,
      bottom: openUpward ? window.innerHeight - rect.top + 4 : undefined,
      left: isRightAligned ? undefined : Math.max(8, rect.left),
      right: isRightAligned ? Math.max(8, window.innerWidth - rect.right) : undefined,
    });
    onSetOpenMenuScheduleId(menuKey);
  };

  // Chế độ xem 1: Theo nhân viên (`by_employee`)
  if (viewMode === 'by_employee') {
    return (
      <div className="emp-table-container">
        <table className="emp-table wsl-table">
          <thead>
            <tr>
              <th className="wsl-col-employee">Nhân viên</th>
              {daysHeader.map((d) => (
                <th
                  key={d.key}
                  className={d.isToday ? 'wsl-col-day wsl-col-day--today' : 'wsl-col-day'}
                >
                  <div>{d.label}</div>
                  <div className="wsl-col-day-date">{d.date}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filteredEmployeesCount === 0 ? (
              <tr>
                <td colSpan={8} className="wsl-empty-cell">
                  Không có nhân viên nào phù hợp với bộ lọc.
                </td>
              </tr>
            ) : (
              paginatedEmployees.map((emp, empRowIndex) => (
                <tr key={emp.id} className="wsl-emp-row">
                  <td
                    className="wsl-emp-cell"
                    onClick={() => onSelectDetailEmployee(emp)}
                    title="Nhấn để xem chi tiết lịch làm việc của nhân viên này"
                  >
                    <div className="wsl-emp-info">
                      <div className="wsl-emp-name">{emp.fullName}</div>
                      <div className="wsl-emp-code">{emp.employeeCode}</div>
                    </div>
                  </td>

                  {daysHeader.map((day, dayIndex) => {
                    const isRightAligned = dayIndex >= 4;
                    const matched = assignments.filter(
                      (a) => a && (isEmployeeRole || a.employeeId === emp.id) && a.dayOfWeek === day.key
                    );

                    return (
                      <td
                        key={day.key}
                        className={day.isToday ? 'wsl-day-cell wsl-day-cell--today' : 'wsl-day-cell'}
                      >
                        <div className="wsl-day-stack">
                          {matched.map((item) => {
                            const isOnLeave = isLeaveSchedule(item);
                            const isMenuOpen = openMenuScheduleId === item.id;
                            const isLastRow =
                              paginatedEmployees.length > 1 && empRowIndex === paginatedEmployees.length - 1;

                            return (
                              <div key={item.id} className="wsl-shift-chip-anchor">
                                <div
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!isEmployeeRole) {
                                      onEditAssignment(item);
                                      return;
                                    }
                                    computeAndOpenMenu(e, item.id, isMenuOpen, isRightAligned, isLastRow);
                                  }}
                                  className={
                                    isOnLeave
                                      ? 'wsl-shift-chip wsl-shift-chip--leave'
                                      : 'wsl-shift-chip'
                                  }
                                  style={
                                    isOnLeave
                                      ? undefined
                                      : {
                                          background: `${item.shiftColor}18`,
                                          color: item.shiftColor,
                                        }
                                  }
                                  title={
                                    !isEmployeeRole
                                      ? 'Bấm để xem chi tiết và chỉnh sửa ca làm việc'
                                      : 'Bấm để gửi yêu cầu hoặc thao tác ca làm'
                                  }
                                >
                                  <span>
                                    {isOnLeave ? `[Nghỉ] ${item.shiftName}` : item.shiftName}
                                    {item.approvalType === 'OVERTIME_SHIFT' && (
                                      <span className="wsl-ot-badge">OT</span>
                                    )}
                                  </span>
                                  {!isEmployeeRole && !isOnLeave && (
                                    <button
                                      type="button"
                                      className="wsl-shift-chip-delete"
                                      style={{ color: item.shiftColor }}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onDeleteAssignment(item.id, e);
                                      }}
                                      title="Hủy ca"
                                    >
                                      <X size={15} strokeWidth={2.5} />
                                    </button>
                                  )}
                                </div>

                                {isMenuOpen && menuPosition && (
                                  <ScheduleItemContextMenu
                                    item={item}
                                    headerTitle={item.shiftName}
                                    headerTime={item.shiftTime}
                                    position={menuPosition}
                                    isEmployeeRole={isEmployeeRole}
                                    isMyShift
                                    onClose={() => onSetOpenMenuScheduleId(null)}
                                    onCreateRequest={onOpenCreateRequest}
                                    onOpenHistory={onOpenHistory}
                                    onEditAssignment={onEditAssignment}
                                    onSwapAssignment={onSwapAssignment}
                                  />
                                )}
                              </div>
                            );
                          })}

                          <button
                            type="button"
                            className="wsl-add-cell-btn"
                            onClick={() => onOpenCell(emp.id, day.key)}
                            title="Thêm lịch làm việc"
                          >
                            +
                          </button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>

        <TablePagination
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={filteredEmployeesCount}
          pageSizeOptions={[10, 20, 50]}
          onPageChange={onEmployeePageChange}
          onPageSizeChange={onEmployeePageSizeChange}
          itemLabel="nhân viên"
          isLoading={isLoading}
        />
      </div>
    );
  }

  // Chế độ xem 2: Theo ca làm việc (`by_shift`)
  return (
    <div className="emp-table-container">
      <table className="emp-table wsl-table">
        <thead>
          <tr>
            <th className="wsl-col-shift">Ca làm việc</th>
            {daysHeader.map((d) => (
              <th
                key={d.key}
                className={d.isToday ? 'wsl-col-day wsl-col-day--today' : 'wsl-col-day'}
              >
                <div>{d.label}</div>
                <div className="wsl-col-day-date">{d.date}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filteredShiftsCount === 0 ? (
            <tr>
              <td colSpan={8} className="wsl-empty-cell">
                Chưa có ca làm việc nào được cấu hình cho chi nhánh này.
              </td>
            </tr>
          ) : (
            paginatedShifts.map((sh, shiftRowIndex) => (
              <tr key={sh.id} className="wsl-shift-row">
                <td className="wsl-shift-cell">
                  <div className="wsl-shift-name">{sh.name}</div>
                  <div className="wsl-shift-time">
                    {sh.id === 'custom'
                      ? 'Thời gian linh hoạt theo phân ca'
                      : `${sh.startTime} - ${sh.endTime} (${sh.totalHours}h)`}
                  </div>
                </td>

                {daysHeader.map((day, dayIndex) => {
                  const isRightAligned = dayIndex >= 4;
                  const assignedEmps = assignments.filter(
                    (a) =>
                      a &&
                      (a.shiftId === sh.id || a.shiftName.toLowerCase() === sh.name.toLowerCase()) &&
                      a.dayOfWeek === day.key
                  );

                  return (
                    <td
                      key={day.key}
                      className={
                        day.isToday
                          ? 'wsl-shift-day-cell wsl-shift-day-cell--today'
                          : 'wsl-shift-day-cell'
                      }
                    >
                      <div className="wsl-shift-day-stack">
                        {assignedEmps.map((item) => {
                          if (!item) return null;
                          const isOnLeave = isLeaveSchedule(item);
                          const menuKey = `shift_${item.id}`;
                          const isMenuOpen = openMenuScheduleId === menuKey;
                          const isLastRow =
                            paginatedShifts.length > 1 && shiftRowIndex === paginatedShifts.length - 1;
                          const isMyShift =
                            !isEmployeeRole ||
                            Boolean(
                              (user?.id && item.employeeId === user.id) ||
                                (user?.fullName &&
                                  item.employeeName?.trim().toLowerCase() ===
                                    user.fullName.trim().toLowerCase()) ||
                                (user?.email &&
                                  item.employeeCode?.trim().toLowerCase() ===
                                    user.email.split('@')[0].trim().toLowerCase())
                            );

                          return (
                            <div key={item.id} className="wsl-emp-card-anchor">
                              <div
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!isEmployeeRole) {
                                    onEditAssignment(item);
                                    return;
                                  }
                                  computeAndOpenMenu(e, menuKey, isMenuOpen, isRightAligned, isLastRow);
                                }}
                                className={
                                  isOnLeave ? 'wsl-emp-card wsl-emp-card--leave' : 'wsl-emp-card'
                                }
                                title={
                                  !isEmployeeRole
                                    ? 'Bấm để xem chi tiết và chỉnh sửa ca làm việc'
                                    : 'Bấm để gửi yêu cầu hoặc thao tác ca làm'
                                }
                              >
                                <div
                                  className={
                                    isOnLeave
                                      ? 'wsl-emp-card-name wsl-emp-card-name--leave'
                                      : 'wsl-emp-card-name'
                                  }
                                >
                                  <User size={13} color={isOnLeave ? '#7E22CE' : '#0F766E'} />
                                  <span>
                                    {isOnLeave ? `[Nghỉ] ${item.employeeName || ''}` : item.employeeName || ''}
                                    {item.approvalType === 'OVERTIME_SHIFT' && (
                                      <span className="wsl-ot-badge">OT</span>
                                    )}
                                  </span>
                                </div>
                                {sh.id === 'custom' && item.shiftTime && (
                                  <div className="wsl-custom-time-badge">{item.shiftTime}</div>
                                )}
                              </div>

                              {isMenuOpen && menuPosition && (
                                <ScheduleItemContextMenu
                                  item={item}
                                  headerTitle={item.employeeName}
                                  headerTime={item.shiftTime || sh.startTime}
                                  position={menuPosition}
                                  isEmployeeRole={isEmployeeRole}
                                  isMyShift={isMyShift}
                                  onClose={() => onSetOpenMenuScheduleId(null)}
                                  onCreateRequest={onOpenCreateRequest}
                                  onOpenHistory={onOpenHistory}
                                  onEditAssignment={onEditAssignment}
                                  onSwapAssignment={onSwapAssignment}
                                />
                              )}
                            </div>
                          );
                        })}
                        {assignedEmps.length === 0 && (
                          <span className="wsl-empty-shift-text">Trống ca</span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>

      <TablePagination
        currentPage={shiftCurrentPage}
        pageSize={shiftPageSize}
        totalItems={filteredShiftsCount}
        pageSizeOptions={[10, 20, 50]}
        onPageChange={onShiftPageChange}
        onPageSizeChange={onShiftPageSizeChange}
        itemLabel="ca làm việc"
        isLoading={isLoading}
      />
    </div>
  );
};
