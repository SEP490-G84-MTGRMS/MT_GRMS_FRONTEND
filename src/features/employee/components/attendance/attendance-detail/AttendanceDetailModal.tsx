/**
 * Modal Chi tiết & Chấm công thủ công (`AttendanceDetailModal`).
 * - Vai trò Nhân viên (`isReadOnly = true`): hiển thị giao diện xem chi tiết ca làm việc,
 *   đối soát vào/ra thực tế, tổng giờ tính lương và ghi chú quản lý.
 * - Vai trò Chủ cửa hàng / Quản lý: quản lý state, tải cấu hình ca chi nhánh & chi tiết lịch,
 *   cho phép đổi ca, chấm công thủ công 3 chế độ (`Đi làm`, `Nghỉ phép hưởng lương`, `Nghỉ không lương`)
 *   và hủy kết quả chấm công có xác nhận lý do (`ConfirmModal`).
 */
import React, { useState, useEffect, useMemo } from 'react';
import {
  Building2,
  Trash2,
  X,
  Loader2,
  Clock,
  Info,
  LogIn,
  LogOut,
  Calendar,
  FileText,
  UserCheck,
  Plus,
  ArrowLeftRight,
} from 'lucide-react';
import {
  SwapScheduleModal,
  isScheduleEligibleForSwap,
} from '../../work-schedule/SwapScheduleModal';
import type { AttendanceRecord, ScheduleAdjustmentItem } from '../../../types';
import type { ScheduleRequestType } from '../../../types/scheduleApprovalTypes';
import { shiftConfigApi, type ShiftConfigDto } from '../../../api/shiftConfigApi';
import {
  MANUAL_ATTENDANCE_TYPE,
  scheduleApi,
  type ScheduleResponse,
  type UpdateSchedulePayload,
  type ManualAttendancePayload,
} from '../../../api/scheduleApi';
import {
  NotificationModal,
  ConfirmModal,
  type NotificationType,
} from '../../../../../components/common';
import {
  detectAttendanceType,
  extractHHmm,
  validateManualAttendanceInputs,
  validateResetAttendanceReason,
  getStaffAttendanceBadge,
  getOwnerStatusMeta,
  parseScheduleAdjustments,
  PENALTY_PRESET_OPTIONS,
  BONUS_PRESET_OPTIONS,
  type AttendanceModeType,
} from './attendanceDetailUtils';
import '../../../css/components/AttendanceDetailModal.css';

/**
 * Props đầu vào của `AttendanceDetailModal`.
 */
export interface AttendanceDetailModalProps {
  /** Cờ bật/tắt hiển thị modal */
  isOpen: boolean;
  /** Callback đóng modal */
  onClose: () => void;
  /** Bản ghi chấm công của ca đang chọn (`null` thì không render modal) */
  record: AttendanceRecord | null;
  /** Callback cập nhật nhanh trạng thái chấm công trên giao diện bảng (optimistic/sync) */
  onUpdateStatus?: (recordId: string, newStatus: AttendanceRecord['status']) => void;
  /** Callback thông báo trang cha tải lại dữ liệu sau khi lưu hoặc hủy chấm công */
  onSaved?: () => void;
  /** Chế độ chỉ xem dành cho Nhân viên hoặc khi Chủ cửa hàng chọn "Xem chi tiết chấm công" */
  isReadOnly?: boolean;
  /** Callback mở modal gửi yêu cầu sự cố / OT (tùy chọn cho ngữ cảnh nhân viên) */
  onRequestIncident?: (record: AttendanceRecord, type: ScheduleRequestType) => void;
}

/**
 * Props nội bộ cho khung xem chi tiết chỉ đọc (dành cho Nhân viên hoặc xem chi tiết).
 */
interface StaffAttendanceDetailViewProps {
  record: AttendanceRecord;
  onClose: () => void;
  onRequestIncident?: (record: AttendanceRecord, type: ScheduleRequestType) => void;
}

/**
 * Props nội bộ cho khung chấm công thủ công của Chủ cửa hàng / Quản lý.
 */
interface OwnerAttendanceDetailContentProps {
  record: AttendanceRecord;
  onClose: () => void;
  onUpdateStatus?: (recordId: string, newStatus: AttendanceRecord['status']) => void;
  onSaved?: () => void;
}

/**
 * Trạng thái hiển thị hộp thoại thông báo (`NotificationModal`) bên trong modal chi tiết chấm công.
 */
interface DetailNotificationState {
  isOpen: boolean;
  type: NotificationType;
  title: string;
  message: string | React.ReactNode;
  closeParentOnDismiss?: boolean;
}

type AttendanceModalTab = 'attendance' | 'penalty' | 'bonus';

interface EditableAdjustmentRow {
  id: string;
  type: 'Bonus' | 'Penalty';
  name: string;
  isCustom: boolean;
  count: number;
  unitAmount: number;
}

const OTHER_OPTION_VALUE = '__OTHER__';

/** Định dạng số nguyên không âm theo dấu phẩy ngăn cách hàng nghìn (VD: `100,000`). */
const formatCommaNumber = (value: number): string =>
  Math.max(0, Math.round(Number(value) || 0)).toLocaleString('en-US');

/** Chuyển danh sách khoản thưởng/phạt từ API sang các dòng có thể chỉnh sửa trong bảng theo loại (`Bonus` / `Penalty`). */
const toEditableRows = (
  items: ScheduleAdjustmentItem[],
  kind: 'Bonus' | 'Penalty'
): EditableAdjustmentRow[] => {
  const presets: readonly string[] =
    kind === 'Penalty' ? PENALTY_PRESET_OPTIONS : BONUS_PRESET_OPTIONS;
  return items
    .filter((item) => item.type === kind)
    .map((item, idx) => ({
      id: `${kind.toLowerCase()}_${idx}_${item.name}`,
      type: kind,
      name: item.name,
      isCustom: !presets.includes(item.name),
      count: Math.max(1, Math.floor(Number(item.count) || 1)),
      unitAmount: Math.max(0, Number(item.unitAmount) || 0),
    }));
};

interface ScheduleAdjustmentsSectionProps {
  kind: 'Penalty' | 'Bonus';
  rows: EditableAdjustmentRow[];
  readOnly?: boolean;
  onAdd?: () => void;
  onUpdate?: (id: string, patch: Partial<EditableAdjustmentRow>) => void;
  onRemove?: (id: string) => void;
}

/**
 * Bảng hiển thị và chỉnh sửa danh sách khoản phạt vi phạm hoặc thưởng gắn với ca làm việc.
 */
