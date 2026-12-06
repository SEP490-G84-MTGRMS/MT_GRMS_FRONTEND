import { branchManagementApi } from '../../../pages/store/api/branchManagementApi';
import type { SupplierResponseDto, CreateSupplierRequestDto } from '../types/supplierApi.types';
import { httpClient } from '../../../api/httpClient';
import { mapProblemDetailsToVietnamese } from '../../../api/problemDetailsMapper';

import type { ApiResponse, PagedResult } from '../../../api/types';
import type {
  SupplierSummary,
  SupplierFilterState,
  CreateSupplierInput,
  UpdateSupplierInput,
  UpdateBasicSupplierInput,
  UpdateSupplierBankInput,
  UpdateSupplierVatInput,
  SupplierStatus,

  APLedgerEntry,
  APLedgerQueryParams,
  SupplierApSummary,
  SupplierOpenBill,
  RecordAPTransactionCommand,
  SupplierSearchSuggestions,
} from '../types/supplier.types';

/** Đọc lý do backend từ chối yêu cầu để form hiển thị thay cho thông báo HTTP của Axios. */
const throwSupplierRequestError = (error: unknown): never => {
  throw new Error(mapProblemDetailsToVietnamese(error));
};

/** Đổi Active/Inactive trên FE thành mã trạng thái 1/2 gửi backend. */
const statusMapFrontendToBackend = (status?: string): number | undefined => {
  if (!status) return undefined;
  if (status === 'Active') return 1;
  if (status === 'Inactive') return 2;
  return undefined;
};

/** Đổi mã hoặc tên trạng thái backend thành Active/Inactive dùng trên giao diện. */
const statusMapBackendToFrontend = (status: unknown): SupplierStatus => {
  if (status === 1 || status === '1' || status === 'Active') return 'Active';
  if (status === 2 || status === '2' || status === 'Inactive') return 'Inactive';
  return 'Active';
};

/** Chuyển response backend thành SupplierSummary: đổi enum, tên trường ngân hàng/ghi chú và giữ số công nợ tính toán. */
export const mapBackendSupplierToFrontend = (item: SupplierResponseDto): SupplierSummary => ({
  id: item.id || '',
  branchId: item.branchId,
  branchName: item.branchName,
  code: item.code || '',
  name: item.name || '',
  tradeName: item.tradeName || item.name || '',
  contactPerson: item.contactPerson || '',
  phone: item.phone || '',
  email: item.email || undefined,
  address: item.address || undefined,

  currentDebt: Number(item.currentDebt ?? 0),
  overdueDebt: Number(item.overdueDebt ?? 0),

  status: statusMapBackendToFrontend(item.status),

  taxCode: item.taxCode || undefined,
  companyName: item.companyName || undefined,
  invoiceAddress: item.invoiceAddress || undefined,
  bankName: item.bankName || undefined,
  bankAccount: item.bankAccountNumber || undefined,
  accountHolder: item.bankAccountHolder || undefined,
  note: item.notes || undefined,
  createdAt: item.createdAt,
});

