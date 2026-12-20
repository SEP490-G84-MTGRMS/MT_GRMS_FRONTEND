/**
 * Client gọi API cho cụm Bảng lương & Phiếu lương (`PayslipsController`: `/api/payslips`).
 * Toàn bộ Request/Response DTO được định nghĩa tập trung trong `types/payrollTypes.ts`
 * và re-export tại đây để tương thích ngược.
 */
import { httpClient } from '../../../api/httpClient';
import type { ApiResponse, PagedResult } from '../../../api/types';
import {
  PayrollSalaryType,
  PayslipStatus,
  type AllowanceType,
  type PayslipDetailedRecord,
  type PayslipAllowanceItemDto,
  type PayslipSummaryDto,
  type PayslipResponse,
  type GeneratePayrollBatchRequest,
  type PayPayslipRequest,
  type SalaryAdvanceRequest,
  type PayslipQueryFilter,
} from '../types';

export { PayrollSalaryType, PayslipStatus };
export type {
  PayslipAllowanceItemDto,
  PayslipSummaryDto,
  PayslipResponse,
  GeneratePayrollBatchRequest,
  PayPayslipRequest,
  SalaryAdvanceRequest,
  PayslipQueryFilter,
};

/**
 * Trích xuất message lỗi từ ProblemDetails hoặc Axios Error
 */
export function extractErrorMessage(error: any, fallbackMessage: string): string {
  // Bước 1: Ưu tiên đọc nội dung lỗi từ payload response.data (ProblemDetails / Validation errors)
  if (error?.response?.data) {
    const data = error.response.data;
    if (typeof data === 'string') return data;
    if (data.errors && typeof data.errors === 'object') {
      const messages: string[] = [];
      for (const key of Object.keys(data.errors)) {
        const val = data.errors[key];
        if (Array.isArray(val)) {
          messages.push(
            ...val.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          );
        } else if (typeof val === 'string' && val.trim().length > 0) {
          messages.push(val);
        }
      }
      if (messages.length > 0) return messages.join(' ');
    }
    if (data.message) return data.message;
    if (data.detail) return data.detail;
    if (data.title) return data.title;
  }
  // Bước 2: Dự phòng message từ đối tượng Error hoặc chuỗi mặc định
  if (error?.message) return error.message;
  return fallbackMessage;
}

/**
 * Chuẩn hóa loại lương từ dữ liệu Backend (số hoặc chuỗi) sang `'MONTHLY' | 'HOURLY' | 'SHIFT'`.
 */
export function normalizeSalaryType(
  salaryType: number | string | undefined
): 'MONTHLY' | 'HOURLY' | 'SHIFT' {
  if (salaryType === 1 || salaryType === '1' || salaryType === 'Monthly' || salaryType === 'MONTHLY') {
    return 'MONTHLY';
  }
  if (salaryType === 2 || salaryType === '2' || salaryType === 'Hourly' || salaryType === 'HOURLY') {
    return 'HOURLY';
  }
  if (salaryType === 3 || salaryType === '3' || salaryType === 'Shift' || salaryType === 'SHIFT') {
    return 'SHIFT';
  }
  return 'MONTHLY';
}

/**
 * Chuẩn hóa trạng thái phiếu lương từ dữ liệu Backend sang `'UNPAID' | 'PAID'`.
 */
export function normalizePayslipStatus(status: number | string | undefined): 'UNPAID' | 'PAID' {
  if (
    status === 3 ||
    status === '3' ||
    status === 'Paid' ||
    status === 'PAID' ||
    status === 'paid'
  ) {
    return 'PAID';
  }
  return 'UNPAID';
}

/**
 * Chuyển đổi DTO tóm tắt phiếu lương từ Backend sang mô hình `PayslipDetailedRecord` để hiển thị danh sách.
 */
