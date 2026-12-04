export type EmployeeStatus = 'active' | 'inactive';

export type SalaryType = 'monthly' | 'hourly' | 'shift';

// ─── DTO giao tiếp API Quản lý Hồ sơ Nhân viên ───

export interface EmployeeAllowanceDto {
  id?: string | null;
  name: string;
  amount: number;
}

/** Thông tin tóm tắt hồ sơ nhân viên hiển thị trên bảng danh sách */
export interface EmployeeBackendSummaryDto {
  id: string;
  employeeCode: string;
  fullName: string;
  phone: string;
  email?: string | null;
  avatarUrl?: string | null;
  address?: string | null;
  startDate?: string | null;
  note?: string | null;
  branchId: string;
  branchName: string;
  status: string;
  salaryType: string;
  baseRate: number;
  otWeekday?: string | null;
  otSunday?: string | null;
  debtAmount: number;
  userId?: string | null;
  userName?: string | null;
  createdAt: string;
  hasFaceId: boolean;
  /** Trường mở rộng tùy chọn nếu BE bổ sung chính sách HĐLĐ */
  hasLaborContract?: boolean;
  insuranceBaseSalary?: number | null;
}

/** Thông tin chi tiết đầy đủ hồ sơ nhân viên (cá nhân, lương, ngân hàng, tài khoản, FaceID) */
export interface EmployeeBackendDetailDto {
  id: string;
  employeeCode: string;
  fullName: string;
  citizenId: string;
  dateOfBirth?: string | null;
  gender?: string | null;
  phone: string;
  email?: string | null;
  address?: string | null;
  startDate?: string | null;
  note?: string | null;
  avatarUrl?: string | null;
  branchId: string;
  branchName: string;
  userId?: string | null;
  userName?: string | null;
  role?: string | null;
  salaryType: string;
  baseRate: number;
  otWeekday?: string | null;
  otSunday?: string | null;
  allowances: EmployeeAllowanceDto[];
  debtAmount: number;
  status: string;
  bankAccountNumber?: string | null;
  bankName?: string | null;
  bankAccountHolder?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  faceDescriptor?: string | null;
  faceImageUrls?: string | null;
  faceRegisteredAt?: string | null;
  /** Trường mở rộng tùy chọn phía FE / tương thích ngược */
  branchIds?: string[];
  hasLaborContract?: boolean;
  insuranceBaseSalary?: number | null;
}

// ─── Frontend ViewModels ───

export interface Department {
  id: string;
  name: string;
  employeeCount?: number;
}

export interface Branch {
  id: string;
  name: string;
  isMain?: boolean;
  address?: string;
  phone?: string;
}

export interface ActiveBranch {
  id: string;
  name: string;
}

export interface AllowanceItem {
  id: string;
  name: string;
  type: string;
  amount: number;
  enabled: boolean;
}

export interface SalaryConfig {
  salaryType: SalaryType;
  baseSalary: number; // Mức lương chính (tháng, giờ hoặc ca)
  hasLaborContract?: boolean; // Có hợp đồng lao động đóng bảo hiểm (chỉ áp dụng lương tháng)
  insuranceBaseSalary?: number; // Mức lương căn cứ đóng BHXH/BHYT/BHTN
  otWeekday: string; // e.g. "150%"
  otSunday: string; // e.g. "200%"
  otDayOff: string; // e.g. "200%"
  otHoliday: string; // e.g. "300%"
  allowances: AllowanceItem[];
}

export interface WorkShift {
  id: string;
  shiftName: string;
  dayOfWeek: 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'CN';
  dateStr: string;
  workDate?: string;
  branchId?: string;
  branchName: string;
  note?: string;
}

export interface PayslipItem {
  id: string;
  code?: string;
  period: string;
  baseSalary: number;
  otSalary: number;
  allowanceTotal: number;
  bonus: number;
  deduction: number;
  netSalary: number;
  paidAmount: number;
  remainingDebt: number;
  status: 'paid' | 'partial' | 'unpaid';
  createdDate: string;
}

export interface DebtTransaction {
  id: string;
  date: string;
  code: string;
  type: 'salary_payment' | 'advance_payment';
  amount: number;
  method: 'cash' | 'transfer';
  accountNumber?: string;
  note?: string;
  remainingDebtAfter: number;
}

export interface Employee {
  id: string;
  employeeCode: string;
  attendanceCode?: string;
  fullName: string;
  phone: string;
  email?: string;
  avatarUrl?: string;
  gender?: 'male' | 'female';
  dateOfBirth?: string;
  citizenId?: string;
  address?: string;
  city?: string;

  // Work info
  jobTitle?: string;
  departmentId?: string;
  departmentName?: string;
  startDate?: string;
  salaryBranchId?: string;
  salaryBranchName?: string;
  workingBranchIds: string[];
  workingBranchNames: string[];
  userId?: string;
  userName?: string;
  role?: string;
  note?: string;
  hasWarning?: boolean;

  // Bank info
  bankAccountNumber?: string;
  bankName?: string;
  bankAccountHolder?: string;

  // Status, FaceID & Financial summary
  status: EmployeeStatus;
  debtAmount: number;
  faceDescriptor?: string | null;
  faceImageUrls?: string[] | string | null;
  faceRegisteredAt?: string | null;
  hasFaceId?: boolean;
  createdAt?: string;
  updatedAt?: string | null;

  // Sub-modules
  salaryConfig?: SalaryConfig;
  workSchedule?: WorkShift[];
  payslips?: PayslipItem[];
  debtHistory?: DebtTransaction[];
}

export interface EmployeeFilterState {
  keyword: string;
  status: 'all' | 'active' | 'inactive';
  workingBranchId?: string;
  selectedBranchIds?: string[];
  salaryBranchId?: string;
  departmentId?: string;
}
