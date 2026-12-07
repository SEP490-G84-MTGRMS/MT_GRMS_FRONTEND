/**
 * Các hàm thuần tính dải ngày tuần làm việc (Thứ Hai - Chủ Nhật theo giờ Việt Nam UTC+7)
 * và định dạng ngày `dd/MM/yyyy` cho popup xác nhận phạm vi lịch.
 */
import type { ScheduleAssignment } from '../types';
import { getVietnamToday } from './vietnamTime';
import type { DayOfWeekKey } from '../components/work-schedule/add-schedule/scheduleConflictUtils';

/** Thông tin tiêu đề một cột ngày trong bảng lịch tuần (Thứ Hai đến Chủ Nhật). */
export interface WeekDayHeader {
  /** Mã thứ viết tắt (`T2`..`CN`). */
  key: DayOfWeekKey;
  /** Nhãn thứ tiếng Việt đầy đủ (ví dụ: `'Thứ hai'`, `'Chủ nhật'`). */
  label: string;
  /** Số ngày trong tháng (1..31). */
  date: number;
  /** Chuỗi ngày/tháng ngắn dạng `dd/MM`. */
  dateStr: string;
  /** Ngày định dạng ISO `YYYY-MM-DD` dùng khi gọi API lọc theo ngày. */
  dateIso: string;
  /** Cờ đánh dấu cột ngày này trùng với ngày hiện tại theo múi giờ Việt Nam. */
  isToday: boolean;
  /** Đối tượng `Date` đầy đủ đại diện cho ngày đó. */
  fullDate: Date;
}

/** Dữ liệu tổng hợp cho một tuần làm việc từ Thứ Hai đến Chủ Nhật. */
export interface WeekRangeData {
  /** Nhãn khoảng thời gian hiển thị trên thanh điều hướng (ví dụ `'28/09/2026 - 04/10/2026'`). */
  label: string;
  /** Danh sách 7 cột ngày từ Thứ Hai (`T2`) đến Chủ Nhật (`CN`). */
  days: WeekDayHeader[];
  /** Đối tượng `Date` tương ứng ngày Thứ Hai đầu tuần. */
  monday: Date;
  /** Đối tượng `Date` tương ứng ngày Chủ Nhật cuối tuần. */
  sunday: Date;
  /** Ngày bắt đầu tuần định dạng ISO `YYYY-MM-DD`. */
  fromDateIso: string;
  /** Ngày kết thúc tuần định dạng ISO `YYYY-MM-DD`. */
  toDateIso: string;
}

/** Danh sách cố định 7 mã thứ trong tuần theo thứ tự Thứ Hai -> Chủ Nhật. */
const DAY_KEYS: DayOfWeekKey[] = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

/** Nhãn tiếng Việt tương ứng với từng mã thứ trong `DAY_KEYS`. */
const DAY_NAMES = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];

/**
 * Tính toán toàn bộ thông tin dải ngày của một tuần làm việc (Thứ Hai - Chủ Nhật)
 * dựa trên độ lệch tuần so với tuần hiện tại theo múi giờ Việt Nam (UTC+7).
 *
 * @param offsetWeeks Độ lệch tuần so với tuần hiện tại (`0` = tuần này, `-1` = tuần trước, `+1` = tuần sau).
 * @returns Đối tượng `WeekRangeData` chứa nhãn tuần, danh sách 7 ngày và mốc `fromDateIso`/`toDateIso`.
 */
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

/**
 * Định dạng ngày làm việc của một phân ca sang chuỗi `dd/MM/yyyy` theo chuẩn Việt Nam.
 * Ưu tiên đọc từ `workDate` (ISO), sau đó dự phòng qua `dateStr` (bổ sung năm hiện tại nếu thiếu),
 * và cuối cùng trả về mốc dự phòng `'16/10/2026'`.
 *
 * @param assignment Bản ghi phân ca cần định dạng ngày.
 * @returns Chuỗi ngày định dạng `dd/MM/yyyy`.
 */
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
