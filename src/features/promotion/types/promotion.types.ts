export type PromotionType = 'ORDER_DISCOUNT' | 'BUY_X_GET_Y' | 'PRODUCT_DISCOUNT';
export type PromotionStatus = 'ACTIVE' | 'UPCOMING' | 'PAUSED' | 'EXPIRED';
export type VoucherDiscountType = 'FIXED_AMOUNT' | 'PERCENT';
export type VoucherBatchStatus = 'ACTIVE' | 'EXPIRED' | 'PAUSED' | 'DEPLETED';
export type VoucherCodeStatus = 'UNUSED' | 'USED' | 'EXPIRED' | 'LOCKED';

export interface PromotionTier {
  id: string;
  tierLevel: number;
  minOrderValue?: number;
  discountType: 'PERCENT' | 'FIXED_AMOUNT';
  discountValue: number;
  maxDiscount?: number;
  buyProductId?: string;
  buyProductName?: string;
  buyUnit?: string;
  requiredQty?: number;
  giftProductId?: string;
  giftProductName?: string;
  giftProductSku?: string;
  giftUnit?: string;
  giftQty?: number;
}

export interface PromotionItem {
  id: string;
  code: string;
  name: string;
  type: PromotionType;
  startDate: string;
  endDate: string;
  status: PromotionStatus;
  isActive?: boolean;
  branches: string[];
  tiers: PromotionTier[];
  usageCount: number;
  budgetLimit?: number;
  totalDiscountGiven: number;
  description?: string;
  createdAt: string;
}

export interface VoucherCodeItem {
  id: string;
  code: string;
  status: VoucherCodeStatus;
  customerName?: string;
  customerPhone?: string;
  usedAt?: string;
  orderCode?: string;
  createdAt: string;
}

export interface VoucherBatchItem {
  id: string;
  batchCode: string;
  name: string;
  discountType: VoucherDiscountType;
  discountValue: number;
  minOrderValue: number;
  maxDiscount?: number;
  totalQuantity: number;
  usedQuantity: number;
  startDate: string;
  endDate: string;
  status: VoucherBatchStatus;
  prefix: string;
  codes: VoucherCodeItem[];
  description?: string;
  allowWithPromotions?: boolean;
  branches?: string[];
}

export interface LoyaltySystemConfig {
  isEnabled: boolean;
  earningRateAmount: number;
  earningPoints: number;
  redemptionRatePoints: number;
  redemptionRateAmount: number;
  minRedemptionPoints: number;
  pointsExpiryMonths: number;
  maxRedemptionPercent: number;
  allowPointsWithPromotions: boolean;
}

export interface PromotionFilterState {
  searchTerm: string;
  type: string;
  status: string;
  branch: string;
}

export interface VoucherFilterState {
  searchTerm: string;
  discountType: string;
  status: string;
}
