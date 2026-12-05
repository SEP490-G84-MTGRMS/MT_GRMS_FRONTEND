import { httpClient } from '../../../api/httpClient';
import { mapProblemDetailsToVietnamese } from '../../../api/problemDetailsMapper';
import { generateUuidV7 } from '../../../utils/uuid';
import type { Product, Customer, ReceiptData } from '../types/pos.types';
import type { InvoiceDTO, InvoiceItemDTO, PreOrderDTO } from '../types/inventory.types';

/** Quy đổi tồn base → ĐVT nhập (giống màn Lô). */
export const toPurchaseQty = (stockQty: number, rate?: number): number => {
  const r = Number(rate) > 0 ? Number(rate) : 1;
  return Math.round((stockQty / r) * 1000) / 1000;
};

/**
 * Hiển thị tồn kho linh hoạt theo ĐVT đang chọn trên giỏ hàng POS:
 * - ĐVT cơ bản (rate <= 1): hiển thị tổng tồn theo ĐVT cơ bản (vd: 284 Gói / 284 Chai).
 * - ĐVT quy đổi lớn (rate > 1): hiển thị số đơn vị nguyên + phần lẻ nếu có (vd: 9 Thùng 30 gói (lẻ 14 Gói)).
 */
export const formatPosStockByUnit = (
  baseQty: number,
  selectedUnitName: string,
  conversionRate?: number,
  baseUnitName?: string
): string => {
  const safeBaseQty = Math.max(0, Number(baseQty) || 0);
  const rate = Number(conversionRate) > 0 ? Number(conversionRate) : 1;
  const unit = (selectedUnitName || baseUnitName || '').trim();
  const baseUnit = (baseUnitName || '').trim();

  if (rate <= 1) {
    const qtyText = safeBaseQty.toLocaleString('vi-VN', { maximumFractionDigits: 3 });
    return unit ? `${qtyText} ${unit}` : qtyText;
  }

  const wholeUnits = Math.floor(safeBaseQty / rate);
  const remainder = Math.round((safeBaseQty - wholeUnits * rate) * 1000) / 1000;
  const wholeText = wholeUnits.toLocaleString('vi-VN');
  const mainLabel = unit ? `${wholeText} ${unit}` : wholeText;

  if (remainder > 0 && baseUnit && baseUnit.toLowerCase() !== unit.toLowerCase()) {
    const remText = remainder.toLocaleString('vi-VN', { maximumFractionDigits: 3 });
    return `${mainLabel} (lẻ ${remText} ${baseUnit})`;
  }

  return mainLabel;
};

/** Trích xuất thông báo lỗi cụ thể từ response backend (hoặc fallback). */
export const extractPosApiError = (error: unknown, fallback: string): string => {
  if (!error) return fallback;
  const axiosErr = error as {
    response?: {
      status?: number;
      data?: {
        message?: string;
        detail?: string;
        title?: string;
        errors?: Record<string, string[]>;
      };
    };
    message?: string;
  };
  const data = axiosErr.response?.data;
  if (data?.errors && typeof data.errors === 'object') {
    const validationErrors = Object.values(data.errors).flat().filter(Boolean);
    if (validationErrors.length > 0) {
      return validationErrors.join(' | ');
    }
  }
  if (typeof data?.message === 'string' && data.message.trim()) {
    return data.message;
  }
  if (typeof data?.detail === 'string' && data.detail.trim()) {
    return data.detail;
  }
  if (axiosErr.response) {
    return mapProblemDetailsToVietnamese(error);
  }
  if (typeof axiosErr.message === 'string' && axiosErr.message.trim()) {
    return axiosErr.message;
  }
  return fallback;
};

export interface RawBranchProductUnitDto {
  unitId?: string;
  id?: string;
  unitName: string;
  conversionRate?: number | string;
  price?: number | string;
  barcode?: string | null;
  isBaseUnit?: boolean;
}

export interface RawBranchProductDto {
  productId?: string;
  id?: string;
  sku?: string;
  productCode?: string;
  barcode?: string;
  name?: string;
  productName?: string;
  imageUrl?: string;
  shelfLocation?: string;
  category?: string | { id?: string | number; name?: string } | null;
  categoryId?: string | number;
  categoryID?: string | number;
  categoryName?: string;
  stockUnit?: string;
  baseUnit?: string;
  unit?: string;
  stockDisplayUnit?: string;
  purchaseToStockRate?: number | string;
  retailPrice?: number;
  basePrice?: number;
  sellingPrice?: number;
  costPrice?: number;
  currentStock?: number | string;
  quantityOnHand?: number | string;
  autoFefoDiscountPercent?: number | string;
  hasBatches?: boolean;
  batchCode?: string | null;
  expiryDate?: string | null;
  primarySupplierName?: string | null;
  unitPrices?: RawBranchProductUnitDto[];
}

interface RawCustomerDto {
  id: string;
  customerCode?: string;
  code?: string;
  fullName?: string;
  name?: string;
  phoneNumber?: string;
  phone?: string;
  email?: string;
  address?: string;
  gender?: string;
  membershipTier?: string;
  loyaltyPoints?: number;
  rewardPoints?: number;
  currentDebtAR?: number;
  currentDebt?: number;
  totalDebt?: number;
  debtOrderCount?: number;
  totalDebtPurchased?: number;
  note?: string;
}

export interface RawOrderStockAllocationDto {
  branchStockId: string;
  batchCode?: string;
  BatchCode?: string;
  quantityBase: number;
  QuantityBase?: number;
  returnedBase: number;
  ReturnedBase?: number;
  costPerBase?: number;
}

export interface OrderItemResponse {
  id: string;
  productId: string;
  productName: string;
  barcode?: string;
  unitName?: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  actualPrice: number;
  costPriceAtSale?: number;
  totalLineAmount: number;
  batchCode?: string;
  batchId?: string | null;
  stockAllocations?: RawOrderStockAllocationDto[];
  conversionRate?: number;
  isGift?: boolean;
  promotionId?: string | null;
}

export interface RawOrderItemDto extends Partial<OrderItemResponse> {
  sku?: string;
  CostPriceAtSale?: number;
  BatchCode?: string;
  BatchId?: string | null;
  StockAllocations?: RawOrderStockAllocationDto[];
}

export interface OrderResponse {
  id: string;
  orderCode: string;
  branchId: string;
  branchName?: string;
  customerId?: string;
  customerName?: string;
  orderDate: string;
  totalAmount: number;
  discountAmount: number;
  finalAmount: number;
  cashTendered: number;
  changeAmount: number;
  depositAmount?: number;
  debtAmount?: number;
  paymentMethod: string;
  paymentSplits?: Array<{ method: 'CASH' | 'BANK' | 'CREDIT'; amount: number }>;
  paymentStatus: string;
  status: string;
  items: OrderItemResponse[];
  appliedPromotionId?: string | null;
  appliedPromotionSummary?: string | null;
  promotionDiscountAmount?: number;
  appliedVoucherCode?: string | null;
  voucherDiscountAmount?: number;
  pointsRedeemed?: number;
  pointsDiscountAmount?: number;
  giftStockWarning?: string | null;
}

