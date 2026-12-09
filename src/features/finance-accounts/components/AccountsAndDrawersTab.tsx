import { useState, type FC } from 'react';
import { TablePagination } from '../../../components/common';
import type { FinanceAccountItem, FinanceAccountType } from '../api/financeAccountsApi';
import type { BranchItemResponse } from '../../../pages/store/api/branchManagementApi';
import { AccountRow } from './AccountRow';

/** Nhóm két sắt (Safe) và két quầy (Till) theo từng chi nhánh để hiển thị trên tab Két quỹ. */
interface DrawerGroupByBranch {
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
  onOpenCreate: (type: FinanceAccountType, branchId?: string) => void;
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
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const isAccountsMode = mode === 'accounts';
  const drawerCount = groupedDrawers.reduce((sum, g) => sum + g.items.length, 0);
  const visibleCount = isAccountsMode ? displayBanks.length : drawerCount;

  const totalItems = isAccountsMode ? displayBanks.length : groupedDrawers.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedBanks = displayBanks.slice((safePage - 1) * pageSize, safePage * pageSize);
  const paginatedDrawers = groupedDrawers.slice((safePage - 1) * pageSize, safePage * pageSize);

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
              : 'Mỗi chi nhánh duy trì 1 két sắt và tối thiểu 1 két quầy đang hoạt động (có thể tạo nhiều két quầy để nhiều nhân viên mở ca song song).'}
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
          {/* Bảng danh sách tài khoản ngân hàng nhận VietQR / SePay */}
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
              {paginatedBanks.map((item) => (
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
          {paginatedDrawers.map(({ branch, safes, tills, activeSafes, activeTills }) => {
            const orderedDrawers = [...safes, ...tills];
            return (
              <div className="fa-branch-block" key={branch.id}>
                <div className="fa-branch-head">
                  <div className="fa-branch-head-meta">
                    <strong>{branch.name}</strong>
                    <span>
                      {activeSafes.length > 0 ? '1 két sắt' : 'Chưa có két sắt'} ·{' '}
                      {activeTills.length > 0 ? `${activeTills.length} két quầy` : 'Chưa có két quầy'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="fa-act-btn fa-act-btn--teal"
                    onClick={() => onOpenCreate('Till', branch.id)}
                  >
                    + Thêm két quầy
                  </button>
                </div>

                {activeSafes.length > 1 && (
                  <div className="fa-branch-warning">
                    Chi nhánh đang có nhiều hơn 1 két sắt hoạt động. Bấm &quot;Đổi sang két
                    này&quot; để hệ thống tự tắt két còn lại.
                  </div>
                )}

                {/* Bảng danh sách két sắt và két quầy thuộc chi nhánh */}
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

      <TablePagination
        currentPage={safePage}
        pageSize={pageSize}
        totalItems={totalItems}
        pageSizeOptions={[10, 20, 30]}
        itemLabel={isAccountsMode ? 'tài khoản' : 'chi nhánh'}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
    </section>
  );
};
