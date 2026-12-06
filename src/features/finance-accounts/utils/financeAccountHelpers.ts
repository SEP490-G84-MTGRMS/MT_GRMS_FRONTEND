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

/** Đọc chi nhánh đang chọn từ localStorage (đồng bộ với thanh điều hướng trên cùng) */
export function readStoredActiveBranch(): { id: string; name: string } {
  try {
    const stored = localStorage.getItem('mtgrms_active_branch');
    if (stored) {
      const parsed = JSON.parse(stored);
      return { id: parsed.id || 'ALL', name: parsed.name || 'Toàn hệ thống' };
    }
  } catch {
    // Bỏ qua nếu dữ liệu lưu cục bộ bị hỏng
  }
  return { id: 'ALL', name: 'Toàn hệ thống' };
}

/** Định dạng thời điểm UTC từ Backend sang giờ Việt Nam (Asia/Ho_Chi_Minh) */
export function formatVnDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const raw = String(dateStr).trim();
  const hasOffset =
    raw.endsWith('Z') || raw.includes('+') || (raw.includes('-') && raw.lastIndexOf('-') > 10);
  const normalized = hasOffset ? raw : `${raw.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return raw;

  return parsed.toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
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
