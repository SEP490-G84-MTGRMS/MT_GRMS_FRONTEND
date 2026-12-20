import { httpClient } from '../../../api/httpClient';
import type { ApiResponse, PagedResult } from '../../../api/types';
import type { Employee, Branch } from '../types';
import {
  mapBackendSummaryToEmployee,
  mapBackendDetailToEmployee,
  type EmployeeBackendSummaryDto,
  type EmployeeBackendDetailDto,
  type CreateEmployeePayload,
  type UpdateEmployeePayload,
  type CreateIdentityAccountPayload,
  type EmployeeQueryFilterParams,
} from '../lib/employeeMapper';

/**
 * Client gọi các API quản lý hồ sơ nhân viên, tài khoản Identity liên kết và danh sách chi nhánh.
 */
export const employeeApi = {
  /**
   * Lấy danh sách nhân viên có phân trang, tìm kiếm và lọc theo chi nhánh/trạng thái
   * Backend: GET /api/employees
   */
  async getEmployeesPaged(filter: EmployeeQueryFilterParams = {}): Promise<{
    items: Employee[];
    totalItems: number;
    page: number;
    pageSize: number;
  }> {
    // Bước 1: Chuẩn hóa tham số phân trang, từ khóa, chi nhánh và trạng thái lọc
    const params: Record<string, any> = {
      page: filter.page ?? 1,
      pageSize: filter.pageSize ?? 20,
    };

    if (filter.keyword && filter.keyword.trim() !== '') {
      params.keyword = filter.keyword.trim();
    }

    if (filter.branchIds && filter.branchIds.length > 0) {
      params.branchIds = filter.branchIds;
    } else if (filter.branchId && filter.branchId !== '' && filter.branchId !== 'all') {
      params.branchId = filter.branchId;
    }

    if (filter.status && filter.status !== 'all') {
      params.status = filter.status;
    }

    // Bước 2: Gửi yêu cầu GET và ánh xạ danh sách DTO Backend sang model Employee của Frontend
    const res = await httpClient.get<ApiResponse<PagedResult<EmployeeBackendSummaryDto>>>('/employees', {
      params,
    });

    if (res.data?.success && res.data.data) {
      const paged = res.data.data;
      const items = (paged.items || []).map(mapBackendSummaryToEmployee);
      return {
        items,
        totalItems: paged.totalItems ?? items.length,
        page: paged.page ?? filter.page ?? 1,
        pageSize: paged.pageSize ?? filter.pageSize ?? 20,
      };
    }

    return {
      items: [],
      totalItems: 0,
      page: 1,
      pageSize: 20,
    };
  },

  /**
   * Lấy thông tin chi tiết một nhân viên theo ID
   * Backend: GET /api/employees/{id}
   */
  async getEmployeeById(id: string): Promise<Employee> {
    // Bước 1: Gọi API lấy chi tiết hồ sơ nhân viên và ánh xạ sang model Frontend
    const res = await httpClient.get<ApiResponse<EmployeeBackendDetailDto>>(`/employees/${id}`);
    if (res.data?.success && res.data.data) {
      return mapBackendDetailToEmployee(res.data.data);
    }
    throw new Error(res.data?.message || 'Không thể tải thông tin nhân viên.');
  },

  /**
   * Tạo mới hồ sơ nhân viên
   * Backend: POST /api/employees
   */
  async createEmployee(payload: CreateEmployeePayload): Promise<Employee> {
    // Bước 1: Gửi payload tạo mới hồ sơ nhân viên và ánh xạ kết quả trả về
    const res = await httpClient.post<ApiResponse<EmployeeBackendDetailDto>>('/employees', payload);
    if (res.data?.success && res.data.data) {
      return mapBackendDetailToEmployee(res.data.data);
    }
    throw new Error(res.data?.message || 'Tạo nhân viên thất bại.');
  },

  /**
   * Cập nhật thông tin nhân viên và mức lương
   * Backend: PUT /api/employees/{id}
   */
  async updateEmployee(id: string, payload: UpdateEmployeePayload): Promise<Employee> {
    // Bước 1: Gửi payload cập nhật hồ sơ nhân viên theo ID và ánh xạ kết quả trả về
    const res = await httpClient.put<ApiResponse<EmployeeBackendDetailDto>>(`/employees/${id}`, payload);
    if (res.data?.success && res.data.data) {
      return mapBackendDetailToEmployee(res.data.data);
    }
    throw new Error(res.data?.message || 'Cập nhật nhân viên thất bại.');
  },

  /**
   * Cập nhật trạng thái hoạt động của nhân viên (active / inactive)
   * Backend: PATCH /api/employees/{id}/status
   */
  async updateEmployeeStatus(id: string, status: 'active' | 'inactive'): Promise<boolean> {
    const res = await httpClient.patch<ApiResponse<object>>(`/employees/${id}/status`, { status });
    if (!res.data?.success) {
      throw new Error(res.data?.message || 'Cập nhật trạng thái nhân viên thất bại.');
    }
    return true;
  },

  /**
   * Cấp tài khoản đăng nhập Identity cho nhân viên
   * Backend: POST /api/employees/{id}/identity-account
   */
  async createIdentityAccount(
    id: string,
    payload: CreateIdentityAccountPayload
  ): Promise<{ userId: string; username: string; role: string }> {
    const res = await httpClient.post<
      ApiResponse<{ userId: string; username: string; role: string; message: string }>
    >(`/employees/${id}/identity-account`, payload);

    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Cấp tài khoản thất bại.');
  },

  /**
   * Cập nhật tài khoản đăng nhập Identity cho nhân viên
   * Backend: PUT /api/employees/{id}/identity-account
   */
  async updateIdentityAccount(
    id: string,
    payload: CreateIdentityAccountPayload
  ): Promise<{ userId: string; username: string; role: string }> {
    const res = await httpClient.put<
      ApiResponse<{ userId: string; username: string; role: string; message: string }>
    >(`/employees/${id}/identity-account`, payload);

    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Cập nhật tài khoản thất bại.');
  },

  /**
   * Xóa mềm nhân viên hoặc chuyển sang trạng thái ngừng làm việc nếu đã có lịch sử công/lương
   * Backend: DELETE /api/employees/{id}
   */
  async deleteEmployee(id: string): Promise<{
    success: boolean;
    action?: 'deleted' | 'deactivated';
    status?: 'inactive';
    message?: string;
  }> {
    // Bước 1: Gọi API xóa nhân viên và chuẩn hóa kết quả hành động (deleted / deactivated)
    const res = await httpClient.delete<
      ApiResponse<{ action?: 'deleted' | 'deactivated'; status?: 'inactive'; message?: string }>
    >(`/employees/${id}`);
    const data = res.data?.data;
    return {
      success: !!res.data?.success,
      action: data?.action || 'deleted',
      status: data?.status,
      message: data?.message || res.data?.message,
    };
  },

  /**
   * Lấy danh sách chi nhánh phục vụ chọn chi nhánh làm việc
   * Backend: GET /api/branches (fallback mock nếu lỗi)
   */
  async getBranches(): Promise<Branch[]> {
    try {
      // Bước 1: Gọi API lấy tối đa 100 chi nhánh và chuẩn hóa về mảng { id, name }
      const res = await httpClient.get<any>('/branches', { params: { pageSize: 100 } });
      const raw = res.data?.data;
      const list = Array.isArray(raw) ? raw : (raw?.items || []);
      if (Array.isArray(list) && list.length > 0) {
        return list.map((b: any) => ({
          id: String(b.id),
          name: b.name || b.branchName || 'Chi nhánh',
        }));
      }
    } catch {
      // Bỏ qua lỗi mạng và trả mảng rỗng để UI tự xử lý fallback
    }
    return [];
  },

  /**
   * Lấy thông tin hồ sơ nhân viên của tài khoản người dùng đang đăng nhập
   * Backend: GET /api/v1/employees/me
   */
  async getMyProfile(): Promise<Employee | null> {
    try {
      const res = await httpClient.get<ApiResponse<any>>('/employees/me');
      if (res.data?.success && res.data.data) {
        return mapBackendDetailToEmployee(res.data.data);
      }
      return null;
    } catch {
      return null;
    }
  },
};

