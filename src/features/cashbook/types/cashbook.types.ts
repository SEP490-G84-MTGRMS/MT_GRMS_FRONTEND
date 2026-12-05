/**
 * Định nghĩa toàn bộ kiểu dữ liệu (TypeScript types / interfaces) cho phân hệ Sổ quỹ (Cashbook).
 * Thiết kế hai két vật lý:
 * - Két quầy (TILL): tài khoản CASH có isSafeDeposit = false, chỉ nhân viên thao tác trong ca POS.
 * - Két sắt chi nhánh (SAFE): tài khoản CASH có isSafeDeposit = true, do Chủ cửa hàng quản lý.
 * - Ngân hàng (BANK): tài khoản chuyển khoản / VietQR.
 */

export type CashAccountType = 'CASH' | 'BANK';

/** Chiều giao dịch trên Sổ quỹ: Thu vào, Chi ra, hoặc Bút toán điều chỉnh kiểm kê. */
export type TransactionType = 'RECEIPT' | 'PAYMENT' | 'ADJUSTMENT';

/** Nhóm đối tượng nộp / nhận tiền trên phiếu thu chi. */
export type CounterpartyType =
  | 'CUSTOMER'
  | 'SUPPLIER'
  | 'EMPLOYEE'
  | 'TAX_AUTHORITY'
  | 'INTERNAL'
  | 'OTHER';

/** Bộ lọc tab quỹ trên giao diện Sổ quỹ. */
export type FundFilter = 'ALL' | 'CASH' | 'TILL' | 'SAFE' | 'BANK';

/** Giá trị chọn quỹ trên thanh lọc Sổ quỹ. */
export type CashbookFundTab = 'ALL' | 'TILL' | 'SAFE' | 'BANK';

/** Bộ lọc trạng thái tính thuế HKD. */
export type AccountingModeFilter = 'ALL' | 'INCLUDED' | 'EXCLUDED';

/** Mục đích chuyển tiền giữa 2 két (SAFE <-> TILL) trong cùng một chi nhánh. */
export type DrawerTransferPurpose = 'SETUP' | 'TILL_TOP_UP';

/**
 * Tài khoản quỹ (ánh xạ từ bảng FinanceAccounts ở Backend).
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
  isActive: boolean;
  /** true = Két sắt chủ (Safe), false = Két quầy thu ngân (Till) */
  isSafeDeposit?: boolean;
  /** true = Tài khoản ngân hàng mặc định sinh mã VietQR */
  isDefault?: boolean;
}

/**
 * Một dòng bút toán Sổ quỹ hiển thị trên bảng và modal chi tiết / in phiếu
 * (ánh xạ từ CashbookEntryResponse của Backend).
 */
export interface LedgerTransaction {
  id: string;
  transactionCode: string;
  accountId: string;
  accountName: string;
  branchId: string;
  transactionType: TransactionType;
  category: string;
  amount: number;
  balanceAfter: number;
  counterpartyType: CounterpartyType | null;
  counterpartyName: string;
  description: string;
  referenceDocId?: string;
  sourceId?: string | null;
  sourceType: string;
  categoryCode?: string;
  /** Cờ xác định bút toán có tính vào thuế HKD hay không (khớp 1-1 với CashbookEntryResponse.isTaxApplicable). */
  isTaxApplicable: boolean;
  operationId?: string | null;
  shiftId?: string | null;
  /** Tên người lập phiếu do Backend tra từ bảng Users (hoặc "Hệ thống"). */
  createdBy: string;
  createdAt: string;

  // Thuộc tính sổ bất biến (append-only): không xóa phiếu gốc, chỉ ghi thêm bút toán đảo
  isVoided?: boolean;
  isCompensating?: boolean;
  reversedEntryId?: string | null;
}

/** Bộ tham số lọc gửi lên API GET /api/cashbook/entries. */
export interface CashbookFilterParams {
  branchId?: string;
  accountId?: string;
  fundType?: FundFilter;
  accountingMode?: AccountingModeFilter;
  transactionType?: TransactionType | 'ALL';
  sourceType?: string;
  startDate?: string;
  endDate?: string;
  searchQuery?: string;
  counterpartyQuery?: string;
  status?: 'ALL' | 'ACTIVE' | 'VOIDED' | 'COMPENSATING';
}

/**
 * Cấu trúc chung cho payload lập Phiếu thu / Phiếu chi thủ công gửi lên Backend.
 * Chỉ giữ đúng các trường mà API POST /cashbook/receipts và /cashbook/payments thực sự nhận.
 */
export interface CreateVoucherDTO {
  accountId: string;
  amount: number;
  category: string;
  categoryCode: string;
  counterpartyType: CounterpartyType;
  counterpartyName?: string;
  description: string;
  /** true = Tính vào thuế HKD (Thu -> doanh thu chịu thuế, Chi -> chi phí được trừ). */
  isTaxApplicable: boolean;
  entryCode?: string;
  occurredAtUtc?: string;
  referenceCode?: string;
}

/** Payload lập Phiếu thu (dùng chung cấu trúc chuẩn CreateVoucherDTO). */
export type CreateReceiptDTO = CreateVoucherDTO;

/** Payload lập Phiếu chi (dùng chung cấu trúc chuẩn CreateVoucherDTO). */
export type CreatePaymentDTO = CreateVoucherDTO;

/** Payload chuyển tiền nội bộ Safe <-> Bank hoặc Bank <-> Bank (khớp TransferFundRequest). */
export interface FundTransferDTO {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  note?: string;
}

/** Ngữ cảnh do Backend tính sẵn cho modal Chuyển giữa hai két (SETUP / TILL_TOP_UP / BLOCKED). */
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

/** Payload chuyển tiền giữa 2 két cùng chi nhánh (khớp DrawerTransferRequest). */
export interface DrawerTransferRequest {
  branchId: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  purpose: DrawerTransferPurpose;
  shiftId?: string | null;
  note?: string;
}

/** Kết quả chuyển tiền 2 két: trả về OperationId chung cùng 2 vế Payment và Receipt. */
export interface DrawerTransferResult {
  operationId: string;
  purpose: string;
  branchId: string;
  shiftId?: string | null;
  payment: LedgerTransaction;
  receipt: LedgerTransaction;
}

/** 4 chỉ số KPI tổng hợp đầu trang Sổ quỹ (khớp CashbookSummaryResponse). */
export interface CashbookSummaryKPI {
  totalOpeningBalance: number;
  totalReceipts: number;
  totalPayments: number;
  totalClosingBalance: number;
  totalCashInDrawers: number;
  totalBankDeposits: number;
  totalSafeDepositBalance?: number;
}