export interface RawOrderDto extends Partial<Omit<OrderResponse, 'id' | 'orderCode' | 'items' | 'paymentSplits'>> {
  id: string;
  orderCode: string;
  shiftId?: string | null;
  cashierId?: string;
  cashierName?: string;
  fulfilledByCashierName?: string;
  fulfilledAt?: string;
  fulfilledAtUtc?: string;
  customerPhone?: string;
  createdAt?: string;
  expectedPickupDate?: string | null;
  fulfillmentNote?: string | null;
  note?: string | null;
  isOutsideShift?: boolean;
  isPreOrder?: boolean;
  orderOrigin?: string;
  returnedAmount?: number;
  remainingAmount?: number;
  referenceCode?: string;
  paymentSplits?: Array<{ method: string; amount: number }>;
  items?: RawOrderItemDto[];
}

export interface PublicQrConfigDto {
  paymentAccountId?: string;
  bankCode?: string;
  bankName?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  tenantPrefix?: string;
  isActive?: boolean;
  isSepayEnabled?: boolean;
  verificationMode?: 'SEPAY_AUTO' | 'MANUAL' | string;
}

export interface CheckOrderPaymentStatusDto {
  isPaid?: boolean;
  status?: string;
  paymentStatus?: string;
  finalAmount?: number;
  depositAmount?: number;
  remainingAmount?: number;
}

export interface PosInventoryBatchDto {
  batchId: string;
  batchCode: string;
  mfgDate?: string | null;
  expiryDate?: string | null;
  daysLeft?: number | null;
  quantityOnHand: number;
  reservedQty: number;
  availableQty: number;
  status: string;
  fefoDiscountPercent?: number;
  isFefoDiscountActive?: boolean;
}

export interface PosSellablePackageDto {
  id: string;
  internalCode: string;
  barcode?: string | null;
  netWeight: number;
  sellingPrice: number;
  status: string;
  expiryDate?: string | null;
}

export interface OrderItemCreateDto {
  productId: string;
  quantity: number;
  unitPrice: number;
  discountAmount?: number;
  productName?: string;
  unitId?: string;
  unitName?: string;
  isGift?: boolean;
  promotionId?: string | null;
  batchId?: string | null;
  packageId?: string | null;
  expiryDate?: string | null;
}

export interface OrderCreateRequest {
  branchId: string;
  customerId?: string | null;
  paymentMethod: string;
  paymentSplits?: Array<{ method: 'CASH' | 'BANK' | 'CREDIT'; amount: number }>;
  items: OrderItemCreateDto[];
  cashTendered?: number | null;
  discountAmount?: number | null;
  managerBypassCode?: string | null;
  note?: string | null;
  creatorRole?: string | null;
  cashierName?: string | null;
  shiftId?: string | null;
  pointsRedeemed?: number | null;
  voucherCode?: string | null;
  appliedPromotionId?: string | null;
  appliedPromotionSummary?: string | null;
  promotionDiscountAmount?: number | null;
  voucherDiscountAmount?: number | null;
  pointsDiscountAmount?: number | null;
  isPendingPayment?: boolean;
}

export interface PreOrderCreateRequest {
  branchId: string;
  customerId?: string | null;
  customerName?: string;
  customerPhone?: string;
  depositAmount: number;
  paymentMethod: string;
  expectedPickupDate?: string | null;
  note?: string | null;
  cashierName?: string | null;
  shiftId?: string | null;
  discountAmount?: number;
  appliedPromotionId?: string | null;
  appliedPromotionSummary?: string | null;
  promotionDiscountAmount?: number;
  items: Array<{
    productId: string;
    productName: string;
    unitId?: string;
    unitName?: string;
    conversionRate?: number;
    quantity: number;
    unitPrice: number;
    isGift?: boolean;
    promotionId?: string | null;
  }>;
}

export interface FulfillPreOrderRequest {
  paymentMethod: string;
  amountPaid: number;
  debtAmount?: number;
  paymentSplits?: Array<{ method: string; amount: number }>;
  note?: string;
  cashierName?: string;
  shiftId?: string;
}

export interface CancelOrderRequest {
  reason: string;
  note?: string;
  userRole?: string;
}

export interface ReturnExchangeRequest {
  returnedItems: Array<{
    productId: string;
    quantity: number;
    unitPrice: number;
    unitName?: string;
    condition?: 'Restock' | 'Damaged';
    orderDetailId?: string;
    batchId?: string;
    isGift?: boolean;
  }>;
  newItems: Array<{
    productId: string;
    quantity: number;
    unitPrice: number;
    unitName?: string;
    unitId?: string;
    conversionRate?: number;
    discountAmount?: number;
  }>;
  settlementMethod: string;
  reason?: string;
  note?: string;
  cashFundSource?: 'SHIFT' | 'SAFE';
}

export interface OrderListQueryParams {
  pageIndex?: number;
  pageSize?: number;
  branchId?: string;
  status?: string;
  includePendingPayment?: boolean;
  searchTerm?: string;
  fromDate?: string;
  toDate?: string;
}

export interface OwnerUnsettledSummaryResponse {
  unsettledOrdersCount: number;
  cashRevenue: number;
  bankRevenue: number;
  totalRevenue: number;
  earliestOrderTimeUtc?: string | null;
  latestOrderTimeUtc?: string | null;
}

export interface PrintOrderResponse {
  success: boolean;
  message: string;
}

export interface BarcodeProductResponse extends RawBranchProductDto {
  stockQuantity?: number;
  units?: Array<RawBranchProductUnitDto & { conversionFactor?: number | string }>;
}

export interface ReceiptPrintPayload extends Partial<ReceiptData> {
  orderId?: string;
}

