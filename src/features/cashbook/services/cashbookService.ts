import type {
  CashAccount,
  LedgerTransaction,
  CashbookFilterParams,
  CreateReceiptDTO,
  CreatePaymentDTO,
  FundTransferDTO,
  CashbookSummaryKPI,
  TriageItem,
  ResolveTriageDTO,
  CounterpartyType,
  DrawerTransferContext,
  DrawerTransferRequest,
  DrawerTransferResult,
} from '../types/cashbook.types';
import { financeHttpClient } from '../../../api/financeHttpClient';
import { generateUuidV7 } from '../../../utils/uuid';

export interface BackendCashbookEntryResponse {
  id: string;
  entryCode: string;
  accountId: string;
  accountType: string;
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

const CATEGORY_LABELS: Record<string, string> = {
  OWNER_DEPOSIT: 'Chủ nạp thêm vốn',
  OFF_POS_SALE: 'Thu bán hàng ngoài POS',
  INTERNAL_REIMBURSEMENT: 'Hoàn ứng nội bộ',
  BANK_INTEREST: 'Thu lãi tiền gửi ngân hàng',
  OTHER_INCOME: 'Thu nhập khác',
  OWNER_DRAW: 'Rút vốn chủ',
  TAX_PAYMENT: 'Nộp thuế nhà nước',
  ASSET_PURCHASE: 'Mua sắm trang thiết bị / Tài sản',
  UTILITY_ELECTRIC: 'Chi phí điện',
  UTILITY_WATER: 'Chi phí nước',
  RENT_EXPENSE: 'Chi phí thuê kho bãi, mặt bằng kinh doanh',
  TELECOM_INTERNET: 'Chi phí viễn thông / Internet',
  OUTSOURCED_SERVICE: 'Chi phí dịch vụ mua ngoài',
  OTHER_PAYMENT: 'Chi phí khác',
  SUPPLIER_PAYMENT: 'Thanh toán công nợ NCC',
  SHIFT_EXPENSE: 'Chi lặt vặt trong ca POS',
  SHIFT_OPENING_FLOAT: 'Tiền đầu ca tại két quầy',
  SHIFT_CASH_IN: 'Nạp tiền vào két quầy trong ca',
  RETURN_REFUND: 'Hoàn tiền đổi/trả hàng',
  DRAWER_SETUP: 'Chuyển tiền thiết lập két',
  TILL_TOP_UP: 'Bù tiền lẻ két quầy',
  SHIFT_HANDOVER: 'Bàn giao tiền cuối ca',
  INTERNAL_TRANSFER: 'Chuyển tiền nội bộ',
};

function mapBackendAccount(b: BackendCashAccountResponse): CashAccount {
  return {
    id: b.id,
    branchId: b.branchId || 'ALL',
    branchName: b.branchName,
    accountName: b.accountName,
    accountType: b.accountType,
    bankName: b.bankName,
    bankCode: b.bankCode,
    accountHolderName: b.accountHolderName,
    accountNumber: b.accountNumber,
    currentBalance: Number(b.currentBalance),
    initialBalance: Number(b.initialBalance),
    isActive: b.isActive,
    currency: b.currency || 'VND',
    isSafeDeposit: b.isSafeDeposit,
    isDefault: b.isDefaultForVietQr === true,
  };
}

function resolveAccountRole(accountType?: string): 'TILL' | 'SAFE' | 'BANK' {
  const upper = (accountType || '').toUpperCase();
  if (upper === 'TILL') return 'TILL';
  if (upper === 'BANK') return 'BANK';
  return 'SAFE';
}

function resolveCounterpartyType(
  rawType?: string | null,
  sourceType?: string
): CounterpartyType {
  if (rawType) {
    const upper = rawType.toUpperCase();
    if (
      upper === 'CUSTOMER' ||
      upper === 'SUPPLIER' ||
      upper === 'EMPLOYEE' ||
      upper === 'TAX_AUTHORITY' ||
      upper === 'INTERNAL' ||
      upper === 'OTHER'
    ) {
      return upper;
    }
  }
  if (sourceType === 'POS' || sourceType === 'POS_SALE' || sourceType === 'DEBT' || sourceType === 'DEBT_REPAYMENT') {
    return 'CUSTOMER';
  }
  if (sourceType === 'SUPPLIER_PAYMENT' || sourceType === 'AP_PAYMENT' || sourceType === 'EXPENSE') {
    return 'SUPPLIER';
  }
  return 'INTERNAL';
}

/**
 * Chuyển đổi DTO bút toán từ Backend sang model dùng chung trên UI.
 */
function mapBackendEntryToLedgerTransaction(
  entry: BackendCashbookEntryResponse,
  accountNameLookup?: string
): LedgerTransaction {
  const isReceipt = entry.entryType.toUpperCase() === 'RECEIPT';
  const isAdjustment = entry.sourceType === 'ADJUSTMENT';
  const isCompensating =
    entry.sourceType === 'COMPENSATING' || entry.sourceType === 'EXPENSE_REVERSAL';
  const isExpense =
    entry.sourceType === 'EXPENSE' ||
    entry.sourceType === 'EXPENSE_REVERSAL' ||
    entry.sourceType === 'SHIFT_EXPENSE';
  const isSupplierPayment =
    entry.sourceType === 'SUPPLIER_PAYMENT' || entry.sourceType === 'AP_PAYMENT';
  const isSalary =
    entry.sourceType === 'SALARY' ||
    entry.sourceType === 'SALARY_ADVANCE' ||
    entry.sourceType === 'PAYSLIP';
  const isDebt =
    entry.sourceType === 'DEBT' ||
    entry.sourceType === 'DEBT_REPAYMENT' ||
    Boolean(entry.description?.includes('Thu nợ'));
  const isPos = entry.sourceType === 'POS' || entry.sourceType === 'POS_SALE';
  const isTaxPayment = entry.sourceType === 'TAX_PAYMENT';
  const isInternalTransfer =
    entry.taxTreatment === 'InternalTransfer' ||
    entry.sourceType === 'CASH_DROP' ||
    entry.sourceType === 'BANK_DEPOSIT' ||
    entry.sourceType === 'INTERNAL_TRANSFER' ||
    entry.sourceType === 'SHIFT_OPENING_FLOAT' ||
    entry.sourceType === 'SHIFT_CASH_IN';

  const defaultCategory =
    entry.category?.trim() ||
    (entry.categoryCode && CATEGORY_LABELS[entry.categoryCode]) ||
    (isPos
      ? 'Doanh thu bán hàng POS'
      : isSupplierPayment
      ? 'Thanh toán công nợ NCC'
      : isExpense
      ? 'Chi phí vận hành'
      : isSalary
      ? entry.sourceType === 'SALARY_ADVANCE'
        ? 'Tạm ứng lương nhân viên'
        : 'Chi lương nhân viên'
      : isDebt
      ? 'Thu nợ khách hàng'
      : entry.sourceType === 'CASH_DROP'
      ? 'Bàn giao tiền sang két sắt'
      : entry.sourceType === 'BANK_DEPOSIT'
      ? 'Nộp tiền vào ngân hàng'
      : isAdjustment
      ? 'Kiểm kê chênh lệch két'
      : isCompensating
      ? 'Bút toán đảo hủy giao dịch'
      : 'Giao dịch thu chi');

  const accountLabel =
    accountNameLookup ||
    (entry.accountType === 'Till'
      ? 'Két quầy'
      : entry.accountType === 'Safe'
      ? 'Két sắt'
      : 'Tài khoản ngân hàng');

  const sourceModuleName: LedgerTransaction['sourceModuleName'] = isPos
    ? 'POS_RETAIL'
    : isSupplierPayment
    ? 'SUPPLIER_PO'
    : isExpense
    ? 'SERVICE_OPEX'
    : isDebt
    ? 'CRM_DEBT'
    : isTaxPayment
    ? 'TAX_SNAPSHOT'
    : isInternalTransfer
    ? 'INTERNAL_TRANSFER'
    : 'MANUAL';

  const referenceDocType: LedgerTransaction['referenceDocType'] = isPos
    ? 'POS_ORDER'
    : isSupplierPayment
    ? 'PURCHASE_ORDER'
    : isExpense
    ? 'SERVICE_EXPENSE'
    : isDebt
    ? 'DEBT_PAYMENT'
    : isTaxPayment
    ? 'TAX_PAYMENT'
    : isInternalTransfer
    ? 'INTERNAL_TRANSFER'
    : isAdjustment
    ? 'AUDIT'
    : 'MANUAL';

  return {
    id: entry.id,
    transactionCode: entry.entryCode,
    accountId: entry.accountId,
    accountName: accountLabel,
    accountRole: resolveAccountRole(entry.accountType),
    branchId: entry.branchId || 'ALL',
    transactionType: isAdjustment ? 'ADJUSTMENT' : isReceipt ? 'RECEIPT' : 'PAYMENT',
    category: defaultCategory,
    amount:
      isAdjustment && !isReceipt
        ? -Math.abs(Number(entry.amount))
        : Math.abs(Number(entry.amount)),
    balanceAfter: Number(entry.balanceAfter),
    counterpartyType: resolveCounterpartyType(entry.counterpartyType, entry.sourceType),
    counterpartyName: entry.counterpartyName?.trim() || entry.referenceCode || entry.sourceType,
    description: entry.description || '',
    referenceDocType,
    referenceDocId: entry.referenceCode || entry.sourceId || undefined,
    sourceId: entry.sourceId,
    sourceModuleName,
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
      isCompensating || isInternalTransfer ? entry.operationId || entry.sourceId || undefined : undefined,
    createdBy: entry.sourceType === 'MANUAL' ? 'Chủ cửa hàng' : 'Hệ thống',
    createdAt: entry.occurredAtUtc,
  };
}

export const cashbookService = {
  /** Lấy danh sách tài khoản quỹ đang hoạt động (Till, Safe, Bank) */
  async getCashAccounts(branchId?: string): Promise<CashAccount[]> {
    const params = branchId && branchId !== 'ALL' ? { branchId } : {};
    const res = await financeHttpClient.get<{ data: BackendCashAccountResponse[] }>(
      '/cashbook/accounts',
      { params }
    );
    return res.data.data.filter((b) => b.isActive).map(mapBackendAccount);
  },

  async getCashAccountById(id: string): Promise<CashAccount | undefined> {
    const accounts = await this.getCashAccounts();
    return accounts.find((acc) => acc.id === id);
  },

  /** Lấy danh sách giao dịch Sổ quỹ phân trang kèm bộ lọc quỹ, thuế và thời gian */
  async getTransactions(
    params: CashbookFilterParams = {},
    page = 1,
    pageSize = 15,
    preloadedAccounts?: CashAccount[]
  ): Promise<{ items: LedgerTransaction[]; totalItems: number }> {
    const queryParams: Record<string, unknown> = { page, pageSize };
    if (params.accountId && params.accountId !== 'ALL') queryParams.accountId = params.accountId;
    if (params.branchId && params.branchId !== 'ALL') queryParams.branchId = params.branchId;
    if (params.fundType && params.fundType !== 'ALL') queryParams.fundType = params.fundType;
    if (params.accountingMode && params.accountingMode !== 'ALL') {
      queryParams.accountingMode = params.accountingMode;
    }
    if (params.startDate) queryParams.fromDate = params.startDate + 'T00:00:00+07:00';
    if (params.endDate) queryParams.toDate = params.endDate + 'T23:59:59.999999+07:00';
    if (params.sourceType) queryParams.sourceType = params.sourceType;
    else if (params.transactionType === 'ADJUSTMENT') queryParams.sourceType = 'ADJUSTMENT';
    else if (params.transactionType && params.transactionType !== 'ALL') {
      queryParams.entryType = params.transactionType;
    }
    if (params.status && params.status !== 'ALL') queryParams.status = params.status;
    if (params.searchQuery?.trim()) queryParams.keyword = params.searchQuery.trim();
    if (params.counterpartyQuery?.trim()) queryParams.counterparty = params.counterpartyQuery.trim();

    const res = await financeHttpClient.get<{
      data: BackendCashbookEntryResponse[];
      totalItems?: number;
    }>('/cashbook/entries', { params: queryParams });

    const entries = res.data.data;
    const accounts =
      preloadedAccounts && preloadedAccounts.length > 0
        ? preloadedAccounts
        : entries.length
        ? await this.getCashAccounts()
        : [];
    const accountMap = new Map(accounts.map((account) => [account.id, account.accountName]));

    return {
      items: entries.map((entry) =>
        mapBackendEntryToLedgerTransaction(entry, accountMap.get(entry.accountId))
      ),
      totalItems: res.data.totalItems ?? entries.length,
    };
  },

  /** Lập Phiếu thu trực tiếp vào Két sắt (Safe) hoặc Ngân hàng (Bank) */
  async createReceipt(
    dto: CreateReceiptDTO,
    idempotencyKey = generateUuidV7()
  ): Promise<LedgerTransaction> {
    if (dto.amount <= 0) {
      throw new Error('Số tiền thu phải lớn hơn 0');
    }

    const res = await financeHttpClient.post<{ data: BackendCashbookEntryResponse }>(
      '/cashbook/receipts',
      {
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
      },
      { headers: { 'Idempotency-Key': idempotencyKey } }
    );
    return mapBackendEntryToLedgerTransaction(res.data.data);
  },

  /** Lập Phiếu chi trực tiếp từ Két sắt (Safe) hoặc Ngân hàng (Bank) */
  async createPayment(
    dto: CreatePaymentDTO,
    idempotencyKey = generateUuidV7()
  ): Promise<LedgerTransaction> {
    if (dto.amount <= 0) {
      throw new Error('Số tiền chi phải lớn hơn 0');
    }

    if (dto.categoryCode === 'TAX_PAYMENT') {
      if (!dto.referenceDocId?.trim()) {
        throw new Error('Nộp thuế bắt buộc có số giấy nộp tiền hoặc mã giao dịch ngân hàng');
      }
      const taxRes = await financeHttpClient.post<{
        data: { entry: BackendCashbookEntryResponse };
      }>(
        '/cashbook/tax-payments',
        {
          sourceAccountId: dto.accountId,
          amount: dto.amount,
          beneficiaryName: dto.counterpartyName,
          paymentReference: dto.referenceDocId.trim(),
          evidenceAttachmentUrl: null,
          householdTaxSnapshotId: null,
          note: dto.description,
        },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      return mapBackendEntryToLedgerTransaction(taxRes.data.data.entry);
    }

    const res = await financeHttpClient.post<{ data: BackendCashbookEntryResponse }>(
      '/cashbook/payments',
      {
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
      },
      { headers: { 'Idempotency-Key': idempotencyKey } }
    );
    return mapBackendEntryToLedgerTransaction(res.data.data);
  },

  /** Đảo bút toán thủ công (ghi thêm 1 phiếu bù trừ, không sửa/xóa phiếu gốc) */
  async voidTransaction(transactionId: string, reason: string): Promise<LedgerTransaction> {
    const res = await financeHttpClient.post<{ data: BackendCashbookEntryResponse }>(
      `/cashbook/entries/${transactionId}/void`,
      { reason: reason.trim() },
      { headers: { 'Idempotency-Key': generateUuidV7() } }
    );
    return mapBackendEntryToLedgerTransaction(res.data.data);
  },

  /** Chuyển tiền nội bộ giữa Safe <-> Bank hoặc Bank <-> Bank */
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

  /** Lấy trạng thái thiết lập két / bù két giữa 2 két cùng chi nhánh từ Backend */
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

  /** Chuyển tiền 2 két (SETUP hoặc TILL_TOP_UP) với cùng OperationId */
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

  /** Tính 4 chỉ số tổng hợp đầu trang Sổ quỹ, có đối trừ chuyển tiền nội bộ */
  async getSummaryKPI(
    branchId?: string,
    fundType?: CashbookFilterParams['fundType'],
    startDate?: string,
    endDate?: string
  ): Promise<CashbookSummaryKPI> {
    const params: Record<string, unknown> = {};
    if (branchId && branchId !== 'ALL') params.branchId = branchId;
    if (fundType && fundType !== 'ALL') params.fundType = fundType;
    if (startDate) params.fromDate = startDate + 'T00:00:00+07:00';
    if (endDate) params.toDate = endDate + 'T23:59:59.999999+07:00';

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

  /** Xuất danh sách giao dịch Sổ quỹ thành file CSV UTF-8 BOM cho Excel */
  exportCashbookToCSV(transactions: LedgerTransaction[]): string {
    const headers = [
      'Mã giao dịch',
      'Thời gian',
      'Tài khoản quỹ',
      'Loại bút toán',
      'Loại thu/chi',
      'Đối tượng',
      'Thu (VNĐ)',
      'Chi (VNĐ)',
      'Số dư sau GD (VNĐ)',
      'Diễn giải',
      'Trạng thái',
      'Nguồn giao dịch',
    ];

    const rows = transactions.map((tx) => {
      const isReceipt = tx.transactionType === 'RECEIPT';
      const isPayment = tx.transactionType === 'PAYMENT';
      const isAdj = tx.transactionType === 'ADJUSTMENT';
      const thuAmount = isReceipt || (isAdj && tx.amount > 0) ? Math.abs(tx.amount) : 0;
      const chiAmount = isPayment || (isAdj && tx.amount < 0) ? Math.abs(tx.amount) : 0;

      return [
        `"${tx.transactionCode}"`,
        `"${new Date(tx.createdAt).toLocaleString('vi-VN')}"`,
        `"${tx.accountName}"`,
        `"${tx.transactionType}"`,
        `"${tx.category}"`,
        `"${tx.counterpartyName}"`,
        thuAmount,
        chiAmount,
        tx.balanceAfter,
        `"${tx.description.replace(/"/g, '""')}"`,
        `"${tx.isVoided ? 'Đã hủy' : tx.isCompensating ? 'Bút toán đảo' : 'Hợp lệ'}"`,
        `"${tx.sourceModuleName || 'MANUAL'}"`,
      ].join(',');
    });

    return '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
  },

  // --- Phân hệ Hộp phân loại giao dịch cần rà soát ---
  async getPendingTriage(branchId?: string): Promise<TriageItem[]> {
    const params = branchId && branchId !== 'ALL' ? { branchId } : {};
    const res = await financeHttpClient.get<{ data: TriageItem[] }>(
      '/cashbook/triage/pending',
      { params }
    );
    return res.data.data;
  },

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
