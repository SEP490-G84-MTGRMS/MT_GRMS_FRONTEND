import type { AccountingModeFilter, LedgerTransaction } from '../types/cashbook.types';

export interface CashbookDraftFilter {
  searchQuery: string;
  transactionType: 'ALL' | 'RECEIPT' | 'PAYMENT';
  accountingMode: AccountingModeFilter;
  startDate: string;
  endDate: string;
}

export interface TaxBadgeMeta {
  badgeLabel: string;
  detailLabel: string;
  isCountedInTax: boolean;
}

/** Định dạng số tiền VNĐ làm tròn kèm ký hiệu "đ" */
export function formatVnd(value: number): string {
  return `${Math.round(value).toLocaleString('vi-VN')} đ`;
}

/** Định dạng thời gian ngắn dạng HH:mm dd/MM/yyyy cho bảng sổ quỹ */
export function formatDateTimeShort(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())} ${pad(date.getDate())}/${pad(
    date.getMonth() + 1
  )}/${date.getFullYear()}`;
}

/** Trả về khoảng ngày từ đầu tháng đến cuối tháng hiện tại theo chuẩn YYYY-MM-DD */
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

/** Đọc chi nhánh đang chọn từ thanh điều hướng topbar (lưu trong localStorage) */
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

/** Quy đổi phân loại thuế HKD sang nhãn hiển thị ở bảng và hộp thoại chi tiết */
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