export function mapBackendSummaryToDetailedRecord(dto: PayslipSummaryDto): PayslipDetailedRecord {
  return {
    id: dto.id,
    payslipCode: dto.payslipCode,
    employeeId: dto.employeeId,
    employeeCode: dto.employeeCode,
    employeeName: dto.employeeName,
    branchId: dto.branchId,
    branchName: dto.branchName,
    periodMonth: dto.periodMonth,
    salaryType: normalizeSalaryType(dto.salaryType),
    standardDays: 26,
    workedDays: dto.workedDays,
    totalWorkHours: dto.totalWorkHours,
    baseRate: dto.totalEarnings,
    baseSalaryEarned: dto.totalEarnings,
    overtimePay: 0,
    otHours: 0,
    paidLeaveDays: 0,
    unpaidLeaveDays: 0,
    totalAllowance: 0,
    totalBonus: 0,
    totalPenalty: 0,
    totalEarnings: dto.totalEarnings,
    advanceDeduction: 0,
    socialInsurance: 0,
    totalDeductions: dto.totalDeductions,
    netSalary: dto.netSalary,
    status: normalizePayslipStatus(dto.status),
    paidAt: dto.paidAt ? dto.paidAt.replace('T', ' ').substring(0, 16) : undefined,
    paymentMethod: dto.paymentMethod ? (dto.paymentMethod.toUpperCase() as any) : undefined,
    cashbookVoucherCode: dto.cashbookVoucherCode || undefined,
  };
}

/**
 * Chuẩn hóa loại khoản mục phụ cấp/thưởng/phạt sang `'Allowance' | 'Bonus' | 'Penalty'`.
 */
function normalizeAllowanceType(raw: unknown): AllowanceType {
  if (raw === 1 || String(raw ?? '').trim().toLowerCase() === 'bonus') return 'Bonus';
  if (raw === 2 || String(raw ?? '').trim().toLowerCase() === 'penalty') return 'Penalty';
  return 'Allowance';
}

/**
 * Phân tích chuỗi JSON chi tiết phụ cấp/thưởng/phạt từ phiếu lương thành mảng `PayslipAllowanceItemDto`.
 */
export function parsePayslipAllowancesJson(
  allowancesDetailJson?: string | null
): PayslipAllowanceItemDto[] {
  if (!allowancesDetailJson) return [];
  try {
    const raw = JSON.parse(allowancesDetailJson);
    if (!Array.isArray(raw)) return [];
    return raw.map((item) => ({
      name: String(item?.name ?? ''),
      amount: Number(item?.amount ?? 0),
      type: normalizeAllowanceType(item?.type),
    }));
  } catch {
    return [];
  }
}

/**
 * Tách danh sách chi tiết phụ cấp / thưởng / phạt trên phiếu lương thành 3 nhóm riêng biệt.
 * Các bản ghi cũ chưa có trường `type` sẽ mặc định thuộc nhóm `'Allowance'`.
 */
export function groupPayslipAllowanceItems(payslip: {
  allowances?: PayslipAllowanceItemDto[];
  allowancesDetailJson?: string | null;
}): {
  allowanceItems: PayslipAllowanceItemDto[];
  bonusItems: PayslipAllowanceItemDto[];
  penaltyItems: PayslipAllowanceItemDto[];
} {
  // Bước 1: Lấy nguồn danh sách từ mảng đã parse sẵn hoặc giải mã từ chuỗi JSON
  const source =
    payslip.allowances && payslip.allowances.length > 0
      ? payslip.allowances
      : parsePayslipAllowancesJson(payslip.allowancesDetailJson);

  const allowanceItems: PayslipAllowanceItemDto[] = [];
  const bonusItems: PayslipAllowanceItemDto[] = [];
  const penaltyItems: PayslipAllowanceItemDto[] = [];

  // Bước 2: Duyệt chuẩn hóa từng khoản mục và phân loại vào 3 nhóm Phụ cấp / Thưởng / Phạt
  for (const item of source) {
    const normalizedType = normalizeAllowanceType(item.type);
    const normalizedItem: PayslipAllowanceItemDto = {
      name: item.name,
      amount: Number(item.amount ?? 0),
      type: normalizedType,
    };
    if (normalizedType === 'Bonus') {
      bonusItems.push(normalizedItem);
    } else if (normalizedType === 'Penalty') {
      penaltyItems.push(normalizedItem);
    } else {
      allowanceItems.push(normalizedItem);
    }
  }

  return { allowanceItems, bonusItems, penaltyItems };
}

/**
 * Chuyển đổi DTO chi tiết phiếu lương từ Backend sang mô hình `PayslipDetailedRecord` đầy đủ.
 */
