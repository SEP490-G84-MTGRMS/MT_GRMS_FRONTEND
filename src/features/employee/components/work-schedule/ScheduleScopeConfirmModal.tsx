import React, { useState, useEffect } from 'react';
import { X, Loader2 } from 'lucide-react';
import { scheduleApi } from '../../api/scheduleApi';
import { getVietnamToday } from '../../lib/vietnamTime';
import '../../css/components/ScheduleScopeConfirmModal.css';

export type ScopeActionType = 'update' | 'delete';
export type ScheduleScopeType = 'single' | 'following' | 'all' | 'entire';

export interface ScheduleScopeDateRange {
  fromDate?: string;     // YYYY-MM-DD
  toDate?: string;       // YYYY-MM-DD
  fromDateStr?: string;  // dd/MM/yyyy
  toDateStr?: string;    // dd/MM/yyyy
}

interface ScheduleScopeConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  actionType?: ScopeActionType;
  employeeId?: string;
  branchId?: string;
  shiftId?: string;
  shiftName?: string;
  dayOfWeek?: string;
  dateStr?: string;
  startDateStr?: string;
  endDateStr?: string;
  selectedDays?: string[];
  onConfirm: (scope: ScheduleScopeType, dateRange?: ScheduleScopeDateRange) => void;
}

/**
 * Phân tích chuỗi ngày dạng ISO (`YYYY-MM-DD`, có hoặc không có `T`) hoặc `dd/MM(/yyyy)` thành đối tượng `Date`.
 * Trả về ngày hiện tại theo giờ Việt Nam nếu chuỗi rỗng hoặc không khớp định dạng.
 */
const parseDate = (str?: string): Date => {
  if (!str) return getVietnamToday();
  if (str.includes('T')) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) return d;
  }
  if (str.includes('-')) {
    const parts = str.split('-');
    if (parts.length === 3) {
      return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    }
  }
  if (str.includes('/')) {
    const parts = str.split('/');
    const d = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const y = parts.length >= 3 ? parseInt(parts[2], 10) : getVietnamToday().getFullYear();
    return new Date(y, m, d);
  }
  return getVietnamToday();
};

/** Định dạng đối tượng `Date` sang chuỗi hiển thị `dd/MM/yyyy`. */
const formatDateStr = (d: Date): string => {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
};

