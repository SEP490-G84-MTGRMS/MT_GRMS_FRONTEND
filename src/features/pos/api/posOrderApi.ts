import { httpClient } from '../../../api/httpClient';
import { queryClient } from '../../../api/queryClient';
import { mapProblemDetailsToVietnamese } from '../../../api/problemDetailsMapper';
import { generateUuidV7 } from '../../../utils/uuid';
import type { Product, Customer, ReceiptData } from '../types/pos.types';
import type { InvoiceDTO, InvoiceItemDTO } from '../types/inventory.types';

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
  fefoDiscountPercent?: number | string;
  sellRawByWeight?: boolean;
  hasBatches?: boolean;
  batchCode?: string | null;
  nearestBatchCode?: string | null;
  expiryDate?: string | null;
  nearestExpiryDate?: string | null;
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
  overpaidAmount?: number;
  overpaidRefunded?: boolean;
  note?: string | null;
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
  expectedBankAmount?: number;
  depositAmount?: number;
  remainingAmount?: number;
  overpaidAmount?: number;
  overpaidRefunded?: boolean;
}

export interface QuickStockInPosProductRequest {
  branchId: string;
  quantity: number;
  costPrice?: number;
  expiryDate?: string | null;
  note?: string;
}

export interface QuickCreatePosProductRequest {
  branchId: string;
  name: string;
  sku?: string;
  barcode?: string;
  baseUnit: string;
  sellingPrice: number;
  costPrice: number;
  initialStock: number;
  categoryId?: string;
  hasBatches?: boolean;
  expiryDate?: string | null;
  sellRawByWeight?: boolean;
}

export interface PosBarcodeSuggestionDto {
  barcode: string;
  name: string;
  baseUnit: string;
  sellingPrice: number;
  costPrice: number;
  imageUrl?: string | null;
  hasBatches: boolean;
  sellRawByWeight: boolean;
  categoryId?: string | null;
  categoryName?: string | null;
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


export interface PrintOrderResponse {
  success: boolean;
  message: string;
}

export interface BarcodeProductResponse extends RawBranchProductDto {
  stockQuantity?: number;
  matchedUnitId?: string | null;
  fefoDiscountPercent?: number;
  nearestExpiryDate?: string | null;
  nearestBatchCode?: string | null;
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

  const fefoDiscountPercent = Number(p.fefoDiscountPercent ?? p.autoFefoDiscountPercent ?? 0);
  const resolvedBatchCode = p.nearestBatchCode || p.batchCode || undefined;
  const resolvedExpiryDate = p.nearestExpiryDate || p.expiryDate || undefined;

  let resolvedHasBatches = false;
  if (p.hasBatches !== undefined) {
    resolvedHasBatches = Boolean(p.hasBatches);
  } else {
    resolvedHasBatches = Boolean(resolvedExpiryDate || resolvedBatchCode || fefoDiscountPercent > 0);
  }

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
    fefoDiscountPercent,
    sellRawByWeight: Boolean(p.sellRawByWeight),
    hasBatches: resolvedHasBatches,
    batchCode: resolvedBatchCode,
    expiryDate: resolvedExpiryDate,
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
   * Lấy danh sách sản phẩm bán hàng tại chi nhánh qua API v1 POS
   * (đọc trực tiếp từ Products + ProductUnits + BranchStocks, đã loại bỏ nguyên liệu chế biến).
   */
  getAllProducts: async (branchId?: string, signal?: AbortSignal): Promise<Product[]> => {
    if (!branchId) return [];
    const res = await httpClient.get('/v1/pos/products', {
      params: { branchId, pageSize: 500 },
      signal,
    });
    return mapUniqueBranchProductsToPos(extractPagedList<RawBranchProductDto>(res.data));
  },

