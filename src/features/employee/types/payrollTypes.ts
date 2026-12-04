// ─── DTO giao tiếp API Quản lý Bảng lương & Phiếu lương ───

/** Một khoản phụ cấp đi kèm trong phiếu lương */

export interface PayslipAllowanceItemDto {
  name: string;
  amount: number;
}

/** Thông tin tóm tắt phiếu lương hiển thị trên danh sách bảng lương theo tháng */
export interface PayslipSummaryDto {
  id: string;
  payslipCode: string;
  periodMonth: string;
  branchId: string;
  branchName: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  salaryType: number | string; // 1: Monthly, 2: Hourly, 3: Shift
  workedDays: number;
  totalWorkHours: number;
  totalEarnings: number;
  totalDeductions: number;
  netSalary: number;
  status: number | string; // 1: Unpaid, 2: Paid
  paidAt?: string | null;
  paymentMethod?: string | null;
  cashbookVoucherCode?: string | null;
  /** Trường mở rộng tùy chọn nếu BE bổ sung ở list summary */
  approvedAt?: string | null;
  approvedBy?: string | null;
}

/** Thông tin chi tiết đầy đủ một phiếu lương (công, OT, phụ cấp, bảo hiểm, khấu trừ và thanh toán) */
export interface PayslipResponse {
  id: string;
  payslipCode: string;
  periodMonth: string;
  branchId: string;
  branchName: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  salaryType: number | string;
  baseRate: number;
  standardDays: number;
  standardDayHours: number;
  workedDays: number;
  totalWorkHours: number;
  totalShifts: number;
  otHours: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  totalLateMinutes: number;
  totalEarlyLeaveMinutes: number;
  baseSalaryEarned: number;
  overtimePay: number;
  totalAllowance: number;
  allowancesDetailJson?: string | null;
  totalEarnings: number;
  advanceDeduction: number;
  remainingDebt: number;
  socialInsurance: number;
  bhxhAmount: number;
  bhytAmount: number;
  bhtnAmount: number;
  totalDeductions: number;
  netSalary: number;
  status: number | string;
  paidAt?: string | null;
  paymentMethod?: string | null;
  paidBy?: string | null;
  bankAccountNumber?: string | null;
  bankName?: string | null;
  bankAccountHolder?: string | null;
  cashbookTransactionId?: string | null;
  cashbookVoucherCode?: string | null;
  note?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  userId?: string | null;
  otWeekday?: string | null;
  otSunday?: string | null;
  /** Trường mở rộng tùy chọn nếu BE bổ sung mức lương đóng BH riêng */
  insuranceBaseSalary?: number;
}

/** Kết quả tổng hợp sau khi thanh toán hàng loạt nhiều phiếu lương */
export interface BatchPayResultDto {
  totalRequested: number;
  successCount: number;
  failedCount: number;
  paidPayslipCodes: string[];
  errors: string[];
}

// ─── Frontend ViewModels ───

export interface PayslipDetailedRecord {
  id: string;
  payslipCode?: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  userId?: string | null;
  branchId?: string;
  branchName: string;
  periodMonth: string; // YYYY-MM

  // Thông số công & Cấu hình lương
  salaryType?: 'MONTHLY' | 'HOURLY' | 'SHIFT';
  baseRate?: number;
  insuranceBaseSalary?: number;
  standardDays: number; // 26
  standardDayHours?: number; // 8.0
  workedDays: number;
  totalWorkHours?: number;
  totalShifts?: number;
  totalLateMinutes?: number;
  totalEarlyLeaveMinutes?: number;
  paidLeaveDays?: number;
  unpaidLeaveDays?: number;
  otHours: number;
  otRateWeekday?: string;
  otRateSunday?: string;
  otRatePercent?: string;
  contractBaseSalary: number;

  // Thu nhập (Earnings)
  baseSalaryEarned: number;
  overtimePay: number;
  totalAllowance?: number;
  allowancesDetailJson?: string;
  allowances?: PayslipAllowanceItemDto[];
  lunchAllowance: number;
  travelAllowance: number;
  bonus?: number;
  totalEarnings: number;

  // Khấu trừ (Deductions)
  advanceDeduction: number;
  remainingDebt?: number;
  socialInsurance: number;
  bhxh?: number;
  bhyt?: number;
  bhtn?: number;
  violationDeduction?: number;
  totalDeductions: number;

  // Thực lĩnh & Thanh toán
  netSalary: number;
  status: 'UNPAID' | 'PAID';
  paidAt?: string;
  paymentMethod?: 'VIETQR' | 'CASH' | 'BANK_TRANSFER';
  paidBy?: string;
  cashbookTransactionId?: string | null;
  cashbookVoucherCode?: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt?: string;
  note?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
}

export interface PayrollFilterState {
  periodMonth: string;
  status: 'ALL' | 'UNPAID' | 'PAID';
  searchKeyword: string;
}
