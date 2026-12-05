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
} from '../types/cashbook.types';
import { financeHttpClient } from '../../../api/financeHttpClient';
import { generateUuidV7 } from '../../../utils/uuid';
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
  isTaxApplicable?: boolean;
  isVoided?: boolean;
  operationId?: string | null;
  shiftId?: string | null;
  category?: string | null;
  counterpartyType?: string | null;
  counterpartyName?: string | null;
  createdByName?: string | null;
  reversedEntryId?: string | null;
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
  isActive: boolean;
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
// 2. HÀM CHUẨN HÓA DỮ LIỆU 1-1 TỪ BACKEND DTO (không bịa hay suy diễn thêm field)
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
    isActive: raw.isActive,
    isSafeDeposit: raw.isSafeDeposit,
    isDefault: raw.isDefaultForVietQr === true,
  };
}

/** Chỉ giữ đúng CounterpartyType hợp lệ mà Backend trả về; nếu BE trả null thì giữ nguyên null. */
function parseCounterpartyType(rawType?: string | null): CounterpartyType | null {
  if (!rawType) return null;
  const upper = rawType.toUpperCase() as CounterpartyType;
  return VALID_COUNTERPARTY_TYPES.has(upper) ? upper : null;
}

/**
 * Chuyển DTO bút toán từ Backend sang LedgerTransaction (khớp 1-1 với CashbookEntryResponse,
 * không bịa thêm field ngoài dữ liệu Backend trả về).
 */
function mapBackendEntryToLedgerTransaction(
  entry: BackendCashbookEntryResponse
): LedgerTransaction {
  const isReceipt = entry.entryType.toUpperCase() === 'RECEIPT';
  const isAdjustment = entry.sourceType === 'ADJUSTMENT';
  const isCompensating =
    entry.sourceType === 'COMPENSATING' || entry.sourceType === 'EXPENSE_REVERSAL';

  return {
    id: entry.id,
    transactionCode: entry.entryCode,
    accountId: entry.accountId,
    accountName: entry.accountName?.trim() || '',
    branchId: entry.branchId || 'ALL',
    transactionType: isAdjustment ? 'ADJUSTMENT' : isReceipt ? 'RECEIPT' : 'PAYMENT',
    category: entry.category?.trim() || '',
    // Riêng bút toán điều chỉnh kiểm kê (ADJUSTMENT) chiều chi được biểu diễn bằng số âm để phân biệt thiếu/thừa quỹ
    amount:
      isAdjustment && !isReceipt
        ? -Math.abs(Number(entry.amount))
        : Math.abs(Number(entry.amount)),
    balanceAfter: Number(entry.balanceAfter),
    counterpartyType: parseCounterpartyType(entry.counterpartyType),
    counterpartyName: entry.counterpartyName?.trim() || '',
    description: entry.description || '',
    referenceDocId: entry.referenceCode || undefined,
    sourceId: entry.sourceId,
    sourceType: entry.sourceType,
    categoryCode: entry.categoryCode,
    isTaxApplicable: Boolean(entry.isTaxApplicable),
    operationId: entry.operationId ?? null,
    shiftId: entry.shiftId ?? null,
    isVoided: entry.isVoided,
    isCompensating,
    reversedEntryId: entry.reversedEntryId ?? null,
    createdBy: entry.createdByName?.trim() || '',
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
    isTaxApplicable: dto.isTaxApplicable,
    entryCode: dto.entryCode?.trim() || undefined,
    occurredAtUtc: dto.occurredAtUtc || undefined,
    counterpartyType: dto.counterpartyType,
    counterpartyName: dto.counterpartyName?.trim() || undefined,
    description: dto.description,
    referenceCode: dto.referenceCode?.trim() || undefined,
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
   * Backend đã trả sẵn accountName, category, createdByName và reversedEntryId trong từng bút toán.
   */
  async getTransactions(
    params: CashbookFilterParams = {},
    page = 1,
    pageSize = 15
  ): Promise<{ items: LedgerTransaction[]; totalItems: number }> {
    const queryParams = buildEntriesQueryParams(params, page, pageSize);
    const res = await financeHttpClient.get<{
      data: BackendCashbookEntryResponse[];
      totalItems?: number;
    }>('/cashbook/entries', { params: queryParams });

    const entries = res.data.data;

    return {
      items: entries.map(mapBackendEntryToLedgerTransaction),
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
};
