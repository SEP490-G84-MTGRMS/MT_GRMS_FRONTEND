import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import type {
  AccountingModeFilter,
  CashAccount,
  CashbookFilterParams,
  CashbookSummaryKPI,
  LedgerTransaction,
} from '../types/cashbook.types';
import type { CashbookFundTab } from '../components/CashbookFundCards';
import { cashbookService } from '../services/cashbookService';
import { extractCashbookErrorMessage } from '../utils/cashbookFormatters';

const EMPTY_SUMMARY: CashbookSummaryKPI = {
  totalOpeningBalance: 0,
  totalReceipts: 0,
  totalPayments: 0,
  totalClosingBalance: 0,
  totalCashInDrawers: 0,
  totalBankDeposits: 0,
  totalSafeDepositBalance: 0,
};

export interface CashbookAppliedFilter {
  branchId: string;
  searchQuery: string;
  transactionType: 'ALL' | 'RECEIPT' | 'PAYMENT';
  accountingMode: AccountingModeFilter;
  startDate: string;
  endDate: string;
}

interface UseCashbookDataParams {
  appliedFilter: CashbookAppliedFilter;
  activeFund: CashbookFundTab;
  pageIndex: number;
  pageSize: number;
}

export interface UseCashbookDataResult {
  accounts: CashAccount[];
  summary: CashbookSummaryKPI;
  transactions: LedgerTransaction[];
  totalItems: number;
  filterParams: CashbookFilterParams;
  isSummaryLoading: boolean;
  isTableLoading: boolean;
  isLoading: boolean;
  loadError: string;
  /** Tải lại toàn bộ 3 luồng (dùng sau khi tạo phiếu, hủy phiếu, chuyển két hoặc bấm Thử lại). */
  refreshAll: () => void;
}

/**
 * Custom hook quản lý 3 luồng tải dữ liệu độc lập cho trang Sổ quỹ (CashbookPage):
 * 1. Luồng Tài khoản quỹ (/cashbook/accounts): chỉ gọi lại khi đổi Chi nhánh hoặc sau khi ghi sổ.
 * 2. Luồng 4 thẻ KPI (/cashbook/summary): chỉ gọi lại khi đổi Chi nhánh, Quỹ, hoặc Khoảng ngày.
 *    -> Bấm chuyển trang (pageIndex / pageSize) hay tìm kiếm từ khóa KHÔNG gọi lại KPI.
 * 3. Luồng Bảng bút toán (/cashbook/entries): chạy song song ngay lập tức (không phải chờ /accounts
 *    vì Backend đã trả sẵn accountName trong từng dòng).
 *
 * Mỗi luồng dùng bộ đếm version riêng (useRef) để chống race condition khi user thao tác liên tục.
 */
