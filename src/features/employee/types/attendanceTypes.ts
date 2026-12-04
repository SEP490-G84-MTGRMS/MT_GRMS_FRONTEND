// ─── DTO giao tiếp API Chính sách Chấm công & FaceID ───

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

/** Thông tin nhận diện khuôn mặt (FaceID) và lịch làm việc hôm nay của nhân viên tại Kiosk chấm công */
export interface TodayStaffDescriptorDto {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  avatarUrl?: string | null;
  faceDescriptor?: string | null;
  scheduleId?: string | null;
  shiftCode?: string | null;
  shiftName?: string | null;
  plannedStartTime?: string | null;
  plannedEndTime?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  status?: string | null;
  faceImageUrls?: string | null;
}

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
  lateMinutes?: number;
  earlyLeaveMinutes?: number;
  overtimeMinutes?: number;
  workHours?: number;
  actualWorkHours?: number;
  gpsLocation?: string;
  deviceInfo?: string;
  checkInMethod?: string;
  checkInFaceImageUrl?: string | null;
  faceMatchScore?: number | null;
  checkOutMethod?: string | null;
  checkOutFaceImageUrl?: string | null;
  approvalType?: string;
  approvalStatus?: string;
  approvalReason?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  note?: string;
}