const mapBranchProductToPos = (p: RawBranchProductDto): Product => {
  const rawCategory = p.category;
  const categoryId =
    p.categoryId ?? p.categoryID ?? (typeof rawCategory === 'object' && rawCategory ? rawCategory.id : undefined);
  const categoryName =
    p.categoryName ||
    (typeof rawCategory === 'object' && rawCategory ? rawCategory.name : undefined) ||
    (typeof rawCategory === 'string' ? rawCategory : '') ||
    'Chưa phân loại';

  const unitPrices = Array.isArray(p.unitPrices)
    ? p.unitPrices.map((u) => ({
        unitId: u.unitId || u.id,
        unitName: u.unitName,
        conversionRate: Number(u.conversionRate ?? 1),
        price: Number(u.price ?? 0),
        barcode: u.barcode || undefined,
        isBaseUnit: Boolean(u.isBaseUnit),
      }))
    : undefined;

  const stockUnit = (
    p.stockUnit ||
    unitPrices?.find((u) => u.isBaseUnit)?.unitName ||
    p.baseUnit ||
    'Cái'
  ).trim();
  const displayUnit = (p.unit || p.stockDisplayUnit || stockUnit).trim();
  let rate = Number(p.purchaseToStockRate ?? 0);
  if (!(rate > 0) && unitPrices?.length) {
    const matched = unitPrices.find(
      (u) => String(u.unitName).trim().toLowerCase() === displayUnit.toLowerCase()
    );
    rate = Number(matched?.conversionRate) > 0 ? Number(matched?.conversionRate) : 1;
  }
  if (!(rate > 0)) rate = 1;

  return {
    id: p.productId || p.id || '',
    sku: p.sku || p.productCode || '',
    barcode: p.barcode || '',
    name: p.name || p.productName || '',
    imageUrl: p.imageUrl,
    spec: '',
    shelfLocation: p.shelfLocation,
    category: String(categoryId ?? categoryName),
    categoryName,
    baseUnit: stockUnit,
    stockDisplayUnit: displayUnit,
    purchaseToStockRate: rate,
    basePrice: p.retailPrice ?? p.basePrice ?? p.sellingPrice ?? 0,
    costPrice: p.costPrice || 0,
    quantityOnHand: Number(p.currentStock ?? p.quantityOnHand ?? 0),
    fefoDiscountPercent: Number(p.autoFefoDiscountPercent ?? 0),
    hasBatches:
      p.hasBatches !== undefined
        ? Boolean(p.hasBatches)
        : Boolean(p.expiryDate || p.batchCode || Number(p.autoFefoDiscountPercent ?? 0) > 0),
    batchCode: p.batchCode || undefined,
    expiryDate: p.expiryDate || undefined,
    unitPrices,
  };
};

/**
 * Endpoint sản phẩm theo chi nhánh có thể trả nhiều dòng cho cùng một sản phẩm
 * (mỗi dòng tương ứng một nguồn NCC). POS chỉ bán theo ProductId, vì vậy phải
 * gom lại trước khi hiển thị để ô tìm kiếm và danh mục Bán thường không bị lặp.
 */
export const mapUniqueBranchProductsToPos = (items: RawBranchProductDto[]): Product[] => {
  const uniqueProducts = new Map<string, Product>();

  for (const item of items) {
    const product = mapBranchProductToPos(item);
    const key = String(product.id || product.sku || product.barcode).trim().toLowerCase();
    if (key && !uniqueProducts.has(key)) {
      uniqueProducts.set(key, product);
    }
  }

  return Array.from(uniqueProducts.values());
};

const extractPagedList = <T>(responseData: unknown): T[] => {
  const envelope = responseData as { data?: { items?: T[] } | T[] } | T[] | null | undefined;
  if (Array.isArray(envelope)) return envelope;
  const inner = envelope?.data;
  if (Array.isArray(inner)) return inner;
  if (inner && typeof inner === 'object' && Array.isArray((inner as { items?: T[] }).items)) {
    return (inner as { items: T[] }).items;
  }
  return [];
};

