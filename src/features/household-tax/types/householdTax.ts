/** Khớp 1-1 với MT_GRMS.Domain.Enums (JsonStringEnumConverter ở Program.cs) */
export type HouseholdTaxGroup = 'Group1_Exempt' | 'Group2_RevenuePercent';
export type TaxFilingStatus = 'Unsubmitted' | 'Submitted';
export type EInvoiceNature = 'Original' | 'Adjusted';
export type EInvoiceAdjustmentType = 'Increase' | 'Decrease' | 'Info';
export type EInvoiceBuyerType = 'Personal' | 'Company';
export type EInvoiceSubmissionStatus = 'Unsubmitted' | 'Submitted';
export type SePayPaymentMethod = 'TM' | 'CK' | 'TM/CK' | 'KHAC';

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
}

export interface EInvoicePagedResult extends PagedResult<EInvoiceDto> {
  totalInvalidCount?: number;
}

export interface TaxProfileResponse {
  taxpayerName: string;
  taxCode: string;
  businessLocation: string;
  phoneNumber: string;
  taxAuthorityName: string | null;
  taxSignerName: string | null;
  defaultInvoiceSymbol: string;
  taxApprovedDate: string | null;
  isProfileComplete: boolean;
  missingFields: string[];
}

export interface UpdateTaxProfileRequest {
  taxCode?: string | null;
  taxAuthorityName: string | null;
  taxSignerName: string | null;
  defaultInvoiceSymbol: string | null;
  taxApprovedDate: string | null;
}

export interface TaxPeriodFilingDto {
  year: number;
  quarter: number;
  periodLabel: string;
  status: TaxFilingStatus;
  filedAtUtc: string | null;
  deadlineLocal: string;
  isOverdue: boolean;
}

export interface UpdatePeriodFilingStatusRequest {
  year: number;
  quarter: number;
  status: TaxFilingStatus;
}

export interface QuarterlyTaxBreakdownDto {
  year: number;
  quarter: number;
  quarterLabel: string;
  posNetRevenue: number;
  offPosTaxableRevenue: number;
  adjustmentNetDelta: number;
  adjustmentsCount: number;
  totalRevenue: number;
  vatTaxableRevenue: number;
  vatNonTaxableRevenue: number;
  vatAmount: number;
  pitExemptQuotaUsed: number;
  pitTaxableRevenue: number;
  pitAmount: number;
  totalTaxAmount: number;
  filingStatus: TaxFilingStatus;
  filedAtUtc: string | null;
  filingDeadlineLocal: string;
  isOverdue: boolean;
}

export interface BranchTaxBreakdownDto {
  branchId: string;
  branchCode: string;
  branchName: string;
  vatTaxableRevenue: number;
  vatNonTaxableRevenue: number;
  totalRevenue: number;
  estimatedVatAmount: number;
  estimatedPitAmount: number;
}

export interface HouseholdTaxSummaryResponse {
  year: number;
  householdGroup: HouseholdTaxGroup;
  householdGroupLabel: string;
  declarationFormCode: string;
  accountingBookCode: string;
  exemptionThreshold: number;
  consolidatedAnnualRevenue: number;
  posNetRevenue: number;
  offPosTaxableRevenue: number;
  adjustmentNetDelta: number;
  vatTaxableRevenue: number;
  vatNonTaxableRevenue: number;
  totalVatAmount: number;
  pitExemptQuotaUsed: number;
  pitTaxableRevenue: number;
  totalPitAmount: number;
  totalTaxAmount: number;
  annualFiling: TaxPeriodFilingDto;
  quarters: QuarterlyTaxBreakdownDto[];
  branchBreakdowns: BranchTaxBreakdownDto[];
}

export interface TaxRevenueBookQuery {
  year: number;
  quarter?: number;
  branchId?: string;
  keyword?: string;
  includeExcluded?: boolean;
  page?: number;
  pageSize?: number;
}

export interface TaxRevenueBookRowDto {
  sourceKind: 'POS_ORDER' | 'CASHBOOK_RECEIPT' | 'EINVOICE_ADJUSTMENT';
  sourceId: string;
  documentCode: string;
  documentDate: string;
  description: string;
  branchId: string | null;
  branchName: string | null;
  grossAmount: number;
  discountAmount: number;
  returnAmount: number;
  netAmount: number;
  vatTaxableAmount: number;
  vatNonTaxableAmount: number;
  paymentMethod: string | null;
  isExcluded: boolean;
  excludeReason: string | null;
  eInvoiceId: string | null;
  eInvoiceReferenceCode: string | null;
  eInvoiceStatus: EInvoiceSubmissionStatus | null;
}

