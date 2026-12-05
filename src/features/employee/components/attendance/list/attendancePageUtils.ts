/**
 * Các hàm thuần xử lý dữ liệu bảng chấm công theo tuần:
 * - Định dạng giờ `HH:mm` và chuyển sang phút để tính ngưỡng đi muộn / về sớm theo `AttendancePolicy`.
 * - Ánh xạ `ScheduleResponse` từ API sang `AttendanceRecord` hiển thị trên ma trận chấm công.
 * - Gộp danh sách hàng ca làm việc từ `ShiftConfigs` và `Schedules` thực tế (tránh trùng tên/mã ca).
 */
import type { AttendanceRecord } from '../../../types';
import { getShiftColor, type ScheduleResponse } from '../../../api/scheduleApi';
import type { ShiftConfigDto } from '../../../api/shiftConfigApi';
import type { AttendancePolicyDto } from '../../../api/attendancePolicyApi';
import { getVietnamToday } from '../../../lib/vietnamTime';

/**
 * Mô hình một hàng ca làm việc trên ma trận bảng chấm công (trục dọc Ca × 7 ngày).
 * Có thể gộp nhiều `ids` và `codes` khi các bản ghi từ nhiều nguồn cùng trùng tên hoặc mã ca.
 */
export interface ShiftRowItem {
  /** ID định danh chính của hàng ca */
  id: string;
  /** Mã ca (nếu có) */
  code?: string;
  /** Tên hiển thị của ca làm việc */
  name: string;
  /** Giờ bắt đầu dự kiến (`HH:mm`) */
  startTime: string;
  /** Giờ kết thúc dự kiến (`HH:mm`) */
  endTime: string;
  /** Mã màu đại diện cho ca */
  color: string;
  /** Tập hợp tất cả `shiftConfigId` / `shiftId` đã được gộp vào hàng này */
  ids?: string[];
  /** Tập hợp mã ca (chữ thường) đã được gộp vào hàng này để đối chiếu bản ghi */
  codes?: string[];
}

/** Bảng ánh xạ chỉ số `Date.getDay()` (0 = Chủ Nhật ... 6 = Thứ Bảy) sang khóa ngày tiếng Việt */
const DAY_KEYS: Array<'CN' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7'> = [
  'CN',
  'T2',
  'T3',
  'T4',
  'T5',
  'T6',
  'T7',
];

/**
 * Chuẩn hóa chuỗi ISO DateTime hoặc chuỗi giờ (`HH:mm:ss`, `H:m`) sang định dạng `HH:mm`.
 *
 * @param isoOrTime Chuỗi thời gian cần định dạng.
 * @returns Chuỗi `HH:mm` (ví dụ `'08:30'`) hoặc `undefined` nếu đầu vào rỗng.
 */
export const formatAttendanceTime = (isoOrTime?: string | null): string | undefined => {
  if (!isoOrTime) return undefined;
  if (isoOrTime.includes('T') || isoOrTime.includes(' ')) {
    const parts = isoOrTime.includes('T') ? isoOrTime.split('T')[1] : isoOrTime.split(' ')[1];
    if (parts) {
      const p = parts.split(':');
      if (p.length >= 2) {
        return `${p[0].padStart(2, '0')}:${p[1].padStart(2, '0')}`;
      }
      return parts.substring(0, 5);
    }
  }
  if (isoOrTime.includes(':')) {
    const parts = isoOrTime.trim().split(':');
    if (parts.length >= 2) {
      return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
    }
    return isoOrTime.substring(0, 5);
  }
  return isoOrTime;
};

/**
 * Chuyển đổi chuỗi giờ `HH:mm` thành tổng số phút tính từ `00:00` trong ngày.
 *
 * @param hhmm Chuỗi giờ dạng `HH:mm`.
 * @returns Tổng số phút (0..1439), hoặc `null` nếu chuỗi rỗng, `'--:--'` hoặc không hợp lệ.
 */