export const posOrderApi = {
  /**
   * Lấy danh sách sản phẩm kinh doanh tại chi nhánh từ Backend CSDL.
   * Yêu cầu nạp từ /branches/{branchId}/products (Status=Active).
   */
  getAllProducts: async (branchId?: string, signal?: AbortSignal): Promise<Product[]> => {
    if (!branchId) return [];
    const res = await httpClient.get(`/branches/${branchId}/products`, {
      params: { PageSize: 500, Status: 'Active' },
      signal,
    });
    return mapUniqueBranchProductsToPos(extractPagedList<RawBranchProductDto>(res.data));
  },

  /** Tìm nhanh sản phẩm tại chi nhánh theo từ khóa/mã vạch. */
  searchBranchProducts: async (branchId: string, searchTerm: string): Promise<Product[]> => {
    if (!branchId || !searchTerm.trim()) return [];
    const res = await httpClient.get(`/branches/${branchId}/products`, {
      params: { SearchTerm: searchTerm.trim(), Status: 'Active', PageSize: 20 },
    });
    return mapUniqueBranchProductsToPos(extractPagedList<RawBranchProductDto>(res.data));
  },

  /** Lấy danh sách toàn bộ khách hàng từ Backend. */
  getAllCustomers: async (): Promise<Customer[]> => {
    const res = await httpClient.get('/customers');
    const rawList = extractPagedList<RawCustomerDto>(res.data);
    return rawList.map((c) => ({
      id: c.id,
      code: c.customerCode || c.code || '',
      name: c.fullName || c.name || '',
      phone: c.phoneNumber || c.phone || '',
      email: c.email || '',
      address: c.address || '',
      area: 'Hà Nội',
      ward: '',
      gender: (c.gender === 'Nữ' ? 'Nữ' : 'Nam') as Customer['gender'],
      group: c.membershipTier || 'Khách hàng',
      loyaltyPoints: c.loyaltyPoints ?? c.rewardPoints ?? 0,
      membershipTier: (c.membershipTier === 'Silver' ||
        c.membershipTier === 'Gold' ||
        c.membershipTier === 'VIP'
        ? c.membershipTier
        : 'Standard') as Customer['membershipTier'],
      currentDebt: c.currentDebtAR ?? c.currentDebt ?? c.totalDebt ?? 0,
      debtCount: c.debtOrderCount ?? 0,
      totalDebtPurchased: c.totalDebtPurchased ?? 0,
      note: c.note || '',
    }));
  },

  /** Tạo đơn hàng bán lẻ POS, tự động trừ kho FEFO, tích điểm và xử lý công nợ. */
  createOrder: async (data: OrderCreateRequest, idempotencyKey?: string): Promise<OrderResponse> => {
    const key = idempotencyKey || generateUuidV7();
    const response = await httpClient.post<{ data?: OrderResponse } | OrderResponse>('/orders', data, {
      headers: {
        'Idempotency-Key': key,
      },
    });
    const body = response.data as { data?: OrderResponse } & Partial<OrderResponse>;
    return (body?.data ?? body) as OrderResponse;
  },

  /**
   * In hóa đơn nhiệt POS-58 1-Click trực tiếp qua Local Print Server (port 3300)
   * hoặc fallback sang Backend Windows Spooler.
   */
  printDirect: async (receiptData: ReceiptPrintPayload): Promise<PrintOrderResponse> => {
    const payload = {
      storeName: receiptData.storeName || 'SIÊU THỊ MINI MT-GROCERY',
      address: receiptData.storeAddress || '123 Xuân Thủy, Cầu Giấy, Hà Nội',
      phone: receiptData.storePhone || '0987.654.321',
      invoiceNo: receiptData.orderCode || 'HD0001',
      tableNo: 'Quầy #01',
      cashier: receiptData.cashierName || 'Thu ngân',
      customer: receiptData.customer?.name || 'Khách lẻ',
      printTime: receiptData.createdAt || new Date().toLocaleString('vi-VN'),
      items: (receiptData.items || []).map((it) => ({
        name: it.isGift ? `[Quà KM] ${it.name}` : it.name,
        qty: it.quantity,
        price: it.isGift ? 0 : it.unitPrice,
      })),
      subtotal: receiptData.totalItemAmount || 0,
      discountPercent: 0,
      discountAmount:
        (receiptData.orderDiscountAmount || 0) +
        (receiptData.voucherDiscountAmount || 0) +
        (receiptData.pointsDiscountAmount || 0),
      vatPercent: 0,
      vatAmount: 0,
      finalTotal: receiptData.finalAmount || 0,
      cashReceived: receiptData.cashTendered || receiptData.finalAmount || 0,
      cashChange: Math.max(0, (receiptData.cashTendered || 0) - (receiptData.finalAmount || 0)),
      printerName: 'POS-58',
    };

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1500);
    try {
      const res3300 = await fetch('http://localhost:3300/api/print-direct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (res3300.ok) {
        const data = (await res3300.json()) as { success?: boolean };
        if (data.success) {
          return { success: true, message: 'Đã in trực tiếp ra máy in POS-58 thành công (1-Click, không popup)!' };
        }
      }
    } catch {
      // Local server port 3300 chưa bật hoặc hết thời gian chờ
    } finally {
      window.clearTimeout(timer);
    }

    if (receiptData.orderId) {
      try {
        const backendRes = await httpClient.post<PrintOrderResponse>(`/orders/${receiptData.orderId}/print`, {
          printerName: 'POS-58',
          cashTendered: receiptData.cashTendered,
          cashierName: receiptData.cashierName,
        });
        if (backendRes.data?.success) {
          return backendRes.data;
        }
      } catch (err: unknown) {
        console.warn('Backend order print error:', err);
      }
    }

    return {
      success: false,
      message: 'Chưa kết nối được máy in trực tiếp POS-58.',
    };
  },

  /** Tra cứu sản phẩm theo mã vạch Barcode hoặc SKU. */
  getProductByBarcode: async (barcode: string): Promise<BarcodeProductResponse | null> => {
    const response = await httpClient.get(`/products/barcode/${encodeURIComponent(barcode)}`);
    return (response.data?.data ?? response.data ?? null) as BarcodeProductResponse | null;
  },

  /** Lấy danh sách hóa đơn / đơn đặt trước có bộ lọc & phân trang từ Backend. */
  getOrders: async (
    params?: OrderListQueryParams
  ): Promise<{ items: RawOrderDto[]; totalCount: number }> => {
    const res = await httpClient.get('/orders', { params });
    const data = res.data?.data ?? res.data;
    if (data && Array.isArray(data.items)) {
      return {
        items: data.items as RawOrderDto[],
        totalCount: Number(data.totalCount ?? data.items.length),
      };
    }
    if (Array.isArray(data)) {
      return { items: data as RawOrderDto[], totalCount: data.length };
    }
    return { items: [], totalCount: 0 };
  },

  /** Tạo đơn đặt trước giữ kho. */
  createPreOrder: async (data: PreOrderCreateRequest): Promise<{ data?: RawOrderDto } & Partial<RawOrderDto>> => {
    const res = await httpClient.post('/orders/pre-orders', data);
    return res.data;
  },

  /** Hoàn tất giao hàng đơn đặt trước. */
  fulfillPreOrder: async (orderId: string, data: FulfillPreOrderRequest): Promise<{ data?: RawOrderDto } & Partial<RawOrderDto>> => {
    const res = await httpClient.put(`/orders/${orderId}/fulfill`, data);
    return res.data;
  },

  /** Hủy hóa đơn hoặc đơn đặt trước, hoàn trả tồn kho về BranchStocks. */
  cancelOrder: async (orderId: string, data: CancelOrderRequest): Promise<{ data?: RawOrderDto } & Partial<RawOrderDto>> => {
    const res = await httpClient.put(`/orders/${orderId}/cancel`, data);
    return res.data;
  },

  /** Xác nhận đơn hàng chờ thanh toán (PendingPayment -> Completed / PAID). */
  confirmOrderPayment: async (orderId: string): Promise<OrderResponse> => {
    const res = await httpClient.post(`/orders/${orderId}/confirm-payment`, {});
    return (res.data?.data ?? res.data) as OrderResponse;
  },

  /** Lấy cấu hình nhận chuyển khoản VietQR công khai của chi nhánh. */
  getPublicQrConfig: async (params: {
    tenantId?: string;
    branchId: string;
    orderCode?: string;
  }): Promise<PublicQrConfigDto> => {
    const res = await httpClient.get<PublicQrConfigDto>('/payments/public-qr-config', { params });
    return res.data;
  },

  /** Kiểm tra trạng thái thanh toán SePay / VietQR của một mã đơn hàng. */
  checkOrderPaymentStatus: async (orderCode: string): Promise<CheckOrderPaymentStatusDto> => {
    const res = await httpClient.get<CheckOrderPaymentStatusDto>(
      `/payments/check-order/${encodeURIComponent(orderCode)}`
    );
    return res.data;
  },

  /** Lấy danh sách lô hàng FEFO của một sản phẩm tại chi nhánh. */
  getProductBatches: async (
    productId: string,
    branchId: string,
    signal?: AbortSignal
  ): Promise<PosInventoryBatchDto[]> => {
    const res = await httpClient.get(`/inventory/${productId}/batches`, {
      params: { branchId },
      signal,
    });
    const data = res.data?.data ?? res.data;
    if (!Array.isArray(data)) {
      throw new Error('Dữ liệu lô hàng không hợp lệ.');
    }
    return data as PosInventoryBatchDto[];
  },

  /** Lấy danh sách gói cân sẵn khả dụng thuộc một lô hàng. */
  getBatchPackages: async (batchId: string): Promise<PosSellablePackageDto[]> => {
    const res = await httpClient.get(`/branch-stocks/${batchId}/packages`);
    const data = res.data?.data ?? res.data;
    return Array.isArray(data?.packages) ? (data.packages as PosSellablePackageDto[]) : [];
  },

  /** Tra cứu hạn sử dụng của các lô đã bán thuộc chi nhánh phục vụ màn Đổi/Trả. */
  getBranchBatchExpiryMap: async (
    branchId: string,
    soldLotIds: Set<string>
  ): Promise<Record<string, string>> => {
    if (!branchId || soldLotIds.size === 0) return {};
    const res = await httpClient.get('/batches', { params: { branchId, pageSize: 500 } });
    const raw = res.data?.data?.items ?? res.data?.data ?? res.data ?? [];
    const rows = Array.isArray(raw) ? raw : [];
    const expiryMap: Record<string, string> = {};
    for (const row of rows as Array<{ batchId?: string; branchStockId?: string; id?: string; expiryDate?: string }>) {
      const id = row.batchId || row.branchStockId || row.id;
      if (id && soldLotIds.has(id) && row.expiryDate) {
        expiryMap[id] = row.expiryDate;
      }
    }
    return expiryMap;
  },

  /** Lấy thống kê các đơn hàng bán lẻ trực tiếp của Chủ cửa hàng chưa kết toán cuối ngày. */
  getOwnerUnsettledSummary: async (branchId?: string): Promise<OwnerUnsettledSummaryResponse> => {
    const params: Record<string, string> = {};
    if (branchId && branchId !== 'ALL') {
      params.branchId = branchId;
    }
    const res = await httpClient.get('/orders/owner-unsettled-summary', { params });
    return (res.data?.data ?? res.data) as OwnerUnsettledSummaryResponse;
  },

  /** Đổi / Trả hàng: hoàn kho hàng trả, trừ kho FEFO hàng mới, bù trừ chênh lệch. */
  returnExchangeOrder: async (
    orderId: string,
    data: ReturnExchangeRequest,
    idempotencyKey?: string
  ): Promise<{ data?: RawOrderDto } & Partial<RawOrderDto>> => {
    const res = await httpClient.post(`/orders/${orderId}/return-exchange`, data, {
      headers: { 'Idempotency-Key': idempotencyKey || generateUuidV7() },
    });
    return res.data;
  },
};

