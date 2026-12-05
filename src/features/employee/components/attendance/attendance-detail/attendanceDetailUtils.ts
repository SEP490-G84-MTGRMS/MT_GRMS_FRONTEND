/**
 * Các hàm tiện ích thuần và hàm validate cho modal chi tiết & chấm công thủ công (`AttendanceDetailModal`):
 * - Nhận diện chế độ chấm công (`working` / `paid_leave` / `unpaid_leave`).
 * - Trích xuất giờ `HH:mm` từ chuỗi ISO hoặc chuỗi giờ.
 * - Kiểm tra hợp lệ đầu vào khi chấm công thủ công và lý do hủy chấm công.
 * - Sinh cấu hình badge trạng thái hiển thị cho Nhân viên và Chủ cửa hàng / Quản lý.
 */
import type { AttendanceRecord, ScheduleAdjustmentItem } from '../../../types';
import type { ScheduleResponse } from '../../../api/scheduleApi';

/** Các gợi ý loại phạt vi phạm phổ biến */
export const PENALTY_PRESET_OPTIONS = [
  'Đi muộn',
  'Về sớm',
  'Nghỉ không phép',
  'Làm hỏng / vỡ đồ',
  'Vi phạm nội quy',
] as const;

/** Các gợi ý loại thưởng phổ biến */
export const BONUS_PRESET_OPTIONS = [
  'Thưởng doanh thu',
  'Thưởng chuyên cần',
  'Thưởng hiệu suất',
  'Thưởng bán hàng',
] as const;

/**
 * Chuẩn hóa loại điều chỉnh ca làm việc (`'Bonus' | 'Penalty'` hoặc enum số `1 | 2`).
 */
export function normalizeScheduleAdjustmentType(
  raw?: string | number | null
): 'Bonus' | 'Penalty' | null {
  if (raw === 1 || raw === '1') return 'Bonus';
  if (raw === 2 || raw === '2') return 'Penalty';
  if (typeof raw === 'string') {
    const normalized = raw.trim().toLowerCase();
    if (normalized === 'bonus') return 'Bonus';
    if (normalized === 'penalty') return 'Penalty';
  }
  return null;
}

/**
 * Phân tích chuỗi JSON `adjustmentsJson` từ API thành danh sách `ScheduleAdjustmentItem[]`.
 * Hỗ trợ cả `type: 'Bonus' | 'Penalty'` lẫn enum số `1 | 2` và tên trường camelCase / PascalCase.
 */
export function parseScheduleAdjustments(json?: string | null): ScheduleAdjustmentItem[] {
  if (!json || !json.trim()) return [];
  try {
    const parsed: unknown = JSON.parse(json);
    if (!Array.isArray(parsed)) return [];
    const items: ScheduleAdjustmentItem[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const type = normalizeScheduleAdjustmentType(
        (obj.type ?? obj.Type) as string | number | null | undefined
      );
      if (!type) continue;
      const rawName = obj.name ?? obj.Name;
      const name = typeof rawName === 'string' ? rawName.trim() : '';
      if (!name) continue;
      const rawCount = Number(obj.count ?? obj.Count);
      const count = Number.isFinite(rawCount) && rawCount >= 1 ? Math.floor(rawCount) : 1;
      const rawUnit = Number(obj.unitAmount ?? obj.UnitAmount);
      const unitAmount = Number.isFinite(rawUnit) && rawUnit >= 0 ? rawUnit : 0;
      const rawTotal = Number(obj.totalAmount ?? obj.TotalAmount);
      const totalAmount =
        Number.isFinite(rawTotal) && rawTotal >= 0 ? rawTotal : count * unitAmount;
      items.push({ type, name, count, unitAmount, totalAmount });
    }
    return items;
  } catch {
    return [];
  }
}

/**
 * Ba chế độ chấm công thủ công hỗ trợ trong modal chi tiết:
 * - `'working'`: Đi làm thực tế (có giờ vào/ra).
 * - `'paid_leave'`: Nghỉ phép hưởng lương (tính đủ giờ công định mức, không cần giờ vào/ra).
 * - `'unpaid_leave'`: Nghỉ không lương (0 giờ công, hủy ca).
 */
export type AttendanceModeType = 'working' | 'paid_leave' | 'unpaid_leave';

/**
 * Nhận diện chế độ chấm công hiện tại của ca làm việc dựa trên loại duyệt, phương thức check-in và trạng thái ca.
 *
 * @param approvalType Loại duyệt/phép của ca từ backend (VD: `'PAID_LEAVE'`, `'UNPAID_LEAVE'`, `'OVERTIME'`).
 * @param checkInMethod Phương thức chấm công vào ca (VD: `'MANUAL'`, `'INCIDENT_PENDING'`, `'INCIDENT_EXPLAINED'`, `'MANUAL_PAID_LEAVE'`, `'MANUAL_UNPAID_LEAVE'`).
 * @param status Trạng thái tổng thể của lịch làm việc (VD: `'Scheduled'`, `'InProgress'`, `'Completed'`, `'Cancelled'`).
 * @returns Chế độ chấm công tương ứng (`'paid_leave'`, `'unpaid_leave'` hoặc mặc định `'working'`).
 */