  /** Tìm nhanh sản phẩm POS tại chi nhánh theo từ khóa/mã vạch qua API v1. */
  searchBranchProducts: async (branchId: string, searchTerm: string): Promise<Product[]> => {
    if (!branchId || !searchTerm.trim()) return [];
    const res = await httpClient.get('/v1/pos/products', {
      params: { branchId, searchTerm: searchTerm.trim(), pageSize: 20 },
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

  /** Tạo đơn hàng bán lẻ POS qua API v1, tự động trừ kho FEFO, tích điểm và xử lý công nợ. */
  createOrder: async (data: OrderCreateRequest, idempotencyKey?: string): Promise<OrderResponse> => {
    const key = idempotencyKey || generateUuidV7();
    const response = await httpClient.post<{ data?: OrderResponse } | OrderResponse>('/v1/pos/orders', data, {
      headers: {
        'Idempotency-Key': key,
      },
    });
    const body = response.data as { data?: OrderResponse } & Partial<OrderResponse>;
    void queryClient.invalidateQueries({ queryKey: ['tax'] });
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
        const backendRes = await httpClient.post<{ data?: PrintOrderResponse } & Partial<PrintOrderResponse>>(
          `/v1/pos/orders/${receiptData.orderId}/print`,
          {
            printerName: 'POS-58',
            cashTendered: receiptData.cashTendered,
            cashierName: receiptData.cashierName,
          }
        );
        const printBody = (backendRes.data?.data ?? backendRes.data) as PrintOrderResponse | undefined;
        if (printBody?.success) {
          return printBody;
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

  /** Tra cứu sản phẩm theo mã vạch Barcode hoặc SKU qua API v1 POS. */
  getProductByBarcode: async (barcode: string, branchId?: string): Promise<BarcodeProductResponse | null> => {
    const response = await httpClient.get(`/v1/pos/products/barcode/${encodeURIComponent(barcode)}`, {
      params: branchId ? { branchId } : undefined,
    });
    return (response.data?.data ?? response.data ?? null) as BarcodeProductResponse | null;
  },

  /** Gợi ý thông tin hàng hóa từ dữ liệu mẫu hệ thống khi quét mã vạch chưa có tại chi nhánh hiện tại. */
  suggestProductByBarcode: async (barcode: string, branchId?: string): Promise<PosBarcodeSuggestionDto | null> => {
    if (!barcode.trim()) return null;
    const response = await httpClient.get(`/v1/pos/products/suggest-barcode/${encodeURIComponent(barcode.trim())}`, {
      params: branchId ? { branchId } : undefined,
    });
    return (response.data?.data ?? null) as PosBarcodeSuggestionDto | null;
  },

  /** Thêm nhanh hàng hóa ngay tại quầy POS kèm tạo tồn kho ban đầu (BranchStocks) và phiếu nhập nhanh (GoodsReceipts). */
  quickCreateProduct: async (data: QuickCreatePosProductRequest): Promise<Product> => {
    const response = await httpClient.post<{ data?: RawBranchProductDto } & RawBranchProductDto>(
      '/v1/pos/products/quick-create',
      data
    );
    const raw = (response.data?.data ?? response.data) as RawBranchProductDto;
    return mapBranchProductToPos(raw);
  },

  /** Nhập kho nhanh tại quầy POS cho sản phẩm đã có nhưng đang hết tồn (tự lấy giá vốn từ Products.CostPrice nếu không truyền). */
  quickStockInProduct: async (productId: string, data: QuickStockInPosProductRequest): Promise<Product> => {
    const response = await httpClient.post<{ data?: RawBranchProductDto } & RawBranchProductDto>(
      `/v1/pos/products/${productId}/quick-stock-in`,
      data
    );
    const raw = (response.data?.data ?? response.data) as RawBranchProductDto;
    return mapBranchProductToPos(raw);
  },

  /** Lấy danh sách hóa đơn có bộ lọc và phân trang từ Backend. */
  getOrders: async (
    params?: OrderListQueryParams,
    signal?: AbortSignal
  ): Promise<{ items: RawOrderDto[]; totalCount: number }> => {
    const res = await httpClient.get('/orders', { params, signal });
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

  /** Hủy hóa đơn chờ thanh toán và hoàn trả tồn kho về BranchStocks qua API v1. */
  cancelOrder: async (orderId: string, data: CancelOrderRequest): Promise<{ data?: RawOrderDto } & Partial<RawOrderDto>> => {
    const res = await httpClient.put(`/v1/pos/orders/${orderId}/cancel`, data);
    void queryClient.invalidateQueries({ queryKey: ['tax'] });
    return res.data;
  },

  /** Xác nhận đơn hàng chờ thanh toán (PendingPayment -> Completed) qua API v1; hỗ trợ thu phần thiếu bằng tiền mặt. */
  confirmOrderPayment: async (
    orderId: string,
    body?: { remainingSettlementMethod?: 'BANK' | 'CASH' },
    idempotencyKey?: string
  ): Promise<OrderResponse> => {
    const res = await httpClient.post(`/v1/pos/orders/${orderId}/confirm-payment`, body ?? {}, {
      headers: {
        'Idempotency-Key': idempotencyKey || generateUuidV7(),
      },
    });
    void queryClient.invalidateQueries({ queryKey: ['tax'] });
    return (res.data?.data ?? res.data) as OrderResponse;
  },

  /** Ghi nhận thu ngân lấy tiền mặt trong két thối lại phần khách chuyển khoản VietQR dư và ghi chú vào hóa đơn. */
  refundOverpayment: async (
    orderId: string,
    note?: string,
    idempotencyKey?: string
  ): Promise<OrderResponse> => {
    const res = await httpClient.post(
      `/v1/pos/orders/${orderId}/refund-overpayment`,
      { note: note?.trim() || undefined },
      {
        headers: {
          'Idempotency-Key': idempotencyKey || generateUuidV7(),
        },
      }
    );
    return (res.data?.data ?? res.data) as OrderResponse;
  },

  /** Lấy cấu hình nhận chuyển khoản VietQR công khai của chi nhánh qua API v1. */
  getPublicQrConfig: async (params: {
    tenantId?: string;
    branchId: string;
    orderCode?: string;
  }): Promise<PublicQrConfigDto> => {
    const res = await httpClient.get<{ data?: PublicQrConfigDto } & PublicQrConfigDto>('/v1/pos/payments/qr-config', {
      params,
    });
    return (res.data?.data ?? res.data) as PublicQrConfigDto;
  },

  /** Kiểm tra trạng thái thanh toán SePay / VietQR của một mã đơn hàng qua API v1. */
  checkOrderPaymentStatus: async (orderCode: string): Promise<CheckOrderPaymentStatusDto> => {
    const res = await httpClient.get<{ data?: CheckOrderPaymentStatusDto } & CheckOrderPaymentStatusDto>(
      `/v1/pos/payments/check-order/${encodeURIComponent(orderCode)}`
    );
    return (res.data?.data ?? res.data) as CheckOrderPaymentStatusDto;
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

  /** Tra cứu hạn sử dụng của các lô đã bán thuộc chi nhánh phục vụ màn Đổi/Trả (dùng /inventory/{productId}/batches). */
  getBranchBatchExpiryMap: async (
    branchId: string,
    soldLotIds: Set<string>,
    productIds?: Iterable<string>,
    signal?: AbortSignal
  ): Promise<Record<string, string>> => {
    if (!branchId || soldLotIds.size === 0) return {};
    const uniqueProductIds = Array.from(new Set(productIds ?? [])).filter(Boolean);
    if (uniqueProductIds.length === 0) return {};

    const expiryMap: Record<string, string> = {};
    const results = await Promise.allSettled(
      uniqueProductIds.map((pid) => posOrderApi.getProductBatches(pid, branchId, signal))
    );
    for (const res of results) {
      if (res.status !== 'fulfilled') continue;
      for (const batch of res.value) {
        if (batch.batchId && soldLotIds.has(batch.batchId) && batch.expiryDate) {
          expiryMap[batch.batchId] = batch.expiryDate;
        }
      }
    }
    return expiryMap;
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
    void queryClient.invalidateQueries({ queryKey: ['tax'] });
    return res.data;
  },
};

// ── Order & Return DTO Mappers ────────────────────────────────────────────────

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

/** Loại bỏ các thẻ đánh dấu nội bộ hệ thống khỏi ghi chú hiển thị trên hóa đơn. */
export const stripInternalOrderTags = (value?: string | null): string =>
  (value || '')
    .replace(/\[ĐÃ VÀO KÉT SẮT\]/gi, '')
    .replace(/\[ĐÃ VÀO NGÂN HÀNG\]/gi, '')
    .replace(/\[CHỐT CUỐI NGÀY:[^\]]+\]/gi, '')
    .trim();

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

  const cleanedNote = stripInternalOrderTags(
    raw
      .replace(/Đổi\/Trả từ đơn '[^']+'\.?\s*/gi, '')
      .replace(/Tiền hàng trả:\s*[+-]?[\d.,]+\s*đ\.?\s*/gi, '')
      .replace(/Tiền hàng mới:\s*[+-]?[\d.,]+\s*đ\.?\s*/gi, '')
      .replace(/Chênh lệch(?:\s*\([^)]*\))?:\s*[+-]?[\d.,]+\s*đ\.?\s*/gi, '')
      .replace(/\[HÀNG TRẢ:[^\]]+\]/gi, '')
      .replace(/\[LÝ DO:[^\]]+\]/gi, '')
  );
  const extraNote = cleanedNote.replace(/^\s*[.|·\-:]+\s*/, '').trim();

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

/** Chuẩn hóa trạng thái hóa đơn từ backend sang mã và nhãn hiển thị trên UI. */
const resolveInvoiceStatus = (
  rawStatus?: string
): { status: InvoiceDTO['status']; statusLabel: string } => {
  if (rawStatus === 'Cancelled') {
    return { status: 'CANCELLED', statusLabel: 'Đã hủy' };
  }
  if (rawStatus === 'PendingPayment') {
    return { status: 'PENDING_PAYMENT', statusLabel: 'Chờ chuyển khoản' };
  }
  return { status: 'COMPLETED', statusLabel: 'Hoàn thành' };
};

/** Chuyển mã phương thức thanh toán hóa đơn sang nhãn tiếng Việt. */
const resolveInvoicePaymentLabel = (paymentMethod?: string): string => {
  if (paymentMethod === 'MIXED') return 'Thanh toán kết hợp';
  if (paymentMethod === 'VIETQR' || paymentMethod === 'BANK') return 'Chuyển khoản VietQR';
  if (paymentMethod === 'DEBT' || paymentMethod === 'CREDIT') return 'Ghi nợ';
  return 'Tiền mặt';
};

/** Ánh xạ bản ghi đơn hàng backend sang InvoiceDTO hiển thị trên màn Quản lý hóa đơn. */
export const mapBackendOrderToInvoice = (o: RawOrderDto): InvoiceDTO => {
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

  let mixedPaidAmount = 0;
  let mixedDebtAmount = 0;
  if (isMixedMethod) {
    for (const split of paymentSplits) {
      if (split.method === 'CREDIT' || split.method === 'DEBT') {
        mixedDebtAmount += split.amount;
      } else {
        mixedPaidAmount += split.amount;
      }
    }
  }

  let finalPaidAmount = o.finalAmount || 0;
  if (o.status === 'PendingPayment') {
    finalPaidAmount = 0;
  } else if (isMixedMethod) {
    finalPaidAmount = mixedPaidAmount;
  } else if (isDebtMethod) {
    finalPaidAmount = o.depositAmount || 0;
  }

  let debtAmount = 0;
  let paidDebtAmount = 0;
  if (isMixedMethod) {
    debtAmount = mixedDebtAmount;
    paidDebtAmount = mixedPaidAmount;
  } else if (isDebtMethod) {
    debtAmount = Math.max(0, (o.finalAmount || 0) - (o.depositAmount || 0));
    paidDebtAmount = o.depositAmount || 0;
  }

  const { status, statusLabel } = resolveInvoiceStatus(o.status);

  return {
    orderUuid: o.id,
    invoiceId: o.orderCode || o.id,
    isOutsideShift: o.shiftId === null,
    createdAt: o.orderDate ? (parseOrderDateToLocal(o.orderDate)?.toLocaleString('vi-VN') ?? '') : '',
    createdAtIso: o.orderDate || '',
    branchId: o.branchId || '',
    branchName: o.branchName || '—',
    cashierId: o.cashierId || '',
    cashierName: o.cashierName || 'Thu ngân POS',
    customerId: o.customerId,
    customerName: o.customerName || 'Khách lẻ',
    customerPhone: o.customerPhone || '',
    note: o.note || '',
    paymentMethod: (o.paymentMethod || 'CASH') as InvoiceDTO['paymentMethod'],
    paymentMethodLabel: resolveInvoicePaymentLabel(o.paymentMethod),
    paymentSplits,
    referenceCode: o.referenceCode || '',
    overpaidAmount: Math.max(0, Number(o.overpaidAmount || 0)),
    overpaidRefunded: Boolean(o.overpaidRefunded),
    totalMerchandiseAmount: o.totalAmount || 0,
    totalDiscount: o.discountAmount || 0,
    finalPaidAmount,
    appliedPromotionId: o.appliedPromotionId || null,
    appliedPromotionSummary: o.appliedPromotionSummary || null,
    promotionDiscountAmount: o.promotionDiscountAmount || 0,
    appliedVoucherCode: o.appliedVoucherCode || null,
    voucherDiscountAmount: o.voucherDiscountAmount || 0,
    pointsRedeemed: o.pointsRedeemed || 0,
    pointsDiscountAmount: o.pointsDiscountAmount || 0,
    debtAmount,
    paidDebtAmount,
    status,
    statusLabel,
    items: (o.items || []).map(mapRawOrderItemToInvoiceItem),
  };
};
