import { financeHttpClient } from '../../../api/financeHttpClient';
import type { ApiResponse } from '../../../api/types';
import type {
  CustomerDto,
  CreateCustomerInput,
  UpdateCustomerInput,
  CollectDebtInput,
  CustomerKpiSummary,
  DebtFilterStatus,
  CustomerDebtLedgerDto,
} from '../types/customer.types';

export interface DebtRepaymentResult {
  cashbookEntryId: string;
  entryCode: string;
  repaidAmount: number;
  balanceBefore: number;
  remainingDebt: number;
}

interface BackendCustomerDebtLedgerItem {
  id: string;
  entryCode: string;
  customerId: string;
  entryType: string;
  amount: number;
  balanceBefore: number | null;
  balanceAfter: number | null;
  referenceCode: string;
  description: string;
  occurredAtUtc: string;
  paymentMethod?: string | null;
  totalIncreased?: number | null;
  totalDecreased?: number | null;
  currentBalance?: number | null;
  totalCount?: number | null;
}

/**
 * Customer CRM & Accounts Receivable (FE-08) API Service.
 * Khớp 1-1 với CustomersController & CustomerDebtController.
 */
export const customerApi = {
  /** Lấy danh sách khách hàng theo từ khóa, hạng thành viên và trạng thái công nợ. */
  async getCustomers(params?: {
    search?: string;
    tier?: string;
    debtStatus?: DebtFilterStatus;
  }): Promise<CustomerDto[]> {
    const res = await financeHttpClient.get<ApiResponse<CustomerDto[]>>('/customers', {
      params: {
        search: params?.search || undefined,
        tier: params?.tier && params.tier !== 'ALL' ? params.tier : undefined,
        debtStatus:
          params?.debtStatus && params.debtStatus !== 'ALL'
            ? params.debtStatus
            : undefined,
      },
    });

    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Không thể tải danh sách khách hàng từ máy chủ');
    }

    return res.data.data;
  },

  /** Lấy chi tiết hồ sơ khách hàng kèm hóa đơn nợ và lịch sử thu nợ gần đây. */
  async getCustomerById(id: string): Promise<CustomerDto | null> {
    const res = await financeHttpClient.get<ApiResponse<CustomerDto>>(`/customers/${id}`);
    if (!res.data.success || !res.data.data) {
      return null;
    }
    return res.data.data;
  },

  /** Tạo mới khách hàng. */
  async createCustomer(input: CreateCustomerInput): Promise<CustomerDto> {
    const res = await financeHttpClient.post<ApiResponse<CustomerDto>>('/customers', {
      phoneNumber: input.phoneNumber.trim(),
      fullName: input.fullName.trim(),
      email: input.email?.trim() || null,
      address: input.address?.trim() || null,
      membershipTier: input.membershipTier || 'Standard',
    });

    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Tạo khách hàng mới thất bại');
    }

    return res.data.data;
  },

  /** Cập nhật thông tin khách hàng. */
  async updateCustomer(id: string, input: UpdateCustomerInput): Promise<CustomerDto> {
    const res = await financeHttpClient.put<ApiResponse<CustomerDto>>(`/customers/${id}`, {
      fullName: input.fullName !== undefined ? input.fullName.trim() : undefined,
      email: input.email !== undefined ? input.email.trim() : undefined,
      address: input.address !== undefined ? input.address.trim() : undefined,
      membershipTier: input.membershipTier,
    });

    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Cập nhật khách hàng thất bại');
    }

    return res.data.data;
  },

  /**
   * Thu nợ khách hàng vào Két sắt (Safe) hoặc Tài khoản ngân hàng chưa bật SePay tự động.
   * Backend xác định loại quỹ thực từ FinanceAccounts và chặn Két quầy (Till) / Bank SePay.
   */
  async collectDebt(
    input: CollectDebtInput,
    getIdempotencyKey: (payload: object) => string
  ): Promise<DebtRepaymentResult> {
    if (input.amount <= 0) {
      throw new Error('Số tiền thu nợ phải lớn hơn 0 VNĐ');
    }

    const paymentSourceAccountId = input.targetAccountId;
    if (!paymentSourceAccountId) {
      throw new Error('Vui lòng chọn tài khoản nhận tiền đang hoạt động.');
    }

    const payload = {
      customerId: input.customerId,
      amount: input.amount,
      paymentSourceAccountId,
      notes: input.note?.trim() || undefined,
      referenceCode: input.transactionRef?.trim() || undefined,
    };
    const idempotencyKey = getIdempotencyKey(payload);

    const res = await financeHttpClient.post<ApiResponse<DebtRepaymentResult>>(
      '/customers/debt/repay',
      {
        ...payload,
        referenceCode: payload.referenceCode || `REC-${idempotencyKey}`,
      },
      {
        headers: {
          'Idempotency-Key': idempotencyKey,
        },
      }
    );

    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Giao dịch thu nợ không thành công');
    }

    return res.data.data;
  },

  /** Lấy tổng hợp KPI công nợ khách hàng (tổng hợp tại SQL). */
  async getKpiSummary(): Promise<CustomerKpiSummary> {
    const res = await financeHttpClient.get<ApiResponse<CustomerKpiSummary>>('/customers/debts/summary');
    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Không thể tải thống kê KPI công nợ');
    }
    return res.data.data;
  },

  /** Lấy lịch sử biến động công nợ (phát sinh mua nợ, thu nợ, trả hàng trừ nợ). */
  async getCustomerDebtLedger(customerId: string): Promise<CustomerDebtLedgerDto[]> {
    const res = await financeHttpClient.get<ApiResponse<BackendCustomerDebtLedgerItem[]>>(
      `/customers/debt/ledger/${customerId}`
    );

    if (!res.data.success || !res.data.data) {
      throw new Error(res.data.message || 'Không thể tải sổ biến động công nợ');
    }

    return res.data.data.map((entry) => {
      const isRepayment =
        entry.entryType === 'DebtRepayment' || entry.entryType === 'DEBT_REPAYMENT';
      const isReturnOffset =
        entry.entryType === 'GoodsReturnOffset' || entry.entryType === 'RETURN_OFFSET';
      const isDecrease = isRepayment || isReturnOffset;
      const pmUpper = (entry.paymentMethod || '').toUpperCase();
      const isBankMethod = pmUpper === 'BANK' || pmUpper === 'VIETQR' || pmUpper === 'TENANTBANK';

      return {
        id: entry.id,
        customerId: entry.customerId,
        entryType: entry.entryType,
        transactionType: isDecrease ? 'DEBT_DECREASE' : 'DEBT_INCREASE',
        amount: entry.amount,
        balanceBefore: entry.balanceBefore ?? undefined,
        balanceAfter: entry.balanceAfter ?? undefined,
        totalIncreased: entry.totalIncreased ?? undefined,
        totalDecreased: entry.totalDecreased ?? undefined,
        currentBalance: entry.currentBalance ?? undefined,
        totalCount: entry.totalCount ?? undefined,
        referenceDocId: isRepayment ? undefined : entry.referenceCode,
        paymentMethod: isRepayment ? (isBankMethod ? 'VietQR' : 'Cash') : undefined,
        cashTransactionCode: isRepayment ? entry.referenceCode || entry.entryCode : undefined,
        note: entry.description,
        createdAt: entry.occurredAtUtc,
      };
    });
  },
};
