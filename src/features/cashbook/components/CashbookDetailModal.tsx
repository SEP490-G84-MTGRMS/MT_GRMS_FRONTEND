import { useState, useEffect } from 'react';
import type { FC, FormEvent } from 'react';
import { X, Printer, RotateCcw } from 'lucide-react';
import type { LedgerTransaction } from '../types/cashbook.types';
import { formatVnd, resolveTaxTreatmentMeta, extractCashbookErrorMessage } from '../utils/cashbookFormatters';
import './receipt-voucher.css';

interface CashbookDetailModalProps {
  transaction: LedgerTransaction | null;
  onClose: () => void;
  onPrint: (tx: LedgerTransaction) => void;
  onVoidTransaction: (tx: LedgerTransaction, reason: string) => Promise<void>;
}

/**
 * Hộp thoại xem chi tiết một phiếu thu/chi Sổ quỹ, cho phép in lại phiếu
 * hoặc tạo bút toán đảo (hủy phiếu thủ công theo quy tắc sổ bất biến).
 */
export const CashbookDetailModal: FC<CashbookDetailModalProps> = ({
  transaction,
  onClose,
  onPrint,
  onVoidTransaction,
}) => {
  const [showVoidForm, setShowVoidForm] = useState(false);
  const [voidReason, setVoidReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setShowVoidForm(false);
    setVoidReason('');
    setErrorMsg('');
  }, [transaction?.id]);

  if (!transaction) return null;

  const canVoid =
    transaction.sourceType === 'MANUAL' &&
    !transaction.isVoided &&
    !transaction.isCompensating;

  const handleConfirmVoid = async (e: FormEvent) => {
    e.preventDefault();
    if (!voidReason.trim()) {
      setErrorMsg('Vui lòng nhập lý do đảo bút toán.');
      return;
    }
    setSubmitting(true);
    setErrorMsg('');
    try {
      await onVoidTransaction(transaction, voidReason.trim());
      onClose();
    } catch (err: unknown) {
      setErrorMsg(extractCashbookErrorMessage(err, 'Không thể tạo bút toán đảo.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="kv-modal-backdrop" role="dialog" aria-modal="true">
      <div className="kv-modal-dialog kv-modal-dialog--sm">
        <div className="kv-modal-header">
          <h2 className="kv-modal-title">
            Chi tiết giao dịch {transaction.transactionCode}
          </h2>
          <button
            type="button"
            className="kv-modal-close"
            onClick={onClose}
            aria-label="Đóng chi tiết"
          >
            <X size={18} />
          </button>
        </div>

        <div className="kv-modal-body">
          {transaction.isVoided && (
            <div className="kv-alert kv-alert--error" role="status">
              Phiếu gốc này đã được đảo sổ bằng một bút toán bù trừ ngược chiều (số dư quỹ đã hoàn lại).
            </div>
          )}

          {!transaction.isVoided && transaction.isCompensating && (
            <div className="kv-alert kv-alert--warning" role="status">
              Đây là bút toán đảo ngược chiều dùng để bù trừ cho phiếu gốc theo nguyên tắc sổ quỹ bất biến.
            </div>
          )}

          {!canVoid && !transaction.isVoided && !transaction.isCompensating && (
            <div className="kv-alert kv-alert--info" role="note">
              Bút toán tự động / chuyển quỹ nội bộ ({transaction.sourceType}) không đảo trực tiếp tại Sổ quỹ. Chỉ phiếu thu/chi lập thủ công mới hỗ trợ Đảo bút toán.
            </div>
          )}

          {errorMsg && (
            <div className="kv-alert kv-alert--error" role="alert">
              {errorMsg}
            </div>
          )}

          <div className="kv-form-grid">
            <div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Thời gian</div>
              <div style={{ fontWeight: 600 }}>
                {new Date(transaction.createdAt).toLocaleString('vi-VN')}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Số tiền</div>
              <div style={{ fontWeight: 700, fontSize: 16, color: '#0f766e' }}>
                {transaction.transactionType === 'RECEIPT' ? '+' : '-'}
                {formatVnd(Math.abs(transaction.amount))}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Tài khoản quỹ</div>
              <div style={{ fontWeight: 600 }}>{transaction.accountName}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Loại thu/chi</div>
              <div style={{ fontWeight: 600 }}>{transaction.category}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Người nộp / nhận</div>
              <div style={{ fontWeight: 600 }}>{transaction.counterpartyName || '—'}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Số dư sau giao dịch</div>
              <div style={{ fontWeight: 600 }}>
                {formatVnd(transaction.balanceAfter)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Người lập phiếu</div>
              <div style={{ fontWeight: 600 }}>{transaction.createdBy || 'Hệ thống'}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: '#64748b' }}>Xử lý thuế HKD</div>
              <div style={{ fontWeight: 600 }}>{resolveTaxTreatmentMeta(transaction).detailLabel}</div>
            </div>
            <div className="kv-field--full">
              <div style={{ fontSize: 12, color: '#64748b' }}>Nội dung / Diễn giải</div>
              <div>{transaction.description || '—'}</div>
            </div>
            {transaction.referenceDocId && (
              <div className="kv-field--full">
                <div style={{ fontSize: 12, color: '#64748b' }}>Mã đối chiếu / Hóa đơn</div>
                <div>{transaction.referenceDocId}</div>
              </div>
            )}
          </div>

          {showVoidForm && (
            <form
              onSubmit={handleConfirmVoid}
              style={{
                padding: 12,
                borderRadius: 8,
                background: '#fef2f2',
                border: '1px solid #fecaca',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <label className="kv-label" htmlFor="kv-void-reason">
                Lý do đảo bút toán (giữ nguyên phiếu gốc và tạo 1 bút toán đảo ngược chiều để hoàn số dư)
              </label>
              <input
                id="kv-void-reason"
                type="text"
                className="kv-input"
                placeholder="VD: Nhập nhầm số tiền hoặc sai tài khoản..."
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                autoFocus
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  type="button"
                  className="kv-btn kv-btn--secondary"
                  onClick={() => setShowVoidForm(false)}
                >
                  Quay lại
                </button>
                <button type="submit" className="kv-btn kv-btn--danger" disabled={submitting}>
                  {submitting ? 'Đang xử lý...' : 'Xác nhận đảo bút toán'}
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="kv-modal-footer">
          <button
            type="button"
            className="kv-btn kv-btn--secondary"
            onClick={() => {
              onClose();
              onPrint(transaction);
            }}
          >
            <Printer size={15} />
            <span>In phiếu</span>
          </button>
          {!showVoidForm && (
            <button
              type="button"
              className="kv-btn kv-btn--danger"
              disabled={!canVoid}
              title={
                canVoid
                  ? 'Tạo bút toán đảo ngược chiều để hoàn lại số dư quỹ'
                  : transaction.isVoided
                  ? 'Phiếu gốc này đã được đảo sổ trước đó'
                  : transaction.isCompensating
                  ? 'Không thể đảo bút toán bù trừ'
                  : 'Chỉ phiếu thu/chi lập thủ công mới đảo trực tiếp tại Sổ quỹ'
              }
              onClick={() => setShowVoidForm(true)}
            >
              <RotateCcw size={15} />
              <span>Đảo bút toán</span>
            </button>
          )}
          <button type="button" className="kv-btn kv-btn--primary" onClick={onClose}>
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
