import { useEffect, useState, type FC, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { ModalShell } from '../../../components/common';
import type { FinanceAccountItem } from '../api/financeAccountsApi';

interface RenameFundModalProps {
  item: FinanceAccountItem | null;
  saving: boolean;
  onSubmit: (id: string, nextName: string) => void;
  onClose: () => void;
}

/**
 * Hộp thoại đổi tên hiển thị cho Két sắt, Két quầy hoặc Tài khoản ngân hàng
 * (cho phép đổi tên bất cứ lúc nào kể cả khi đã phát sinh giao dịch).
 */
export const RenameFundModal: FC<RenameFundModalProps> = ({
  item,
  saving,
  onSubmit,
  onClose,
}) => {
  const [name, setName] = useState('');

  useEffect(() => {
    setName(item?.accountName ?? '');
  }, [item]);

  const trimmed = name.trim();
  const isInvalid = trimmed.length === 0 || trimmed.length > 150;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!item || isInvalid || saving) return;
    onSubmit(item.id, trimmed);
  };

  const modalTitle = item?.accountType === 'Bank' ? 'Đổi tên tài khoản ngân hàng' : 'Đổi tên két quỹ';

  return (
    <ModalShell
      open={Boolean(item)}
      onClose={onClose}
      titleId="fa-rename-modal-title"
      title={modalTitle}
      subtitle={item ? `Chi nhánh: ${item.branchName}` : undefined}
      size="sm"
      isBusy={saving}
      onSubmit={handleSubmit}
      footer={
        <>
          <button
            type="button"
            className="fa-btn-secondary"
            onClick={onClose}
            disabled={saving}
          >
            Hủy
          </button>
          <button
            type="submit"
            className="fa-btn-primary"
            disabled={saving || isInvalid}
          >
            {saving && <Loader2 className="fa-spin" size={15} />}
            <span>Lưu tên mới</span>
          </button>
        </>
      }
    >
      <div className="fa-modal-stack">
        <label className="fa-field">
          <span className="fa-field-label">
            Tên hiển thị <span className="fa-required">*</span>
          </span>
          <input
            type="text"
            className="fa-input"
            required
            maxLength={150}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nhập tên dễ nhận biết trên Sổ quỹ"
          />
          {trimmed.length > 150 && (
            <span className="fa-field-error">Tên hiển thị không được vượt quá 150 ký tự.</span>
          )}
        </label>
        <p className="fa-help-text">
          Việc đổi tên chỉ cập nhật nhãn hiển thị trên Sổ quỹ và màn hình cấu hình, không làm thay
          đổi số dư hay lịch sử giao dịch.
        </p>
      </div>
    </ModalShell>
  );
};
