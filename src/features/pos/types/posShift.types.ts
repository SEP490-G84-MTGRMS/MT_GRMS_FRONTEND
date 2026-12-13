export type CashMovementType = 'IN' | 'OUT' | 1 | 2;
export type CashMovementCategory = 'EXPENSE' | 'CASH_DRAW' | 'CASH_DEPOSIT' | 'RETURN_REFUND' | 1 | 2 | 3 | 6;
export type CashMovementStatus = 'Recorded' | 'PendingApproval' | 'Rejected' | 'Cancelled' | 1 | 2 | 3 | 4;
export type HandoverStatus = 'PENDING' | 'CONFIRMED' | 'DISPUTED' | 1 | 2 | 3;
export type ShiftState = 'Open' | 'Closed' | 'Closing' | 'ForceClosed' | 1 | 2 | 3 | 4;

export const MANUAL_CASH_MOVEMENT_CATEGORY = {
  EXPENSE: 1,
  CASH_DRAW: 2,
  CASH_DEPOSIT: 3,
} as const;

export interface ShiftParticipantDto {
  id: string;
  shiftId: string;
  userId: string;
  userName?: string | null;
  fullName?: string | null;
  joinedAtUtc: string;
  lastActiveAtUtc: string;
}

export interface ShiftCashMovementDto {
  id: string;
  shiftId: string;
  movementType: CashMovementType;
  category: CashMovementCategory;
  amount: number;
  reason: string;
  createdByName?: string | null;
  occurredAtUtc: string;
  status: CashMovementStatus;
  approvedBy?: string | null;
  approvedAtUtc?: string | null;
  rejectionReason?: string | null;
  isConfirmedByOwner: boolean;
  confirmedByOwnerAtUtc?: string | null;
}

export interface ShiftDetailResponse {
  id: string;
  tenantId: string;
  branchId: string;
  branchName?: string | null;
  tillId: string;
  tillName?: string | null;
  shiftCode: string;
  shiftName: string;
  cashierUserId: string;
  prevShiftId?: string | null;
  openedAtUtc: string;
  closedAtUtc?: string | null;
  openingFloatExpected: number;
  openingFloat: number;
  openingDiscrepancy: number;
  totalCashIn: number;
  totalCashOut: number;
  totalCashSales?: number;
  totalBankRevenue: number;
  totalOrdersCount: number;
  expectedCash: number;
  totalCashRefunds?: number;
  returnOrdersCount?: number;
  actualCashCounted?: number | null;
  discrepancy?: number | null;
  retainedFloatAmount: number;
  droppedToSafeAmount: number;
  handoverStatus: HandoverStatus;
  status: ShiftState;
  notes?: string | null;
  openedScheduleId?: string | null;
  closedScheduleId?: string | null;
  cashMovements: ShiftCashMovementDto[];
  closedByUserId?: string | null;
  forceCloseReason?: string | null;
  participants?: ShiftParticipantDto[];
}

export interface CashMovementRequest {
  movementType: 1 | 2; // 1 = IN, 2 = OUT
  category: 1 | 2 | 3; // 1 = EXPENSE, 2 = CASH_DRAW, 3 = CASH_DEPOSIT
  amount: number;
  reason: string;
  createdByName?: string | null;
}

export interface ConfirmHandoverRequest {
  status: 2 | 3; // 2 = CONFIRMED, 3 = DISPUTED
  disputeReason?: string | null;
  verifiedActualCashCounted?: number | null;
  verifiedRetainedFloatAmount?: number | null;
  verifiedDroppedToSafeAmount?: number | null;
  resolutionNote?: string | null;
  acknowledgeOpeningDiscrepancy?: boolean;
}

export interface CashMovementSettingsDto {
  cashOutApprovalThreshold: number;
  cashOutShiftTotalLimit: number;
}

export interface UpdateCashMovementSettingsRequest {
  cashOutApprovalThreshold: number;
  cashOutShiftTotalLimit: number;
}

export interface PendingMovementsSummaryResponse {
  pendingApprovalsCount: number;
  unconfirmedDropsCount: number;
  movements: ShiftCashMovementDto[];
}

export interface ForceCloseShiftRequest {
  actualCashCounted: number;
  retainedFloatAmount: number;
  droppedToSafeAmount: number;
  reason: string;
  notes?: string | null;
}

export interface CashierShiftInfo {
  scheduleId?: string | null;
  shiftCode?: string | null;
  shiftName?: string | null;
  plannedStartTime?: string | null;
  plannedEndTime?: string | null;
}

export interface CashierShiftEligibilityDto {
  isAllowed: boolean;
  isExempt: boolean;
  role?: string | null;
  employeeName?: string | null;
  reason?: string | null;
  activeSchedule?: CashierShiftInfo | null;
  isFullTime?: boolean;
  hasClosedShiftToday?: boolean;
  salaryType?: string | null;
  /** Có được phép mở ca POS mới hay không (null/undefined thì fallback về isAllowed). */
  canOpenShift?: boolean | null;
  /** Có được phép tạo đơn / bán hàng trong ca hiện tại hay không. */
  canSell?: boolean | null;
  /** Có được phép chốt/đóng ca hay không (vẫn true kể cả khi ca vừa hết giờ để NV kịp bàn giao). */
  canCloseShift?: boolean | null;
  /** Mã lý do chặn từ BE: NOT_CHECKED_IN, SHIFT_EXPIRED_NEED_OT, ALREADY_CHECKED_OUT, SHIFT_ON_LEAVE, NO_SCHEDULE... */
  reasonCode?: string | null;
  /** Mốc kết thúc ca hiệu lực theo giờ VN (đã cộng OT duyệt + 15 phút gia hạn). */
  effectiveEndAtVn?: string | null;
  /** Tổng số phút OT đã được duyệt cho ca hiện tại. */
  approvedOvertimeMinutes?: number;
}
