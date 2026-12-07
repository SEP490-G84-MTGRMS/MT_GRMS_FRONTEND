// ─── DTO giao tiếp API Cấu hình Ca & Phân lịch Làm việc ───
import type { ScheduleApprovalStatus } from './scheduleApprovalTypes';

/** Trạng thái vòng đời của một ca làm việc được phân công */
export const ScheduleStatus = {
  Draft: 'Draft',
  Scheduled: 'Scheduled',
  Published: 'Published',
  InProgress: 'InProgress',
  Completed: 'Completed',
  Cancelled: 'Cancelled',
  OnLeave: 'OnLeave',
} as const;
export type ScheduleStatus = (typeof ScheduleStatus)[keyof typeof ScheduleStatus];

/** Bộ lọc tìm kiếm, lọc theo chi nhánh/trạng thái và phân trang danh sách ca mẫu */
export interface ShiftConfigQueryFilter {
  keyword?: string;
  branchId?: string;
  branchIds?: string[];
  isActive?: boolean;
  page?: number;
  pageSize?: number;
}

/** Dữ liệu gửi lên khi tạo mới cấu hình ca làm việc mẫu */
export interface CreateShiftConfigRequest {
  shiftName: string;
  startTime: string; // TimeSpan "HH:mm:ss"
  endTime: string; // TimeSpan "HH:mm:ss"
  branchIds?: string[] | null;
  branchId?: string | null;
  shiftCode?: string | null;
  durationHours?: number | null;
  isCheckInNextDay?: boolean | null;
  description?: string | null;
  isActive?: boolean;
}

/** Alias tương thích ngược với shiftConfigApi.ts */
export type CreateShiftConfigPayload = CreateShiftConfigRequest;

/** Dữ liệu gửi lên khi cập nhật cấu hình ca làm việc mẫu */
export interface UpdateShiftConfigRequest {
  shiftName: string;
  startTime: string; // TimeSpan "HH:mm:ss"
  endTime: string; // TimeSpan "HH:mm:ss"
  branchIds?: string[] | null;
  branchId?: string | null;
  shiftCode?: string | null;
  durationHours?: number | null;
  isCheckInNextDay?: boolean | null;
  description?: string | null;
  isActive?: boolean;
}

/** Alias tương thích ngược với shiftConfigApi.ts */
export type UpdateShiftConfigPayload = UpdateShiftConfigRequest;

/** Dữ liệu gửi lên khi bật hoặc tắt trạng thái hoạt động của ca mẫu */
export interface UpdateShiftConfigStatusRequest {
  isActive: boolean;
}

/** Thông tin chi tiết một cấu hình ca làm việc mẫu trả về từ API */
export interface ShiftConfigResponse {
  id: string;
  branchId: string;
  branchIds: string[];
  shiftCode: string;
  shiftName: string;
  startTime: string; // TimeSpan "HH:mm:ss"
  endTime: string; // TimeSpan "HH:mm:ss"
  durationHours: number;
  isCheckInNextDay: boolean;
  description?: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string | null;
  branchName?: string | null;
  branchNames?: string[] | null;
}

/** Alias tương thích ngược với shiftConfigApi.ts */
export type ShiftConfigDto = ShiftConfigResponse;

/** Bộ lọc tra cứu danh sách lịch làm việc theo chi nhánh, nhân viên, dải ngày và trạng thái */
export interface ScheduleQueryFilter {
  branchId?: string;
  employeeId?: string;
  fromDate?: string; // "YYYY-MM-DD"
  toDate?: string; // "YYYY-MM-DD"
  status?: ScheduleStatus;
  keyword?: string;
  page?: number;
  pageSize?: number;
}

/** Dữ liệu gửi lên khi phân một ca làm việc đơn lẻ cho nhân viên */
export interface CreateScheduleItemRequest {
  employeeId: string;
  branchId: string;
  workDate: string; // "YYYY-MM-DD"
  shiftConfigId?: string | null;
  shiftCode?: string | null;
  shiftName?: string | null;
  plannedStartTime?: string | null; // TimeSpan "HH:mm:ss"
  plannedEndTime?: string | null; // TimeSpan "HH:mm:ss"
  durationHours?: number | null;
  isCheckInNextDay?: boolean | null;
  isOvertimeShift?: boolean;
}

