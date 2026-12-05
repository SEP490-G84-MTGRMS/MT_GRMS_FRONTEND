import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import type {
  AccountingModeFilter,
  CashAccount,
  CashbookFilterParams,
  CashbookFundTab,
  LedgerTransaction,
} from '../types/cashbook.types';
import { cashbookService } from '../services/cashbookService';
import { extractCashbookErrorMessage } from '../utils/cashbookFormatters';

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
  transactions: LedgerTransaction[];
  totalItems: number;
  filterParams: CashbookFilterParams;
  isTableLoading: boolean;
  isLoading: boolean;
  loadError: string;
  /** Tải lại đồng thời danh sách tài khoản quỹ và bảng chứng từ (sau khi tạo/hủy phiếu hoặc chuyển quỹ). */
  refreshAll: () => void;
}

/**
 * Custom hook quản lý 2 luồng tải dữ liệu độc lập cho trang Sổ quỹ (CashbookPage):
 * 1. Luồng Tài khoản quỹ (/cashbook/accounts): chỉ gọi lại khi đổi Chi nhánh hoặc sau khi ghi sổ.
 * 2. Luồng Bảng bút toán (/cashbook/entries): chạy song song ngay lập tức (không phải chờ /accounts
 *    vì Backend đã trả sẵn accountName trong từng dòng).
 * (Phần tổng hợp số dư 3 quỹ đã nằm tại trang Tổng quan Tài chính để tránh lặp thông tin.)
 */
export function useCashbookData({
  appliedFilter,
  activeFund,
  pageIndex,
  pageSize,
}: UseCashbookDataParams): UseCashbookDataResult {
  const [accounts, setAccounts] = useState<CashAccount[]>([]);
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [totalItems, setTotalItems] = useState(0);

  const [isAccountsLoading, setIsAccountsLoading] = useState(false);
  const [isTableLoading, setIsTableLoading] = useState(false);
  const [accountsError, setAccountsError] = useState('');
  const [tableError, setTableError] = useState('');

  const [reloadTick, setReloadTick] = useState(0);

  const accountsVersionRef = useRef(0);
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

  // --- LUỒNG 1: Tải danh sách tài khoản quỹ (dùng cho modal lập phiếu và chuyển quỹ) ---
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

  // --- LUỒNG 2: Tải danh sách dòng bảng phân trang (chạy độc lập, không chờ /accounts) ---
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
    transactions,
    totalItems,
    filterParams,
    isTableLoading,
    isLoading: isAccountsLoading || isTableLoading,
    loadError: tableError || accountsError,
    refreshAll,
  };
}
