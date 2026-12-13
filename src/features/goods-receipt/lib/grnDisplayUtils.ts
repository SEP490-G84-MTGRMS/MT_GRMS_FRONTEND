import type { BackendGoodsReceiptLineDto } from '../api/goodsReceiptApi';

export type CanonicalGrnStatus = 'DRAFT' | 'COMPLETED' | 'CANCELLED';

export interface GrnStatusBadgeMeta {
  label: string;
  bg: string;
  color: string;
  border: string;
}

export interface GroupedDetailBatchRow {
  lineId: string;
  branchStockId?: string;
  batchCode: string;
  expiryDate?: string;
  receivedQty: number;
}

export interface GroupedDetailItemRow {
  key: string;
  productId: string;
  productCode: string;
  productName: string;
  unitId?: string;
  unitName: string;
  conversionRate: number;
  receivedQty: number;
  unitPrice: number;
  discountAmount: number;
  lineAmount: number;
  hasBatches: boolean;
  batches: GroupedDetailBatchRow[];
  note?: string;
}

export const formatVnd = (val: number | null | undefined): string =>
  new Intl.NumberFormat('vi-VN').format(Math.round(Number(val) || 0));

/** Định dạng số tiền nguyên hiển thị trong ô input với dấu chấm phân tách hàng nghìn (vi-VN, VD: 358.621.923). */
export const formatMoneyInput = (val: number | null | undefined): string =>
  new Intl.NumberFormat('vi-VN').format(Math.max(0, Math.round(Number(val) || 0)));

/** Định dạng số tiền có thể chứa phần thập phân (VD: 12.500 hoặc 11.333,3333) theo chuẩn vi-VN. */
export const formatMoneyDecimal = (val: number | null | undefined, maxDecimals = 4): string =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: maxDecimals }).format(
    Math.max(0, Number(val) || 0)
  );

/** Chuyển chuỗi tiền đã format (VD: "358.621.923") về số nguyên không âm. */
export const parseMoneyInput = (raw: string): number => {
  const cleaned = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  return cleaned === '' ? 0 : Number(cleaned);
};

export const formatQuantity = (val: number | null | undefined): string =>
  new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(Number(val) || 0);

