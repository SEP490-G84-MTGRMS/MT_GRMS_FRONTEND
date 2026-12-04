/**
 * Các hàm thuần xử lý khung giờ ca, màu sắc đại diện, ánh xạ thứ trong tuần và kiểm tra xung đột phân ca
 * (trùng cùng một ca, chồng lấn khung giờ, vượt trần 12 giờ/ngày) dùng chung cho cả Create và Edit trong `AddScheduleModal`.
 */
import type { Employee, WorkShiftDefinition, ScheduleAssignment } from '../../../types';
import type { ShiftConfigDto } from '../../../api/shiftConfigApi';
import { getVietnamToday } from '../../../lib/vietnamTime';

/** Mã thứ trong tuần theo chuẩn lịch làm việc của hệ thống (Thứ 2 đến Chủ nhật). */
export type DayOfWeekKey = 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'CN';

/** Thông tin một ngày trong tuần hiện hành dùng để hiển thị nút chọn thứ và kiểm tra xung đột theo ngày. */
export interface ActiveDayItem {
  /** Mã thứ viết tắt (`T2`..`CN`). */
  key: DayOfWeekKey;
  /** Nhãn hiển thị tiếng Việt (ví dụ: `Thứ 2`, `Chủ nhật`). */
  label: string;
  /** Chuỗi ngày hiển thị ngắn dạng `dd/MM` hoặc `dd/MM/yyyy`. */
  date: string;
  /** Ngày định dạng ISO `YYYY-MM-DD` (có thể rỗng nếu dùng dữ liệu mặc định). */
  dateIso: string;
}

