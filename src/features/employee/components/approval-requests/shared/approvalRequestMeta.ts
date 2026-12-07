/**
 * Hằng số hiển thị (nhãn loại đơn, mô tả, icon, cấu hình badge trạng thái),
 * hàm định dạng ngày/giờ và hàm validate phản hồi duyệt/từ chối dùng chung cho toàn cụm
 * Quản lý Yêu cầu Phê duyệt Ca & Chấm công.
 */
import {
  Clock,
  ArrowRightLeft,
  CalendarOff,
  LogIn,
  LogOut,
  type LucideIcon,
} from 'lucide-react';
import {
  ScheduleRequestType,
  ScheduleRequestTypeLabels,
  ScheduleApprovalStatus,
} from '../../../types/scheduleApprovalTypes';

export interface RequestOptionMeta {
  type: ScheduleRequestType;
  icon: LucideIcon;
  title: string;
  desc: string;
}

export const SCHEDULE_REQUEST_OPTIONS: RequestOptionMeta[] = [
  {
    type: ScheduleRequestType.CheckInIncident,
    icon: LogIn,
    title: ScheduleRequestTypeLabels[ScheduleRequestType.CheckInIncident],
    desc: 'Gửi giờ vào ca để bắt đầu làm việc & mở ca POS',
  },
  {
    type: ScheduleRequestType.CheckOutIncident,
    icon: LogOut,
    title: ScheduleRequestTypeLabels[ScheduleRequestType.CheckOutIncident],
    desc: 'Gửi giờ ra ca sau khi chốt ca POS để chốt công',
  },
  {
    type: ScheduleRequestType.LeaveRequest,
    icon: CalendarOff,
    title: ScheduleRequestTypeLabels[ScheduleRequestType.LeaveRequest],
    desc: 'Nghỉ ốm, việc riêng, phép năm',
  },
  {
    type: ScheduleRequestType.ShiftSwap,
    icon: ArrowRightLeft,
    title: ScheduleRequestTypeLabels[ScheduleRequestType.ShiftSwap],
    desc: 'Nhờ làm thay hoặc đổi ca',
  },
  {
    type: ScheduleRequestType.Overtime,
    icon: Clock,
    title: ScheduleRequestTypeLabels[ScheduleRequestType.Overtime],
    desc: 'Đăng ký làm thêm ngoài giờ (OT)',
  },
];

export interface ApprovalStatusMeta {
  label: string;
  pillClass: string;
  bg: string;
  border: string;
  color: string;
}

export const APPROVAL_STATUS_META: Record<ScheduleApprovalStatus, ApprovalStatusMeta> = {
  [ScheduleApprovalStatus.None]: {
    label: 'Chưa có',
    pillClass: '',
    bg: '#F1F5F9',
    border: '#CBD5E1',
    color: '#64748B',
  },
  [ScheduleApprovalStatus.Pending]: {
    label: 'Chờ duyệt',
    pillClass: 'warning',
    bg: '#FFFBEB',
    border: '#FDE68A',
    color: '#D97706',
  },
  [ScheduleApprovalStatus.Approved]: {
    label: 'Đã duyệt',
    pillClass: 'active',
    bg: '#F0FDF4',
    border: '#BBF7D0',
    color: '#16A34A',
  },
  [ScheduleApprovalStatus.Rejected]: {
    label: 'Đã từ chối',
    pillClass: 'danger',
    bg: '#FEF2F2',
    border: '#FECACA',
    color: '#DC2626',
  },
  [ScheduleApprovalStatus.Cancelled]: {
    label: 'Đã hủy',
    pillClass: 'inactive',
    bg: '#F1F5F9',
    border: '#CBD5E1',
    color: '#64748B',
  },
};

/** Lấy metadata hiển thị (nhãn, class, màu nền/viền/chữ) theo trạng thái phê duyệt, có giá trị mặc định dự phòng. */
export function getApprovalStatusMeta(status: ScheduleApprovalStatus): ApprovalStatusMeta {
  return (
    APPROVAL_STATUS_META[status] || {
      label: String(status),
      pillClass: '',
      bg: '#F1F5F9',
      border: '#CBD5E1',
      color: '#64748B',
    }
  );
}

/** Định dạng ngày `YYYY-MM-DD` sang `Thứ X, dd/MM/yyyy` */
export function formatDateVn(dateStr?: string | null): string {
  if (!dateStr) return '';
  try {
    const raw = dateStr.slice(0, 10);
    const [y, m, d] = raw.split('-').map(Number);
    if (!y || !m || !d) return dateStr;
    const dateObj = new Date(y, m - 1, d);
    const dayNames = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${dayNames[dateObj.getDay()]}, ${pad(d)}/${pad(m)}/${y}`;
  } catch {
    return dateStr;
  }
}

/** Cắt an toàn chuỗi giờ `HH:mm:ss` sang `HH:mm` */
export function safeFormatTime(timeStr?: string | null, fallback = '00:00'): string {
  if (!timeStr) return fallback;
  return timeStr.length >= 5 ? timeStr.substring(0, 5) : timeStr;
}

/**
 * Định dạng chuỗi datetime giờ Việt Nam (UTC+7) do Backend trả về sang `HH:mm dd/MM/yyyy`.
 * Frontend chỉ hiển thị nguyên bản theo response của Backend, không tự cộng/trừ múi giờ.
 */
export function formatDateTimeUtcToLocal(dateStr?: string | null): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (match) {
    const [, yyyy, mm, dd, hh, min] = match;
    return `${hh}:${min} ${dd}/${mm}/${yyyy}`;
  }
  return trimmed;
}

/** Kiểm tra dữ liệu phản hồi khi quản lý xác nhận Duyệt / Từ chối phiếu yêu cầu */
export function validateReviewInput(params: {
  isApprove: boolean;
  requestType: ScheduleRequestType;
  reviewNote: string;
  approvedMinutes: number;
}): { title: string; message: string } | null {
  const { isApprove, requestType, reviewNote, approvedMinutes } = params;
  const trimmedNote = reviewNote.trim();

  if (!isApprove && !trimmedNote) {
    return {
      title: 'Thiếu lý do từ chối',
      message: 'Vui lòng nhập lý do từ chối yêu cầu.',
    };
  }
  if (trimmedNote.length > 500) {
    return {
      title: 'Quá giới hạn ký tự',
      message: 'Ghi chú phản hồi không được vượt quá 500 ký tự.',
    };
  }
  if (
    isApprove &&
    requestType === ScheduleRequestType.Overtime &&
    (!Number.isFinite(approvedMinutes) || approvedMinutes < 0 || approvedMinutes > 480)
  ) {
    return {
      title: 'Số phút OT không hợp lệ',
      message: 'Số phút OT phê duyệt phải từ 0 đến 480 phút.',
    };
  }
  return null;
}
