import { httpClient } from '../../../api/httpClient';
import { mapProblemDetailsToVietnamese } from '../../../api/problemDetailsMapper';

/** Chuẩn hóa thông báo lỗi trả về từ API Khuyến mãi & Voucher sang tiếng Việt dễ hiểu. */
export const extractPromotionApiError = (error: unknown, fallback: string): string => {
  if (!error) return fallback;
  const axiosErr = error as {
    response?: {
      data?: {
        message?: string;
        detail?: string;
      };
    };
    code?: string;
    message?: string;
  };
  const data = axiosErr.response?.data;
  if (data?.message && typeof data.message === 'string' && data.message.trim()) {
    return data.message;
  }
  if (data?.detail && typeof data.detail === 'string' && data.detail.trim()) {
    return data.detail;
  }
  if (axiosErr.response || axiosErr.code) {
    return mapProblemDetailsToVietnamese(error);
  }
  return axiosErr.message || fallback;
};

/** Quy đổi chuỗi ISO UTC từ BE sang ngày YYYY-MM-DD theo múi giờ local của trình duyệt. */
export const toLocalDateInput = (iso?: string): string => {
  if (!iso) return '';
  const hasTz = /[Zz]$|[+-]\d{2}:\d{2}$/.test(iso);
  const parsed = new Date(hasTz ? iso : `${iso}Z`);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  const yyyy = parsed.getFullYear();
  const mm = String(parsed.getMonth() + 1).padStart(2, '0');
  const dd = String(parsed.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

/** Loại bỏ thẻ metadata kỹ thuật [CONFIG_JSON] khỏi mô tả hiển thị của đợt voucher. */
export const stripVoucherConfigTag = (desc?: string): string =>
  (desc || '').replace(/\[CONFIG_JSON\][\s\S]*?\[\/CONFIG_JSON\]/gi, '').trim();

export interface PromotionConditionDto {
  id?: string;
  productId: string;
  productName?: string;
  productRole: 'BUY' | 'GIFT' | 'DISCOUNT';
  minQty: number;
  discountValue?: number;
  note?: string;
}

export interface PromotionDto {
  id: string;
  promotionCode: string;
  promotionName: string;
  type: 'ORDER_DISCOUNT' | 'FIXED_AMOUNT' | 'PERCENT' | 'BUY_X_GET_Y' | 'PRODUCT_DISCOUNT';
  discountValue: number;
  minOrderValue: number;
  maxDiscountAmount?: number;
  usageLimit?: number;
  usedCount: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
  description?: string;
  targetBranches: string;
  budgetLimit?: number;
  totalDiscountGiven: number;
  createdAt: string;
  conditions: PromotionConditionDto[];
}

export interface PromotionCreateRequest {
  promotionCode: string;
  promotionName: string;
  type: string;
  discountValue: number;
  minOrderValue: number;
  maxDiscountAmount?: number;
  usageLimit?: number;
  startDate: string;
  endDate: string;
  isActive?: boolean;
  description?: string;
  targetBranches?: string;
  budgetLimit?: number;
  conditions?: PromotionConditionDto[];
}

export interface PromotionUpdateRequest {
  promotionName: string;
  type: string;
  discountValue: number;
  minOrderValue: number;
  maxDiscountAmount?: number;
  usageLimit?: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
  description?: string;
  targetBranches?: string;
  budgetLimit?: number;
  conditions?: PromotionConditionDto[];
}

export interface PromotionFilterQuery {
  searchTerm?: string;
  type?: string;
  status?: string;
  pageIndex?: number;
  pageSize?: number;
}

export interface CartItemDto {
  productId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  conversionRate?: number;
  unit?: string;
}

export interface CartGiftItemDto {
  productId: string;
  productName: string;
  quantity: number;
  reason: string;
  promotionId?: string;
  unitName?: string;
  equivalentValue?: number;
}

export interface CartItemDiscountDto {
  productId: string;
  discountAmount: number;
}

export interface ValidateVoucherResponse {
  isValid: boolean;
  message: string;
  discountAmount: number;
  code?: string;
  promotionId?: string;
  promotionName?: string;
  discountType?: string;
  discountValue?: number;
  allowWithPromotions?: boolean;
}

export interface EvaluateCartRequest {
  items: CartItemDto[];
  subTotal: number;
  couponCode?: string;
  branchId?: string;
  customerId?: string;
}

export interface EvaluateCartResponse {
  subTotal: number;
  totalDiscountAmount: number;
  finalAmount: number;
  appliedPromotions: string[];
  giftItems: CartGiftItemDto[];
  voucherResult?: ValidateVoucherResponse | null;
  itemDiscounts?: CartItemDiscountDto[];
  appliedPromotionId?: string | null;
}

export interface VoucherBatchDto {
  id: string;
  batchCode: string;
  name: string;
  discountType: 'FIXED_AMOUNT' | 'PERCENT';
  discountValue: number;
  minOrderValue: number;
  maxDiscountAmount?: number;
  totalQuantity: number;
  usedQuantity: number;
  startDate: string;
  endDate: string;
  status: 'ACTIVE' | 'EXPIRED' | 'PAUSED' | 'DEPLETED';
  prefix: string;
  description?: string;
  createdAt: string;
  allowWithPromotions?: boolean;
  targetBranches?: string;
}

export interface VoucherBatchCreateRequest {
  batchCode: string;
  name: string;
  discountType: 'FIXED_AMOUNT' | 'PERCENT';
  discountValue: number;
  minOrderValue: number;
  maxDiscountAmount?: number;
  totalQuantity: number;
  startDate: string;
  endDate: string;
  prefix: string;
  description?: string;
  allowWithPromotions?: boolean;
  targetBranches?: string;
}

export interface VoucherCodeDto {
  id: string;
  promotionId: string;
  code: string;
  status: 'UNUSED' | 'USED' | 'EXPIRED' | 'LOCKED';
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  orderId?: string;
  orderCode?: string;
  usedAt?: string;
  createdAt: string;
}

export interface LoyaltyConfigDto {
  isEnabled: boolean;
  earningRateAmount: number;
  earningPoints: number;
  redemptionRatePoints: number;
  redemptionRateAmount: number;
  minRedemptionPoints: number;
  allowPointsWithPromotions: boolean;
  pointsExpiryMonths?: number;
  maxRedemptionPercent?: number;
}

/** Client API tập trung cho phân hệ Khuyến mãi, Đợt Voucher và Cấu hình Tích điểm thành viên. */
export const promotionApi = {
  // 1. Promotions
  /** Lấy danh sách chương trình khuyến mãi có phân trang và lọc theo từ khóa/loại/trạng thái/chi nhánh. */
  async getPromotions(query?: PromotionFilterQuery) {
    const res = await httpClient.get<{ success: boolean; data: { items: PromotionDto[]; totalItems: number; page: number; pageSize: number } }>('/promotions', { params: query });
    return res.data?.data;
  },

  /** Tạo mới một chương trình khuyến mãi kèm danh sách điều kiện sản phẩm/bậc thang. */
  async createPromotion(data: PromotionCreateRequest) {
    const res = await httpClient.post<{ success: boolean; data: PromotionDto }>('/promotions', data);
    return res.data?.data;
  },

  /** Cập nhật chương trình khuyến mãi theo ID. */
  async updatePromotion(id: string, data: PromotionUpdateRequest) {
    const res = await httpClient.put<{ success: boolean; data: PromotionDto }>(`/promotions/${id}`, data);
    return res.data?.data;
  },

  /** Bật/tắt trạng thái kích hoạt của chương trình khuyến mãi. */
  async togglePromotionStatus(id: string) {
    const res = await httpClient.patch<{ success: boolean; data: boolean }>(`/promotions/${id}/status`);
    return res.data?.data;
  },

  /** Xóa mềm chương trình khuyến mãi (chỉ xóa được khi đã tạm dừng/hết hạn). */
  async deletePromotion(id: string) {
    const res = await httpClient.delete<{ success: boolean; data: boolean }>(`/promotions/${id}`);
    return res.data?.data;
  },

  /** Thẩm định giỏ hàng POS để tính tự động ưu đãi tốt nhất (Best-Offer), quà tặng và voucher. */
  async evaluateCart(data: EvaluateCartRequest) {
    const res = await httpClient.post<{ success: boolean; data: EvaluateCartResponse }>('/promotions/evaluate-cart', data);
    return res.data?.data;
  },

  // 2. Vouchers
  /** Lấy danh sách các đợt phát hành voucher có phân trang và lọc. */
  async getVoucherBatches(params?: { pageIndex?: number; pageSize?: number; searchTerm?: string; status?: string }) {
    const res = await httpClient.get<{ success: boolean; data: { items: VoucherBatchDto[]; totalItems: number; page: number; pageSize: number } }>('/vouchers', { params });
    return res.data?.data;
  },

  /** Tạo đợt phát hành voucher mới (có thể giới hạn theo chi nhánh và tự sinh mã ngay). */
  async createVoucherBatch(data: VoucherBatchCreateRequest) {
    const res = await httpClient.post<{ success: boolean; data: VoucherBatchDto }>('/vouchers', data);
    return res.data?.data;
  },

  /** Cập nhật cấu hình đợt phát hành voucher (mức giảm, hạn dùng, chi nhánh, cờ gộp KM). */
  async updateVoucherBatch(id: string, data: {
    name: string;
    discountType: 'FIXED_AMOUNT' | 'PERCENT';
    discountValue: number;
    minOrderValue: number;
    maxDiscountAmount?: number;
    startDate: string;
    endDate: string;
    description?: string;
    allowWithPromotions?: boolean;
    targetBranches?: string;
  }) {
    const res = await httpClient.put<{ success: boolean; data: VoucherBatchDto }>(`/vouchers/${id}`, data);
    return res.data?.data;
  },

  /** Sinh bổ sung hàng loạt mã voucher ngẫu nhiên cho một đợt phát hành. */
  async generateVoucherCodes(batchId: string, quantity: number, prefix?: string) {
    const res = await httpClient.post<{ success: boolean; data: number }>(`/vouchers/${batchId}/generate-codes`, { quantity, prefix });
    return res.data?.data;
  },

  /** Lấy danh sách các mã voucher chi tiết bên trong một đợt phát hành. */
  async getVoucherCodes(batchId: string, params?: { pageIndex?: number; pageSize?: number; status?: string }) {
    const res = await httpClient.get<{ success: boolean; data: { items: VoucherCodeDto[]; totalItems: number; page: number; pageSize: number } }>(`/vouchers/${batchId}/codes`, { params });
    return res.data?.data;
  },

  /** Xóa mềm đợt phát hành voucher (chỉ xóa khi đã tạm dừng/hết hạn/hết lượt). */
  async deleteVoucherBatch(batchId: string) {
    const res = await httpClient.delete<{ success: boolean; data: boolean }>(`/vouchers/${batchId}`);
    return res.data?.data;
  },

  /** Bật/tắt trạng thái lưu hành của đợt phát hành voucher. */
  async toggleVoucherBatchStatus(batchId: string) {
    const res = await httpClient.patch<{ success: boolean; data: boolean }>(`/vouchers/${batchId}/status`);
    return res.data?.data;
  },

  /** Kiểm tra hợp lệ mã voucher tại quầy POS (hạn dùng, chi nhánh, đơn tối thiểu, khách hàng, quy tắc gộp KM). */
  async validateVoucher(
    code: string,
    cartTotal: number,
    customerId?: string,
    hasOtherPromotions?: boolean,
    branchId?: string
  ) {
    const res = await httpClient.post<{ success: boolean; message?: string; data?: ValidateVoucherResponse }>('/vouchers/validate', {
      code,
      cartTotal,
      customerId,
      hasOtherPromotions,
      branchId,
    });
    if (res.data?.data) {
      return res.data.data;
    }
    return {
      isValid: false,
      message: res.data?.message || 'Mã voucher không tồn tại',
      discountAmount: 0,
    };
  },

  // 3. Loyalty Configuration
  /** Lấy cấu hình tích điểm và quy đổi điểm thành viên hiện tại của cửa hàng. */
  async getLoyaltyConfig() {
    const res = await httpClient.get<{ success: boolean; data: LoyaltyConfigDto }>('/loyalty-config');
    return res.data?.data;
  },

  /** Lưu cập nhật cấu hình tích điểm và quy đổi điểm thành viên. */
  async updateLoyaltyConfig(data: LoyaltyConfigDto) {
    const res = await httpClient.put<{ success: boolean; data: LoyaltyConfigDto }>('/loyalty-config', data);
    return res.data?.data;
  },
};

