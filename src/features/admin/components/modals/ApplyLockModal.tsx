import { useEffect, useId, useState } from 'react';
import type { FC, FormEvent } from 'react';
import { Check, X } from 'lucide-react';
import type { Tenant, LockType } from '../../types/admin.types';

interface ApplyLockModalProps {
  tenant: Tenant | null;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (
    tenant: Tenant,
    lockType: LockType,
    reason: string,
  ) => Promise<string | null> | string | null | void;
}

const MIN_REASON_LENGTH = 10;

export const ApplyLockModal: FC<ApplyLockModalProps> = ({
  tenant,
  isOpen,
  onClose,
  onSubmit,
}) => {
  const [lockType, setLockType] = useState<LockType>('soft');
  const [reason, setReason] = useState('');
  const [isConfirmed, setIsConfirmed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const reasonInputId = useId();
  const titleId = useId();

  useEffect(() => {
    if (isOpen) {
      setLockType('soft');
      setReason('');
      setIsConfirmed(false);
      setSubmitError(null);
      setIsSubmitting(false);
    }
  }, [isOpen, tenant?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !tenant) return null;

  const trimmedReasonLength = reason.trim().length;
  const isReasonValid = trimmedReasonLength >= MIN_REASON_LENGTH;
  const isReasonTooShort = trimmedReasonLength > 0 && !isReasonValid;
  const remainingChars = Math.max(0, MIN_REASON_LENGTH - trimmedReasonLength);
  const canSubmit = isReasonValid && isConfirmed && !isSubmitting;

  const missingRequirements: string[] = [];
  if (!isReasonValid) {
    missingRequirements.push(`nhập thêm ${remainingChars} ký tự lý do`);
  }
  if (!isConfirmed) {
    missingRequirements.push('tích xác nhận lệnh khóa');
  }

  const handleClose = () => {
    if (isSubmitting) return;
    setReason('');
    setIsConfirmed(false);
    setLockType('soft');
    setSubmitError(null);
    onClose();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const errorMessage = await onSubmit(tenant, lockType, reason.trim());
      if (errorMessage) {
        setSubmitError(errorMessage);
        return;
      }
      setReason('');
      setIsConfirmed(false);
      setLockType('soft');
      setSubmitError(null);
      onClose();
    } catch (err: unknown) {
      const fallback = err instanceof Error ? err.message : 'Không thể áp dụng khóa gian hàng. Vui lòng thử lại.';
      setSubmitError(fallback);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="admin-modal-backdrop"
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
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
            <h2 id={titleId} style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0F172A' }}>
              Khóa cửa hàng
            </h2>
            <div style={{ marginTop: 3, fontSize: 12.5, color: '#64748B' }}>
              {tenant.name} ({tenant.subdomain})
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isSubmitting}
            aria-label="Đóng cửa sổ"
            style={{
              background: 'transparent',
              border: 'none',
              color: '#94A3B8',
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
              padding: 4,
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)}>
          <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Hình thức khóa */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                Hình thức khóa
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setLockType('soft');
                    if (submitError) setSubmitError(null);
                  }}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: lockType === 'soft' ? '1.5px solid #0F766E' : '1px solid #CBD5E1',
                    backgroundColor: lockType === 'soft' ? '#F0FDFA' : '#FFFFFF',
                    textAlign: 'left',
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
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
                  disabled={isSubmitting}
                  onClick={() => {
                    setLockType('hard');
                    if (submitError) setSubmitError(null);
                  }}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: lockType === 'hard' ? '1.5px solid #DC2626' : '1px solid #CBD5E1',
                    backgroundColor: lockType === 'hard' ? '#FEF2F2' : '#FFFFFF',
                    textAlign: 'left',
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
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
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <label htmlFor={reasonInputId} style={{ fontSize: 13, fontWeight: 700, color: '#0F172A' }}>
                  Lý do khóa <span style={{ color: '#DC2626' }}>*</span>
                </label>
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: isReasonValid ? '#0F766E' : isReasonTooShort ? '#DC2626' : '#64748B',
                  }}
                >
                  {isReasonValid
                    ? `${trimmedReasonLength} ký tự (hợp lệ)`
                    : `${trimmedReasonLength}/${MIN_REASON_LENGTH} ký tự tối thiểu`}
                </span>
              </div>
              <textarea
                id={reasonInputId}
                className={isReasonTooShort ? 'admin-modal-textarea-error' : undefined}
                value={reason}
                disabled={isSubmitting}
                onChange={(e) => {
                  setReason(e.target.value);
                  if (submitError) setSubmitError(null);
                }}
                placeholder="Nhập lý do khóa (tối thiểu 10 ký tự)..."
                required
                minLength={MIN_REASON_LENGTH}
                maxLength={500}
                rows={3}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: isReasonTooShort ? '1px solid #DC2626' : '1px solid #CBD5E1',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  resize: 'vertical',
                  boxSizing: 'border-box',
                }}
              />
              {isReasonTooShort && (
                <span style={{ fontSize: 12, color: '#DC2626', fontWeight: 500 }}>
                  Cần nhập thêm {remainingChars} ký tự nữa (tối thiểu {MIN_REASON_LENGTH} ký tự).
                </span>
              )}
            </div>

            {/* Xác nhận thi hành lệnh khóa (nút bo vuông màu header #0F766E) */}
            <div
              role="checkbox"
              aria-checked={isConfirmed}
              aria-disabled={isSubmitting}
              tabIndex={0}
              onClick={() => {
                if (isSubmitting) return;
                setIsConfirmed((prev) => !prev);
                if (submitError) setSubmitError(null);
              }}
              onKeyDown={(e) => {
                if (isSubmitting) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsConfirmed((prev) => !prev);
                  if (submitError) setSubmitError(null);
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
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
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

            {submitError && (
              <div
                role="alert"
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  backgroundColor: '#FEF2F2',
                  border: '1px solid #FECACA',
                  color: '#B91C1C',
                  fontSize: 12.5,
                  fontWeight: 500,
                }}
              >
                {submitError}
              </div>
            )}
          </div>

          {/* Footer - nút bo vuông */}
          <div
            style={{
              padding: '14px 20px',
              borderTop: '1px solid #F1F5F9',
              backgroundColor: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <span style={{ fontSize: 11.5, color: isReasonTooShort ? '#DC2626' : '#64748B' }}>
              {missingRequirements.length > 0 ? `Cần ${missingRequirements.join(' và ')}.` : ''}
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
              <button
                type="button"
                onClick={handleClose}
                disabled={isSubmitting}
                style={{
                  padding: '8px 18px',
                  borderRadius: 8,
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  color: '#334155',
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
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
                {isSubmitting ? 'Đang xử lý...' : 'Lưu'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
