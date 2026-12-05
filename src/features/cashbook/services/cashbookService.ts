import type {
  CashAccount,
  CashbookFilterParams,
  CashbookSummaryKPI,
  CounterpartyType,
  CreatePaymentDTO,
  CreateReceiptDTO,
  CreateVoucherDTO,
  DrawerTransferContext,
  DrawerTransferRequest,
  DrawerTransferResult,
  FundTransferDTO,
  LedgerTransaction,
  ReferenceDocType,
  ResolveTriageDTO,
  SourceModuleName,
  TriageItem,
} from '../types/cashbook.types';
import { financeHttpClient } from '../../../api/financeHttpClient';
import { generateUuidV7 } from '../../../utils/uuid';
import { CATEGORY_LABELS } from '../utils/cashbookFormatters';
import { buildCashbookCsv } from '../utils/cashbookCsv';

// =============================================================================
// 1. KIỂU DỮ LIỆU RESPONSE TỪ BACKEND (khớp 1-1 với CashbookDtos.cs)
// =============================================================================

export interface BackendCashbookEntryResponse {
  id: string;
  entryCode: string;
  accountId: string;
  accountType: string;
  accountName?: string | null;
  branchId?: string | null;
  entryType: string;
  amount: number;
  balanceAfter: number;
  sourceType: string;
  sourceId?: string | null;
  referenceCode: string;
  description: string;
  occurredAtUtc: string;
  categoryCode?: string;
  taxTreatment?: LedgerTransaction['taxTreatment'];
  isVoided?: boolean;
  operationId?: string | null;
  shiftId?: string | null;
  category?: string | null;
  counterpartyType?: string | null;
  counterpartyName?: string | null;
  createdByName?: string | null;
}

export interface BackendCashAccountResponse {
  id: string;
  branchId?: string | null;
  branchName: string;
  accountName: string;
  accountType: 'CASH' | 'BANK';
  bankName?: string;
  bankCode?: string;
  accountHolderName?: string;
  isDefaultForVietQr?: boolean;
  accountNumber?: string;
  currentBalance: number;
  initialBalance: number;
  isActive: boolean;
  currency: string;
  isSafeDeposit: boolean;
}

export interface BackendCashbookSummaryResponse {
  totalOpeningBalance: number;
  totalReceipts: number;
  totalPayments: number;
  totalClosingBalance: number;
  totalCashInDrawers: number;
  totalBankDeposits: number;
  totalSafeDepositBalance: number;
}

interface BackendDrawerTransferContextResponse {
  branchId: string;
  mode: 'SETUP' | 'TILL_TOP_UP' | 'BLOCKED';
  statusMessage: string;
  canTransfer: boolean;
  allowReverseDirection: boolean;
  safeAccount?: BackendCashAccountResponse | null;
  tillAccount?: BackendCashAccountResponse | null;
  activeShiftId?: string | null;
  activeShiftCode?: string | null;
  isEmployeeShift: boolean;
}

// =============================================================================
// 2. BẢNG ÁNH XẠ GỌN TỪ SOURCE_TYPE -> METADATA HIỂN THỊ (thay chuỗi if/else dài)
// =============================================================================

interface SourceTypeMetadata {
  module: SourceModuleName;
  refDoc: ReferenceDocType;
  defaultCounterparty: CounterpartyType;
  fallbackCategory: string;
}

/**
 * Bảng tra cứu nguồn phát sinh giao dịch theo SourceType chuẩn Backend.
 * Chỉ dùng làm metadata hiển thị phụ (tên phân hệ khi xuất CSV / nhãn in phiếu),
 * KHÔNG đoán nghiệp vụ bằng chuỗi mô tả tự do.
 */