export interface EInvoiceQuery {
  year?: number;
  quarter?: number;
  fromDate?: string;
  toDate?: string;
  branchId?: string;
  submissionStatus?: EInvoiceSubmissionStatus;
  nature?: EInvoiceNature;
  onlyInvalid?: boolean;
  keyword?: string;
  page?: number;
  pageSize?: number;
}

export interface EInvoiceItemDto {
  lineNumber: number;
  itemCode: string;
  itemName: string;
  unitName: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  lineTotal: number;
  lineType: number;
}

export interface EInvoiceDto {
  id: string;
  branchId: string;
  branchName: string | null;
  orderId: string | null;
  orderCode: string | null;
  originalInvoiceId: string | null;
  originalReferenceCode: string | null;
  referenceCode: string;
  invoiceSymbol: string;
  invoiceNumber: string | null;
  invoiceDate: string;
  nature: EInvoiceNature;
  adjustmentType: EInvoiceAdjustmentType | null;
  amount: number;
  vatTaxable: boolean;
  paymentMethod: SePayPaymentMethod;
  buyerType: EInvoiceBuyerType;
  buyerName: string | null;
  buyerLegalName: string | null;
  buyerTaxCode: string | null;
  buyerNationalId: string | null;
  buyerAddress: string | null;
  buyerEmail: string | null;
  buyerPhone: string | null;
  buyerCode: string | null;
  adjustmentReason: string | null;
  submissionStatus: EInvoiceSubmissionStatus;
  submittedAtUtc: string | null;
  createdAt: string;
  isValidForSePay: boolean;
  validationErrors: string[];
}

export interface EInvoiceDetailDto {
  invoice: EInvoiceDto;
  items: EInvoiceItemDto[];
}

export interface CreateEInvoiceFromOrderRequest {
  orderId: string;
  invoiceSymbol?: string | null;
  invoiceDate?: string | null;
  paymentMethod?: SePayPaymentMethod | null;
  buyerType: EInvoiceBuyerType;
  buyerName?: string | null;
  buyerLegalName?: string | null;
  buyerTaxCode?: string | null;
  buyerNationalId?: string | null;
  buyerAddress?: string | null;
  buyerEmail?: string | null;
  buyerPhone?: string | null;
  buyerCode?: string | null;
}

export interface UpdateEInvoiceBuyerRequest {
  invoiceSymbol?: string | null;
  invoiceDate?: string | null;
  paymentMethod?: SePayPaymentMethod | null;
  buyerType: EInvoiceBuyerType;
  buyerName?: string | null;
  buyerLegalName?: string | null;
  buyerTaxCode?: string | null;
  buyerNationalId?: string | null;
  buyerAddress?: string | null;
  buyerEmail?: string | null;
  buyerPhone?: string | null;
  buyerCode?: string | null;
}

export interface CreateAdjustmentEInvoiceRequest {
  originalInvoiceId: string;
  adjustmentType: EInvoiceAdjustmentType;
  amount: number;
  vatTaxable: boolean;
  invoiceDate: string;
  adjustmentReason: string;
  paymentMethod?: SePayPaymentMethod | null;
  buyerType?: EInvoiceBuyerType | null;
  buyerName?: string | null;
  buyerLegalName?: string | null;
  buyerTaxCode?: string | null;
  buyerNationalId?: string | null;
  buyerAddress?: string | null;
  buyerEmail?: string | null;
  buyerPhone?: string | null;
  buyerCode?: string | null;
}

export interface MarkEInvoicesSubmittedRequest {
  items: Array<{ id: string; invoiceNumber?: string | null }>;
}

export interface ExportEInvoicesRequest {
  invoiceIds?: string[] | null;
  year?: number | null;
  quarter?: number | null;
  fromDate?: string | null;
  toDate?: string | null;
  branchId?: string | null;
  submissionStatus?: EInvoiceSubmissionStatus | null;
  nature?: EInvoiceNature | null;
  keyword?: string | null;
}

export interface SePayExportBundleDto {
  exportedAtUtc: string;
  totalInvoices: number;
  createPayloads: unknown[];
  adjustPayloads: unknown[];
}
