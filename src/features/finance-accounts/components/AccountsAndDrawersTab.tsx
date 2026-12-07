import type { FC } from 'react';
import type { FinanceAccountItem, FinanceAccountType } from '../api/financeAccountsApi';
import type { BranchItemResponse } from '../../../pages/store/api/branchManagementApi';
import { AccountRow } from './AccountRow';

export interface DrawerGroupByBranch {
  branch: BranchItemResponse;
  items: FinanceAccountItem[];
  safes: FinanceAccountItem[];
  tills: FinanceAccountItem[];
  activeSafes: FinanceAccountItem[];
  activeTills: FinanceAccountItem[];
}

interface AccountsAndDrawersTabProps {
  mode: 'accounts' | 'drawers';
  activeBranchLabel: string;
  onlyActiveFilter: boolean;
  displayBanks: FinanceAccountItem[];
  groupedDrawers: DrawerGroupByBranch[];
  verifyingId: string | null;
  onChangeOnlyActive: (checked: boolean) => void;
  onOpenCreate: (type: FinanceAccountType) => void;
  onOpenEdit: (item: FinanceAccountItem) => void;
  onRequestDelete: (item: FinanceAccountItem) => void;
  onToggleStatus: (item: FinanceAccountItem) => void;
  onConnectSepay: (item: FinanceAccountItem) => void;
  onDisconnectSepay: (item: FinanceAccountItem) => void;
  onResumeSepay: (item: FinanceAccountItem) => void;
  onVerifySepay: (item: FinanceAccountItem) => void;
  onOpenGuideModal: () => void;
  onNavigateCashbook: () => void;
}

/**
 * Tab hiển thị danh sách Tài khoản ngân hàng hoặc Két quỹ theo chi nhánh dạng bảng gọn gàng.
 */
export const AccountsAndDrawersTab: FC<AccountsAndDrawersTabProps> = ({
  mode,
  activeBranchLabel,
  onlyActiveFilter,
  displayBanks,
  groupedDrawers,
  verifyingId,
  onChangeOnlyActive,
  onOpenCreate,
  onOpenEdit,
  onRequestDelete,
  onToggleStatus,
  onConnectSepay,
  onDisconnectSepay,
  onResumeSepay,
  onVerifySepay,
  onOpenGuideModal,
  onNavigateCashbook,
}) => {
  const isAccountsMode = mode === 'accounts';
  const drawerCount = groupedDrawers.reduce((sum, g) => sum + g.items.length, 0);
  const visibleCount = isAccountsMode ? displayBanks.length : drawerCount;

  return (
    <section className="fa-card">
      <header className="fa-card-toolbar">
        <div>
          <h2>
            {isAccountsMode
              ? `Tài khoản ngân hàng (${displayBanks.length})`
              : `Két quỹ theo chi nhánh (${drawerCount})`}
          </h2>
          <p>
            {isAccountsMode
              ? 'Mỗi chi nhánh sử dụng 1 tài khoản hoạt động để nhận VietQR.'
              : 'Mỗi chi nhánh duy trì 1 két sắt và 1 két quầy đang hoạt động.'}
          </p>
        </div>

        <div className="fa-toolbar-controls">
          <span className="fa-branch-label">{activeBranchLabel}</span>
          <label className="fa-inline-filter-check">
            <input
              type="checkbox"
              checked={onlyActiveFilter}
              onChange={(e) => onChangeOnlyActive(e.target.checked)}
            />
            <span>Chỉ hiện đang hoạt động</span>
          </label>
        </div>
      </header>

      {visibleCount === 0 ? (
        <div className="fa-empty">
          <span>
            {onlyActiveFilter
              ? 'Không có mục nào đang hoạt động. Bỏ lọc để xem cả các mục tạm ngưng.'
              : `Chưa có ${isAccountsMode ? 'tài khoản ngân hàng' : 'két quỹ'} nào.`}
          </span>
          {!onlyActiveFilter && (
            <button
              type="button"
              className="fa-link-btn"
              onClick={() => onOpenCreate(isAccountsMode ? 'Bank' : 'Till')}
            >
              + Thêm {isAccountsMode ? 'tài khoản đầu tiên' : 'két quỹ đầu tiên'}
            </button>
          )}
        </div>
      ) : isAccountsMode ? (
        <div className="fa-table-wrap">
          <table className="fa-data-table">
            <thead>
              <tr>
                <th>Tài khoản</th>
                <th style={{ width: '21%' }}>Chi nhánh</th>
                <th style={{ width: 124 }}>Trạng thái</th>
                <th style={{ width: 120 }} className="fa-th-right">
                  Số dư
                </th>
                <th style={{ width: 220 }} className="fa-th-right">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody>
              {displayBanks.map((item) => (
                <AccountRow
                  key={item.id}
                  item={item}
                  isVerifyingSepay={verifyingId === item.id}
                  onConnect={() => onConnectSepay(item)}
                  onDisconnectSepay={() => onDisconnectSepay(item)}
                  onResumeSepay={() => onResumeSepay(item)}
                  onVerifySepay={() => onVerifySepay(item)}
                  onEdit={!item.hasTransactions ? () => onOpenEdit(item) : undefined}
                  onDelete={item.canDelete ? () => onRequestDelete(item) : undefined}
                  onToggle={() => onToggleStatus(item)}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="fa-drawers-wrap">
          {groupedDrawers.map(({ branch, safes, tills, activeSafes, activeTills }) => {
            const orderedDrawers = [...safes, ...tills];
            return (
              <div className="fa-branch-block" key={branch.id}>
                <div className="fa-branch-head">
                  <strong>{branch.name}</strong>
                  <span>
                    {activeSafes.length > 0 ? '1 két sắt' : 'Chưa có két sắt'} ·{' '}
                    {activeTills.length > 0 ? '1 két quầy' : 'Chưa có két quầy'}
                  </span>
                </div>

                {(activeSafes.length > 1 || activeTills.length > 1) && (
                  <div className="fa-branch-warning">
                    Chi nhánh đang có nhiều hơn 1 két cùng loại hoạt động. Bấm &quot;Đổi sang két
                    này&quot; để hệ thống tự tắt két còn lại.
                  </div>
                )}

                <div className="fa-table-wrap">
                  <table className="fa-data-table">
                    <thead>
                      <tr>
                        <th>Két quỹ</th>
                        <th style={{ width: 135 }}>Trạng thái</th>
                        <th style={{ width: 135 }} className="fa-th-right">
                          Số dư
                        </th>
                        <th style={{ width: 260 }} className="fa-th-right">
                          Thao tác
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {orderedDrawers.map((item) => (
                        <AccountRow
                          key={item.id}
                          item={item}
                          onEdit={!item.hasTransactions ? () => onOpenEdit(item) : undefined}
                          onDelete={item.canDelete ? () => onRequestDelete(item) : undefined}
                          onToggle={() => onToggleStatus(item)}
                          onDeposit={item.accountType === 'Safe' ? onNavigateCashbook : undefined}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <footer className="fa-card-footer">
        {isAccountsMode ? (
          <>
            <span>
              VietQR thủ công xác nhận trực tiếp trên POS; kết nối SePay để tự động gạch nợ. Chỉ sửa
              hoặc xóa khi chưa phát sinh giao dịch.
            </span>
            <button type="button" onClick={onOpenGuideModal} className="fa-link-btn">
              Hướng dẫn SePay
            </button>
          </>
        ) : (
          <span>
            Két chưa phát sinh giao dịch có thể sửa hoặc xóa. Không thể tạm ngưng két đang có ca POS
            mở.
          </span>
        )}
      </footer>
    </section>
  );
};