const SOURCE_TYPE_META: Record<string, SourceTypeMetadata> = {
  POS: { module: 'POS_RETAIL', refDoc: 'POS_ORDER', defaultCounterparty: 'CUSTOMER', fallbackCategory: 'Doanh thu bán hàng POS' },
  POS_SALE: { module: 'POS_RETAIL', refDoc: 'POS_ORDER', defaultCounterparty: 'CUSTOMER', fallbackCategory: 'Doanh thu bán hàng POS' },
  DEBT: { module: 'CRM_DEBT', refDoc: 'DEBT_PAYMENT', defaultCounterparty: 'CUSTOMER', fallbackCategory: 'Thu nợ khách hàng' },
  DEBT_REPAYMENT: { module: 'CRM_DEBT', refDoc: 'DEBT_PAYMENT', defaultCounterparty: 'CUSTOMER', fallbackCategory: 'Thu nợ khách hàng' },
  SUPPLIER_PAYMENT: { module: 'SUPPLIER_PO', refDoc: 'PURCHASE_ORDER', defaultCounterparty: 'SUPPLIER', fallbackCategory: 'Thanh toán công nợ NCC' },
  AP_PAYMENT: { module: 'SUPPLIER_PO', refDoc: 'PURCHASE_ORDER', defaultCounterparty: 'SUPPLIER', fallbackCategory: 'Thanh toán công nợ NCC' },
  EXPENSE: { module: 'SERVICE_OPEX', refDoc: 'SERVICE_EXPENSE', defaultCounterparty: 'SUPPLIER', fallbackCategory: 'Chi phí vận hành' },
  EXPENSE_REVERSAL: { module: 'SERVICE_OPEX', refDoc: 'SERVICE_EXPENSE', defaultCounterparty: 'SUPPLIER', fallbackCategory: 'Bút toán đảo hủy chi phí' },
  SHIFT_EXPENSE: { module: 'SERVICE_OPEX', refDoc: 'SERVICE_EXPENSE', defaultCounterparty: 'SUPPLIER', fallbackCategory: 'Chi lặt vặt trong ca POS' },
  SALARY: { module: 'PAYROLL', refDoc: 'MANUAL', defaultCounterparty: 'EMPLOYEE', fallbackCategory: 'Chi lương nhân viên' },
  SALARY_ADVANCE: { module: 'PAYROLL', refDoc: 'MANUAL', defaultCounterparty: 'EMPLOYEE', fallbackCategory: 'Tạm ứng lương nhân viên' },
  PAYSLIP: { module: 'PAYROLL', refDoc: 'MANUAL', defaultCounterparty: 'EMPLOYEE', fallbackCategory: 'Chi lương nhân viên' },
  TAX_PAYMENT: { module: 'TAX_SNAPSHOT', refDoc: 'TAX_PAYMENT', defaultCounterparty: 'TAX_AUTHORITY', fallbackCategory: 'Nộp thuế nhà nước' },
  INTERNAL_TRANSFER: { module: 'INTERNAL_TRANSFER', refDoc: 'INTERNAL_TRANSFER', defaultCounterparty: 'INTERNAL', fallbackCategory: 'Chuyển tiền nội bộ' },
  CASH_DROP: { module: 'INTERNAL_TRANSFER', refDoc: 'INTERNAL_TRANSFER', defaultCounterparty: 'INTERNAL', fallbackCategory: 'Bàn giao tiền sang két sắt' },
  BANK_DEPOSIT: { module: 'INTERNAL_TRANSFER', refDoc: 'INTERNAL_TRANSFER', defaultCounterparty: 'INTERNAL', fallbackCategory: 'Nộp tiền vào ngân hàng' },
  SHIFT_OPENING_FLOAT: { module: 'INTERNAL_TRANSFER', refDoc: 'INTERNAL_TRANSFER', defaultCounterparty: 'INTERNAL', fallbackCategory: 'Tiền đầu ca tại két quầy' },
  SHIFT_CASH_IN: { module: 'INTERNAL_TRANSFER', refDoc: 'INTERNAL_TRANSFER', defaultCounterparty: 'INTERNAL', fallbackCategory: 'Nạp tiền vào két quầy trong ca' },
  ADJUSTMENT: { module: 'MANUAL', refDoc: 'AUDIT', defaultCounterparty: 'INTERNAL', fallbackCategory: 'Kiểm kê chênh lệch két' },
  COMPENSATING: { module: 'MANUAL', refDoc: 'MANUAL', defaultCounterparty: 'INTERNAL', fallbackCategory: 'Bút toán đảo hủy giao dịch' },
};