export function mapBackendDetailToDetailedRecord(dto: PayslipResponse): PayslipDetailedRecord {
  const parsedAllowances = parsePayslipAllowancesJson(dto.allowancesDetailJson);

  return {
    id: dto.id,
    payslipCode: dto.payslipCode,
    employeeId: dto.employeeId,
    employeeCode: dto.employeeCode,
    employeeName: dto.employeeName,
    branchId: dto.branchId,
    branchName: dto.branchName,
    periodMonth: dto.periodMonth,
    salaryType: normalizeSalaryType(dto.salaryType),
    baseRate: dto.baseRate,
    standardDays: dto.standardDays,
    standardDayHours: dto.standardDayHours,
    workedDays: dto.workedDays,
    totalWorkHours: dto.totalWorkHours,
    totalShifts: dto.totalShifts,
    totalLateMinutes: dto.totalLateMinutes,
    totalEarlyLeaveMinutes: dto.totalEarlyLeaveMinutes,
    paidLeaveDays: dto.paidLeaveDays ?? 0,
    unpaidLeaveDays: dto.unpaidLeaveDays ?? 0,
    otHours: dto.otHours,
    otWeekday: dto.otWeekday ?? '150%',
    otSunday: dto.otSunday ?? '200%',
    baseSalaryEarned: dto.baseSalaryEarned,
    overtimePay: dto.overtimePay,
    totalAllowance: dto.totalAllowance ?? 0,
    totalBonus: dto.totalBonus ?? 0,
    totalPenalty: dto.totalPenalty ?? 0,
    allowancesDetailJson: dto.allowancesDetailJson ?? null,
    allowances: parsedAllowances,
    totalEarnings: dto.totalEarnings,
    advanceDeduction: dto.advanceDeduction,
    remainingDebt: dto.remainingDebt,
    socialInsurance: dto.socialInsurance,
    totalDeductions: dto.totalDeductions,
    netSalary: dto.netSalary,
    status: normalizePayslipStatus(dto.status),
    paidAt: dto.paidAt ? dto.paidAt.replace('T', ' ').substring(0, 16) : undefined,
    paymentMethod: dto.paymentMethod ? (dto.paymentMethod.toUpperCase() as any) : undefined,
    paidBy: dto.paidBy || undefined,
    cashbookTransactionId: dto.cashbookTransactionId ?? null,
    cashbookVoucherCode: dto.cashbookVoucherCode || undefined,
    createdAt: dto.createdAt,
    userId: dto.userId ?? null,
    note: dto.note || undefined,
    bankName: dto.bankName || undefined,
    bankAccountNumber: dto.bankAccountNumber || undefined,
    bankAccountName: dto.bankAccountHolder || undefined,
  };
}

