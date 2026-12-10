import { financeHttpClient } from '../../../api/financeHttpClient';
import type { ApiResponse } from '../../../api/types';

/** Loại quỹ tài chính: Tài khoản ngân hàng (Bank), Két quầy thu ngân (Till), Két sắt chi nhánh (Safe). */
export type FinanceAccountType = 'Bank' | 'Till' | 'Safe';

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
  /** True nếu tài khoản ngân hàng đang là mặc định VietQR động của chi nhánh/toàn hệ thống. */
  isDefaultForVietQr: boolean;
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

/** Kết quả khởi tạo bù két quầy và két sắt mặc định cho chi nhánh. */
export interface EnsureBranchFundsResult {
  branchId: string;
  createdCount: number;
  funds: FinanceAccountItem[];
}

/**
 * Client gọi API quản lý Tài khoản ngân hàng (VietQR động), Két sắt và Két quầy.
 */
export const financeAccountsApi = {
  /** Lấy toàn bộ danh sách tài khoản ngân hàng và két quỹ của cửa hàng. */
  async list(): Promise<FinanceAccountItem[]> {
    const response = await financeHttpClient.get<ApiResponse<FinanceAccountItem[]>>('/finance-accounts');
    return response.data.data ?? [];
  },

  /** Tạo mới tài khoản ngân hàng hoặc két quỹ chi nhánh. */
  async create(payload: SaveFinanceAccountPayload): Promise<FinanceAccountItem> {
    const response = await financeHttpClient.post<ApiResponse<FinanceAccountItem>>(
      '/finance-accounts',
      payload
    );
    return response.data.data!;
  },

  /** Khởi tạo bù Két quầy và Két sắt mặc định cho chi nhánh nếu còn thiếu (idempotent). */
  async ensureBranchFunds(branchId: string): Promise<EnsureBranchFundsResult> {
    const response = await financeHttpClient.post<ApiResponse<EnsureBranchFundsResult>>(
      `/finance-accounts/branches/${branchId}/ensure-funds`
    );
    return response.data.data!;
  },

  /** Cập nhật thông tin tài khoản ngân hàng hoặc két quỹ (khi chưa phát sinh giao dịch). */
  async update(id: string, payload: SaveFinanceAccountPayload): Promise<FinanceAccountItem> {
    const response = await financeHttpClient.put<ApiResponse<FinanceAccountItem>>(
      `/finance-accounts/${id}`,
      payload
    );
    return response.data.data!;
  },

  /** Đổi tên hiển thị cho tài khoản ngân hàng hoặc két quỹ (hỗ trợ cả khi đã có giao dịch). */
  async rename(id: string, accountName: string): Promise<FinanceAccountItem> {
    const response = await financeHttpClient.patch<ApiResponse<FinanceAccountItem>>(
      `/finance-accounts/${id}/rename`,
      { accountName }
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

  /** Đặt tài khoản ngân hàng đang hoạt động của chi nhánh làm mặc định nhận VietQR tại POS. */
  async setDefaultVietQr(id: string): Promise<void> {
    await financeHttpClient.patch(`/finance-accounts/${id}/default-vietqr`);
  },
};
