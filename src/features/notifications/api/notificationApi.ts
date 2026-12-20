import { httpClient } from '../../../api/httpClient';
import type { ApiResponse } from '../../../api/types';
import type { NotificationListResponse } from '../types';

/**
 * Đối tượng API giao tiếp với Backend cho nghiệp vụ thông báo người dùng (Notifications).
 */
export const notificationApi = {
  /**
   * Lấy danh sách thông báo của người dùng hiện tại kèm tổng số thông báo chưa đọc.
   * Endpoint: GET /api/notifications
   */
  getMyNotifications: async (limit = 20, unreadOnly = false): Promise<NotificationListResponse> => {
    // Bước 1: Gọi endpoint với tham số giới hạn số lượng và bộ lọc chỉ lấy chưa đọc (nếu bật)
    const res = await httpClient.get<ApiResponse<NotificationListResponse>>('/notifications', {
      params: unreadOnly ? { limit, unreadOnly: true } : { limit },
    });
    // Bước 2: Trả về dữ liệu thông báo hoặc giá trị mặc định rỗng khi payload null
    return res.data.data ?? { items: [], unreadCount: 0 };
  },

  /**
   * Đánh dấu một thông báo cụ thể là đã đọc.
   * Endpoint: PATCH /api/notifications/{id}/read
   */
  markAsRead: async (id: string): Promise<boolean> => {
    // Bước 1: Gửi yêu cầu PATCH đánh dấu đã đọc cho thông báo theo id
    const res = await httpClient.patch<ApiResponse<boolean>>(`/notifications/${id}/read`);
    return res.data.data ?? false;
  },

  /**
   * Đánh dấu toàn bộ thông báo chưa đọc của người dùng hiện tại là đã đọc.
   * Endpoint: PATCH /api/notifications/read-all
   */
  markAllAsRead: async (): Promise<number> => {
    // Bước 1: Gửi yêu cầu PATCH đánh dấu đã đọc tất cả và trả về số bản ghi được cập nhật
    const res = await httpClient.patch<ApiResponse<number>>('/notifications/read-all');
    return res.data.data ?? 0;
  },
};
