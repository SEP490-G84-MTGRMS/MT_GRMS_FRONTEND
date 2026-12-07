import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  branchManagementApi,
  type BranchItemResponse,
} from '../../../pages/store/api/branchManagementApi';
import {
  financeAccountsApi,
  type FinanceAccountItem,
  type SaveFinanceAccountPayload,
} from '../api/financeAccountsApi';

const ACCOUNTS_QUERY_KEY = ['finance-accounts', 'list'] as const;
const BRANCHES_QUERY_KEY = ['finance-accounts', 'branches'] as const;

/**
 * Custom hook quản lý toàn bộ truy vấn và mutation cho phân hệ Tài khoản & Két quỹ bằng React Query.
 * Tự động đồng bộ cache sang Sổ quỹ và Dashboard Chủ sau mọi thay đổi, đồng thời cung cấp cờ chống bấm đúp.
 */
export function useFinanceAccountsData() {
  const queryClient = useQueryClient();
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);
  const [ensuringBranchId, setEnsuringBranchId] = useState<string | null>(null);

  const accountsQuery = useQuery<FinanceAccountItem[]>({
    queryKey: ACCOUNTS_QUERY_KEY,
    queryFn: () => financeAccountsApi.list(),
    staleTime: 15_000,
  });

  const branchesQuery = useQuery<BranchItemResponse[]>({
    queryKey: BRANCHES_QUERY_KEY,
    queryFn: async () => {
      const response = await branchManagementApi.getBranches({
        status: 'all',
        pageIndex: 1,
        pageSize: 100,
      });
      return response.data?.items ?? [];
    },
    staleTime: 30_000,
  });

  const invalidateRelatedCaches = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['finance-accounts'] }),
      queryClient.invalidateQueries({ queryKey: ['cashbook'] }),
      queryClient.invalidateQueries({ queryKey: ['store-owner-dashboard'] }),
    ]);
  };

  const createMutation = useMutation({
    mutationFn: (payload: SaveFinanceAccountPayload) => financeAccountsApi.create(payload),
    onSuccess: invalidateRelatedCaches,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: SaveFinanceAccountPayload }) =>
      financeAccountsApi.update(id, payload),
    onSuccess: invalidateRelatedCaches,
  });

  const renameMutation = useMutation({
    mutationFn: ({ id, accountName }: { id: string; accountName: string }) =>
      financeAccountsApi.rename(id, accountName),
    onSuccess: invalidateRelatedCaches,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => financeAccountsApi.remove(id),
    onSuccess: invalidateRelatedCaches,
  });

  const ensureBranchFundsMutation = useMutation({
    mutationFn: async (branchId: string) => {
      setEnsuringBranchId(branchId);
      try {
        return await financeAccountsApi.ensureBranchFunds(branchId);
      } finally {
        setEnsuringBranchId(null);
      }
    },
    onSuccess: invalidateRelatedCaches,
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      setBusyAccountId(id);
      try {
        return await financeAccountsApi.setStatus(id, isActive);
      } finally {
        setBusyAccountId(null);
      }
    },
    onSuccess: invalidateRelatedCaches,
  });

  const connectSepayMutation = useMutation({
    mutationFn: ({ id, apiToken }: { id: string; apiToken: string }) =>
      financeAccountsApi.connectSepay(id, apiToken),
    onSuccess: invalidateRelatedCaches,
  });

  const disconnectSepayMutation = useMutation({
    mutationFn: async (id: string) => {
      setBusyAccountId(id);
      try {
        await financeAccountsApi.disconnectSepay(id);
      } finally {
        setBusyAccountId(null);
      }
    },
    onSuccess: invalidateRelatedCaches,
  });

  const resumeSepayMutation = useMutation({
    mutationFn: async (id: string) => {
      setBusyAccountId(id);
      try {
        await financeAccountsApi.resumeSepay(id);
      } finally {
        setBusyAccountId(null);
      }
    },
    onSuccess: invalidateRelatedCaches,
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY });
    },
  });

  const verifySepayMutation = useMutation({
    mutationFn: async (id: string) => {
      setBusyAccountId(id);
      try {
        return await financeAccountsApi.verifySepay(id);
      } finally {
        setBusyAccountId(null);
      }
    },
    onSuccess: invalidateRelatedCaches,
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: ACCOUNTS_QUERY_KEY });
    },
  });

  const refetchAll = async () => {
    await Promise.all([
      accountsQuery.refetch({ throwOnError: true }),
      branchesQuery.refetch({ throwOnError: true }),
    ]);
  };

  return {
    accounts: accountsQuery.data ?? [],
    branches: branchesQuery.data ?? [],
    isLoading: accountsQuery.isLoading || branchesQuery.isLoading,
    isError: accountsQuery.isError || branchesQuery.isError,
    error: accountsQuery.error ?? branchesQuery.error,
    busyAccountId,
    ensuringBranchId,
    refetchAll,
    createMutation,
    updateMutation,
    renameMutation,
    deleteMutation,
    ensureBranchFundsMutation,
    toggleStatusMutation,
    connectSepayMutation,
    disconnectSepayMutation,
    resumeSepayMutation,
    verifySepayMutation,
  };
}
