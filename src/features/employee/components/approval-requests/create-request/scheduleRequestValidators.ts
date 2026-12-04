/**
 * Các hàm thuần kiểm tra hợp lệ và tương thích loại phiếu yêu cầu ca làm việc:
 * - Ma trận tương thích loại đơn theo trạng thái ca và các đơn đang chờ / đã duyệt;
 * - Validate lý do giải trình, số phút OT, tệp ảnh minh chứng;
 * - Chuẩn hóa tiền tố ngày ISO và dựng payload gửi lên API tạo / cập nhật đơn.
 */
import {
  ScheduleRequestType,
  ScheduleApprovalStatus,
  LeaveType,
  type CreateScheduleApprovalRequestDto,
  type ScheduleApprovalRequestDto,
} from '../../../types/scheduleApprovalTypes';
import { formatLocalDateIso, getVietnamToday } from '../../../lib/vietnamTime';
import { safeFormatTime } from '../shared/approvalRequestMeta';

export interface ScheduleSelectionItem {
  id: string;
  workDate: string;
  shiftName: string;
  branchId: string;
  plannedStartTime?: string | null;
  plannedEndTime?: string | null;
  employeeId: string;
  status?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  checkInMethod?: string | null;
  checkOutMethod?: string | null;
}

export const MAX_EVIDENCE_IMAGES = 8;
export const MAX_EVIDENCE_FILE_SIZE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/jpg',
];

export function resolveIsoDatePrefix(workDate?: string | null): string {
  const raw = (workDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) {
    return raw.slice(0, 10);
  }
  const dmyFull = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmyFull) {
    return `${dmyFull[3]}-${dmyFull[2].padStart(2, '0')}-${dmyFull[1].padStart(2, '0')}`;
  }
  const dmyShort = raw.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (dmyShort) {
    const year = getVietnamToday().getFullYear();
    return `${year}-${dmyShort[2].padStart(2, '0')}-${dmyShort[1].padStart(2, '0')}`;
  }
  return formatLocalDateIso(getVietnamToday());
}

export function validateReason(reason: string): string | null {
  if (!reason.trim()) {
    return 'Vui lòng nhập lý do giải trình.';
  }
  if (reason.trim().length < 5) {
    return 'Lý do giải trình tối thiểu 5 ký tự.';
  }
  if (reason.length > 500) {
    return 'Lý do giải trình không vượt quá 500 ký tự.';
  }
  return null;
}

export function validateOvertimeMinutes(
  requestType: ScheduleRequestType,
  overtimeMinutes: number
): string | null {
  if (
    requestType === ScheduleRequestType.Overtime &&
    (overtimeMinutes < 15 || overtimeMinutes > 480)
  ) {
    return 'Số phút làm thêm giờ (OT) phải từ 15 đến 480 phút.';
  }
  return null;
}

export function validateEvidenceFiles(files: File[], currentCount: number): string | null {
  if (currentCount + files.length > MAX_EVIDENCE_IMAGES) {
    return `Tối đa chỉ được đính kèm ${MAX_EVIDENCE_IMAGES} ảnh.`;
  }
  for (const file of files) {
    if (!ALLOWED_EVIDENCE_MIME_TYPES.includes(file.type)) {
      return `Tệp "${file.name}" không hợp lệ. Chỉ chấp nhận tệp ảnh (.jpg, .jpeg, .png, .webp).`;
    }
    if (file.size > MAX_EVIDENCE_FILE_SIZE_BYTES) {
      return `Tệp "${file.name}" vượt quá dung lượng 5MB.`;
    }
  }
  return null;
}

/**
 * Trả về lý do disable một loại phiếu yêu cầu dựa trên trạng thái ca và các đơn đã gửi của ca đó.
 * Trả về `null` nếu loại phiếu hợp lệ để chọn.
 */