export const parseMinutesFromHHmm = (hhmm?: string | null): number | null => {
  if (!hhmm || hhmm === '--:--') return null;
  const parts = hhmm.split(':');
  if (parts.length < 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
};

/**
 * Tính số phút đi muộn và về sớm thực tế áp dụng chính sách ngưỡng (`AttendancePolicyDto`) của chi nhánh.
 * - Hỗ trợ ca qua đêm (nếu chênh lệch < -720 phút thì cộng thêm 1440 phút).
 * - Nếu không có cấu hình `policy`, giữ nguyên số phút đi muộn/về sớm từ bản ghi backend.
 *
 * @param s Bản ghi lịch làm việc thô từ API.
 * @param checkInTime Giờ vào ca thực tế đã chuẩn hóa `HH:mm`.
 * @param checkOutTime Giờ ra ca thực tế đã chuẩn hóa `HH:mm`.
 * @param policy Chính sách ngưỡng đi muộn / về sớm của chi nhánh (nếu có).
 * @returns `{ effectiveLateMinutes, effectiveEarlyLeaveMinutes }` sau khi áp dụng ngưỡng cho phép.
 */
export const evaluateAttendanceThresholds = (
  s: ScheduleResponse,
  checkInTime?: string | null,
  checkOutTime?: string | null,
  policy?: AttendancePolicyDto
): { effectiveLateMinutes: number; effectiveEarlyLeaveMinutes: number } => {
  if (!policy) {
    return {
      effectiveLateMinutes: s.lateMinutes || 0,
      effectiveEarlyLeaveMinutes: s.earlyLeaveMinutes || 0,
    };
  }

  const plannedStartMins = parseMinutesFromHHmm(formatAttendanceTime(s.plannedStartTime));
  const plannedEndMins = parseMinutesFromHHmm(formatAttendanceTime(s.plannedEndTime));
  const checkInMins = parseMinutesFromHHmm(checkInTime);
  const checkOutMins = parseMinutesFromHHmm(checkOutTime);

  let effectiveLateMinutes = 0;
  if (policy.enableLateThreshold) {
    if (checkInMins !== null && plannedStartMins !== null) {
      let diff = checkInMins - plannedStartMins;
      if (diff < -720) diff += 1440;
      effectiveLateMinutes = diff > policy.lateThresholdMinutes ? diff : 0;
    } else if (s.lateMinutes > policy.lateThresholdMinutes) {
      effectiveLateMinutes = s.lateMinutes;
    }
  }

  let effectiveEarlyLeaveMinutes = 0;
  if (policy.enableEarlyLeaveThreshold) {
    if (checkOutMins !== null && plannedEndMins !== null) {
      let diff = plannedEndMins - checkOutMins;
      if (diff < -720) diff += 1440;
      effectiveEarlyLeaveMinutes = diff > policy.earlyLeaveThresholdMinutes ? diff : 0;
    } else if (s.earlyLeaveMinutes > policy.earlyLeaveThresholdMinutes) {
      effectiveEarlyLeaveMinutes = s.earlyLeaveMinutes;
    }
  }

  return { effectiveLateMinutes, effectiveEarlyLeaveMinutes };
};

/**
 * Chuyển đổi đối tượng `ScheduleResponse` từ API sang `AttendanceRecord` phục vụ hiển thị trên bảng chấm công.
 * Tự động suy luận trạng thái hiển thị (`ontime`, `late`, `early`, `missing`, `absent`, `not_checked`)
 * dựa trên giờ vào/ra, loại nghỉ phép, chính sách ngưỡng chi nhánh và ngày hiện tại theo giờ Việt Nam.
 *
 * @param s Dữ liệu lịch làm việc thô từ API.
 * @param policyMap Bản đồ chính sách chấm công theo `branchId` (tùy chọn).
 * @returns Bản ghi `AttendanceRecord` đã chuẩn hóa đầy đủ trường hiển thị.
 */
export const mapScheduleToAttendanceRecord = (
  s: ScheduleResponse,
  policyMap?: Map<string, AttendancePolicyDto>
): AttendanceRecord => {
  const d = new Date(s.workDate);
  const dayOfWeek = DAY_KEYS[d.getDay()] || 'T2';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dateStr = `${dd}/${mm}`;

  const checkInTime = formatAttendanceTime(s.checkInTime);
  const checkOutTime = formatAttendanceTime(s.checkOutTime);

  const branchPolicy = s.branchId ? policyMap?.get(s.branchId) : undefined;
  const { effectiveLateMinutes, effectiveEarlyLeaveMinutes } = evaluateAttendanceThresholds(
    s,
    checkInTime,
    checkOutTime,
    branchPolicy
  );

  const isPaidLeave =
    s.approvalType === 'PAID_LEAVE' || s.checkInMethod === 'MANUAL_PAID_LEAVE';
  const isUnpaidLeave =
    s.approvalType === 'UNPAID_LEAVE' ||
    s.checkInMethod === 'MANUAL_UNPAID_LEAVE' ||
    s.status === 'Cancelled';

  let status: AttendanceRecord['status'] = 'not_checked';
  if (isUnpaidLeave || isPaidLeave) {
    status = 'absent';
  } else if (s.checkInTime && !s.checkOutTime) {
    const today = getVietnamToday();
    const scheduleDate = new Date(s.workDate);
    scheduleDate.setHours(0, 0, 0, 0);
    if (scheduleDate < today) {
      status = 'missing';
    } else if (effectiveLateMinutes > 0) {
      status = 'late';
    } else {
      status = 'ontime';
    }
  } else if (effectiveLateMinutes > 0) {
    status = 'late';
  } else if (effectiveEarlyLeaveMinutes > 0) {
    status = 'early';
  } else if (s.checkInTime) {
    status = 'ontime';
  } else {
    const today = getVietnamToday();
    const scheduleDate = new Date(s.workDate);
    scheduleDate.setHours(0, 0, 0, 0);
    if (scheduleDate < today) {
      status = 'absent';
    } else {
      status = 'not_checked';
    }
  }

  const workDateIso = s.workDate ? s.workDate.substring(0, 10) : '';

  return {
    id: s.id,
    employeeId: s.employeeId,
    employeeName: s.employeeName || 'Nhân viên',
    employeeCode: s.employeeCode || '',
    avatarUrl: s.employeeAvatarUrl || undefined,
    shiftId: s.shiftConfigId || s.shiftCode || s.shiftName,
    shiftConfigId: s.shiftConfigId || undefined,
    shiftCode: s.shiftCode || '',
    shiftName: s.shiftName || 'Ca làm việc',
    dayOfWeek,
    dateStr,
    workDateIso,
    branchId: s.branchId,
    branchName: s.branchName || 'Chi nhánh',
    checkInTime,
    checkOutTime,
    plannedStartTime: formatAttendanceTime(s.plannedStartTime),
    plannedEndTime: formatAttendanceTime(s.plannedEndTime),
    status,
    lateMinutes: effectiveLateMinutes,
    workHours: s.actualWorkHours > 0 ? s.actualWorkHours : (s.durationHours || 0),
    gpsLocation: s.branchName || 'Chi nhánh',
    deviceInfo: s.checkInMethod || 'Chấm công hệ thống',
    checkInMethod: s.checkInMethod || undefined,
    approvalType: s.approvalType || undefined,
    approvalStatus: String(s.approvalStatus ?? ''),
    note: s.approvalReason || undefined,
    bonusAmount: s.bonusAmount ?? 0,
    penaltyAmount: s.penaltyAmount ?? 0,
    adjustmentsJson: s.adjustmentsJson ?? null,
  };
};

/**
 * Tổng hợp và khử trùng lặp danh sách hàng ca làm việc (`ShiftRowItem[]`) từ cả cấu hình ca mẫu (`shiftConfigs`)
 * và các lịch phân ca thực tế trong tuần (`rawSchedules`), lọc theo chi nhánh đang chọn nếu có.
 * Các ca trùng ID, trùng tên (không phân biệt hoa/thường) hoặc trùng mã sẽ được gộp `ids` và `codes` vào cùng một hàng.
 *
 * @param shiftConfigs Danh sách cấu hình ca mẫu của hệ thống/chi nhánh.
 * @param rawSchedules Danh sách lịch phân ca thực tế trong tuần đang xem.
 * @param branchParam ID chi nhánh cần lọc (bỏ qua nếu xem tất cả chi nhánh).
 * @returns Mảng các hàng ca làm việc đã khử trùng lặp để render trục dọc của bảng chấm công.
 */
export function mergeShiftRows(
  shiftConfigs: ShiftConfigDto[],
  rawSchedules: ScheduleResponse[],
  branchParam?: string
): ShiftRowItem[] {
  const shiftRows: ShiftRowItem[] = [];

  const mergeOrPushShiftRow = (candidate: {
    id: string;
    code?: string;
    name: string;
    startTime: string;
    endTime: string;
  }) => {
    const normName = (candidate.name || '').trim().toLowerCase();
    const normCode = (candidate.code || '').trim().toLowerCase();
    const existing = shiftRows.find(
      (row) =>
        row.id === candidate.id ||
        row.ids?.includes(candidate.id) ||
        (normName && row.name.trim().toLowerCase() === normName) ||
        (normCode && row.codes?.includes(normCode))
    );

    if (existing) {
      existing.ids = Array.from(new Set([...(existing.ids || [existing.id]), candidate.id]));
      if (normCode) {
        existing.codes = Array.from(new Set([...(existing.codes || []), normCode]));
      }
      return;
    }

    shiftRows.push({
      id: candidate.id,
      code: candidate.code,
      name: candidate.name || 'Ca làm việc',
      startTime: candidate.startTime,
      endTime: candidate.endTime,
      color: getShiftColor(candidate.name || candidate.code),
      ids: [candidate.id],
      codes: normCode ? [normCode] : [],
    });
  };

  shiftConfigs.forEach((sc) => {
    if (branchParam) {
      const belongsToBranch =
        sc.branchId === branchParam ||
        (Array.isArray(sc.branchIds) && sc.branchIds.includes(branchParam)) ||
        (!sc.branchId && (!sc.branchIds || sc.branchIds.length === 0));
      if (!belongsToBranch) return;
    }
    mergeOrPushShiftRow({
      id: sc.id,
      code: sc.shiftCode,
      name: sc.shiftName,
      startTime: sc.startTime ? sc.startTime.substring(0, 5) : '00:00',
      endTime: sc.endTime ? sc.endTime.substring(0, 5) : '00:00',
    });
  });

  rawSchedules.forEach((s) => {
    const key = s.shiftConfigId || s.shiftCode || s.shiftName;
    if (!key) return;
    mergeOrPushShiftRow({
      id: key,
      code: s.shiftCode,
      name: s.shiftName || 'Ca làm việc',
      startTime: s.plannedStartTime ? s.plannedStartTime.substring(0, 5) : '00:00',
      endTime: s.plannedEndTime ? s.plannedEndTime.substring(0, 5) : '00:00',
    });
  });

  return shiftRows;
}