// ── Order / PreOrder / Return DTO Mappers ─────────────────────────────────────

export interface ReturnReturnedItem {
  productName: string;
  qtyText: string;
  conditionLabel: string;
  amountText: string;
}

export interface ReturnNewItem {
  itemId: string;
  productName: string;
  sku: string;
  unitName: string;
  quantity: number;
  returnedQty: number;
  unitPrice: number;
  totalAmount: number;
  batchCode: string;
}

export interface ReturnRecord {
  code: string;
  orderId: string;
  sourceOrderCode: string;
  rootOrderCode: string;
  createdAt: string;
  createdAtMs: number;
  cashierName: string;
  paymentMethod: string;
  paymentMethodLabel: string;
  returnedAmount: number;
  newGoodsAmount: number;
  netAmount: number;
  returnedItems: ReturnReturnedItem[];
  reasonLabel: string | null;
  extraNote: string | null;
  newItems: ReturnNewItem[];
  canExchangeAgain: boolean;
  rawOrder: RawOrderDto;
}

const RETURN_REASON_LABELS: Record<string, string> = {
  DEFECTIVE: 'Sản phẩm lỗi / hỏng',
  WRONG_ITEM: 'Nhầm sản phẩm / quy cách',
  CHANGE_MIND: 'Khách đổi ý',
  CUSTOMER_CHANGE_MIND: 'Khách đổi ý',
  EXPIRED_NEAR_DATE: 'Cận hạn / quá hạn sử dụng',
  EXPIRED: 'Gần hết hạn / hết hạn',
  OTHER: 'Lý do khác',
};

/** Chuyển chuỗi thời gian ISO (UTC hoặc có timezone) sang đối tượng Date local. */
export const parseOrderDateToLocal = (raw?: string | null): Date | null => {
  if (!raw) return null;
  const trimmed = raw.trim();
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  const d = new Date(hasTz ? trimmed : `${trimmed}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Định dạng thời gian ngắn dd/MM/yyyy HH:mm từ chuỗi ISO. */
export const formatShortOrderDateTime = (rawIso?: string | null, fallback?: string): string => {
  const d = parseOrderDateToLocal(rawIso);
  if (!d) return fallback || '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()} ${hh}:${mi}`;
};

/** Loại bỏ tiền tố vai trò thừa trên tên nhân viên/chủ cửa hàng. */
export const cleanStaffName = (name?: string | null): string =>
  (name || '—').replace(/^Chủ cửa hàng:\s*/i, '').trim() || '—';

/** Tách lịch hẹn nhận, ghi chú bàn giao và ghi chú sạch từ ghi chú đơn đặt trước. */
export const parsePreOrderPickupAndNotes = (
  rawNote?: string | null,
  expectedPickupDate?: string | null
) => {
  const formattedPickup = expectedPickupDate
    ? (parseOrderDateToLocal(expectedPickupDate)?.toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }) ?? '')
    : '';

  if (!rawNote || !rawNote.trim()) {
    return {
      pickupAppointment: formattedPickup || '—',
      fulfillmentNote: null as string | null,
      notes: null as string | null,
    };
  }

  let pickupAppointment = formattedPickup;
  if (!pickupAppointment) {
    const matchAppt = rawNote.match(/Hẹn nhận:\s*([^.|]+)/i);
    if (matchAppt?.[1]) pickupAppointment = matchAppt[1].trim();
  }

  const matchFulfill = rawNote.match(/Xuất hàng:\s*([^|]+)/i);
  const fulfillmentNote = matchFulfill?.[1]?.trim() || null;

  const cleanNote = rawNote
    .replace(/Hẹn nhận:\s*[^.|]+[.]?/i, '')
    .replace(/Khách:\s*[^.|]+[.]?/i, '')
    .replace(/\|\s*Xuất hàng:[^|]*/gi, '')
    .replace(/\[CHỐT CUỐI NGÀY:[^\]]*\]/gi, '')
    .replace(/\[ĐÃ VÀO KÉT SẮT\]/gi, '')
    .replace(/[|]/g, '')
    .trim();

  return {
    pickupAppointment: pickupAppointment || '—',
    fulfillmentNote,
    notes: cleanNote.length > 0 ? cleanNote : null,
  };
};

/** Chuyển mã phương thức thanh toán đổi/trả sang nhãn tiếng Việt. */
const formatReturnPaymentMethod = (method?: string): string => {
  const upper = (method || 'CASH').toUpperCase();
  if (upper === 'VIETQR' || upper === 'BANK' || upper === 'TRANSFER') return 'Chuyển khoản VietQR';
  if (upper === 'REDUCE_DEBT' || upper === 'DEBT') return 'Cấn trừ / Ghi công nợ';
  return 'Tiền mặt';
};

/** Tách từng dòng hàng trả từ chuỗi ghi chú chuẩn của backend. */
const parseReturnedItemLine = (line: string): ReturnReturnedItem => {
  const m = line.match(/^(.+?)\s+x\s+([^(]+?)\s*\(([^)]+)\)\s*-\s*(.+)$/i);
  if (m) {
    return {
      productName: m[1].trim(),
      qtyText: m[2].trim(),
      conditionLabel: m[3].trim(),
      amountText: m[4].trim(),
    };
  }
  return { productName: line, qtyText: '—', conditionLabel: '—', amountText: '—' };
};