export function getOptionDisabledReason(params: {
  optType: ScheduleRequestType;
  selectedSchedule: ScheduleSelectionItem | null;
  existingRequests: ScheduleApprovalRequestDto[];
  editRequest?: ScheduleApprovalRequestDto | null;
}): string | null {
  const { optType, selectedSchedule, existingRequests, editRequest } = params;

  if (editRequest) {
    return optType !== editRequest.requestType ? 'Không thể đổi loại phiếu khi chỉnh sửa' : null;
  }
  if (!selectedSchedule) return null;

  const pendingRequests = existingRequests.filter(
    (r) => r.status === ScheduleApprovalStatus.Pending
  );
  const approvedRequests = existingRequests.filter(
    (r) => r.status === ScheduleApprovalStatus.Approved
  );

  if (pendingRequests.some((r) => r.requestType === optType)) {
    return 'Đã có đơn cùng loại đang chờ duyệt';
  }

  if (selectedSchedule.status === 'Cancelled') {
    return 'Ca làm việc đã bị hủy';
  }

  const hasActiveLeave =
    selectedSchedule.status === 'OnLeave' ||
    pendingRequests.some((r) => r.requestType === ScheduleRequestType.LeaveRequest) ||
    approvedRequests.some((r) => r.requestType === ScheduleRequestType.LeaveRequest);
  if (hasActiveLeave) {
    return 'Ca đã có đơn xin nghỉ';
  }

  const hasPendingShiftSwap = pendingRequests.some(
    (r) => r.requestType === ScheduleRequestType.ShiftSwap
  );
  if (hasPendingShiftSwap && optType !== ScheduleRequestType.ShiftSwap) {
    return 'Ca đang có đơn đổi ca chờ duyệt';
  }

  if (optType === ScheduleRequestType.LeaveRequest) {
    if (
      selectedSchedule.status === 'Completed' ||
      selectedSchedule.status === 'InProgress' ||
      Boolean(selectedSchedule.checkInTime)
    ) {
      return 'Ca đã chấm công hoặc đã kết thúc';
    }
    if (pendingRequests.some((r) => r.requestType !== ScheduleRequestType.LeaveRequest)) {
      return 'Ca đang có đơn OT, đổi ca hoặc sự cố chờ duyệt';
    }
  }

  if (optType === ScheduleRequestType.ShiftSwap) {
    if (
      selectedSchedule.status === 'Completed' ||
      selectedSchedule.status === 'InProgress' ||
      Boolean(selectedSchedule.checkInTime)
    ) {
      return 'Ca đã bắt đầu hoặc đã chấm công';
    }
    if (pendingRequests.some((r) => r.requestType !== ScheduleRequestType.ShiftSwap)) {
      return 'Ca đang có đơn khác chờ duyệt';
    }
  }

  if (optType === ScheduleRequestType.CheckInIncident) {
    if (approvedRequests.some((r) => r.requestType === ScheduleRequestType.CheckInIncident)) {
      return 'Sự cố Check-in đã được duyệt';
    }
  }

  if (optType === ScheduleRequestType.CheckOutIncident) {
    if (approvedRequests.some((r) => r.requestType === ScheduleRequestType.CheckOutIncident)) {
      return 'Sự cố Check-out đã được duyệt';
    }
  }

  return null;
}

export function buildScheduleRequestPayload(params: {
  requestType: ScheduleRequestType;
  reason: string;
  evidenceImageUrls: string[];
  leaveType: LeaveType;
  isPaidLeaveRequested: boolean;
  selectedSchedule: ScheduleSelectionItem;
  checkInTime: string;
  checkOutTime: string;
  overtimeMinutes: number;
}): CreateScheduleApprovalRequestDto {
  const {
    requestType,
    reason,
    evidenceImageUrls,
    leaveType,
    isPaidLeaveRequested,
    selectedSchedule,
    checkInTime,
    checkOutTime,
    overtimeMinutes,
  } = params;

  const payload: CreateScheduleApprovalRequestDto = {
    requestType,
    reason: reason.trim(),
    evidenceImageUrls: evidenceImageUrls.length > 0 ? evidenceImageUrls : null,
  };

  if (requestType === ScheduleRequestType.LeaveRequest) {
    payload.leaveType = leaveType;
    payload.isPaidLeaveRequested = isPaidLeaveRequested;
  } else if (requestType === ScheduleRequestType.CheckInIncident) {
    const datePrefix = resolveIsoDatePrefix(selectedSchedule.workDate);
    payload.requestedCheckInTime = `${datePrefix}T${safeFormatTime(checkInTime, '08:00')}:00`;
  } else if (requestType === ScheduleRequestType.CheckOutIncident) {
    const datePrefix = resolveIsoDatePrefix(selectedSchedule.workDate);
    payload.requestedCheckOutTime = `${datePrefix}T${safeFormatTime(checkOutTime, '17:00')}:00`;
  } else if (requestType === ScheduleRequestType.Overtime) {
    payload.requestedOvertimeMinutes = overtimeMinutes;
  }

  return payload;
}