/** Định dạng đối tượng `Date` sang chuỗi ISO `YYYY-MM-DD`. */
const formatIsoStr = (d: Date): string => {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${yyyy}-${mm}-${dd}`;
};

/** Trả về đối tượng `Date` ứng với ngày cuối cùng trong tháng của ngày truyền vào. */
const getEndOfMonth = (d: Date): Date => {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
};

/** Trích xuất đối tượng `Date` từ trường `workDate` hoặc `dateStr` của bản ghi lịch làm việc. */
const parseWorkDate = (s: { workDate?: string; dateStr?: string }): Date | null => {
  if (s.workDate) {
    const raw = s.workDate.includes('T') ? s.workDate.split('T')[0] : s.workDate;
    const parts = raw.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        return new Date(y, m, d);
      }
    }
    const dt = new Date(s.workDate);
    if (!isNaN(dt.getTime())) return dt;
  }
  if (s.dateStr) {
    return parseDate(s.dateStr);
  }
  return null;
};

/**
 * Modal xác nhận phạm vi áp dụng khi cập nhật hoặc xóa ca làm việc
 * (chỉ ngày hiện tại, từ ngày mai đến hết tháng, tất cả các tuần theo lịch, hoặc toàn bộ ca chưa chấm công).
 */
export const ScheduleScopeConfirmModal: React.FC<ScheduleScopeConfirmModalProps> = ({
  isOpen,
  onClose,
  actionType = 'update',
  employeeId,
  branchId,
  shiftId: _shiftId,
  shiftName: _shiftName,
  dayOfWeek: _dayOfWeek,
  dateStr = '16/10/2026',
  startDateStr,
  endDateStr,
  selectedDays,
  onConfirm,
}) => {
  const [selectedScope, setSelectedScope] = useState<ScheduleScopeType>('single');
  const [isLoading, setIsLoading] = useState(false);
  const [maxAssignedDate, setMaxAssignedDate] = useState<Date | null>(null);

  // Fetch data từ backend khi modal mở
  useEffect(() => {
    if (!isOpen) return;

    setSelectedScope('single');

    let isMounted = true;
    /** Tải toàn bộ lịch làm việc của nhân viên để xác định ngày phân ca cuối cùng cho tùy chọn phạm vi `all`. */
    const fetchEmployeeSchedules = async () => {
      if (!employeeId) return;

      try {
        setIsLoading(true);
        // Tra cứu danh sách ca làm việc của nhân viên để tìm ca cuối cùng
        let schedules = await scheduleApi.getSchedules({
          employeeId,
          pageSize: 1000,
        });

        // Nếu filter không kèm branchId rỗng nhưng có branchId cụ thể, fallback thử lại
        if ((!schedules || schedules.length === 0) && branchId && branchId !== 'all') {
          schedules = await scheduleApi.getSchedules({
            employeeId,
            branchId,
            pageSize: 1000,
          });
        }

        if (!isMounted) return;

        if (schedules && schedules.length > 0) {
          let maxD: Date | null = null;
          for (const s of schedules) {
            const d = parseWorkDate(s);
            if (d && !isNaN(d.getTime())) {
              if (!maxD || d > maxD) {
                maxD = d;
              }
            }
          }
          setMaxAssignedDate(maxD);
        }
      } catch (err) {
        console.warn('Không thể tải danh sách lịch từ backend cho modal phạm vi:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchEmployeeSchedules();

    return () => {
      isMounted = false;
    };
  }, [isOpen, employeeId, branchId]);

  if (!isOpen) return null;

  // Tính toán các mốc ngày cho 3 Options
  const currDate = parseDate(dateStr);
  const currentDateFormatted = formatDateStr(currDate);

  // Option 2: Từ ngày mai - Hết tháng
  const tomorrow = new Date(currDate.getFullYear(), currDate.getMonth(), currDate.getDate() + 1);
  const tomorrowFormatted = formatDateStr(tomorrow);
  const endOfCurrentMonth = getEndOfMonth(currDate);
  const endOfCurrentMonthFormatted = formatDateStr(endOfCurrentMonth);

  // Option 3: Tất cả các ngày. Hết tháng cuối cùng được phân ca
  const effectiveStart = startDateStr ? parseDate(startDateStr) : currDate;
  const effectiveStartFormatted = formatDateStr(effectiveStart);

  // Xét ca cuối cùng của nhân viên này vào tháng nào
  const lastAssignedDate = maxAssignedDate || (endDateStr ? parseDate(endDateStr) : null);
  const targetDateForMonth = (lastAssignedDate && lastAssignedDate >= currDate)
    ? lastAssignedDate
    : currDate;

  // Ngày cuối cùng của tháng chứa ca cuối cùng
  const endOfLastMonth = new Date(
    targetDateForMonth.getFullYear(),
    targetDateForMonth.getMonth() + 1,
    0
  );
  const endOfLastMonthFormatted = formatDateStr(endOfLastMonth);

  /** Tính khoảng ngày (`ScheduleScopeDateRange`) ứng với phạm vi đã chọn rồi gọi `onConfirm` và đóng modal. */
  const handleConfirm = () => {
    let dateRange: ScheduleScopeDateRange;

    if (selectedScope === 'single') {
      dateRange = {
        fromDate: formatIsoStr(currDate),
        toDate: formatIsoStr(currDate),
        fromDateStr: currentDateFormatted,
        toDateStr: currentDateFormatted,
      };
    } else if (selectedScope === 'following') {
      dateRange = {
        fromDate: formatIsoStr(tomorrow),
        toDate: formatIsoStr(endOfCurrentMonth),
        fromDateStr: tomorrowFormatted,
        toDateStr: endOfCurrentMonthFormatted,
      };
    } else if (selectedScope === 'entire') {
      dateRange = {
        fromDate: undefined,
        toDate: undefined,
        fromDateStr: 'Toàn bộ',
        toDateStr: 'Toàn bộ',
      };
    } else {
      dateRange = {
        fromDate: formatIsoStr(effectiveStart),
        toDate: formatIsoStr(endOfLastMonth),
        fromDateStr: effectiveStartFormatted,
        toDateStr: endOfLastMonthFormatted,
      };
    }

    onConfirm(selectedScope, dateRange);
    onClose();
  };

  return (
    <div className="emp-modal-overlay sscm-overlay" onClick={onClose}>
      <div
        className="emp-modal-card sscm-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sscm-header">
          <div className="sscm-title-wrap">
            <h3 className="sscm-title">
              {actionType === 'delete' ? 'Áp dụng xóa ca cho' : 'Áp dụng thay đổi này cho'}
            </h3>
            {isLoading && <Loader2 size={16} className="animate-spin sscm-loader" />}
          </div>
          <button
            type="button"
            className="sscm-close-btn"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </div>

        {/* Radio Options: 3 lựa chọn với kích thước đồng nhất */}
        <div className="sscm-options">
          {[
            {
              scope: 'single' as const,
              title: actionType === 'delete'
                ? `Chỉ xóa ca ngày hiện tại (${currentDateFormatted})`
                : `Chỉ ngày hiện tại (${currentDateFormatted})`,
            },
            {
              scope: 'following' as const,
              title: actionType === 'delete'
                ? `Xóa từ ngày mai - Hết tháng (${tomorrowFormatted} - ${endOfCurrentMonthFormatted})`
                : `Từ ngày mai - Hết tháng (${tomorrowFormatted} - ${endOfCurrentMonthFormatted})`,
            },
            {
              scope: 'all' as const,
              title: actionType === 'delete'
                ? `Xóa tất cả các tuần theo lịch này (${effectiveStartFormatted} - ${endOfLastMonthFormatted})`
                : `Tất cả các ngày. Hết tháng cuối cùng được phân ca (${effectiveStartFormatted} - ${endOfLastMonthFormatted})`,
            },
            {
              scope: 'entire' as const,
              title: actionType === 'delete'
                ? 'Xóa toàn bộ ca của nhân viên (trừ các ca đã chấm công / nghỉ phép)'
                : 'Toàn bộ ca làm việc của nhân viên (trừ ca đã chấm công / nghỉ phép)',
            },
          ].map((item) => {
            const isSelected = selectedScope === item.scope;
            return (
              <label
                key={item.scope}
                onClick={() => setSelectedScope(item.scope)}
                className={isSelected ? 'sscm-option sscm-option--selected' : 'sscm-option'}
              >
                <input
                  type="radio"
                  name="schedule_scope"
                  checked={isSelected}
                  onChange={() => setSelectedScope(item.scope)}
                  className="sscm-radio"
                />
                <span
                  className={isSelected ? 'sscm-option-label sscm-option-label--selected' : 'sscm-option-label'}
                >
                  {item.title}
                </span>
              </label>
            );
          })}
        </div>

        {/* Lưu ý */}
        <div className="sscm-note">
          <strong>Lưu ý:</strong>{' '}
          {selectedScope === 'entire' ? (
            <span>
              Hệ thống sẽ quét toàn bộ lịch làm việc của nhân viên này và <strong>chỉ xóa các ca chưa có dữ liệu chấm công và không phải ca nghỉ phép</strong>. Các ca đã check-in, check-out, đã hoàn thành hoặc nghỉ phép (có lương / không lương) sẽ được giữ nguyên 100%.
            </span>
          ) : (
            <span>
              Chỉ áp dụng thay đổi trên các Chi tiết ca làm việc chưa chấm công và không phải ca nghỉ phép (có lương / không lương)
              {selectedDays && selectedDays.length > 0 && (
                <span> thuộc các thứ được chọn (<strong>{selectedDays.join(', ')}</strong>)</span>
              )}
            </span>
          )}
        </div>

        {/* Footer Actions */}
        <div className="sscm-footer">
          <button
            type="button"
            className="sscm-btn-cancel"
            onClick={onClose}
          >
            Bỏ qua
          </button>
          <button
            type="button"
            className="sscm-btn-confirm"
            onClick={handleConfirm}
          >
            Đồng ý
          </button>
        </div>
      </div>
    </div>
  );
};