export const formatDateTimeVi = (iso?: string | null): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const formatDateVi = (iso?: string | null): string => {
  if (!iso) return '—';
  const raw = String(iso).slice(0, 10);
  const parts = raw.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

export const normalizeGrnStatus = (status?: string | null): CanonicalGrnStatus => {
  const s = (status || '').trim().toUpperCase();
  if (s === 'CANCELLED') return 'CANCELLED';
  if (s === 'COMPLETED' || s === 'CONFIRMED') return 'COMPLETED';
  return 'DRAFT';
};

export const getGrnStatusBadgeMeta = (status?: string | null): GrnStatusBadgeMeta => {
  const s = (status || '').trim().toUpperCase();
  if (s === 'TODAY') {
    return { label: 'Lịch nhận hôm nay', bg: '#f0f9ff', color: '#0369a1', border: '#bae6fd' };
  }
  if (s === 'DRAFT') {
    return { label: 'Bản nháp', bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
  }
  if (s === 'CANCELLED') {
    return { label: 'Đã hủy', bg: '#fef2f2', color: '#dc2626', border: '#fecaca' };
  }
  return { label: 'Đã nhập kho', bg: '#f0fdf4', color: '#15803d', border: '#bbf7d0' };
};

export const formatPaymentMethodLabel = (
  paymentMethod?: string | null,
  paidAmount = 0
): string => {
  if (!paidAmount || paidAmount <= 0 || !paymentMethod) {
    return 'Chưa thanh toán (Ghi công nợ)';
  }
  const normalized = paymentMethod.trim().toUpperCase();
  if (normalized === 'CASH') return 'Tiền mặt';
  if (normalized === 'BANK_TRANSFER' || normalized === 'BANK') return 'Chuyển khoản';
  return paymentMethod;
};

/**
 * Giá nhập thực tế sau giảm giá trên 1 đơn vị nhập (đã trừ giảm giá dòng & giảm giá toàn phiếu phân bổ).
 * Giữ nguyên độ chính xác thập phân (không làm tròn trước khi nhân số lượng) để khớp tuyệt đối công thức Backend.
 */
export const computeEffectiveReturnUnitPrice = (line: BackendGoodsReceiptLineDto): number => {
  const rate = Number(line.conversionRate) > 0 ? Number(line.conversionRate) : 1;
  const purchaseUnitCost = Number(line.purchaseUnitCost) || 0;
  if (purchaseUnitCost > 0) {
    return purchaseUnitCost * rate;
  }
  const qty = Number(line.receivedQty) || 0;
  if (qty > 0 && Number(line.lineAmount) > 0) {
    return Number(line.lineAmount) / qty;
  }
  return Math.max(0, Number(line.unitPrice) || 0);
};

/** Tính thành tiền dòng trả làm tròn 2 chữ số lẻ giống hệt Backend Math.Round(..., 2, AwayFromZero). */
export const computeReturnLineAmount = (returnQty: number, effectiveUnitPrice: number): number =>
  Math.round(Math.max(0, returnQty) * Math.max(0, effectiveUnitPrice) * 100) / 100;

/** Làm tròn số lượng tối đa 3 chữ số thập phân (tránh sai số dấu phẩy động JS). */
export const roundQty3 = (val: number): number =>
  Math.round(Math.max(0, Number(val) || 0) * 1000) / 1000;

/** Chuẩn hóa chuỗi nhập số không âm: cho phép tối đa maxDecimals số lẻ nếu allowDecimal = true, ngược lại chỉ nhận số nguyên. */
export const parseQtyInput = (
  raw: string,
  allowDecimal: boolean,
  maxDecimals = 3
): { display: string; value: number } | null => {
  if (!allowDecimal) {
    const cleaned = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    return { display: cleaned, value: cleaned === '' ? 0 : Number(cleaned) };
  }
  const parts = raw.replace(/,/g, '.').replace(/[^0-9.]/g, '').split('.');
  if (parts.length > 2) return null;
  const intPart = parts[0].replace(/^0+(?=\d)/, '');
  const display = parts[1] !== undefined ? `${intPart || '0'}.${parts[1].slice(0, maxDecimals)}` : intPart;
  const value = display === '' || display === '.' ? 0 : Number(display);
  return Number.isNaN(value) ? null : { display, value };
};

/** Phân loại trạng thái HSD theo ngày VN (UTC+7) và ngưỡng cận hạn của sản phẩm (mặc định 30 ngày). */
export const classifyBatchExpiry = (
  expiryIso?: string | null,
  nearExpiryThresholdDays?: number | null
): 'Expired' | 'NearExpiry' | 'Normal' => {
  const iso = String(expiryIso || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'Normal';
  const todayIso = new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const diffDays = Math.round(
    (Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86_400_000
  );
  if (diffDays < 0) return 'Expired';
  const threshold = Math.max(1, Number(nearExpiryThresholdDays) || 30);
  return diffDays <= threshold ? 'NearExpiry' : 'Normal';
};

/**
 * Gom các dòng chi tiết cùng (Product, Unit, UnitPrice) thành 1 dòng sản phẩm chính,
 * kèm danh sách lô (Mã lô, HSD, SL) ngay bên dưới đối với sản phẩm có quản lý theo lô.
 */
export const groupReceiptLinesForDisplay = (
  lines: BackendGoodsReceiptLineDto[]
): GroupedDetailItemRow[] => {
  const map = new Map<string, GroupedDetailItemRow>();

  for (const line of lines) {
    const isBatchRow = Boolean(line.hasBatches || line.batchCode || line.expiryDate);
    const key = isBatchRow
      ? `${line.productId}::${line.unitId || line.unitName}::${line.unitPrice}`
      : line.id;

    const existing = map.get(key);
    const batchEntry: GroupedDetailBatchRow | null =
      isBatchRow && (line.batchCode || line.expiryDate)
        ? {
            lineId: line.id,
            branchStockId: line.branchStockId,
            batchCode: line.batchCode?.trim() || '—',
            expiryDate: line.expiryDate,
            receivedQty: Number(line.receivedQty) || 0,
          }
        : null;

    if (existing) {
      existing.receivedQty += Number(line.receivedQty) || 0;
      existing.discountAmount += Number(line.discountAmount) || 0;
      existing.lineAmount += Number(line.lineAmount) || 0;
      existing.hasBatches = existing.hasBatches || isBatchRow;
      if (batchEntry) {
        existing.batches.push(batchEntry);
      }
      if (!existing.note && line.note) {
        existing.note = line.note;
      }
    } else {
      map.set(key, {
        key,
        productId: line.productId,
        productCode: line.productCode,
        productName: line.productName,
        unitId: line.unitId,
        unitName: line.unitName,
        conversionRate: Number(line.conversionRate) > 0 ? Number(line.conversionRate) : 1,
        receivedQty: Number(line.receivedQty) || 0,
        unitPrice: Number(line.unitPrice) || 0,
        discountAmount: Number(line.discountAmount) || 0,
        lineAmount: Number(line.lineAmount) || 0,
        hasBatches: isBatchRow,
        batches: batchEntry ? [batchEntry] : [],
        note: line.note,
      });
    }
  }

  return Array.from(map.values());
};