export function detectAttendanceType(
  approvalType?: string | null,
  checkInMethod?: string | null,
  status?: string | null
): AttendanceModeType {
  if (approvalType === 'PAID_LEAVE' || checkInMethod === 'MANUAL_PAID_LEAVE') {
    return 'paid_leave';
  }
  if (
    approvalType === 'UNPAID_LEAVE' ||
    checkInMethod === 'MANUAL_UNPAID_LEAVE' ||
    status === 'Cancelled'
  ) {
    return 'unpaid_leave';
  }
  return 'working';
}

/**
 * Trích xuất chuỗi thời gian chuẩn định dạng `HH:mm` từ chuỗi ISO DateTime hoặc chuỗi giờ `HH:mm:ss` / `H:m`.
 *
 * @param t Chuỗi thời gian đầu vào (có thể chứa ngày phân tách bởi `'T'` hoặc khoảng trắng, hoặc chỉ có giờ).
 * @returns Chuỗi `HH:mm` đã đệm số 0 (ví dụ `'08:05'`), hoặc chuỗi rỗng `''` nếu không có dữ liệu.
 */
export function extractHHmm(t?: string | null): string {
  if (!t) return '';
  if (t.includes('T') || t.includes(' ')) {
    const timePart = t.includes('T') ? t.split('T')[1] : t.split(' ')[1];
    if (timePart) {
      const parts = timePart.split(':');
      if (parts.length >= 2) {
        return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
      }
    }
  }
  const parts = t.trim().split(':');
  if (parts.length >= 2) {
    return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
  }
  return t.substring(0, 5);
}

/**
 * Kiểm tra hợp lệ dữ liệu đầu vào trước khi gửi yêu cầu lưu chấm công thủ công lên máy chủ.
 * - Kiểm tra độ dài ghi chú tối đa 255 ký tự.
 * - Nếu chế độ là `'working'`, yêu cầu đã nhập giờ tương ứng khi ô tích Vào / Ra đang bật.
 *
 * @param attendanceType Chế độ chấm công đang chọn.
 * @param hasCheckIn Cờ đánh dấu có ghi nhận giờ vào ca hay không.
 * @param checkInTime Giá trị giờ vào ca (`HH:mm`).
 * @param hasCheckOut Cờ đánh dấu có ghi nhận giờ ra ca hay không.
 * @param checkOutTime Giá trị giờ ra ca (`HH:mm`).
 * @param note Ghi chú hoặc lý do điều chỉnh chấm công (mặc định chuỗi rỗng).
 * @returns Đối tượng `{ title, message }` mô tả lỗi nếu không hợp lệ, hoặc `null` nếu hợp lệ.
 */
export function validateManualAttendanceInputs(
  attendanceType: AttendanceModeType,
  hasCheckIn: boolean,
  checkInTime: string,
  hasCheckOut: boolean,
  checkOutTime: string,
  note: string = ''
): { title: string; message: string } | null {
  if (note.trim().length > 255) {
    return {
      title: 'Ghi chú quá dài',
      message: 'Ghi chú điều chỉnh chấm công tối đa 255 ký tự.',
    };
  }

  if (attendanceType !== 'working') return null;

  if (hasCheckIn && !checkInTime) {
    return {
      title: 'Thiếu giờ vào ca',
      message: 'Vui lòng nhập giờ vào ca (Vào) hoặc bỏ chọn tích giờ vào ca.',
    };
  }
  if (hasCheckOut && !checkOutTime) {
    return {
      title: 'Thiếu giờ ra ca',
      message: 'Vui lòng nhập giờ ra ca (Ra) hoặc bỏ chọn tích giờ ra ca.',
    };
  }
  return null;
}

/**
 * Kiểm tra hợp lệ lý do hủy kết quả chấm công (Reset).
 * - Giới hạn độ dài lý do tối đa 255 ký tự.
 *
 * @param reason Chuỗi lý do do quản lý nhập.
 * @returns Thông báo lỗi tiếng Việt nếu không hợp lệ, hoặc `null` nếu hợp lệ.
 */
export function validateResetAttendanceReason(reason: string): string | null {
  const trimmed = reason.trim();
  if (trimmed.length > 255) {
    return 'Lý do hủy chấm công tối đa 255 ký tự.';
  }
  return null;
}

