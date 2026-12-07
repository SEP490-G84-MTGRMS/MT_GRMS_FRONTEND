import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Loader2, X } from 'lucide-react';
import { employeeApi } from '../../api/employeeApi';
import { scheduleApi } from '../../api/scheduleApi';
import type { Employee } from '../../types/employeeTypes';
import type { ScheduleAssignment, SwapScheduleResponse } from '../../types/scheduleTypes';
import '../../css/components/SwapScheduleModal.css';

export interface SwapScheduleInitialData {
  scheduleId: string;
  employeeId: string;
  branchId: string;
  workDate: string; // YYYY-MM-DD
}

export interface SwapScheduleModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSchedule: SwapScheduleInitialData | null;
  onSuccess?: (result: SwapScheduleResponse) => void;
}

/** Kiểm tra một ca làm việc có đủ điều kiện đổi ca (chưa chấm công, chưa nghỉ phép, chưa hủy) hay không. */
export function isScheduleEligibleForSwap(schedule: {
  checkInTime?: string | null;
  checkOutTime?: string | null;
  status?: string | number | null;
  approvalType?: string | null;
  checkInMethod?: string | null;
  isLeave?: boolean;
}): boolean {
  if (schedule.checkInTime || schedule.checkOutTime || schedule.isLeave) {
    return false;
  }

  const statusText = String(schedule.status ?? '').toLowerCase();
  if (
    statusText === 'inprogress' ||
    statusText === 'completed' ||
    statusText === 'onleave' ||
    statusText === 'cancelled' ||
    statusText === '3' ||
    statusText === '4' ||
    statusText === '5' ||
    statusText === '6'
  ) {
    return false;
  }

  const approvalUpper = String(schedule.approvalType ?? '').toUpperCase();
  const methodUpper = String(schedule.checkInMethod ?? '').toUpperCase();
  if (
    approvalUpper === 'PAID_LEAVE' ||
    approvalUpper === 'UNPAID_LEAVE' ||
    methodUpper === 'MANUAL_PAID_LEAVE' ||
    methodUpper === 'MANUAL_UNPAID_LEAVE'
  ) {
    return false;
  }

  return true;
}

/** Chuẩn hóa chuỗi ngày (ISO hoặc `dd/MM/yyyy`) về định dạng `YYYY-MM-DD`, mặc định là ngày hiện tại nếu rỗng. */
function toIsoDateOnly(rawDate?: string | null): string {
  if (!rawDate) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const trimmed = rawDate.trim();
  const dmyMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  }
  return trimmed.slice(0, 10);
}

/** Tạo nhãn hiển thị cho tùy chọn ca làm việc trong dropdown kèm khung giờ bắt đầu - kết thúc. */
function formatShiftOptionLabel(s: ScheduleAssignment): string {
  const start = s.plannedStartTime ? s.plannedStartTime.slice(0, 5) : '';
  const end = s.plannedEndTime ? s.plannedEndTime.slice(0, 5) : '';
  if (start && end) {
    return `${s.shiftName} (${start} - ${end})`;
  }
  if (s.shiftTime) {
    return `${s.shiftName} (${s.shiftTime})`;
  }
  return s.shiftName || s.shiftCode || '';
}

/** Trích xuất thông báo lỗi từ phản hồi API (Axios/Error) hoặc trả về chuỗi dự phòng `fallback`. */
function extractApiErrorMessage(err: unknown, fallback: string): string {
  const axiosErr = err as { response?: { data?: { message?: string } }; message?: string };
  if (axiosErr?.response?.data?.message) {
    return axiosErr.response.data.message;
  }
  if (axiosErr?.message) {
    return axiosErr.message;
  }
  return fallback;
}

/**
 * Modal đổi ca hoặc chuyển ca làm việc giữa hai nhân viên đang hoạt động trong cùng chi nhánh,
 * chỉ cho phép thao tác với các ca chưa chấm công và không phải ca nghỉ phép.
 */
