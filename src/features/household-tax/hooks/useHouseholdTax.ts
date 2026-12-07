import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { householdTaxApi } from '../api/householdTaxApi';
import type {
  CreateAdjustmentEInvoiceRequest,
  CreateEInvoiceFromOrderRequest,
  EInvoiceQuery,
  MarkEInvoicesSubmittedRequest,
  TaxRevenueBookQuery,
  UpdateEInvoiceBuyerRequest,
  UpdatePeriodFilingStatusRequest,
  UpdateTaxProfileRequest,
} from '../types/householdTax';

const taxQueryKeys = {
  profile: ['tax', 'profile'] as const,
  summary: (year: number) => ['tax', 'summary', year] as const,
  revenueBook: (query: TaxRevenueBookQuery) => ['tax', 'revenue-book', query] as const,
  eInvoices: (query: EInvoiceQuery) => ['tax', 'einvoices', query] as const,
};

/**
 * Custom hooks tách luồng fetch độc lập cho Hồ sơ, Tờ khai năm, Sổ doanh thu và HĐĐT:
 * Đổi trang hay lọc bảng không kéo tải lại hồ sơ hay báo cáo tổng hợp.
 */
export function useTaxProfile() {
  return useQuery({
    queryKey: taxQueryKeys.profile,
    queryFn: ({ signal }) => householdTaxApi.getProfile(signal),
    staleTime: 0,
    refetchOnMount: 'always',
  });
}

export function useTaxSummary(year: number) {
  return useQuery({
    queryKey: taxQueryKeys.summary(year),
    queryFn: ({ signal }) => householdTaxApi.getSummary(year, signal),
    staleTime: 0,
    refetchOnMount: 'always',
  });
}

export function useTaxRevenueBook(query: TaxRevenueBookQuery, enabled = true) {
  return useQuery({
    queryKey: taxQueryKeys.revenueBook(query),
    queryFn: ({ signal }) => householdTaxApi.getRevenueBookPage(query, signal),
    enabled,
    placeholderData: (prev) => prev,
  });
}

export function useEInvoices(query: EInvoiceQuery, enabled = true) {
  return useQuery({
    queryKey: taxQueryKeys.eInvoices(query),
    queryFn: ({ signal }) => householdTaxApi.getEInvoicePage(query, signal),
    enabled,
    placeholderData: (prev) => prev,
  });
}

export function useHouseholdTaxMutations(_year: number) {
  const qc = useQueryClient();

  const invalidateTaxData = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['tax', 'summary'] }),
      qc.invalidateQueries({ queryKey: ['tax', 'revenue-book'] }),
      qc.invalidateQueries({ queryKey: ['tax', 'einvoices'] }),
    ]);
  };

  return {
    updateProfile: useMutation({
      mutationFn: (req: UpdateTaxProfileRequest) => householdTaxApi.updateProfile(req),
      onSuccess: async (updatedProfile) => {
        qc.setQueryData(taxQueryKeys.profile, updatedProfile);
        await Promise.all([
          qc.invalidateQueries({ queryKey: taxQueryKeys.profile }),
          qc.invalidateQueries({ queryKey: ['tax', 'einvoices'] }),
        ]);
      },
    }),

    updatePeriodFiling: useMutation({
      mutationFn: (req: UpdatePeriodFilingStatusRequest) => householdTaxApi.updatePeriodFilingStatus(req),
      onSuccess: () => qc.invalidateQueries({ queryKey: ['tax', 'summary'] }),
    }),

    excludeOrder: useMutation({
      mutationFn: ({ orderId, reason }: { orderId: string; reason: string }) =>
        householdTaxApi.excludeOrder(orderId, reason),
      onSuccess: invalidateTaxData,
    }),

    restoreOrder: useMutation({
      mutationFn: (orderId: string) => householdTaxApi.restoreOrder(orderId),
      onSuccess: invalidateTaxData,
    }),

    createFromOrder: useMutation({
      mutationFn: (req: CreateEInvoiceFromOrderRequest) => householdTaxApi.createEInvoiceFromOrder(req),
      onSuccess: invalidateTaxData,
    }),

    updateBuyer: useMutation({
      mutationFn: ({ id, req }: { id: string; req: UpdateEInvoiceBuyerRequest }) =>
        householdTaxApi.updateEInvoiceBuyer(id, req),
      onSuccess: () =>
        Promise.all([
          qc.invalidateQueries({ queryKey: ['tax', 'einvoices'] }),
          qc.invalidateQueries({ queryKey: ['tax', 'revenue-book'] }),
        ]),
    }),

    createAdjustment: useMutation({
      mutationFn: (req: CreateAdjustmentEInvoiceRequest) => householdTaxApi.createAdjustmentEInvoice(req),
      onSuccess: invalidateTaxData,
    }),

    markSubmitted: useMutation({
      mutationFn: (req: MarkEInvoicesSubmittedRequest) => householdTaxApi.markEInvoicesSubmitted(req),
      onSuccess: invalidateTaxData,
    }),

    deleteDraft: useMutation({
      mutationFn: (id: string) => householdTaxApi.deleteDraftEInvoice(id),
      onSuccess: invalidateTaxData,
    }),
  };
}
