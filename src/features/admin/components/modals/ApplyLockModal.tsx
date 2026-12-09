import { useState, useId } from 'react';
import type { FC, FormEvent } from 'react';
import { Check, X } from 'lucide-react';
import type { Tenant, LockType } from '../../types/admin.types';

interface ApplyLockModalProps {
  tenant: Tenant | null;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (tenant: Tenant, lockType: LockType, reason: string) => void;
}

export const ApplyLockModal: FC<ApplyLockModalProps> = ({
  tenant,
  isOpen,
  onClose,
  onSubmit,
}) => {
  const [lockType, setLockType] = useState<LockType>('soft');
  const [reason, setReason] = useState('');
  const [isConfirmed, setIsConfirmed] = useState(false);
  const reasonInputId = useId();

  if (!isOpen || !tenant) return null;

  const isReasonValid = reason.trim().length >= 10;
  const canSubmit = isReasonValid && isConfirmed;

  const handleClose = () => {
    setReason('');
    setIsConfirmed(false);
    setLockType('soft');
    onClose();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onSubmit(tenant, lockType, reason.trim());
    handleClose();
  };

  return (
    <div
      className="admin-modal-backdrop"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
      }}
    >
      <div
        className="admin-modal-box"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 500,
          borderRadius: 14,
          border: '1px solid #E2E8F0',
          backgroundColor: '#FFFFFF',
          overflow: 'hidden',
        }}
      >
        {/* Header gọn */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #F1F5F9',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0F172A' }}>
              Khóa cửa hàng
            </h2>
            <div style={{ marginTop: 3, fontSize: 12.5, color: '#64748B' }}>
              {tenant.name} ({tenant.subdomain})
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng cửa sổ"
            style={{
              background: 'transparent',
              border: 'none',
              color: '#94A3B8',
              cursor: 'pointer',
              padding: 4,
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Hình thức khóa */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                Hình thức khóa
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button
                  type="button"
                  onClick={() => setLockType('soft')}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: lockType === 'soft' ? '1.5px solid #0F766E' : '1px solid #CBD5E1',
                    backgroundColor: lockType === 'soft' ? '#F0FDFA' : '#FFFFFF',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, color: lockType === 'soft' ? '#0F766E' : '#0F172A' }}>
                    Khóa mềm
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                    Chỉ đọc, chặn bán hàng POS
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setLockType('hard')}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: lockType === 'hard' ? '1.5px solid #DC2626' : '1px solid #CBD5E1',
                    backgroundColor: lockType === 'hard' ? '#FEF2F2' : '#FFFFFF',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, color: lockType === 'hard' ? '#DC2626' : '#0F172A' }}>
                    Khóa cứng
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                    Chặn toàn bộ truy cập
                  </div>
                </button>
              </div>
            </div>

            {/* Lý do */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label htmlFor={reasonInputId} style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                Lý do khóa <span style={{ color: '#DC2626' }}>*</span>
              </label>
              <textarea
                id={reasonInputId}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Nhập lý do khóa (tối thiểu 10 ký tự)..."
                required
                minLength={10}
                maxLength={500}
                rows={3}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid #CBD5E1',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  resize: 'vertical',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            {/* Xác nhận thi hành lệnh khóa (nút bo vuông màu header #0F766E) */}
            <div
              role="checkbox"
              aria-checked={isConfirmed}
              tabIndex={0}
              onClick={() => setIsConfirmed((prev) => !prev)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsConfirmed((prev) => !prev);
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                padding: '10px 14px',
                borderRadius: 8,
                border: isConfirmed ? '1px solid #99F6E4' : '1px solid #E2E8F0',
                backgroundColor: isConfirmed ? '#F0FDFA' : '#F8FAFC',
                cursor: 'pointer',
                userSelect: 'none',
              }}
            >
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                  Xác nhận thi hành lệnh khóa
                </div>
                <div style={{ fontSize: 11.5, color: '#64748B', marginTop: 2 }}>
                  Tôi đã kiểm tra và chịu trách nhiệm áp dụng lệnh khóa này
                </div>
              </div>
              <div
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 6,
                  border: isConfirmed ? '1.5px solid #0F766E' : '1.5px solid #94A3B8',
                  backgroundColor: isConfirmed ? '#0F766E' : '#FFFFFF',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {isConfirmed && <Check size={14} strokeWidth={2.5} />}
              </div>
            </div>
          </div>

          {/* Footer - nút bo vuông */}
          <div
            style={{
              padding: '14px 20px',
              borderTop: '1px solid #F1F5F9',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
            }}
          >
            <button
              type="button"
              onClick={handleClose}
              style={{
                padding: '8px 18px',
                borderRadius: 8,
                border: '1px solid #CBD5E1',
                backgroundColor: '#FFFFFF',
                color: '#334155',
                fontSize: 13,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Bỏ qua
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              style={{
                padding: '8px 20px',
                borderRadius: 8,
                border: 'none',
                backgroundColor: canSubmit ? '#0F766E' : '#E2E8F0',
                color: canSubmit ? '#FFFFFF' : '#94A3B8',
                fontSize: 13,
                fontWeight: 600,
                cursor: canSubmit ? 'pointer' : 'not-allowed',
              }}
            >
              Lưu
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