const ScheduleAdjustmentsSection: React.FC<ScheduleAdjustmentsSectionProps> = ({
  kind,
  rows,
  readOnly = false,
  onAdd,
  onUpdate,
  onRemove,
}) => {
  const isPenalty = kind === 'Penalty';
  const presets: readonly string[] = isPenalty ? PENALTY_PRESET_OPTIONS : BONUS_PRESET_OPTIONS;
  const colLabel = isPenalty ? 'Loại phạt' : 'Loại thưởng';
  const addLabel = isPenalty ? '+ Thêm phạt' : '+ Thêm thưởng';
  const totalLabel = isPenalty ? 'Tổng phạt vi phạm' : 'Tổng thưởng';
  const emptyText = isPenalty
    ? 'Chưa có khoản phạt vi phạm nào cho ca làm việc này.'
    : 'Chưa có khoản thưởng nào cho ca làm việc này.';
  const customPlaceholder = isPenalty
    ? 'Nhập tên khoản phạt...'
    : 'Nhập tên khoản thưởng...';

  const totalAmount = rows.reduce(
    (sum, r) => sum + Math.max(1, Math.floor(r.count || 1)) * Math.max(0, r.unitAmount || 0),
    0
  );

  return (
    <div className="adm-adj-section">
      <div className="adm-adj-table-wrap">
        <table className="adm-adj-table">
          <thead>
            <tr>
              <th className="adm-adj-col-name">{colLabel}</th>
              <th className="adm-adj-col-count">Số lần</th>
              <th className="adm-adj-col-unit">Mức áp dụng</th>
              <th className="adm-adj-col-total">Thành tiền</th>
              <th className="adm-adj-col-action"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="adm-adj-empty">
                  {emptyText}
                </td>
              </tr>
            ) : (
              rows.map((row) => {
                const lineTotal =
                  Math.max(1, Math.floor(row.count || 1)) * Math.max(0, row.unitAmount || 0);
                const selectVal = row.isCustom ? OTHER_OPTION_VALUE : row.name;

                return (
                  <tr key={row.id}>
                    <td>
                      {readOnly ? (
                        <span className="adm-adj-readonly-name">{row.name}</span>
                      ) : (
                        <div className="adm-adj-name-cell">
                          <select
                            className="emp-form-select adm-adj-select"
                            value={selectVal}
                            disabled={readOnly}
                            aria-label={colLabel}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === OTHER_OPTION_VALUE) {
                                onUpdate?.(row.id, {
                                  isCustom: true,
                                  name: presets.includes(row.name) ? '' : row.name,
                                });
                              } else {
                                onUpdate?.(row.id, { isCustom: false, name: val });
                              }
                            }}
                          >
                            {presets.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                            <option value={OTHER_OPTION_VALUE}>Khác (tự nhập)...</option>
                          </select>
                          {row.isCustom && (
                            <input
                              type="text"
                              className="emp-form-input adm-adj-custom-input"
                              placeholder={customPlaceholder}
                              value={row.name}
                              maxLength={120}
                              disabled={readOnly}
                              onChange={(e) =>
                                onUpdate?.(row.id, { name: e.target.value })
                              }
                            />
                          )}
                        </div>
                      )}
                    </td>
                    <td>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        className="emp-form-input adm-adj-count-input"
                        value={row.count}
                        disabled={readOnly}
                        aria-label="Số lần"
                        onChange={(e) => {
                          const parsed = parseInt(e.target.value, 10);
                          onUpdate?.(row.id, {
                            count: Number.isFinite(parsed) && parsed >= 1 ? parsed : 1,
                          });
                        }}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="emp-form-input adm-adj-unit-input"
                        placeholder="0"
                        value={row.unitAmount > 0 ? formatCommaNumber(row.unitAmount) : ''}
                        disabled={readOnly}
                        aria-label="Mức áp dụng"
                        onChange={(e) => {
                          const digits = e.target.value.replace(/[^0-9]/g, '');
                          const num = digits ? Number(digits) : 0;
                          onUpdate?.(row.id, {
                            unitAmount: Number.isFinite(num) && num >= 0 ? num : 0,
                          });
                        }}
                      />
                    </td>
                    <td
                      className={`adm-adj-total-cell ${
                        isPenalty ? 'adm-adj-total-cell--penalty' : 'adm-adj-total-cell--bonus'
                      }`}
                    >
                      {formatCommaNumber(lineTotal)}
                    </td>
                    <td className="adm-adj-action-cell">
                      {!readOnly && (
                        <button
                          type="button"
                          className="adm-adj-delete-btn"
                          onClick={() => onRemove?.(row.id)}
                          title="Xóa dòng này"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="adm-adj-footer">
        <div>
          {!readOnly && (
            <button
              type="button"
              className={`adm-adj-add-btn ${
                isPenalty ? 'adm-adj-add-btn--penalty' : 'adm-adj-add-btn--bonus'
              }`}
              onClick={onAdd}
            >
              <Plus size={14} />
              <span>{addLabel.replace(/^\+\s*/, '')}</span>
            </button>
          )}
        </div>
        <div className="adm-adj-summary">
          <span className="adm-adj-summary-label">{totalLabel}:</span>
          <span
            className={`adm-adj-summary-value ${
              isPenalty ? 'adm-adj-summary-value--penalty' : 'adm-adj-summary-value--bonus'
            }`}
          >
            {formatCommaNumber(totalAmount)} đ
          </span>
        </div>
      </div>
    </div>
  );
};

/**
 * Render nhãn phương thức chấm công (`Chờ duyệt yêu cầu chấm công`, `Đã duyệt yêu cầu chấm công`,
 * hoặc `Chấm công thủ công`) hiển thị cạnh giờ vào/ra thực tế trong giao diện xem chi tiết.
 *
 * @param method Mã phương thức chấm công từ backend (`'MANUAL'`, `'INCIDENT_PENDING'`, `'INCIDENT_EXPLAINED'`, ...).
 */
const renderMethodBadge = (method?: string | null) => {
  if (method === 'INCIDENT_PENDING') {
    return (
      <span className="adm-method-badge adm-method-badge--incident-pending">
        <Clock size={12} />
        Chờ duyệt yêu cầu
      </span>
    );
  }
  if (method === 'INCIDENT_EXPLAINED') {
    return (
      <span className="adm-method-badge adm-method-badge--incident-explained">
        <UserCheck size={12} />
        Đã duyệt yêu cầu
      </span>
    );
  }
  if (method === 'MANUAL') {
    return (
      <span className="adm-method-badge adm-method-badge--manual">
        <UserCheck size={12} />
        Chấm công thủ công
      </span>
    );
  }
  return <span className="adm-method-text">Chấm công thủ công</span>;
};

/**
 * Giao diện xem chi tiết ca làm việc & kết quả chấm công ở chế độ chỉ đọc (`isReadOnly = true`).
 * Tự tải chi tiết lịch từ `GET /api/schedules/{id}` để hiển thị đầy đủ
 * số phút đi muộn/về sớm/OT, tổng giờ làm tính lương và ghi chú quản lý.
 */
const StaffAttendanceDetailView: React.FC<StaffAttendanceDetailViewProps> = ({
  record,
  onClose,
}) => {
  /** Dữ liệu chi tiết lịch làm việc lấy trực tiếp từ API */
  const [scheduleDetail, setScheduleDetail] = useState<ScheduleResponse | null>(null);
  /** Trạng thái đang tải chi tiết ca từ máy chủ */
  const [isLoading, setIsLoading] = useState<boolean>(true);
  /** Tab đang mở trong modal xem chi tiết */
  const [activeTab, setActiveTab] = useState<AttendanceModalTab>('attendance');

  useEffect(() => {
    setActiveTab('attendance');
  }, [record.id]);

  /** Tải chi tiết lịch làm việc từ `GET /api/schedules/{id}` mỗi khi đổi bản ghi */
  useEffect(() => {
    let isMounted = true;
    const fetchDetail = async () => {
      if (!record.id) {
        setIsLoading(false);
        return;
      }
      try {
        const detail = await scheduleApi.getScheduleById(record.id);
        if (isMounted) setScheduleDetail(detail);
      } catch (err) {
        console.warn('Lỗi lấy chi tiết lịch làm việc:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchDetail();
    return () => {
      isMounted = false;
    };
  }, [record.id]);

  /** Thông số kế hoạch ca (giờ bắt đầu, kết thúc, số giờ định mức) */
  const planStart = extractHHmm(scheduleDetail?.plannedStartTime || record.plannedStartTime);
  const planEnd = extractHHmm(scheduleDetail?.plannedEndTime || record.plannedEndTime);
  const duration = scheduleDetail?.durationHours ?? record.workHours ?? 8;

  /** Giờ vào/ra thực tế đã định dạng `HH:mm` (ưu tiên dữ liệu mới nhất từ `scheduleDetail`) */
  const actualIn = scheduleDetail?.checkInTime
    ? extractHHmm(scheduleDetail.checkInTime)
    : record.checkInTime
      ? extractHHmm(record.checkInTime)
      : null;

  const actualOut = scheduleDetail?.checkOutTime
    ? extractHHmm(scheduleDetail.checkOutTime)
    : record.checkOutTime
      ? extractHHmm(record.checkOutTime)
      : null;

  /** Các chỉ số đi muộn, về sớm, làm thêm giờ và tổng giờ công tính lương */
  const lateMins = scheduleDetail?.lateMinutes ?? record.lateMinutes ?? 0;
  const earlyMins = scheduleDetail?.earlyLeaveMinutes ?? 0;
  const overtimeMins = scheduleDetail?.overtimeMinutes ?? 0;
  const actualHours = scheduleDetail?.actualWorkHours ?? record.workHours ?? 0;

  /** Xác định ca có giờ OT đã được duyệt hay không */
  const hasApprovedOt =
    (scheduleDetail?.approvalType === 'OVERTIME' || scheduleDetail?.approvalStatus === 'Approved') &&
    overtimeMins > 0;

  /** Cấu hình màu sắc & nhãn badge trạng thái tổng quát ở phần đầu modal */
  const badge = getStaffAttendanceBadge({
    approvalType: scheduleDetail?.approvalType || record.approvalType,
    checkInMethod: scheduleDetail?.checkInMethod || record.checkInMethod,
    statusStr: (scheduleDetail?.status || record.status || '').toLowerCase(),
    lateMins,
    earlyMins,
    actualIn,
    actualOut,
  });

  const parsedAdjustments = useMemo(
    () => parseScheduleAdjustments(scheduleDetail?.adjustmentsJson ?? record.adjustmentsJson),
    [scheduleDetail?.adjustmentsJson, record.adjustmentsJson]
  );
  const penaltyRows = useMemo(
    () => toEditableRows(parsedAdjustments, 'Penalty'),
    [parsedAdjustments]
  );
  const bonusRows = useMemo(
    () => toEditableRows(parsedAdjustments, 'Bonus'),
    [parsedAdjustments]
  );

  return (
    <div className="emp-modal-overlay adm-overlay">
      <div className="emp-modal-card adm-card adm-card--staff">
        {/* Header hiển thị tiêu đề, badge trạng thái và thông tin nhân viên / chi nhánh */}
        <div className="emp-modal-header adm-header adm-header--staff">
          <div className="adm-header-main">
            <div className="adm-title-row">
              <h3 className="adm-staff-title">
                Chi tiết ca làm việc & Chấm công
              </h3>
              <span
                className="adm-status-badge"
                style={{
                  backgroundColor: badge.bg,
                  color: badge.color,
                  borderColor: badge.border,
                }}
              >
                {badge.label}
              </span>
            </div>
            <div className="adm-meta-row">
              <span>
                <b>{record.employeeName}</b> ({record.employeeCode})
              </span>
              <span className="adm-meta-sep">•</span>
              <span className="adm-branch-inline">
                <Building2 size={13} className="adm-icon-shrink" />
                {record.branchName || record.gpsLocation || 'Chi nhánh'}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="emp-modal-close-btn adm-close-btn"
            onClick={onClose}
            title="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        {/* Thanh 3 tab ngang: Chấm công | Phạt vi phạm | Thưởng */}
        <div className="adm-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'attendance'}
            className={`adm-tab-btn ${activeTab === 'attendance' ? 'adm-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('attendance')}
          >
            <span>Chấm công</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'penalty'}
            className={`adm-tab-btn ${activeTab === 'penalty' ? 'adm-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('penalty')}
          >
            <span>Phạt vi phạm</span>
            {penaltyRows.length > 0 && (
              <span className="adm-tab-badge adm-tab-badge--penalty">{penaltyRows.length}</span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bonus'}
            className={`adm-tab-btn ${activeTab === 'bonus' ? 'adm-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('bonus')}
          >
            <span>Thưởng</span>
            {bonusRows.length > 0 && (
              <span className="adm-tab-badge adm-tab-badge--bonus">{bonusRows.length}</span>
            )}
          </button>
        </div>

        {/* Body chi tiết ca làm việc, đối soát vào/ra, thống kê giờ công và ghi chú */}
        <div className="emp-modal-body adm-body">
          {isLoading ? (
            <div className="adm-loading">
              <Loader2 size={24} className="emp-spin" />
              <span className="adm-loading-text">Đang tải dữ liệu ca làm việc...</span>
            </div>
          ) : activeTab === 'penalty' ? (
            <ScheduleAdjustmentsSection kind="Penalty" rows={penaltyRows} readOnly={true} />
          ) : activeTab === 'bonus' ? (
            <ScheduleAdjustmentsSection kind="Bonus" rows={bonusRows} readOnly={true} />
          ) : (
            <>
              {/* Khối thông tin kế hoạch ca (tên ca, ngày, khung giờ kế hoạch, định mức) */}
              <div className="adm-plan-card">
                <div className="adm-plan-left">
                  <div className="adm-plan-icon">
                    <Calendar size={20} />
                  </div>
                  <div className="adm-plan-info">
                    <div className="adm-plan-name">
                      {record.shiftName || 'Ca làm việc'} {record.shiftCode ? `(${record.shiftCode})` : ''}
                    </div>
                    <div className="adm-plan-date">
                      Ngày:{' '}
                      <b className="adm-plan-date-val">
                        Thứ {record.dayOfWeek ? record.dayOfWeek.replace('T', '') : '2'}, {record.dateStr}
                      </b>
                    </div>
                  </div>
                </div>

                <div className="adm-plan-right">
                  <div className="adm-plan-time">
                    {planStart} - {planEnd}
                  </div>
                  <div className="adm-plan-duration">
                    Định mức: {duration} giờ
                  </div>
                </div>
              </div>

              {/* Khối đối soát Vào ca / Ra ca gồm giờ thực tế và phương thức chấm công */}
              <div className="adm-inout-grid">
                {/* Cột VÀO CA */}
                <div className="adm-inout-card">
                  <div className="adm-inout-head">
                    <div className="adm-inout-label">
                      <LogIn size={16} color="#059669" />
                      <span>Vào ca</span>
                    </div>
                    <span className="adm-inout-planned">Dự kiến: {planStart}</span>
                  </div>

                  <div>
                    <div className={`adm-inout-time ${!actualIn ? 'adm-inout-time--empty' : ''}`}>
                      {actualIn || '--:--'}
                    </div>
                    {actualIn ? (
                      <div className="adm-inout-tags">
                        {renderMethodBadge(scheduleDetail?.checkInMethod)}
                        {lateMins > 0 ? (
                          <span className="adm-inout-tag adm-inout-tag--danger">
                            (Đi muộn {lateMins}p)
                          </span>
                        ) : (
                          <span className="adm-inout-tag adm-inout-tag--success">
                            (Đúng giờ)
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="adm-inout-empty">Chưa ghi nhận điểm danh vào</div>
                    )}
                  </div>
                </div>

                {/* Cột RA CA */}
                <div className="adm-inout-card">
                  <div className="adm-inout-head">
                    <div className="adm-inout-label">
                      <LogOut size={16} color="#0284C7" />
                      <span>Ra ca</span>
                    </div>
                    <span className="adm-inout-planned">Dự kiến: {planEnd}</span>
                  </div>

                  <div>
                    <div className={`adm-inout-time ${!actualOut ? 'adm-inout-time--empty' : ''}`}>
                      {actualOut || '--:--'}
                    </div>
                    {actualOut ? (
                      <div className="adm-inout-tags">
                        {renderMethodBadge(scheduleDetail?.checkOutMethod)}
                        {earlyMins > 0 ? (
                          <span className="adm-inout-tag adm-inout-tag--danger">
                            (Về sớm {earlyMins}p)
                          </span>
                        ) : hasApprovedOt ? (
                          <span className="adm-inout-tag adm-inout-tag--teal">
                            (Tăng ca {overtimeMins}p - Đã duyệt)
                          </span>
                        ) : actualOut && planEnd && actualOut > planEnd ? (
                          <span className="adm-inout-tag adm-inout-tag--warning">
                            (Sau giờ ca - Chưa duyệt OT)
                          </span>
                        ) : (
                          <span className="adm-inout-tag adm-inout-tag--success">
                            (Hoàn tất ca)
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="adm-inout-empty">Chưa ghi nhận điểm danh ra</div>
                    )}
                  </div>
                </div>
              </div>

              {/* Thống kê tổng giờ làm tính lương và trạng thái OT */}
              <div className="adm-summary-card">
                <div className="adm-summary-left">
                  <div className="adm-summary-label">TỔNG GIỜ LÀM TÍNH LƯƠNG</div>
                  <div className="adm-summary-value">
                    <span>{actualHours.toFixed(2)} giờ</span>
                  </div>
                </div>

                <div className="adm-summary-right">
                  <div className="adm-summary-quota">
                    Định mức: <b>{duration} giờ</b>
                  </div>
                  {hasApprovedOt ? (
                    <div className="adm-summary-ot adm-summary-ot--approved">
                      +{overtimeMins} phút làm thêm giờ (Đã duyệt OT)
                    </div>
                  ) : actualOut && planEnd && actualOut > planEnd ? (
                    <div className="adm-summary-ot adm-summary-ot--pending">
                      Chưa có đơn duyệt OT (Không tính giờ làm thêm)
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Ghi chú của quản lý hoặc lý do duyệt (nếu có) */}
              {(record.note || scheduleDetail?.approvalReason) && (
                <div className="adm-note-box">
                  <FileText size={16} color="#64748B" className="adm-icon-top" />
                  <div className="adm-note-text">
                    <b>Ghi chú:</b> {scheduleDetail?.approvalReason || record.note}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer chỉ gồm nút Đóng */}
        <div className="emp-modal-footer adm-footer adm-footer--staff">
          <button
            type="button"
            className="emp-btn emp-btn-secondary adm-footer-btn"
            onClick={onClose}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

/**
 * Giao diện & toàn bộ logic nghiệp vụ chấm công thủ công dành cho Chủ cửa hàng / Quản lý:
 * - Tải danh sách ca mẫu của chi nhánh và chi tiết lịch làm việc từ máy chủ.
 * - Hỗ trợ đổi ca mẫu, nhập ghi chú, chọn 1 trong 3 chế độ chấm công (`Đi làm`, `Nghỉ phép hưởng lương`, `Nghỉ không lương`).
 * - Hỗ trợ hủy kết quả chấm công (Reset) có hộp thoại xác nhận lý do (`ConfirmModal`).
 */
const OwnerAttendanceDetailContent: React.FC<OwnerAttendanceDetailContentProps> = ({
  record,
  onClose,
  onUpdateStatus,
  onSaved,
}) => {
  /** Danh sách ca mẫu khả dụng của chi nhánh để cho phép chuyển ca */
  const [availableShifts, setAvailableShifts] = useState<ShiftConfigDto[]>([]);
  /** ID ca mẫu đang chọn trong dropdown */
  const [selectedShiftId, setSelectedShiftId] = useState<string>('');
  /** Cờ đang tải danh sách ca mẫu chi nhánh */
  const [isLoadingShifts, setIsLoadingShifts] = useState<boolean>(false);
  /** Cờ đang gửi API lưu chấm công thủ công */
  const [isSaving, setIsSaving] = useState<boolean>(false);
  /** Cờ đang gửi API hủy kết quả chấm công */
  const [isResetting, setIsResetting] = useState<boolean>(false);
  /** Bản ghi chi tiết lịch làm việc tải mới nhất từ `GET /api/schedules/{id}` */
  const [scheduleDetail, setScheduleDetail] = useState<ScheduleResponse | null>(null);

  /** State quản lý modal xác nhận hủy chấm công và validate lý do hủy */
  const [confirmResetOpen, setConfirmResetOpen] = useState<boolean>(false);
  const [resetReason, setResetReason] = useState<string>('');
  const [resetReasonError, setResetReasonError] = useState<string>('');

  /** State quản lý modal thông báo kết quả / cảnh báo / hướng dẫn */
  const [notification, setNotification] = useState<DetailNotificationState>({
    isOpen: false,
    type: 'info',
    title: '',
    message: '',
    closeParentOnDismiss: false,
  });

  /** Tab đang mở trong modal chấm công (Chấm công | Phạt vi phạm | Thưởng) */
  const [activeTab, setActiveTab] = useState<AttendanceModalTab>('attendance');
  const [swapModalOpen, setSwapModalOpen] = useState(false);
  /** Danh sách dòng phạt vi phạm & thưởng gắn với ca làm việc */
  const [penalties, setPenalties] = useState<EditableAdjustmentRow[]>(() =>
    toEditableRows(parseScheduleAdjustments(record.adjustmentsJson), 'Penalty')
  );
  const [bonuses, setBonuses] = useState<EditableAdjustmentRow[]>(() =>
    toEditableRows(parseScheduleAdjustments(record.adjustmentsJson), 'Bonus')
  );

  /** Các state của biểu mẫu chấm công thủ công (ghi chú, chế độ chấm công, giờ vào/ra) */
  const [note, setNote] = useState(record.note || '');
  const [attendanceType, setAttendanceType] = useState<AttendanceModeType>(() =>
    detectAttendanceType(record.approvalType, record.checkInMethod)
  );
  const [hasCheckIn, setHasCheckIn] = useState<boolean>(true);
  const [checkInTime, setCheckInTime] = useState<string>(
    record.checkInTime || record.plannedStartTime || '08:00'
  );
  const [hasCheckOut, setHasCheckOut] = useState<boolean>(true);
  const [checkOutTime, setCheckOutTime] = useState<string>(
    record.checkOutTime || record.plannedEndTime || '17:00'
  );

  /** Đồng bộ lại state biểu mẫu khi props `record` thay đổi */
  useEffect(() => {
    setActiveTab('attendance');
    setNote(record.note || '');
    setAttendanceType(detectAttendanceType(record.approvalType, record.checkInMethod));
    setCheckInTime(record.checkInTime || record.plannedStartTime || '08:00');
    setCheckOutTime(record.checkOutTime || record.plannedEndTime || '17:00');
    setHasCheckIn(!!record.checkInTime || record.status === 'ontime' || record.status === 'late');
    setHasCheckOut(!!record.checkOutTime || record.status === 'ontime' || record.status === 'early');
    const parsed = parseScheduleAdjustments(record.adjustmentsJson);
    setPenalties(toEditableRows(parsed, 'Penalty'));
    setBonuses(toEditableRows(parsed, 'Bonus'));
  }, [record]);

  /** Effect 1: Tải danh sách ca mẫu đang hoạt động của chi nhánh và khớp ca hiện tại */
  useEffect(() => {
    let isMounted = true;
    const fetchBranchShifts = async () => {
      setIsLoadingShifts(true);
      try {
        const shiftList = await shiftConfigApi.getShiftConfigsByBranch(record.branchId, true);
        if (!isMounted) return;
        setAvailableShifts(shiftList);

        const matched = shiftList.find(
          (s) =>
            s.id === record.shiftConfigId ||
            s.shiftCode === record.shiftCode ||
            s.shiftName.trim().toLowerCase() === record.shiftName.trim().toLowerCase()
        );
        const currentShift = matched || (shiftList.length > 0 ? shiftList[0] : null);
        if (currentShift) {
          setSelectedShiftId(currentShift.id);
          if (!record.checkInTime && currentShift.startTime) {
            setCheckInTime(extractHHmm(currentShift.startTime));
          }
          if (!record.checkOutTime && currentShift.endTime) {
            setCheckOutTime(extractHHmm(currentShift.endTime));
          }
        }
      } catch (err) {
        console.warn('Lỗi khi tải cấu hình ca của chi nhánh:', err);
      } finally {
        if (isMounted) setIsLoadingShifts(false);
      }
    };

    fetchBranchShifts();
    return () => {
      isMounted = false;
    };
  }, [
    record.branchId,
    record.shiftConfigId,
    record.shiftCode,
    record.shiftName,
    record.checkInTime,
    record.checkOutTime,
  ]);

  /** Effect 2: Tải chi tiết lịch làm việc từ `GET /api/schedules/{id}` để đồng bộ giờ vào/ra và ghi chú chính xác */
  useEffect(() => {
    let isMounted = true;
    const fetchSchedule = async () => {
      if (!record.id) return;
      try {
        const schedule = await scheduleApi.getScheduleById(record.id);
        if (!isMounted) return;
        setScheduleDetail(schedule);

        if (schedule.checkInTime) {
          setCheckInTime(extractHHmm(schedule.checkInTime));
          setHasCheckIn(true);
        } else {
          if (schedule.plannedStartTime) setCheckInTime(extractHHmm(schedule.plannedStartTime));
          setHasCheckIn(
            !!record.checkInTime || record.status === 'ontime' || record.status === 'late'
          );
        }

        if (schedule.checkOutTime) {
          setCheckOutTime(extractHHmm(schedule.checkOutTime));
          setHasCheckOut(true);
        } else {
          if (schedule.plannedEndTime) setCheckOutTime(extractHHmm(schedule.plannedEndTime));
          setHasCheckOut(
            !!record.checkOutTime || record.status === 'ontime' || record.status === 'early'
          );
        }

        setAttendanceType(
          detectAttendanceType(schedule.approvalType, schedule.checkInMethod, schedule.status)
        );
        if (schedule.approvalReason) setNote(schedule.approvalReason);
        const parsed = parseScheduleAdjustments(schedule.adjustmentsJson);
        setPenalties(toEditableRows(parsed, 'Penalty'));
        setBonuses(toEditableRows(parsed, 'Bonus'));
      } catch (err) {
        console.warn('Không lấy được chi tiết lịch trực tiếp, sử dụng dữ liệu record:', err);
      }
    };

    fetchSchedule();
    return () => {
      isMounted = false;
    };
  }, [record.id, record.checkInTime, record.checkOutTime, record.status]);

  /** Kiểm tra ca làm việc hiện tại đã có dữ liệu chấm công (vào/ra hoặc nghỉ phép) để bật nút Hủy chấm công */
  const hasAttendanceData = useMemo(() => {
    const statusRaw = (scheduleDetail?.status || '').toLowerCase();
    const approvalTypeRaw = (scheduleDetail?.approvalType || record.approvalType || '').toUpperCase();
    const checkInMethodRaw = (
      scheduleDetail?.checkInMethod ||
      record.checkInMethod ||
      ''
    ).toUpperCase();
    return (
      Boolean(scheduleDetail?.checkInTime || record.checkInTime) ||
      Boolean(scheduleDetail?.checkOutTime || record.checkOutTime) ||
      approvalTypeRaw === 'PAID_LEAVE' ||
      approvalTypeRaw === 'UNPAID_LEAVE' ||
      checkInMethodRaw === 'MANUAL_PAID_LEAVE' ||
      checkInMethodRaw === 'MANUAL_UNPAID_LEAVE' ||
      record.status !== 'not_checked' ||
      ['inprogress', 'completed', 'cancelled', 'onleave'].includes(statusRaw)
    );
  }, [scheduleDetail, record]);

  /** Đổi ca làm việc đang chọn và đồng bộ giờ check-in/check-out mặc định theo khung giờ ca mẫu */
  const handleSelectShift = (shiftId: string) => {
    setSelectedShiftId(shiftId);
    const targetShift = availableShifts.find((s) => s.id === shiftId);
    if (targetShift) {
      if (targetShift.startTime) setCheckInTime(extractHHmm(targetShift.startTime));
      if (targetShift.endTime) setCheckOutTime(extractHHmm(targetShift.endTime));
    }
  };

  /** Mở hộp thoại thông báo thông tin/cảnh báo ngay trong modal chấm công */
  const showInfoModal = (title: string, message: string) => {
    setNotification({
      isOpen: true,
      type: 'info',
      title,
      message,
      closeParentOnDismiss: false,
    });
  };

  /** Các hàm thêm / sửa / xóa dòng Phạt vi phạm & Thưởng */
  const handleAddPenalty = () => {
    setPenalties((prev) => [
      ...prev,
      {
        id: `penalty_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'Penalty',
        name: PENALTY_PRESET_OPTIONS[0],
        isCustom: false,
        count: 1,
        unitAmount: 0,
      },
    ]);
  };

  /** Cập nhật thông tin một dòng phạt vi phạm theo `id`. */
  const handleUpdatePenalty = (id: string, patch: Partial<EditableAdjustmentRow>) => {
    setPenalties((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  /** Xóa một dòng phạt vi phạm khỏi danh sách theo `id`. */
  const handleRemovePenalty = (id: string) => {
    setPenalties((prev) => prev.filter((r) => r.id !== id));
  };

  /** Thêm một dòng thưởng mới với giá trị gợi ý mặc định. */
  const handleAddBonus = () => {
    setBonuses((prev) => [
      ...prev,
      {
        id: `bonus_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'Bonus',
        name: BONUS_PRESET_OPTIONS[0],
        isCustom: false,
        count: 1,
        unitAmount: 0,
      },
    ]);
  };

  /** Cập nhật thông tin một dòng thưởng theo `id`. */
  const handleUpdateBonus = (id: string, patch: Partial<EditableAdjustmentRow>) => {
    setBonuses((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  /** Xóa một dòng thưởng khỏi danh sách theo `id`. */
  const handleRemoveBonus = (id: string) => {
    setBonuses((prev) => prev.filter((r) => r.id !== id));
  };

  /**
   * Validate dữ liệu chấm công thủ công, cập nhật ca mẫu nếu có thay đổi,
   * gửi `POST /api/schedules/{id}/attendance` (Đi làm / Nghỉ có lương / Nghỉ không lương) và đồng bộ trạng thái bảng.
   */
  const handleSave = async () => {
    const validationErr = validateManualAttendanceInputs(
      attendanceType,
      hasCheckIn,
      checkInTime,
      hasCheckOut,
      checkOutTime,
      note
    );
    if (validationErr) {
      setNotification({
        isOpen: true,
        type: 'warning',
        title: validationErr.title,
        message: validationErr.message,
        closeParentOnDismiss: false,
      });
      return;
    }

    setIsSaving(true);
    try {
      const selectedShiftObj = availableShifts.find((s) => s.id === selectedShiftId);
      if (selectedShiftObj && selectedShiftObj.id !== record.shiftConfigId && record.id) {
        const updatePayload: UpdateSchedulePayload = {
          shiftConfigId: selectedShiftObj.id,
          shiftCode: selectedShiftObj.shiftCode,
          shiftName: selectedShiftObj.shiftName,
          plannedStartTime: selectedShiftObj.startTime
            ? `${selectedShiftObj.startTime.substring(0, 5)}:00`
            : undefined,
          plannedEndTime: selectedShiftObj.endTime
            ? `${selectedShiftObj.endTime.substring(0, 5)}:00`
            : undefined,
          durationHours: selectedShiftObj.durationHours,
        };
        await scheduleApi.updateSchedule(record.id, updatePayload).catch((err) => {
          console.warn('Lỗi gọi updateSchedule backend:', err);
        });
      }

      const attendanceTypeMap = {
        working: MANUAL_ATTENDANCE_TYPE.Working,
        paid_leave: MANUAL_ATTENDANCE_TYPE.PaidLeave,
        unpaid_leave: MANUAL_ATTENDANCE_TYPE.UnpaidLeave,
      };

      const sanitizedAdjustments: ScheduleAdjustmentItem[] = [...penalties, ...bonuses]
        .map((row) => {
          const name = row.name.trim();
          const count = Math.max(1, Math.floor(Number(row.count) || 1));
          const unitAmount = Math.max(0, Number(row.unitAmount) || 0);
          return {
            type: row.type,
            name,
            count,
            unitAmount,
            totalAmount: count * unitAmount,
          };
        })
        .filter((item) => item.name.length > 0);

      const manualPayload: ManualAttendancePayload = {
        attendanceType: attendanceTypeMap[attendanceType],
        checkInTime:
          attendanceType === 'working' && hasCheckIn && checkInTime
            ? `${checkInTime.substring(0, 5)}:00`
            : null,
        checkOutTime:
          attendanceType === 'working' && hasCheckOut && checkOutTime
            ? `${checkOutTime.substring(0, 5)}:00`
            : null,
        note: note.trim() || null,
        adjustments: sanitizedAdjustments,
      };

      let recordedResult: ScheduleResponse | null = null;
      if (record.id) {
        recordedResult = await scheduleApi.recordManualAttendance(record.id, manualPayload);
        setScheduleDetail(recordedResult);
      }

      if (onUpdateStatus && record.id) {
        if (attendanceType === 'paid_leave' || attendanceType === 'unpaid_leave') {
          onUpdateStatus(record.id, 'absent');
        } else if (recordedResult) {
          const resultHasCheckIn = Boolean(recordedResult.checkInTime);
          const resultHasCheckOut = Boolean(recordedResult.checkOutTime);
          if (resultHasCheckIn !== resultHasCheckOut) {
            onUpdateStatus(record.id, 'missing');
          } else if (!resultHasCheckIn && !resultHasCheckOut) {
            onUpdateStatus(record.id, 'not_checked');
          } else if (recordedResult.lateMinutes > 0) {
            onUpdateStatus(record.id, 'late');
          } else if (recordedResult.earlyLeaveMinutes > 0) {
            onUpdateStatus(record.id, 'early');
          } else {
            onUpdateStatus(record.id, 'ontime');
          }
        } else if (hasCheckIn !== hasCheckOut) {
          onUpdateStatus(record.id, 'missing');
        } else {
          onUpdateStatus(record.id, 'ontime');
        }
      }

      if (onSaved) onSaved();

      const typeLabel =
        attendanceType === 'paid_leave'
          ? 'Nghỉ phép hưởng lương (vẫn được tính đủ giờ công ca)'
          : attendanceType === 'unpaid_leave'
            ? 'Nghỉ không lương (0 giờ công)'
            : `Đi làm (${hasCheckIn ? checkInTime : '--:--'} - ${hasCheckOut ? checkOutTime : '--:--'})`;

      setNotification({
        isOpen: true,
        type: 'success',
        title: 'Lưu chấm công thành công',
        message: (
          <span>
            Đã cập nhật trạng thái <b>{typeLabel}</b> cho nhân viên <b>{record.employeeName}</b>.
          </span>
        ),
        closeParentOnDismiss: true,
      });
    } catch (err: any) {
      console.error('Lỗi khi lưu thiết lập chấm công:', err);
      setNotification({
        isOpen: true,
        type: 'error',
        title: 'Lưu chấm công thất bại',
        message:
          err?.response?.data?.message ||
          err?.message ||
          'Có lỗi xảy ra khi lưu thiết lập chấm công.',
        closeParentOnDismiss: false,
      });
    } finally {
      setIsSaving(false);
    }
  };

  /** Kiểm tra xem ca đã có dữ liệu chấm công chưa trước khi mở hộp thoại xác nhận hủy chấm công */
  const handleResetAttendance = () => {
    if (!hasAttendanceData) {
      showInfoModal(
        'Chưa có dữ liệu chấm công',
        'Ca làm việc này hiện chưa có dữ liệu chấm công để hủy.'
      );
      return;
    }
    setResetReason('');
    setResetReasonError('');
    setConfirmResetOpen(true);
  };

  /** Validate lý do hủy chấm công và gọi `POST /api/schedules/{id}/attendance/reset` */
  const handleConfirmResetAttendance = async () => {
    const err = validateResetAttendanceReason(resetReason);
    if (err) {
      setResetReasonError(err);
      return;
    }

    const trimmedReason = resetReason.trim();
    setResetReasonError('');
    setIsResetting(true);
    try {
      let resultMessage: React.ReactNode = (
        <span>
          Kết quả chấm công của nhân viên <b>{record.employeeName}</b> đã được đặt lại về trạng
          thái chờ vào ca.
        </span>
      );
      let isWarning = false;

      if (record.id) {
        const res = await scheduleApi.resetManualAttendance(record.id, {
          reason: trimmedReason || null,
        });
        setScheduleDetail(res.schedule);
        const parsedAfterReset = parseScheduleAdjustments(res.schedule?.adjustmentsJson);
        setPenalties(toEditableRows(parsedAfterReset, 'Penalty'));
        setBonuses(toEditableRows(parsedAfterReset, 'Bonus'));
        resultMessage = res.message || resultMessage;
        isWarning = res.hasUnpaidPayslip;
      }
      if (onUpdateStatus) onUpdateStatus(record.id, 'not_checked');
      if (onSaved) onSaved();

      setConfirmResetOpen(false);
      setNotification({
        isOpen: true,
        type: isWarning ? 'warning' : 'success',
        title: 'Đã hủy kết quả chấm công',
        message: resultMessage,
        closeParentOnDismiss: true,
      });
    } catch (err: any) {
      setConfirmResetOpen(false);
      setNotification({
        isOpen: true,
        type: 'error',
        title: 'Không thể hủy chấm công',
        message: err?.response?.data?.message || err?.message || 'Không thể hủy kết quả chấm công.',
        closeParentOnDismiss: false,
      });
    } finally {
      setIsResetting(false);
    }
  };

  /** Thông tin nhãn & màu trạng thái hiện tại ở header */
  const statusMeta = getOwnerStatusMeta(record, scheduleDetail);
  /** Số giờ công định mức của ca để hiển thị trong hướng dẫn chế độ Nghỉ phép hưởng lương */
  const durationHours = scheduleDetail?.durationHours ?? record.workHours ?? 0;

  return (
    <div className="emp-modal-overlay adm-overlay">
      <div className="emp-modal-card adm-card adm-card--owner">
        {/* Header hiển thị tên nhân viên, mã NV, chi nhánh và trạng thái hiện tại */}
        <div className="emp-modal-header adm-header adm-header--owner">
          <div className="adm-header-main">
            <h3 className="adm-owner-title">
              Chấm công
            </h3>
            <div className="adm-meta-row adm-meta-row--owner">
              <span>
                <b>{record.employeeName}</b>
              </span>
              <span className="adm-meta-sep">|</span>
              <span>{record.employeeCode}</span>
              <span className="adm-meta-sep">|</span>
              <span className="adm-branch-inline">
                <Building2 size={13} className="adm-icon-shrink" />
                {record.branchName || record.gpsLocation || 'Chi nhánh'}
              </span>
              <span className="adm-meta-sep">|</span>
              <span className="adm-owner-status-text" style={{ color: statusMeta.color }}>
                {statusMeta.text}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="emp-modal-close-btn adm-close-btn"
            onClick={onClose}
            title="Đóng"
          >
            <X size={20} />
          </button>
        </div>

        {/* Thanh 3 tab ngang: Chấm công | Phạt vi phạm | Thưởng */}
        <div className="adm-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'attendance'}
            className={`adm-tab-btn ${activeTab === 'attendance' ? 'adm-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('attendance')}
          >
            <span>Chấm công</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'penalty'}
            className={`adm-tab-btn ${activeTab === 'penalty' ? 'adm-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('penalty')}
          >
            <span>Phạt vi phạm</span>
            {penalties.length > 0 && (
              <span className="adm-tab-badge adm-tab-badge--penalty">{penalties.length}</span>
            )}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'bonus'}
            className={`adm-tab-btn ${activeTab === 'bonus' ? 'adm-tab-btn--active' : ''}`}
            onClick={() => setActiveTab('bonus')}
          >
            <span>Thưởng</span>
            {bonuses.length > 0 && (
              <span className="adm-tab-badge adm-tab-badge--bonus">{bonuses.length}</span>
            )}
          </button>
        </div>

        {/* Body theo tab đang chọn */}
        <div className="emp-modal-body adm-body">
          {activeTab === 'penalty' ? (
            <ScheduleAdjustmentsSection
              kind="Penalty"
              rows={penalties}
              readOnly={isSaving || isResetting}
              onAdd={handleAddPenalty}
              onUpdate={handleUpdatePenalty}
              onRemove={handleRemovePenalty}
            />
          ) : activeTab === 'bonus' ? (
            <ScheduleAdjustmentsSection
              kind="Bonus"
              rows={bonuses}
              readOnly={isSaving || isResetting}
              onAdd={handleAddBonus}
              onUpdate={handleUpdateBonus}
              onRemove={handleRemoveBonus}
            />
          ) : (
            <>
              {/* Khối thông tin chung: thời gian, chi nhánh, dropdown đổi ca làm việc và ghi chú */}
              <div className="adm-info-section">
            <div className="adm-info-row">
              <span className="adm-info-label">
                Thời gian
              </span>
              <span className="adm-info-value">
                Thứ {record.dayOfWeek ? record.dayOfWeek.replace('T', '') : '2'}, {record.dateStr}
              </span>
            </div>

            <div className="adm-info-row">
              <span className="adm-info-label">
                Chi nhánh
              </span>
              <span className="adm-info-branch">
                <Building2 size={15} className="adm-icon-shrink" />
                {record.branchName || record.gpsLocation || 'Chi nhánh mặc định'}
              </span>
            </div>

            <div className="adm-info-row">
              <span className="adm-info-label">
                Ca làm việc
              </span>
              <div className="adm-info-field">
                <select
                  className="emp-form-select adm-shift-select"
                  value={selectedShiftId}
                  onChange={(e) => handleSelectShift(e.target.value)}
                  disabled={isLoadingShifts}
                >
                  {isLoadingShifts ? (
                    <option value="">Đang tải ca làm việc từ chi nhánh...</option>
                  ) : availableShifts.length === 0 ? (
                    <option value="">{record.shiftName || 'Không có ca mẫu cấu hình'}</option>
                  ) : (
                    availableShifts.map((sc) => {
                      const timeStr = `${sc.startTime ? sc.startTime.substring(0, 5) : ''} - ${
                        sc.endTime ? sc.endTime.substring(0, 5) : ''
                      }`;
                      return (
                        <option key={sc.id} value={sc.id}>
                          {sc.shiftName} ({timeStr})
                          {sc.durationHours ? ` • ${sc.durationHours}h` : ''}
                        </option>
                      );
                    })
                  )}
                </select>
              </div>
            </div>

            <div className="adm-info-row adm-info-row--top">
              <span className="adm-info-label adm-info-label--top">
                Ghi chú
              </span>
              <div className="adm-info-field">
                <textarea
                  className="emp-form-textarea adm-note-textarea"
                  rows={3}
                  maxLength={255}
                  placeholder="Nhập ghi chú hoặc lý do điều chỉnh công (nếu có)..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* Khu vực thiết lập chế độ chấm công 3 tiêu chí (Đi làm, Nghỉ phép hưởng lương, Nghỉ không lương) */}
          <div className="adm-mode-card">
            <div className="adm-mode-title">
              Thiết lập chấm công
            </div>

            {/* Nhóm radio chọn chế độ chấm công */}
            <div className="adm-radio-group">
              <label className="adm-radio-option adm-radio-option--working">
                <input
                  type="radio"
                  name="attType"
                  checked={attendanceType === 'working'}
                  onChange={() => setAttendanceType('working')}
                  className="adm-accent-input"
                />
                <span>Đi làm</span>
              </label>

              <label
                className={`adm-radio-option ${attendanceType === 'paid_leave' ? 'adm-radio-option--paid-active' : ''}`}
              >
                <input
                  type="radio"
                  name="attType"
                  checked={attendanceType === 'paid_leave'}
                  onChange={() => setAttendanceType('paid_leave')}
                  className="adm-accent-input"
                />
                <span>Nghỉ phép hưởng lương</span>
                <span
                  title="Xem giải thích chế độ Nghỉ phép hưởng lương"
                  className="adm-info-trigger"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    showInfoModal(
                      'Nghỉ phép hưởng lương',
                      'Nhân viên nghỉ ca này nhưng vẫn được tính đủ số giờ làm việc định mức của ca để tính lương (không yêu cầu chấm công Vào/Ra).'
                    );
                  }}
                >
                  <Info size={14} color="#0F766E" />
                </span>
              </label>

              <label
                className={`adm-radio-option ${attendanceType === 'unpaid_leave' ? 'adm-radio-option--unpaid-active' : ''}`}
              >
                <input
                  type="radio"
                  name="attType"
                  checked={attendanceType === 'unpaid_leave'}
                  onChange={() => setAttendanceType('unpaid_leave')}
                  className="adm-accent-input"
                />
                <span>Nghỉ không lương</span>
                <span
                  title="Xem giải thích chế độ Nghỉ không lương"
                  className="adm-info-trigger"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    showInfoModal(
                      'Nghỉ không lương',
                      'Ca làm việc được đánh dấu nghỉ không hưởng lương, số giờ công thực tế được tính là 0 giờ và chuyển trạng thái ca sang Đã hủy.'
                    );
                  }}
                >
                  <Info size={14} color="#64748B" />
                </span>
              </label>
            </div>

            {/* Banner giải thích khi chọn chế độ Nghỉ phép hưởng lương */}
            {attendanceType === 'paid_leave' && (
              <div className="adm-leave-banner adm-leave-banner--paid">
                <Info size={15} color="#2563EB" className="adm-icon-top" />
                <span>
                  Ca này sẽ được ghi nhận là <b>Nghỉ phép hưởng lương</b>: không cần dữ liệu check-in/out và
                  vẫn được tính đủ <b>{durationHours} giờ</b> công định mức.
                </span>
              </div>
            )}

            {/* Banner giải thích khi chọn chế độ Nghỉ không lương */}
            {attendanceType === 'unpaid_leave' && (
              <div className="adm-leave-banner adm-leave-banner--unpaid">
                <Info size={15} color="#DC2626" className="adm-icon-top" />
                <span>
                  Ca này sẽ được ghi nhận là <b>Nghỉ không lương</b>: xóa giờ vào/ra và tính{' '}
                  <b>0 giờ</b> công khi tổng hợp bảng lương.
                </span>
              </div>
            )}

            {/* Các ô tích và chọn giờ Vào / Ra khi chọn chế độ Đi làm */}
            {attendanceType === 'working' && (
              <div className="adm-time-list">
                <div className="adm-time-row">
                  <label className="adm-time-check-label">
                    <input
                      type="checkbox"
                      checked={hasCheckIn}
                      onChange={(e) => setHasCheckIn(e.target.checked)}
                      className="adm-accent-input"
                    />
                    <span>Vào</span>
                  </label>
                  <div className="adm-time-input-wrap">
                    <input
                      type="time"
                      className="emp-form-input adm-time-input"
                      value={hasCheckIn ? checkInTime : ''}
                      onChange={(e) => setCheckInTime(e.target.value)}
                      disabled={!hasCheckIn}
                    />
                    <Clock size={15} color="#64748B" />
                  </div>
                </div>

                <div className="adm-time-row">
                  <label className="adm-time-check-label">
                    <input
                      type="checkbox"
                      checked={hasCheckOut}
                      onChange={(e) => setHasCheckOut(e.target.checked)}
                      className="adm-accent-input"
                    />
                    <span>Ra</span>
                  </label>
                  <div className="adm-time-input-wrap">
                    <input
                      type="time"
                      className="emp-form-input adm-time-input"
                      value={hasCheckOut ? checkOutTime : ''}
                      onChange={(e) => setCheckOutTime(e.target.value)}
                      disabled={!hasCheckOut}
                    />
                    <Clock size={15} color="#64748B" />
                  </div>
                </div>
              </div>
            )}
          </div>
            </>
          )}
        </div>

        {/* Footer gồm nút Hủy chấm công + Đổi ca làm việc (trái) và Bỏ qua / Lưu (phải) */}
        <div className="emp-modal-footer adm-footer adm-footer--owner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              type="button"
              className={`emp-btn emp-btn-secondary adm-reset-btn ${!hasAttendanceData ? 'adm-reset-btn--disabled' : ''}`}
              onClick={handleResetAttendance}
              disabled={!hasAttendanceData || isSaving || isResetting}
              title={
                !hasAttendanceData
                  ? 'Ca làm việc chưa có dữ liệu chấm công để hủy'
                  : 'Hủy kết quả chấm công và đưa ca về trạng thái chờ vào ca'
              }
            >
              <Trash2 size={14} />
              <span>Hủy chấm công</span>
            </button>

            {(() => {
              const canSwapShift =
                !hasAttendanceData &&
                isScheduleEligibleForSwap({
                  checkInTime: scheduleDetail?.checkInTime ?? record.checkInTime,
                  checkOutTime: scheduleDetail?.checkOutTime ?? record.checkOutTime,
                  status: scheduleDetail?.status ?? record.status,
                  approvalType: scheduleDetail?.approvalType ?? record.approvalType,
                  checkInMethod: scheduleDetail?.checkInMethod ?? record.checkInMethod,
                });
              return (
                <button
                  type="button"
                  className={`emp-btn emp-btn-secondary adm-swap-btn ${!canSwapShift ? 'adm-swap-btn--disabled' : ''}`}
                  onClick={() => setSwapModalOpen(true)}
                  disabled={!canSwapShift || isSaving || isResetting}
                  title={
                    canSwapShift
                      ? 'Đổi ca làm việc sang nhân viên khác cùng chi nhánh'
                      : 'Ca đã chấm công hoặc đã nghỉ, không thể đổi ca'
                  }
                >
                  <ArrowLeftRight size={14} />
                  <span>Đổi ca</span>
                </button>
              );
            })()}
          </div>

          <div className="adm-footer-actions">
            <button
              type="button"
              className="emp-btn emp-btn-secondary adm-footer-btn"
              onClick={onClose}
              disabled={isSaving || isResetting}
            >
              Bỏ qua
            </button>
            <button
              type="button"
              className="emp-btn emp-btn-primary adm-footer-btn adm-save-btn"
              onClick={handleSave}
              disabled={isSaving || isResetting}
            >
              {isSaving && <Loader2 size={14} className="emp-spin" />}
              <span>{isSaving ? 'Đang lưu...' : 'Lưu'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Hộp thoại xác nhận hủy kết quả chấm công kèm ô nhập lý do */}
      <ConfirmModal
        isOpen={confirmResetOpen}
        onClose={() => !isResetting && setConfirmResetOpen(false)}
        onConfirm={handleConfirmResetAttendance}
        title="Hủy kết quả chấm công"
        message={
          <div className="adm-confirm-body">
            <p className="adm-confirm-lead">
              Bạn có chắc chắn muốn hủy kết quả chấm công của nhân viên <b>{record.employeeName}</b>{' '}
              cho ca <b>{record.shiftName}</b> ({record.dateStr})?
            </p>
            <div className="adm-confirm-note">
              Giờ vào/ra thực tế, số phút đi muộn/về sớm/OT và trạng thái nghỉ phép
              sẽ được đặt lại về trạng thái <b>Chờ vào ca</b> (vẫn giữ lịch phân ca).
            </div>
            <div>
              <label
                htmlFor="reset-attendance-reason"
                className="adm-confirm-label"
              >
                Lý do hủy chấm công{' '}
                <span className="adm-confirm-optional">(Không bắt buộc)</span>
              </label>
              <textarea
                id="reset-attendance-reason"
                rows={2}
                maxLength={255}
                value={resetReason}
                onChange={(e) => {
                  setResetReason(e.target.value);
                  if (resetReasonError) setResetReasonError('');
                }}
                placeholder="Nhập lý do hủy chấm công (nếu có)..."
                disabled={isResetting}
                className={`adm-confirm-textarea ${resetReasonError ? 'adm-confirm-textarea--error' : ''}`}
              />
              {resetReasonError && (
                <div className="adm-confirm-error">
                  {resetReasonError}
                </div>
              )}
            </div>
          </div>
        }
        itemCode={record.employeeCode}
        confirmText="Đồng ý hủy"
        cancelText="Quay lại"
        loadingText="Đang hủy..."
        variant="danger"
        isLoading={isResetting}
      />

      {/* Modal Đổi ca làm việc 2 cột (chỉ mở khi ca chưa chấm công) */}
      <SwapScheduleModal
        isOpen={swapModalOpen}
        onClose={() => setSwapModalOpen(false)}
        initialSchedule={
          scheduleDetail?.branchId || record.branchId
            ? {
                scheduleId: record.id,
                employeeId: scheduleDetail?.employeeId || record.employeeId,
                branchId: scheduleDetail?.branchId || record.branchId || '',
                workDate: scheduleDetail?.workDate
                  ? scheduleDetail.workDate.slice(0, 10)
                  : record.dateStr || '',
              }
            : null
        }
        onSuccess={(result) => {
          onSaved?.();
          setNotification({
            isOpen: true,
            type: 'success',
            title: 'Đổi ca làm việc thành công',
            message: result.message || 'Đã đổi ca làm việc thành công.',
            closeParentOnDismiss: true,
          });
        }}
      />

      {/* Hộp thoại thông báo kết quả lưu, cảnh báo validate hoặc giải thích chế độ nghỉ */}
      <NotificationModal
        isOpen={notification.isOpen}
        onClose={() => {
          const shouldCloseParent = notification.closeParentOnDismiss;
          setNotification((prev) => ({ ...prev, isOpen: false, closeParentOnDismiss: false }));
          if (shouldCloseParent) onClose();
        }}
        type={notification.type}
        title={notification.title}
        message={notification.message}
        itemCode={record.employeeCode}
      />
    </div>
  );
};

/**
 * Component điểm vào chính của Modal Chi tiết & Chấm công thủ công.
 * Điều hướng hiển thị `StaffAttendanceDetailView` khi `isReadOnly = true`,
 * ngược lại hiển thị `OwnerAttendanceDetailContent` cho quản lý thao tác chấm công thủ công.
 */
export const AttendanceDetailModal: React.FC<AttendanceDetailModalProps> = ({
  isOpen,
  onClose,
  record,
  onUpdateStatus,
  onSaved,
  isReadOnly,
  onRequestIncident,
}) => {
  if (!isOpen || !record) return null;

  if (isReadOnly) {
    return (
      <StaffAttendanceDetailView
        record={record}
        onClose={onClose}
        onRequestIncident={onRequestIncident}
      />
    );
  }

  return (
    <OwnerAttendanceDetailContent
      record={record}
      onClose={onClose}
      onUpdateStatus={onUpdateStatus}
      onSaved={onSaved}
    />
  );
};

export default AttendanceDetailModal;