/** Phân tích ghi chú phiếu đổi/trả (DT) thành danh sách hàng trả, lý do và ghi chú thêm. */
export const parseReturnOrderNote = (note?: string | null) => {
  const raw = (note || '').trim();
  const returnedMatch = raw.match(/\[HÀNG TRẢ:\s*([^\]]+)\]/i);
  const returnedItems = returnedMatch
    ? returnedMatch[1]
        .split(';')
        .map((s) => s.trim())
        .filter(Boolean)
        .map(parseReturnedItemLine)
    : [];
  const reasonMatch = raw.match(/\[LÝ DO:\s*([^\]]+)\]/i);
  const rawReason = reasonMatch?.[1]?.trim() || null;
  const reasonLabel = rawReason ? RETURN_REASON_LABELS[rawReason.toUpperCase()] || rawReason : null;
  const returnedAmtMatch = raw.match(/Tiền hàng trả:\s*([\d.,]+)\s*đ/i);
  const noteReturnedAmount = returnedAmtMatch ? Number(returnedAmtMatch[1].replace(/[.,]/g, '')) : null;

  const extraNote = raw
    .replace(/Đổi\/Trả từ đơn '[^']+'\.?\s*/gi, '')
    .replace(/Tiền hàng trả:\s*[+-]?[\d.,]+\s*đ\.?\s*/gi, '')
    .replace(/Tiền hàng mới:\s*[+-]?[\d.,]+\s*đ\.?\s*/gi, '')
    .replace(/Chênh lệch(?:\s*\([^)]*\))?:\s*[+-]?[\d.,]+\s*đ\.?\s*/gi, '')
    .replace(/\[HÀNG TRẢ:[^\]]+\]/gi, '')
    .replace(/\[LÝ DO:[^\]]+\]/gi, '')
    .replace(/\[ĐÃ VÀO KÉT SẮT\]/gi, '')
    .replace(/\[ĐÃ VÀO NGÂN HÀNG\]/gi, '')
    .replace(/\[CHỐT CUỐI NGÀY:[^\]]+\]/gi, '')
    .replace(/^\s*[.|·\-:]+\s*/, '')
    .trim();

  return {
    returnedItems,
    reasonLabel,
    noteReturnedAmount: noteReturnedAmount !== null && Number.isFinite(noteReturnedAmount) ? noteReturnedAmount : null,
    extraNote: extraNote.length > 0 ? extraNote : null,
  };
};

/** Suy luận hệ số quy đổi đơn vị bán từ dữ liệu phân bổ lô hoặc hệ số tường minh. */
export const resolveItemConversionRate = (
  allocations?: RawOrderStockAllocationDto[],
  orderQty?: number,
  explicitRate?: number
): number => {
  const rate = Number(explicitRate || 0);
  if (rate > 0) return rate;
  if (Array.isArray(allocations) && allocations.length > 0 && Number(orderQty || 0) > 0) {
    const totalAllocatedBase = allocations.reduce(
      (sum, a) => sum + Number(a?.quantityBase ?? a?.QuantityBase ?? 0),
      0
    );
    if (totalAllocatedBase > 0) {
      const inferred = totalAllocatedBase / Number(orderQty);
      if (inferred > 0) return inferred;
    }
  }
  return 1;
};

/** Tính tổng số lượng đã trả (theo đơn vị bán) dựa trên phân bổ lô. */
export const getAllocationsReturnedQty = (
  allocations?: RawOrderStockAllocationDto[],
  orderQty?: number,
  explicitRate?: number
): number => {
  if (!Array.isArray(allocations) || allocations.length === 0) return 0;
  const totalReturnedBase = allocations.reduce(
    (sum, a) => sum + Number(a?.returnedBase ?? a?.ReturnedBase ?? 0),
    0
  );
  if (totalReturnedBase <= 0) return 0;
  return totalReturnedBase / resolveItemConversionRate(allocations, orderQty, explicitRate);
};

/** Gom nhóm lịch sử phiếu Đổi/Trả (DT) theo mã hóa đơn gốc (hỗ trợ chuỗi HD -> DT1 -> DT2). */
export const collectReturnRecords = (orders: RawOrderDto[]): Record<string, ReturnRecord[]> => {
  const records: Record<string, ReturnRecord[]> = {};
  const ordersByCode = new Map<string, RawOrderDto>();
  orders.forEach((o) => {
    if (o.orderCode) ordersByCode.set(o.orderCode, o);
  });

  const dtOrders = orders.filter((order) => order.orderCode?.startsWith('DT'));
  const parentByDtCode = new Map<string, string>();
  const dtCountBySource = new Map<string, number>();
  dtOrders.forEach((order) => {
    const src = order.note?.match(/Đổi\/Trả từ đơn '([^']+)'/)?.[1];
    if (order.orderCode && src) {
      parentByDtCode.set(order.orderCode, src);
      dtCountBySource.set(src, (dtCountBySource.get(src) || 0) + 1);
    }
  });

  const resolveRootOrderCode = (directSource: string): string => {
    let curr = directSource;
    const visited = new Set<string>([curr]);
    while (parentByDtCode.has(curr)) {
      const next = parentByDtCode.get(curr)!;
      if (visited.has(next)) break;
      visited.add(next);
      curr = next;
    }
    return curr;
  };

  dtOrders.forEach((order) => {
    const sourceOrderCode = order.note?.match(/Đổi\/Trả từ đơn '([^']+)'/)?.[1];
    if (!sourceOrderCode) return;
    const rootOrderCode = resolveRootOrderCode(sourceOrderCode);
    const parsedNote = parseReturnOrderNote(order.note);
    const parsedDate = parseOrderDateToLocal(order.orderDate);
    const createdAtMs = parsedDate ? parsedDate.getTime() : 0;

    const returnedAmount =
      parsedNote.noteReturnedAmount !== null
        ? parsedNote.noteReturnedAmount
        : Number(order.returnedAmount || 0);

    let returnedItems = parsedNote.returnedItems;
    if (returnedItems.length === 0) {
      const sourceOrder = ordersByCode.get(sourceOrderCode);
      const siblingCount = dtCountBySource.get(sourceOrderCode) || 0;
      if (sourceOrder?.items?.length) {
        let fallbackTotal = 0;
        const candidateItems = sourceOrder.items
          .map((it): ReturnReturnedItem | null => {
            const retQty = getAllocationsReturnedQty(
              it.stockAllocations || it.StockAllocations,
              Number(it.quantity || 0),
              Number(it.conversionRate || 0)
            );
            if (retQty <= 0) return null;
            const unitPrice = it.isGift ? 0 : Number(it.actualPrice ?? it.unitPrice ?? 0);
            const lineTotal = Math.round(retQty * unitPrice);
            fallbackTotal += lineTotal;
            return {
              productName: it.productName || 'Sản phẩm',
              qtyText: `${Number(retQty.toFixed(3))} ${it.unitName || 'Cái'}`,
              conditionLabel: 'Đã trả',
              amountText: `${lineTotal.toLocaleString('vi-VN')} đ`,
            };
          })
          .filter((item): item is ReturnReturnedItem => item !== null);

        if (siblingCount <= 1 || Math.abs(fallbackTotal - returnedAmount) <= 1) {
          returnedItems = candidateItems;
        }
      }
    }

    const newItems: ReturnNewItem[] = (order.items || []).map((it) => {
      const allocs = it.stockAllocations || it.StockAllocations || [];
      const orderQty = Number(it.quantity || 0);
      return {
        itemId: it.id || '',
        productName: it.productName || 'Sản phẩm',
        sku: it.barcode || '',
        unitName: it.unitName || 'Cái',
        quantity: orderQty,
        returnedQty: getAllocationsReturnedQty(allocs, orderQty, Number(it.conversionRate || 0)),
        unitPrice: it.isGift ? 0 : Number(it.actualPrice ?? it.unitPrice ?? 0),
        totalAmount: it.isGift
          ? 0
          : Number(it.totalLineAmount ?? (it.quantity || 0) * (it.unitPrice || 0)),
        batchCode: it.batchCode || it.BatchCode || allocs?.[0]?.batchCode || allocs?.[0]?.BatchCode || '',
      };
    });

    const newGoodsAmount = Number(order.totalAmount || 0);
    (records[rootOrderCode] ??= []).push({
      code: order.orderCode,
      orderId: order.id,
      sourceOrderCode,
      rootOrderCode,
      createdAt: formatShortOrderDateTime(order.orderDate, ''),
      createdAtMs,
      cashierName: cleanStaffName(order.cashierName || 'Thu ngân POS'),
      paymentMethod: order.paymentMethod || 'CASH',
      paymentMethodLabel: formatReturnPaymentMethod(order.paymentMethod),
      returnedAmount,
      newGoodsAmount,
      netAmount: newGoodsAmount - returnedAmount,
      returnedItems,
      reasonLabel: parsedNote.reasonLabel,
      extraNote: parsedNote.extraNote,
      newItems,
      canExchangeAgain: newItems.some((it) => it.quantity - it.returnedQty > 0.0001),
      rawOrder: order,
    });
  });

  Object.keys(records).forEach((key) => {
    records[key].sort((a, b) => a.createdAtMs - b.createdAtMs);
  });

  return records;
};

