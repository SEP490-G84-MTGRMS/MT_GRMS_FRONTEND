import type { FinanceAccountType, SaveFinanceAccountPayload } from '../api/financeAccountsApi';

export const SEPAY_WEBHOOK_URL =
  import.meta.env.VITE_SEPAY_WEBHOOK_URL || 'https://thviet.store/api/payments/sepay-webhook';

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

/** Tách thời điểm UTC từ Backend sang ngày và giờ Việt Nam (Asia/Ho_Chi_Minh) */
export function splitVnDateTime(dateStr: string | null | undefined): { date: string; time: string } {
  if (!dateStr) return { date: '—', time: '' };
  const raw = String(dateStr).trim();
  const hasOffset =
    raw.endsWith('Z') || raw.includes('+') || (raw.includes('-') && raw.lastIndexOf('-') > 10);
  const normalized = hasOffset ? raw : `${raw.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return { date: raw, time: '' };

  const date = parsed.toLocaleDateString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const time = parsed.toLocaleTimeString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  return { date, time };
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

/** Trích xuất mã lỗi nghiệp vụ (errorCode) từ response API nếu có */
export function extractApiErrorCode(caught: unknown): string | undefined {
  return (caught as HttpErrorShape | undefined)?.response?.data?.errorCode;
}
