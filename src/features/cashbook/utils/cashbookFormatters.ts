import type { EnhancedAxiosError } from '../../../api/financeHttpClient';
import type {
  AccountingModeFilter,
  CounterpartyType,
  LedgerTransaction,
} from '../types/cashbook.types';

/** Trạng thái nháp của thanh lọc trên CashbookPage (chỉ áp dụng search/ngày khi bấm Tìm kiếm). */
export interface CashbookDraftFilter {
  searchQuery: string;
  transactionType: 'ALL' | 'RECEIPT' | 'PAYMENT';
  accountingMode: AccountingModeFilter;
  startDate: string;
  endDate: string;
}

/** Nhãn và cờ màu sắc hiển thị phân loại thuế HKD ở cột bảng và hộp thoại chi tiết. */
export interface TaxBadgeMeta {
  badgeLabel: string;
  detailLabel: string;
  isCountedInTax: boolean;
}

/** Nhãn tiếng Việt cho nhóm đối tượng nộp / nhận tiền (dùng ở mẫu in phiếu). */
export const COUNTERPARTY_TYPE_LABELS: Record<CounterpartyType, string> = {
  CUSTOMER: 'Khách hàng',
  SUPPLIER: 'Nhà cung cấp',
  EMPLOYEE: 'Nhân viên',
  TAX_AUTHORITY: 'Cơ quan thuế',
  INTERNAL: 'Nội bộ',
  OTHER: 'Khác',
};

/**
 * Trích xuất thông báo lỗi tiếng Việt từ response Axios (do financeHttpClient đã ánh xạ sẵn).
 * Tránh tình trạng catch rỗng làm mất nguyên nhân lỗi thật từ Backend (401, 403, 400, 500...).
 */
export function extractCashbookErrorMessage(error: unknown, fallbackMessage: string): string {
  const axiosError = error as EnhancedAxiosError | undefined;
  if (axiosError?.vietnameseMessage && axiosError.vietnameseMessage.trim()) {
    return axiosError.vietnameseMessage.trim();
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  return fallbackMessage;
}

/** Định dạng số tiền VNĐ làm tròn kèm ký hiệu "đ". */
export function formatVnd(value: number): string {
  return `${Math.round(value).toLocaleString('vi-VN')} đ`;
}

/** Định dạng thời gian ngắn dạng HH:mm dd/MM/yyyy cho bảng sổ quỹ. */
export function formatDateTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(
    date.getMonth() + 1
  )}/${date.getFullYear()}`;
}

/** Trả về khoảng ngày từ đầu tháng đến cuối tháng hiện tại theo chuẩn YYYY-MM-DD. */
export function getThisMonthRange(): { startDate: string; endDate: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const lastDay = new Date(year, month + 1, 0).getDate();
  const mm = String(month + 1).padStart(2, '0');
  return {
    startDate: `${year}-${mm}-01`,
    endDate: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

/** Đọc chi nhánh đang chọn từ thanh điều hướng topbar (lưu trong localStorage). */
export function getStoredBranch(): { id: string; name: string } {
  try {
    const raw = localStorage.getItem('mtgrms_active_branch');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.id) return { id: parsed.id, name: parsed.name || parsed.id };
    }
  } catch {
    // Bỏ qua nếu dữ liệu lưu cục bộ không hợp lệ
  }
  return { id: 'ALL', name: 'Toàn hệ thống' };
}

/** Quy đổi cờ tính thuế HKD sang đúng 2 nhãn gọn trên bảng và chi tiết phiếu. */
export function resolveTaxTreatmentMeta(tx: LedgerTransaction): TaxBadgeMeta {
  const isCountedInTax = Boolean(tx.isTaxApplicable);
  if (isCountedInTax) {
    return {
      badgeLabel: 'Tính thuế',
      detailLabel:
        tx.transactionType === 'PAYMENT'
          ? 'Tính vào chi phí được trừ khi tính thuế'
          : 'Tính vào doanh thu chịu thuế',
      isCountedInTax: true,
    };
  }
  return {
    badgeLabel: 'Không tính thuế',
    detailLabel: 'Không tính thuế',
    isCountedInTax: false,
  };
}
