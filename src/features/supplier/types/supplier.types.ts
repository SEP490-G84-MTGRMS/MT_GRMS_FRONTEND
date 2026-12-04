export type SupplierType = 'Goods' | 'Service' | 'Both';

export type SupplierStatus = 'Active' | 'Inactive';

export interface SupplierSummary {
  id: string;
  code: string;
  name: string;
  tradeName?: string;
  supplierType: SupplierType;
  contactPerson: string;
  phone: string;
  email?: string;
  address?: string;
  paymentTermDays: number;
  creditLimit: number;
  currentDebt: number;
  overdueDebt: number;
  rating: number;
  status: SupplierStatus;
  linkedCustomerId?: string;
  taxCode?: string;
  companyName?: string;
  invoiceAddress?: string;
  bankName?: string;
  bankAccount?: string;
  accountHolder?: string;
  note?: string;
  createdAt: string;
}

export type APDocType = 'PurchaseInvoice' | 'ServiceInvoice' | 'PaymentVoucher' | 'ReturnAdjustment';

export type APPaymentMethod = 'CASH' | 'BANK_TRANSFER' | 'OTHER';

export interface APLedgerEntry {
  id: string;
  supplierId: string;
  transactionDate: string;
  docType: APDocType;
  docTypeName?: string;
  docNo: string;
  description: string;
  amount: number;
  direction: 1 | -1;
  balanceAfter: number;
  createdByName: string;
  idempotencyKey?: string;
  paymentMethod?: string | null;
  referenceNo?: string | null;
  createdAt?: string;
}

export interface SupplierApAging {
  current: number;
  days1To30: number;
  days31To60: number;
  days61To90: number;
  over90Days: number;
  totalOverdue: number;
  totalDebt: number;
}

export interface SupplierApSummary {
  supplierId: string;
  currentDebt: number;
  overdueDebt: number;
  creditLimit: number;
  paymentTermDays: number;
  openPurchaseOrderCount: number;
  aging: SupplierApAging;
}

export interface APLedgerQueryParams {
  fromDate?: string;
  toDate?: string;
  docType?: APDocType | '';
  pageIndex?: number;
  pageSize?: number;
}

/** Till=1, Safe=2, Bank=3 — khớp BE FinanceAccountType */
export type APPaymentSourceType = 1 | 2 | 3;

export interface RecordAPTransactionCommand {
  supplierId: string;
  transactionDate?: string;
  docType: APDocType;
  docNo?: string;
  description: string;
  amount: number;
  direction: 1 | -1;
  createdByName?: string;
  idempotencyKey: string;
  paymentMethod?: APPaymentMethod;
  referenceNo?: string;
  /** Tài khoản quỹ xuất chi — bắt buộc khi CASH / BANK_TRANSFER */
  paymentSourceAccountId?: string;
  paymentSourceType?: APPaymentSourceType;
}

export interface SupplierStats {
  totalDebt: number;
  overdueDebt: number;
  dueSoon7Days: number;
  totalActive: number;
}

export interface SearchTag {
  id: string;
  type: 'supplier' | 'product' | 'contact' | 'phone';
  value: string;
  label: string;
  subLabel?: string;
}

export interface SupplierSearchSuggestions {
  suppliers: Array<{ id: string; code: string; name: string }>;
  products: Array<{ id: string; sku: string; name: string; supplierId: string; supplierName: string }>;
  contactPersons: Array<{ name: string; supplierId: string; supplierName: string }>;
  phones: Array<{ phone: string; supplierId: string; supplierName: string }>;
}

export interface SupplierFilterState {
  searchTerm?: string;
  code?: string;
  name?: string;
  contactPerson?: string;
  phone?: string;
  supplierType: string;
  debtStatus: string;
  ratingFilter: string;
  status: string;
  supplierIds?: string[];
  productIds?: string[];
  codes?: string[];
  names?: string[];
  contactPersons?: string[];
  phones?: string[];
  tags?: SearchTag[];
  pageIndex: number;
  pageSize: number;
}

export interface CreateSupplierInput {
  code?: string;
  name: string;
  tradeName?: string;
  supplierType: SupplierType;
  contactPerson: string;
  phone: string;
  status?: SupplierStatus;
  email?: string;
  address?: string;
  paymentTermDays: number;
  creditLimit: number;
  taxCode?: string;
  companyName?: string;
  invoiceAddress?: string;
  bankName?: string;
  bankAccount?: string;
  accountHolder?: string;
  note?: string;
  linkedCustomerId?: string;
}

export interface UpdateBasicSupplierInput {
  id: string;
  name: string;
  contactPerson?: string;
  phone: string;
  email?: string;
  status: SupplierStatus;
  taxCode?: string;
  address?: string;
  note?: string;
}

export interface UpdateSupplierBankInput {
  bankName?: string;
  bankAccount?: string;
  accountHolder?: string;
}

export interface UpdateSupplierVatInput {
  companyName?: string;
  taxCode?: string;
  invoiceAddress?: string;
}

export type UpdateSupplierInput = Partial<CreateSupplierInput> & { id: string };

export interface PurchaseOrderItem {
  id: string;
  code: string;
  orderDate: string;
  deliveryDate?: string;
  branchName: string;
  totalAmount: number;
  status: 'PENDING' | 'CONFIRMED' | 'PARTIALLY_RECEIVED' | 'COMPLETED' | 'CANCELLED';
}
