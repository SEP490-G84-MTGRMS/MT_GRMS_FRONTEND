/**
 * Các hàm tiện ích thuần và hàm validate cho modal chi tiết & chấm công thủ công (`AttendanceDetailModal`):
 * nhận diện chế độ chấm công (`working`/`paid_leave`/`unpaid_leave`), trích xuất giờ `HH:mm` theo UTC+7,
 * kiểm tra điều kiện lưu giờ vào/ra và lý do hủy chấm công FaceID.
 */
import type { AttendanceRecord } from '../../../types';
import type { ScheduleResponse } from '../../../api/scheduleApi';

export type AttendanceModeType = 'working' | 'paid_leave' | 'unpaid_leave';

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

export function validateResetAttendanceReason(
  reason: string,
  isFaceIdAttendance: boolean
): string | null {
  const trimmed = reason.trim();
  if (isFaceIdAttendance && !trimmed) {
    return 'Ca làm việc đã chấm công bằng FaceID. Vui lòng nhập lý do hủy chấm công.';
  }
  if (trimmed.length > 255) {
    return 'Lý do hủy chấm công tối đa 255 ký tự.';
  }
  return null;
}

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
