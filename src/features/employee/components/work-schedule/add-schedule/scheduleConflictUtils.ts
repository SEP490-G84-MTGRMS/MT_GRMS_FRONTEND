/**
 * Các hàm thuần xử lý khung giờ ca, màu ca, ánh xạ thứ trong tuần và kiểm tra xung đột phân ca
 * (trùng ca, trùng khung giờ, vượt trần 12 giờ/ngày) dùng chung cho cả Create và Edit trong `AddScheduleModal`.
 */
import type { Employee, WorkShiftDefinition, ScheduleAssignment } from '../../../types';
import type { ShiftConfigDto } from '../../../api/shiftConfigApi';
import { getVietnamToday } from '../../../lib/vietnamTime';

export type DayOfWeekKey = 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'CN';

export interface ActiveDayItem {
  key: DayOfWeekKey;
  label: string;
  date: string;
  dateIso: string;
}

export const VALID_DAYS: readonly DayOfWeekKey[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export const DAY_ORDER: Record<DayOfWeekKey, number> = {
  T2: 1,
  T3: 2,
  T4: 3,
  T5: 4,
  T6: 5,
  T7: 6,
  CN: 7,
};

export const DAYS: Array<{ key: DayOfWeekKey; label: string; date: string }> = [
  { key: 'T2', label: 'Thứ 2', date: '28/09' },
  { key: 'T3', label: 'Thứ 3', date: '29/09' },
  { key: 'T4', label: 'Thứ 4', date: '30/09' },
  { key: 'T5', label: 'Thứ 5', date: '01/10' },
  { key: 'T6', label: 'Thứ 6', date: '02/10' },
  { key: 'T7', label: 'Thứ 7', date: '03/10' },
  { key: 'CN', label: 'Chủ nhật', date: '04/10' },
];

const DAY_OF_WEEK_MAP: Record<number, DayOfWeekKey> = {
  0: 'CN',
  1: 'T2',
  2: 'T3',
  3: 'T4',
  4: 'T5',
  5: 'T6',
  6: 'T7',
};

const SHIFT_COLORS: Record<string, string> = {
  'ca sáng': '#F59E0B',
  'ca chiều': '#3B82F6',
  'ca tối': '#8B5CF6',
  'ca đêm': '#6366F1',
  'ca hành chính': '#10B981',
  'ca gãy': '#EC4899',
};

export function getShiftColor(shiftName: string): string {
  const lower = (shiftName || '').toLowerCase();
  for (const [key, color] of Object.entries(SHIFT_COLORS)) {
    if (lower.includes(key)) {
      return color;
    }
  }
  return '#0F766E';
}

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

export function parseTimeToMinutes(timeStr?: string): number {
  if (!timeStr) return 0;
  const parts = timeStr.trim().split(':');
  const h = parseInt(parts[0], 10) || 0;
  const m = parseInt(parts[1], 10) || 0;
  return h * 60 + m;
}

export function getShiftIntervalMinutes(startStr: string, endStr: string): [number, number] {
  const startMin = parseTimeToMinutes(startStr);
  let endMin = parseTimeToMinutes(endStr);
  if (endMin <= startMin) {
    endMin += 24 * 60;
  }
  return [startMin, endMin];
}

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

export interface ConflictCheckParams {
  mode: 'create' | 'edit';
  targetEmpIds: string[];
  employees: Employee[];
  fallbackEmp: Employee;
  daysToCheck: DayOfWeekKey[];
  activeDaysList: ActiveDayItem[];
  weekAssignments: ScheduleAssignment[];
  activeShifts: WorkShiftDefinition[];
  shiftIdFinal: string;
  shiftName: string;
  shiftTime: string;
  rawStartTime: string;
  rawEndTime: string;
  newShiftHours: number;
  isRepeating: boolean;
  calculatedStartDate: string;
  editingAssignment?: ScheduleAssignment | null;
}

/**
 * Kiểm tra tập trung 3 quy tắc chống xung đột trên tuần hiện tại:
 * 1) Không trùng cùng 1 ca trong ngày;
 * 2) Không chồng lấn khung giờ giữa 2 ca trong ngày;
 * 3) Tổng giờ làm việc trong ngày không vượt quá 12h.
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
