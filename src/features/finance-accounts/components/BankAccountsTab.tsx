import type { FC } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  Globe,
  Landmark,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  WalletCards,
} from 'lucide-react';
import type { FinanceAccountItem } from '../api/financeAccountsApi';
import { isSepaySupportedBank, resolveBankDisplayName } from '../../../utils/vietQrHelper';
import {
  formatAccountMoney,
  resolveBankStatusBadge,
} from '../utils/financeAccountHelpers';

interface BankAccountsTabProps {
  activeBranchLabel: string;
  onlyActiveFilter: boolean;
  displayBanks: FinanceAccountItem[];
  busyAccountId: string | null;
  onChangeOnlyActive: (checked: boolean) => void;
  onOpenCreate: () => void;
  onOpenEdit: (item: FinanceAccountItem) => void;
  onOpenRename: (item: FinanceAccountItem) => void;
  onRequestDelete: (item: FinanceAccountItem) => void;
  onToggleStatus: (item: FinanceAccountItem) => void;
  onConnectSepay: (item: FinanceAccountItem) => void;
  onDisconnectSepay: (item: FinanceAccountItem) => void;
  onResumeSepay: (item: FinanceAccountItem) => void;
  onVerifySepay: (item: FinanceAccountItem) => void;
  onOpenGuideModal: () => void;
}

/**
 * Tab quản lý danh sách Tài khoản ngân hàng (hỗ trợ cả tài khoản gắn chi nhánh VietQR/SePay
 * và tài khoản dùng chung toàn cửa hàng cho Sổ quỹ / Thuế).
 */
