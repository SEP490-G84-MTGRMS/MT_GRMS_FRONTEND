import type { FC } from 'react';
import { History, X } from 'lucide-react';
import type { ActivityLogItem } from '../types/activityLog.types';

interface ActivityLogDetailModalProps {
  log: ActivityLogItem | null;
  onClose: () => void;
}

interface ReadableDetailRow {
  label: string;
  value: string;
  beforeValue?: string;
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

function getFieldLabel(key: string): string | null {
  const k = key.toLowerCase();
  if (k === 'ordercode') return 'Mã hóa đơn';
  if (k === 'code') return 'Mã phiếu';
  if (k === 'goodsreceiptcode') return 'Mã phiếu nhập';
  if (k === 'transfercode') return 'Mã phiếu chuyển';
  if (k === 'entrycode') return 'Mã phiếu quỹ';
  if (k === 'productcode' || k === 'sku') return 'Mã hàng hóa';
  if (k === 'employeecode') return 'Mã nhân viên';
  if (k === 'name') return 'Tên';
  if (k === 'fullname') return 'Họ và tên';
  if (k === 'username') return 'Tên đăng nhập';
  if (k === 'suppliername') return 'Nhà cung cấp';
  if (k === 'frombranchname') return 'Từ chi nhánh';
  if (k === 'tobranchname') return 'Đến chi nhánh';
  if (k === 'address') return 'Địa chỉ';
  if (k === 'phone') return 'Số điện thoại';
  if (k === 'finalamount' || k === 'totalamount' || k === 'amount') return 'Số tiền';
  if (k === 'retailprice') return 'Giá bán';
  if (k === 'costprice') return 'Giá vốn';
  if (k === 'paymentmethod') return 'Thanh toán';
  if (k === 'accounttype') return 'Loại quỹ';
  if (k === 'status') return 'Trạng thái';
  if (k === 'linecount') return 'Số mặt hàng';
  if (k === 'updatedcount') return 'Số mục cập nhật';
  if (k === 'addedbranches') return 'Số chi nhánh thêm';
  if (k === 'reason') return 'Lý do';
  return null;
}

function formatFieldValue(key: string, raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  const k = key.toLowerCase();

  if (typeof raw === 'number') {
    if (
      k === 'finalamount' ||
      k === 'totalamount' ||
      k === 'amount' ||
      k === 'retailprice' ||
      k === 'costprice'
    ) {
      return `${raw.toLocaleString('vi-VN')} đ`;
    }
    return raw.toLocaleString('vi-VN');
  }

  if (typeof raw === 'boolean') {
    return raw ? 'Có' : 'Không';
  }

  const text = String(raw).trim();
  const upper = text.toUpperCase();

  if (k === 'paymentmethod') {
    if (upper === 'CASH') return 'Tiền mặt';
    if (upper === 'BANK_TRANSFER' || upper === 'VIETQR' || upper === 'BANK') return 'Chuyển khoản';
    if (upper === 'DEBT') return 'Ghi nợ';
  }

  if (k === 'accounttype') {
    if (upper === 'CASH') return 'Tiền mặt';
    if (upper === 'BANK') return 'Ngân hàng';
  }

  if (k === 'status') {
    if (upper === 'ACTIVE') return 'Đang hoạt động';
    if (upper === 'INACTIVE') return 'Ngừng hoạt động';
    if (upper === 'COMPLETED') return 'Hoàn tất';
    if (upper === 'CANCELLED') return 'Đã hủy';
    if (upper === 'DRAFT') return 'Bản nháp';
    if (upper === 'PENDING') return 'Chờ xử lý';
  }

  return text;
}

function buildReadableRows(log: ActivityLogItem): ReadableDetailRow[] {
  const action = (log.actionType || '').toUpperCase();
  // Đăng nhập / đăng xuất không tạo chứng từ mới -> không cần lặp lại thông tin tài khoản
  if (action === 'AUTH_LOGIN' || action === 'AUTH_LOGOUT') {
    return [];
  }

  const oldObj = isPlainObject(log.details?.oldValue) ? log.details.oldValue : null;
  const newObj = isPlainObject(log.details?.newValue) ? log.details.newValue : null;
  const sourceObj = newObj ?? oldObj;
  if (!sourceObj) return [];

  const rows: ReadableDetailRow[] = [];
  for (const key of Object.keys(sourceObj)) {
    const label = getFieldLabel(key);
    if (!label) continue;

    const afterText = newObj ? formatFieldValue(key, newObj[key]) : '';
    const beforeText = oldObj ? formatFieldValue(key, oldObj[key]) : '';

    if (oldObj && newObj) {
      if (beforeText === afterText || (!beforeText && !afterText)) continue;
      rows.push({
        label,
        beforeValue: beforeText || 'Trống',
        value: afterText || 'Trống',
      });
    } else if (afterText) {
      rows.push({ label, value: afterText });
    } else if (beforeText) {
      rows.push({ label, value: beforeText });
    }
  }

  return rows;
}

export const ActivityLogDetailModal: FC<ActivityLogDetailModalProps> = ({ log, onClose }) => {
  if (!log) return null;

  const formattedTime = new Date(log.timestamp).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
  });
  const detailRows = buildReadableRows(log);
  const hasChangeComparison = detailRows.some((r) => r.beforeValue !== undefined);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="activity-log-detail-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10040,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        style={{
          width: 'min(560px, 100%)',
          maxHeight: '85vh',
          backgroundColor: '#ffffff',
          borderRadius: 12,
          border: '1px solid #e2e8f0',
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.18)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '16px 20px',
            borderBottom: '1px solid #e2e8f0',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                backgroundColor: '#f0fdfa',
                color: '#0f766e',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <History size={18} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h2
                id="activity-log-detail-title"
                style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}
              >
                Chi tiết hoạt động
              </h2>
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                {log.moduleLabel} · {log.actionTitle}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết"
            style={{
              width: 30,
              height: 30,
              borderRadius: 6,
              border: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
              color: '#64748b',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              backgroundColor: '#f0fdfa',
              border: '1px solid #ccfbf1',
              borderRadius: 8,
              padding: '12px 14px',
              fontSize: 13.5,
              color: '#0f172a',
              lineHeight: 1.55,
            }}
          >
            <strong>{log.actorName}</strong>{' '}
            <span style={{ color: '#475569' }}>({log.actorRoleLabel})</span> đã thực hiện{' '}
            <strong style={{ color: '#0f766e' }}>{log.actionTitle.toLowerCase()}</strong> vào lúc{' '}
            <span style={{ fontFamily: "'JetBrains Mono', Consolas, monospace", fontSize: 12.5 }}>
              {formattedTime}
            </span>
            .
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 12,
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              padding: 14,
              fontSize: 13,
            }}
          >
            <div>
              <div style={{ color: '#64748b', fontSize: 11.5 }}>Người thực hiện</div>
              <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 3 }}>
                {log.actorName}{' '}
                <span style={{ fontWeight: 500, color: '#64748b' }}>({log.actorRoleLabel})</span>
              </div>
            </div>
            <div>
              <div style={{ color: '#64748b', fontSize: 11.5 }}>Thời gian</div>
              <div
                style={{
                  fontWeight: 600,
                  color: '#0f172a',
                  marginTop: 3,
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontSize: 12.5,
                }}
              >
                {formattedTime}
              </div>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ color: '#64748b', fontSize: 11.5 }}>Thao tác đã thực hiện</div>
              <div style={{ fontWeight: 600, color: '#0f172a', marginTop: 3 }}>
                {log.description}
              </div>
            </div>
          </div>

          {detailRows.length > 0 && (
            <section
              style={{
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: 14,
              }}
            >
              <h3 style={{ margin: '0 0 10px', fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                {hasChangeComparison ? 'Thông tin đã thay đổi' : 'Thông tin đã tạo / ghi nhận'}
              </h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {detailRows.map((row) => (
                  <div
                    key={row.label}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      gap: 12,
                      paddingBottom: 6,
                      borderBottom: '1px solid #f1f5f9',
                      fontSize: 13,
                    }}
                  >
                    <span style={{ color: '#64748b', flexShrink: 0 }}>{row.label}</span>
                    <span style={{ color: '#0f172a', fontWeight: 600, textAlign: 'right' }}>
                      {row.beforeValue !== undefined
                        ? `${row.beforeValue} → ${row.value}`
                        : row.value}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            padding: '12px 20px',
            borderTop: '1px solid #e2e8f0',
          }}
        >
          <button
            type="button"
            className="po-btn po-btn-secondary"
            style={{ borderRadius: 8, height: 34 }}
            onClick={onClose}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