export function useCashbookData({
  appliedFilter,
  activeFund,
  pageIndex,
  pageSize,
}: UseCashbookDataParams): UseCashbookDataResult {
  const [accounts, setAccounts] = useState<CashAccount[]>([]);
  const [summary, setSummary] = useState<CashbookSummaryKPI>(EMPTY_SUMMARY);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [totalItems, setTotalItems] = useState(0);

  const [isAccountsLoading, setIsAccountsLoading] = useState(false);
  const [isSummaryLoading, setIsSummaryLoading] = useState(false);
  const [isTableLoading, setIsTableLoading] = useState(false);
  const [accountsError, setAccountsError] = useState('');
  const [summaryError, setSummaryError] = useState('');
  const [tableError, setTableError] = useState('');

  // Tăng reloadTick để chủ động làm mới đồng thời cả 3 luồng sau thao tác ghi sổ (tạo/hủy/chuyển)
  const [reloadTick, setReloadTick] = useState(0);

  const accountsVersionRef = useRef(0);
  const summaryVersionRef = useRef(0);
  const tableVersionRef = useRef(0);

  const branchParam =
    appliedFilter.branchId && appliedFilter.branchId !== 'ALL'
      ? appliedFilter.branchId
      : undefined;
  const startParam = appliedFilter.startDate || undefined;
  const endParam = appliedFilter.endDate || undefined;

  /** Bộ lọc chuẩn hóa gửi cho cả API bảng phân trang và nút Xuất Excel toàn kỳ. */
  const filterParams = useMemo<CashbookFilterParams>(
    () => ({
      branchId: branchParam,
      fundType: activeFund,
      accountingMode: appliedFilter.accountingMode,
      transactionType: appliedFilter.transactionType,
      startDate: startParam,
      endDate: endParam,
      searchQuery: appliedFilter.searchQuery.trim() || undefined,
    }),
    [
      branchParam,
      activeFund,
      appliedFilter.accountingMode,
      appliedFilter.transactionType,
      startParam,
      endParam,
      appliedFilter.searchQuery,
    ]
  );

  // --- LUỒNG 1: Tải danh sách tài khoản quỹ (chỉ chạy lại khi đổi chi nhánh hoặc sau ghi sổ) ---
  useEffect(() => {
    const version = ++accountsVersionRef.current;
    setIsAccountsLoading(true);
    setAccountsError('');

    cashbookService
      .getCashAccounts(branchParam)
      .then((accs) => {
        if (version !== accountsVersionRef.current) return;
        setAccounts(accs);
      })
      .catch((err: unknown) => {
        if (version !== accountsVersionRef.current) return;
        setAccountsError(
          extractCashbookErrorMessage(err, 'Không tải được danh sách tài khoản quỹ.')
        );
      })
      .finally(() => {
        if (version === accountsVersionRef.current) setIsAccountsLoading(false);
      });

    return () => {
      accountsVersionRef.current++;
    };
  }, [branchParam, reloadTick]);

  // --- LUỒNG 2: Tải 4 thẻ KPI tổng hợp (chỉ chạy lại khi đổi chi nhánh / quỹ / khoảng ngày) ---
  useEffect(() => {
    const version = ++summaryVersionRef.current;
    setIsSummaryLoading(true);
    setSummaryError('');

    cashbookService
      .getSummaryKPI(branchParam, activeFund, startParam, endParam)
      .then((summaryData) => {
        if (version !== summaryVersionRef.current) return;
        setSummary(summaryData);
      })
      .catch((err: unknown) => {
        if (version !== summaryVersionRef.current) return;
        setSummaryError(
          extractCashbookErrorMessage(err, 'Không tải được số liệu tổng hợp sổ quỹ.')
        );
      })
      .finally(() => {
        if (version === summaryVersionRef.current) setIsSummaryLoading(false);
      });

    return () => {
      summaryVersionRef.current++;
    };
  }, [branchParam, activeFund, startParam, endParam, reloadTick]);

  // --- LUỒNG 3: Tải danh sách dòng bảng phân trang (chạy độc lập, không chờ /accounts) ---
  useEffect(() => {
    const version = ++tableVersionRef.current;
    setIsTableLoading(true);
    setTableError('');

    cashbookService
      .getTransactions(filterParams, pageIndex, pageSize)
      .then((result) => {
        if (version !== tableVersionRef.current) return;
        setTransactions(result.items);
        setTotalItems(result.totalItems);
      })
      .catch((err: unknown) => {
        if (version !== tableVersionRef.current) return;
        setTableError(
          extractCashbookErrorMessage(err, 'Không tải được danh sách phiếu thu chi.')
        );
      })
      .finally(() => {
        if (version === tableVersionRef.current) setIsTableLoading(false);
      });

    return () => {
      tableVersionRef.current++;
    };
  }, [filterParams, pageIndex, pageSize, reloadTick]);

  const refreshAll = useCallback(() => {
    setReloadTick((prev) => prev + 1);
  }, []);

  return {
    accounts,
    summary,
    transactions,
    totalItems,
    filterParams,
    isSummaryLoading,
    isTableLoading,
    isLoading: isAccountsLoading || isSummaryLoading || isTableLoading,
    loadError: tableError || summaryError || accountsError,
    refreshAll,
  };
}
