import type { FC } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { FinanceAccountItem } from '../api/financeAccountsApi';
import { resolveBankDisplayName } from '../../../utils/vietQrHelper';
import { formatAccountMoney } from '../utils/financeAccountHelpers';

interface AccountRowProps {
  item: FinanceAccountItem;
  onEdit?: () => void;
  onDelete?: () => void;
  onToggle: () => void;
  onSetDefaultQr?: () => void;
  onDeposit?: () => void;
}

type AccountStatusTone = 'ok' | 'manual' | 'off';

/** Xác định nhãn và màu trạng thái hiển thị cho từng loại tài khoản / két quỹ. */
function resolveAccountStatus(item: FinanceAccountItem): {
  tone: AccountStatusTone;
  label: string;
} {
  if (!item.isActive) {
    return { tone: 'off', label: 'Tạm ngưng' };
  }
  if (item.accountType === 'Bank' && item.branchId && item.isDefaultForVietQr) {
    return { tone: 'manual', label: 'Đang nhận QR' };
  }
  return { tone: 'ok', label: 'Đang hoạt động' };
}

/**
 * Một dòng dữ liệu trong bảng Tài khoản ngân hàng hoặc Két quỹ.
 */
export const AccountRow: FC<AccountRowProps> = ({
  item,
  onEdit,
  onDelete,
  onToggle,
  onSetDefaultQr,
  onDeposit,
}) => {
  const isBank = item.accountType === 'Bank';
  const isSafe = item.accountType === 'Safe';
  const displayBankName = isBank ? resolveBankDisplayName(item.bankCode, item.bankName) : '';

  const bankMetaText = isBank
    ? [
      displayBankName && !item.accountName.toLowerCase().includes(displayBankName.toLowerCase())
        ? displayBankName
        : null,
      item.maskedAccountNumber ?? 'Chưa có STK',
      item.accountHolderName || null,
    ]
      .filter(Boolean)
      .join(' · ')
    : '';

  const { tone: statusTone, label: statusLabel } = resolveAccountStatus(item);

  // Nhãn & chú thích cho nút bật/tắt trạng thái theo đúng loại (ngân hàng, két sắt 1:1 vs két quầy 1..N)
  let toggleLabel = 'Tạm ngưng';
  let toggleTitle = isBank ? 'Tạm ngưng tài khoản ngân hàng này' : 'Tạm ngưng két này';
  if (!item.isActive) {
    if (isSafe) {
      toggleLabel = 'Đổi sang két này';
      toggleTitle = 'Đổi sang két sắt này (két sắt đang hoạt động sẽ tự tắt)';
    } else {
      toggleLabel = 'Kích hoạt';
      toggleTitle = isBank
        ? 'Kích hoạt lại tài khoản ngân hàng này'
        : 'Kích hoạt lại két quầy này để mở ca bán hàng';
    }
  }

  const canPickAsDefaultQr =
    isBank && item.isActive && Boolean(item.branchId) && !item.isDefaultForVietQr && Boolean(onSetDefaultQr);

  return (
    <tr className={!item.isActive ? 'fa-tr--inactive' : undefined}>
      <td>
        <div className="fa-cell-primary">
          {!isBank && (
            <span className={`fa-kind-tag ${isSafe ? 'safe' : 'till'}`}>
              {isSafe ? 'Két sắt' : 'Két quầy'}
            </span>
          )}
          <span className="fa-account-name">{item.accountName}</span>
        </div>

        {isBank ? (
          <div className="fa-cell-sub">{bankMetaText}</div>
        ) : (
          <div className="fa-cell-sub">
            {isSafe
              ? 'Tiền nộp ca, chốt doanh thu và chi nhập hàng'
              : 'Mở ca và thu tiền mặt tại quầy POS'}
          </div>
        )}
      </td>

      {isBank && (
        <td>
          <span className="fa-branch-text">{item.branchName || 'Toàn cửa hàng'}</span>
        </td>
      )}

      <td>
        <span className={`fa-badge fa-badge--${statusTone}`}>{statusLabel}</span>
      </td>

      <td className="fa-td-right">
        <span className="fa-money">{formatAccountMoney.format(item.currentBalance)}</span>
      </td>

      <td className="fa-td-right">
        <div className="fa-actions">
          {canPickAsDefaultQr && onSetDefaultQr && (
            <button
              type="button"
              className="fa-act-btn fa-act-btn--activate"
              onClick={onSetDefaultQr}
              title="Đặt làm tài khoản mặc định nhận VietQR tại POS cho chi nhánh này"
            >
              Chọn nhận QR
            </button>
          )}

          {isSafe && item.isActive && onDeposit && (
            <button
              type="button"
              className="fa-act-btn"
              onClick={onDeposit}
              title="Mở Sổ Quỹ để lập phiếu nạp tiền vào két sắt"
            >
              Nạp tiền két
            </button>
          )}

          <button
            type="button"
            className={`fa-act-btn ${!item.isActive ? 'fa-act-btn--activate' : ''}`}
            disabled={item.canToggleStatus === false}
            onClick={onToggle}
            title={
              item.canToggleStatus === false
                ? item.toggleStatusBlockedReason || 'Không thể thay đổi trạng thái mục này.'
                : toggleTitle
            }
          >
            {toggleLabel}
          </button>

          {onEdit && (
            <button
              type="button"
              className="fa-icon-btn"
              onClick={onEdit}
              title={item.canEditIdentity === false ? 'Đổi tên nhận diện' : 'Sửa thông tin'}
              aria-label={item.canEditIdentity === false ? 'Đổi tên nhận diện' : 'Sửa'}
            >
              <Pencil size={13} />
            </button>
          )}

          {onDelete && (
            <button
              type="button"
              className="fa-icon-btn danger"
              onClick={onDelete}
              title="Xóa"
              aria-label="Xóa"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </td>
    </tr>
  );
};