const VALID_COUNTERPARTY_TYPES = new Set<CounterpartyType>([
  'CUSTOMER',
  'SUPPLIER',
  'EMPLOYEE',
  'TAX_AUTHORITY',
  'INTERNAL',
  'OTHER',
]);

/** Kích thước mỗi lô tải khi Xuất Excel toàn kỳ (khớp giới hạn tối đa 500 bản ghi/trang ở Backend). */
const EXPORT_BATCH_SIZE = 500;
const EXPORT_MAX_PAGES = 20;

// =============================================================================
// 3. HÀM CHUẨN HÓA DỮ LIỆU GỌN (mỗi hàm 1 trách nhiệm, < 45 dòng)
// =============================================================================

/** Chuẩn hóa DTO tài khoản quỹ từ Backend sang model CashAccount dùng chung trên FE. */
function mapBackendAccount(raw: BackendCashAccountResponse): CashAccount {
  return {
    id: raw.id,
    branchId: raw.branchId || 'ALL',
    branchName: raw.branchName,
    accountName: raw.accountName,
    accountType: raw.accountType,
    bankName: raw.bankName,
    bankCode: raw.bankCode,
    accountHolderName: raw.accountHolderName,
    accountNumber: raw.accountNumber,
    currentBalance: Number(raw.currentBalance),
    initialBalance: Number(raw.initialBalance),
    isActive: raw.isActive,
    currency: raw.currency || 'VND',
    isSafeDeposit: raw.isSafeDeposit,
    isDefault: raw.isDefaultForVietQr === true,
  };
}

/** Xác định vai trò két (TILL / SAFE / BANK) từ chuỗi accountType của Backend. */
function resolveAccountRole(accountType?: string): 'TILL' | 'SAFE' | 'BANK' {
  const upper = (accountType || '').toUpperCase();
  if (upper === 'TILL') return 'TILL';
  if (upper === 'BANK') return 'BANK';
  return 'SAFE';
}

/** Fallback tên tài khoản quỹ theo vai trò khi dữ liệu cũ/mock không có accountName. */
function resolveFallbackAccountName(accountType?: string): string {
  const role = resolveAccountRole(accountType);
  if (role === 'TILL') return 'Két quầy';
  if (role === 'BANK') return 'Tài khoản ngân hàng';
  return 'Két sắt';
}

/** Xác định nhóm đối tượng hợp lệ từ Backend; chỉ fallback theo SourceType nếu BE trả trống. */
function resolveCounterpartyType(
  rawType?: string | null,
  fallback: CounterpartyType = 'INTERNAL'
): CounterpartyType {
  const upper = (rawType || '').toUpperCase() as CounterpartyType;
  return VALID_COUNTERPARTY_TYPES.has(upper) ? upper : fallback;
}

/**
 * Chuyển DTO bút toán từ Backend sang LedgerTransaction.
 * Backend đã trả sẵn accountName, category và createdByName nên FE chỉ ánh xạ trực tiếp,
 * không còn gọi API phụ nối tên hay suy đoán nghiệp vụ qua text mô tả.
 */
