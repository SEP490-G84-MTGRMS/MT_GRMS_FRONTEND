import { useState, type FC, type FormEvent } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ModalShell } from '../../../../components/common';
import type { EInvoiceDto } from '../../types/householdTax';

interface MarkSubmittedModalProps {
  invoice: EInvoiceDto | null;
  isSaving: boolean;
  onClose: () => void;
  onConfirm: (id: string, invoiceNumber: string | null) => Promise<void>;
}

const MarkSubmittedModalForm: FC<{
  invoice: EInvoiceDto;
  isSaving: boolean;
  onClose: () => void;
  onConfirm: (id: string, invoiceNumber: string | null) => Promise<void>;
}> = ({ invoice, isSaving, onClose, onConfirm }) => {
  const [invoiceNumber, setInvoiceNumber] = useState(invoice.invoiceNumber ?? '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = invoiceNumber.trim();
    if (trimmed && !/^\d{1,8}$/.test(trimmed)) {
      setErrorMsg('Số hóa đơn chỉ được gồm từ 1 đến 8 chữ số (ví dụ: 00000123).');
      return;
    }
    try {
      await onConfirm(invoice.id, trimmed || null);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xác nhận đã nộp.');
    }
  };

  return (
    <ModalShell
      open
      size="sm"
      onClose={onClose}
      titleId="submit-einvoice-title"
      title="Xác nhận đã nộp hóa đơn"
      subtitle={
        <>
          Mã tham chiếu <strong>{invoice.referenceCode}</strong> · Ký hiệu {invoice.invoiceSymbol}
        </>
      }
      isBusy={isSaving}
      onSubmit={(e) => void handleSubmit(e)}
      footer={
        <>
          <button type="button" className="tax-btn tax-btn--secondary" onClick={onClose} disabled={isSaving}>
            Hủy bỏ
          </button>
          <button type="submit" className="tax-btn tax-btn--primary" disabled={isSaving}>
            {isSaving ? 'Đang xác nhận...' : 'Xác nhận đã nộp'}
          </button>
        </>
      }
    >
      {errorMsg && (
        <div className="tax-alert-error" role="alert">
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <div className="tax-info-banner">
        <CheckCircle2 size={16} />
        <span>
          Sau khi xác nhận Đã nộp, hóa đơn sẽ được khóa thông tin người mua. Mọi thay đổi về sau phải lập Hóa đơn điều chỉnh.
        </span>
      </div>

      <div className="tax-field-group">
        <label className="tax-label" htmlFor="submitted-invoice-number">Số hóa đơn cơ quan thuế cấp (nếu có)</label>
        <input
          id="submitted-invoice-number"
          type="text"
          className="tax-input"
          maxLength={8}
          placeholder="Ví dụ: 00000123"
          value={invoiceNumber}
          onChange={(e) => setInvoiceNumber(e.target.value)}
        />
      </div>
    </ModalShell>
  );
};

export const MarkSubmittedModal: FC<MarkSubmittedModalProps> = ({ invoice, isSaving, onClose, onConfirm }) => {
  if (!invoice) return null;
  return <MarkSubmittedModalForm key={invoice.id} invoice={invoice} isSaving={isSaving} onClose={onClose} onConfirm={onConfirm} />;
};