export const supplierApi = {
  /** Lấy các chi nhánh để form kiểm tra chi nhánh tạo NCC còn hoạt động. */
  async getBranches(): Promise<{ id: string; name: string; isActive: boolean }[]> {
    const branches = [];
    for (let pageIndex = 1; ; pageIndex++) {
      const response = await branchManagementApi.getBranches({ pageIndex, pageSize: 100 });
      if (!response.success || !response.data) throw new Error(response.message || 'Không thể tải chi nhánh.');
      const page = response.data.items;
      branches.push(...page.map(branch => ({ id: branch.id, name: branch.name, isActive: branch.status.toLowerCase() === 'active' })));
      if (pageIndex * 100 >= response.data.totalItems || page.length === 0) return branches;
    }
  },

  /** Gọi GET /api/v1/suppliers với bộ lọc/phân trang; map các DTO và trả items, tổng số dòng, trang, kích thước trang. Lỗi được chuyển cho màn hình hiển thị. */
  async getSuppliers(filter?: Partial<SupplierFilterState>): Promise<{
    items: SupplierSummary[];
    total: number;
    page: number;
    pageSize: number;
  }> {
    try {
      const params: Record<string, any> = {
        branchId: filter?.branchId || undefined,
        searchTerm: filter?.searchTerm || undefined,
        status: statusMapFrontendToBackend(filter?.status),
        pageIndex: filter?.pageIndex || 1,
        pageSize: filter?.pageSize || 15,
      };

      const codes = filter?.codes?.filter(Boolean) ?? [];
      const names = filter?.names?.filter(Boolean) ?? [];
      const contactPersons = filter?.contactPersons?.filter(Boolean) ?? [];
      const phones = filter?.phones?.filter(Boolean) ?? [];

      if (codes.length) params.codes = codes;
      else if (filter?.code) params.code = filter.code;

      if (names.length) params.names = names;
      else if (filter?.name) params.name = filter.name;

      if (contactPersons.length) params.contactPersons = contactPersons;
      else if (filter?.contactPerson) params.contactPerson = filter.contactPerson;

      if (phones.length) params.phones = phones;
      else if (filter?.phone) params.phone = filter.phone;

      if (filter?.supplierIds?.length) params.supplierIds = filter.supplierIds;
      if (filter?.productIds?.length) params.productIds = filter.productIds;

      const res = await httpClient.get<ApiResponse<PagedResult<SupplierResponseDto>>>('/v1/suppliers', {
        params,
        paramsSerializer: (p) => {
          const search = new URLSearchParams();
          Object.entries(p).forEach(([key, value]) => {
            if (value === undefined || value === null || value === '') return;
            if (Array.isArray(value)) {
              value.forEach((item) => {
                if (item !== undefined && item !== null && String(item).trim() !== '') {
                  search.append(key, String(item));
                }
              });
              return;
            }
            search.append(key, String(value));
          });
          return search.toString();
        },
      });
      if (res.data?.success && res.data.data) {
        const paged = res.data.data;
        const items = (paged.items || []).map(mapBackendSupplierToFrontend);
        return {
          items,
          total: paged.totalItems ?? 0,
          page: paged.page ?? 1,
          pageSize: paged.pageSize ?? 15,
        };
      }
      throw new Error(res.data?.message || 'Không thể tải danh sách nhà cung cấp.');
    } catch (err: any) {
      throw new Error(err?.response?.data?.message || err.message || 'Không thể tải danh sách nhà cung cấp.');
    }
  },

  /** Gọi GET /api/v1/suppliers/search-suggestions để lấy các nhóm gợi ý; trả nhóm rỗng nếu request thất bại. */
  async getSearchSuggestions(query: string, limit = 10): Promise<SupplierSearchSuggestions> {
    try {
      const res = await httpClient.get<ApiResponse<SupplierSearchSuggestions>>('/v1/suppliers/search-suggestions', {
        params: { query, limit },
      });
      if (res.data?.success && res.data.data) {
        return res.data.data;
      }
      return { suppliers: [], products: [], contactPersons: [], phones: [] };
    } catch {
      return { suppliers: [], products: [], contactPersons: [], phones: [] };
    }
  },

  /** Tải lịch sử; chuyển lỗi cho giao diện, không coi lỗi mạng là lịch sử rỗng. */
  async getSupplierTransactions(supplierId: string, pageIndex = 1, pageSize = 20): Promise<any> {
    const res = await httpClient.get<ApiResponse<any>>(`/v1/suppliers/${supplierId}/transactions`, {
      params: { pageIndex, pageSize },
    }).catch(throwSupplierRequestError);
    if (res.data?.success && res.data.data) return res.data.data;
    throw new Error(res.data?.message || 'Không thể tải lịch sử nhập hàng.');
  },

  /** Tải hồ sơ mới nhất; giữ nguyên lý do lỗi để giao diện có thể báo và cho thử lại. */
  async getSupplierById(id: string): Promise<SupplierSummary | null> {
    const res = await httpClient.get<ApiResponse<SupplierResponseDto>>(`/v1/suppliers/${id}`)
      .catch(throwSupplierRequestError);
    if (res.data?.success && res.data.data) return mapBackendSupplierToFrontend(res.data.data);
    throw new Error(res.data?.message || 'Không tìm thấy nhà cung cấp.');
  },

  /** Map dữ liệu form thành CreateSupplierRequestDto, gọi POST /api/v1/suppliers rồi map NCC vừa tạo; không gửi kỳ hạn/hạn mức/rating đã bỏ. */
  async createSupplier(input: CreateSupplierInput): Promise<SupplierSummary> {
    const payload: CreateSupplierRequestDto = {
      branchId: input.branchId,
      code: input.code?.trim() || undefined,
      name: input.name.trim(),
      tradeName: input.tradeName?.trim() || undefined,
      status: statusMapFrontendToBackend(input.status) || 1,
      phone: input.phone.trim(),
      email: input.email?.trim() || undefined,
      taxCode: input.taxCode || undefined,
      address: input.address || undefined,
      contactPerson: input.contactPerson || input.name,

      bankName: input.bankName || undefined,
      bankAccountNumber: input.bankAccount || undefined,
      bankAccountHolder: input.accountHolder || undefined,
      notes: input.note || undefined,

    };

    const res = await httpClient.post<ApiResponse<SupplierResponseDto>>('/v1/suppliers', payload).catch(throwSupplierRequestError);
    if (res.data?.success && res.data.data) {
      return mapBackendSupplierToFrontend(res.data.data);
    }
    throw new Error(res.data?.message || 'Không thể tạo mới nhà cung cấp.');
  },

  /** Chuẩn hóa dữ liệu cơ bản của form, gọi PUT /api/v1/suppliers/{id}/basic và trả hồ sơ sau cập nhật. */
  async updateBasicSupplier(id: string, input: UpdateBasicSupplierInput): Promise<SupplierSummary> {
    const payload = {
      name: input.name.trim(),
      contactPerson: input.contactPerson !== undefined ? input.contactPerson.trim() : undefined,
      phone: input.phone.trim(),
      email: input.email?.trim(),
      status: statusMapFrontendToBackend(input.status) || 1,
      taxCode: input.taxCode !== undefined ? input.taxCode.trim() : undefined,
      address: input.address !== undefined ? input.address.trim() : undefined,
      notes: input.note !== undefined ? input.note.trim() : undefined,
    };

    const res = await httpClient.put<ApiResponse<SupplierResponseDto>>(`/v1/suppliers/${id}/basic`, payload).catch(throwSupplierRequestError);
    if (res.data?.success && res.data.data) {
      return mapBackendSupplierToFrontend(res.data.data);
    }
    throw new Error(res.data?.message || 'Không thể cập nhật nhà cung cấp.');
  },

  /** Đổi tên trường ngân hàng theo DTO backend, gọi PUT /api/v1/suppliers/{id}/bank; ô trống gửi null để xóa giá trị. */
  async updateSupplierBank(id: string, input: UpdateSupplierBankInput): Promise<SupplierSummary> {
    const payload = {
      bankName: input.bankName?.trim() || null,
      bankAccountNumber: input.bankAccount?.trim() || null,
      bankAccountHolder: input.accountHolder?.trim() || null,
    };

    const res = await httpClient.put<ApiResponse<SupplierResponseDto>>(`/v1/suppliers/${id}/bank`, payload).catch(throwSupplierRequestError);
    if (res.data?.success && res.data.data) {
      return mapBackendSupplierToFrontend(res.data.data);
    }
    throw new Error(res.data?.message || 'Không thể cập nhật thông tin tài khoản ngân hàng.');
  },

  /** Chuẩn hóa thông tin hóa đơn rồi gọi PUT /api/v1/suppliers/{id}/vat; ô trống gửi null để xóa giá trị. */
  async updateSupplierVat(id: string, input: UpdateSupplierVatInput): Promise<SupplierSummary> {
    const payload = {
      companyName: input.companyName?.trim() || null,
      taxCode: input.taxCode?.trim() || null,
      invoiceAddress: input.invoiceAddress?.trim() || null,
    };

    const res = await httpClient.put<ApiResponse<SupplierResponseDto>>(`/v1/suppliers/${id}/vat`, payload).catch(throwSupplierRequestError);
    if (res.data?.success && res.data.data) {
      return mapBackendSupplierToFrontend(res.data.data);
    }
    throw new Error(res.data?.message || 'Không thể cập nhật thông tin hóa đơn VAT.');
  },

  /** Map dữ liệu cập nhật đầy đủ rồi gọi PUT /api/v1/suppliers/{id}; trả hồ sơ đã map sau khi backend lưu. */
  async updateSupplier(id: string, input: UpdateSupplierInput): Promise<SupplierSummary> {
    const payload = {
      name: input.name,
      status: statusMapFrontendToBackend((input as any).status),
      phone: input.phone,
      email: input.email?.trim() || undefined,
      taxCode: input.taxCode || undefined,
      address: input.address || undefined,
      contactPerson: input.contactPerson || input.name,

      bankName: input.bankName || undefined,
      bankAccountNumber: input.bankAccount || undefined,
      bankAccountHolder: input.accountHolder || undefined,
      notes: input.note || undefined,

    };

    const res = await httpClient.put<ApiResponse<SupplierResponseDto>>(`/v1/suppliers/${id}`, payload).catch(throwSupplierRequestError);
    if (res.data?.success && res.data.data) {
      return mapBackendSupplierToFrontend(res.data.data);
    }
    throw new Error(res.data?.message || 'Không thể cập nhật nhà cung cấp.');
  },

  /** Đổi trạng thái FE thành mã số, gọi PATCH /api/v1/suppliers/{id}/status kèm lý do nếu có. */
  async updateSupplierStatus(id: string, status: SupplierStatus, reason?: string): Promise<SupplierSummary> {
    const res = await httpClient.patch<ApiResponse<SupplierResponseDto>>(`/v1/suppliers/${id}/status`, {
      status: statusMapFrontendToBackend(status),
      reason,
    }).catch(throwSupplierRequestError);
    if (res.data?.success && res.data.data) {
      return mapBackendSupplierToFrontend(res.data.data);
    }
    throw new Error(res.data?.message || 'Không thể cập nhật trạng thái nhà cung cấp.');
  },

  /** Gọi DELETE /api/v1/suppliers/{id} để backend kiểm tra điều kiện và xóa mềm NCC; báo lỗi nếu không được xóa. */
  async deleteSupplier(id: string): Promise<boolean> {
    const res = await httpClient.delete<ApiResponse<boolean>>(`/v1/suppliers/${id}`).catch(throwSupplierRequestError);
    if (res.data?.success) {
      return true;
    }
    throw new Error(res.data?.message || 'Không thể xóa nhà cung cấp.');
  },

  /** Gọi GET /api/v1/suppliers/{id}/ap/summary, chuẩn hóa số dư và các nhóm tuổi nợ trước khi trả cho tab công nợ. */
  async getAPSummary(id: string): Promise<SupplierApSummary> {
    try {
      const res = await httpClient.get<ApiResponse<SupplierApSummary>>(`/v1/suppliers/${id}/ap/summary`);
      if (res.data?.success && res.data.data) {
        const data = res.data.data;
        const currentDebt = Number(data.currentDebt ?? 0);
        const overdueDebt = Number(data.overdueDebt ?? 0);
        const aging = data.aging ?? {
          current: Math.max(0, currentDebt - overdueDebt),
          days1To30: overdueDebt,
          days31To60: 0,
          days61To90: 0,
          over90Days: 0,
          totalOverdue: overdueDebt,
          totalDebt: currentDebt,
        };
        return {
          supplierId: data.supplierId || id,
          currentDebt,
          overdueDebt,

          openPurchaseOrderCount: Number(data.openPurchaseOrderCount ?? 0),
          aging: {
            current: Number(aging.current ?? 0),
            days1To30: Number(aging.days1To30 ?? 0),
            days31To60: Number(aging.days31To60 ?? 0),
            days61To90: Number(aging.days61To90 ?? 0),
            over90Days: Number(aging.over90Days ?? 0),
            totalOverdue: Number(aging.totalOverdue ?? overdueDebt),
            totalDebt: Number(aging.totalDebt ?? currentDebt),
          },
        };
      }
      throw new Error(res.data?.message || 'Không thể tải tổng hợp công nợ nhà cung cấp.');
    } catch (err: any) {
      throw new Error(err?.response?.data?.message || err?.message || 'Không thể tải tổng hợp công nợ nhà cung cấp.');
    }
  },

  /** Gọi GET /api/v1/suppliers/{id}/ap/ledger theo thời gian, loại chứng từ và phân trang; trả các dòng lịch sử công nợ. */
  async getAPLedger(
    id: string,
    params?: APLedgerQueryParams
  ): Promise<PagedResult<APLedgerEntry>> {
    try {
      const cleanParams: Record<string, string | number> = {
        pageIndex: params?.pageIndex || 1,
        pageSize: params?.pageSize || 15,
      };
      if (params?.fromDate) cleanParams.fromDate = params.fromDate;
      if (params?.toDate) cleanParams.toDate = params.toDate;
      if (params?.docType) cleanParams.docType = params.docType;

      const res = await httpClient.get<ApiResponse<PagedResult<APLedgerEntry>>>(`/v1/suppliers/${id}/ap/ledger`, {
        params: cleanParams,
      });
      if (res.data?.success && res.data.data) {
        return res.data.data;
      }
      throw new Error(res.data?.message || 'Không thể tải sổ cái công nợ.');
    } catch (err: any) {
      throw new Error(err?.response?.data?.message || err?.message || 'Không thể tải sổ cái công nợ.');
    }
  },

  /** Gọi GET /api/v1/suppliers/{id}/ap/open-bills để lấy danh sách phiếu nhập hàng còn dư nợ thực tế cho bảng phân bổ. */
  async getOpenBills(id: string): Promise<SupplierOpenBill[]> {
    try {
      const res = await httpClient.get<ApiResponse<SupplierOpenBill[]>>(`/v1/suppliers/${id}/ap/open-bills`);
      if (res.data?.success && Array.isArray(res.data.data)) {
        return res.data.data.map((b) => ({
          goodsReceiptId: b.goodsReceiptId,
          docNo: b.docNo,
          transactionDate: b.transactionDate,
          totalAmount: Number(b.totalAmount ?? 0),
          previouslyPaid: Number(b.previouslyPaid ?? 0),
          remainingDue: Number(b.remainingDue ?? 0),
        }));
      }
      throw new Error(res.data?.message || 'Không thể tải danh sách phiếu nhập còn nợ.');
    } catch (err: any) {
      throw new Error(err?.response?.data?.message || err?.message || 'Không thể tải danh sách phiếu nhập còn nợ.');
    }
  },

  /** Gọi POST /api/v1/suppliers/{id}/ap/transactions để ghi tăng/giảm công nợ hoặc thanh toán; trả giao dịch backend đã lưu. */
  async recordAPTransaction(id: string, command: RecordAPTransactionCommand): Promise<APLedgerEntry> {
    try {
      const res = await httpClient.post<ApiResponse<APLedgerEntry>>(`/v1/suppliers/${id}/ap/transactions`, command).catch(throwSupplierRequestError);
      if (res.data?.success && res.data.data) {
        return res.data.data;
      }
      throw new Error(res.data?.message || 'Không thể ghi nhận giao dịch công nợ.');
    } catch (err: any) {
      throw new Error(err?.response?.data?.message || err?.message || 'Không thể ghi nhận giao dịch công nợ.');
    }
  },

};
