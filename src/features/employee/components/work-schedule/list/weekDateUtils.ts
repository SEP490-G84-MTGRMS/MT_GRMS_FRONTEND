/**
 * Các hàm thuần tính dải ngày tuần làm việc (Thứ Hai - Chủ Nhật theo giờ Việt Nam UTC+7)
 * và định dạng ngày `dd/MM/yyyy` cho popup xác nhận phạm vi lịch.
 */
import type { ScheduleAssignment } from '../../../types';
import { getVietnamToday } from '../../../lib/vietnamTime';
import type { DayOfWeekKey } from '../add-schedule/scheduleConflictUtils';

export interface WeekDayHeader {
  key: DayOfWeekKey;
  label: string;
  date: number;
  dateStr: string;
  dateIso: string;
  isToday: boolean;
  fullDate: Date;
}

export interface WeekRangeData {
  label: string;
  days: WeekDayHeader[];
  monday: Date;
  sunday: Date;
  fromDateIso: string;
  toDateIso: string;
}

const DAY_KEYS: DayOfWeekKey[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const DAY_NAMES = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];

export function getWeekDates(offsetWeeks: number): WeekRangeData {
  const now = getVietnamToday();
  const currentDay = now.getDay();
  const distanceToMonday = (currentDay + 6) % 7;
  const baseMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - distanceToMonday);

  const monday = new Date(baseMonday);
  monday.setDate(baseMonday.getDate() + offsetWeeks * 7);

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);

  const fromDd = String(monday.getDate()).padStart(2, '0');
  const fromMm = String(monday.getMonth() + 1).padStart(2, '0');
  const fromYyyy = monday.getFullYear();

  const toDd = String(sunday.getDate()).padStart(2, '0');
  const toMm = String(sunday.getMonth() + 1).padStart(2, '0');
  const toYyyy = sunday.getFullYear();

  const label = `${fromDd}/${fromMm}/${fromYyyy} - ${toDd}/${toMm}/${toYyyy}`;

  const days: WeekDayHeader[] = DAY_KEYS.map((key, index) => {
    const cur = new Date(monday);
    cur.setDate(monday.getDate() + index);
    const isToday =
      cur.getFullYear() === now.getFullYear() &&
      cur.getMonth() === now.getMonth() &&
      cur.getDate() === now.getDate();

    const yyyy = cur.getFullYear();
    const mm = String(cur.getMonth() + 1).padStart(2, '0');
    const dd = String(cur.getDate()).padStart(2, '0');

    return {
      key,
      label: DAY_NAMES[index],
      date: cur.getDate(),
      dateStr: `${dd}/${mm}`,
      dateIso: `${yyyy}-${mm}-${dd}`,
      isToday,
      fullDate: cur,
    };
  });

  return {
    label,
    days,
    monday,
    sunday,
    fromDateIso: `${fromYyyy}-${fromMm}-${fromDd}`,
    toDateIso: `${toYyyy}-${toMm}-${toDd}`,
  };
}

export function formatAssignmentDateVn(assignment?: ScheduleAssignment | null): string {
  if (assignment?.workDate) {
    const d = new Date(assignment.workDate);
    if (!isNaN(d.getTime())) {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      return `${dd}/${mm}/${d.getFullYear()}`;
    }
  }
  if (assignment?.dateStr) {
    const currentYear = getVietnamToday().getFullYear();
    return assignment.dateStr.split('/').length === 3
      ? assignment.dateStr
      : `${assignment.dateStr}/${currentYear}`;
  }
  return '16/10/2026';
}