function mapBackendEntryToLedgerTransaction(
  entry: BackendCashbookEntryResponse,
  fallbackAccountName?: string
): LedgerTransaction {
  const isReceipt = entry.entryType.toUpperCase() === 'RECEIPT';
  const isAdjustment = entry.sourceType === 'ADJUSTMENT';
  const isCompensating =
    entry.sourceType === 'COMPENSATING' || entry.sourceType === 'EXPENSE_REVERSAL';
  const isInternalTransfer =
    entry.taxTreatment === 'InternalTransfer' ||
    SOURCE_TYPE_META[entry.sourceType]?.module === 'INTERNAL_TRANSFER';

  const meta = SOURCE_TYPE_META[entry.sourceType];
  const category =
    entry.category?.trim() ||
    (entry.categoryCode && CATEGORY_LABELS[entry.categoryCode]) ||
    meta?.fallbackCategory ||
    'Giao dịch thu chi';

  return {
    id: entry.id,
    transactionCode: entry.entryCode,
    accountId: entry.accountId,
    accountName:
      entry.accountName?.trim() ||
      fallbackAccountName ||
      resolveFallbackAccountName(entry.accountType),
    accountRole: resolveAccountRole(entry.accountType),
    branchId: entry.branchId || 'ALL',
    transactionType: isAdjustment ? 'ADJUSTMENT' : isReceipt ? 'RECEIPT' : 'PAYMENT',
    category,
    // Riêng bút toán điều chỉnh kiểm kê (ADJUSTMENT) chiều chi được biểu diễn bằng số âm để phân biệt thiếu/thừa quỹ
    amount:
      isAdjustment && !isReceipt
        ? -Math.abs(Number(entry.amount))
        : Math.abs(Number(entry.amount)),
    balanceAfter: Number(entry.balanceAfter),
    counterpartyType: resolveCounterpartyType(entry.counterpartyType, meta?.defaultCounterparty),
    counterpartyName: entry.counterpartyName?.trim() || entry.referenceCode || entry.sourceType,
    description: entry.description || '',
    referenceDocType: isInternalTransfer ? 'INTERNAL_TRANSFER' : (meta?.refDoc ?? 'MANUAL'),
    referenceDocId: entry.referenceCode || entry.sourceId || undefined,
    sourceId: entry.sourceId,
    sourceModuleName: isInternalTransfer ? 'INTERNAL_TRANSFER' : (meta?.module ?? 'MANUAL'),
    sourceType: entry.sourceType,
    categoryCode: entry.categoryCode,
    taxTreatment: entry.taxTreatment,
    operationId: entry.operationId ?? null,
    shiftId: entry.shiftId ?? null,
    isAutomated: entry.sourceType !== 'MANUAL',
    isVoided: entry.isVoided,
    isCompensating,
    originalEntryId: isCompensating ? entry.sourceId || undefined : undefined,
    linkedTransactionId:
      isCompensating || isInternalTransfer
        ? entry.operationId || entry.sourceId || undefined
        : undefined,
    createdBy: entry.createdByName?.trim() || 'Hệ thống',
    createdAt: entry.occurredAtUtc,
  };
}

/**
 * Đóng gói bộ lọc của giao diện thành query string đúng định dạng Backend GET /cashbook/entries.
 * Dùng chung cho cả tải bảng phân trang lẫn Xuất Excel toàn kỳ để kết quả khớp nhau 100%.
 */
function buildEntriesQueryParams(
  params: CashbookFilterParams,
  page: number,
  pageSize: number
): Record<string, unknown> {
  const queryParams: Record<string, unknown> = { page, pageSize };

  if (params.accountId && params.accountId !== 'ALL') queryParams.accountId = params.accountId;
  if (params.branchId && params.branchId !== 'ALL') queryParams.branchId = params.branchId;
  if (params.fundType && params.fundType !== 'ALL') queryParams.fundType = params.fundType;
  if (params.accountingMode && params.accountingMode !== 'ALL') {
    queryParams.accountingMode = params.accountingMode;
  }
  // Gắn mốc đầu/cuối ngày theo múi giờ Việt Nam (UTC+7) để Backend lọc trọn ngày chính xác
  if (params.startDate) queryParams.fromDate = `${params.startDate}T00:00:00+07:00`;
  if (params.endDate) queryParams.toDate = `${params.endDate}T23:59:59.999999+07:00`;

  if (params.sourceType) {
    queryParams.sourceType = params.sourceType;
  } else if (params.transactionType === 'ADJUSTMENT') {
    queryParams.sourceType = 'ADJUSTMENT';
  } else if (params.transactionType && params.transactionType !== 'ALL') {
    queryParams.entryType = params.transactionType;
  }

  if (params.status && params.status !== 'ALL') queryParams.status = params.status;
  if (params.searchQuery?.trim()) queryParams.keyword = params.searchQuery.trim();
  if (params.counterpartyQuery?.trim()) queryParams.counterparty = params.counterpartyQuery.trim();

  return queryParams;
}

