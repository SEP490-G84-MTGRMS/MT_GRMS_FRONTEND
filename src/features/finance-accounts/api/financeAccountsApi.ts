import { financeHttpClient } from '../../../api/financeHttpClient';

export type FinanceAccountType = 'Bank' | 'Till' | 'Safe';
export type SepayConnectionStatus = 'NotConfigured' | 'Connected' | 'Paused' | 'Error';

export interface FinanceAccountItem {
  id: string;
  branchId?: string | null;
  branchName: string;
  accountName: string;
  accountType: FinanceAccountType;
  bankCode?: string | null;
  bankName?: string | null;
  maskedAccountNumber?: string | null;
  accountHolderName?: string | null;
  currentBalance: number;
  isActive: boolean;
  isDefaultForVietQr: boolean;
  sepayConnectionStatus: SepayConnectionStatus;
  sepayLastVerifiedAtUtc?: string | null;
  sepayLastError?: string | null;
  accountNumber?: string | null;
  hasTransactions?: boolean;
  canEditIdentity?: boolean;
  canDelete?: boolean;
}

export interface SaveFinanceAccountPayload {
  accountName: string;
  accountType: FinanceAccountType;
  branchId?: string | null;
  bankCode?: string;
  bankName?: string;
  accountNumber?: string;
  accountHolderName?: string;
  isDefaultForVietQr: boolean;
  isActive: boolean;
}

interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
}

export interface SepayConnectionResult {
  status: string;
  verifiedAtUtc?: string;
  webhookUrl?: string;
  webhookAuthenticationKey?: string;
}

export interface SepayTransaction {
  id: string;
  orderId?: string | null;
  orderCode?: string | null;
  branchId?: string | null;
  branchName?: string | null;
  financeAccountId?: string | null;
  accountName?: string | null;
  accountNumber?: string | null;
  accountHolderName?: string | null;
  accountBranchId?: string | null;
  accountBranchName?: string | null;
  bankName?: string | null;
  bankCode?: string | null;
  bankTransactionId: string;
  transactionDate: string;
  amountIn: number;
  transactionContent: string;
  referenceNumber?: string | null;
  gateway: string;
  verifiedBySepayApi: boolean;
}

export interface SepayTransactionFilterParams {
  branchId?: string;
  financeAccountId?: string;
  page?: number;
  pageSize?: number;
}

export interface SepayTransactionPage {
  items: SepayTransaction[];
  totalCount: number;
  page: number;
  pageSize: number;
}

/**
 * Client gọi API quản lý Tài khoản ngân hàng, Két sắt, Két quầy & SePay.
 */
export const financeAccountsApi = {
  async list(): Promise<FinanceAccountItem[]> {
    const response = await financeHttpClient.get<ApiResponse<FinanceAccountItem[]>>('/finance-accounts');
    return response.data.data ?? [];
  },

  async getSepayTransactions(
    params?: SepayTransactionFilterParams,
    page = 1,
    pageSize = 9
  ): Promise<SepayTransactionPage> {
    const response = await financeHttpClient.get<ApiResponse<SepayTransactionPage>>(
      '/finance-accounts/sepay/transactions',
      {
        params: {
          branchId: params?.branchId || undefined,
          financeAccountId: params?.financeAccountId || undefined,
          page: params?.page ?? page,
          pageSize: params?.pageSize ?? pageSize,
        },
      }
    );
    return response.data.data;
  },

  async create(payload: SaveFinanceAccountPayload): Promise<FinanceAccountItem> {
    const response = await financeHttpClient.post<ApiResponse<FinanceAccountItem>>(
      '/finance-accounts',
      payload
    );
    return response.data.data;
  },

  async update(id: string, payload: SaveFinanceAccountPayload): Promise<FinanceAccountItem> {
    const response = await financeHttpClient.put<ApiResponse<FinanceAccountItem>>(
      `/finance-accounts/${id}`,
      payload
    );
    return response.data.data;
  },

  async remove(id: string): Promise<void> {
    await financeHttpClient.delete(`/finance-accounts/${id}`);
  },

  async setStatus(id: string, isActive: boolean): Promise<void> {
    await financeHttpClient.patch(`/finance-accounts/${id}/status`, { isActive });
  },

  async connectSepay(id: string, apiToken: string): Promise<SepayConnectionResult> {
    const response = await financeHttpClient.post<ApiResponse<SepayConnectionResult>>(
      `/finance-accounts/${id}/sepay/connect`,
      { apiToken }
    );
    return response.data.data;
  },

  async disconnectSepay(id: string): Promise<void> {
    await financeHttpClient.delete(`/finance-accounts/${id}/sepay`);
  },

  async resumeSepay(id: string): Promise<void> {
    await financeHttpClient.post(`/finance-accounts/${id}/sepay/resume`);
  },

  async verifySepay(id: string): Promise<SepayConnectionResult> {
    const response = await financeHttpClient.post<ApiResponse<SepayConnectionResult>>(
      `/finance-accounts/${id}/sepay/verify`
    );
    return response.data.data;
  },
};