export const SwapScheduleModal: React.FC<SwapScheduleModalProps> = ({
  isOpen,
  onClose,
  initialSchedule,
  onSuccess,
}) => {
  const [branchEmployees, setBranchEmployees] = useState<Employee[]>([]);
  const [isLoadingEmployees, setIsLoadingEmployees] = useState(false);

  // Cột trái — Nhân viên gốc
  const [sourceDate, setSourceDate] = useState('');
  const [sourceEmployeeId, setSourceEmployeeId] = useState('');
  const [sourceScheduleId, setSourceScheduleId] = useState('');
  const [sourceDaySchedules, setSourceDaySchedules] = useState<ScheduleAssignment[]>([]);
  const [isLoadingSourceSchedules, setIsLoadingSourceSchedules] = useState(false);

  // Cột phải — Đổi cho nhân viên
  const [targetDate, setTargetDate] = useState('');
  const [targetEmployeeId, setTargetEmployeeId] = useState('');
  const [targetScheduleId, setTargetScheduleId] = useState('');
  const [targetDaySchedules, setTargetDaySchedules] = useState<ScheduleAssignment[]>([]);
  const [isLoadingTargetSchedules, setIsLoadingTargetSchedules] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const branchId = initialSchedule?.branchId || '';

  // Khởi tạo giá trị mặc định mỗi lần mở modal
  useEffect(() => {
    if (!isOpen || !initialSchedule) return;

    const initDate = toIsoDateOnly(initialSchedule.workDate);
    setSourceDate(initDate);
    setSourceEmployeeId(initialSchedule.employeeId);
    setSourceScheduleId(initialSchedule.scheduleId);

    setTargetDate(initDate);
    setTargetEmployeeId('');
    setTargetScheduleId('');
    setErrorMessage('');
  }, [isOpen, initialSchedule]);

  // Tải danh sách nhân viên Active thuộc cùng 1 chi nhánh
  useEffect(() => {
    if (!isOpen || !branchId) return;

    let cancelled = false;
    setIsLoadingEmployees(true);
    employeeApi
      .getEmployeesPaged({ branchId, status: 'active', pageSize: 200 })
      .then((res) => {
        if (cancelled) return;
        const activeSameBranch = (res.items || []).filter((emp) => emp.status === 'active');
        setBranchEmployees(activeSameBranch);
      })
      .catch(() => {
        if (!cancelled) setBranchEmployees([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoadingEmployees(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, branchId]);

  // Tải danh sách ca trong ngày của cột trái
  useEffect(() => {
    if (!isOpen || !branchId || !sourceDate || !sourceEmployeeId) {
      setSourceDaySchedules([]);
      return;
    }

    let cancelled = false;
    setIsLoadingSourceSchedules(true);
    scheduleApi
      .getSchedules({
        branchId,
        employeeId: sourceEmployeeId,
        fromDate: sourceDate,
        toDate: sourceDate,
        pageSize: 50,
      })
      .then((items) => {
        if (cancelled) return;
        const eligible = items.filter((s) => isScheduleEligibleForSwap(s));
        setSourceDaySchedules(eligible);
        setSourceScheduleId((prev) => {
          if (prev && eligible.some((s) => s.id === prev)) return prev;
          return eligible[0]?.id || '';
        });
      })
      .catch(() => {
        if (!cancelled) {
          setSourceDaySchedules([]);
          setSourceScheduleId('');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingSourceSchedules(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, branchId, sourceDate, sourceEmployeeId]);

  // Tải danh sách ca trong ngày của cột phải
  useEffect(() => {
    if (!isOpen || !branchId || !targetDate || !targetEmployeeId) {
      setTargetDaySchedules([]);
      setTargetScheduleId('');
      return;
    }

    let cancelled = false;
    setIsLoadingTargetSchedules(true);
    scheduleApi
      .getSchedules({
        branchId,
        employeeId: targetEmployeeId,
        fromDate: targetDate,
        toDate: targetDate,
        pageSize: 50,
      })
      .then((items) => {
        if (cancelled) return;
        const eligible = items.filter(
          (s) => s.id !== sourceScheduleId && isScheduleEligibleForSwap(s)
        );
        setTargetDaySchedules(eligible);
        setTargetScheduleId((prev) => {
          if (prev && eligible.some((s) => s.id === prev)) return prev;
          return '';
        });
      })
      .catch(() => {
        if (!cancelled) {
          setTargetDaySchedules([]);
          setTargetScheduleId('');
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoadingTargetSchedules(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, branchId, targetDate, targetEmployeeId, sourceScheduleId]);

  // Danh sách nhân viên cột phải: bắt buộc cùng chi nhánh và khác nhân viên cột trái
  const targetEmployeeOptions = useMemo(() => {
    return branchEmployees.filter((emp) => emp.id !== sourceEmployeeId);
  }, [branchEmployees, sourceEmployeeId]);

  if (!isOpen || !initialSchedule) return null;

  const canSubmit =
    Boolean(sourceScheduleId) &&
    Boolean(targetEmployeeId) &&
    !isSubmitting &&
    !isLoadingSourceSchedules;

  /** Kiểm tra dữ liệu nguồn/đích hợp lệ, gọi API đổi ca (`scheduleApi.swapSchedule`) và thông báo kết quả. */
  const handleSubmit = async () => {
    if (!sourceScheduleId) {
      setErrorMessage('Vui lòng chọn ca làm việc cần đổi.');
      return;
    }
    if (!targetEmployeeId) {
      setErrorMessage('Vui lòng chọn nhân viên đổi ca cùng chi nhánh.');
      return;
    }

    setErrorMessage('');
    setIsSubmitting(true);
    try {
      const result = await scheduleApi.swapSchedule({
        sourceScheduleId,
        targetEmployeeId,
        targetScheduleId: targetScheduleId || null,
      });
      onSuccess?.(result);
      onClose();
    } catch (err) {
      setErrorMessage(extractApiErrorMessage(err, 'Không thể đổi ca làm việc. Vui lòng thử lại.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="ssm-overlay" onClick={() => !isSubmitting && onClose()}>
      <div
        className="ssm-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ssm-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ssm-header">
          <h3 id="ssm-modal-title" className="ssm-title">
            Đổi ca làm việc
          </h3>
          <button
            type="button"
            className="ssm-close-btn"
            aria-label="Đóng"
            disabled={isSubmitting}
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        <div className="ssm-body">
          <div className="ssm-columns">
            {/* Cột trái: Nhân viên nguồn */}
            <div className="ssm-col ssm-col--left">
              <div className="ssm-col-heading">Nhân viên</div>

              <div className="ssm-field-row">
                <label htmlFor="ssm-source-date" className="ssm-label">
                  Ngày làm việc
                </label>
                <input
                  id="ssm-source-date"
                  type="date"
                  className="ssm-input"
                  value={sourceDate}
                  disabled={isSubmitting}
                  onChange={(e) => {
                    setSourceDate(e.target.value);
                    setErrorMessage('');
                  }}
                />
              </div>

              <div className="ssm-field-row">
                <label htmlFor="ssm-source-employee" className="ssm-label">
                  Nhân viên
                </label>
                <select
                  id="ssm-source-employee"
                  className="ssm-select"
                  value={sourceEmployeeId}
                  disabled={isSubmitting || isLoadingEmployees}
                  onChange={(e) => {
                    const nextEmpId = e.target.value;
                    setSourceEmployeeId(nextEmpId);
                    if (nextEmpId === targetEmployeeId) {
                      setTargetEmployeeId('');
                      setTargetScheduleId('');
                    }
                    setErrorMessage('');
                  }}
                >
                  {branchEmployees.length === 0 && (
                    <option value={sourceEmployeeId}>Đang tải...</option>
                  )}
                  {branchEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="ssm-field-row">
                <label htmlFor="ssm-source-schedule" className="ssm-label">
                  Ca
                </label>
                <select
                  id="ssm-source-schedule"
                  className="ssm-select"
                  value={sourceScheduleId}
                  disabled={isSubmitting || isLoadingSourceSchedules || sourceDaySchedules.length === 0}
                  onChange={(e) => {
                    setSourceScheduleId(e.target.value);
                    setErrorMessage('');
                  }}
                >
                  {isLoadingSourceSchedules && <option value="">Đang tải ca...</option>}
                  {!isLoadingSourceSchedules && sourceDaySchedules.length === 0 && (
                    <option value="">Không có ca chưa chấm công</option>
                  )}
                  {!isLoadingSourceSchedules &&
                    sourceDaySchedules.map((s) => (
                      <option key={s.id} value={s.id}>
                        {formatShiftOptionLabel(s)}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {/* Cột phải: Đổi cho nhân viên */}
            <div className="ssm-col ssm-col--right">
              <div className="ssm-col-heading">Đổi cho nhân viên</div>

              <div className="ssm-field-row">
                <label htmlFor="ssm-target-date" className="ssm-label">
                  Ngày làm việc
                </label>
                <input
                  id="ssm-target-date"
                  type="date"
                  className="ssm-input"
                  value={targetDate}
                  disabled={isSubmitting}
                  onChange={(e) => {
                    setTargetDate(e.target.value);
                    setErrorMessage('');
                  }}
                />
              </div>

              <div className="ssm-field-row">
                <label htmlFor="ssm-target-employee" className="ssm-label">
                  Nhân viên
                </label>
                <select
                  id="ssm-target-employee"
                  className="ssm-select"
                  value={targetEmployeeId}
                  disabled={isSubmitting || isLoadingEmployees}
                  onChange={(e) => {
                    setTargetEmployeeId(e.target.value);
                    setTargetScheduleId('');
                    setErrorMessage('');
                  }}
                >
                  <option value="">Chọn nhân viên</option>
                  {targetEmployeeOptions.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="ssm-field-row">
                <label htmlFor="ssm-target-schedule" className="ssm-label">
                  Ca
                </label>
                <select
                  id="ssm-target-schedule"
                  className="ssm-select"
                  value={targetScheduleId}
                  disabled={isSubmitting || !targetEmployeeId || isLoadingTargetSchedules}
                  onChange={(e) => {
                    setTargetScheduleId(e.target.value);
                    setErrorMessage('');
                  }}
                >
                  <option value="">
                    {isLoadingTargetSchedules
                      ? 'Đang tải ca...'
                      : 'Chọn ca làm việc (để trống để chuyển ca)'}
                  </option>
                  {!isLoadingTargetSchedules &&
                    targetDaySchedules.map((s) => (
                      <option key={s.id} value={s.id}>
                        {formatShiftOptionLabel(s)}
                      </option>
                    ))}
                </select>
              </div>
            </div>
          </div>

          {errorMessage && (
            <div className="ssm-error" role="alert">
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        <div className="ssm-footer">
          <button
            type="button"
            className="ssm-btn-cancel"
            disabled={isSubmitting}
            onClick={onClose}
          >
            Bỏ qua
          </button>
          <button
            type="button"
            className="ssm-btn-save"
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            {isSubmitting && <Loader2 size={15} className="ssm-spin" />}
            <span>{isSubmitting ? 'Đang lưu...' : 'Lưu'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SwapScheduleModal;
