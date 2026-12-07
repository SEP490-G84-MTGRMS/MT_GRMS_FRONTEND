import { useEffect, useState } from 'react';
import type { FC, FormEvent } from 'react';
import { AlertTriangle, Loader2, X, XCircle } from 'lucide-react';
import { formatVnd, type CanonicalGrnStatus } from '../../lib/grnDisplayUtils';

interface GrnCancelModalProps {
  isOpen: boolean;
  grnCode: string;
  status: CanonicalGrnStatus;
  paidAmount?: number;
  isSubmitting: boolean;
  serverError: string | null;
  onClose: () => void;
  onConfirm: (reason: string, refundToCashbook: boolean) => Promise<void> | void;
}

export const GrnCancelModal: FC<GrnCancelModalProps> = ({
  isOpen,
  grnCode,
  status,
  paidAmount = 0,
  isSubmitting,
  serverError,
  onClose,
  onConfirm,
}) => {
  const [reason, setReason] = useState('');
  const [refundToCashbook, setRefundToCashbook] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setRefundToCashbook(false);
      setValidationError(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isCompleted = status === 'COMPLETED';
  const hasPaidAmount = isCompleted && paidAmount > 0;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = reason.trim();
    if (!trimmed) {
      setValidationError('Vui lòng nhập lý do hủy phiếu nhập.');
      return;
    }
    if (trimmed.length > 500) {
      setValidationError('Lý do hủy tối đa 500 ký tự.');
      return;
    }
    setValidationError(null);
    await onConfirm(trimmed, refundToCashbook);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="grn-cancel-modal-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        backgroundColor: 'rgba(15, 23, 42, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 500,
          backgroundColor: '#ffffff',
          borderRadius: 12,
          border: '1px solid #e2e8f0',
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.2)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid #fee2e2',
            backgroundColor: '#fef2f2',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <AlertTriangle size={18} color="#dc2626" />
            <div>
              <h3
                id="grn-cancel-modal-title"
                style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#991b1b' }}
              >
                Xác nhận hủy phiếu nhập hàng
              </h3>
              <div
                style={{
                  fontSize: 12,
                  color: '#b91c1c',
                  fontFamily: "'JetBrains Mono', Consolas, monospace",
                  fontWeight: 600,
                  marginTop: 1,
                }}
              >
                Mã phiếu: {grnCode}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Đóng"
            style={{
              width: 30,
              height: 30,
              borderRadius: 6,
              border: '1px solid #fecaca',
              backgroundColor: '#ffffff',
              color: '#991b1b',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: isSubmitting ? 'not-allowed' : 'pointer',
            }}
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              fontSize: 12.5,
              lineHeight: 1.5,
            }}
          >
            {isCompleted ? (
              <>
                <div style={{ fontWeight: 700, marginBottom: 4 }}>
                  Lưu ý ảnh hưởng khi hủy phiếu đã nhập kho:
                </div>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  <li>
                    <strong>Tồn kho:</strong> Đảo giảm toàn bộ số lượng đã nhập (chỉ hủy được khi các lô hàng chưa xuất bán/điều chuyển).
                  </li>
                  <li>
                    <strong>Giá vốn:</strong> Tính hoàn lại giá vốn bình quân gia quyền của các sản phẩm liên quan.
                  </li>
                  <li>
                    <strong>Công nợ & Sổ quỹ:</strong> Đảo công nợ NCC; chỉ cộng lại tiền vào sổ quỹ nếu bạn xác nhận ghi nhầm thanh toán hoặc NCC đã hoàn đủ.
                  </li>
                </ul>
                <div style={{ marginTop: 6, fontSize: 11.5, color: '#78350f' }}>
                  Nếu hàng đã giao nhận và thanh toán thực tế, nên ưu tiên chức năng <strong>Trả hàng nhập</strong> thay vì hủy chứng từ.
                </div>
              </>
            ) : (
              <div>
                Phiếu nháp <strong>{grnCode}</strong> sẽ chuyển sang trạng thái <strong>Đã hủy</strong> và không thể tiếp tục chỉnh sửa hoặc hoàn tất nhập kho.
              </div>
            )}
          </div>

          {hasPaidAmount && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>
                Xử lý khoản đã thanh toán NCC ({formatVnd(paidAmount)} đ):
              </div>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12, color: '#334155' }}>
                <input
                  type="radio"
                  name="grn-cancel-refund-mode"
                  checked={!refundToCashbook}
                  disabled={isSubmitting}
                  onChange={() => setRefundToCashbook(false)}
                  style={{ marginTop: 2 }}
                />
                <span>
                  <strong>Đã thanh toán thật — NCC chưa hoàn tiền:</strong> Không cộng sổ quỹ; giữ công nợ âm ({formatVnd(-paidAmount)} đ) để NCC hoàn hoặc cấn trừ sau.
                </span>
              </label>
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: 'pointer', fontSize: 12, color: '#334155' }}>
                <input
                  type="radio"
                  name="grn-cancel-refund-mode"
                  checked={refundToCashbook}
                  disabled={isSubmitting}
                  onChange={() => setRefundToCashbook(true)}
                  style={{ marginTop: 2 }}
                />
                <span>
                  <strong>Ghi nhầm thanh toán / NCC đã hoàn đủ tiền:</strong> Đảo/cộng lại +{formatVnd(paidAmount)} đ vào sổ quỹ và đưa công nợ phiếu về 0 đ.
                </span>
              </label>
            </div>
          )}

          <div>
            <label
              htmlFor="grn-cancel-reason"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 12.5,
                fontWeight: 600,
                color: '#0f172a',
                marginBottom: 6,
              }}
            >
              <span>
                Lý do hủy phiếu <span style={{ color: '#dc2626' }}>*</span>
              </span>
              <span style={{ fontSize: 11, fontWeight: 400, color: '#64748b' }}>
                {reason.trim().length}/500
              </span>
            </label>
            <textarea
              id="grn-cancel-reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (validationError) setValidationError(null);
              }}
              disabled={isSubmitting}
              maxLength={500}
              rows={3}
              autoFocus
              placeholder="VD: Nhập sai nhà cung cấp, nhập nhầm đơn giá hoặc trùng phiếu..."
              style={{
                width: '100%',
                padding: '8px 10px',
                borderRadius: 8,
                border: `1px solid ${validationError ? '#dc2626' : '#cbd5e1'}`,
                fontSize: 12.5,
                color: '#0f172a',
                boxSizing: 'border-box',
                outline: 'none',
                resize: 'vertical',
                lineHeight: 1.45,
              }}
            />
            {validationError && (
              <div style={{ marginTop: 4, fontSize: 12, color: '#dc2626', fontWeight: 500 }}>
                {validationError}
              </div>
            )}
          </div>

          {serverError && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                padding: '9px 11px',
                borderRadius: 8,
                backgroundColor: '#fef2f2',
                border: '1px solid #fca5a5',
                color: '#b91c1c',
                fontSize: 12.5,
                lineHeight: 1.45,
              }}
            >
              <XCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{serverError}</span>
            </div>
          )}

          {/* Footer actions */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: 8,
              paddingTop: 6,
              borderTop: '1px solid #f1f5f9',
            }}
          >
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onClose}
              style={{
                height: 36,
                padding: '0 16px',
                borderRadius: 8,
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#334155',
                fontSize: 12.5,
                fontWeight: 600,
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
              }}
            >
              Quay lại
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                height: 36,
                padding: '0 16px',
                borderRadius: 8,
                border: 'none',
                backgroundColor: isSubmitting ? '#f87171' : '#dc2626',
                color: '#ffffff',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              {isSubmitting && <Loader2 size={14} className="animate-spin" />}
              <span>Xác nhận hủy</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
