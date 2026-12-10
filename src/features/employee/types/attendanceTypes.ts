// ─── DTO giao tiếp API Chính sách Chấm công & Chấm công Thủ công ───

/** Một bậc quy đổi khoảng giờ làm thực tế sang số ngày công */
export interface WorkHourConversionRule {
  id: string;
  type: 'range' | 'gte';
  fromHours: number;
  fromMinutes?: number;
  toHours?: number;
  toMinutes?: number;
  workUnits: number;
  workUnitsLabel: string;
}

/** Dữ liệu gửi lên khi tạo mới hoặc cập nhật chính sách chấm công của một chi nhánh */
export interface UpsertAttendancePolicyRequest {
  standardDayHours: number;
  isConvertHoursToDays: boolean;
  conversionRulesJson?: string | null;
  enableLateThreshold: boolean;
  lateThresholdMinutes: number;
  enableEarlyLeaveThreshold: boolean;
  earlyLeaveThresholdMinutes: number;
}

/** Alias tương thích ngược với attendancePolicyApi.ts */
export type UpsertAttendancePolicyPayload = UpsertAttendancePolicyRequest;

/** Dữ liệu gửi lên khi sao chép chính sách chấm công từ chi nhánh nguồn sang các chi nhánh đích */
export interface CopyAttendancePolicyRequest {
  sourceBranchId: string;
  targetBranchIds: string[];
}

/** Alias tương thích ngược với attendancePolicyApi.ts */
export type CopyAttendancePolicyPayload = CopyAttendancePolicyRequest;

/** Thông tin chính sách chấm công của một chi nhánh (số giờ chuẩn, bậc quy đổi công, dung sai đi muộn/về sớm) */
export interface AttendancePolicyResponse {
  id: string;
  branchId: string;
  branchName?: string | null;
  standardDayHours: number;
  isConvertHoursToDays: boolean;
  conversionRulesJson?: string | null;
  enableLateThreshold: boolean;
  lateThresholdMinutes: number;
  enableEarlyLeaveThreshold: boolean;
  earlyLeaveThresholdMinutes: number;
  isCustomized: boolean;
}

/** Alias tương thích ngược với attendancePolicyApi.ts */
export type AttendancePolicyDto = AttendancePolicyResponse;

/** Kết quả sau khi sao chép chính sách chấm công sang các chi nhánh khác */
export interface CopyAttendancePolicyResultDto {
  sourceBranchId: string;
  copiedCount: number;
  targetBranchIds: string[];
  message: string;
}

/** Alias tương thích ngược với attendancePolicyApi.ts */
export type CopyAttendancePolicyResult = CopyAttendancePolicyResultDto;

/** Phân loại trạng thái khi quản lý chấm công thủ công cho một ca làm việc */
export const MANUAL_ATTENDANCE_TYPE = {
  Working: 1,     // Đi làm
  PaidLeave: 2,   // Nghỉ phép có lương
  UnpaidLeave: 3, // Nghỉ phép không lương
} as const;
export type ManualAttendanceType =
  (typeof MANUAL_ATTENDANCE_TYPE)[keyof typeof MANUAL_ATTENDANCE_TYPE];

/** Một khoản thưởng hoặc phạt vi phạm gắn trực tiếp vào ca làm việc */
export interface ScheduleAdjustmentItem {
  type: 'Bonus' | 'Penalty';
  name: string;
  count: number;
  unitAmount: number;
  totalAmount: number;
}

/** Dữ liệu gửi lên khi quản lý ghi nhận chấm công thủ công cho một ca làm việc */
export interface ManualAttendanceRequest {
  attendanceType: ManualAttendanceType;
  checkInTime?: string | null; // TimeSpan "HH:mm:ss"
  checkOutTime?: string | null; // TimeSpan "HH:mm:ss"
  note?: string | null; // Tối đa 255 ký tự
  adjustments?: ScheduleAdjustmentItem[];
}

/** Alias tương thích ngược với scheduleApi.ts */
export type ManualAttendancePayload = ManualAttendanceRequest;

/** Dữ liệu gửi lên khi hủy kết quả chấm công và đưa ca về trạng thái chờ vào ca */
export interface ResetAttendanceRequest {
  reason?: string | null; // Tối đa 255 ký tự
}

/** Alias tương thích ngược với scheduleApi.ts */
export type ResetAttendancePayload = ResetAttendanceRequest;

// ─── Frontend ViewModels ───

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  userId?: string | null;
  avatarUrl?: string;
  shiftId: string;
  shiftName: string;
  shiftConfigId?: string;
  shiftCode?: string;
  workDateIso?: string;
  branchId?: string;
  branchName?: string;
  dayOfWeek: 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'CN';
  dateStr: string;
  checkInTime?: string;
  checkOutTime?: string;
  plannedStartTime?: string;
  plannedEndTime?: string;
  durationHours?: number;
  isCheckInNextDay?: boolean;
  status: 'ontime' | 'late' | 'early' | 'not_checked' | 'absent' | 'missing';
  scheduleStatus?: string;
  lateMinutes?: number;
  earlyLeaveMinutes?: number;
  overtimeMinutes?: number;
  workHours?: number;
  actualWorkHours?: number;
  gpsLocation?: string;
  deviceInfo?: string;
  checkInMethod?: string;
  checkOutMethod?: string | null;
  approvalType?: string;
  approvalStatus?: string;
  approvalReason?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  note?: string;
  bonusAmount?: number;
  penaltyAmount?: number;
  adjustmentsJson?: string | null;
}
