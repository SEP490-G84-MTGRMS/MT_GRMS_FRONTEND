import type { FC } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { SelectDropdown } from '../../../components/common';
import type { FinanceAccountItem } from '../api/financeAccountsApi';
import { resolveBankDisplayName } from '../../../utils/vietQrHelper';
import { formatAccountMoney } from '../utils/financeAccountHelpers';

interface AccountRowProps {
  item: FinanceAccountItem;
  onEdit?: () => void;
  onDelete?: () => void;
  onToggle: () => void;
  onDeposit?: () => void;
  onSetDefaultVietQr?: () => void;
}

const ACCOUNT_STATUS_OPTIONS = [
  { value: 'active', label: 'Đang hoạt động' },
  { value: 'inactive', label: 'Tạm ngưng' },
] as const;

/**
 * Một dòng dữ liệu trong bảng Tài khoản ngân hàng hoặc Két quỹ.
 */
export const AccountRow: FC<AccountRowProps> = ({
  item,
  onEdit,
  onDelete,
  onToggle,
  onDeposit,
  onSetDefaultVietQr,
}) => {
  const isBank = item.accountType === 'Bank';
  const isSafe = item.accountType === 'Safe';
  const displayBankName = isBank ? resolveBankDisplayName(item.bankCode, item.bankName) : '';
  const displayAccountNumber = item.accountNumber || item.maskedAccountNumber || 'Chưa có STK';

  const bankMetaText = isBank
    ? [
        displayBankName && !item.accountName.toLowerCase().includes(displayBankName.toLowerCase())
          ? displayBankName
          : null,
        displayAccountNumber,
        item.accountHolderName || null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const isStatusDisabled = item.canToggleStatus === false;
  let statusTooltip = 'Đổi trạng thái hoạt động';
  if (isStatusDisabled) {
    statusTooltip = item.toggleStatusBlockedReason || 'Không thể thay đổi trạng thái mục này.';
  } else if (!item.isActive && isSafe) {
    statusTooltip = 'Chuyển sang Đang hoạt động sẽ tự tắt két sắt đang dùng của chi nhánh';
  }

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
          {isBank && item.isDefaultForVietQr && (
            <span className="fa-kind-tag safe" title="Tài khoản ưu tiên nhận VietQR mặc định của chi nhánh">
              Mặc định VietQR
            </span>
          )}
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
        <SelectDropdown
          ariaLabel={`Trạng thái ${item.accountName}`}
          value={item.isActive ? 'active' : 'inactive'}
          options={ACCOUNT_STATUS_OPTIONS}
          compact
          portal
          menuMinWidth={138}
          disabled={isStatusDisabled}
          title={statusTooltip}
          triggerStyle={{
            height: 26,
            padding: '0 8px',
            borderRadius: 6,
            fontSize: 11.5,
            fontWeight: 600,
            backgroundColor: item.isActive ? '#ecfdf5' : '#f1f5f9',
            color: item.isActive ? '#047857' : '#475569',
            border: item.isActive ? '1px solid #a7f3d0' : '1px solid #cbd5e1',
            opacity: isStatusDisabled ? 0.72 : undefined,
            cursor: isStatusDisabled ? 'not-allowed' : undefined,
          }}
          onChange={(nextStatus) => {
            const nextActive = nextStatus === 'active';
            if (nextActive !== item.isActive) {
              onToggle();
            }
          }}
        />
      </td>

      <td className="fa-td-right">
        <span className="fa-money">{formatAccountMoney.format(item.currentBalance)}</span>
      </td>

      <td className="fa-td-right">
        <div className="fa-actions">
          {isBank && item.isActive && Boolean(item.branchId) && !item.isDefaultForVietQr && onSetDefaultVietQr && (
            <button
              type="button"
              className="fa-act-btn"
              onClick={onSetDefaultVietQr}
              title="Đặt làm tài khoản nhận VietQR mặc định cho chi nhánh này"
            >
              Đặt mặc định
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
