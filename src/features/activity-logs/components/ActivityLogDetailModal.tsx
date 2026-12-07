import type { FC } from 'react';
import { History, X } from 'lucide-react';
import type { ActivityLogItem } from '../types/activityLog.types';

interface ActivityLogDetailModalProps {
  log: ActivityLogItem | null;
  onClose: () => void;
}

export const ActivityLogDetailModal: FC<ActivityLogDetailModalProps> = ({ log, onClose }) => {
  if (!log) return null;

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
          width: 'min(780px, 100%)',
          maxHeight: '88vh',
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
              <h2 id="activity-log-detail-title" style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
                Chi tiết lịch sử thao tác
              </h2>
              <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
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

        <div style={{ padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 12,
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              padding: 14,
              fontSize: 12.5,
            }}
          >
            <div>
              <div style={{ color: '#64748b', fontSize: 11.5 }}>Nhân viên thực hiện</div>
              <div style={{ fontWeight: 700, color: '#0f172a', marginTop: 2 }}>
                {log.actorName} <span style={{ fontWeight: 500, color: '#64748b' }}>({log.actorRoleLabel})</span>
              </div>
            </div>
            <div>
              <div style={{ color: '#64748b', fontSize: 11.5 }}>Thời gian (Việt Nam)</div>
              <div style={{ fontWeight: 600, color: '#0f172a', marginTop: 2, fontFamily: "'JetBrains Mono', Consolas, monospace" }}>
                {new Date(log.timestamp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
              </div>
            </div>
            <div>
              <div style={{ color: '#64748b', fontSize: 11.5 }}>Chi nhánh</div>
              <div style={{ fontWeight: 600, color: '#0f172a', marginTop: 2 }}>{log.branchName}</div>
            </div>
            <div>
              <div style={{ color: '#64748b', fontSize: 11.5 }}>Mã chứng từ / Đối tượng</div>
              <div style={{ fontWeight: 600, color: '#0f172a', marginTop: 2 }}>
                {log.targetId || log.targetEntity || '—'}
              </div>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <div style={{ color: '#64748b', fontSize: 11.5 }}>Nội dung thao tác</div>
              <div style={{ fontWeight: 600, color: '#0f172a', marginTop: 2 }}>{log.description}</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 12 }}>
            <section
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: 12,
              }}
            >
              <h3 style={{ margin: '0 0 8px', fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                Dữ liệu trước thay đổi
              </h3>
              <pre
                style={{
                  margin: 0,
                  whiteSpace: 'pre-wrap',
                  overflowWrap: 'anywhere',
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontSize: 11.5,
                  color: '#475569',
                  lineHeight: 1.6,
                }}
              >
                {log.details?.oldValue == null
                  ? 'Không có'
                  : JSON.stringify(log.details.oldValue, null, 2)}
              </pre>
            </section>
            <section
              style={{
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: 12,
              }}
            >
              <h3 style={{ margin: '0 0 8px', fontSize: 12.5, fontWeight: 700, color: '#334155' }}>
                Dữ liệu ghi nhận
              </h3>
              <pre
                style={{
                  margin: 0,
                  whiteSpace: 'pre-wrap',
                  overflowWrap: 'anywhere',
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontSize: 11.5,
                  color: '#475569',
                  lineHeight: 1.6,
                }}
              >
                {log.details?.newValue == null
                  ? 'Không có'
                  : JSON.stringify(log.details.newValue, null, 2)}
              </pre>
            </section>
          </div>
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
