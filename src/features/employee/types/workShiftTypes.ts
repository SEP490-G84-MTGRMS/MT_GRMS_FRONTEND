export type WorkShiftState = 'Open' | 'Closed' | 'Closing' | 'ForceClosed' | 1 | 2 | 3 | 4;
export type WorkShiftHandoverStatus = 'PENDING' | 'CONFIRMED' | 'DISPUTED' | 1 | 2 | 3;

export interface WorkShiftScheduleInfo {
  scheduleId?: string | null;
  shiftCode?: string | null;
  shiftName?: string | null;
  plannedStartTime?: string | null;
  plannedEndTime?: string | null;
}

export interface WorkShiftParticipantDto {
  id: string;
  shiftId: string;
  userId: string;
  userName?: string | null;
  fullName?: string | null;
  joinedAtUtc: string;
  lastActiveAtUtc: string;
}

export interface WorkShiftEligibilityDto {
  isAllowed: boolean;
  isExempt: boolean;
  role?: string | null;
  employeeName?: string | null;
  reason?: string | null;
  activeSchedule?: WorkShiftScheduleInfo | null;
  isFullTime?: boolean;
  hasClosedShiftToday?: boolean;
  salaryType?: string | null;
  canOpenShift?: boolean | null;
  canSell?: boolean | null;
  canCloseShift?: boolean | null;
  reasonCode?: string | null;
  effectiveEndAtVn?: string | null;
  approvedOvertimeMinutes?: number;
}

export interface WorkShiftTillOptionDto {
  tillId: string;
  tillName: string;
  accountCode?: string | null;
  isOccupied: boolean;
  occupiedByShiftCode?: string | null;
  occupiedByCashierName?: string | null;
  suggestedOpeningFloat?: number | null;
  systemDrawerBalance?: number;
  expectedOpeningFloat?: number;
  hasPendingHandover?: boolean;
}

export interface OpenEmployeeWorkShiftRequest {
  branchId: string;
  openingFloat: number;
  tillId?: string | null;
  shiftName?: string | null;
  notes?: string | null;
}

export interface CloseEmployeeWorkShiftRequest {
  actualCashCounted: number;
  retainedFloatAmount: number;
  droppedToSafeAmount: number;
  notes?: string | null;
}

export interface WorkShiftHandoverSummaryDto {
  shiftId: string;
  shiftCode: string;
  shiftName: string;
  branchId: string;
  branchName?: string | null;
  tillId: string;
  tillName?: string | null;
  cashierUserId: string;
  openedScheduleId?: string | null;
  closedScheduleId?: string | null;
  status: WorkShiftState;
  handoverStatus: WorkShiftHandoverStatus;
  openedAtUtc: string;
  closedAtUtc?: string | null;
  openingFloat: number;
  // Khối 1: Bán hàng
  totalOrdersCount: number;
  totalCashSales: number;
  totalBankRevenue: number;
  totalSales: number;
  // Khối 2: Phiếu thu
  cashInCount: number;
  totalCashIn: number;
  // Khối 3: Phiếu chi (loại trừ hoàn trả hàng)
  cashOutCount: number;
  totalCashOut: number;
  // Khối 4: Trả hàng
  returnOrdersCount: number;
  totalCashRefunds: number;
  // Đối chiếu cuối ca & phân bổ
  pendingApprovalCount: number;
  netCashInShift: number;
  expectedCash: number;
  actualCashCounted?: number | null;
  discrepancy?: number | null;
  retainedFloatAmount: number;
  droppedToSafeAmount: number;
  notes?: string | null;
  participants?: WorkShiftParticipantDto[];
}
