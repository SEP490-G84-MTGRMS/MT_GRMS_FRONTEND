/**
 * Kiểu dữ liệu cho phân hệ Sổ quỹ hai két (TILL / SAFE) và Ngân hàng (BANK).
 * Tương ứng Capability: cashbook.
 */

export type CashAccountType = 'CASH' | 'BANK';

export type TransactionType = 'RECEIPT' | 'PAYMENT' | 'ADJUSTMENT';

export type CounterpartyType =
  | 'CUSTOMER'
  | 'SUPPLIER'
  | 'EMPLOYEE'
  | 'TAX_AUTHORITY'
  | 'INTERNAL'
  | 'OTHER';

export type CashbookTaxTreatment =
  | 'ReviewRequired'
  | 'TaxableRevenue'
  | 'NonTaxableReceipt'
  | 'DeductibleExpense'
  | 'NonDeductibleExpense'
  | 'TaxPayment'
  | 'InternalTransfer';

export type ReferenceDocType =
  | 'POS_ORDER'
  | 'SERVICE_EXPENSE'
  | 'PURCHASE_ORDER'
  | 'DEBT_PAYMENT'
  | 'TAX_PAYMENT'
  | 'INTERNAL_TRANSFER'
  | 'MANUAL'
  | 'AUDIT'
  | 'CASH_TRANSIT'
  | 'COMPENSATING';

export type SourceModuleName =
  | 'POS'
  | 'POS_RETAIL'
  | 'CRM_DEBT'
  | 'SERVICE_OPEX'
  | 'TAX_SNAPSHOT'
  | 'INTERNAL_TRANSFER'
  | 'SUPPLIER_PO'
  | 'PAYROLL'
  | 'MANUAL'
  | 'CASHBOOK_MANUAL';

/** Bộ lọc tab loại quỹ trên màn hình Sổ quỹ */
export type FundFilter = 'ALL' | 'CASH' | 'TILL' | 'SAFE' | 'BANK';

/** Bộ lọc trạng thái hạch toán / thuế kiểu KiotViet */
export type AccountingModeFilter = 'ALL' | 'INCLUDED' | 'EXCLUDED' | 'REVIEW';

/** Mục đích chuyển tiền giữa 2 két trong cùng chi nhánh */
export type DrawerTransferPurpose = 'SETUP' | 'TILL_TOP_UP';

/**
 * Tài khoản quỹ trong bảng FinanceAccounts:
 * - Két quầy (CASH + isSafeDeposit = false): chỉ dùng trong ca bán hàng POS của nhân viên.
 * - Két sắt (CASH + isSafeDeposit = true): do Chủ cửa hàng quản lý để thu/chi trực tiếp.
 * - Ngân hàng (BANK): tài khoản chuyển khoản / VietQR.
 */
export interface CashAccount {
  id: string;
  branchId: string;
  branchName: string;
  accountName: string;
  accountType: CashAccountType;
  bankName?: string;
  bankCode?: string;
  accountHolderName?: string;
  accountNumber?: string;
  currentBalance: number;
  initialBalance: number;
  isActive: boolean;
  currency: string;
  isSafeDeposit?: boolean; // true = Két sắt chủ (Safe), false = Két quầy thu ngân (Till)
  isDefault?: boolean; // true = Tài khoản nhận tiền VietQR mặc định
}

/**
 * Một dòng bút toán trên Sổ quỹ (CashbookEntries).
 */
export interface LedgerTransaction {
  id: string;
  transactionCode: string;
  accountId: string;
  accountName: string;
  accountRole?: 'TILL' | 'SAFE' | 'BANK';
  branchId: string;
  transactionType: TransactionType;
  category: string;
  amount: number;
  balanceAfter: number;
  counterpartyType: CounterpartyType;
  counterpartyName: string;
  description: string;
  referenceDocType: ReferenceDocType;
  referenceDocId?: string;
  sourceId?: string | null;
  sourceModuleName?: SourceModuleName;
  sourceType?: string;
  categoryCode?: string;
  taxTreatment?: CashbookTaxTreatment;
  operationId?: string | null;
  shiftId?: string | null;
  linkedTransactionId?: string;
  isAutomated: boolean;
  createdBy: string;
  createdAt: string;

