// ─── Backend Response DTOs (khớp AttendancePolicyDtos.cs & ScheduleDtos.cs) ───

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

/** Khớp 1-1 với C# record AttendancePolicyResponse */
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

/** Khớp 1-1 với C# record CopyAttendancePolicyResultDto */
export interface CopyAttendancePolicyResultDto {
  sourceBranchId: string;
  copiedCount: number;
  targetBranchIds: string[];
  message: string;
}

/** Alias tương thích ngược với attendancePolicyApi.ts */
export type CopyAttendancePolicyResult = CopyAttendancePolicyResultDto;

/** Khớp 1-1 với C# record TodayStaffDescriptorDto (ScheduleDtos.cs) */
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