/** Kiểm tra bản ghi backend có thuộc danh sách hóa đơn bán lẻ (không phải DT/PO/PRE). */
export const isRetailInvoiceOrder = (o: RawOrderDto): boolean =>
  !o.orderCode?.startsWith('DT') &&
  !o.orderCode?.startsWith('PO') &&
  !o.orderCode?.startsWith('PRE-') &&
  o.status !== 'PreOrder' &&
  o.status !== 'PendingPickup';

/** Kiểm tra bản ghi backend có thuộc danh sách đơn đặt trước giữ kho. */
export const isPreOrderRecord = (o: RawOrderDto): boolean =>
  o.status === 'PendingPickup' ||
  o.status === 'PreOrder' ||
  Boolean(o.orderCode?.startsWith('PO')) ||
  Boolean(o.orderCode?.startsWith('PRE-'));

const mapRawOrderItemToInvoiceItem = (it: RawOrderItemDto): InvoiceItemDTO => ({
  itemId: it.id || '',
  batchId:
    it.batchCode ||
    it.BatchCode ||
    it.stockAllocations?.[0]?.batchCode ||
    it.StockAllocations?.[0]?.BatchCode ||
    it.batchId ||
    it.BatchId ||
    '',
  stockAllocations: it.stockAllocations || it.StockAllocations || [],
  conversionRate: Number(it.conversionRate || 0) || undefined,
  productId: it.productId || '',
  productName: it.productName || '',
  sku: it.barcode || '',
  unitName: it.unitName || 'Cái',
  quantity: it.quantity || 0,
  unitPrice: it.isGift ? 0 : it.unitPrice || 0,
  actualPrice: it.isGift ? 0 : (it.actualPrice ?? it.unitPrice ?? 0),
  costPriceAtSale: Number(it.costPriceAtSale ?? it.CostPriceAtSale ?? 0),
  discountAmount: it.isGift ? 0 : it.discountAmount || 0,
  totalAmount: it.isGift ? 0 : (it.totalLineAmount ?? (it.quantity || 0) * (it.unitPrice || 0)),
  isGift: Boolean(it.isGift),
  promotionId: it.promotionId || null,
});

/** Ánh xạ bản ghi đơn hàng backend sang InvoiceDTO hiển thị trên màn Quản lý đơn hàng. */
export const mapBackendOrderToInvoice = (o: RawOrderDto): InvoiceDTO => {
  const isPreOrderFlag = Boolean(
    o.orderCode?.startsWith('PO') ||
      o.orderCode?.startsWith('PRE-') ||
      o.note?.toLowerCase().includes('đặt trước') ||
      o.status === 'PreOrder' ||
      o.status === 'PendingPickup'
  );
  const isDebtMethod = o.paymentMethod === 'DEBT' || o.paymentMethod === 'CREDIT';
  const isMixedMethod = o.paymentMethod === 'MIXED';
  const paymentSplits: Array<{
    method: 'CASH' | 'BANK' | 'VIETQR' | 'CREDIT' | 'DEBT';
    amount: number;
  }> = Array.isArray(o.paymentSplits)
    ? o.paymentSplits
        .map((s) => ({
          method: String(s?.method || 'CASH').toUpperCase() as
            | 'CASH'
            | 'BANK'
            | 'VIETQR'
            | 'CREDIT'
            | 'DEBT',
          amount: Math.max(0, Number(s?.amount || 0)),
        }))
        .filter((s) => s.amount > 0)
    : [];
  const mixedPaidAmount = isMixedMethod
    ? paymentSplits
        .filter((s) => s.method !== 'CREDIT' && s.method !== 'DEBT')
        .reduce((sum, s) => sum + s.amount, 0)
    : 0;
  const mixedDebtAmount = isMixedMethod
    ? paymentSplits
        .filter((s) => s.method === 'CREDIT' || s.method === 'DEBT')
        .reduce((sum, s) => sum + s.amount, 0)
    : 0;

  return {
    orderUuid: o.id,
    invoiceId: o.orderCode || o.id,
    isOutsideShift: !isPreOrderFlag && o.shiftId === null,
    createdAt: o.orderDate ? (parseOrderDateToLocal(o.orderDate)?.toLocaleString('vi-VN') ?? '') : '',
    createdAtIso: o.orderDate || '',
    branchId: o.branchId || '',
    branchName: o.branchName || '—',
    cashierId: '',
    cashierName: o.cashierName || 'Thu ngân POS',
    customerId: o.customerId,
    customerName: o.customerName || 'Khách lẻ',
    customerPhone: o.customerPhone || '',
    note: o.note || '',
    paymentMethod: (o.paymentMethod || 'CASH') as InvoiceDTO['paymentMethod'],
    paymentMethodLabel: isMixedMethod
      ? 'Thanh toán kết hợp'
      : o.paymentMethod === 'VIETQR' || o.paymentMethod === 'BANK'
        ? 'Chuyển khoản VietQR'
        : isDebtMethod
          ? 'Ghi nợ'
          : 'Tiền mặt',
    paymentSplits,
    totalMerchandiseAmount: o.totalAmount || 0,
    totalDiscount: o.discountAmount || 0,
    finalPaidAmount:
      o.status === 'PendingPayment'
        ? 0
        : isMixedMethod
          ? mixedPaidAmount
          : isDebtMethod
            ? o.depositAmount || 0
            : o.finalAmount || 0,
    appliedPromotionId: o.appliedPromotionId || null,
    appliedPromotionSummary: o.appliedPromotionSummary || null,
    promotionDiscountAmount: o.promotionDiscountAmount || 0,
    appliedVoucherCode: o.appliedVoucherCode || null,
    voucherDiscountAmount: o.voucherDiscountAmount || 0,
    pointsRedeemed: o.pointsRedeemed || 0,
    pointsDiscountAmount: o.pointsDiscountAmount || 0,
    debtAmount: isMixedMethod
      ? mixedDebtAmount
      : isDebtMethod
        ? Math.max(0, (o.finalAmount || 0) - (o.depositAmount || 0))
        : 0,
    paidDebtAmount: isMixedMethod ? mixedPaidAmount : isDebtMethod ? o.depositAmount || 0 : 0,
    debtPaymentRecords: [],
    status:
      o.status === 'Cancelled'
        ? 'CANCELLED'
        : o.status === 'PendingPayment'
          ? 'PENDING_PAYMENT'
          : 'COMPLETED',
    statusLabel:
      o.status === 'Cancelled'
        ? 'Đã hủy'
        : o.status === 'PendingPayment'
          ? 'Chờ chuyển khoản'
          : 'Hoàn thành',
    isPreOrder: isPreOrderFlag,
    orderOrigin: isPreOrderFlag ? 'PRE_ORDER' : 'RETAIL',
    items: (o.items || []).map(mapRawOrderItemToInvoiceItem),
  };
};

