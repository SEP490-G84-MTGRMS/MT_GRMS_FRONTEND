import { httpClient } from '../../../api/httpClient';
import type { ApiResponse, PagedResult } from '../../../api/types';
import type {
  ShiftConfigDto,
  ShiftConfigResponse,
  ShiftConfigQueryFilter,
  CreateShiftConfigRequest,
  CreateShiftConfigPayload,
  UpdateShiftConfigRequest,
  UpdateShiftConfigPayload,
  UpdateShiftConfigStatusRequest,
} from '../types';

export type {
  ShiftConfigDto,
  ShiftConfigResponse,
  ShiftConfigQueryFilter,
  CreateShiftConfigRequest,
  CreateShiftConfigPayload,
  UpdateShiftConfigRequest,
  UpdateShiftConfigPayload,
  UpdateShiftConfigStatusRequest,
};

type ShiftConfigQueryParams = Record<string, string | number | boolean | string[]>;

/**
 * Client gọi các API quản lý cấu hình ca làm việc mẫu (tìm kiếm phân trang, tạo/sửa, bật/tắt trạng thái và xóa mềm).
 */
export const shiftConfigApi = {
  /**
   * Lấy danh sách cấu hình ca làm việc có phân trang, tìm kiếm và lọc
   * GET /api/shift-configs
   */
  async getShiftConfigsPaged(
    filter?: ShiftConfigQueryFilter
  ): Promise<PagedResult<ShiftConfigResponse>> {
    // Bước 1: Xây dựng bộ tham số truy vấn từ bộ lọc đầu vào
    const params: ShiftConfigQueryParams = {};
    if (filter) {
      if (filter.keyword) params.keyword = filter.keyword;
      if (filter.branchId) params.branchId = filter.branchId;
      if (filter.branchIds && filter.branchIds.length > 0) params.branchIds = filter.branchIds;
      if (typeof filter.isActive === 'boolean') params.isActive = filter.isActive;
      if (filter.page) params.page = filter.page;
      if (filter.pageSize) params.pageSize = filter.pageSize;
    }

    // Bước 2: Gửi yêu cầu GET và trả về kết quả phân trang (hoặc danh sách rỗng nếu không thành công)
    const res = await httpClient.get<ApiResponse<PagedResult<ShiftConfigResponse>>>('/shift-configs', {
      params,
    });

    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    return { items: [], page: 1, pageSize: 20, totalItems: 0 };
  },

  /**
   * Lấy danh sách cấu hình ca làm việc theo chi nhánh (hoặc toàn bộ chi nhánh nếu không truyền branchId)
   * GET /api/shift-configs?branchId=...&isActive=...
   */
  async getShiftConfigsByBranch(
    branchId?: string,
    isActive?: boolean
  ): Promise<ShiftConfigResponse[]> {
    // Bước 1: Chuẩn hóa tham số lọc theo chi nhánh và trạng thái hoạt động (tối đa 1.000 bản ghi)
    const params: ShiftConfigQueryParams = { page: 1, pageSize: 1000 };
    if (branchId) {
      params.branchId = branchId;
    }
    if (typeof isActive === 'boolean') {
      params.isActive = isActive;
    }

    // Bước 2: Gọi API và chuẩn hóa cả hai dạng dữ liệu trả về (mảng trực tiếp hoặc PagedResult.items)
    const res = await httpClient.get<
      ApiResponse<PagedResult<ShiftConfigResponse> | ShiftConfigResponse[]>
    >('/shift-configs', {
      params,
    });

    if (res.data?.success && res.data.data) {
      if (Array.isArray(res.data.data)) {
        return res.data.data;
      }
      if (Array.isArray(res.data.data.items)) {
        return res.data.data.items;
      }
    }
    return [];
  },

  /**
   * Tạo ca làm việc mới
   * POST /api/shift-configs
   */
  async createShiftConfig(payload: CreateShiftConfigRequest): Promise<ShiftConfigResponse> {
    // Bước 1: Gửi payload tạo mới cấu hình ca và kiểm tra cờ thành công từ API
    const res = await httpClient.post<ApiResponse<ShiftConfigResponse>>('/shift-configs', payload);
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể tạo mới ca làm việc.');
  },

  /**
   * Cập nhật thông tin ca làm việc
   * PUT /api/shift-configs/{id}
   */
  async updateShiftConfig(
    id: string,
    payload: UpdateShiftConfigRequest
  ): Promise<ShiftConfigResponse> {
    // Bước 1: Gửi payload cập nhật cấu hình ca theo ID và trả về bản ghi sau khi lưu
    const res = await httpClient.put<ApiResponse<ShiftConfigResponse>>(
      `/shift-configs/${id}`,
      payload
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể cập nhật ca làm việc.');
  },

  /**
   * Cập nhật trạng thái bật/tắt (IsActive)
   * PATCH /api/shift-configs/{id}/status
   */
  async updateShiftConfigStatus(
    id: string,
    isActive: boolean
  ): Promise<ShiftConfigResponse> {
    // Bước 1: Gửi yêu cầu PATCH đổi trạng thái hoạt động (isActive) của ca làm việc
    const body: UpdateShiftConfigStatusRequest = { isActive };
    const res = await httpClient.patch<ApiResponse<ShiftConfigResponse>>(
      `/shift-configs/${id}/status`,
      body
    );
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể cập nhật trạng thái ca.');
  },

  /**
   * Xóa mềm ca làm việc
   * DELETE /api/shift-configs/{id}
   */
  async deleteShiftConfig(id: string): Promise<void> {
    // Bước 1: Gửi yêu cầu DELETE xóa mềm ca và kiểm tra phản hồi lỗi (trừ HTTP 204 No Content)
    const res = await httpClient.delete<ApiResponse<object>>(`/shift-configs/${id}`);
    if (res.status !== 204 && res.data && res.data.success === false) {
      throw new Error(res.data.message || 'Không thể xóa ca làm việc.');
    }
  },
};