/** Alias tương thích ngược với scheduleApi.ts */
export type CreateScheduleItemPayload = CreateScheduleItemRequest;

/** Dữ liệu gửi lên khi cập nhật thông tin một ca làm việc đã phân công */
export interface UpdateScheduleRequest {
  employeeId?: string | null;
  branchId?: string | null;
  workDate?: string | null;
  shiftConfigId?: string | null;
  shiftCode?: string | null;
  shiftName?: string | null;
  plannedStartTime?: string | null; // TimeSpan "HH:mm:ss"
  plannedEndTime?: string | null; // TimeSpan "HH:mm:ss"
  durationHours?: number | null;
  isCheckInNextDay?: boolean | null;
  status?: ScheduleStatus | null;
}

/** Alias tương thích ngược với scheduleApi.ts */
export type UpdateSchedulePayload = UpdateScheduleRequest;

/** Dữ liệu gửi lên khi phân ca làm việc hàng loạt theo danh sách */
export interface BatchCreateScheduleRequest {
  branchId: string;
  schedules: CreateScheduleItemRequest[];
  hasEndDate?: boolean | null;
  endDate?: string | null; // "YYYY-MM-DD"
}

/** Alias tương thích ngược với scheduleApi.ts */
export type BatchCreateSchedulePayload = BatchCreateScheduleRequest;

/** Dữ liệu gửi lên khi đặt lịch lặp lại hàng tuần cho nhân viên đến ngày kết thúc chỉ định */
export interface CreateRecurringScheduleRequest {
  employeeId: string;
  branchId: string;
  startDate: string; // "YYYY-MM-DD"
  hasEndDate?: boolean;
  endDate: string; // "YYYY-MM-DD" (bắt buộc và >= startDate)
  repeatDays?: string[] | null;
  additionalEmployeeIds?: string[] | null;
  shiftConfigId?: string | null;
  shiftCode?: string | null;
  shiftName?: string | null;
  plannedStartTime?: string | null; // TimeSpan "HH:mm:ss"
  plannedEndTime?: string | null; // TimeSpan "HH:mm:ss"
  durationHours?: number | null;
  isCheckInNextDay?: boolean | null;
  isOvertimeShift?: boolean;
}

/** Alias tương thích ngược với scheduleApi.ts */
export type CreateRecurringSchedulePayload = CreateRecurringScheduleRequest;

/** Dữ liệu gửi lên khi ban hành (publish) lịch làm việc theo khoảng ngày cho chi nhánh */
export interface PublishSchedulesRequest {
  branchId: string;
  fromDate: string; // "YYYY-MM-DD"
  toDate: string; // "YYYY-MM-DD"
  employeeIds?: string[] | null;
}

/** Alias tương thích ngược với scheduleApi.ts */
export type PublishSchedulesPayload = PublishSchedulesRequest;

/** Thông tin chi tiết một lịch phân ca làm việc và kết quả chấm công của nhân viên */
export interface ScheduleResponse {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  employeeAvatarUrl?: string | null;
  branchId: string;
  branchName?: string | null;
  shiftConfigId?: string | null;
  workDate: string;
  shiftCode: string;
  shiftName: string;
  plannedStartTime: string; // TimeSpan "HH:mm:ss"
  plannedEndTime: string; // TimeSpan "HH:mm:ss"
  durationHours: number;
  isCheckInNextDay: boolean;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  checkInMethod?: string | null;
  checkOutMethod?: string | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  actualWorkHours: number;
  status: ScheduleStatus;
  approvalType?: string | null;
  approvalStatus: ScheduleApprovalStatus;
  approvalReason?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  userId?: string | null;
  bonusAmount?: number;
  penaltyAmount?: number;
  adjustmentsJson?: string | null;
}

