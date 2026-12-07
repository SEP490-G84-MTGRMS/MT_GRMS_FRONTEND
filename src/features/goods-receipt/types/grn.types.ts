export type GrnStatus = 'DRAFT' | 'COMPLETED' | 'CANCELLED' | 'TODAY' | 'CONFIRMED';

export type GrnType = 'FROM_PO' | 'TODAY_DELIVERY';

export interface GrnBatchDetail {
  id: string;
  branchStockId?: string;
  batchCode: string;
  expiryDate: string;
  acceptedQty: number;
  availableBaseQty?: number;
  daysLeft?: number;
  isNearExpiry?: boolean;
}

export interface GrnItemDetail {
  id: string;
  productId?: string;
  unitId?: string;
  conversionRate?: number;
  productCode: string;
  productName: string;
  unit: string;
  orderedQty: number;
  receivedQty: number;
  acceptedQty?: number;
  differenceQty: number;
  hasBatches?: boolean; // Gợi ý từ Product catalog
  /** Cho phép nhập số lượng thập phân (kế thừa cờ SellRawByWeight từ Master sản phẩm) */
  sellRawByWeight?: boolean;
  /** User tick trên phiếu: bật thì bắt buộc MFG + EXP */
  manageBatch?: boolean;
  /** Dòng tách lô từ dòng PO gốc — có thể xóa */
  isSplitLine?: boolean;
  batches?: GrnBatchDetail[];
  unitPrice: number;
  discountAmount?: number;
  lineTotal: number;
  batchCode?: string;
  expiryDate?: string;
  branchStockId?: string;
  availableBaseQty?: number;
  note?: string;
}

export type GrnRemainingOption = 'cancel' | 'backorder';
export type PoStatusPreview = 'COMPLETED' | 'PARTIALLY_RECEIVED';

export interface GoodsReceiptListItem {
  id: string;
  code: string; // GRN-20261008-01 hoặc PO-20261009-001
  type: GrnType;
  typeLabel: string; // 'Từ PO' | 'Lịch hôm nay'
  receiveDate: string; // Chuỗi hiển thị: 09/10/2026 (Hôm nay 08:00)
  rawDate: string; // YYYY-MM-DD để lọc theo ngày
  branchId: string; // BR-01, BR-02, DC-01
  branchName: string; // BR-01 (CH Nguyễn Trãi)
  supplierId: string;
  supplierName: string; // TươiSạch (SUP-001)
  supplierCode: string; // SUP-001
  poReference: string; // PO-20261009-001
  lineCount: number;
  totalAmount: number; // VNĐ
  status: GrnStatus;
  receiverName: string; // Họ tên người nhận / kiểm đếm
  confirmedByName?: string; // Họ tên người xác nhận nhập kho
  items: GrnItemDetail[];
  notes?: string;
}

export type GrnFilterTab = 'ALL' | 'TODAY' | 'DRAFT' | 'COMPLETED';

export interface GrnFilterState {
  keyword: string;
  branchId: string; // 'ALL' hoặc 'BR-01' | 'BR-02' | 'DC-01'
  supplierId: string; // 'ALL' hoặc tên/mã NCC
  status: string; // 'ALL' hoặc GrnStatus
  dateFrom: string; // YYYY-MM-DD
  dateTo: string; // YYYY-MM-DD
  tab: GrnFilterTab;
  pageIndex: number;
  pageSize: number;
}

export type UserRole = 'store_owner' | 'employee';

export type PaymentTerm = string;

export type PaymentMethod = 'Credit' | 'Cash' | 'Bank';

export interface PoLookupOption {
  id: string;
  poCode: string;
  branchId: string;
  branchCode?: string;
  branchName: string;
  supplierId: string;
  supplierName: string;
  supplierCode: string;
  orderDate: string;
  expectedDeliveryDate: string;
  items: GrnItemDetail[];
  notes?: string;
}

export interface GrnCostSummary {
  goodsTotal: number;
  landedCost: number;
  discountAmount: number;
  vatPercent: number;
  vatAmount: number;
  grandTotal: number;
}

export interface GrnFormData {
  id?: string;
  grnNo: string;
  branchId: string;
  branchName: string;
  poReference: string;
  supplierId: string;
  supplierName: string;
  supplierCode: string;
  receiptTime: string;
  invoiceNo: string;
  createdBy: string;
  paymentTerm: PaymentTerm;
  paymentMethod: PaymentMethod;
  notes: string;
  items: GrnItemDetail[];
  costs: GrnCostSummary;
  status: GrnStatus;
}

export interface GrnDetailItem extends GrnItemDetail {
  landedCostPerUnit?: number;
  newUnitCost?: number;
  retailPrice?: number;
  marginPercent?: number;
  isCatchWeight?: boolean;
  isGift?: boolean;
  remainingOption?: GrnRemainingOption;
}

export interface GrnPostSettings {
  createApInvoice: boolean;
  printShelfLabels: boolean;
  attachmentName?: string;
  attachmentSize?: string;
}
