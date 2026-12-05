import type { EnhancedAxiosError } from '../../../api/financeHttpClient';
import type {
  AccountingModeFilter,
  CounterpartyType,
  LedgerTransaction,
  ReferenceDocType,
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

/** Bảng dịch mã danh mục nghiệp vụ sang tên tiếng Việt (chỉ dùng fallback khi BE chưa có Category). */
export const CATEGORY_LABELS: Record<string, string> = {
  OWNER_DEPOSIT: 'Chủ nạp thêm vốn',
  OFF_POS_SALE: 'Thu bán hàng ngoài POS',
  INTERNAL_REIMBURSEMENT: 'Hoàn ứng nội bộ',
  BANK_INTEREST: 'Thu lãi tiền gửi ngân hàng',
  OTHER_INCOME: 'Thu nhập khác',
  OWNER_DRAW: 'Rút vốn chủ',
  TAX_PAYMENT: 'Nộp thuế nhà nước',
  ASSET_PURCHASE: 'Mua sắm trang thiết bị / Tài sản',
  UTILITY_ELECTRIC: 'Chi phí điện',
  UTILITY_WATER: 'Chi phí nước',
  RENT_EXPENSE: 'Chi phí thuê kho bãi, mặt bằng kinh doanh',
  TELECOM_INTERNET: 'Chi phí viễn thông / Internet',
  OUTSOURCED_SERVICE: 'Chi phí dịch vụ mua ngoài',
  OTHER_PAYMENT: 'Chi phí khác',
  SUPPLIER_PAYMENT: 'Thanh toán công nợ NCC',
  SHIFT_EXPENSE: 'Chi lặt vặt trong ca POS',
  SHIFT_OPENING_FLOAT: 'Tiền đầu ca tại két quầy',
  SHIFT_CASH_IN: 'Nạp tiền vào két quầy trong ca',
  RETURN_REFUND: 'Hoàn tiền đổi/trả hàng',
  DRAWER_SETUP: 'Chuyển tiền thiết lập két',
  TILL_TOP_UP: 'Bù tiền lẻ két quầy',
  SHIFT_HANDOVER: 'Bàn giao tiền cuối ca',
  INTERNAL_TRANSFER: 'Chuyển tiền nội bộ',
};

/** Nhãn tiếng Việt cho nhóm đối tượng nộp / nhận tiền (dùng ở mẫu in phiếu). */
export const COUNTERPARTY_TYPE_LABELS: Record<CounterpartyType, string> = {
  CUSTOMER: 'Khách hàng',
  SUPPLIER: 'Nhà cung cấp',
  EMPLOYEE: 'Nhân viên',
  TAX_AUTHORITY: 'Cơ quan thuế',
  INTERNAL: 'Nội bộ',
  OTHER: 'Khác',
};

/** Nhãn tiếng Việt cho loại chứng từ gốc kèm theo (dùng ở mẫu in phiếu). */
export const REFERENCE_DOC_LABELS: Record<ReferenceDocType, string> = {
  POS_ORDER: 'Hóa đơn bán hàng',
  PURCHASE_ORDER: 'Đơn nhập hàng NCC',
  SERVICE_EXPENSE: 'Phiếu chi vận hành',
  DEBT_PAYMENT: 'Thu nợ khách hàng',
  TAX_PAYMENT: 'Nộp thuế',
  INTERNAL_TRANSFER: 'Chuyển quỹ nội bộ',
  AUDIT: 'Kiểm kê quỹ',
  MANUAL: 'Chứng từ thủ công',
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

/** Quy đổi phân loại thuế HKD sang nhãn hiển thị ở bảng và hộp thoại chi tiết. */
export function resolveTaxTreatmentMeta(tx: LedgerTransaction): TaxBadgeMeta {
  const isCountedInTax =
    !tx.isVoided &&
    (tx.taxTreatment === 'TaxableRevenue' || tx.taxTreatment === 'DeductibleExpense');

  if (tx.isVoided) {
    return { badgeLabel: 'Đã hủy', detailLabel: 'Phiếu đã hủy (đã đảo sổ)', isCountedInTax: false };
  }

  switch (tx.taxTreatment) {
    case 'TaxableRevenue':
      return {
        badgeLabel: 'Doanh thu tính thuế',
        detailLabel: 'Tính vào doanh thu chịu thuế',
        isCountedInTax,
      };
    case 'DeductibleExpense':
      return {
        badgeLabel: 'Chi phí được trừ',
        detailLabel: 'Tính vào chi phí được trừ khi tính thuế',
        isCountedInTax,
      };
    case 'NonTaxableReceipt':
      return {
        badgeLabel: 'Không tính thuế',
        detailLabel: 'Khoản thu không tính thuế',
        isCountedInTax: false,
      };
    case 'NonDeductibleExpense':
      return {
        badgeLabel: 'Chi không trừ thuế',
        detailLabel: 'Không tính vào chi phí được trừ',
        isCountedInTax: false,
      };
    case 'InternalTransfer':
      return {
        badgeLabel: 'Chuyển nội bộ',
        detailLabel: 'Chuyển quỹ nội bộ (không tính thu/chi thuế)',
        isCountedInTax: false,
      };
    case 'TaxPayment':
      return {
        badgeLabel: 'Nộp thuế HKD',
        detailLabel: 'Nộp thuế HKD vào NSNN',
        isCountedInTax: false,
      };
    case 'ReviewRequired':
      return {
        badgeLabel: 'Cần rà soát',
        detailLabel: 'Cần rà soát phân loại thuế',
        isCountedInTax: false,
      };
    default:
      return { badgeLabel: 'Khác', detailLabel: 'Chưa phân loại', isCountedInTax: false };
  }
}
