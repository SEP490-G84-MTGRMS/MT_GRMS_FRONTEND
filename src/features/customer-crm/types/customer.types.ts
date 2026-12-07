/**
 * Membership tier for loyalty program (kept optional for POS compatibility)
 */
export type MembershipTier = 'Standard' | 'Silver' | 'Gold' | 'VIP';

/**
 * Filter status for accounts receivable
 */
export type DebtFilterStatus = 'ALL' | 'NO_DEBT' | 'DEBT';

/**
 * Summary of a debt-bearing invoice (DEBT, CREDIT, or MIXED with credit split) linked to a customer
 */
export interface CustomerInvoiceSummary {
  id: string;
  date: string;
  amount: number;
  status: 'Debt';
  paymentMethod?: string;
  orderTotal?: number;
}

/**
 * Summary of a debt collection payment receipt
 */
export interface CustomerDebtPaymentSummary {
  id: string;
  date: string;
  amount: number;
  method: 'Cash' | 'VietQR' | string;
  staffName?: string;
  note?: string;
}

/**
 * Customer profile entity DTO matching backend API contract
 */
export interface CustomerDto {
  id: string;
  tenantId?: string;
  customerCode?: string;
  phoneNumber: string;
  fullName: string;
  email?: string;
  address?: string;
  loyaltyPoints: number;
  membershipTier?: MembershipTier;
  currentDebtAR: number;
  totalSpending: number;
  status?: 'Active' | 'Inactive';
  createdAt: string;
  invoices?: CustomerInvoiceSummary[];
  payments?: CustomerDebtPaymentSummary[];
}

/**
 * Payload to create a new customer
 */
export interface CreateCustomerInput {
  phoneNumber: string;
  fullName: string;
  email?: string;
  address?: string;
  membershipTier?: MembershipTier;
}

/**
 * Payload to update customer information
 */
export interface UpdateCustomerInput {
  fullName?: string;
  email?: string;
  address?: string;
}

/**
 * Payload to execute a debt collection receipt
 */
export interface CollectDebtInput {
  customerId: string;
  amount: number;
  method: 'Cash' | 'VietQR';
  targetAccountId?: string;
  note?: string;
  transactionRef?: string;
}

/**
 * VietQR payload structure for instant bank transfer
 */
export interface VietQrConfig {
  bankId: string;
  bankName: string;
  accountNo: string;
  accountName: string;
  amount: number;
  description: string;
  qrDataUrl: string;
}
