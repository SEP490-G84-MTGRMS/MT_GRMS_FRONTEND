export const ScheduleRequestType = {
  Overtime: 'Overtime',
  CheckInIncident: 'CheckInIncident',
  CheckOutIncident: 'CheckOutIncident',
} as const;
export type ScheduleRequestType = (typeof ScheduleRequestType)[keyof typeof ScheduleRequestType];

export const ScheduleApprovalStatus = {
  None: 'None',
  Pending: 'Pending',
  Approved: 'Approved',
  Rejected: 'Rejected',
  Cancelled: 'Cancelled',
} as const;
export type ScheduleApprovalStatus = (typeof ScheduleApprovalStatus)[keyof typeof ScheduleApprovalStatus];

export const ScheduleRequestTypeLabels: Record<ScheduleRequestType, string> = {
  [ScheduleRequestType.Overtime]: 'Làm thêm giờ (OT)',
  [ScheduleRequestType.CheckInIncident]: 'Yêu cầu Check-in (Vào ca)',
  [ScheduleRequestType.CheckOutIncident]: 'Yêu cầu Check-out (Ra ca)',
};

// ─── DTO giao tiếp API Đơn yêu cầu & Phê duyệt Lịch làm việc ───

/** Dữ liệu gửi lên khi nhân viên tạo mới đơn đăng ký OT hoặc báo sự cố chấm công */

export interface CreateScheduleApprovalRequestDto {
  requestType: ScheduleRequestType;
  reason: string;
  evidenceImageUrls?: string[] | null;
  scheduleId?: string | null;
  requestedCheckInTime?: string | null;
  requestedCheckOutTime?: string | null;
  requestedOvertimeMinutes?: number | null;
}

export interface ReviewScheduleApprovalRequestDto {
  isApproved: boolean;
  reviewNote?: string | null;
  approvedCheckInTime?: string | null;
  approvedCheckOutTime?: string | null;
  approvedOvertimeMinutes?: number | null;
}

/** Thông tin chi tiết một đơn yêu cầu liên quan đến lịch làm việc / chấm công */
export interface ScheduleApprovalRequestDto {
  id: string;
  scheduleId: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  branchId: string;
  branchName?: string | null;
  requestType: ScheduleRequestType;
  status: ScheduleApprovalStatus;
  reason: string;
  evidenceImageUrls: string[];
  requestedCheckInTime?: string | null;
  requestedCheckOutTime?: string | null;
  approvedCheckInTime?: string | null;
  approvedCheckOutTime?: string | null;
  requestedOvertimeMinutes?: number | null;
  approvedOvertimeMinutes?: number | null;
  reviewNote?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  workDate: string;
  shiftName: string;
  plannedStartTime: string;
  plannedEndTime: string;
}

/** Danh sách và tổng số đơn yêu cầu đang chờ quản lý phê duyệt */
export interface PendingApprovalRequestsResponse {
  total: number;
  items: ScheduleApprovalRequestDto[];
}
