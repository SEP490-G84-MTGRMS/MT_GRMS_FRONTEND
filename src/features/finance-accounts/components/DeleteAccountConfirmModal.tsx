import type { FC } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import type { FinanceAccountItem } from '../api/financeAccountsApi';
import { resolveBankDisplayName } from '../../../utils/vietQrHelper';
import { AccountModalShell } from './AccountModalShell';

interface DeleteAccountConfirmModalProps {
  item: FinanceAccountItem | null;
  saving: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/** Hộp thoại xác nhận xóa tài khoản ngân hàng / két quỹ chưa phát sinh giao dịch */
export const DeleteAccountConfirmModal: FC<DeleteAccountConfirmModalProps> = ({
  item,
  saving,
  onConfirm,
  onClose,
}) => {
  if (!item) return null;

  return (
    <AccountModalShell title="Xác nhận xóa tài khoản / két quỹ" onClose={onClose}>
      <div style={{ padding: '16px 20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p style={{ margin: 0, fontSize: 13.5, color: '#334155', lineHeight: 1.55 }}>
          Bạn có chắc muốn xóa <b>{item.accountName}</b>
          {item.accountType === 'Bank'
            ? ` (${resolveBankDisplayName(item.bankCode, item.bankName)} · ${
                item.accountNumber || item.maskedAccountNumber || ''
              })`
            : ''}{' '}
          không? Tài khoản này chưa phát sinh giao dịch nào.
        </p>

        <div className="fa-confirm-footer">
          <button type="button" className="fa-btn-cancel" onClick={onClose} disabled={saving}>
            Hủy
          </button>
          <button
            type="button"
            className="fa-btn-danger"
            onClick={onConfirm}
            disabled={saving}
          >
            {saving ? <Loader2 className="fa-spin" size={14} /> : <Trash2 size={14} />} Xóa tài khoản
          </button>
        </div>
      </div>
    </AccountModalShell>
  );
};
