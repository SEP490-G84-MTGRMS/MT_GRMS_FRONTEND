import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { ModalShell } from '../../../components/common';

interface CancelTransferModalProps {
  isOpen: boolean;
  transferCode: string;
  onClose: () => void;
  onConfirmCancel: (reason: string) => void;
}

const CancelTransferModalForm: React.FC<{
  transferCode: string;
  onClose: () => void;
  onConfirmCancel: (reason: string) => void;
}> = ({ transferCode, onClose, onConfirmCancel }) => {
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErrorMsg('Vui lòng nhập lý do hủy phiếu chuyển hàng.');
      return;
    }
    onConfirmCancel(reason.trim());
    onClose();
  };

  return (
    <ModalShell
      open={true}
      onClose={onClose}
      titleId="cancel-transfer-modal-title"
      size="sm"
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <AlertTriangle size={18} color="#dc2626" />
          Hủy phiếu chuyển hàng
        </span>
      }
      onSubmit={handleSubmit}
      footer={
        <>
          <button type="button" className="trf-btn trf-btn--secondary" onClick={onClose}>
            Bỏ qua
          </button>
          <button type="submit" className="trf-btn trf-btn--danger">
            Đồng ý hủy phiếu
          </button>
        </>
      }
    >
      <p style={{ margin: 0, fontSize: 13.5, color: '#334155' }}>
        Xác nhận hủy phiếu <b>{transferCode}</b>?
      </p>

      <div>
        <label style={{ display: 'block', marginBottom: 6, fontSize: 13, fontWeight: 600, color: '#475569' }}>
          Lý do hủy phiếu <span style={{ color: '#ef4444' }}>*</span>
        </label>
        <textarea
          className="filter-input"
          rows={3}
          style={{ width: '100%', borderRadius: 6, boxSizing: 'border-box' }}
          placeholder="Nhập lý do hủy phiếu (VD: điều phối nhầm kho, đổi kế hoạch...)"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setErrorMsg('');
          }}
          required
        />
        {errorMsg && (
          <div style={{ color: '#dc2626', fontSize: 12, marginTop: 4 }}>
            {errorMsg}
          </div>
        )}
      </div>
    </ModalShell>
  );
};

export const CancelTransferModal: React.FC<CancelTransferModalProps> = ({
  isOpen,
  transferCode,
  onClose,
  onConfirmCancel,
}) => {
  if (!isOpen) return null;
  return (
    <CancelTransferModalForm
      transferCode={transferCode}
      onClose={onClose}
      onConfirmCancel={onConfirmCancel}
    />
  );
};