/**
 * Tính toán nhãn và bảng màu badge trạng thái chấm công hiển thị ở tiêu đề modal xem chi tiết của Nhân viên.
 * Ưu tiên lần lượt: Nghỉ phép hưởng lương -> Nghỉ không lương -> Vắng mặt -> Đang làm việc -> Đi muộn -> Về sớm -> Đúng giờ -> Đã check-in -> Chưa vào ca.
 *
 * @param params Tập thông số tổng hợp từ `ScheduleResponse` và `AttendanceRecord`.
 * @param params.approvalType Loại duyệt của ca (nếu có).
 * @param params.checkInMethod Phương thức chấm công vào ca (nếu có).
 * @param params.statusStr Chuỗi trạng thái đã chuẩn hóa về chữ thường.
 * @param params.lateMins Số phút đi muộn thực tế.
 * @param params.earlyMins Số phút về sớm thực tế.
 * @param params.actualIn Giờ vào ca thực tế (`HH:mm`) hoặc `null`.
 * @param params.actualOut Giờ ra ca thực tế (`HH:mm`) hoặc `null`.
 * @returns Đối tượng `{ label, bg, color, border }` dùng trực tiếp cho badge trạng thái.
 */
export function getStaffAttendanceBadge(params: {
  approvalType?: string | null;
  checkInMethod?: string | null;
  statusStr: string;
  lateMins: number;
  earlyMins: number;
  actualIn: string | null;
  actualOut: string | null;
}): { label: string; bg: string; color: string; border: string } {
  const { approvalType, checkInMethod, statusStr, lateMins, earlyMins, actualIn, actualOut } = params;
  if (approvalType === 'PAID_LEAVE' || checkInMethod === 'MANUAL_PAID_LEAVE') {
    return { label: 'Nghỉ phép hưởng lương', bg: '#EFF6FF', color: '#2563EB', border: '#BFDBFE' };
  }
  if (approvalType === 'UNPAID_LEAVE' || checkInMethod === 'MANUAL_UNPAID_LEAVE') {
    return { label: 'Nghỉ không lương', bg: '#FEF2F2', color: '#DC2626', border: '#FECACA' };
  }
  if (statusStr === 'cancelled' || statusStr === 'absent') {
    return { label: 'Vắng mặt', bg: '#FEF2F2', color: '#DC2626', border: '#FECACA' };
  }
  if (statusStr === 'inprogress') {
    return { label: 'Đang làm việc', bg: '#ECFDF5', color: '#059669', border: '#A7F3D0' };
  }
  if (lateMins > 0) {
    return { label: `Đi muộn ${lateMins}p`, bg: '#FFFBEB', color: '#D97706', border: '#FDE68A' };
  }
  if (earlyMins > 0) {
    return { label: `Về sớm ${earlyMins}p`, bg: '#FFFBEB', color: '#B45309', border: '#FDE68A' };
  }
  if (actualIn && actualOut) {
    return { label: 'Đúng giờ', bg: '#ECFDF5', color: '#059669', border: '#A7F3D0' };
  }
  if (actualIn) {
    return { label: 'Đã check-in', bg: '#EFF6FF', color: '#2563EB', border: '#BFDBFE' };
  }
  return { label: 'Chưa vào ca', bg: '#F1F5F9', color: '#64748B', border: '#CBD5E1' };
}

/**
 * Sinh nhãn tóm tắt trạng thái `[...]` và màu chữ hiển thị trên thanh tiêu đề modal của Chủ cửa hàng / Quản lý.
 * Ưu tiên kiểm tra chế độ nghỉ phép (có lương / không lương) trước khi đối chiếu trạng thái `record.status`.
 *
 * @param record Bản ghi chấm công từ danh sách bảng chấm công.
 * @param scheduleDetail Chi tiết lịch làm việc tải mới nhất từ API (hoặc `null` khi chưa tải xong).
 * @returns Đối tượng `{ text, color }` biểu diễn văn bản và mã màu trạng thái.
 */
export function getOwnerStatusMeta(
  record: AttendanceRecord,
  scheduleDetail: ScheduleResponse | null
): { text: string; color: string } {
  const effectiveType = detectAttendanceType(
    scheduleDetail?.approvalType || record.approvalType,
    scheduleDetail?.checkInMethod || record.checkInMethod,
    scheduleDetail?.status
  );
  if (effectiveType === 'paid_leave') {
    return { text: '[Nghỉ phép hưởng lương]', color: '#2563EB' };
  }
  if (effectiveType === 'unpaid_leave') {
    return { text: '[Nghỉ không lương]', color: '#DC2626' };
  }
  switch (record.status) {
    case 'ontime':
      return { text: '[Đúng giờ]', color: '#059669' };
    case 'late':
      return {
        text: `[Đi muộn ${record.lateMinutes ? `${record.lateMinutes}p` : ''}]`,
        color: '#D97706',
      };
    case 'early':
      return { text: '[Về sớm]', color: '#B45309' };
    case 'absent':
      return { text: '[Vắng mặt]', color: '#DC2626' };
    default:
      return { text: '[Chưa chấm công]', color: '#D97706' };
  }
}