/** Danh sách cố định 7 mã thứ hợp lệ từ Thứ 2 đến Chủ nhật, dùng để kiểm tra hợp lệ dữ liệu từ API. */
export const VALID_DAYS: readonly DayOfWeekKey[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** Bảng ánh xạ thứ tự sắp xếp (1..7) của các ngày trong tuần từ Thứ 2 đến Chủ nhật. */
export const DAY_ORDER: Record<DayOfWeekKey, number> = {
  T2: 1,
  T3: 2,
  T4: 3,
  T5: 4,
  T6: 5,
  T7: 6,
  CN: 7,
};

/** Danh sách 7 ngày mặc định dự phòng khi modal không được truyền `weekDays` từ màn hình lịch. */
export const DAYS: Array<{ key: DayOfWeekKey; label: string; date: string }> = [
  { key: 'T2', label: 'Thứ 2', date: '28/09' },
  { key: 'T3', label: 'Thứ 3', date: '29/09' },
  { key: 'T4', label: 'Thứ 4', date: '30/09' },
  { key: 'T5', label: 'Thứ 5', date: '01/10' },
  { key: 'T6', label: 'Thứ 6', date: '02/10' },
  { key: 'T7', label: 'Thứ 7', date: '03/10' },
  { key: 'CN', label: 'Chủ nhật', date: '04/10' },
];

/** Ánh xạ giá trị trả về của `Date.prototype.getDay()` (0 = Chủ nhật .. 6 = Thứ 7) sang `DayOfWeekKey`. */
const DAY_OF_WEEK_MAP: Record<number, DayOfWeekKey> = {
  0: 'CN',
  1: 'T2',
  2: 'T3',
  3: 'T4',
  4: 'T5',
  5: 'T6',
  6: 'T7',
};

/** Bảng màu hex mặc định theo từ khóa tên ca để phân biệt trực quan trên bảng lịch tuần. */
const SHIFT_COLORS: Record<string, string> = {
  'ca sáng': '#F59E0B',
  'ca chiều': '#3B82F6',
  'ca tối': '#8B5CF6',
  'ca đêm': '#6366F1',
  'ca hành chính': '#10B981',
  'ca gãy': '#EC4899',
};

/**
 * Xác định mã màu hex đại diện cho ca làm việc dựa trên từ khóa trong tên ca.
 * Nếu không khớp từ khóa nào sẽ trả về màu xanh teal mặc định `#0F766E`.
 *
 * @param shiftName Tên ca làm việc cần lấy màu.
 * @returns Mã màu hex tương ứng.
 */
export function getShiftColor(shiftName: string): string {
  const lower = (shiftName || '').toLowerCase();
  for (const [key, color] of Object.entries(SHIFT_COLORS)) {
    if (lower.includes(key)) {
      return color;
    }
  }
  return '#0F766E';
}

/**
 * Chuyển đổi DTO cấu hình ca từ backend (`ShiftConfigDto`) sang mô hình `WorkShiftDefinition`
 * phục vụ hiển thị trong dropdown chọn ca và tính toán thời lượng ca trên frontend.
 *
 * @param c Bản ghi cấu hình ca trả về từ `shiftConfigApi`.
 * @returns Đối tượng `WorkShiftDefinition` đã chuẩn hóa giờ `HH:mm`, màu sắc và danh sách chi nhánh.
 */
export function mapShiftConfigToDefinition(c: ShiftConfigDto): WorkShiftDefinition {
  const start = (c.startTime || '00:00').substring(0, 5);
  const end = (c.endTime || '00:00').substring(0, 5);
  return {
    id: c.id,
    code: c.shiftCode,
    name: c.shiftName,
    startTime: start,
    endTime: end,
    totalHours: c.durationHours,
    checkInAllowance: `${start} - ${end}`,
    color: getShiftColor(c.shiftName),
    status: c.isActive ? 'active' : 'inactive',
    branchId: c.branchId,
    branchName: c.branchName || undefined,
    branchIds: c.branchIds || (c.branchId ? [c.branchId] : []),
    branchNames: c.branchNames || (c.branchName ? [c.branchName] : []),
  };
}

/**
 * Lọc danh sách ca làm việc theo danh sách chi nhánh của nhân viên.
 * Các ca dùng chung (không gắn `branchId`/`branchIds`) luôn được giữ lại.
 *
 * @param shiftsList Toàn bộ danh sách ca mẫu hiện có.
 * @param branchIds Danh sách ID chi nhánh làm việc/hưởng lương của nhân viên.
 * @returns Danh sách ca hợp lệ có thể phân cho nhân viên.
 */
export function filterShiftsByBranches(
  shiftsList: WorkShiftDefinition[],
  branchIds: string[]
): WorkShiftDefinition[] {
  if (branchIds.length === 0) return shiftsList;
  return shiftsList.filter((s) => {
    if (!s.branchId && (!s.branchIds || s.branchIds.length === 0)) return true;
    const shiftBranchIds =
      s.branchIds && s.branchIds.length > 0 ? s.branchIds : s.branchId ? [s.branchId] : [];
    return branchIds.some((empBId) => shiftBranchIds.includes(empBId));
  });
}

/**
 * Suy ra mã thứ trong tuần (`T2`..`CN`) từ một bản ghi phân ca theo thứ tự ưu tiên:
 * `dayOfWeek` hợp lệ → `workDate` → `dateStr` (`dd/MM` hoặc `dd/MM/yyyy`) → mặc định `'T2'`.
 *
 * @param s Bản ghi phân ca cần xác định thứ trong tuần.
 * @returns Mã thứ `DayOfWeekKey`.
 */
export function getScheduleDayOfWeek(s: ScheduleAssignment): DayOfWeekKey {
  if (s.dayOfWeek && (VALID_DAYS as readonly string[]).includes(s.dayOfWeek)) {
    return s.dayOfWeek as DayOfWeekKey;
  }
  if (s.workDate) {
    const d = new Date(s.workDate);
    if (!isNaN(d.getTime())) return DAY_OF_WEEK_MAP[d.getDay()] || 'T2';
  }
  if (s.dateStr) {
    const parts = s.dateStr.split('/');
    if (parts.length >= 2) {
      const dd = parseInt(parts[0], 10);
      const mm = parseInt(parts[1], 10) - 1;
      const yyyy = parts.length >= 3 ? parseInt(parts[2], 10) : getVietnamToday().getFullYear();
      const d = new Date(yyyy, mm, dd);
      if (!isNaN(d.getTime())) return DAY_OF_WEEK_MAP[d.getDay()] || 'T2';
    }
  }
  return 'T2';
}

/**
 * Chuyển chuỗi giờ dạng `HH:mm` hoặc `HH:mm:ss` sang tổng số phút tính từ 00:00.
 *
 * @param timeStr Chuỗi thời gian đầu vào.
 * @returns Tổng số phút (trả về `0` nếu chuỗi rỗng).
 */
export function parseTimeToMinutes(timeStr?: string): number {
  if (!timeStr) return 0;
  const parts = timeStr.trim().split(':');
  const h = parseInt(parts[0], 10) || 0;
  const m = parseInt(parts[1], 10) || 0;
  return h * 60 + m;
}

/**
 * Quy đổi khung giờ bắt đầu - kết thúc của một ca sang khoảng phút `[startMin, endMin]`.
 * Tự động cộng thêm `24 * 60` phút cho `endMin` nếu là ca qua đêm (`endMin <= startMin`).
 *
 * @param startStr Giờ bắt đầu ca (ví dụ `'22:00'`).
 * @param endStr Giờ kết thúc ca (ví dụ `'06:00'`).
 * @returns Bộ `[startMin, endMin]` biểu diễn khoảng thời gian liên tục theo phút.
 */
export function getShiftIntervalMinutes(startStr: string, endStr: string): [number, number] {
  const startMin = parseTimeToMinutes(startStr);
  let endMin = parseTimeToMinutes(endStr);
  if (endMin <= startMin) {
    endMin += 24 * 60;
  }
  return [startMin, endMin];
}

/**
 * Tính số giờ làm việc của một phân ca đã tồn tại để phục vụ cộng dồn giới hạn 12 giờ/ngày.
 * Ưu tiên lần lượt: `durationHours` của bản ghi → `totalHours` từ cấu hình ca khớp → tính từ chuỗi `shiftTime` → mặc định `8` giờ.
 *
 * @param a Bản ghi phân ca cần lấy thời lượng.
 * @param shiftsList Danh sách cấu hình ca đang hoạt động để đối chiếu dự phòng.
 * @returns Số giờ làm việc của ca.
 */
export function getAssignmentDurationHours(
  a: ScheduleAssignment,
  shiftsList: WorkShiftDefinition[]
): number {
  if (typeof a.durationHours === 'number' && a.durationHours > 0) {
    return a.durationHours;
  }
  const matchedShift = shiftsList.find(
    (s) =>
      s.id === a.shiftId ||
      (a.shiftName && s.name.toLowerCase().trim() === a.shiftName.toLowerCase().trim())
  );
  if (matchedShift && matchedShift.totalHours > 0) {
    return matchedShift.totalHours;
  }
  if (a.shiftTime && a.shiftTime.includes('-')) {
    const [st, et] = a.shiftTime.split('-').map((x) => x.trim());
    const [sMin, eMin] = getShiftIntervalMinutes(st, et);
    return Math.round(((eMin - sMin) / 60) * 100) / 100;
  }
  return 8;
}

/** Tham số đầu vào cho hàm kiểm tra xung đột phân ca `checkScheduleConflicts`. */
export interface ConflictCheckParams {
  /** Chế độ thao tác: tạo mới (`'create'`) hay cập nhật (`'edit'`). */
  mode: 'create' | 'edit';
  /** Danh sách ID nhân viên sẽ nhận lịch (bao gồm nhân viên chính và các nhân viên áp dụng tương tự). */
  targetEmpIds: string[];
  /** Toàn bộ danh sách nhân viên để tra cứu trạng thái, họ tên và ngày bắt đầu làm việc. */
  employees: Employee[];
  /** Nhân viên dự phòng nếu không tìm thấy theo ID trong `employees`. */
  fallbackEmp: Employee;
  /** Danh sách các thứ trong tuần cần kiểm tra xung đột. */
  daysToCheck: DayOfWeekKey[];
  /** Danh sách ngày của tuần hiện hành tương ứng với các thứ. */
  activeDaysList: ActiveDayItem[];
  /** Toàn bộ các phân ca đã có trong tuần hiện tại để đối chiếu trùng lặp. */
  weekAssignments: ScheduleAssignment[];
  /** Danh sách ca mẫu hiện hành dùng để tra cứu thời lượng giờ của các ca đã phân. */
  activeShifts: WorkShiftDefinition[];
  /** ID của ca mới đang chọn. */
  shiftIdFinal: string;
  /** Tên ca mới đang chọn. */
  shiftName: string;
  /** Chuỗi khung giờ hiển thị của ca mới (ví dụ `'08:00 - 17:00'`). */
  shiftTime: string;
  /** Giờ bắt đầu của ca mới (`HH:mm`). */
  rawStartTime: string;
  /** Giờ kết thúc của ca mới (`HH:mm`). */
  rawEndTime: string;
  /** Thời lượng (giờ) của ca mới. */
  newShiftHours: number;
  /** Cờ bật chế độ lặp lại hàng tuần. */
  isRepeating: boolean;
  /** Ngày bắt đầu áp dụng lịch (`YYYY-MM-DD`). */
  calculatedStartDate: string;
  /** Bản ghi ca đang chỉnh sửa (chỉ có ở chế độ `'edit'`), dùng để loại trừ khỏi tập đối chiếu. */
  editingAssignment?: ScheduleAssignment | null;
}

/**
 * Kiểm tra tập trung trạng thái nhân viên, ngày bắt đầu làm việc và 3 quy tắc chống xung đột trên tuần hiện tại:
 * 1) Không trùng cùng 1 ca trong ngày;
 * 2) Không chồng lấn khung giờ giữa 2 ca trong ngày;
 * 3) Tổng giờ làm việc (bao gồm OT đã duyệt) trong ngày không vượt quá 12h.
 *
 * @param params Bộ tham số kiểm tra xung đột cho chế độ tạo mới hoặc chỉnh sửa.
 * @returns Chuỗi thông báo lỗi tiếng Việt nếu phát hiện vi phạm, ngược lại trả về `null`.
 */
export function checkScheduleConflicts({
  mode,
  targetEmpIds,
  employees,
  fallbackEmp,
  daysToCheck,
  activeDaysList,
  weekAssignments,
  activeShifts,
  shiftIdFinal,
  shiftName,
  shiftTime,
  rawStartTime,
  rawEndTime,
  newShiftHours,
  isRepeating,
  calculatedStartDate,
  editingAssignment,
}: ConflictCheckParams): string | null {
  const [newStartMin, newEndMin] = getShiftIntervalMinutes(rawStartTime, rawEndTime);

  for (const empIdToCheck of targetEmpIds) {
    const empObj = employees.find((e) => e.id === empIdToCheck) || fallbackEmp;

    if (empObj.status && empObj.status.toLowerCase() === 'inactive') {
      return `Không thể phân ca cho nhân viên "${empObj.fullName}" vì đã ngừng làm việc.`;
    }

    const empStartDateIso = empObj.startDate ? empObj.startDate.slice(0, 10) : null;

    for (const dow of daysToCheck) {
      const dayInfoObj = activeDaysList.find((d) => d.key === dow);
      if (mode === 'create' && isRepeating && dayInfoObj?.dateIso && dayInfoObj.dateIso < calculatedStartDate) {
        continue;
      }

      if (empStartDateIso && dayInfoObj?.dateIso && dayInfoObj.dateIso < empStartDateIso) {
        return `Không thể phân ca cho nhân viên "${empObj.fullName}" vào ngày ${dayInfoObj.dateIso} trước ngày bắt đầu làm việc (${empStartDateIso}).`;
      }

      const existingOnDay = weekAssignments.filter((a) => {
        if (a.employeeId !== empIdToCheck) return false;
        if (a.status?.toLowerCase() === 'cancelled') return false;
        if (getScheduleDayOfWeek(a) !== dow) return false;

        if (mode === 'edit' && editingAssignment) {
          if (a.id === editingAssignment.id) return false;
          if (
            isRepeating &&
            (a.shiftId === editingAssignment.shiftId ||
              a.shiftName.toLowerCase().trim() === editingAssignment.shiftName.toLowerCase().trim())
          ) {
            return false;
          }
        }
        return true;
      });

      let totalHoursOnDay = newShiftHours;
      const dayLabel =
        mode === 'edit'
          ? dayInfoObj?.label || dow
          : dayInfoObj
            ? `${dayInfoObj.label} (${dayInfoObj.date})`
            : dow;

      for (const ex of existingOnDay) {
        const isSameShift =
          ex.shiftId === shiftIdFinal ||
          ex.shiftName.toLowerCase().trim() === shiftName.toLowerCase().trim();
        if (isSameShift) {
          return mode === 'edit'
            ? `Nhân viên "${empObj.fullName}" đã được phân ca "${ex.shiftName}" vào ${dayLabel}, không thể cập nhật trùng cùng một ca.`
            : `Nhân viên "${empObj.fullName}" đã có ca "${ex.shiftName}" vào ${dayLabel}, không thể thêm trùng cùng một ca.`;
        }

        if (ex.shiftTime && ex.shiftTime.includes('-')) {
          const [exSt, exEt] = ex.shiftTime.split('-').map((x) => x.trim());
          const [exStartMin, exEndMin] = getShiftIntervalMinutes(exSt, exEt);
          if (newStartMin < exEndMin && newEndMin > exStartMin) {
            return `Nhân viên "${empObj.fullName}" bị trùng khung giờ làm việc vào ${dayLabel} giữa ca "${shiftName} (${shiftTime})" và ca "${ex.shiftName} (${ex.shiftTime})".`;
          }
        }

        const approvedOtHours =
          ex.overtimeMinutes &&
          ex.overtimeMinutes > 0 &&
          ex.approvalStatus?.toLowerCase() === 'approved'
            ? Math.round((ex.overtimeMinutes / 60) * 100) / 100
            : 0;
        totalHoursOnDay += getAssignmentDurationHours(ex, activeShifts) + approvedOtHours;
      }

      if (totalHoursOnDay > 12) {
        return mode === 'edit'
          ? `Tổng thời gian làm việc các ca trong ${dayLabel} của nhân viên "${empObj.fullName}" là ${totalHoursOnDay}h, vượt quá giới hạn tối đa 12h/ngày.`
          : `Tổng thời gian các ca trong ngày ${dayLabel} của nhân viên "${empObj.fullName}" là ${totalHoursOnDay}h, vượt quá giới hạn tối đa 12h/ngày.`;
      }
    }
  }

  return null;
}

/**
 * Kiểm tra hợp lệ ngày kết thúc bắt buộc khi người dùng bật chế độ "Lặp lại hàng tuần".
 *
 * @param isRepeating Trạng thái bật/tắt lặp lại hàng tuần.
 * @param endDate Ngày kết thúc người dùng chọn (`YYYY-MM-DD`).
 * @param calculatedStartDate Ngày bắt đầu áp dụng lịch (`YYYY-MM-DD`).
 * @returns Chuỗi thông báo lỗi nếu thiếu ngày kết thúc hoặc nhỏ hơn ngày bắt đầu, ngược lại trả về `null`.
 */
export function validateRepeatEndDate(
  isRepeating: boolean,
  endDate: string,
  calculatedStartDate: string
): string | null {
  if (!isRepeating) return null;
  if (!endDate) {
    return 'Vui lòng chọn ngày kết thúc khi bật Lặp lại hàng tuần.';
  }
  if (endDate < calculatedStartDate) {
    return 'Ngày kết thúc không được nhỏ hơn ngày bắt đầu.';
  }
  return null;
}
