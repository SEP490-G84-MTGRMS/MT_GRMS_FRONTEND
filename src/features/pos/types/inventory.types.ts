/**
 * Data Transfer Objects (DTO) cho màn Quản lý Hóa đơn bán lẻ POS.
 */

/** Phân bổ xuất/hoàn kho theo từng lô BranchStocks của một dòng hàng hóa đơn. */
export interface InvoiceStockAllocation {
  branchStockId: string;
  batchCode?: string;
  quantityBase: number;
  returnedBase: number;
  costPerBase?: number;
}

/** Dòng hàng hóa chi tiết thuộc hóa đơn bán lẻ. */
export class InvoiceItemDTO {
  itemId: string = '';
  productId: string = '';
  productName: string = '';
  sku: string = '';
  batchId?: string = '';
  stockAllocations?: InvoiceStockAllocation[] = [];
  unitName: string = 'Hộp';
  conversionRate?: number;
  quantity: number = 1;
  unitPrice: number = 0;
  actualPrice?: number;
  costPriceAtSale?: number;
  discountAmount: number = 0;
  totalAmount: number = 0;
  isGift?: boolean = false;
  promotionId?: string | null = null;

  constructor(init?: Partial<InvoiceItemDTO>) {
    Object.assign(this, init);
    if (init && init.totalAmount === undefined) {
      this.totalAmount = this.isGift
        ? 0
        : Math.max(0, this.quantity * this.unitPrice - this.discountAmount);
    }
  }
}

/** Hóa đơn bán lẻ tại quầy POS (Tiền mặt, VietQR, Ghi nợ, hoặc Thanh toán kết hợp). */
export class InvoiceDTO {
  orderUuid?: string = '';
  invoiceId: string = '';
  isOutsideShift?: boolean;
  createdAt: string = '';
  createdAtIso?: string = '';
  branchId: string = '';
  branchName: string = '';
  cashierId: string = '';
  cashierName: string = '';
  customerId?: string = '';
  customerName: string = 'Khách lẻ';
  customerPhone?: string = '';
  customerAddress?: string = '';
  customerLoyaltyPoints?: number = 0;
  note?: string = '';

  // Tổng tiền
  totalMerchandiseAmount: number = 0;
  totalDiscount: number = 0;
  finalPaidAmount: number = 0;
  cashTendered?: number = 0;
  changeAmount?: number = 0;

  // Khuyến mãi / Voucher / Điểm tích lũy
  appliedPromotionId?: string | null = null;
  appliedPromotionSummary?: string | null = null;
  promotionDiscountAmount?: number = 0;
  appliedVoucherCode?: string | null = null;
  voucherDiscountAmount?: number = 0;
  pointsRedeemed?: number = 0;
  pointsDiscountAmount?: number = 0;

  // Công nợ trên hóa đơn
  debtAmount: number = 0;
  paidDebtAmount: number = 0;

  // Phương thức thanh toán
  paymentMethod: 'VIETQR' | 'BANK' | 'CASH' | 'DEBT' | 'CREDIT' | 'MIXED' = 'VIETQR';
  paymentMethodLabel: string = 'Chuyển khoản VietQR';
  paymentSplits?: Array<{ method: 'CASH' | 'BANK' | 'VIETQR' | 'CREDIT' | 'DEBT'; amount: number }> = [];
  referenceCode?: string = '';
  overpaidAmount?: number = 0;
  overpaidRefunded?: boolean = false;

  // Trạng thái hóa đơn
  status: 'COMPLETED' | 'CANCELLED' | 'RETURNED' | 'PENDING_PAYMENT' = 'COMPLETED';
  statusLabel: string = 'Hoàn thành';

  // Danh sách dòng hàng
  items: InvoiceItemDTO[] = [];

  constructor(init?: Partial<InvoiceDTO>) {
    Object.assign(this, init);
  }
}
