// ─── DTO giao tiếp API Quản lý Bảng lương & Phiếu lương ───

/** Phân loại khoản phụ cấp / thưởng / phạt hiển thị trong chi tiết phiếu lương */
export type AllowanceType = 'Allowance' | 'Bonus' | 'Penalty';

/** Hình thức trả lương trên API bảng lương & phiếu lương */
export const PayrollSalaryType = {
  Monthly: 'Monthly', // Lương cố định theo tháng
  Hourly: 'Hourly',   // Lương theo giờ làm việc
  Shift: 'Shift',     // Lương theo ca làm việc
} as const;
export type PayrollSalaryType = (typeof PayrollSalaryType)[keyof typeof PayrollSalaryType];

/** Trạng thái thanh toán của phiếu lương */
export const PayslipStatus = {
  Unpaid: 'Unpaid',   // Chưa thanh toán
  Partial: 'Partial', // Thanh toán một phần
  Paid: 'Paid',       // Đã thanh toán đủ
} as const;
export type PayslipStatus = (typeof PayslipStatus)[keyof typeof PayslipStatus];

/** Một khoản phụ cấp / thưởng / phạt đi kèm trong phiếu lương */
export interface PayslipAllowanceItemDto {
  name: string;
  amount: number;
  type?: AllowanceType | number | string | null;
}

/** Dữ liệu gửi lên khi khởi tạo hoặc tính lại bảng lương hàng loạt theo tháng */
export interface GeneratePayrollBatchRequest {
  periodMonth: string; // "YYYY-MM"
  branchId?: string | null;
  salaryTypeFilter?: PayrollSalaryType | number | string | null;
  note?: string | null;
}

/** Dữ liệu gửi lên khi thanh toán một phiếu lương đơn lẻ */
export interface PayPayslipRequest {
  paymentMethod: string;
  note?: string | null;
  cashbookAccountId?: string | null;
}

/** Dữ liệu gửi lên khi thanh toán hàng loạt nhiều phiếu lương */
export interface BatchPayPayslipsRequest {
  payslipIds: string[];
  paymentMethod: string;
  note?: string | null;
}

/** Dữ liệu gửi lên khi tạo phiếu chi tạm ứng lương */
export interface SalaryAdvanceRequest {
  amount: number;
  paymentMethod: string;
  note?: string | null;
  cashbookAccountId?: string | null;
  paidAt?: string | null;
}

/** Bộ lọc tra cứu danh sách phiếu lương có phân trang */
export interface PayslipQueryFilter {
  keyword?: string;
  periodMonth?: string;
  branchId?: string;
  status?: PayslipStatus | 'ALL' | 'UNPAID' | 'PAID' | number;
  page?: number;
  pageSize?: number;
  employeeId?: string;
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
  salaryType: PayrollSalaryType | number;
  workedDays: number;
  totalWorkHours: number;
  totalEarnings: number;
  totalDeductions: number;
  netSalary: number;
  status: PayslipStatus | number;
  paidAt?: string | null;
  paymentMethod?: string | null;
  cashbookVoucherCode?: string | null;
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
  salaryType: PayrollSalaryType | number;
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
  totalBonus?: number;
  totalPenalty?: number;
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
  status: PayslipStatus | number;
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

/** Dữ liệu hiển thị bảng lương, chi tiết phiếu lương, mẫu in và xuất Excel */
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
  standardDays: number;
  standardDayHours?: number;
  workedDays: number;
  totalWorkHours?: number;
  totalShifts?: number;
  totalLateMinutes?: number;
  totalEarlyLeaveMinutes?: number;
  paidLeaveDays?: number;
  unpaidLeaveDays?: number;
  otHours: number;

  // Thu nhập (Earnings)
  baseSalaryEarned: number;
  overtimePay: number;
  totalAllowance?: number;
  totalBonus?: number;
  allowancesDetailJson?: string | null;
  allowances?: PayslipAllowanceItemDto[];
  totalEarnings: number;

  // Khấu trừ (Deductions)
  advanceDeduction: number;
  remainingDebt?: number;
  socialInsurance: number;
  totalPenalty?: number;
  totalDeductions: number;

  // Thực lĩnh & Thanh toán
  netSalary: number;
  status: 'UNPAID' | 'PAID';
  paidAt?: string;
  paymentMethod?: 'VIETQR' | 'CASH' | 'BANK_TRANSFER';
  paidBy?: string;
  cashbookTransactionId?: string | null;
  cashbookVoucherCode?: string;
  createdAt?: string;
  note?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
}
