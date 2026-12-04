// ─── Backend Response DTOs (khớp ShiftConfigDtos.cs & ScheduleDtos.cs) ───

/** Khớp 1-1 với C# record ShiftConfigResponse */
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

/** Khớp 1-1 với C# record ScheduleResponse */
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
  checkInFaceImageUrl?: string | null;
  faceMatchScore?: number | null;
  checkOutMethod?: string | null;
  checkOutFaceImageUrl?: string | null;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  overtimeMinutes: number;
  actualWorkHours: number;
  status: string;
  approvalType?: string | null;
  approvalStatus: string;
  approvalReason?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  userId?: string | null;
  /** Trường tính thêm phía client (nếu quy đổi công hiển thị) */
  workUnits?: number | null;
}

/** Khớp 1-1 với C# record PublishSchedulesResponse */
export interface PublishSchedulesResponse {
  publishedCount: number;
  message: string;
}

/** Khớp 1-1 với C# record ResetAttendanceResponse */
export interface ResetAttendanceResponse {
  schedule: ScheduleResponse;
  hasUnpaidPayslip: boolean;
  message: string;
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
  status?: string;
  approvalType?: string | null;
  approvalStatus?: string;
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
