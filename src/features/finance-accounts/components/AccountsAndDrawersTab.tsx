import type { FC } from 'react';
import {
  AlertTriangle,
  Banknote,
  BookOpen,
  Building2,
  Plus,
  ShieldCheck,
  WalletCards,
} from 'lucide-react';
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
 * Tab hiển thị danh sách Tài khoản ngân hàng hoặc Két quỹ theo chi nhánh,
 * đi kèm bộ lọc trạng thái hoạt động và khung lưu ý nghiệp vụ ở cột phải.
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
    <div className="fa-layout">
      <section className="fa-card">
        <header>
          <div>
            <h2>
              {isAccountsMode
                ? `Tài khoản ngân hàng (${displayBanks.length})`
                : `Két quỹ theo chi nhánh (${drawerCount})`}
            </h2>
            <p>
              {isAccountsMode
                ? 'Mỗi chi nhánh sử dụng 01 tài khoản ngân hàng hoạt động để nhận VietQR.'
                : 'Mỗi chi nhánh duy trì 01 Két quầy và 01 Két sắt đang hoạt động.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenCreate(isAccountsMode ? 'Bank' : 'Till')}
          >
            <Plus size={15} /> Thêm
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

        {visibleCount === 0 ? (
          <div className="fa-empty">
            <WalletCards />
            <b>Chưa có dữ liệu phù hợp</b>
            <span>
              {onlyActiveFilter
                ? 'Thử bỏ lọc để xem cả các mục đang tạm ngưng.'
                : `Thêm ${isAccountsMode ? 'tài khoản ngân hàng' : 'két quỹ'} đầu tiên để bắt đầu.`}
            </span>
          </div>
        ) : isAccountsMode ? (
          <div className="fa-list fa-list--scrollable">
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
          </div>
        ) : (
          <div className="fa-list fa-list--scrollable">
            {groupedDrawers.map(({ branch, safes, tills, activeSafes, activeTills }) => (
              <div className="fa-branch" key={branch.id} style={{ marginBottom: 14 }}>
                <h3>
                  <Building2 size={14} />
                  {branch.name}
                  <span style={{ fontSize: 11, fontWeight: 600 }}>
                    {activeSafes.length > 0 ? '01 Két sắt' : 'Chưa có két sắt'} ·{' '}
                    {activeTills.length > 0 ? '01 Két quầy' : 'Chưa có két quầy'}
                  </span>
                </h3>

                {(activeSafes.length > 1 || activeTills.length > 1) && (
                  <div
                    style={{
                      padding: '6px 14px',
                      backgroundColor: '#fffbeb',
                      borderBottom: '1px solid #fef3c7',
                      fontSize: 11.5,
                      color: '#92400e',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <AlertTriangle size={13} className="shrink-0 text-amber-600" />
                    <span>
                      Chi nhánh đang có nhiều hơn 01 két cùng loại hoạt động. Bấm &quot;Đổi sang két
                      này&quot; để hệ thống tự tắt két còn lại.
                    </span>
                  </div>
                )}

                <div className="fa-list">
                  {safes.length > 0 && (
                    <>
                      <div className="fa-drawer-section-title safe">
                        <ShieldCheck size={13} />
                        <span>Két sắt chi nhánh</span>
                      </div>
                      {safes.map((item) => (
                        <AccountRow
                          key={item.id}
                          item={item}
                          onEdit={!item.hasTransactions ? () => onOpenEdit(item) : undefined}
                          onDelete={item.canDelete ? () => onRequestDelete(item) : undefined}
                          onToggle={() => onToggleStatus(item)}
                          onDeposit={onNavigateCashbook}
                        />
                      ))}
                    </>
                  )}

                  {tills.length > 0 && (
                    <>
                      <div className="fa-drawer-section-title till">
                        <Banknote size={13} />
                        <span>Két quầy bán hàng</span>
                      </div>
                      {tills.map((item) => (
                        <AccountRow
                          key={item.id}
                          item={item}
                          onEdit={!item.hasTransactions ? () => onOpenEdit(item) : undefined}
                          onDelete={item.canDelete ? () => onRequestDelete(item) : undefined}
                          onToggle={() => onToggleStatus(item)}
                        />
                      ))}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <aside className="fa-card fa-guide">
        <h2>{isAccountsMode ? 'Lưu ý' : 'Lưu ý két'}</h2>
        {isAccountsMode ? (
          <>
            <ol>
              <li>
                <b>VietQR thủ công</b>
                <span>Dùng ngay. Kiểm tra tiền về rồi bấm xác nhận trên POS.</span>
              </li>
              <li>
                <b>SePay tự động</b>
                <span>Kết nối API Token để tự gạch nợ và phát loa.</span>
              </li>
              <li>
                <b>Sửa / Xóa</b>
                <span>Chỉ sửa hoặc xóa khi tài khoản chưa phát sinh giao dịch.</span>
              </li>
            </ol>
            <button type="button" onClick={onOpenGuideModal} className="fa-guide-btn">
              <BookOpen size={13} />
              <span>Hướng dẫn SePay</span>
            </button>
          </>
        ) : (
          <p>
            Két chưa phát sinh giao dịch có thể sửa hoặc xóa. Két đã có giao dịch chỉ được tạm
            ngưng; không thể tắt két đang có ca POS mở.
          </p>
        )}
      </aside>
    </div>
  );
};
