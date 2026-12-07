export type CashMovementType = 'IN' | 'OUT' | 1 | 2;
export type CashMovementCategory = 'EXPENSE' | 'CASH_DRAW' | 'CASH_DEPOSIT' | 'DEBT_COLLECT' | 1 | 2 | 3 | 4;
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

export interface ShiftCloseConfirmationDto {
  id: string;
  shiftId: string;
  userId: string;
  userName?: string | null;
  confirmedCountedCash: number;
  confirmedAtUtc: string;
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
  shiftCode: string;
  shiftName: string;
  cashierUserId: string;
  receiverUserId?: string | null;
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
  actualCashCounted?: number | null;
  discrepancy?: number | null;
  retainedFloatAmount: number;
  droppedToSafeAmount: number;
  handoverStatus: HandoverStatus;
  status: ShiftState;
  notes?: string | null;
  discrepancyReason?: string | null;
  openedScheduleId?: string | null;
  closedScheduleId?: string | null;
  cashMovements: ShiftCashMovementDto[];
  closingStartedByUserId?: string | null;
  closingStartedAtUtc?: string | null;
  closedByUserId?: string | null;
  forceCloseReason?: string | null;
  participants?: ShiftParticipantDto[];
  closeConfirmations?: ShiftCloseConfirmationDto[];
}

export interface OpenShiftRequest {
  branchId: string;
  tillId: string;
  shiftName: string;
  openingFloat: number;
  notes?: string | null;
}

export interface CashMovementRequest {
  movementType: 1 | 2; // 1 = IN, 2 = OUT
  category: 1 | 2 | 3 | 4; // 1 = EXPENSE, 2 = CASH_DRAW, 3 = CASH_DEPOSIT, 4 = DEBT_COLLECT
  amount: number;
  reason: string;
  createdByName?: string | null;
}

export interface CloseShiftRequest {
  actualCashCounted: number;
  retainedFloatAmount: number;
  droppedToSafeAmount: number;
  receiverUserId?: string | null;
  notes?: string | null;
  earlyOrLateReason?: string | null;
}

export interface ConfirmHandoverRequest {
  status: 2 | 3; // 2 = CONFIRMED, 3 = DISPUTED
  disputeReason?: string | null;
}

export interface ZReportResponse {
  shiftId: string;
  shiftCode: string;
  shiftName: string;
  branchId: string;
  branchName?: string | null;
  tillId: string;
  openedAtUtc: string;
  closedAtUtc?: string | null;
  openingFloat: number;
  cashSales: number;
  totalCashIn: number;
  totalCashOut: number;
  totalCashSales?: number;
  totalBankRevenue: number;
  totalOrdersCount: number;
  expectedCashInTill: number;
  actualCashCounted?: number | null;
  discrepancy?: number | null;
  retainedFloatAmount: number;
  droppedToSafeAmount: number;
  handoverStatus: HandoverStatus;
  receiverUserId?: string | null;
  notes?: string | null;
  cashMovements: ShiftCashMovementDto[];
  totalReturnRefunds?: number;
  netCashSalesAfterRefunds?: number;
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

export interface StartClosingShiftRequest {
  notes?: string | null;
}

export interface CancelClosingShiftRequest {
  reason?: string | null;
}

export interface UpdateCountedCashRequest {
  countedCash: number;
  notes?: string | null;
}

export interface ConfirmCloseShiftRequest {
  actualCashCounted: number;
  retainedFloatAmount: number;
  droppedToSafeAmount: number;
  receiverUserId?: string | null;
  notes?: string | null;
  earlyOrLateReason?: string | null;
  discrepancyReason?: string | null;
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
