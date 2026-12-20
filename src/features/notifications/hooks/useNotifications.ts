import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../../../stores/useAuthStore';
import { notificationApi } from '../api/notificationApi';
import type { NotificationListResponse } from '../types';

/**
 * Hook quản lý danh sách thông báo theo phiên đăng nhập hiện tại (tenant, user, role, branch):
 * tự động tải khi mở trang hoặc quay lại tab, hỗ trợ cập nhật lạc quan (optimistic update)
 * khi đánh dấu đã đọc một hoặc tất cả thông báo và tránh race-condition bằng bộ đếm phiên bản request.
 */
export function useNotifications(enabled = true) {
  // Bước 1: Tạo khóa nhận diện phiên người dùng để cô lập dữ liệu thông báo khi đổi tài khoản/chi nhánh
  const session = useAuthStore((state) => {
    const user = state.user;
    return user?.tenantId ? JSON.stringify([user.tenantId, user.id, user.role, user.branchId]) : null;
  });
  const [snapshot, setSnapshot] = useState<{ session: string; data: NotificationListResponse }>();
  const [loading, setLoading] = useState(false);
  const requestVersion = useRef(0);

  /**
   * Gọi API tải 20 thông báo mới nhất và chỉ cập nhật state nếu response thuộc request mới nhất.
   */
  const fetchNotifications = useCallback(async () => {
    if (!enabled || !session) return;
    // Bước 1: Tăng requestVersion để hủy hiệu lực các request cũ trả về trễ
    const version = ++requestVersion.current;
    setLoading(true);
    try {
      // Bước 2: Gọi API lấy danh sách thông báo và lưu kèm khóa session hiện tại
      const data = await notificationApi.getMyNotifications(20);
      if (version === requestVersion.current) {
        setSnapshot({ session, data });
      }
    } catch {
      // Giữ nguyên state hiện tại nếu tạm mất kết nối
    } finally {
      if (version === requestVersion.current) {
        setLoading(false);
      }
    }
  }, [enabled, session]);

  const refreshRef = useRef<typeof fetchNotifications | null>(null);
  useEffect(() => {
    refreshRef.current = fetchNotifications;
    return () => {
      refreshRef.current = null;
    };
  }, [fetchNotifications]);

  // Tải thông báo ngay khi kích hoạt/đổi phiên và tự làm mới khi người dùng focus lại cửa sổ/tab
  useEffect(() => {
    if (!enabled || !session) return;
    void fetchNotifications();

    const refreshOnVisible = () => {
      if (document.visibilityState === 'visible') {
        void fetchNotifications();
      }
    };

    window.addEventListener('focus', refreshOnVisible);
    document.addEventListener('visibilitychange', refreshOnVisible);

    return () => {
      requestVersion.current++;
      window.removeEventListener('focus', refreshOnVisible);
      document.removeEventListener('visibilitychange', refreshOnVisible);
    };
  }, [enabled, session, fetchNotifications]);

  /**
   * Đánh dấu một thông báo là đã đọc theo cơ chế cập nhật lạc quan;
   * nếu gọi API lỗi thì đồng bộ lại danh sách thật từ Backend.
   */
  const markAsRead = useCallback(
    async (id: string) => {
      // Bước 1: Cập nhật lạc quan state cục bộ (đặt isRead = true và giảm unreadCount)
      setSnapshot((prev) => {
        if (!prev || prev.session !== session) return prev;
        const target = prev.data.items.find((item) => item.id === id);
        if (!target || target.isRead) return prev;
        return {
          session: prev.session,
          data: {
            items: prev.data.items.map((item) =>
              item.id === id ? { ...item, isRead: true } : item,
            ),
            unreadCount: Math.max(0, prev.data.unreadCount - 1),
          },
        };
      });

      // Bước 2: Gửi yêu cầu xác nhận lên Backend; nếu lỗi thì tải lại dữ liệu gốc để rollback
      try {
        await notificationApi.markAsRead(id);
      } catch {
        if (refreshRef.current === fetchNotifications) {
          void fetchNotifications();
        }
      }
    },
    [session, fetchNotifications],
  );

  /**
   * Đánh dấu toàn bộ thông báo của người dùng hiện tại là đã đọc (cập nhật lạc quan + gọi API).
   */
  const markAllAsRead = useCallback(async () => {
    // Bước 1: Cập nhật lạc quan toàn bộ item sang đã đọc và đặt unreadCount = 0
    setSnapshot((prev) => {
      if (!prev || prev.session !== session) return prev;
      return {
        session: prev.session,
        data: {
          items: prev.data.items.map((item) => ({ ...item, isRead: true })),
          unreadCount: 0,
        },
      };
    });

    // Bước 2: Gọi API đánh dấu đã đọc tất cả; rollback bằng fetchNotifications nếu thất bại
    try {
      await notificationApi.markAllAsRead();
    } catch {
      if (refreshRef.current === fetchNotifications) {
        void fetchNotifications();
      }
    }
  }, [session, fetchNotifications]);

  const current = enabled && snapshot?.session === session ? snapshot.data : undefined;
  return {
    items: current?.items ?? [],
    unreadCount: current?.unreadCount ?? 0,
    loading: enabled && !!session && loading,
    refresh: fetchNotifications,
    markAsRead,
    markAllAsRead,
  };
}
