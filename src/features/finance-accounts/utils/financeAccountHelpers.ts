import type { FinanceAccountType, SaveFinanceAccountPayload } from '../api/financeAccountsApi';

export const formatAccountMoney = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

/** Khởi tạo form mặc định khi thêm mới Ngân hàng hoặc Két quỹ */
export function createInitialAccountForm(
  type: FinanceAccountType,
  branchId: string | null
): SaveFinanceAccountPayload {
  if (type === 'Bank') {
    return {
      accountName: '',
      accountType: 'Bank',
      branchId,
      bankCode: 'VCB',
      bankName: 'Vietcombank',
      accountNumber: '',
      accountHolderName: '',
      isDefaultForVietQr: false,
      isActive: false,
    };
  }

  return {
    accountName: '',
    accountType: type,
    branchId,
    bankCode: undefined,
    bankName: undefined,
    accountNumber: undefined,
    accountHolderName: undefined,
    isDefaultForVietQr: false,
    isActive: true,
  };
}

interface HttpErrorShape {
  vietnameseMessage?: string;
  response?: {
    data?: {
      message?: string;
      errorCode?: string;
    };
  };
}

/** Trích xuất thông điệp lỗi tiếng Việt thân thiện từ lỗi API */
export function extractApiErrorMessage(caught: unknown, fallback: string): string {
  const err = caught as HttpErrorShape | undefined;
  return err?.vietnameseMessage || err?.response?.data?.message || fallback;
}
