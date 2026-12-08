import type { FC } from 'react';
import { Pencil, RefreshCw, Trash2 } from 'lucide-react';
import type { FinanceAccountItem } from '../api/financeAccountsApi';
import { isSepaySupportedBank, resolveBankDisplayName } from '../../../utils/vietQrHelper';
import { formatAccountMoney } from '../utils/financeAccountHelpers';

interface AccountRowProps {
  item: FinanceAccountItem;
  isVerifyingSepay?: boolean;
  onConnect?: () => void;
  onDisconnectSepay?: () => void;
  onResumeSepay?: () => void;
  onVerifySepay?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onToggle: () => void;
  onDeposit?: () => void;
}

type AccountStatusTone = 'ok' | 'manual' | 'err' | 'off';

/** Xác định nhãn và màu trạng thái hiển thị cho từng loại tài khoản / két quỹ. */
function resolveAccountStatus(item: FinanceAccountItem): {
  tone: AccountStatusTone;
  label: string;
} {
  if (item.accountType !== 'Bank') {
    return item.isActive
      ? { tone: 'ok', label: 'Đang hoạt động' }
      : { tone: 'off', label: 'Tạm ngưng' };
  }
  if (item.sepayConnectionStatus === 'Connected') {
    return { tone: 'ok', label: 'SePay tự động' };
  }
  if (item.sepayConnectionStatus === 'Error') {
    return { tone: 'err', label: 'Lỗi SePay' };
  }
  if (item.isActive) {
    return { tone: 'manual', label: 'VietQR thủ công' };
  }
  return { tone: 'off', label: 'Tạm ngưng' };
}

/**
 * Một dòng dữ liệu trong bảng Tài khoản ngân hàng hoặc Két quỹ.
 */
export const AccountRow: FC<AccountRowProps> = ({
  item,
  isVerifyingSepay,
  onConnect,
  onDisconnectSepay,
  onResumeSepay,
  onVerifySepay,
  onEdit,
  onDelete,
  onToggle,
  onDeposit,
}) => {
  const isBank = item.accountType === 'Bank';
  const isSafe = item.accountType === 'Safe';
  const isSepayConnected = item.sepayConnectionStatus === 'Connected';
  const isSepayPaused = item.sepayConnectionStatus === 'Paused';
  const isSepayError = item.sepayConnectionStatus === 'Error';

  // Chỉ cho kết nối mới/kết nối lại khi ngân hàng thuộc danh sách SePay hỗ trợ
  const canConnectSepay =
    isBank && !isSepayConnected && !isSepayPaused && isSepaySupportedBank(item.bankCode);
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

  // Nhãn & chú thích cho nút bật/tắt trạng thái theo đúng loại (ngân hàng vs két quỹ)
  let toggleLabel = 'Tạm ngưng';
  let toggleTitle = isBank ? 'Tạm ngưng tài khoản ngân hàng này' : 'Tạm ngưng két này';
  if (!item.isActive) {
    toggleLabel = isBank ? 'Kích hoạt' : 'Đổi sang két này';
    toggleTitle = isBank
      ? 'Kích hoạt làm tài khoản nhận VietQR chính của chi nhánh'
      : 'Đổi sang két này (két cùng loại đang hoạt động sẽ tự tắt)';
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

        {isBank && isSepayError && (
          <div className="fa-cell-error">
            {item.sepayLastError?.trim() || 'Không kết nối được SePay'}
          </div>
        )}
      </td>

      {isBank && (
        <td>
          <span className="fa-branch-text">{item.branchName || 'Toàn hệ thống'}</span>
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
          {canConnectSepay && onConnect && (
            <button type="button" className="fa-act-btn fa-act-btn--teal" onClick={onConnect}>
              {isSepayError ? 'Kết nối lại SePay' : 'Kết nối SePay'}
            </button>
          )}

          {isBank && isSepayPaused && onResumeSepay && (
            <button
              type="button"
              className="fa-act-btn fa-act-btn--teal"
              onClick={onResumeSepay}
              title="Xác minh lại token với SePay và bật lại chế độ tự động"
            >
              Bật lại SePay
            </button>
          )}

          {isBank && isSepayConnected && onVerifySepay && (
            <button
              type="button"
              className="fa-icon-btn"
              disabled={isVerifyingSepay}
              onClick={onVerifySepay}
              title="Kiểm tra kết nối SePay"
              aria-label="Kiểm tra kết nối SePay"
            >
              <RefreshCw size={13} className={isVerifyingSepay ? 'fa-spin' : ''} />
            </button>
          )}

          {isBank && isSepayConnected && onDisconnectSepay && (
            <button
              type="button"
              className="fa-act-btn"
              onClick={onDisconnectSepay}
              title="Chuyển sang VietQR thủ công (vẫn lưu cấu hình SePay để bật lại)"
            >
              Chuyển thủ công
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
              title="Sửa thông tin"
              aria-label="Sửa"
            >
              <Pencil size={13} />
            </button>
          )}

          {onDelete && (
            <button
              type="button"
              className="fa-icon-btn danger"
              onClick={onDelete}
              title="Xóa mục chưa phát sinh giao dịch"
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
