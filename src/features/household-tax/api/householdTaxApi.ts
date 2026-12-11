import { financeHttpClient, type EnhancedAxiosError } from '../../../api/financeHttpClient';
import type {
  CreateAdjustmentEInvoiceRequest,
  CreateEInvoiceFromOrderRequest,
  EInvoiceDetailDto,
  EInvoiceDto,
  EInvoicePagedResult,
  EInvoiceQuery,
  ExportEInvoicesRequest,
  HouseholdTaxSummaryResponse,
  MarkEInvoicesSubmittedRequest,
  PagedResult,
  SePayExportBundleDto,
  TaxPeriodFilingDto,
  TaxProfileResponse,
  TaxRevenueBookQuery,
  TaxRevenueBookRowDto,
  UpdateEInvoiceBuyerRequest,
  UpdatePeriodFilingStatusRequest,
  UpdateTaxProfileRequest,
} from '../types/householdTax';

interface ApiEnvelope<T> {
  success?: boolean;
  message?: string;
  data?: T;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  const enhanced = err as EnhancedAxiosError;
  const payload = enhanced?.response?.data as ApiEnvelope<unknown> | undefined;
  return enhanced?.vietnameseMessage || payload?.message || (err instanceof Error ? err.message : fallback);
}

export const householdTaxApi = {
  async getProfile(signal?: AbortSignal): Promise<TaxProfileResponse> {
    try {
      const res = await financeHttpClient.get<ApiEnvelope<TaxProfileResponse>>('/tax/household/profile', { signal });
      if (!res.data?.data) throw new Error('Không thể tải hồ sơ thuế.');
      return res.data.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể tải hồ sơ thuế.'));
    }
  },

  async updateProfile(req: UpdateTaxProfileRequest): Promise<TaxProfileResponse> {
    try {
      const res = await financeHttpClient.put<ApiEnvelope<TaxProfileResponse>>('/tax/household/profile', req);
      if (!res.data?.data) throw new Error('Không thể cập nhật hồ sơ thuế.');
      return res.data.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể cập nhật hồ sơ thuế.'));
    }
  },

  async getSummary(year: number, signal?: AbortSignal): Promise<HouseholdTaxSummaryResponse> {
    try {
      const res = await financeHttpClient.get<ApiEnvelope<HouseholdTaxSummaryResponse>>('/tax/household/summary', {
        params: { year },
        signal,
      });
      if (!res.data?.data) throw new Error('Không thể tải dữ liệu tờ khai thuế.');
      return res.data.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể tải dữ liệu tờ khai thuế.'));
    }
  },

  async getRevenueBookPage(
    query: TaxRevenueBookQuery,
    signal?: AbortSignal,
  ): Promise<PagedResult<TaxRevenueBookRowDto>> {
    try {
      const res = await financeHttpClient.get<ApiEnvelope<PagedResult<TaxRevenueBookRowDto>>>('/tax/household/revenue-book', {
        params: {
          year: query.year,
          quarter: query.quarter,
          branchId: query.branchId || undefined,
          keyword: query.keyword?.trim() || undefined,
          includeExcluded: query.includeExcluded,
          page: query.page ?? 1,
          pageSize: query.pageSize ?? 50,
        },
        signal,
      });
      if (!res.data?.data) throw new Error('Không thể tải sổ doanh thu.');
      return res.data.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể tải sổ doanh thu.'));
    }
  },

  async excludeOrder(orderId: string, reason: string): Promise<void> {
    try {
      await financeHttpClient.post(`/tax/household/orders/${encodeURIComponent(orderId)}/exclude`, { reason });
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể loại trừ đơn hàng khỏi sổ thuế.'));
    }
  },

  async restoreOrder(orderId: string): Promise<void> {
    try {
      await financeHttpClient.post(`/tax/household/orders/${encodeURIComponent(orderId)}/restore`, {});
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể khôi phục đơn hàng vào sổ thuế.'));
    }
  },

  async updatePeriodFilingStatus(req: UpdatePeriodFilingStatusRequest): Promise<TaxPeriodFilingDto> {
    try {
      const res = await financeHttpClient.put<ApiEnvelope<TaxPeriodFilingDto>>('/tax/household/period-filings', req);
      if (!res.data?.data) throw new Error('Không thể cập nhật trạng thái nộp kỳ.');
      return res.data.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể cập nhật trạng thái nộp kỳ.'));
    }
  },

  async exportTaxExcel(year: number, quarter?: number): Promise<Blob> {
    try {
      const res = await financeHttpClient.get('/tax/household/export-excel', {
        params: { year, quarter },
        responseType: 'blob',
        timeout: 60000,
      });
      return res.data as Blob;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể xuất tệp báo cáo thuế Excel.'));
    }
  },

  async getEInvoicePage(query: EInvoiceQuery, signal?: AbortSignal): Promise<EInvoicePagedResult> {
    try {
      const res = await financeHttpClient.get<ApiEnvelope<EInvoicePagedResult>>('/tax/einvoices', {
        params: {
          year: query.year,
          quarter: query.quarter,
          fromDate: query.fromDate || undefined,
          toDate: query.toDate || undefined,
          branchId: query.branchId || undefined,
          submissionStatus: query.submissionStatus,
          nature: query.nature,
          onlyInvalid: query.onlyInvalid || undefined,
          keyword: query.keyword?.trim() || undefined,
          page: query.page ?? 1,
          pageSize: query.pageSize ?? 50,
        },
        signal,
      });
      if (!res.data?.data) throw new Error('Không thể tải danh sách hóa đơn điện tử.');
      return res.data.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể tải danh sách hóa đơn điện tử.'));
    }
  },

  async getEInvoiceDetail(id: string, signal?: AbortSignal): Promise<EInvoiceDetailDto> {
    try {
      const res = await financeHttpClient.get<ApiEnvelope<EInvoiceDetailDto>>(`/tax/einvoices/${encodeURIComponent(id)}`, {
        signal,
      });
      if (!res.data?.data) throw new Error('Không tìm thấy chi tiết hóa đơn điện tử.');
      return res.data.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể tải chi tiết hóa đơn điện tử.'));
    }
  },

  async createEInvoiceFromOrder(req: CreateEInvoiceFromOrderRequest): Promise<EInvoiceDto> {
    try {
      const res = await financeHttpClient.post<ApiEnvelope<EInvoiceDto>>('/tax/einvoices', req);
      if (!res.data?.data) throw new Error('Không thể lập hóa đơn điện tử từ đơn hàng.');
      return res.data.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể lập hóa đơn điện tử từ đơn hàng.'));
    }
  },

  async updateEInvoiceBuyer(id: string, req: UpdateEInvoiceBuyerRequest): Promise<EInvoiceDto> {
    try {
      const res = await financeHttpClient.put<ApiEnvelope<EInvoiceDto>>(`/tax/einvoices/${encodeURIComponent(id)}`, req);
      if (!res.data?.data) throw new Error('Không thể cập nhật thông tin hóa đơn điện tử.');
      return res.data.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể cập nhật thông tin hóa đơn điện tử.'));
    }
  },

  async createAdjustmentEInvoice(req: CreateAdjustmentEInvoiceRequest): Promise<EInvoiceDto> {
    try {
      const res = await financeHttpClient.post<ApiEnvelope<EInvoiceDto>>('/tax/einvoices/adjustments', req);
      if (!res.data?.data) throw new Error('Không thể lập hóa đơn điều chỉnh.');
      return res.data.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể lập hóa đơn điều chỉnh.'));
    }
  },

  async markEInvoicesSubmitted(req: MarkEInvoicesSubmittedRequest): Promise<EInvoiceDto[]> {
    try {
      const res = await financeHttpClient.post<ApiEnvelope<EInvoiceDto[]>>('/tax/einvoices/mark-submitted', req);
      return res.data?.data ?? [];
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể xác nhận đã nộp hóa đơn điện tử.'));
    }
  },

  /**
   * Exports validated E-Invoices as an Excel (.xlsx) workbook with Original and Adjustment sheets.
   */
  async exportEInvoicesExcel(req: ExportEInvoicesRequest): Promise<Blob> {
    try {
      const res = await financeHttpClient.post('/tax/einvoices/export-excel', req, {
        responseType: 'blob',
        timeout: 60000,
      });
      return res.data as Blob;
    } catch (err) {
      const enhanced = err as EnhancedAxiosError;
      const rawData = enhanced?.response?.data;
      if (rawData instanceof Blob) {
        try {
          const parsed = JSON.parse(await rawData.text()) as ApiEnvelope<unknown>;
          if (parsed?.message) throw new Error(parsed.message);
        } catch (parseErr) {
          if (parseErr instanceof Error && !(parseErr instanceof SyntaxError)) throw parseErr;
        }
      }
      throw new Error(extractErrorMessage(err, 'Không thể xuất tệp bảng kê Excel hóa đơn điện tử.'));
    }
  },

  async exportSePayJson(req: ExportEInvoicesRequest): Promise<SePayExportBundleDto> {
    try {
      const res = await financeHttpClient.post<ApiEnvelope<SePayExportBundleDto>>('/tax/einvoices/export-sepay-json', req);
      if (!res.data?.data) throw new Error('Không thể xuất gói JSON chuẩn cổng hóa đơn.');
      return res.data.data;
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể xuất gói JSON chuẩn cổng hóa đơn.'));
    }
  },

  async deleteDraftEInvoice(id: string): Promise<void> {
    try {
      await financeHttpClient.delete(`/tax/einvoices/${encodeURIComponent(id)}`);
    } catch (err) {
      throw new Error(extractErrorMessage(err, 'Không thể xóa bản nháp hóa đơn điện tử.'));
    }
  },
};