/** Xây payload gửi chung cho cả API lập Phiếu thu (/receipts) và Phiếu chi (/payments). */
function buildVoucherPayload(dto: CreateVoucherDTO): Record<string, unknown> {
  return {
    accountId: dto.accountId,
    amount: dto.amount,
    category: dto.category,
    categoryCode: dto.categoryCode,
    taxTreatment: dto.taxTreatment,
    entryCode: dto.entryCode?.trim() || undefined,
    occurredAtUtc: dto.occurredAtUtc || undefined,
    counterpartyType: dto.counterpartyType,
    counterpartyName: dto.counterpartyName?.trim() || undefined,
    description: dto.description,
    referenceCode: dto.referenceDocId,
  };
}

// =============================================================================
// 4. LỚP SERVICE GIAO TIẾP API BACKEND (/api/cashbook/*)
// =============================================================================

export const cashbookService = {
  /** Lấy danh sách tài khoản quỹ đang hoạt động (Két quầy Till, Két sắt Safe, Ngân hàng Bank). */
  async getCashAccounts(branchId?: string): Promise<CashAccount[]> {
    const params = branchId && branchId !== 'ALL' ? { branchId } : {};
    const res = await financeHttpClient.get<{ data: BackendCashAccountResponse[] }>(
      '/cashbook/accounts',
      { params }
    );
    return res.data.data.filter((acc) => acc.isActive).map(mapBackendAccount);
  },

  /**
   * Lấy 1 trang danh sách bút toán Sổ quỹ theo bộ lọc hiện tại.
   * Không tự gọi thêm /cashbook/accounts vì Backend đã trả sẵn accountName trong từng bút toán;
   * tham số preloadedAccounts chỉ giữ lại làm fallback tùy chọn cho caller/test cũ.
   */
  async getTransactions(
    params: CashbookFilterParams = {},
    page = 1,
    pageSize = 15,
    preloadedAccounts?: CashAccount[]
  ): Promise<{ items: LedgerTransaction[]; totalItems: number }> {
    const queryParams = buildEntriesQueryParams(params, page, pageSize);
    const res = await financeHttpClient.get<{
      data: BackendCashbookEntryResponse[];
      totalItems?: number;
    }>('/cashbook/entries', { params: queryParams });

    const entries = res.data.data;
    const fallbackNameMap = preloadedAccounts?.length
      ? new Map(preloadedAccounts.map((acc) => [acc.id, acc.accountName]))
      : undefined;

    return {
      items: entries.map((entry) =>
        mapBackendEntryToLedgerTransaction(entry, fallbackNameMap?.get(entry.accountId))
      ),
      totalItems: res.data.totalItems ?? entries.length,
    };
  },

  /**
   * Tải đầy đủ toàn bộ giao dịch khớp bộ lọc hiện tại để Xuất Excel (CSV).
   * Tự động lặp theo lô 500 bản ghi/trang thay vì chỉ xuất 10 dòng đang hiển thị trên bảng.
   */
  async getAllTransactionsForExport(
    params: CashbookFilterParams = {}
  ): Promise<LedgerTransaction[]> {
    const allItems: LedgerTransaction[] = [];

    for (let currentPage = 1; currentPage <= EXPORT_MAX_PAGES; currentPage++) {
      const pageResult = await this.getTransactions(params, currentPage, EXPORT_BATCH_SIZE);
      allItems.push(...pageResult.items);

      // Dừng ngay khi đã gom đủ tổng số bản ghi hoặc trang trả về ít hơn kích thước lô
      if (
        allItems.length >= pageResult.totalItems ||
        pageResult.items.length < EXPORT_BATCH_SIZE
      ) {
        break;
      }
    }

    return allItems;
  },

  /** Lập Phiếu thu thủ công vào Két sắt (Safe) hoặc Ngân hàng (Bank). */
  async createReceipt(
    dto: CreateReceiptDTO,
    idempotencyKey = generateUuidV7()
  ): Promise<LedgerTransaction> {
    if (dto.amount <= 0) {
      throw new Error('Số tiền thu phải lớn hơn 0');
    }

    const res = await financeHttpClient.post<{ data: BackendCashbookEntryResponse }>(
      '/cashbook/receipts',
      buildVoucherPayload(dto),
      { headers: { 'Idempotency-Key': idempotencyKey } }
    );
    return mapBackendEntryToLedgerTransaction(res.data.data);
  },

  /** Lập Phiếu chi thủ công từ Két sắt (Safe) hoặc Ngân hàng (Bank). */
  async createPayment(
    dto: CreatePaymentDTO,
    idempotencyKey = generateUuidV7()
  ): Promise<LedgerTransaction> {
    if (dto.amount <= 0) {
      throw new Error('Số tiền chi phải lớn hơn 0');
    }

    const res = await financeHttpClient.post<{ data: BackendCashbookEntryResponse }>(
      '/cashbook/payments',
      buildVoucherPayload(dto),
      { headers: { 'Idempotency-Key': idempotencyKey } }
    );
    return mapBackendEntryToLedgerTransaction(res.data.data);
  },

  /**
   * Hủy (đảo) một phiếu thủ công: ghi thêm bút toán bù trừ COMPENSATING, giữ nguyên phiếu gốc (append-only).
   * Header Idempotency-Key được financeHttpClient interceptor tự động gắn cho mọi POST request.
   */
  async voidTransaction(transactionId: string, reason: string): Promise<LedgerTransaction> {
    const res = await financeHttpClient.post<{ data: BackendCashbookEntryResponse }>(
      `/cashbook/entries/${transactionId}/void`,
      { reason: reason.trim() }
    );
    return mapBackendEntryToLedgerTransaction(res.data.data);
  },

  /** Chuyển tiền nội bộ giữa Két sắt <-> Ngân hàng hoặc giữa hai Tài khoản ngân hàng. */
  async transferFunds(
    dto: FundTransferDTO,
    idempotencyKey = generateUuidV7()
  ): Promise<{ payment: LedgerTransaction; receipt: LedgerTransaction }> {
    if (dto.amount <= 0) {
      throw new Error('Số tiền chuyển quỹ phải lớn hơn 0');
    }
    if (dto.fromAccountId === dto.toAccountId) {
      throw new Error('Tài khoản nguồn và tài khoản đích không được trùng nhau');
    }

    const res = await financeHttpClient.post<{
      data: { payment: BackendCashbookEntryResponse; receipt: BackendCashbookEntryResponse };
    }>(
      '/cashbook/transfers',
      {
        fromAccountId: dto.fromAccountId,
        toAccountId: dto.toAccountId,
        amount: dto.amount,
        note: dto.note,
      },
      { headers: { 'Idempotency-Key': idempotencyKey } }
    );
    return {
      payment: mapBackendEntryToLedgerTransaction(res.data.data.payment),
      receipt: mapBackendEntryToLedgerTransaction(res.data.data.receipt),
    };
  },

  /** Lấy trạng thái cho phép chuyển giữa hai két (SETUP / TILL_TOP_UP / BLOCKED) từ Backend. */
  async getDrawerTransferContext(branchId: string): Promise<DrawerTransferContext> {
    const res = await financeHttpClient.get<{ data: BackendDrawerTransferContextResponse }>(
      '/cashbook/drawer-transfers/context',
      { params: { branchId } }
    );
    const data = res.data.data;
    return {
      branchId: data.branchId,
      mode: data.mode,
      statusMessage: data.statusMessage,
      canTransfer: data.canTransfer,
      allowReverseDirection: data.allowReverseDirection,
      safeAccount: data.safeAccount ? mapBackendAccount(data.safeAccount) : null,
      tillAccount: data.tillAccount ? mapBackendAccount(data.tillAccount) : null,
      activeShiftId: data.activeShiftId ?? null,
      activeShiftCode: data.activeShiftCode ?? null,
      isEmployeeShift: data.isEmployeeShift,
    };
  },

  /** Chuyển tiền nguyên tử giữa 2 két cùng chi nhánh (SETUP hoặc TILL_TOP_UP) dùng chung OperationId. */
  async transferBetweenDrawers(
    dto: DrawerTransferRequest,
    idempotencyKey = generateUuidV7()
  ): Promise<DrawerTransferResult> {
    if (dto.amount <= 0) {
      throw new Error('Số tiền chuyển giữa hai két phải lớn hơn 0');
    }

    const res = await financeHttpClient.post<{
      data: {
        operationId: string;
        purpose: string;
        branchId: string;
        shiftId?: string | null;
        payment: BackendCashbookEntryResponse;
        receipt: BackendCashbookEntryResponse;
      };
    }>('/cashbook/drawer-transfers', dto, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });

    const data = res.data.data;
    return {
      operationId: data.operationId,
      purpose: data.purpose,
      branchId: data.branchId,
      shiftId: data.shiftId ?? null,
      payment: mapBackendEntryToLedgerTransaction(data.payment),
      receipt: mapBackendEntryToLedgerTransaction(data.receipt),
    };
  },

  /** Lấy 4 chỉ số KPI tổng hợp đầu trang Sổ quỹ (Đầu kỳ, Tổng thu, Tổng chi, Tồn cuối kỳ). */
  async getSummaryKPI(
    branchId?: string,
    fundType?: CashbookFilterParams['fundType'],
    startDate?: string,
    endDate?: string
  ): Promise<CashbookSummaryKPI> {
    const params: Record<string, unknown> = {};
    if (branchId && branchId !== 'ALL') params.branchId = branchId;
    if (fundType && fundType !== 'ALL') params.fundType = fundType;
    if (startDate) params.fromDate = `${startDate}T00:00:00+07:00`;
    if (endDate) params.toDate = `${endDate}T23:59:59.999999+07:00`;

    const res = await financeHttpClient.get<{ data: BackendCashbookSummaryResponse }>(
      '/cashbook/summary',
      { params }
    );
    const summary = res.data.data;
    return {
      totalOpeningBalance: Number(summary.totalOpeningBalance),
      totalReceipts: Number(summary.totalReceipts),
      totalPayments: Number(summary.totalPayments),
      totalClosingBalance: Number(summary.totalClosingBalance),
      totalCashInDrawers: Number(summary.totalCashInDrawers),
      totalBankDeposits: Number(summary.totalBankDeposits),
      totalSafeDepositBalance: Number(summary.totalSafeDepositBalance),
    };
  },

  /** Ủy quyền xuất CSV sang tiện ích chuyên biệt utils/cashbookCsv.ts (giữ tương thích caller cũ). */
  exportCashbookToCSV: buildCashbookCsv,

  // --- Phân hệ Hộp phân loại giao dịch cần rà soát (Triage Inbox) ---

  /** Lấy danh sách giao dịch chuyển khoản chưa được phân loại từ SePay. */
  async getPendingTriage(branchId?: string): Promise<TriageItem[]> {
    const params = branchId && branchId !== 'ALL' ? { branchId } : {};
    const res = await financeHttpClient.get<{ data: TriageItem[] }>(
      '/cashbook/triage/pending',
      { params }
    );
    return res.data.data;
  },

  /**
   * Xác nhận phân loại một mục Triage.
   * Ghi chú: Backend enum FinancialNature không chấp nhận 0 (Unknown) khi resolve nên chuẩn hóa 0 -> 1 (OperatingExpense).
   */
  async resolveTriage(voucherId: string, data: ResolveTriageDTO): Promise<void> {
    const normalizedPayload = {
      ...data,
      nature: data.nature === 0 ? 1 : data.nature,
    };
    await financeHttpClient.post(`/cashbook/triage/${voucherId}/resolve`, normalizedPayload, {
      headers: { 'Idempotency-Key': generateUuidV7() },
    });
  },
};