/** Kết quả sau khi phát hành hàng loạt lịch làm việc cho nhân viên */
export interface PublishSchedulesResponse {
  publishedCount: number;
  message: string;
}

/** Kết quả sau khi đặt lại dữ liệu chấm công của một ca làm việc */
export interface ResetAttendanceResponse {
  schedule: ScheduleResponse;
  hasUnpaidPayslip: boolean;
  message: string;
}

/** Thông tin chuỗi ca lặp lại hàng tuần của một nhân viên (phục vụ màn hình sửa chuỗi lặp) */
export interface RecurringSeriesResponse {
  employeeId: string;
  branchId: string;
  shiftConfigId?: string | null;
  shiftName: string;
  plannedStartTime: string;
  plannedEndTime: string;
  isRepeating: boolean;
  repeatDays: string[];
  startDate?: string | null;
  endDate?: string | null;
  schedules: ScheduleResponse[];
}

/** Dữ liệu gửi lên khi đồng bộ cập nhật chuỗi ca lặp lại hàng tuần */
export interface SyncRecurringScheduleRequest {
  employeeId: string;
  branchId: string;
  startDate: string; // "YYYY-MM-DD"
  hasEndDate?: boolean;
  endDate?: string | null; // "YYYY-MM-DD"
  repeatDays?: string[];
  sourceScheduleId?: string | null;
  originalShiftConfigId?: string | null;
  originalShiftName?: string | null;
  shiftConfigId?: string | null;
  shiftCode?: string | null;
  shiftName?: string | null;
  plannedStartTime?: string | null;
  plannedEndTime?: string | null;
  durationHours?: number | null;
  isCheckInNextDay?: boolean | null;
}

/** Alias tương thích ngược với scheduleApi.ts */
export type SyncRecurringSchedulePayload = SyncRecurringScheduleRequest;

/** Kết quả thống kê sau khi đồng bộ chuỗi ca lặp lại hàng tuần */
export interface SyncRecurringScheduleResponse {
  updatedCount: number;
  createdCount: number;
  deletedCount: number;
  skippedCount: number;
  schedules: ScheduleResponse[];
}

// ─── Frontend ViewModels ───

export interface WorkShiftDefinition {
  id: string;
  code?: string;
  name: string;
  startTime: string; // 07:00
  endTime: string; // 12:30
  totalHours: number;
  isCheckInNextDay?: boolean;
  description?: string | null;
  checkInAllowance: string;
  breakTime?: string;
  color: string;
  status: 'active' | 'inactive';
  branchId?: string;
  branchName?: string;
  branchIds?: string[];
  branchNames?: string[];
  createdAt?: string;
  updatedAt?: string | null;
}

export interface ScheduleAssignment {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  userId?: string | null;
  shiftId: string;
  shiftConfigId?: string | null;
  shiftCode?: string;
  shiftName: string;
  shiftTime: string;
  shiftColor: string;
  plannedStartTime?: string;
  plannedEndTime?: string;
  durationHours?: number;
  isCheckInNextDay?: boolean;
  dayOfWeek: 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'CN';
  dateStr: string;
  workDate?: string;
  branchId?: string;
  branchName: string;
  status?: ScheduleStatus | string;
  approvalType?: string | null;
  approvalStatus?: ScheduleApprovalStatus | string;
  approvalReason?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  checkInMethod?: string | null;
  lateMinutes?: number;
  earlyLeaveMinutes?: number;
  overtimeMinutes?: number;
  actualWorkHours?: number;
  isLeave?: boolean;
  isPaidLeave?: boolean;
}

/** Payload yêu cầu đổi ca làm việc giữa 2 nhân viên cùng chi nhánh */
export interface SwapScheduleRequest {
  sourceScheduleId: string;
  targetEmployeeId: string;
  targetScheduleId?: string | null;
}

/** Kết quả trả về sau khi đổi ca làm việc thành công */
export interface SwapScheduleResponse {
  swapType: number | string;
  sourceSchedule: ScheduleResponse;
  targetSchedule?: ScheduleResponse | null;
  message: string;
}