/** Ánh xạ bản ghi đơn đặt trước backend sang PreOrderDTO. */
export const mapBackendOrderToPreOrder = (o: RawOrderDto): PreOrderDTO => {
  const totalOrderAmount = o.finalAmount ?? o.totalAmount ?? 0;
  const depositAmount = o.depositAmount || 0;
  const remainingAmount = Math.max(0, totalOrderAmount - depositAmount);
  const parsedNoteInfo = parsePreOrderPickupAndNotes(o.note, o.expectedPickupDate);
  const rawMethod = (o.paymentMethod || 'CASH') as PreOrderDTO['paymentMethod'];
  const isBankMethod = rawMethod === 'VIETQR' || rawMethod === 'BANK';
  const isDebtMethod = rawMethod === 'DEBT' || rawMethod === 'CREDIT';

  return {
    orderUuid: o.id,
    preOrderId: o.orderCode || o.id,
    createdAt: o.orderDate ? (parseOrderDateToLocal(o.orderDate)?.toLocaleString('vi-VN') ?? '') : '',
    createdAtIso: o.orderDate || '',
    branchId: o.branchId || '',
    branchName: o.branchName || '—',
    cashierName: o.cashierName || 'Thu ngân POS',
    fulfilledByCashierName: o.fulfilledByCashierName,
    fulfilledAt: o.fulfilledAtUtc
      ? (parseOrderDateToLocal(o.fulfilledAtUtc)?.toLocaleString('vi-VN') ?? undefined)
      : undefined,
    expectedPickupDate: o.expectedPickupDate || null,
    pickupAppointment: parsedNoteInfo.pickupAppointment,
    fulfillmentNote: parsedNoteInfo.fulfillmentNote,
    notes: parsedNoteInfo.notes,
    paymentMethod: rawMethod,
    paymentMethodLabel: isBankMethod
      ? 'Chuyển khoản VietQR'
      : isDebtMethod
        ? 'Ghi nợ'
        : 'Tiền mặt',
    customerName: o.customerName || 'Khách quen',
    customerPhone: o.customerPhone || '0987654321',
    totalMerchandiseAmount: o.totalAmount || totalOrderAmount,
    discountAmount: o.discountAmount || 0,
    appliedPromotionSummary: o.appliedPromotionSummary || null,
    totalOrderAmount,
    depositAmount,
    remainingAmount,
    stockAllocated: true,
    status:
      o.status === 'Completed'
        ? 'COMPLETED'
        : o.status === 'Cancelled'
          ? 'CANCELLED'
          : 'RESERVED',
    statusLabel:
      o.status === 'Completed'
        ? 'Đã hoàn thành'
        : o.status === 'Cancelled'
          ? 'Đã hủy'
          : 'Đang giữ kho',
    items: (o.items || []).map(mapRawOrderItemToInvoiceItem),
  };
};

/** Chuyển đơn đặt trước sang InvoiceDTO để in phiếu hóa đơn. */
export const mapPreOrderToInvoice = (pre: PreOrderDTO): InvoiceDTO => {
  const rawMethod = pre.paymentMethod || 'CASH';
  const isBankMethod = rawMethod === 'VIETQR' || rawMethod === 'BANK';
  const isDebtMethod = rawMethod === 'DEBT' || rawMethod === 'CREDIT';
  const resolvedMethodLabel =
    pre.paymentMethodLabel ||
    (isBankMethod ? 'Chuyển khoản VietQR' : isDebtMethod ? 'Ghi nợ' : 'Tiền mặt');

  return {
    orderUuid: pre.orderUuid,
    invoiceId: pre.preOrderId,
    createdAt: pre.createdAt,
    createdAtIso: pre.createdAtIso,
    branchId: pre.branchId,
    branchName: pre.branchName,
    cashierId: '',
    cashierName: pre.fulfilledByCashierName || pre.cashierName || 'Thu ngân POS',
    customerName: pre.customerName || 'Khách đặt trước',
    customerPhone: pre.customerPhone,
    note: pre.notes || '',
    totalMerchandiseAmount: pre.totalMerchandiseAmount || pre.totalOrderAmount,
    totalDiscount: pre.discountAmount || 0,
    finalPaidAmount: pre.totalOrderAmount,
    debtAmount: 0,
    paidDebtAmount: 0,
    debtPaymentRecords: [],
    paymentMethod: rawMethod,
    paymentMethodLabel: resolvedMethodLabel,
    status: pre.status === 'CANCELLED' ? 'CANCELLED' : 'COMPLETED',
    statusLabel: pre.status === 'CANCELLED' ? 'Đã hủy' : 'Hoàn thành',
    isPreOrder: true,
    orderOrigin: 'PRE_ORDER',
    items: pre.items || [],
  };
};
