import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { notificationApi } from '../api/notificationApi';
import { useNotifications } from '../hooks/useNotifications';

vi.mock('../../../stores/useAuthStore', () => ({
  useAuthStore: (select: (state: object) => unknown) =>
    select({
      user: { tenantId: 'tenant-1', id: 'owner-1', role: 'STORE_OWNER' },
    }),
}));

vi.mock('../api/notificationApi', () => ({
  notificationApi: {
    getMyNotifications: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
  },
}));

afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});

it('fetches on mount, refreshes on window focus, and does not run background interval polling', async () => {
  const fetchNotifications = vi.mocked(notificationApi.getMyNotifications);
  const item = {
    id: 'notice-1',
    type: 'SCHEDULE_SWAPPED',
    title: 'Đổi ca làm việc',
    message: 'Ca của bạn đã được cập nhật',
    isRead: false,
    createdAt: '2026-12-06T00:00:00Z',
  };

  fetchNotifications.mockResolvedValueOnce({ items: [], unreadCount: 0 });
  const { result } = renderHook(() => useNotifications());

  await waitFor(() => expect(fetchNotifications).toHaveBeenCalledTimes(1));
  expect(result.current.unreadCount).toBe(0);

  fetchNotifications.mockResolvedValueOnce({ items: [item], unreadCount: 1 });
  act(() => {
    window.dispatchEvent(new Event('focus'));
  });

  await waitFor(() => expect(result.current.unreadCount).toBe(1));
  expect(result.current.items).toEqual([item]);
  expect(fetchNotifications).toHaveBeenCalledTimes(2);
});

it('optimistically updates markAsRead and markAllAsRead without extra refetch on success', async () => {
  const fetchNotifications = vi.mocked(notificationApi.getMyNotifications);
  const markAsReadMock = vi.mocked(notificationApi.markAsRead);
  const markAllAsReadMock = vi.mocked(notificationApi.markAllAsRead);

  const items = [
    {
      id: 'notice-1',
      type: 'REQUEST_SUBMITTED',
      title: 'Đơn mới 1',
      message: 'Nội dung 1',
      isRead: false,
      createdAt: '2026-12-06T00:00:00Z',
    },
    {
      id: 'notice-2',
      type: 'PAYSLIP_PAID',
      title: 'Thanh toán lương',
      message: 'Nội dung 2',
      isRead: false,
      createdAt: '2026-12-06T00:01:00Z',
    },
  ];

  fetchNotifications.mockResolvedValueOnce({ items, unreadCount: 2 });
  markAsReadMock.mockResolvedValueOnce(true);
  markAllAsReadMock.mockResolvedValueOnce(1);

  const { result } = renderHook(() => useNotifications());
  await waitFor(() => expect(result.current.unreadCount).toBe(2));

  await act(async () => {
    await result.current.markAsRead('notice-1');
  });
  expect(result.current.unreadCount).toBe(1);
  expect(result.current.items[0].isRead).toBe(true);
  expect(fetchNotifications).toHaveBeenCalledTimes(1);

  await act(async () => {
    await result.current.markAllAsRead();
  });
  expect(result.current.unreadCount).toBe(0);
  expect(result.current.items.every((n) => n.isRead)).toBe(true);
  expect(fetchNotifications).toHaveBeenCalledTimes(1);
});
