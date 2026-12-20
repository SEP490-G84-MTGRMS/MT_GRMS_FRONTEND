import { httpClient } from '../../../api/httpClient';
import type { ApiResponse } from '../../../api/types';
import type { CategoryDto } from '../types';

export interface CategoryCreatePayload {
  name: string;
  code?: string;
  description?: string;
}

export interface CategoryUpdatePayload {
  name: string;
  code?: string;
  description?: string;
}

/**
 * Đối tượng API giao tiếp với Backend cho nghiệp vụ quản lý nhóm hàng (Category).
 */
export const categoryApi = {
  /**
   * Lấy danh sách toàn bộ danh mục sản phẩm phẳng từ Backend
   * Endpoint: GET /api/categories
   */
  async getCategories(): Promise<CategoryDto[]> {
    try {
      // Bước 1: Gọi endpoint lấy danh sách nhóm hàng
      const res = await httpClient.get<ApiResponse<CategoryDto[]>>('/categories');
      // Bước 2: Trả về mảng dữ liệu khi thành công, ngược lại trả mảng rỗng an toàn
      if (res.data?.success && Array.isArray(res.data.data)) {
        return res.data.data;
      }
      return [];
    } catch (err) {
      console.warn('Lỗi khi tải danh mục từ backend, fallback mảng rỗng:', err);
      return [];
    }
  },

  /**
   * Tạo mới một nhóm hàng trên Backend
   * Endpoint: POST /api/categories
   */
  async createCategory(payload: CategoryCreatePayload): Promise<CategoryDto> {
    // Bước 1: Gửi payload tạo nhóm hàng lên Backend
    const res = await httpClient.post<ApiResponse<CategoryDto>>('/categories', payload);
    // Bước 2: Trả về bản ghi vừa tạo hoặc ném lỗi nếu Backend phản hồi thất bại
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể tạo nhóm hàng.');
  },

  /**
   * Cập nhật thông tin một nhóm hàng trên Backend
   * Endpoint: PUT /api/categories/{id}
   */
  async updateCategory(id: string, payload: CategoryUpdatePayload): Promise<CategoryDto> {
    // Bước 1: Gửi payload cập nhật theo id nhóm hàng
    const res = await httpClient.put<ApiResponse<CategoryDto>>(`/categories/${id}`, payload);
    // Bước 2: Trả về bản ghi đã cập nhật hoặc ném lỗi nếu thất bại
    if (res.data?.success && res.data.data) {
      return res.data.data;
    }
    throw new Error(res.data?.message || 'Không thể cập nhật nhóm hàng.');
  },

  /**
   * Xóa mềm một nhóm hàng trên Backend
   * Endpoint: DELETE /api/categories/{id}
   */
  async deleteCategory(id: string): Promise<void> {
    // Bước 1: Gọi endpoint xóa mềm nhóm hàng theo id và kiểm tra cờ success
    const res = await httpClient.delete<ApiResponse<any>>(`/categories/${id}`);
    if (!res.data?.success) {
      throw new Error(res.data?.message || 'Không thể xóa nhóm hàng.');
    }
  },
};
