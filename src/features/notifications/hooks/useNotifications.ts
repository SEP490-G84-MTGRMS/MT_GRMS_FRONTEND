import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuthStore } from '../../../stores/useAuthStore';
import { notificationApi } from '../api/notificationApi';
import type { NotificationListResponse } from '../types';

export function useNotifications(enabled = true) {
  const session = useAuthStore((state) => {
    const user = state.user;
    return user?.tenantId ? JSON.stringify([user.tenantId, user.id, user.role, user.branchId]) : null;
  });
  const [snapshot, setSnapshot] = useState<{ session: string; data: NotificationListResponse }>();
  const [loading, setLoading] = useState(false);
  const requestVersion = useRef(0);

  const fetchNotifications = useCallback(async () => {
    if (!enabled || !session) return;
    const version = ++requestVersion.current;
    setLoading(true);
    try {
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

  const markAsRead = useCallback(
    async (id: string) => {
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

  const markAllAsRead = useCallback(async () => {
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
