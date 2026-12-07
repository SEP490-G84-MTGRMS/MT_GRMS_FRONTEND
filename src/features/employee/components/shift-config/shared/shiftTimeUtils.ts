/**
 * Các hàm tiện ích thuần về khung giờ ca làm việc và kiểm tra giao nhau chi nhánh.
 * Dùng chung cho ShiftConfigPage, ShiftConfigTable, ShiftConfigModal và shiftConfigValidators.
 */
import type { ShiftConfigDto } from '../../../api/shiftConfigApi';

export interface ShiftDurationInfo {
  hours: number;
  text: string;
  isNextDay: boolean;
}

/**
 * Chuẩn hóa chuỗi giờ từ Backend (`HH:mm:ss` hoặc `HH:mm`) về dạng hiển thị `HH:mm`.
 */
export function formatTimeHHmm(timeStr?: string | null, fallback = '--:--'): string {
  if (!timeStr) return fallback;
  return timeStr.slice(0, 5);
}

/**
 * Chuẩn hóa chuỗi giờ `HH:mm` sang định dạng `HH:mm:ss` khi gửi payload lên Backend.
 */
export function toTimeSpanString(timeStr: string): string {
  return timeStr.length === 5 ? `${timeStr}:00` : timeStr;
}

/**
 * Tính thời lượng ca làm việc (giờ) và cờ qua đêm (`endTime < startTime`).
 */
export function calculateShiftDuration(start: string, end: string): ShiftDurationInfo {
  try {
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) {
      return { hours: 4, text: '4h', isNextDay: false };
    }
    const startMinutes = sh * 60 + sm;
    const endMinutes = eh * 60 + em;
    let diffMinutes = endMinutes - startMinutes;
    const isNextDay = diffMinutes < 0;
    if (isNextDay) {
      diffMinutes += 24 * 60;
    }
    const hours = Math.round((diffMinutes / 60) * 100) / 100;
    return { hours, text: `${hours}h`, isNextDay };
  } catch {
    return { hours: 4, text: '4h', isNextDay: false };
  }
}

/**
 * Kiểm tra xem một ca đã tồn tại có dùng chung ít nhất một chi nhánh với danh sách đang chọn hay không.
 */
export function hasBranchOverlap(shift: ShiftConfigDto, selectedBranchIds: string[]): boolean {
  if (selectedBranchIds.length === 0) return true;
  const shiftBranches =
    shift.branchIds && shift.branchIds.length > 0
      ? shift.branchIds
      : shift.branchId
        ? [shift.branchId]
        : [];
  if (shiftBranches.length === 0) return true;
  return shiftBranches.some((branchId) => selectedBranchIds.includes(branchId));
}