export const BankAccountsTab: FC<BankAccountsTabProps> = ({
  activeBranchLabel,
  onlyActiveFilter,
  displayBanks,
  busyAccountId,
  onChangeOnlyActive,
  onOpenCreate,
  onOpenEdit,
  onOpenRename,
  onRequestDelete,
  onToggleStatus,
  onConnectSepay,
  onDisconnectSepay,
  onResumeSepay,
  onVerifySepay,
  onOpenGuideModal,
}) => {
  return (
    <div className="fa-layout">
      <section className="fa-card">
        <header className="fa-card-header">
          <div>
            <h2>Tài khoản ngân hàng ({displayBanks.length})</h2>
            <p>
              Mỗi chi nhánh sử dụng tối đa 01 tài khoản nhận VietQR/SePay; có thể thêm tài khoản
              dùng chung toàn cửa hàng cho Sổ quỹ.
            </p>
          </div>
          <button type="button" className="fa-btn-secondary" onClick={onOpenCreate}>
            <Plus size={15} /> Thêm tài khoản
          </button>
        </header>

        <div className="fa-inline-filter">
          <span className="fa-active-branch-pill">
            <Building2 size={13} />
            <span>{activeBranchLabel}</span>
          </span>
          <label className="fa-inline-filter-check">
            <input
              type="checkbox"
              checked={onlyActiveFilter}
              onChange={(e) => onChangeOnlyActive(e.target.checked)}
            />
            <span>Chỉ hiện đang hoạt động</span>
          </label>
        </div>

        {displayBanks.length === 0 ? (
          <div className="fa-empty">
            <WalletCards size={26} />
            <b>Chưa có tài khoản ngân hàng phù hợp</b>
            <span>
              {onlyActiveFilter
                ? 'Thử bỏ lọc để xem cả các tài khoản đang tạm ngưng.'
                : 'Thêm tài khoản ngân hàng đầu tiên để nhận VietQR hoặc giao dịch trên Sổ quỹ.'}
            </span>
          </div>
        ) : (
          <div className="fa-list fa-list--scrollable">
            {displayBanks.map((item) => {
              const badge = resolveBankStatusBadge(item);
              const isBusy = busyAccountId === item.id;
              const isShared = item.scope === 'Shared' || !item.branchId;
              const isSepayConnected = item.sepayConnectionStatus === 'Connected';
              const isSepayPaused = item.sepayConnectionStatus === 'Paused';
              const isSepayError = item.sepayConnectionStatus === 'Error';
              const canConnectSepay =
                !isShared &&
                !isSepayConnected &&
                !isSepayPaused &&
                isSepaySupportedBank(item.bankCode);
              const displayBankName = resolveBankDisplayName(item.bankCode, item.bankName);
              const toggleDisabled = isBusy || (item.isActive && !item.canToggleStatus);
              let toggleTitle = 'Kích hoạt tài khoản ngân hàng này';
              if (item.isActive && item.toggleStatusBlockedReason) {
                toggleTitle = item.toggleStatusBlockedReason;
              } else if (item.isActive) {
                toggleTitle = 'Tạm ngưng tài khoản ngân hàng này';
              }

              return (
                <article
                  key={item.id}
                  className={`fa-row fa-row--bank ${!item.isActive ? 'fa-row--inactive' : ''}`}
                >
                  <div className="fa-icon bank">
                    <Landmark />
                  </div>

                  <div className="fa-row-main">
                    <div className="fa-row-title">
                      <b>{item.accountName}</b>
                      <span className={`fa-status ${badge.tone}`}>{badge.label}</span>
                    </div>

                    <div className="fa-row-meta">
                      {!item.accountName.toLowerCase().includes(displayBankName.toLowerCase()) && (
                        <span>{displayBankName}</span>
                      )}
                      <span>{item.maskedAccountNumber ?? '—'}</span>
                      {item.accountHolderName && <span>{item.accountHolderName}</span>}
                    </div>

                    {isSepayError && (
                      <div className="fa-row-error">
                        <AlertTriangle size={12} />
                        <span>{item.sepayLastError || 'Không kết nối được SePay'}</span>
                      </div>
                    )}
                  </div>

                  <div className="fa-row-col">
                    <span className="fa-row-col-label">Phạm vi</span>
                    <span className="fa-row-col-value" title={item.branchName}>
                      {isShared ? (
                        <span className="fa-scope-chip">
                          <Globe size={12} /> Toàn cửa hàng
                        </span>
                      ) : (
                        item.branchName
                      )}
                    </span>
                  </div>

                  <div className="fa-row-col fa-row-col--balance">
                    <span className="fa-row-col-label">Số dư</span>
                    <strong className="fa-row-col-amount">
                      {formatAccountMoney.format(item.currentBalance)}
                    </strong>
                  </div>

                  <div className="fa-row-actions">
                    {canConnectSepay && (
                      <button
                        type="button"
                        className="fa-btn-primary fa-btn-sm"
                        disabled={isBusy}
                        onClick={() => onConnectSepay(item)}
                      >
                        {isSepayError ? 'Kết nối lại SePay' : 'Kết nối SePay'}
                      </button>
                    )}

                    {!isShared && isSepayPaused && (
                      <button
                        type="button"
                        className="fa-btn-primary fa-btn-sm"
                        disabled={isBusy}
                        onClick={() => onResumeSepay(item)}
                        title="Xác minh lại mã kết nối và bật lại chế độ SePay tự động"
                      >
                        Bật lại SePay
                      </button>
                    )}

                    {!isShared && isSepayConnected && (
                      <>
                        <button
                          type="button"
                          className="fa-icon-btn"
                          disabled={isBusy}
                          onClick={() => onVerifySepay(item)}
                          title="Kiểm tra nhanh kết nối SePay"
                          aria-label="Kiểm tra kết nối SePay"
                        >
                          <RefreshCw size={13} className={isBusy ? 'fa-spin' : ''} />
                        </button>
                        <button
                          type="button"
                          className="fa-btn-secondary fa-btn-sm"
                          disabled={isBusy}
                          onClick={() => onDisconnectSepay(item)}
                          title="Chuyển sang VietQR thủ công — cấu hình SePay vẫn được lưu để bật lại"
                        >
                          Chuyển thủ công
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      className={item.isActive ? 'fa-btn-secondary fa-btn-sm' : 'fa-btn-switch'}
                      disabled={toggleDisabled}
                      onClick={() => onToggleStatus(item)}
                      title={toggleTitle}
                    >
                      {item.isActive ? 'Tạm ngưng' : 'Kích hoạt'}
                    </button>

                    <button
                      type="button"
                      className="fa-icon-btn"
                      disabled={isBusy}
                      onClick={() => (item.canEditIdentity ? onOpenEdit(item) : onOpenRename(item))}
                      title={
                        item.canEditIdentity
                          ? 'Sửa thông tin tài khoản ngân hàng'
                          : 'Đổi tên hiển thị (số tài khoản đã khóa do phát sinh giao dịch)'
                      }
                      aria-label={item.canEditIdentity ? 'Sửa tài khoản' : 'Đổi tên tài khoản'}
                    >
                      <Pencil size={13} />
                    </button>

                    {item.canDelete && (
                      <button
                        type="button"
                        className="fa-icon-btn danger"
                        disabled={isBusy}
                        onClick={() => onRequestDelete(item)}
                        title="Xóa tài khoản chưa phát sinh giao dịch"
                        aria-label="Xóa tài khoản"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <aside className="fa-card fa-guide">
        <h2>Lưu ý tài khoản</h2>
        <ol>
          <li>
            <b>VietQR / SePay theo chi nhánh</b>
            <span>Mỗi chi nhánh kích hoạt 01 tài khoản nhận chuyển khoản tại POS.</span>
          </li>
          <li>
            <b>Tài khoản dùng chung</b>
            <span>Dùng cho Sổ quỹ, nộp thuế, trả lương và chuyển quỹ nội bộ các chi nhánh.</span>
          </li>
          <li>
            <b>An toàn số dư</b>
            <span>
              Chỉ tạm ngưng hoặc thay thế tài khoản khi số dư bằng 0 đ để không làm lệch Dashboard
              và Sổ quỹ.
            </span>
          </li>
          <li>
            <b>Đổi tên &amp; Xóa</b>
            <span>Luôn được đổi tên hiển thị; chỉ sửa STK hoặc xóa khi chưa có giao dịch.</span>
          </li>
        </ol>
        <button type="button" onClick={onOpenGuideModal} className="fa-guide-btn">
          <BookOpen size={13} />
          <span>Hướng dẫn SePay</span>
        </button>
      </aside>
    </div>
  );
};