  // Thuộc tính sổ bất biến (append-only) và bút toán đảo
  isVoided?: boolean;
  isCompensating?: boolean;
  originalEntryId?: string;
  voidReason?: string;
}

export interface CashbookFilterParams {
  branchId?: string;
  accountId?: string;
  fundType?: FundFilter;
  accountingMode?: AccountingModeFilter;
  transactionType?: TransactionType | 'ALL';
  sourceType?: string;
  datePeriod?: 'today' | 'last_7_days' | 'this_month' | 'last_month' | 'custom' | 'all';
  startDate?: string;
  endDate?: string;
  searchQuery?: string;
  counterpartyQuery?: string;
  status?: 'ALL' | 'ACTIVE' | 'VOIDED' | 'COMPENSATING';
}

export interface CreateReceiptDTO {
  accountId: string;
  amount: number;
  category: string;
  counterpartyType: CounterpartyType;
  counterpartyName: string;
  description: string;
  categoryCode: string;
  taxTreatment?: CashbookTaxTreatment;
  entryCode?: string;
  occurredAtUtc?: string;
  referenceDocType?: ReferenceDocType;
  referenceDocId?: string;
  sourceModuleName?: SourceModuleName;
  isAutomated?: boolean;
}

export interface CreatePaymentDTO {
  accountId: string;
  amount: number;
  category: string;
  counterpartyType: CounterpartyType;
  counterpartyName: string;
  description: string;
  categoryCode: string;
  taxTreatment?: CashbookTaxTreatment;
  entryCode?: string;
  occurredAtUtc?: string;
  referenceDocType?: ReferenceDocType;
  referenceDocId?: string;
  sourceModuleName?: SourceModuleName;
  isAutomated?: boolean;
  branchId?: string;
}

export interface FundTransferDTO {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  transferFee?: number;
  note?: string;
  performedBy?: string;
}

/** Trạng thái ngữ cảnh do Backend tính sẵn cho modal Chuyển giữa hai két (SETUP / TILL_TOP_UP / BLOCKED) */
export interface DrawerTransferContext {
  branchId: string;
  mode: 'SETUP' | 'TILL_TOP_UP' | 'BLOCKED';
  statusMessage: string;
  canTransfer: boolean;
  allowReverseDirection: boolean;
  safeAccount?: CashAccount | null;
  tillAccount?: CashAccount | null;
  activeShiftId?: string | null;
  activeShiftCode?: string | null;
  isEmployeeShift: boolean;
}

export interface DrawerTransferRequest {
  branchId: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  purpose: DrawerTransferPurpose;
  shiftId?: string | null;
  note?: string;
}

export interface DrawerTransferResult {
  operationId: string;
  purpose: string;
  branchId: string;
  shiftId?: string | null;
  payment: LedgerTransaction;
  receipt: LedgerTransaction;
}

export interface CashbookSummaryKPI {
  totalOpeningBalance: number;
  totalReceipts: number;
  totalPayments: number;
  totalClosingBalance: number;
  totalCashInDrawers: number;
  totalBankDeposits: number;
  totalSafeDepositBalance?: number;
}

export interface TriageItem {
  id: string;
  voucherCode: string;
  referenceCode?: string;
  category: string;
  beneficiaryName?: string;
  description?: string;
  amount: number;
  status: string;
  paymentSourceType?: string;
  branchName?: string;
  nature: string | number;
  suspiciousReason?: string;
  isTaxDeductible?: boolean;
  createdBy?: string;
  note?: string;
  expenseDate: string;
}

export interface ResolveTriageDTO {
  nature: number;
  isTaxDeductible: boolean;
  category?: string;
  resolutionNote: string;
  resolutionAction?: 'CLASSIFY' | 'DISMISS_PERSONAL';
  receiptCategoryCode?:
    | 'OFF_POS_SALE'
    | 'OWNER_DEPOSIT'
    | 'BANK_INTEREST'
    | 'INTERNAL_REIMBURSEMENT';
}
