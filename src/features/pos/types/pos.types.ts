/**
 * Data Transfer Objects (DTOs) for POS System
 * Designed for seamless mapping to C# / .NET backend (MT_GRMS_BACKEND)
 */

// ============================================================================
// Core POS Models & DTOs
// ============================================================================

/**
 * Product DTO in POS Catalog / Barcode scanner
 * C# Equivalent: PosProductDto / ProductDto
 */
export class ProductDTO {
  id: string = '';
  sku: string = '';
  barcode: string = '';
  name: string = '';
  imageUrl?: string;
  category: string = '';
  categoryName?: string;
  /** ĐVT tồn gốc (base) — quantityOnHand tính theo đơn vị này. */
  baseUnit: string = '';
  /** ĐVT nhập — hiển thị tồn giống màn Lô (vd Thùng). */
  stockDisplayUnit?: string;
  /** 1 ĐVT nhập = N ĐVT tồn. */
  purchaseToStockRate?: number;
  basePrice: number = 0;
  costPrice: number = 0;
  /** Tồn khả dụng bán (RULE-01) theo ĐVT tồn gốc — chỉ lô còn hạn. */
  quantityOnHand: number = 0;
  batchCode?: string;
  batchId?: string;
  expiryDate?: string;
  /** Phần trăm giảm giá cận date FEFO đang hiệu lực cho lô bán tự động ưu tiên đầu tiên. */
  fefoDiscountPercent?: number;
  /** Sản phẩm có bật quản lý theo lô / hạn sử dụng hay không. */
  hasBatches?: boolean;
  /** True nếu sản phẩm cho phép bán số lẻ thập phân (VD: 0.5 kg, 1.25 kg). */
  sellRawByWeight?: boolean;
  unitPrices?: Array<{
    unitId?: string;
    unitName: string;
    conversionRate: number;
    price: number;
    barcode?: string;
    isBaseUnit?: boolean;
  }>;

  constructor(init?: Partial<ProductDTO>) {
    Object.assign(this, init);
  }
}

/**
 * Cart Line Item DTO
 * C# Equivalent: PosCartItemDto / OrderItemDto
 */
export class CartItemDTO {
  id: string = '';
  product: ProductDTO = new ProductDTO();
  unit: string = '';
  unitId?: string;
  conversionRate?: number;
  quantity: number = 1;
  unitPrice: number = 0;
  discountPerItem: number = 0;
  discountType: 'vnd' | 'percent' = 'vnd';
  actualPrice: number = 0;
  totalAmount: number = 0;
  batchCode?: string;
  batchId?: string;
  fefoDiscountPercent?: number;
  expiryDate?: string;
  availableQty?: number;
  /** ID sản phẩm thật trong hệ thống khi dòng thêm tay tự khớp theo mã hàng / mã vạch */
  matchedProductId?: string;

  constructor(init?: Partial<CartItemDTO>) {
    Object.assign(this, init);
  }
}

/**
 * Customer Profile DTO
 * C# Equivalent: PosCustomerDto / CustomerDto
 */
export class CustomerDTO {
  id: string = '';
  code: string = '';
  name: string = '';
  phone: string = '';
  email?: string;
  address?: string;
  loyaltyPoints: number = 0;
  debtCount: number = 0;              // Số lần đã mua nợ
  currentDebt: number = 0;            // Nợ hiện tại chưa trả (VD: 120.000 đ)

  constructor(init?: Partial<CustomerDTO>) {
    Object.assign(this, init);
  }
}

/** Phân bổ số tiền theo từng phương thức trong chế độ thanh toán kết hợp (Tiền mặt / Chuyển khoản / Ghi nợ). */
export interface SplitPaymentState {
  cashAmount: number;
  bankAmount: number;
  debtAmount: number;
}

/** Một dòng phân bổ phương thức thanh toán gửi lên API tạo đơn POS. */
export interface PaymentSplitItem {
  method: 'CASH' | 'BANK' | 'CREDIT';
  amount: number;
}