/** Đối tượng API client cho nghiệp vụ Quản lý Bảng tính lương, Phiếu lương, Tạm ứng và Chi trả. */
export const payslipApi = {
  /**
   * Lấy danh sách phiếu lương có phân trang và bộ lọc (kỳ tháng, chi nhánh, trạng thái, từ khóa)
   * GET /api/payslips
   */
  async getPayslipsPaged(filter: PayslipQueryFilter = {}): Promise<PagedResult<PayslipSummaryDto>> {
    // Bước 1: Dựng query params phân trang và chuẩn hóa các tiêu chí lọc gửi lên Backend
    const params: Record<string, any> = {
      page: filter.page ?? 1,
      pageSize: filter.pageSize ?? 50,
    };

    if (filter.keyword && filter.keyword.trim() !== '') {
      params.keyword = filter.keyword.trim();
    }
    if (filter.periodMonth && filter.periodMonth.trim() !== '') {
      params.periodMonth = filter.periodMonth.trim();
    }
    if (filter.branchId && filter.branchId !== 'ALL' && filter.branchId !== 'all') {
      params.branchId = filter.branchId;
    }
    if (filter.employeeId && filter.employeeId.trim() !== '') {
      params.employeeId = filter.employeeId.trim();
    }
    if (filter.status && filter.status !== 'ALL') {
      // Enum BE: 1 = Unpaid, 3 = Paid
      if (filter.status === 'UNPAID' || filter.status === PayslipStatus.Unpaid || filter.status === 1) {
        params.status = 1;
      } else if (filter.status === 'PAID' || filter.status === PayslipStatus.Paid || filter.status === 3) {
        params.status = 3;
      }
    }

    // Bước 2: Gọi API lấy danh sách phiếu lương phân trang và kiểm tra kết quả trả về
    const res = await httpClient.get<ApiResponse<PagedResult<PayslipSummaryDto>>>('/payslips', {
      params,
    });

    if (res.data?.success && res.data.data) {
      return res.data.data;
    }

    throw new Error(res.data?.message || 'Không thể tải danh sách phiếu lương.');
  },

  /**
   * Xem chi tiết phiếu lương theo ID
   * GET /api/payslips/{id}
   */
  async getPayslipById(id: string): Promise<PayslipResponse> {
    const res = await httpClient.get<ApiResponse<PayslipResponse>>(`/payslips/${id}`);

    if (res.data?.success && res.data.data) {
      return res.data.data;
    }

    throw new Error(res.data?.message || `Không thể tải chi tiết phiếu lương #${id}.`);
  },

  /**
   * Tính toán và khởi tạo bảng lương hàng loạt cho kỳ tháng
   * POST /api/payslips/generate-batch
   */
  async generateMonthlyPayroll(data: GeneratePayrollBatchRequest): Promise<PayslipResponse[]> {
    // Bước 1: Dựng payload khởi tạo bảng lương theo kỳ tháng, chi nhánh và hình thức lương
    const payload: Record<string, any> = {
      periodMonth: data.periodMonth,
    };

    if (data.branchId && data.branchId !== 'ALL' && data.branchId !== 'all') {
      payload.branchId = data.branchId;
    }
    if (data.salaryTypeFilter && data.salaryTypeFilter !== 'ALL') {
      payload.salaryTypeFilter = data.salaryTypeFilter;
    }
    if (data.note) {
      payload.note = data.note;
    }

    // Bước 2: Gửi yêu cầu khởi tạo hàng loạt và trả về danh sách phiếu lương vừa tạo
    const res = await httpClient.post<ApiResponse<PayslipResponse[]>>(
      '/payslips/generate-batch',
      payload
    );

    if (res.data?.success && res.data.data) {
      return res.data.data;
    }

    throw new Error(res.data?.message || 'Không thể khởi tạo bảng tính lương.');
  },

  /**
   * Chi trả một phiếu lương đơn lẻ
   * POST /api/payslips/{id}/pay
   */
  async payPayslip(id: string, data: PayPayslipRequest): Promise<PayslipResponse> {
    const res = await httpClient.post<ApiResponse<PayslipResponse>>(`/payslips/${id}/pay`, data);

    if (res.data?.success && res.data.data) {
      return res.data.data;
    }

    throw new Error(res.data?.message || `Không thể chi trả phiếu lương #${id}.`);
  },

  /**
   * Tính toán lại bảng lương cho kỳ tháng (bảo lưu các phiếu đã chi trả, chỉ tính lại các phiếu chưa thanh toán)
   * POST /api/payslips/recalculate
   */
  async recalculatePayroll(data: GeneratePayrollBatchRequest): Promise<PayslipResponse[]> {
    // Bước 1: Dựng payload tính lại bảng lương cho kỳ tháng và phạm vi chi nhánh
    const payload: Record<string, any> = {
      periodMonth: data.periodMonth,
    };

    if (data.branchId && data.branchId !== 'ALL' && data.branchId !== 'all') {
      payload.branchId = data.branchId;
    }
    if (data.salaryTypeFilter && data.salaryTypeFilter !== 'ALL') {
      payload.salaryTypeFilter = data.salaryTypeFilter;
    }
    if (data.note) {
      payload.note = data.note;
    }

    // Bước 2: Gọi API tính lại các phiếu chưa thanh toán và trả về danh sách đã cập nhật
    const res = await httpClient.post<ApiResponse<PayslipResponse[]>>(
      '/payslips/recalculate',
      payload
    );

    if (res.data?.success && res.data.data) {
      return res.data.data;
    }

    throw new Error(res.data?.message || 'Không thể tính toán lại bảng lương.');
  },

  /**
   * Tạm ứng lương cho một phiếu lương
   * POST /api/payslips/{id}/advance
   */
  async advanceSalary(id: string, data: SalaryAdvanceRequest): Promise<PayslipResponse> {
    const res = await httpClient.post<ApiResponse<PayslipResponse>>(`/payslips/${id}/advance`, data);
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể tạo khoản tạm ứng lương.');
  },
};
