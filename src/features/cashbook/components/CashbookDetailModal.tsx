import { useState, useEffect } from 'react';
import type { FC, FormEvent } from 'react';
import { X, RotateCcw, AlertCircle } from 'lucide-react';
import type { LedgerTransaction } from '../types/cashbook.types';
import { formatVnd, resolveTaxTreatmentMeta, extractCashbookErrorMessage } from '../utils/cashbookFormatters';
import { useCashbookSubmissionKey } from '../hooks/useCashbookSubmissionKey';
import './receipt-voucher.css';

interface CashbookDetailModalProps {
  transaction: LedgerTransaction | null;
  onClose: () => void;
  onVoidTransaction: (tx: LedgerTransaction, reason: string, idempotencyKey?: string) => Promise<void>;
}

/**
 * Hộp thoại xem chi tiết một phiếu thu/chi Sổ quỹ,
 * cho phép tạo bút toán đảo (hủy phiếu thủ công theo quy tắc sổ bất biến).
 */
export const CashbookDetailModal: FC<CashbookDetailModalProps> = ({
  transaction,
  onClose,
  onVoidTransaction,
}) => {
  const [showVoidForm, setShowVoidForm] = useState(false);
  const [showNonVoidHint, setShowNonVoidHint] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const getSubmissionKey = useCashbookSubmissionKey(Boolean(transaction) && showVoidForm);

  useEffect(() => {
    setShowVoidForm(false);
    setShowNonVoidHint(false);
    setVoidReason('');
    setErrorMsg('');
  }, [transaction?.id]);

  if (!transaction) return null;

  const canVoid =
    transaction.sourceType === 'MANUAL' &&
    !transaction.isVoided &&
    !transaction.isCompensating;

  const isReceipt =
    transaction.transactionType === 'RECEIPT' ||
    (transaction.transactionType === 'ADJUSTMENT' && transaction.amount >= 0);

  const handleConfirmVoid = async (e: FormEvent) => {
    e.preventDefault();
    if (!voidReason.trim()) {
      setErrorMsg('Vui lòng nhập lý do đảo bút toán.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      const trimmedReason = voidReason.trim();
      const idempotencyKey = getSubmissionKey({
        transactionId: transaction.id,
        reason: trimmedReason,
      });
      await onVoidTransaction(transaction, trimmedReason, idempotencyKey);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(extractCashbookErrorMessage(err, 'Không thể tạo bút toán đảo.'));
    } finally {
      setSubmitting(false);
    }
  };

  const taxMeta = resolveTaxTreatmentMeta(transaction);

  const statusHint = transaction.isVoided
    ? {
        variant: 'danger' as const,
        label: 'Lưu ý phiếu đã đảo sổ',
        message:
          'Phiếu gốc này đã được đảo sổ bằng một bút toán bù trừ ngược chiều (số dư quỹ đã hoàn lại).',
      }
    : transaction.isCompensating
    ? {
        variant: 'warning' as const,
        label: 'Lưu ý bút toán đảo',
        message:
          'Đây là bút toán đảo ngược chiều dùng để bù trừ cho phiếu gốc theo nguyên tắc sổ quỹ bất biến.',
      }
    : !canVoid
    ? {
        variant: 'info' as const,
        label: 'Lưu ý về đảo bút toán',
        message:
          'Giao dịch phát sinh tự động hoặc chuyển quỹ nội bộ không đảo trực tiếp tại Sổ quỹ. Chỉ phiếu thu/chi lập thủ công mới hỗ trợ Đảo bút toán.',
      }
    : null;

  return (
    <div className="kv-modal-backdrop" role="dialog" aria-modal="true">
      <div className="kv-modal-dialog kv-detail-dialog">
        <div className="kv-detail-header">
          <h2 className="kv-detail-title">
            Chi tiết giao dịch {transaction.transactionCode}
          </h2>
          <button
            type="button"
            className="kv-detail-close"
            onClick={onClose}
            aria-label="Đóng chi tiết"
          >
            <X size={18} />
          </button>
        </div>

        <div className="kv-detail-body">
          {errorMsg && (
            <div className="kv-alert kv-alert--error" role="alert">
              {errorMsg}
            </div>
          )}

          <div className="kv-detail-rows">
            <div className="kv-detail-row">
              <div className="kv-detail-label">Thời gian</div>
              <div className="kv-detail-value">
                {new Date(transaction.createdAt).toLocaleString('vi-VN')}
              </div>
            </div>

            <div className="kv-detail-row">
              <div className="kv-detail-label">Số tiền</div>
              <div
                className={`kv-detail-value kv-detail-value--amount ${
                  isReceipt ? 'is-receipt' : 'is-payment'
                }`}
              >
                {isReceipt ? '+' : '-'}
                {formatVnd(Math.abs(transaction.amount))}
              </div>
            </div>

            <div className="kv-detail-row">
              <div className="kv-detail-label">Số dư sau giao dịch</div>
              <div className="kv-detail-value kv-detail-value--mono">
                {formatVnd(transaction.balanceAfter)}
              </div>
            </div>

            <div className="kv-detail-row">
              <div className="kv-detail-label">Tài khoản quỹ</div>
              <div className="kv-detail-value">{transaction.accountName}</div>
            </div>

            <div className="kv-detail-row">
              <div className="kv-detail-label">Loại thu/chi</div>
              <div className="kv-detail-value">{transaction.category}</div>
            </div>

            <div className="kv-detail-row">
              <div className="kv-detail-label">Người nộp / nhận</div>
              <div className="kv-detail-value">{transaction.counterpartyName || '—'}</div>
            </div>

            <div className="kv-detail-row">
              <div className="kv-detail-label">Người lập phiếu</div>
              <div className="kv-detail-value">{transaction.createdBy || '—'}</div>
            </div>

            <div className="kv-detail-row">
              <div className="kv-detail-label">Xử lý thuế HKD</div>
              <div className="kv-detail-value">
                <span
                  className={`kv-detail-chip ${
                    taxMeta.isCountedInTax ? 'kv-detail-chip--teal' : 'kv-detail-chip--neutral'
                  }`}
                >
                  {taxMeta.detailLabel}
                </span>
              </div>
            </div>

            {transaction.referenceDocId && (
              <div className="kv-detail-row">
                <div className="kv-detail-label">Mã đối chiếu / Hóa đơn</div>
                <div className="kv-detail-value kv-detail-value--mono">
                  {transaction.referenceDocId}
                </div>
              </div>
            )}

            <div className="kv-detail-row kv-detail-row--multiline">
              <div className="kv-detail-label">Nội dung / Diễn giải</div>
              <div className="kv-detail-value kv-detail-value--textarea">
                {transaction.description || '—'}
              </div>
            </div>
          </div>

          {showVoidForm && (
            <form onSubmit={handleConfirmVoid} className="kv-void-form">
              <label className="kv-label" htmlFor="kv-void-reason">
                Lý do đảo bút toán (giữ nguyên phiếu gốc và tạo 1 bút toán đảo ngược chiều để hoàn số dư)
              </label>
              <input
                id="kv-void-reason"
                type="text"
                maxLength={400}
                className="kv-input"
                placeholder="VD: Nhập nhầm số tiền hoặc sai tài khoản..."
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                autoFocus
              />
              <div className="kv-void-form-actions">
                <button
                  type="button"
                  className="kv-pill-btn kv-pill-btn--secondary"
                  onClick={() => setShowVoidForm(false)}
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  className="kv-pill-btn kv-pill-btn--danger"
                  disabled={submitting}
                >
                  {submitting ? 'Đang xử lý...' : 'Xác nhận đảo bút toán'}
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="kv-detail-footer">
          {!showVoidForm && statusHint && (
            <div
              className={`kv-void-hint${showNonVoidHint ? ' is-open' : ''}`}
              onMouseLeave={() => setShowNonVoidHint(false)}
            >
              <button
                type="button"
                className={`kv-void-hint-btn kv-void-hint-btn--${statusHint.variant}`}
                aria-label={statusHint.label}
                aria-expanded={showNonVoidHint}
                onClick={() => setShowNonVoidHint((prev) => !prev)}
              >
                <AlertCircle size={17} aria-hidden="true" />
              </button>
              <div className="kv-void-hint-popover" role="tooltip">
                {statusHint.message}
              </div>
            </div>
          )}
          {!showVoidForm && (
            <button
              type="button"
              className="kv-pill-btn kv-pill-btn--danger"
              disabled={!canVoid}
              title={
                canVoid
                  ? 'Tạo bút toán đảo ngược chiều để hoàn lại số dư quỹ'
                  : statusHint?.message
              }
              onClick={() => setShowVoidForm(true)}
            >
              <RotateCcw size={15} />
              <span>Đảo bút toán</span>
            </button>
          )}
          <button
            type="button"
            className="kv-pill-btn kv-pill-btn--primary"
            onClick={onClose}
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
