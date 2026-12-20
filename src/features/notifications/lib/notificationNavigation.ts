import type { NotificationItem } from '../types';

// Bảng ánh xạ các đường dẫn cũ (legacy) từ Backend sang route mới của Frontend
const LEGACY_URL_MAP: Record<string, string> = {
  '/hr/approval-requests': '/store-owner/employees/approval-requests',
  '/employee/my-schedule': '/employee/attendance',
  '/employee/my-payslips': '/employee/payroll',
};

// Bảng ánh xạ dự phòng từ loại sự kiện thông báo sang route đích khi không có actionUrl hợp lệ
const NOTIFICATION_TYPE_URL_MAP: Record<string, string> = {
  REQUEST_SUBMITTED: '/store-owner/employees/approval-requests',
  REQUEST_REVIEWED: '/employee/attendance',
  SCHEDULE_PUBLISHED: '/employee/attendance',
  SCHEDULE_SWAPPED: '/employee/attendance',
  PAYSLIP_GENERATED: '/employee/payroll',
  PAYSLIP_PAID: '/employee/payroll',
};

/**
 * Xác định đường dẫn điều hướng đích khi người dùng bấm vào một thông báo:
 * ưu tiên kiểm tra và chuẩn hóa `actionUrl` nội bộ (kể cả URL cũ), sau đó fallback theo loại thông báo.
 */
export function resolveNotificationItemUrl(item: NotificationItem): string | null {
  // Bước 1: Kiểm tra actionUrl là đường dẫn tương đối nội bộ an toàn (tránh open-redirect `//` hoặc ký tự điều khiển)
  const rawUrl = item.actionUrl?.trim();
  if (rawUrl?.startsWith('/') && !rawUrl.startsWith('//') && !/[\\\u0000-\u001f]/.test(rawUrl)) {
    return LEGACY_URL_MAP[rawUrl] ?? rawUrl;
  }

  // Bước 2: Fallback sang route mặc định tương ứng với loại sự kiện thông báo
  return NOTIFICATION_TYPE_URL_MAP[item.type] ?? null;
}
