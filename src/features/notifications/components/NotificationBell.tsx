import { useEffect, useRef, useState, type FC } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { useNotifications } from '../hooks/useNotifications';
import { resolveNotificationItemUrl } from '../lib/notificationNavigation';
import type { NotificationItem } from '../types';
import './NotificationBell.css';

interface NotificationBellProps {
  badgeBorderColor?: string;
}

type NotificationFilter = 'all' | 'unread';

/**
 * Chuyển đổi chuỗi thời gian ISO từ Backend sang đối tượng Date UTC
 * (tự động gắn hậu tố `Z` nếu chuỗi chưa có thông tin múi giờ).
 */
function parseUtcIsoDate(isoDate: string): Date {
  const trimmed = isoDate.trim();
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed);
  return new Date(hasTimezone ? trimmed : `${trimmed}Z`);
}

/**
 * Định dạng thời gian tạo thông báo thành chuỗi tương đối tiếng Việt
 * ("Vừa xong", "X phút trước", "X giờ trước" hoặc ngày tháng `vi-VN`).
 */
function formatRelativeTime(isoDate: string): string {
  // Bước 1: Parse mốc thời gian UTC và kiểm tra tính hợp lệ
  const date = parseUtcIsoDate(isoDate);
  if (Number.isNaN(date.getTime())) return '';
  // Bước 2: Quy đổi độ chênh lệch sang phút/giờ hoặc hiển thị ngày nếu quá 24 giờ
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMin < 1) return 'Vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} giờ trước`;
  return date.toLocaleDateString('vi-VN');
}

/**
 * Component chuông thông báo trên thanh điều hướng:
 * hiển thị badge số thông báo chưa đọc, dropdown lọc Tất cả/Chưa đọc,
 * đánh dấu đã đọc từng mục hoặc toàn bộ và điều hướng tới màn hình liên quan.
 */
export const NotificationBell: FC<NotificationBellProps> = ({ badgeBorderColor = '#0F766E' }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { items, unreadCount, loading, refresh, markAsRead, markAllAsRead } = useNotifications(true);

  // Tự động đóng dropdown thông báo khi người dùng click ra ngoài vùng container
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  /**
   * Bật/tắt dropdown thông báo và chủ động làm mới danh sách mỗi lần mở ra.
   */
  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      void refresh();
    }
  };

  /**
   * Xử lý khi người dùng bấm vào một thông báo: đánh dấu đã đọc, đóng dropdown và điều hướng tới route đích.
   */
  const handleItemClick = async (item: NotificationItem) => {
    // Bước 1: Nếu thông báo chưa đọc thì gọi markAsRead lạc quan (không chặn điều hướng)
    if (!item.isRead) {
      void markAsRead(item.id);
    }
    // Bước 2: Đóng dropdown và điều hướng tới đường dẫn đích hợp lệ (nếu có)
    setOpen(false);
    const targetUrl = resolveNotificationItemUrl(item);
    if (targetUrl) {
      navigate(targetUrl);
    }
  };

  const visibleItems = filter === 'unread' ? items.filter((item) => !item.isRead) : items;

  return (
    <div ref={containerRef} className="ntf-root">
      <button
        type="button"
        onClick={handleToggle}
        title={unreadCount > 0 ? `${unreadCount} thông báo chưa đọc` : 'Thông báo'}
        className={`ntf-trigger${open ? ' ntf-trigger--open' : ''}`}
      >
        <Bell size={17} strokeWidth={2} />
        {unreadCount > 0 && (
          <span className="ntf-badge" style={{ borderColor: badgeBorderColor }}>
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="ntf-dropdown">
          <div className="ntf-header">
            <span className="ntf-title">Thông báo ({unreadCount})</span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllAsRead()}
                className="ntf-read-all-btn"
              >
                <CheckCheck size={14} /> Đọc tất cả
              </button>
            )}
          </div>

          <div className="ntf-tabs" role="tablist" aria-label="Lọc thông báo">
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              onClick={() => setFilter('all')}
              className={`ntf-tab${filter === 'all' ? ' ntf-tab--active' : ''}`}
            >
              Tất cả
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'unread'}
              onClick={() => setFilter('unread')}
              className={`ntf-tab${filter === 'unread' ? ' ntf-tab--active' : ''}`}
            >
              Chưa đọc{unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
          </div>

          <div className="ntf-list">
            {loading && items.length === 0 ? (
              <div className="ntf-empty">Đang tải thông báo...</div>
            ) : visibleItems.length === 0 ? (
              <div className="ntf-empty">
                {filter === 'unread' ? 'Không có thông báo chưa đọc.' : 'Chưa có thông báo nào.'}
              </div>
            ) : (
              visibleItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void handleItemClick(item)}
                  className={`ntf-item${item.isRead ? '' : ' ntf-item--unread'}`}
                >
                  <div className="ntf-item-header">
                    <span className="ntf-item-title">{item.title}</span>
                    {!item.isRead && <span className="ntf-unread-dot" />}
                  </div>
                  <span className="ntf-item-message">{item.message}</span>
                  <span className="ntf-item-time">{formatRelativeTime(item.createdAt)}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
