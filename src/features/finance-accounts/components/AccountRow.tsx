import type { FC } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Banknote,
  Landmark,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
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

/**
 * Một dòng hiển thị Tài khoản ngân hàng, Két sắt hoặc Két quầy kèm trạng thái và nút thao tác nhanh.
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
  const isTill = item.accountType === 'Till';
  const isSepayConnected = item.sepayConnectionStatus === 'Connected';
  const isSepayPaused = item.sepayConnectionStatus === 'Paused';
  const isSepayError = item.sepayConnectionStatus === 'Error';
  const canConnectSepay =
    isBank && !isSepayConnected && !isSepayPaused && isSepaySupportedBank(item.bankCode);
  const displayBankName = isBank ? resolveBankDisplayName(item.bankCode, item.bankName) : '';

  return (
    <article
      className={`fa-row ${isBank ? 'fa-row--bank' : 'fa-row--drawer'} ${
        !item.isActive ? 'fa-row--inactive' : ''
      }`}
    >
      <div className={`fa-icon ${isBank ? 'bank' : isSafe ? 'safe' : 'till'}`}>
        {isBank ? <Landmark /> : isSafe ? <ShieldCheck /> : <Banknote />}
      </div>

      <div className="fa-row-main">
        <div className="fa-row-title">
          <b>{item.accountName}</b>
          {isBank ? (
            <span
              className={`fa-status ${
                isSepayConnected ? 'ok' : isSepayError ? 'err' : item.isActive ? 'manual' : 'wait'
              }`}
            >
              {isSepayConnected
                ? 'SePay tự động'
                : isSepayError
                ? 'Lỗi SePay'
                : item.isActive
                ? 'VietQR thủ công'
                : 'Tạm ngưng'}
            </span>
          ) : item.isActive ? (
            <span className="fa-status-pill-active">Đang hoạt động</span>
          ) : (
            <span className="fa-status-pill-inactive">Tạm ngưng</span>
          )}
        </div>

        {isBank ? (
          <div className="fa-row-meta">
            {!item.accountName.toLowerCase().includes(displayBankName.toLowerCase()) && (
              <span>{displayBankName}</span>
            )}
            <span>{item.maskedAccountNumber ?? 'Chưa có STK'}</span>
            {item.accountHolderName && <span>{item.accountHolderName}</span>}
          </div>
        ) : (
          <div className="fa-account-subtext">
            {isSafe && 'Tiền nộp ca, chốt doanh thu & chi đổi trả/nhập hàng.'}
            {isTill && 'Nhân viên mở ca & thu tiền mặt tại quầy POS.'}
          </div>
        )}

        {isBank && isSepayError && (
          <div
            style={{
              fontSize: 11.5,
              color: '#dc2626',
              marginTop: 3,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <AlertTriangle size={12} />
            <span>Không kết nối được SePay</span>
          </div>
        )}
      </div>

      {isBank && (
        <div className="fa-row-col fa-row-col--branch">
          <span className="fa-row-col-label">Chi nhánh</span>
          <span className="fa-row-col-value" title={item.branchName || 'Toàn hệ thống'}>
            {item.branchName || 'Toàn hệ thống'}
          </span>
        </div>
      )}

      <div className="fa-row-col fa-row-col--balance">
        <span className="fa-row-col-label">Số dư</span>
        <strong className="fa-row-col-amount">{formatAccountMoney.format(item.currentBalance)}</strong>
      </div>

      <div className="fa-row-actions">
        {canConnectSepay && onConnect && (
          <button type="button" className="fa-primary" onClick={onConnect}>
            {isSepayError ? 'Kết nối lại SePay' : 'Kết nối SePay'}
          </button>
        )}

        {isBank && isSepayPaused && onResumeSepay && (
          <button
            type="button"
            className="fa-primary"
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
            title="Kiểm tra nhanh kết nối SePay"
            aria-label="Kiểm tra kết nối SePay"
          >
            <RefreshCw size={13} className={isVerifyingSepay ? 'spin' : ''} />
          </button>
        )}

        {isBank && isSepayConnected && onDisconnectSepay && (
          <button
            type="button"
            className="subtle"
            onClick={onDisconnectSepay}
            title="Chuyển sang VietQR thủ công — cấu hình SePay vẫn được lưu để bật lại bằng 1 click"
          >
            Chuyển thủ công
          </button>
        )}

        {isSafe && item.isActive && onDeposit && (
          <button
            type="button"
            className="subtle"
            onClick={onDeposit}
            title="Mở Sổ Quỹ để lập phiếu nạp thêm tiền/bổ sung vốn vào két sắt"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <ArrowDownToLine size={13} />
            <span>Nạp tiền két</span>
          </button>
        )}

        <button
          type="button"
          className={item.isActive ? 'subtle' : 'fa-btn-switch'}
          onClick={onToggle}
          title={
            item.isActive
              ? isBank
                ? 'Tạm ngưng tài khoản ngân hàng này'
                : 'Tạm ngưng két này'
              : isBank
              ? 'Kích hoạt tài khoản này làm tài khoản nhận VietQR chính của chi nhánh (tài khoản Bank khác cùng chi nhánh sẽ tự tắt)'
              : 'Bấm để đổi sang két này (két cùng loại đang hoạt động sẽ tự động tắt)'
          }
        >
          {item.isActive ? 'Tạm ngưng' : isBank ? 'Kích hoạt' : 'Đổi sang két này'}
        </button>

        {onEdit && (
          <button
            type="button"
            className="fa-icon-btn"
            onClick={onEdit}
            title="Sửa thông tin tài khoản / két quỹ"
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
            title="Xóa tài khoản/két quỹ chưa phát sinh giao dịch"
            aria-label="Xóa"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>
    </article>
  );
};
