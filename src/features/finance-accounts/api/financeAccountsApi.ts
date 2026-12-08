import { financeHttpClient } from '../../../api/financeHttpClient';
import type { ApiResponse } from '../../../api/types';

/** Loại quỹ tài chính: Tài khoản ngân hàng (Bank), Két quầy thu ngân (Till), Két sắt chi nhánh (Safe). */
export type FinanceAccountType = 'Bank' | 'Till' | 'Safe';

/** Trạng thái kết nối tự động SePay của một tài khoản ngân hàng. */
export type SepayConnectionStatus = 'NotConfigured' | 'Connected' | 'Paused' | 'Error';

/** Thông tin một tài khoản ngân hàng hoặc két quỹ trả về từ Backend. */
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
  /** True nếu tài khoản ngân hàng đang là mặc định VietQR của chi nhánh/toàn hệ thống. */
  isDefaultForVietQr: boolean;
  sepayConnectionStatus: SepayConnectionStatus;
  sepayLastVerifiedAtUtc?: string | null;
  sepayLastError?: string | null;
  accountNumber?: string | null;
  /** True nếu tài khoản/két đã phát sinh giao dịch (khóa sửa định danh & khóa xóa). */
  hasTransactions?: boolean;
  canEditIdentity?: boolean;
  canDelete?: boolean;
  scope?: 'Branch' | 'Shared';
  canRename?: boolean;
  canToggleStatus?: boolean;
  toggleStatusBlockedReason?: string | null;
}

/** Dữ liệu gửi lên khi tạo mới hoặc cập nhật tài khoản ngân hàng / két quỹ. */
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

/** Kết quả kết nối hoặc xác thực SePay (trả về URL webhook và khóa xác thực 1 lần khi tạo mới). */
interface SepayConnectionResult {
  webhookUrl?: string;
  webhookAuthenticationKey?: string;
}

/** Một dòng lịch sử giao dịch chuyển khoản ngân hàng nhận từ SePay. */
interface SepayTransaction {
  id: string;
  orderCode?: string | null;
  /** Tên chi nhánh phát sinh đơn hàng. */
  branchName?: string | null;
  accountName?: string | null;
  accountNumber?: string | null;
  accountHolderName?: string | null;
  /** Tên chi nhánh chủ sở hữu tài khoản ngân hàng (có thể khác chi nhánh bán nếu dùng chung). */
  accountBranchName?: string | null;
  bankName?: string | null;
  bankTransactionId: string;
  transactionDate: string;
  amountIn: number;
  transactionContent: string;
  gateway: string;
  /** True nếu giao dịch đã được đối soát chéo 2 chiều qua API SePay. */
  verifiedBySepayApi: boolean;
}

/** Bộ lọc phân trang cho API tra cứu lịch sử giao dịch chuyển khoản SePay. */
interface SepayTransactionFilterParams {
  branchId?: string;
  financeAccountId?: string;
  keyword?: string;
  page?: number;
  pageSize?: number;
}

/** Trang kết quả phân trang lịch sử giao dịch SePay. */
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
  /** Lấy toàn bộ danh sách tài khoản ngân hàng và két quỹ của cửa hàng. */
  async list(): Promise<FinanceAccountItem[]> {
    const response = await financeHttpClient.get<ApiResponse<FinanceAccountItem[]>>('/finance-accounts');
    return response.data.data ?? [];
  },

  /** Lấy lịch sử giao dịch chuyển khoản SePay có phân trang theo chi nhánh / tài khoản. */
  async getSepayTransactions(
    params?: SepayTransactionFilterParams
  ): Promise<SepayTransactionPage> {
    const response = await financeHttpClient.get<ApiResponse<SepayTransactionPage>>(
      '/finance-accounts/sepay/transactions',
      {
        params: {
          branchId: params?.branchId || undefined,
          financeAccountId: params?.financeAccountId || undefined,
          keyword: params?.keyword?.trim() || undefined,
          page: params?.page ?? 1,
          pageSize: params?.pageSize ?? 10,
        },
      }
    );
    return (
      response.data.data ?? {
        items: [],
        totalCount: 0,
        page: params?.page ?? 1,
        pageSize: params?.pageSize ?? 10,
      }
    );
  },

  /** Tạo mới tài khoản ngân hàng hoặc két quỹ chi nhánh. */
  async create(payload: SaveFinanceAccountPayload): Promise<FinanceAccountItem> {
    const response = await financeHttpClient.post<ApiResponse<FinanceAccountItem>>(
      '/finance-accounts',
      payload
    );
    return response.data.data!;
  },

  /** Cập nhật thông tin tài khoản ngân hàng hoặc két quỹ. */
  async update(id: string, payload: SaveFinanceAccountPayload): Promise<FinanceAccountItem> {
    const response = await financeHttpClient.put<ApiResponse<FinanceAccountItem>>(
      `/finance-accounts/${id}`,
      payload
    );
    return response.data.data!;
  },

  /** Xóa mềm tài khoản ngân hàng hoặc két quỹ chưa phát sinh giao dịch. */
  async remove(id: string): Promise<void> {
    await financeHttpClient.delete(`/finance-accounts/${id}`);
  },

  /** Bật hoặc tắt trạng thái hoạt động của tài khoản / két quỹ. */
  async setStatus(id: string, isActive: boolean): Promise<void> {
    await financeHttpClient.patch(`/finance-accounts/${id}/status`, { isActive });
  },

  /** Kết nối tài khoản ngân hàng với SePay bằng API Token và nhận thông tin cấu hình Webhook. */
  async connectSepay(id: string, apiToken: string): Promise<SepayConnectionResult> {
    const response = await financeHttpClient.post<ApiResponse<SepayConnectionResult>>(
      `/finance-accounts/${id}/sepay/connect`,
      { apiToken }
    );
    return response.data.data!;
  },

  /** Tạm ngắt kết nối SePay (chuyển về VietQR xác nhận thủ công, giữ cấu hình cũ). */
  async disconnectSepay(id: string): Promise<void> {
    await financeHttpClient.delete(`/finance-accounts/${id}/sepay`);
  },

  /** Khôi phục lại kết nối SePay tự động cho tài khoản đã tạm ngắt. */
  async resumeSepay(id: string): Promise<void> {
    await financeHttpClient.post(`/finance-accounts/${id}/sepay/resume`);
  },

  /** Kiểm tra lại trạng thái kết nối thực tế của tài khoản với API SePay. */
  async verifySepay(id: string): Promise<SepayConnectionResult> {
    const response = await financeHttpClient.post<ApiResponse<SepayConnectionResult>>(
      `/finance-accounts/${id}/sepay/verify`
    );
    return response.data.data!;
  },
};