/** Tùy chọn tài khoản ngân hàng đang hoạt động (chi nhánh hoặc toàn cửa hàng) cho dropdown nhận chuyển khoản POS. */
export interface PosBankAccountOption {
  id: string;
  accountName: string;
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountHolderName: string;
  scope: 'Branch' | 'Shared' | string;
  isDefaultForVietQr: boolean;
}

/**
 * Multi-Order Working Tab DTO
 * C# Equivalent: PosOrderTabDto / WorkingOrderDto
 */
export class OrderTabDTO {
  id: number = 1;
  name: string = 'Đơn 1';
  cart: CartItemDTO[] = [];
  customer: CustomerDTO | null = null;
  orderDiscountPercent: number = 0;
  couponCode: string = '';
  couponDiscount: number = 0;
  usePoints: boolean = false;
  pointsToRedeem?: number;
  note: string = '';
  paymentMethod: 'cash' | 'vietqr' | 'debt' | 'mixed' = 'cash';
  cashTendered: number = 0;
  splitPayment?: SplitPaymentState;
  selectedBankAccountId?: string;
  createdAt: string = '';

  constructor(init?: Partial<OrderTabDTO>) {
    Object.assign(this, init);
  }
}

/**
 * Dòng mặt hàng hiển thị trên phiếu hóa đơn nhiệt POS-58
 * C# Equivalent: ReceiptItemDto / OrderReceiptItemDto
 */
export class ReceiptItemDTO {
  name: string = '';
  unitName?: string;
  unitPrice: number = 0;
  quantity: number = 1;
  totalAmount: number = 0;
  isGift?: boolean;

  constructor(init?: Partial<ReceiptItemDTO>) {
    Object.assign(this, init);
  }
}

/**
 * Thông tin khách hàng trên phiếu hóa đơn nhiệt
 * C# Equivalent: ReceiptCustomerDto
 */
export class ReceiptCustomerDTO {
  name: string = '';
  phone: string = '';
  address?: string;
  loyaltyPoints?: number;

  constructor(init?: Partial<ReceiptCustomerDTO>) {
    Object.assign(this, init);
  }
}

/**
 * Dữ liệu in hóa đơn nhiệt POS-58 (khổ giấy 58mm)
 * C# Equivalent: PosReceiptDto / ReceiptDataDto
 */
export class ReceiptDataDTO {
  storeName: string = '';
  storeAddress: string = '';
  storePhone: string = '';
  hotline: string = '';
  orderCode: string = '';
  createdAt: string = '';
  cashierName: string = '';
  branchName: string = '';
  customer: ReceiptCustomerDTO | null = null;
  items: ReceiptItemDTO[] = [];
  totalItemAmount: number = 0;
  itemDiscountAmount?: number = 0;
  orderDiscountAmount: number = 0;
  voucherDiscountAmount?: number;
  appliedVoucherCode?: string;
  appliedPromotionSummary?: string;
  pointsDiscountAmount: number = 0;
  pointsRedeemed?: number;
  pointsAdjustmentLabel?: string;
  finalAmount: number = 0;
  paymentMethodText: string = 'Tiền mặt';
  paymentSplits?: PaymentSplitItem[];
  cashTendered?: number;
  debtAmount?: number;
  giftStockWarning?: string;

  constructor(init?: Partial<ReceiptDataDTO>) {
    Object.assign(this, init);
  }
}

// ============================================================================
// Shift Management DTOs (dùng chung với DenominationCounter)
// ============================================================================

/**
 * Currency Denomination Tally Item DTO (Kiểm đếm tiền mặt theo mệnh giá)
 * C# Equivalent: CashDenominationDto / DenominationItemDto
 */
export class DenominationItemDTO {
  value: number = 0;
  label: string = '';
  count: number = 0;

  constructor(init?: Partial<DenominationItemDTO>) {
    Object.assign(this, init);
  }
}

export type Product = ProductDTO;
export type CartItem = CartItemDTO;
export type Customer = CustomerDTO;
export type OrderTab = OrderTabDTO;
export type ReceiptData = ReceiptDataDTO;
export type DenominationItem = DenominationItemDTO;
export type PaymentMethod = 'cash' | 'vietqr' | 'debt' | 'mixed';

