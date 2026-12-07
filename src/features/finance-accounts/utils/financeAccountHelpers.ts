import type {
  FinanceAccountItem,
  FinanceAccountType,
  SaveFinanceAccountPayload,
} from '../api/financeAccountsApi';

export type FinanceAccountsTabKey = 'accounts' | 'drawers' | 'history' | 'guide';

export const SEPAY_WEBHOOK_URL =
  import.meta.env.VITE_SEPAY_WEBHOOK_URL || 'https://thviet.store/api/payments/sepay-webhook';

export const formatAccountMoney = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
  maximumFractionDigits: 0,
});

const SUBTAB_MAP: Record<string, FinanceAccountsTabKey> = {
  accounts: 'accounts',
  drawers: 'drawers',
  history: 'history',
  guide: 'guide',
};

/** Ánh xạ tham số URL ?subtab=... sang tab hợp lệ bằng bảng tra cứu O(1). */
export function resolveInitialTab(subtabParam: string | null): FinanceAccountsTabKey {
  if (!subtabParam) return 'accounts';
  return SUBTAB_MAP[subtabParam] ?? 'accounts';
}

/** Khởi tạo dữ liệu form mặc định khi thêm mới tài khoản ngân hàng. */
export function createInitialBankForm(branchId: string | null): SaveFinanceAccountPayload {
  return {
    accountName: '',
    accountType: 'Bank',
    branchId,
    bankCode: 'VCB',
    bankName: 'Vietcombank',
    accountNumber: '',
    accountHolderName: '',
    isDefaultForVietQr: Boolean(branchId),
    isActive: true,
  };
}

export interface BankStatusBadgeMeta {
  label: string;
  tone: 'ok' | 'err' | 'manual' | 'shared' | 'wait';
}

/** Xác định nhãn và màu trạng thái hiển thị cho một tài khoản ngân hàng. */
export function resolveBankStatusBadge(item: FinanceAccountItem): BankStatusBadgeMeta {
  if (!item.isActive) {
    return { label: 'Tạm ngưng', tone: 'wait' };
  }

  switch (item.sepayConnectionStatus) {
    case 'Connected':
      return { label: 'SePay tự động', tone: 'ok' };
    case 'Error':
      return { label: 'Lỗi SePay', tone: 'err' };
    default:
      if (item.scope === 'Shared' || !item.branchId) {
        return { label: 'Quỹ dùng chung', tone: 'shared' };
      }
      return { label: 'VietQR thủ công', tone: 'manual' };
  }
}

/** Trả về mô tả nghiệp vụ chuẩn theo thiết kế Sổ quỹ mới cho từng loại két. */
export function resolveCashFundDescription(accountType: FinanceAccountType): string {
  switch (accountType) {
    case 'Safe':
      return 'Quỹ tiền mặt của chủ cửa hàng: nhận bàn giao ca, lập phiếu thu/chi thủ công, chi phí vận hành, nộp thuế và chuyển quỹ nội bộ.';
    case 'Till':
      return 'Tiền mặt tại quầy POS: thu ngân mở ca, thu tiền bán hàng, nhận tiền lẻ nạp thêm từ Sổ quỹ và bàn giao cuối ca.';
    default:
      return 'Tài khoản ngân hàng nhận chuyển khoản và thanh toán.';
  }
}

/** Định dạng thời điểm UTC từ Backend sang giờ Việt Nam (Asia/Ho_Chi_Minh). */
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

/** Trích xuất thông điệp lỗi tiếng Việt thân thiện từ lỗi API. */
export function extractApiErrorMessage(caught: unknown, fallback: string): string {
  const err = caught as HttpErrorShape | undefined;
  return err?.vietnameseMessage || err?.response?.data?.message || fallback;
}

/** Trích xuất mã lỗi nghiệp vụ (errorCode) từ response API nếu có. */
export function extractApiErrorCode(caught: unknown): string | undefined {
  return (caught as HttpErrorShape | undefined)?.response?.data?.errorCode;
}
