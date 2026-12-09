import { useState, type FC, type FormEvent } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { ModalShell } from '../../../../components/common';
import { formatMoney } from '../../../../utils/formatters';
import type { TaxRevenueBookRowDto } from '../../types/householdTax';
import { TAX_FIELD_MAX_LENGTHS } from './taxModalConstants';

interface ExcludeOrderModalProps {
  row: TaxRevenueBookRowDto | null;
  isSaving: boolean;
  onClose: () => void;
  onConfirm: (orderId: string, reason: string) => Promise<void>;
}

const ExcludeOrderModalForm: FC<{
  row: TaxRevenueBookRowDto;
  isSaving: boolean;
  onClose: () => void;
  onConfirm: (orderId: string, reason: string) => Promise<void>;
}> = ({ row, isSaving, onClose, onConfirm }) => {
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!reason.trim()) {
      setErrorMsg('Vui lòng nhập rõ lý do loại trừ (ví dụ: Đơn test nội bộ hoặc hủy nhầm).');
      return;
    }
    try {
      await onConfirm(row.sourceId, reason.trim());
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể loại trừ đơn hàng.');
    }
  };

  return (
    <ModalShell
      open
      size="sm"
      onClose={onClose}
      titleId="exclude-order-title"
      title="Loại trừ đơn hàng khỏi sổ thuế"
      subtitle={
        <>
          Chứng từ <strong>{row.documentCode}</strong> · Doanh thu thuần {formatMoney(row.netAmount)}
        </>
      }
      isBusy={isSaving}
      onSubmit={(e) => void handleSubmit(e)}
      footer={
        <>
          <button type="button" className="tax-btn tax-btn--secondary" onClick={onClose} disabled={isSaving}>
            Hủy bỏ
          </button>
          <button type="submit" className="tax-btn tax-btn--danger" disabled={isSaving}>
            {isSaving ? 'Đang xử lý...' : 'Xác nhận loại trừ'}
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
        <Info size={16} />
        <span>
          Đơn hàng bị loại trừ sẽ không cộng vào Doanh thu chịu thuế trên Tờ khai, nhưng vẫn lưu lại dấu vết để đối chiếu khi cần khôi phục.
        </span>
      </div>

      <div className="tax-field-group">
        <label className="tax-label" htmlFor="exclude-reason-input">
          Lý do loại trừ <span className="tax-req">*</span>
        </label>
        <textarea
          id="exclude-reason-input"
          className="tax-textarea"
          rows={3}
          maxLength={TAX_FIELD_MAX_LENGTHS.excludeReason}
          placeholder="Ví dụ: Đơn thử nghiệm máy POS nội bộ ngày khai trương"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </div>
    </ModalShell>
  );
};

export const ExcludeOrderModal: FC<ExcludeOrderModalProps> = ({ row, isSaving, onClose, onConfirm }) => {
  if (!row) return null;
  return <ExcludeOrderModalForm key={row.sourceId} row={row} isSaving={isSaving} onClose={onClose} onConfirm={onConfirm} />;
};
