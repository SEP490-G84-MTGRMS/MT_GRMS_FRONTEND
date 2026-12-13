import { useEffect, useRef, useState } from 'react';
import type { FC } from 'react';
import { X, XCircle } from 'lucide-react';
import type { InvoiceDTO } from '../../types/inventory.types';
import { posOrderApi, extractPosApiError } from '../../api/posOrderApi';

interface CancelInvoiceModalProps {
  invoice: InvoiceDTO | null;
  isStoreOwner: boolean;
  userRole?: string;
  onClose: () => void;
  onCancelled: (result: { invoiceId: string; resolvedNote: string; reason: string }) => void;
  onError?: (message: string, type?: 'error' | 'warning') => void;
}

const DEFAULT_CANCEL_REASONS = [
  'Khách không chuyển khoản / hủy đơn chờ',
  'Khách đổi ý trả lại hàng',
  'Thu ngân tính nhầm số lượng / mặt hàng',
  'Áp dụng sai chương trình chiết khấu / voucher',
  'Trùng lặp hóa đơn',
  'Lý do khác',
];

/** Modal xác nhận hủy hóa đơn / đơn chờ chuyển khoản — tự kiểm tra quyền, gọi API hủy và trả kết quả về cha. */
export const CancelInvoiceModal: FC<CancelInvoiceModalProps> = ({
  invoice,
  isStoreOwner,
  userRole,
  onClose,
  onCancelled,
  onError,
}) => {
  const [reason, setReason] = useState('Khách đổi ý trả lại hàng');
  const [note, setNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    if (!invoice) return;
    isSubmittingRef.current = false;
    setReason(
      invoice.status === 'PENDING_PAYMENT'
        ? 'Khách không chuyển khoản / hủy đơn chờ'
        : 'Khách đổi ý trả lại hàng'
    );
    setNote('');
    setErrorMsg(null);
    setIsSubmitting(false);
  }, [invoice]);

  if (!invoice) return null;

  const isUnpaidPending = invoice.status === 'PENDING_PAYMENT' || invoice.finalPaidAmount <= 0;

  let confirmButtonLabel = 'Xác Nhận Hủy & Hoàn Tiền';
  if (isSubmitting) {
    confirmButtonLabel = 'Đang hủy...';
  } else if (isUnpaidPending) {
    confirmButtonLabel = 'Xác Nhận Hủy Đơn';
  }

  /** Kiểm tra quyền/đầu vào và gọi API hủy hóa đơn. */
  const handleConfirm = async () => {
    if (isSubmittingRef.current || isSubmitting) return;
    setErrorMsg(null);

    const isPendingTransfer = invoice.status === 'PENDING_PAYMENT';
    if (!isStoreOwner && !isPendingTransfer) {
      const msg =
        'Thu ngân không có quyền hủy hóa đơn đã thanh toán. Vui lòng liên hệ Quản lý hoặc Chủ cửa hàng!';
      onError?.(msg, 'error');
      onClose();
      return;
    }

    if (!reason.trim() || reason.trim().length > 300 || note.trim().length > 500) {
      const msg = 'Lý do hủy bắt buộc, tối đa 300 ký tự; ghi chú tối đa 500 ký tự.';
      setErrorMsg(msg);
      onError?.(msg, 'warning');
      return;
    }

    try {
      isSubmittingRef.current = true;
      setIsSubmitting(true);
      const cancelRes = await posOrderApi.cancelOrder(invoice.orderUuid || invoice.invoiceId, {
        reason,
        note,
        userRole: userRole || 'CASHIER',
      });
      const updatedNoteFromServer = cancelRes?.data?.note ?? cancelRes?.note ?? undefined;
      const fallbackNote = note.trim()
        ? `Đã hủy: ${reason.trim()}. ${note.trim()}`
        : `Đã hủy: ${reason.trim()}`;
      onCancelled({
        invoiceId: invoice.invoiceId,
        resolvedNote: updatedNoteFromServer || fallbackNote,
        reason,
      });
      onClose();
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 403) {
        const msg = extractPosApiError(err, 'Bạn không có quyền hủy hóa đơn này!');
        onError?.(msg, 'error');
        onClose();
        return;
      }
      const msg = extractPosApiError(err, 'Không thể hủy hóa đơn. Vui lòng thử lại.');
      setErrorMsg(msg);
      onError?.(msg, 'error');
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="pos-modal-overlay" onClick={() => !isSubmitting && onClose()}>
      <div
        className="pos-modal-dialog inv-cancel-modal-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pos-modal-header">
          <div className="flex items-center gap-2">
            <XCircle size={18} className="text-red-600" />
            <h2 className="pos-modal-title">
              {isUnpaidPending ? 'Hủy Đơn Chờ Thanh Toán' : 'Hủy Hóa Đơn & Hoàn Tiền Khách'}
            </h2>
          </div>
          <button
            type="button"
            className="pos-modal-close-btn"
            onClick={onClose}
            disabled={isSubmitting}
          >
            <X size={18} />
          </button>
        </div>

        <div className="pos-modal-body flex flex-col gap-3">
          {errorMsg && <div className="inv-cancel-error-banner">{errorMsg}</div>}

          <div className="inv-cancel-summary-box">
            <div className="inv-cancel-summary-row">
              <span>
                Mã hóa đơn: <b className="inv-text-dark">{invoice.invoiceId}</b>
              </span>
              <span className="inv-text-muted">{invoice.createdAt}</span>
            </div>
            <div>
              Khách hàng: <b>{invoice.customerName}</b>{' '}
              {invoice.customerPhone && (
                <span className="inv-text-muted">({invoice.customerPhone})</span>
              )}
            </div>
            <div className="inv-cancel-refund-row">
              <span className="inv-cancel-refund-label">
                {isUnpaidPending ? 'Số tiền đã thu:' : 'Số tiền hoàn lại cho khách:'}
              </span>
              <span className="inv-cancel-refund-amount">
                {invoice.finalPaidAmount.toLocaleString('vi-VN')} đ
              </span>
            </div>
            <div className="inv-cancel-payment-hint">
              Hình thức thanh toán gốc: <b>{invoice.paymentMethodLabel}</b>
              {isUnpaidPending && ' · Chưa phát sinh thanh toán (hoàn tồn kho giữ tạm)'}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Lý do hủy hóa đơn: <span className="text-red-500">*</span>
            </label>
            <select
              className="filter-select w-full"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={isSubmitting}
            >
              {DEFAULT_CANCEL_REASONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Ghi chú giải trình (nếu có):
            </label>
            <input
              type="text"
              className="filter-select w-full"
              placeholder="Nhập lý do chi tiết..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
              disabled={isSubmitting}
            />
          </div>
        </div>

        <div className="pos-modal-footer">
          <button
            type="button"
            className="pos-btn-secondary-pill"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Đóng
          </button>
          <button
            type="button"
            className="pos-btn-danger-pill inv-cancel-confirm-btn"
            onClick={handleConfirm}
            disabled={isSubmitting}
          >
            <XCircle size={14} />
            <span>{confirmButtonLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
